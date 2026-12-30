// src/features/estimation/nouveauCalcul.ts
// Textes du nouveau calcul (v1.2), affiché à côté de l'estimation en vigueur. Règles : estimation/algo_v12.py.
// Tout part des valeurs enregistrées par le serveur : rien n'est recalculé ici.
import { deMois, libelleLot, majuscule } from "@/features/estimation/LotsEstimation";
import type { JustesseMois, NouveauCalculSite, SeuilsAlgos, SiteNouveauCalcul } from "@/features/estimation/api";
import type { Explication, LigneCalcul } from "@/components/Explication";
import { dec, kwh, nf0, pct } from "@/features/estimation/calculTexte";

export const METHODES: Record<string, { nom: string; regle: string }> = {
  M2: { nom: "Deux compteurs", regle: "Le compteur Grid et le compteur AC donnent la même consommation, une fois corrigés de leur écart habituel avec la facture : on prend leur moyenne." },
  M1: { nom: "Un compteur", regle: "Le compteur garde toujours le même écart avec la facture : on prend sa mesure, corrigée de cet écart." },
  MF: { nom: "Compteur et facture", regle: "Le compteur est moins régulier mais reste proche de la dernière facture : on prend la moyenne des deux." },
  F: { nom: "Dernière facture", regle: "Pas de compteur utilisable : on prend la dernière facture Senelec, ramenée aux jours du mois. Si les deux dernières factures se compensent (trop facturé puis rattrapé), on prend la moyenne des trois." },
  NC: { nom: "Sans facture", regle: "Aucune facture passée : le nouveau calcul ne donne pas de valeur." },
};
export const methode = (e: string | null | undefined) => METHODES[e ?? "NC"]?.nom ?? e ?? "n.d.";

// ─── Les deux calculs expliqués (MethodeCalculTab.tsx) ───────────────────────
/** Valeurs par défaut du serveur (algo_v1.py, algo_v12.py), si la réponse ne donne pas encore les seuils du mois. */
export const SEUILS: SeuilsAlgos = { jours_mesure: 20, histo_nb: 3, histo_ecart: .2, acm_ecart: .1, k_max: 1.25, nb_periodes: 3, nb_periodes_min: 2,
  rapport: [.3, 3], stabilite: .05, stabilite_facture: .1, accord_facture: .15, accord_compteurs: .1, garde: [.5, 2], rattrapage: .1, malus_facture: -16 };
/** Un cas du calcul : ``codes`` = étapes enregistrées qui y correspondent. */
export interface EtapeAlgo { codes: string[]; nom: string; si: string; alors: string }
const p = (v: number) => `${(v * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;
const x = (v: number) => v.toLocaleString("fr-FR", { maximumFractionDigits: 2 });

export const calculEnVigueur = (s: SeuilsAlgos): { idee: string; etapes: EtapeAlgo[] } => ({
  idee: `Il se fie d'abord à la moyenne des ${s.histo_nb} dernières factures. Un compteur qui s'en éloigne est écarté.`,
  etapes: [
    { codes: ["1"], nom: "Compteur proche des factures", si: `Le compteur Grid est à ${p(s.histo_ecart)} au plus de la moyenne des ${s.histo_nb} dernières factures.`, alors: "On prend la mesure × K, le rapport habituel facture ÷ compteur." },
    { codes: ["2a", "2b"], nom: "Compteur absent ou trop loin", si: `Moins de ${s.jours_mesure} jours de mesure, compteur à zéro, ou écart de plus de ${p(s.histo_ecart)}.`, alors: `On prend la moyenne des ${s.histo_nb} dernières factures × S, l'effet de la saison.` },
    { codes: ["3"], nom: "Pas de facture, deux compteurs d'accord", si: `Les compteurs Grid et AC donnent la même consommation à ${p(s.acm_ecart)} près.`, alors: "On prend la mesure du compteur Grid × K." },
    { codes: ["4"], nom: "Pas de facture ni de compteur confirmé", si: "Il reste le compteur AC seul, la puissance du site (load) ou la cible Aktivco.", alors: "On prend le compteur AC, sinon le load × 24 h × jours du mois (corrigé par F), sinon la cible." },
    { codes: ["NC"], nom: "Aucune donnée", si: "Rien de tout cela n'est disponible.", alors: "Pas de valeur : traitement manuel." },
  ],
});

export const nouveauCalcul = (s: SeuilsAlgos): { idee: string; etapes: EtapeAlgo[] } => ({
  idee: "Il regarde si le compteur se trompe toujours de la même façon. Si oui, il corrige sa mesure et s'en sert. Sinon, il reprend la dernière facture.",
  etapes: [
    { codes: ["M2"], nom: METHODES.M2.nom, si: `Chaque compteur garde le même écart avec les ${s.nb_periodes} dernières factures, à ${p(s.stabilite)} près. Une fois corrigés, ils sont d'accord à ${p(s.accord_compteurs)} près.`, alors: "On prend la moyenne des deux mesures corrigées." },
    { codes: ["M1"], nom: METHODES.M1.nom, si: "Un seul compteur est aussi régulier, ou les deux se contredisent.", alors: "On prend la mesure corrigée du compteur le plus régulier." },
    { codes: ["MF"], nom: METHODES.MF.nom, si: `Le compteur est régulier à ${p(s.stabilite_facture)} près et tombe à ${p(s.accord_facture)} au plus de la dernière facture.`, alors: "On prend la moyenne de la mesure corrigée et de la dernière facture." },
    { codes: ["F"], nom: METHODES.F.nom, si: `Aucun compteur n'est assez régulier, sa mesure couvre moins de ${s.jours_mesure} jours, ou le résultat sort de ${x(s.garde[0])} à ${x(s.garde[1])} fois la dernière facture.`, alors: "On prend la dernière facture, ramenée aux jours du mois. Si Senelec a trop facturé puis rattrapé, ou l'inverse : moyenne des 3 dernières." },
    { codes: ["NC"], nom: METHODES.NC.nom, si: "Le site n'a aucune facture passée.", alors: "Pas de valeur : le site est à revoir." },
  ],
});

export const DIFFERENCES = (s: SeuilsAlgos): { sujet: string; avant: string; apres: string }[] => [
  { sujet: "Compteur décalé de la facture", avant: `Écarté dès que l'écart dépasse ${p(s.histo_ecart)}, même s'il est toujours le même.`, apres: "Gardé si l'écart est toujours le même : la mesure est corrigée de cet écart." },
  { sujet: "Factures utilisées", avant: `Moyenne des ${s.histo_nb} dernières : elle suit les changements en retard.`, apres: `La dernière, plus proche du mois. La moyenne des 3 dernières ne sert que si les deux dernières s'écartent en sens opposés de plus de ${p(s.rattrapage)}.` },
  { sujet: "Compteur AC", avant: "Utilisé seulement si le site n'a pas de facture.", apres: "Utilisé au même titre que le compteur Grid." },
  { sujet: "Correction du compteur", avant: `Coefficient K du site s'il est stable, sinon celui du réseau. Compteur écarté si K dépasse ${x(s.k_max)}.`, apres: `Rapport facture ÷ mesure propre au site, sur ${s.nb_periodes_min} périodes au moins, accepté de ${x(s.rapport[0])} à ${x(s.rapport[1])}.` },
  { sujet: "Site sans facture", avant: "Estimé quand même : compteurs, load ou cible.", apres: "Pas de valeur : le site est à revoir." },
  { sujet: "Note de confiance", avant: "Barème de points fixé à l'avance.", apres: "Part des sites tombés à ±10 % de leur facture, mesurée d'août à octobre 2026." },
];

/** Part de sites justes sur les mois facturés calculés avec la version en vigueur, pondérée par le nombre de sites. null : rien à comparer. */
export function bilanJustesse(mois: JustesseMois[]): { periode: string; actuel: number; nouveau: number } | null {
  const m = mois.filter(x => x.version_actuelle && x.actuel.part_10pct != null && x.nouveau.part_10pct != null);
  if (!m.length) return null;
  const n = m.reduce((a, x) => a + x.nouveau.nb_sites, 0), part = (q: "actuel" | "nouveau") => m.reduce((a, x) => a + x[q].part_10pct! * x[q].nb_sites, 0) / n;
  const nom = (x: JustesseMois) => `${x.year}-${String(x.month).padStart(2, "0")}`;
  return { periode: m.length > 1 ? `${majuscule(deMois(nom(m[0])))} à ${libelleLot(m[m.length - 1])}` : `En ${libelleLot(m[0])}`, actuel: part("actuel"), nouveau: part("nouveau") };
}

export const A_REVOIR: Record<string, string> = {
  SANS_FACTURE: "Aucune facture passée", FACTURE_M1_ABSENTE: "Facture du mois précédent absente", INDEX_RECULE: "Index du compteur AC revenu en arrière",
  COMPTEUR_ZERO: "Compteur à zéro", MESURE_PARTIELLE: "Mesure de moins de 20 jours", SANS_MESURE: "Aucune mesure", COMPTEUR_INSTABLE: "Compteur irrégulier face aux factures",
};

export const signe = (v: number | null | undefined) => (v == null ? "n.d." : `${v > 0 ? "+" : ""}${pct(v)}`);
const NOM = { grid: "Compteur Grid", acm: "Compteur AC" } as const;
const jourFr = (d: string) => d.split("-").reverse().join("/");

/** Étapes du nouveau calcul d'un site, avec ses chiffres. */
export function lignesNouveauCalcul(v: NouveauCalculSite): LigneCalcul[] {
  const L: LigneCalcul[] = [];
  for (const cle of ["grid", "acm"] as const) {
    const c = v.compteurs[cle];
    L.push({
      label: NOM[cle], valeur: c.corrigee != null ? kwh(c.corrigee) : "non utilisé",
      note: c.mesure == null ? (cle === "acm" && v.acm_reculs ? "Index revenu en arrière dans le mois." : "Pas de mesure sur 20 jours ou plus.")
        : c.k == null ? `Mesure ${kwh(c.mesure)}, sans facture comparable pour la corriger.`
        : `Mesure ${kwh(c.mesure)} × ${dec(c.k)} (facture ÷ mesure sur ${c.n} période${c.n > 1 ? "s" : ""}, écart maximal ${c.ecart == null ? "n.d." : pct(c.ecart)})`,
    });
  }
  const f = v.facture;
  L.push(f ? { label: "Dernière facture", valeur: kwh(f.kwh), note: `${f.numero ? `N° ${f.numero}` : "Facture"}${f.fin ? ` au ${jourFr(f.fin)}` : ""}, ramenée aux jours du mois${f.recente ? "" : " — la facture du mois précédent manque"}` }
    : { label: "Dernière facture", valeur: "aucune" });
  if (f?.rattrapage && v.etape === "F") L.push({ label: "Moyenne des 3 dernières factures", valeur: kwh(f.moyenne), note: "Les deux dernières s'écartent de la précédente en sens opposés de plus de 10 % : trop facturé puis rattrapé, ou l'inverse." });
  if (v.motif === "MESURE_LOIN_FACTURE") L.push({ label: "Mesure écartée", valeur: "", note: "Une fois corrigée, elle est hors de 0,5 à 2 fois la dernière facture." });
  L.push({ label: `Résultat : ${methode(v.etape).toLowerCase()}`, valeur: kwh(v.kwh), fort: true });
  return L;
}

export function explicationNouveauCalcul(s: SiteNouveauCalcul, mois: string): Explication {
  const v = s.detail;
  return {
    titre: `Nouveau calcul · ${s.site_id ?? "site inconnu"}`, contexte: `${s.site_name ? `${s.site_name} · ` : ""}${mois}`, valeur: kwh(v.kwh),
    motif: v.kwh == null ? "Aucune facture Senelec passée pour ce site." : undefined,
    bref: METHODES[v.etape ?? "NC"].regle,
    calcul: `Calcul en vigueur : ${kwh(s.actuel_kwh)}${s.etape_actuelle ? ` (étape ${s.etape_actuelle})` : ""}${s.ecart != null ? `, soit ${signe(s.ecart)} avec le nouveau` : ""}.`,
    lignes: lignesNouveauCalcul(v),
    lecture: v.score == null ? undefined : `Justesse attendue ${nf0.format(v.score)} % : c'est la part des sites dans la même situation tombés à ±10 % de leur facture, d'août à octobre 2026.`,
    source: "Snowflake (compteur Grid et compteur AC) et factures Senelec importées dans EnerTrack.",
  };
}
