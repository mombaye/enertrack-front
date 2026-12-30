// src/features/estimation/explicationsLot.ts
// Source et calcul des chiffres de l'onglet « Détail du calcul » d'un lot d'estimation (règles : estimation/algo_v1.py).
import type { Explication, LigneCalcul } from "@/components/Explication";
import type { EstimationBatch, SourcesLot } from "@/features/estimation/api";
import { ETAPE, SOURCE_THEO, dec, nf0 } from "@/features/estimation/calculTexte";
import { MOTIFS } from "@/features/grid-v11/RapportBatch";
import { loadProvisoire } from "@/features/financial/origineLoad";

export type CleLot = "k" | "s" | "conso" | "montant" | "mesure" | "acm" | "histo" | "theorique" | "cible";
export type StatsLot = { perimetre: number; etapes: Record<string, { n: number; kwh: number; montant: number; sansMontant: number }>;
  mesureRecue: number; mesure20: number; acm: number; histo: number; theo: Record<string, number>; theoTotal: number; cible: number };

const ORIGINE: Record<string, string> = { CALCULE: "calculé sur les sites du mois", FORCE: "valeur imposée dans les paramètres", DEFAUT: "valeur par défaut : moins de 100 sites utilisables" };
const LOT = "Lot d'estimation du mois. Les chiffres ne changent que si l'estimation est relancée.";
const SOURCE_LOADS = "Loads des sites (Snowflake, sinon fichiers PwC et PwM importés, référentiel, mois précédent) et ACM.";
const FMS = "Snowflake, rapport Grid : index du compteur du site, lu au moment du calcul.";

export function explicationLot(cle: CleLot, batch: EstimationBatch, s: StatsLot, valeur: string): Explication {
  const base = { contexte: batch.label, valeur }, n = (v: number) => nf0.format(v);
  const sur = (label: string, v: number): LigneCalcul[] => [{ label: "Sites dans le périmètre", valeur: n(s.perimetre) }, { label, valeur: n(v), fort: true }, { label: "Sans cette source", valeur: n(s.perimetre - v) }];
  const parEtape = (v: (e: StatsLot["etapes"][string]) => string): LigneCalcul[] => Object.entries(s.etapes).filter(([, e]) => e.n).sort(([a], [b]) => a.localeCompare(b))
    .map(([k, e]) => ({ label: k ? `Étape ${k}` : "Étape non enregistrée", valeur: v(e), note: `${n(e.n)} sites` }));
  switch (cle) {
    case "k": return { ...base, titre: "K réseau", bref: "Coefficient qui convertit une mesure du compteur FMS en kWh facturés par Senelec.", motif: batch.k_reseau ? undefined : "Lot calculé avant l'algorithme actuel.",
      calcul: "Pour chaque site : facture ÷ mesure FMS sur la même période. K est la valeur du milieu (médiane) de tous ces rapports, gardée entre 0,95 et 1,10. Avec moins de 100 sites, K = 1.",
      lignes: batch.k_reseau ? [{ label: "Origine", valeur: "", note: ORIGINE[batch.k_origine ?? ""] ?? "non enregistrée" }, { label: "Sites utilisés", valeur: batch.k_nb_sites == null ? "n.d." : n(batch.k_nb_sites) }, { label: "K réseau", valeur, fort: true }] : undefined,
      lecture: "K = 1,04 : Senelec facture en moyenne 4 % de plus que ce que mesure le compteur. Un site avec assez de factures a son propre K.", source: `${FMS} Factures Senelec des périodes passées.` };
    case "s": return { ...base, titre: "S saison", bref: "Coefficient qui corrige l'historique des factures selon la saison.", motif: batch.s_saison ? undefined : "Lot calculé avant l'algorithme actuel.",
      calcul: "Sur l'année précédente, pour chaque site : conso par jour du même mois ÷ moyenne des 3 mois d'avant. S est la valeur du milieu (médiane) de ces rapports, gardée entre 0,90 et 1,10. Avec moins de 100 sites, S = 1.",
      lignes: batch.s_saison ? [{ label: "Origine", valeur: "", note: ORIGINE[batch.s_origine ?? ""] ?? "non enregistrée" }, { label: "Sites utilisés", valeur: batch.s_nb_sites == null ? "n.d." : n(batch.s_nb_sites) },
        ...(batch.s_brut ? [{ label: "Avant limites", valeur: dec(batch.s_brut) }] : []), { label: "S retenu", valeur, fort: true }] : undefined,
      lecture: "S = 1,03 : ce mois consomme d'habitude 3 % de plus que les 3 mois d'avant.", source: "Factures Senelec de l'année précédente." };
    case "conso": return { ...base, titre: "Conso estimée", bref: "Consommation estimée de tous les sites du lot.", calcul: "Somme des consommations retenues, site par site. L'étape dit quelle source a été utilisée.",
      lignes: [...parEtape((e) => (e.kwh ? `${n(Math.round(e.kwh))} kWh` : "—")), { label: "Total", valeur, fort: true }], lecture: "Un site non calculable n'est pas compté : il ne vaut pas 0.", source: LOT };
    case "montant": return { ...base, titre: "Montant HTVA", bref: "Montant hors TVA estimé pour tous les sites du lot.", calcul: "Pour chaque site : énergie + prime fixe + cos φ + redevance + TCO, avec le tarif Senelec du site. Puis somme des sites.",
      lignes: [...parEtape((e) => (e.montant ? `${n(Math.round(e.montant))} F` : "—")), { label: "Total", valeur, fort: true }], lecture: "Un site dont le tarif est inconnu a une consommation estimée, mais pas de montant : il manque dans ce total.",
      source: `${LOT} Grille tarifaire Senelec et tarif de chaque site.` };
    case "mesure": return { ...base, titre: "Mesure FMS Grid reçue", bref: "Sites dont le compteur a envoyé au moins un jour de mesure ce mois.", calcul: "Une mesure est utilisée seulement avec 20 jours ou plus. Elle est alors ramenée au mois : mesure × jours du mois ÷ jours mesurés.",
      lignes: [...sur("Mesure reçue", s.mesureRecue), { label: "Dont 20 jours ou plus", valeur: n(s.mesure20), note: "utilisables pour l'estimation" }], source: FMS };
    case "acm": return { ...base, titre: "ACM (20 jours ou plus)", bref: "Sites dont le compteur AC a assez de jours pour servir de contrôle.", calcul: "L'ACM confirme une mesure Grid quand le site n'a pas de facture passée : l'écart entre les deux doit rester sous 10 %.",
      lignes: sur("ACM utilisable", s.acm), source: "Snowflake, compteur AC (AC_METER), lu au moment du calcul." };
    case "histo": return { ...base, titre: "Historique Senelec", bref: "Sites qui ont au moins une facture passée non nulle.", calcul: "Historique = conso moyenne par jour des 3 dernières factures non nulles × jours du mois × S saison.",
      lignes: sur("Avec historique", s.histo), source: "Factures Senelec importées dans EnerTrack." };
    case "theorique": return { ...base, titre: "Conso théorique", bref: "Sites dont la consommation peut être calculée à partir de leur puissance.", calcul: "Puissance (W) × 24 h × jours ÷ 1 000, corrigée par le facteur F de la typologie. La première source disponible est prise : ACM, load du mois sur Snowflake, load PwC ou PwM importé, load proposé, load du mois précédent, puis cible.",
      lignes: [...Object.entries(s.theo).map(([k, v]) => ({ label: SOURCE_THEO[k] ?? k, valeur: n(v) })), { label: "Total", valeur: n(s.theoTotal), fort: true }], source: SOURCE_LOADS };
    case "cible": return { ...base, titre: "Cible Aktivco", bref: "Sites qui ont une consommation cible au catalogue.", calcul: "La cible est utilisée en dernier recours, quand aucune autre source n'existe.", lignes: sur("Avec une cible", s.cible), source: "Catalogue « Redevance et Cible Aktivco », le même que dans Suivi Conso." };
  }
}

/** Cartes du haut : sites estimés avec chaque source (bref), et ce que veut dire « avoir la donnée » (donnee). */
const SOURCES_LOT = {
  ACM: { cle: "acm", titre: "ACM (compteur AC)", bref: "Sites estimés directement avec le compteur AC.", donnee: "au moins 20 jours de mesure du compteur AC ce mois", sinon: "sert de contrôle", etapes: [],
    calcul: "Le calcul en vigueur ne prend pas l'ACM directement : il confirme la mesure Grid d'un site sans facture, ou alimente le calcul théorique. C'est pourquoi beaucoup de sites ont un ACM, mais presque aucun n'est estimé avec. L'onglet « Nouveau calcul » l'utilise directement.", source: "Snowflake, compteur AC (AC_METER)." },
  Grid: { cle: "grid", titre: "Mesure Grid", bref: "Sites estimés avec la mesure du compteur Grid.", donnee: "au moins 20 jours de mesure du compteur Grid ce mois", sinon: "", etapes: ["1", "3"],
    calcul: "Conso = mesure du mois × K. Elle est retenue si elle est à 20 % au plus des factures passées. Sans facture passée, l'ACM doit la confirmer à 10 % près.", source: FMS },
  Historique: { cle: "historique", titre: "Historique Senelec", bref: "Sites estimés avec leurs factures Senelec passées.", donnee: "au moins une facture Senelec passée", sinon: "", etapes: ["2a", "2b"],
    calcul: "Conso moyenne par jour des 3 dernières factures non nulles × jours du mois × S saison. Utilisé quand la mesure manque ou s'éloigne trop des factures.", source: "Factures Senelec importées dans EnerTrack." },
  Cible: { cle: "cible", titre: "Cible Aktivco", bref: "Sites estimés avec leur cible de consommation, faute de mieux.", donnee: "une cible au catalogue, la même que dans Suivi Conso", sinon: "sert en dernier recours", etapes: [],
    calcul: "Cible par jour du catalogue (typologie, Indoor ou Outdoor, load du site) × jours du mois. Elle sert à estimer un site en dernier recours, sans mesure fiable, ni facture passée, ni puissance connue.", source: "Catalogue « Redevance et Cible Aktivco » et loads des sites importés dans EnerTrack." },
  "Théorique": { cle: "theorique", titre: "Calcul théorique", bref: "Sites estimés à partir de leur puissance.", donnee: "une puissance connue ou un ACM", sinon: "", etapes: [],
    calcul: "Puissance (W) × 24 h × jours ÷ 1 000, corrigée par le facteur F de la typologie. Utilisé quand il n'y a ni mesure fiable ni facture passée.", source: SOURCE_LOADS },
  NC: { cle: "nc", titre: "Non calculables", bref: "Sites sans aucune source utilisable : à estimer à la main.", donnee: "", sinon: "", etapes: [],
    calcul: "Aucune source (ni mesure, ni facture passée, ni puissance, ni cible), ou un blocage comme un contrat Senelec absent. Ces sites n'ont pas de consommation estimée : ils ne valent pas 0.", source: "Rapport du lot d'estimation." },
} satisfies Record<string, { cle: keyof SourcesLot; titre: string; bref: string; donnee: string; sinon: string; etapes: string[]; calcul: string; source: string }>;
export type SourceLot = keyof typeof SOURCES_LOT;

const ORIGINE_LOAD: Record<string, string> = { MOIS: "Avec le load du mois", REFERENTIEL: "Avec le load du référentiel", MESURE: "Avec le load mesuré du mois", DERNIER_CONNU: "Avec le dernier load connu", FACTURE: "Avec la puissance facturée" };
const SANS_CIBLE: Record<string, string> = { SANS_LOAD: "Sans cible : aucun load sur 12 mois", SANS_TYPOLOGIE: "Sans cible : typologie absente", SANS_CONFIGURATION: "Sans cible : Indoor ou Outdoor absent",
  HORS_CATALOGUE: "Sans cible : absent du catalogue" };

/** Sites à estimer : le lot sans les sites hors périmètre. Chaque site est estimé avec une seule source. */
export const perimetreLot = (b: EstimationBatch) => b.total - (b.count_hors_scope ?? 0);

/** Sites qui ont la donnée ; null si le mois a été estimé avec un ancien calcul, qui ne l'enregistrait pas. */
export const donneesSource = (cle: SourceLot, d: SourcesLot) => { const s = d[SOURCES_LOT[cle].cle]; return typeof s === "number" ? s : s.donnees; };

/** Petite ligne d'une carte. Une source qui n'a servi à estimer aucun site dit à quoi elle sert. */
export function disponibiliteSource(cle: SourceLot, estimes: number, d: SourcesLot): string {
  const nb = donneesSource(cle, d), role = estimes === 0 ? SOURCES_LOT[cle].sinon : "";
  return nb === null ? "Donnée disponible : n.d." : `Donnée disponible : ${nf0.format(nb)} site${nb > 1 ? "s" : ""}${role ? `, ${role}` : ""}`;
}

export function explicationSourceLot(cle: SourceLot, batch: EstimationBatch, estimes: number, d?: SourcesLot): Explication {
  const { titre, bref, donnee, etapes, calcul, source } = SOURCES_LOT[cle], n = (v: number) => nf0.format(v);
  const avecDonnees = !!d && cle !== "NC", nb = avecDonnees ? donneesSource(cle, d) : null, base = perimetreLot(batch);
  const parEtape: LigneCalcul[] = batch.repartition_etapes ? etapes.map((k) => ({ label: `Étape ${k}`, valeur: n(batch.repartition_etapes?.[k] ?? 0), note: ETAPE[k]?.regle })) : [];
  // Le rapport compte aussi, par motif, les sites avec une conso mais sans montant : détail montré seulement s'il correspond à la carte.
  const parMotif = Object.entries((cle === "NC" && batch.rapport?.nc_par_motif) || {}), somme = parMotif.reduce((t, [, v]) => t + v, 0);
  const motifs: LigneCalcul[] = somme === estimes ? parMotif.map(([k, v]) => ({ label: MOTIFS[k] ?? k, valeur: n(v) })) : [];
  const detail: LigneCalcul[] = !d ? [] : cle === "ACM" ? [{ label: "Mesure Grid confirmée par l'ACM", valeur: n(d.acm.confirme) }, { label: "Calcul théorique fait avec l'ACM", valeur: n(d.acm.theorique) }]
    : cle === "Cible" ? [...Object.entries(d.cible.origines).map(([k, v]) => ({ label: ORIGINE_LOAD[k] ?? k, valeur: n(v), note: loadProvisoire(k) ? "load du mois pas importé : cible montrée, pas utilisée pour estimer" : undefined })),
      ...Object.entries(d.cible.motifs).map(([k, v]) => ({ label: SANS_CIBLE[k] ?? k, valeur: n(v) }))] : [];
  return { titre, bref, calcul, source, contexte: batch.label, valeur: `${n(estimes)} site${estimes > 1 ? "s" : ""}`,
    lignes: [...parEtape, ...motifs, { label: cle === "NC" ? "Sites à estimer à la main" : "Sites estimés avec cette source", valeur: n(estimes), fort: true },
      { label: "Sites du périmètre", valeur: n(base) }, ...(base > 0 ? [{ label: "Part du périmètre", valeur: `${dec((estimes / base) * 100, 1)} %`, note: `${n(estimes)} ÷ ${n(base)}` }] : []),
      ...(avecDonnees ? [{ label: "Sites qui ont la donnée", valeur: nb === null ? "n.d." : n(nb), fort: true, note: nb === null ? "mois estimé avec un ancien calcul, qui ne l'enregistrait pas" : donnee }] : []), ...detail],
    lecture: avecDonnees ? "Chaque site est estimé avec une seule source : les cartes s'additionnent. Mais un site peut avoir plusieurs données à la fois, donc « Sites qui ont la donnée » ne s'additionne pas." : undefined };
}
