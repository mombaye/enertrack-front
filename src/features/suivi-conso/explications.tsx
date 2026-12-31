// src/features/suivi-conso/explications.tsx
// Source et calcul de chaque chiffre de « Suivi Conso » : KPIs, cellules du tableau et synthèse du mois.
// Les textes décrivent les règles du serveur (financial/views.py SuiviConsoView, financial/services/conso_service.py,
// esco/services/ecrans.py conso_synthese). Les chiffres viennent de la ligne cliquée ; un détail non lu n'est pas inventé.
import { useQuery } from "@tanstack/react-query";
import { api } from "@/services/api";
import { LignesCalculees, type Explication, type LigneCalcul } from "@/components/Explication";
import { ETAPE, lignesCalcul } from "@/features/estimation/calculTexte";
import { LignesCalcul } from "@/features/estimation/LignesCalcul";
import type { EstimationBatch, EstimationResult } from "@/features/estimation/api";
import type { ConsoSynthese } from "@/features/pilotage-esco/api";
import { loadProvisoire, mentionLoad, phraseLoad } from "@/features/financial/origineLoad";
import { deltaPct, fmtDuree, fmtInt, fmtKwh, fmtPct, fmtPeriod, getTargetStatus, LIBELLE_SOURCE, maybeNum, sommeOuNull, type ConsoRow, type TargetSource } from "./calculs";

const RELECTURE = "Relu toutes les 30 minutes pour les 4 derniers mois, et chaque nuit pour les 13 derniers mois.";
const SOURCE_FACTURES = "Factures Senelec importées dans EnerTrack, payées et impayées ; les factures annulées ou hors périmètre ne comptent pas. Sites Aktivco avec redevance Grid.";
const SOURCE_GRID = `Snowflake, rapport Grid (GRID_REPORT, consommation par jour). ${RELECTURE}`;
const SOURCE_ACM = `Snowflake, compteur AC (AC_METER, index d'énergie). ${RELECTURE}`;
const SOURCE_SOLAIRE = `Snowflake, production solaire par jour (supervision solaire GFMS). ${RELECTURE}`;
const SOURCE_RESEAU = `Snowflake, rapport Grid (GRID_REPORT, disponibilité et coupures par jour). ${RELECTURE}`;
const SOURCE_ESTIMATION = "Lot d'estimation du mois, onglet « Estimation ». Le résultat ne change que si l'estimation du mois est relancée.";
const SOURCE_TARGET = "Catalogue Redevance et cible Aktivco (typologie, configuration et load), appliqué au site dans l'évaluation financière du mois.";
const REGLE_GRID = "Somme des consommations de chaque jour du mois. S'il manque des jours, la somme est ramenée au mois entier : somme ÷ jours mesurés × jours du mois. En dessous de 3 jours, aucune valeur.";
const REGLE_ACM = "Dernier index du mois − premier index du mois. Avec moins de 20 relevés, l'écart est ramené au mois entier : écart ÷ jours entre les deux index × jours du mois. En dessous de 3 relevés, ou si l'index est revenu en arrière dans le mois, aucune valeur.";
const REGLE_FACTURE = "Chaque facture est répartie sur les mois qu'elle couvre : conso de la facture × jours de la facture dans le mois ÷ jours de la facture. Les parts du mois sont ensuite additionnées.";
const REGLE_REFERENCE = "Référence = consommation facturée ; à défaut, consommation mesurée sur Snowflake (Grid, sinon ACM) ; à défaut, consommation estimée.";
const COULEUR_ECART = "Vert jusqu'à ± 10 %, orange jusqu'à ± 20 %, rouge au-delà.";
const HORS_LECTURE = "ou site hors de la lecture automatique (sites Aktivco avec redevance Grid)";

const REFERENCE: Record<TargetSource, string> = { FACTUREE: "consommation facturée", FMS: "consommation mesurée (Snowflake)", ESTIMATION: "consommation estimée", NONE: "aucune consommation" };
const SOURCE_ESTIM: Record<string, string> = {
  GRID: "Mesure Grid du mois, corrigée par le coefficient K", HISTO: "Historique des dernières factures Senelec", ACM: "Compteur AC (ACM)", SENELEC: "Estimation Senelec",
  THEORIQUE: "Calcul théorique à partir de la puissance du site", TARGET: "Cible Aktivco, en dernier recours", NC: "Non calculable : aucune source utilisable", HORS_SCOPE: "Hors périmètre : site sans redevance Grid",
};
const dec = (v: number, d = 1) => v.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
const jj = (d: string) => d.slice(0, 10).split("-").reverse().join("/");
const facturee = (r: ConsoRow) => maybeNum(r.conso_facturee_kwh ?? r.conso_kwh);
const mesuree = (r: ConsoRow) => maybeNum(r.fms_grid_kwh) ?? maybeNum(r.fms_acm_kwh);
const cibleSolaire = (r: ConsoRow) => maybeNum(r.solar_target_kwh ?? r.solar_target);

// ─── Détails lus à l'ouverture ───────────────────────────────────────────────
type PartFacture = { id: number; numero_facture: string; period_start: string; period_end: string; period_total_days: number; days_covered: number; conso: string | null; conso_facture?: string | null; payment_status?: string | null };
const STATUT_PAIEMENT: Record<string, string> = { PAID: "payée", UNPAID: "impayée" };
const discret = { marginTop: 8, fontSize: 12.5 } as const;

/** Les factures qui composent la conso facturée du mois, avec la part de chacune. */
function DetailFactures({ r }: { r: ConsoRow }) {
  const q = useQuery({ queryKey: ["explication-factures", r.site_id, r.year, r.month], staleTime: 60_000,
    queryFn: async () => (await api.get<{ results: PartFacture[] }>("/sonatel-billing/monthly/", { params: { site: r.site_id, year: r.year, month: r.month, page_size: 100 } })).data.results });
  if (q.isLoading) return <div role="status" style={discret}>Lecture des factures du mois…</div>;
  if (q.isError || !q.data) return <div role="alert" style={discret}>Détail des factures non disponible.</div>;
  const parts = q.data.filter((f) => maybeNum(f.conso) !== null && (f.payment_status === undefined || f.payment_status === "PAID" || f.payment_status === "UNPAID"));
  if (!parts.length) return null;
  const total = parts.reduce((s, f) => s + maybeNum(f.conso)!, 0), affiche = facturee(r);
  const lignes: LigneCalcul[] = parts.map((f) => ({
    label: `Facture ${f.numero_facture}${f.payment_status ? ` (${STATUT_PAIEMENT[f.payment_status]})` : ""}`, valeur: fmtKwh(f.conso),
    note: `Du ${jj(f.period_start)} au ${jj(f.period_end)}${f.conso_facture ? ` : ${fmtKwh(f.conso_facture)} × ${f.days_covered} j ÷ ${f.period_total_days} j` : ` : ${f.days_covered} j sur ${f.period_total_days}`}`,
  }));
  return <>
    <LignesCalculees lignes={[...lignes, { label: "Total du mois", valeur: fmtKwh(total), fort: true }]} />
    {affiche !== null && Math.abs(total - affiche) > 1 && <div style={discret}>Ce détail diffère de la valeur affichée : les factures ont changé depuis la lecture de l'écran, cliquer sur « Actualiser ».</div>}
  </>;
}

/** Les étapes réellement suivies par l'estimation du site, comme dans sa fiche de calcul (sans la partie montant). */
function DetailEstimation({ r }: { r: ConsoRow }) {
  const q = useQuery({ queryKey: ["explication-estimation", r.site_id, r.year, r.month], staleTime: 60_000,
    queryFn: async () => {
      const mois = { year: r.year, month: r.month };
      const [res, lots] = await Promise.all([
        api.get<{ results: EstimationResult[] }>("/estimation/results/", { params: { site: r.site_id, ...mois } }),
        api.get<{ results: EstimationBatch[] }>("/estimation/batches/", { params: mois }),
      ]);
      const resultat = res.data.results[0];
      return { resultat, lot: lots.data.results.find((b) => b.id === resultat?.batch) };
    } });
  if (q.isLoading) return <div role="status" style={discret}>Lecture du calcul du site…</div>;
  if (q.isError || !q.data?.resultat || !q.data.lot) return <div role="alert" style={discret}>Détail du calcul de ce site non disponible.</div>;
  const { resultat, lot } = q.data;
  if (!resultat.etape) return <div style={discret}>Ce mois a été calculé avant l'algorithme actuel : les étapes ne sont pas enregistrées.</div>;
  const etape = ETAPE[resultat.etape];
  return <>
    {etape && <div style={discret}><b>Étape {etape.key}{etape.conf !== "—" ? `, confiance ${etape.conf}` : ""}.</b> {etape.simple}</div>}
    <LignesCalcul lignes={lignesCalcul(resultat, lot).filter((l) => !l.texte.startsWith("Montant"))} />
  </>;
}

// ─── Cellules du tableau ─────────────────────────────────────────────────────
export type CleCellule = "jours" | "facturee" | "reference" | "grid" | "acm" | "ecart_mesure" | "source_mesure" | "dispo" | "coupures" | "solaire" | "cible_solaire"
  | "ecart_solaire" | "estimee" | "source_estimation" | "typologie" | "target" | "statut" | "ecart_target" | "bo";
/** Analyse BO affichée sur la ligne : saisie dans l'application, sinon historique importé. */
export type AnalyseBo = { origine: "application" | "import"; categorie: string; porteur: string; commentaire: string | null } | null;

const ecart = (a: number | null, la: string, b: number | null, lb: string): LigneCalcul[] => {
  const v = deltaPct(a, b);
  return [{ label: la, valeur: fmtKwh(a) }, { label: lb, valeur: fmtKwh(b) },
    ...(v === null ? [] : [{ label: "Écart", valeur: fmtPct(v), note: `${fmtInt(a!)} ÷ ${fmtInt(b!)} − 1`, fort: true }])];
};

export function explicationCellule(cle: CleCellule, r: ConsoRow, bo: AnalyseBo = null): Explication {
  const contexte = `${r.site_id}${r.site_name ? ` · ${r.site_name}` : ""} · ${fmtPeriod(r.year, r.month)}`;
  const st = getTargetStatus(r), jours = r.nb_jours, target = maybeNum(r.conso_target);
  const absent = (v: unknown, motif: string) => (v === null || v === undefined || v === "" ? motif : undefined);
  const referenceEtTarget: LigneCalcul[] = [
    { label: `Référence : ${REFERENCE[st.source]}`, valeur: fmtKwh(st.reference) }, { label: "Conso target", valeur: fmtKwh(st.target) },
    ...(st.gapPct === null ? [] : [{ label: "Écart", valeur: fmtPct(st.gapPct), note: `${fmtInt(st.reference!)} ÷ ${fmtInt(st.target!)} − 1`, fort: true }])];
  const sansTarget = st.status === "NO_TARGET" ? "Pas de target pour ce mois : comparaison impossible." : st.status === "NO_DATA" ? "Aucune consommation ce mois : ni facture, ni mesure, ni estimation." : undefined;
  const loadRepris = phraseLoad(r.load_origine, r.load_repris_de), mention = mentionLoad(r.load_origine, r.load_repris_de);
  const horsCatalogue = r.hors_catalogue ? "Le load du site n'est pas dans le catalogue : la règle du load supérieur le plus proche est appliquée." : undefined;
  const ensemble = (...t: (string | undefined)[]) => t.filter(Boolean).join(" ") || undefined;
  const joursGrid = r.fms_grid_jours, sommeGrid = r.fms_grid_ramene && joursGrid && jours && maybeNum(r.fms_grid_kwh) !== null ? (maybeNum(r.fms_grid_kwh)! * joursGrid) / jours : null;
  const mesure = (src: string | null, compteur: string, regle: string, source: string) => src === "estimation"
    ? { calcul: `La dernière lecture de Snowflake n'a pas de valeur ${compteur} pour ce mois : l'écran reprend la mesure gardée par l'estimation du mois, ramenée au mois entier (au moins 20 jours mesurés).`, source: SOURCE_ESTIMATION }
    : { calcul: regle, source };

  switch (cle) {
    case "jours": return { titre: "Jours", contexte, valeur: jours == null ? "—" : `${jours} jours`, bref: "Nombre de jours du mois.",
      calcul: "Nombre de jours du calendrier, sans lien avec la période des factures. Il sert à calculer la conso target et la cible solaire.", source: "Calendrier." };
    case "facturee": { const v = facturee(r); return { titre: "Conso facturée", contexte, valeur: fmtKwh(v), bref: "Consommation facturée par Senelec pour ce site et ce mois.",
      motif: absent(v, "Aucune facture payée ou impayée ne couvre ce mois pour ce site."), calcul: REGLE_FACTURE, detail: v !== null ? <DetailFactures r={r} /> : undefined, source: SOURCE_FACTURES }; }
    case "reference": return { titre: "Référence du statut target", contexte, valeur: st.reference === null ? "—" : fmtKwh(st.reference), bref: "Consommation comparée à la target pour décider du statut.",
      motif: absent(st.reference, "Ni facture, ni mesure, ni estimation pour ce mois."), calcul: REGLE_REFERENCE,
      lignes: [{ label: "1. Facturée", valeur: fmtKwh(facturee(r)) }, { label: "2. Mesurée (Snowflake)", valeur: fmtKwh(mesuree(r)) }, { label: "3. Estimée", valeur: fmtKwh(r.conso_estimee_kwh) },
        { label: "Retenue", valeur: fmtKwh(st.reference), note: REFERENCE[st.source], fort: true }],
      lecture: "La colonne affiche « Référence » quand la consommation facturée est retenue, et « — » dans les autres cas.", source: "Les colonnes Facturée, Snowflake et Estimation de la même ligne." };
    case "grid": return { titre: "Consommation Grid", contexte, valeur: fmtKwh(r.fms_grid_kwh), bref: "Consommation prise sur le réseau, mesurée sur le site.",
      motif: absent(r.fms_grid_kwh, `Moins de 3 jours mesurés sur Snowflake ce mois, ${HORS_LECTURE}.`), ...mesure(r.fms_grid_src, "Grid", REGLE_GRID, SOURCE_GRID),
      lignes: joursGrid == null || !jours ? undefined : [{ label: "Jours mesurés", valeur: `${joursGrid} sur ${jours}` },
        ...(sommeGrid === null ? [] : [{ label: "Somme des jours mesurés", valeur: fmtKwh(sommeGrid) }, { label: "Ramenée au mois entier", valeur: fmtKwh(r.fms_grid_kwh), note: `${fmtInt(sommeGrid)} ÷ ${joursGrid} j × ${jours} j`, fort: true }])],
      lecture: r.fms_grid_ramene ? "Des jours manquent dans la mesure : la valeur suppose qu'ils ressemblent aux autres jours du mois. Un jour à 0 kWh avec un compteur qui marche compte comme mesuré." : undefined };
    case "acm": return { titre: "Consommation ACM", contexte, valeur: r.fms_acm_motif ? "n.d." : fmtKwh(r.fms_acm_kwh), bref: "Consommation relevée par le compteur AC du site.",
      motif: r.fms_acm_motif ?? absent(r.fms_acm_kwh, `Moins de 3 relevés du compteur sur Snowflake ce mois, ${HORS_LECTURE}.`), ...mesure(r.fms_acm_src, "ACM", REGLE_ACM, SOURCE_ACM),
      lecture: "L'ACM remplace le Grid dans les comparaisons quand le Grid manque." };
    case "ecart_mesure": { const f = facturee(r), m = mesuree(r), v = deltaPct(m, f), nom = maybeNum(r.fms_grid_kwh) !== null ? "Mesurée (Grid)" : "Mesurée (ACM)";
      return { titre: "Écart mesuré / facturé", contexte, valeur: fmtPct(v), bref: "Différence entre la consommation mesurée sur le site et celle facturée par Senelec.",
        motif: absent(v, m === null ? "Pas de mesure ce mois." : f === null ? "Pas de facture ce mois." : "Consommation facturée nulle : division impossible."),
        calcul: "Consommation mesurée (Grid, sinon ACM) ÷ consommation facturée − 1.", lignes: ecart(m, m === null ? "Mesurée" : nom, f, "Facturée"),
        lecture: `Négatif : le compteur du site mesure moins que la facture. ${COULEUR_ECART}`, source: "Mesure lue sur Snowflake et factures Senelec du mois." }; }
    case "source_mesure": { const s = r.fms_grid_src || r.fms_acm_src; return { titre: "Source de la mesure", contexte, valeur: s === "remote" ? "Snowflake" : s === "estimation" ? "Estimation du mois" : "—",
      bref: "D'où vient la consommation mesurée de cette ligne.", motif: absent(s, "Pas de mesure ce mois."),
      calcul: "« remote » : valeur lue directement sur Snowflake. « estimation » : Snowflake n'a pas de valeur dans la dernière lecture, l'écran reprend la mesure gardée par l'estimation du mois.",
      source: s === "estimation" ? SOURCE_ESTIMATION : `Snowflake. ${RELECTURE}` }; }
    case "dispo": case "coupures": {
      const mesureOk = r.grid_etat === "MESURE" && r.grid_dispo_h_jour != null, hors = r.grid_etat === "HORS_RESEAU", dispo = cle === "dispo";
      const jm = r.grid_jours_mesures, min = r.grid_coupures_min;
      const motif = mesureOk ? (dispo || r.grid_coupures != null ? undefined : "Nombre de coupures absent de Snowflake pour ce mois.") : r.grid_motif ?? "État du réseau pas encore lu sur Snowflake.";
      return { titre: dispo ? "Disponibilité du réseau" : "Coupures du réseau", contexte, motif, source: SOURCE_RESEAU,
        valeur: !mesureOk ? (hors ? "Hors réseau" : "n.d.") : dispo ? `${dec(r.grid_dispo_h_jour!)} h par jour` : r.grid_coupures == null ? "n.d."
          : `${fmtInt(r.grid_coupures)} coupure${r.grid_coupures > 1 ? "s" : ""}${r.grid_coupures > 0 && min != null ? ` · ${fmtDuree(min)}` : ""}`,
        bref: dispo ? "Nombre d'heures de réseau par jour, en moyenne sur le mois." : "Nombre de coupures du réseau dans le mois, et leur durée totale.",
        calcul: `${dispo ? "Moyenne des heures de réseau des jours mesurés." : "Somme des coupures, et de leur durée, sur les jours mesurés."} Un jour ne compte pas si le compteur est resté muet (23 h ou plus sans mesure), ou s'il affiche 0 h de réseau alors que le site a consommé. Il faut au moins 3 jours mesurés.`,
        lignes: jm == null ? undefined : [{ label: "Jours mesurés", valeur: `${jm}${jours ? ` sur ${jours}` : ""}` }],
        lecture: mesureOk && !dispo ? "Les jours non mesurés ne sont pas comptés : le nombre réel de coupures peut être plus élevé." : undefined }; }
    case "solaire": return { titre: "Production solaire", contexte, valeur: r.solar_motif ? "n.d." : fmtKwh(r.solar_kwh), bref: "Énergie produite par les panneaux solaires du site.",
      motif: r.solar_motif ?? absent(r.solar_kwh, `Moins de 3 jours de production lus sur Snowflake ce mois, ${HORS_LECTURE}.`),
      calcul: "Somme des productions de chaque jour du mois, sans correction pour les jours manquants. Il faut au moins 3 jours. Un total de 0 kWh n'est pas retenu si la supervision solaire a été absente 25 jours ou plus.",
      lignes: r.unavail_hours == null ? undefined : [{ label: "Supervision solaire indisponible", valeur: `${dec(r.unavail_hours)} h`, note: "Heures du mois sans mesure" }], source: SOURCE_SOLAIRE };
    case "cible_solaire": { const v = cibleSolaire(r), l = r.load_w, parLoad = l && jours ? (l / 1000) * 24 * jours : null;
      const auLoad = v !== null && parLoad !== null && Math.abs(v - parLoad) < 0.5, plafond = v !== null && jours ? v / (24 * jours) : null;
      return { titre: "Cible solaire", contexte, valeur: fmtKwh(v), bref: "Production solaire attendue du site sur le mois.",
        motif: absent(v, r.typology ? "La typologie du site ne correspond à aucun équipement solaire connu (S0 à S3)." : "Pas de typologie pour ce mois : évaluation financière absente."),
        calcul: "La plus petite de deux valeurs : la consommation du site (load ÷ 1 000 × 24 h × jours) et le maximum de l'équipement solaire de sa typologie (puissance en kW × 24 h × jours).",
        lignes: v === null ? undefined : [
          ...(parLoad !== null ? [{ label: "Selon le load", valeur: fmtKwh(parLoad), note: `${fmtInt(l!)} W ÷ 1 000 × 24 h × ${jours} j` }] : []),
          ...(!auLoad && plafond !== null ? [{ label: "Maximum de l'équipement", valeur: fmtKwh(v), note: `${dec(plafond, 3)} kW × 24 h × ${jours} j` }] : []),
          { label: "Retenue", valeur: fmtKwh(v), note: auLoad ? "le load du site" : "le maximum de l'équipement", fort: true }],
        lecture: loadRepris,
        source: "Typologie et load du mois (évaluation financière), et puissance des équipements solaires S0 à S3." }; }
    case "ecart_solaire": { const s = maybeNum(r.solar_kwh), c = cibleSolaire(r), v = deltaPct(s, c); return { titre: "Écart solaire / cible", contexte, valeur: fmtPct(v),
      bref: "Différence entre la production solaire du mois et sa cible.", motif: absent(v, s === null ? r.solar_motif ?? "Pas de production solaire lue ce mois." : "Pas de cible solaire pour ce site."),
      calcul: "Production solaire ÷ cible solaire − 1.", lignes: ecart(s, "Production", c, "Cible"),
      lecture: `Négatif : le solaire produit moins que prévu, ou des jours manquent dans la mesure. ${COULEUR_ECART}`, source: "Production lue sur Snowflake ; cible calculée avec la typologie et le load du site." }; }
    case "estimee": case "source_estimation": { const s = r.source_estimation, v = maybeNum(r.conso_estimee_kwh), conso = cle === "estimee"; return {
      titre: conso ? "Conso estimée" : "Source de l'estimation", contexte, valeur: conso ? fmtKwh(v) : s ? SOURCE_ESTIM[s] ?? s : "—",
      bref: conso ? "Consommation estimée du mois, utile quand la facture n'est pas encore arrivée." : "Donnée retenue pour estimer la consommation du mois.",
      motif: !s ? "Pas d'estimation terminée pour ce site ce mois." : conso ? absent(v, SOURCE_ESTIM[s] ?? s) : undefined,
      calcul: "L'estimation prend la première source fiable : la mesure Grid du mois si elle est proche des factures passées, sinon les 3 dernières factures, sinon un calcul à partir de la puissance du site, sinon la cible.",
      detail: s ? <DetailEstimation r={r} /> : undefined, source: SOURCE_ESTIMATION }; }
    case "typologie": return { titre: "Typologie et load", contexte, valeur: r.typology ? `${r.typology}${r.load_w ? ` · ${fmtInt(r.load_w)} W` : ""}` : "—", bref: "Type de site et puissance consommée, utilisés pour trouver la target.",
      motif: absent(r.typology, "Pas d'évaluation financière pour ce site ce mois."),
      calcul: "Typologie de facturation du site ; à défaut la typologie installée, puis la typologie commandée. Load du mois importé ; à défaut le load d'analyse du site ; à défaut le dernier load connu, 12 mois au plus ; à défaut le load mesuré du mois (données du Fuel, arrondi aux 500 W au-dessus) ; à défaut la puissance facturée par Aktivco.",
      lecture: ensemble(loadRepris, horsCatalogue), source: "Référentiel des sites et fichier des loads mensuels, repris dans l'évaluation financière du mois." };
    case "target": return { titre: "Conso target", contexte, valeur: fmtKwh(target), bref: "Consommation maximale prévue pour ce site sur le mois.",
      motif: absent(target, !r.typology ? "Pas d'évaluation financière pour ce site ce mois." : !r.load_w ? "Aucun load connu pour ce site sur les 12 derniers mois." : "Aucune règle du catalogue pour la typologie, la configuration et le load de ce site."),
      calcul: "Cible par jour du catalogue × jours du mois. Si le catalogue n'a qu'une cible au mois, elle est reprise telle quelle.",
      lignes: target !== null && jours ? [{ label: "Typologie et load", valeur: r.typology ?? "n.d.", note: r.load_w ? `${fmtInt(r.load_w)} W${mention ? `, ${mention}` : ""}` : undefined }, { label: "Soit par jour", valeur: `${dec(target / jours, 2)} kWh`, note: `sur ${jours} jours` },
        { label: "Target du mois", valeur: fmtKwh(target), fort: true }] : undefined,
      lecture: ensemble(loadRepris, horsCatalogue), source: SOURCE_TARGET };
    case "statut": return { titre: "Statut target", contexte, valeur: { OK: "Target OK", NOK: "Target NOK", NO_TARGET: "Sans target", NO_DATA: "Sans donnée" }[st.status], bref: "Dit si la consommation du site respecte sa target.", motif: sansTarget,
      calcul: `Target OK si la référence est inférieure ou égale à la target, Target NOK si elle la dépasse. ${REGLE_REFERENCE}`, lignes: referenceEtTarget, lecture: loadRepris, source: `Facture, mesure ou estimation de la ligne, et target du catalogue. ${SOURCE_TARGET}` };
    case "ecart_target": return { titre: "Écart avec la target", contexte, valeur: fmtPct(st.gapPct), bref: "De combien la consommation dépasse la target, ou reste en dessous.", motif: sansTarget,
      calcul: `Référence ÷ target − 1. ${REGLE_REFERENCE}`, lignes: referenceEtTarget, lecture: ensemble(`Positif : le site consomme plus que sa target. ${COULEUR_ECART}`, loadRepris), source: `Consommation de la ligne et target du catalogue. ${SOURCE_TARGET}` };
    case "bo": return { titre: "Analyse BO", contexte: `${r.site_id}${r.site_name ? ` · ${r.site_name}` : ""}`, valeur: bo?.categorie ?? "—", bref: "Analyse de la marge du site : catégorie, porteur de l'action et commentaire. Ce n'est pas un calcul, et elle ne dépend pas du mois de la ligne.",
      motif: bo ? undefined : "Aucune analyse pour ce site.", calcul: "La dernière analyse terminée dans l'application ; à défaut, celle de l'historique importé.",
      lignes: bo ? [{ label: "Porteur de l'action", valeur: bo.porteur || "n.d." }, ...(bo.commentaire ? [{ label: "Commentaire", valeur: "", note: bo.commentaire }] : [])] : undefined,
      source: bo?.origine === "application" ? "Demandes d'analyse BO d'EnerTrack." : "Demandes d'analyse BO d'EnerTrack, puis fichier « Analyse Marge.xlsx »." };
  }
}

// ─── KPIs de la période ──────────────────────────────────────────────────────
export type CleKpi = "facturee" | "mesuree" | "solaire" | "estimee" | "nok" | "ecart";
export type ContexteKpi = { rows: ConsoRow[]; periode: string; filtres: string[]; etat: "pret" | "calcul" | "echec"; limite: boolean; valeur: string };

/** Total par mois, ou par année au-delà de 12 mois. */
function parPeriode(rows: ConsoRow[], valeur: (r: ConsoRow) => number | null): LigneCalcul[] {
  const avec = rows.filter((r) => valeur(r) !== null), parAn = new Set(avec.map((r) => r.year * 100 + r.month)).size > 12;
  const groupes = new Map<number, ConsoRow[]>();
  for (const r of avec) { const k = parAn ? r.year : r.year * 100 + r.month; groupes.set(k, [...(groupes.get(k) ?? []), r]); }
  return [...groupes].sort(([a], [b]) => a - b).map(([k, l]) => ({ label: `${parAn ? k : fmtPeriod(Math.floor(k / 100), k % 100)} · ${fmtInt(new Set(l.map((r) => r.site_id)).size)} sites`, valeur: fmtKwh(sommeOuNull(l, valeur)) }));
}

export function explicationKpi(cle: CleKpi, c: ContexteKpi): Explication {
  const { rows } = c, sites = (l: ConsoRow[]) => new Set(l.map((r) => r.site_id)).size;
  const total = (libelle = "Total affiché"): LigneCalcul => ({ label: libelle, valeur: c.valeur, fort: true });
  const base = { contexte: [c.periode, ...c.filtres].join(" · "), valeur: c.valeur,
    motif: c.etat === "calcul" ? "Totaux en cours de calcul." : c.etat === "echec" ? "Les totaux n'ont pas pu être lus : cliquer sur « Actualiser »." : c.limite ? "Total limité aux 20 000 premières lignes : réduire la période ou filtrer." : undefined };
  const pret = c.etat === "pret";
  const vide = (v: number | null, motif: string) => (pret && v === null ? { motif } : {});
  const avec = (v: (r: ConsoRow) => number | null) => rows.filter((r) => v(r) !== null);
  const nbAnciens = avec((r) => (loadProvisoire(r.load_origine) ? maybeNum(r.conso_target) : null)).length;
  const anciensLoads: LigneCalcul[] = nbAnciens ? [{ label: "Dont target avec un load provisoire", valeur: fmtInt(nbAnciens), note: "load du mois pas encore importé : dernier load connu ou load mesuré" }] : [];
  const statuts = rows.map((r) => getTargetStatus(r)), compares = statuts.filter((s) => s.gapPct !== null);

  switch (cle) {
    case "facturee": { const l = parPeriode(rows, facturee); return { ...base, ...vide(sommeOuNull(rows, facturee), "Aucune facture sur la période choisie."), titre: "Facturée", bref: "Consommation facturée par Senelec sur toute la période choisie.",
      calcul: `Somme de la colonne « Conso facturée » de toutes les lignes (un site, un mois). ${REGLE_FACTURE}`, lignes: pret && l.length ? [...l, total()] : undefined, source: SOURCE_FACTURES }; }
    case "mesuree": { const g = avec((r) => maybeNum(r.fms_grid_kwh)), a = rows.filter((r) => maybeNum(r.fms_grid_kwh) === null && maybeNum(r.fms_acm_kwh) !== null), ramenes = g.filter((r) => r.fms_grid_ramene).length;
      return { ...base, ...vide(sommeOuNull(rows, mesuree), "Aucune mesure lue sur la période choisie."), titre: "Snowflake", bref: "Consommation mesurée sur les sites, sur toute la période choisie.",
        calcul: "Somme des mesures de chaque ligne : le Grid s'il existe, sinon l'ACM, jamais les deux. Cliquer sur une valeur du tableau montre comment elle est calculée.",
        lignes: pret && g.length + a.length ? [{ label: "Grid", valeur: fmtKwh(sommeOuNull(g, (r) => r.fms_grid_kwh)), note: `${fmtInt(g.length)} lignes, ${fmtInt(sites(g))} sites` },
          { label: "ACM, quand le Grid manque", valeur: fmtKwh(sommeOuNull(a, (r) => r.fms_acm_kwh)), note: `${fmtInt(a.length)} lignes, ${fmtInt(sites(a))} sites` }, ...(ramenes ? [{ label: "Lignes Grid ramenées au mois entier", valeur: fmtInt(ramenes), note: "des jours manquent dans la mesure" }] : []), total()] : undefined,
        lecture: "Ce total ne couvre pas les mêmes sites que « Facturée » : pour comparer, regarder l'écart site par site dans le tableau.", source: `Snowflake, rapport Grid (GRID_REPORT) et compteur AC (AC_METER). ${RELECTURE}` }; }
    case "solaire": { const p = (r: ConsoRow) => maybeNum(r.solar_kwh), l = parPeriode(rows, p), mesures = avec(p); return { ...base, ...vide(sommeOuNull(rows, p), "Aucune production solaire lue sur la période choisie."), titre: "Solaire",
      bref: "Énergie produite par les panneaux solaires sur toute la période choisie.", calcul: "Somme de la colonne « Solar kWh ». La cible affichée dessous est la somme de la colonne « Solar Target ».",
      lignes: pret && l.length ? [...l, total(), { label: "Cible des lignes mesurées", valeur: fmtKwh(sommeOuNull(mesures, cibleSolaire)), note: `${fmtInt(mesures.length)} lignes avec une production` },
        { label: "Cible affichée", valeur: fmtKwh(sommeOuNull(rows, cibleSolaire)), note: "toutes les lignes qui ont une cible, même sans production lue" }] : undefined,
      lecture: "Pour juger la production, la comparer à la cible des lignes mesurées.", source: `${SOURCE_SOLAIRE} Cible : typologie et load de chaque site.` }; }
    case "estimee": { const e = (r: ConsoRow) => maybeNum(r.conso_estimee_kwh), par = new Map<string, ConsoRow[]>();
      for (const r of avec(e)) { const s = r.source_estimation ?? "NC"; par.set(s, [...(par.get(s) ?? []), r]); }
      return { ...base, ...vide(sommeOuNull(rows, e), "Aucune estimation terminée sur la période choisie."), titre: "Estimée", bref: "Consommation estimée par EnerTrack sur toute la période choisie.",
        calcul: "Somme de la colonne « Conso estimée ». Chaque site est estimé avec la première source fiable : la mesure Grid, sinon les dernières factures, sinon la puissance du site, sinon la cible.",
        lignes: pret && par.size ? [...[...par].map(([s, l]) => ({ label: SOURCE_ESTIM[s] ?? s, valeur: fmtKwh(sommeOuNull(l, e)), note: `${fmtInt(l.length)} lignes` })), total()] : undefined,
        lecture: "Un mois peut être à la fois estimé et facturé : ne pas additionner les deux totaux.", source: SOURCE_ESTIMATION }; }
    case "nok": { const nb = (s: string) => fmtInt(statuts.filter((x) => x.status === s).length); return { ...base, titre: "Target NOK", bref: "Nombre de lignes (un site, un mois) qui consomment plus que leur target.",
      calcul: `Une ligne est NOK si sa référence dépasse sa target. ${REGLE_REFERENCE}`,
      lignes: pret ? [{ label: "Target NOK", valeur: nb("NOK"), fort: true }, { label: "Target OK", valeur: nb("OK") }, { label: "Sans target", valeur: nb("NO_TARGET") }, { label: "Sans donnée", valeur: nb("NO_DATA"), note: "target connue, mais aucune consommation" }, ...anciensLoads, { label: "Lignes de la période", valeur: fmtInt(rows.length) }] : undefined,
      lecture: "Un site qui dépasse sa target 3 mois de suite compte 3 fois.", source: `Consommations de l'écran et target du catalogue. ${SOURCE_TARGET}` }; }
    case "ecart": { const par = (s: TargetSource) => compares.filter((x) => x.source === s).length; return { ...base, ...vide(compares.length || null, "Aucune ligne n'a à la fois une consommation et une target."), titre: "Écart target",
      bref: "Écart moyen entre la consommation des sites et leur target.", calcul: `Pour chaque ligne : référence ÷ target − 1. Puis moyenne de ces écarts. ${REGLE_REFERENCE}`,
      lignes: pret && compares.length ? [...(["FACTUREE", "FMS", "ESTIMATION"] as const).filter((s) => par(s)).map((s) => ({ label: `Lignes comparées avec la conso ${LIBELLE_SOURCE[s]}`, valeur: fmtInt(par(s)) })),
        ...anciensLoads, { label: "Somme des écarts", valeur: fmtPct(compares.reduce((s, x) => s + x.gapPct!, 0)) }, { ...total("Écart moyen"), note: `somme des écarts ÷ ${fmtInt(compares.length)} lignes` }] : undefined,
      lecture: "Chaque ligne a le même poids : quelques petits sites très au-dessus de leur target peuvent tirer la moyenne vers le haut.", source: `Consommations de l'écran et target du catalogue. ${SOURCE_TARGET}` }; }
  }
}

// ─── Synthèse du mois ────────────────────────────────────────────────────────
export type CleSynthese = "facturee" | "mesuree" | "solaire" | "hors_target" | "sans_target";
export function explicationSynthese(cle: CleSynthese, d: ConsoSynthese, valeur: string, contexte: string): Explication {
  const k = d.kpis!, nb = (v: number | null | undefined) => (v == null ? "n.d." : fmtInt(v)), t = d.tolerance_pct, base = { contexte, valeur };
  const sites = { label: "Sites du mois", valeur: nb(k.nb_sites), note: "sites avec au moins une donnée ce mois" };
  switch (cle) {
    case "facturee": return { ...base, titre: "Facturé Sénélec", bref: "Consommation facturée par Senelec pour le mois.", calcul: `Somme des sites facturés. ${REGLE_FACTURE}`, lignes: [sites, { label: "Sites facturés", valeur: nb(k.nb_facturee) }, { label: "Total", valeur, fort: true }], source: SOURCE_FACTURES };
    case "mesuree": return { ...base, titre: "Mesuré Snowflake", bref: "Consommation mesurée sur les sites pour le mois.", calcul: "Somme des sites mesurés : le Grid s'il existe, sinon l'ACM.", lignes: [sites, { label: "Sites mesurés", valeur: nb(k.nb_efms) }, { label: "Total", valeur, fort: true }],
      lecture: "Les sites mesurés et les sites facturés ne sont pas les mêmes : comparer site par site.", source: `Snowflake, rapport Grid (GRID_REPORT) et compteur AC (AC_METER). ${RELECTURE}` };
    case "solaire": return { ...base, titre: "Solaire", bref: "Énergie produite par les panneaux solaires sur le mois.", calcul: "Somme des productions des sites mesurés. La cible ne compte que ces mêmes sites.",
      lignes: [{ label: "Sites mesurés", valeur: nb(k.nb_solaire) }, { label: "Production", valeur, fort: true }, { label: "Cible de ces sites", valeur: k.solaire_cible_kwh == null ? "n.d." : fmtKwh(k.solaire_cible_kwh) }], source: `${SOURCE_SOLAIRE} Cible : typologie et load de chaque site.` };
    case "hors_target": return { ...base, titre: "Sites hors target", bref: `Sites dont la consommation facturée s'écarte de plus de ${t} % de leur target, en plus ou en moins.`,
      calcul: `Consommation facturée ÷ target − 1, pour chaque site qui a une facture et une target. Hors target si l'écart dépasse ± ${t} %.`,
      lignes: [{ label: "Sites évalués", valeur: nb(k.evalues_target) }, { label: "Au-dessus de la target", valeur: nb(k.au_dessus) }, { label: "En dessous de la target", valeur: k.hors_target == null ? "n.d." : nb(k.hors_target - k.au_dessus) }, { label: "Hors target", valeur, fort: true }],
      lecture: `Règle différente du statut « Target NOK » du tableau, qui compte tout dépassement, même de 1 %, et jamais les sites en dessous.`, source: `Factures Senelec et target du catalogue. ${SOURCE_TARGET}` };
    case "sans_target": return { ...base, titre: "Sans target", bref: "Sites du mois pour lesquels aucune target n'est connue.", calcul: "Sites sans évaluation financière ce mois, ou sans règle du catalogue pour leur typologie, leur configuration et leur load.",
      lignes: [sites, ...(k.target_load_repris ? [{ label: "Target avec un load provisoire", valeur: nb(k.target_load_repris), note: "load du mois pas encore importé : dernier load connu ou load mesuré" }] : []), { label: "Sans target", valeur, fort: true }], source: SOURCE_TARGET };
  }
}
