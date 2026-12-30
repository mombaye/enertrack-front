// src/features/estimation/nouveauCalcul.ts
// Textes du nouveau calcul (v1.2), affiché à côté de l'estimation en vigueur. Règles : estimation/algo_v12.py.
// Tout part des valeurs enregistrées par le serveur : rien n'est recalculé ici.
import type { NouveauCalculSite, SiteNouveauCalcul } from "@/features/estimation/api";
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
  L.push({ label: methode(v.etape), valeur: kwh(v.kwh), fort: true });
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
