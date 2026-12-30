// src/features/estimation/calculTexte.ts
//
// Référentiel et explications de l'Estimation GRID (algo v1.1), communs à l'onglet « Détail du calcul » et à son export
// Excel : les deux affichent exactement le même texte. Tout part des champs enregistrés par le moteur (EstimationBatch /
// EstimationResult) : aucun chiffre recalculé ni inventé ; une valeur absente donne « n.d. ».
// Dans les textes, **x** marque la valeur à mettre en gras à l'écran (retiré dans Excel).

import type { EstimationBatch, EstimationResult, SansSource, SourceProposee } from "@/features/estimation/api";
import { deMois } from "@/features/estimation/mois";

// ─── Formats ──────────────────────────────────────────────────────────────────
export const nf0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
export const num = (v: string | number | null | undefined) => (v === null || v === undefined || v === "" ? null : Number(v));
export const kwh = (v: string | number | null | undefined) => { const n = num(v); return n === null || isNaN(n) ? "n.d." : `${nf0.format(Math.round(n))} kWh`; };
export const fcfa = (v: string | number | null | undefined) => { const n = num(v); return n === null || isNaN(n) ? "n.d." : `${nf0.format(Math.round(n))} F`; };
export const pct = (x: number) => `${(x * 100).toFixed(1).replace(".", ",")} %`;
export const dec = (v: string | number | null | undefined, d = 4) => { const n = num(v); return n === null ? "n.d." : n.toFixed(d).replace(".", ","); };

// ─── Référentiel (algo v1.1, DEFAULT_PARAMS_ESTIMATION) ──────────────────────
export const ETAPES: { key: string; regle: string; conf: string; simple: string }[] = [
  { key: "1", regle: "Mesure FMS × K (à ±20 % de l'historique)", conf: "A",
    simple: "Le compteur FMS a mesuré le mois (≥ 20 jours) et la mesure est proche (±20 %) des factures Senelec passées : on la retient, corrigée par K pour parler en « kWh Senelec »." },
  { key: "2a", regle: "Historique Senelec (mesure rejetée, écart > 20 %)", conf: "B",
    simple: "Le compteur FMS a mesuré le mois, mais trop loin (> 20 %) des factures passées : on se méfie de la mesure et on prend la moyenne des dernières factures Senelec." },
  { key: "2b", regle: "Historique Senelec (pas de mesure exploitable)", conf: "B",
    simple: "Pas de mesure FMS utilisable (absente, moins de 20 jours, compteur à zéro ou pic) : on prend la moyenne des dernières factures Senelec." },
  { key: "3", regle: "Mesure FMS × K (pas d'historique, confirmée par l'ACM à ±10 %)", conf: "B",
    simple: "Pas de facture passée pour comparer, mais la mesure FMS est confirmée par l'énergie ACM à ±10 % : on la retient, corrigée par K." },
  { key: "4", regle: "Théorique : ACM, puis load du mois (Snowflake), load PwC/PwM, load proposé, load M−1 (× F), puis cible", conf: "C",
    simple: "Ni mesure fiable ni historique : on calcule une conso théorique à partir de la puissance du site (load en W × 24 h × jours), dans l'ordre de priorité des sources, puis la cible Aktivco en dernier recours." },
  { key: "NC", regle: "Aucune source : traitement manuel", conf: "—",
    simple: "Aucune source utilisable : le site doit être estimé à la main." },
  { key: "0", regle: "Hors périmètre (pas de redevance GRID)", conf: "—",
    simple: "Le site n'a pas de redevance GRID : il n'est pas estimé." },
];
export const ETAPE = Object.fromEntries(ETAPES.map(e => [e.key, e]));

export const CONTROLES: { code: string; label: string; ton: "warn" | "danger" | "info"; effet: string }[] = [
  { code: "PARTIAL_COVERAGE", label: "Couverture FMS < 20 jours (mesure écartée)", ton: "warn", effet: "La mesure n'est pas utilisée : trop peu de jours pour représenter le mois." },
  { code: "ZERO_METER", label: "Compteur à zéro (mesure < 5 % de la référence)", ton: "warn", effet: "La mesure n'est pas utilisée : le compteur semble bloqué ou débranché." },
  { code: "SPIKE", label: "Pic (mesure > 3 × la référence et > 5 000 kWh)", ton: "warn", effet: "La mesure n'est pas utilisée : valeur anormalement haute." },
  { code: "MEASURE_REJECTED", label: "Mesure rejetée : écart > 20 % avec l'historique", ton: "danger", effet: "L'historique Senelec est retenu à la place de la mesure (étape 2a)." },
  { code: "MEASURE_NOT_CONFIRMED", label: "Mesure sans historique non confirmée par l'ACM", ton: "danger", effet: "La mesure n'est pas retenue : on passe au calcul théorique (étape 4)." },
  { code: "THEO_GAP", label: "Écart > 40 % avec la théorique (signal seul)", ton: "info", effet: "Simple signal à vérifier ; ne change pas le calcul." },
  { code: "METER_UNDER", label: "Compteur FMS sous Senelec > 15 % (C27)", ton: "info", effet: "Le compteur FMS mesure moins que Senelec facture : signal de concordance." },
  { code: "METER_UNDER_PERSISTENT", label: "Sous-mesure FMS persistante (C27)", ton: "info", effet: "Même écart plusieurs mois de suite : compteur à faire vérifier." },
  { code: "METER_OVER", label: "Compteur FMS au-dessus de Senelec > 10 % (C27)", ton: "info", effet: "Le compteur FMS mesure plus que Senelec facture : signal de concordance." },
  { code: "METER_OVER_PERSISTENT", label: "Sur-mesure FMS persistante (C27)", ton: "info", effet: "Même écart plusieurs mois de suite : compteur à faire vérifier." },
  { code: "F_DEFAULT", label: "Facteur F par défaut (typologie inconnue)", ton: "info", effet: "La conso théorique utilise le facteur F par défaut, moins précis." },
  { code: "UNKNOWN_TARIFF", label: "Tarif inconnu : montant non calculé", ton: "danger", effet: "La conso est estimée mais le montant en F n'est pas calculé." },
  { code: "COSPHI_BONUS_NON_RETENU", label: "Bonus cos φ non repris (prudence)", ton: "info", effet: "Le site a un bonus cos φ moyen, mais pas sur chacune de ses 3 dernières factures : le bonus n'est pas anticipé." },
  { code: "COSPHI_NOT_MEASURED", label: "Cos φ non mesuré (part K2 tirée des factures)", ton: "info", effet: "La part d'énergie réactive (K2) vient des factures, pas d'une mesure." },
];
/** Postes du montant HTVA, chacun une seule fois (A6.4). Depuis le moteur 1.2.0 (montant_cosphi renseigné) : énergie seule,
 * abonnement = prime fixe + pénalité. Batch antérieur : montant_nrj contenait la prime fixe et montant_abonnement
 * = prime fixe + redevance + TCO ; on en retire la prime fixe pour ne pas la compter deux fois. Cos φ n.d. pour ces batchs. */
export function composantesMontant(r: Pick<EstimationResult, "montant_nrj" | "montant_abonnement" | "montant_redevance" | "montant_tco" | "montant_cosphi">) {
  const red = num(r.montant_redevance), tco = num(r.montant_tco), ab = num(r.montant_abonnement), nrj = num(r.montant_nrj);
  if (r.montant_cosphi !== null && r.montant_cosphi !== undefined) {
    return { energie: nrj, abonnement: ab, cosphi: num(r.montant_cosphi), redevance: red, tco };
  }
  const prime = ab !== null ? ab - (red ?? 0) - (tco ?? 0) : null;
  return { energie: nrj !== null && prime !== null ? nrj - prime : nrj, abonnement: prime, cosphi: null, redevance: red, tco };
}

const SOURCE_COSPHI: Record<string, string> = {
  BONUS: "bonus repris (présent sur chacune des 3 dernières factures)", MALUS: "malus des dernières factures",
  BONUS_NON_RETENU: "bonus non repris par prudence", NON_MESURE: "cos φ jamais mesuré : poste nul",
  REGLE_AUCUNE: "règle « aucun cos φ »", SANS_OBJET_BT: "sans objet en basse tension",
};

export const CONTROLE_LABEL: Record<string, string> = Object.fromEntries(CONTROLES.map(c => [c.code, c.label]));

export const SOURCE_THEO: Record<string, string> = {
  ACM: "énergie ACM", LOAD_AC: "load AC", LOAD_DC: "load du mois (Snowflake)", PWC: "load PwC", PWM: "load PwM",
  ANALYSIS_LOAD: "load proposé", LOAD_M1: "load du mois précédent", TARGET: "cible Aktivco",
};
export const CONF_COLOR: Record<string, string> = { A: "#059669", B: "#d97706", C: "#dc2626" };

// ─── Sites sans source : valeur proposée (services/sans_source.py) ────────────
export const SOURCE_PROPOSEE: Record<SourceProposee, string> = {
  COMPTEUR_NON_CONFIRME: "compteur Grid du mois, non confirmé", GRID_PARTIEL: "compteur Grid, mois incomplet", ACM_PARTIEL: "compteur AC, mois incomplet",
  MOIS_PRECEDENT: "dernier mois mesuré", CIBLE_DERNIER_LOAD: "cible avec un load provisoire",
};
const MANQUE: Record<string, string> = {
  FACTURE: "une facture Senelec", COMPTEUR: "une mesure du compteur", SANS_LOAD: "le load", SANS_TYPOLOGIE: "la typologie",
  SANS_CONFIGURATION: "la configuration (Indoor / Outdoor)", HORS_CATALOGUE: "sa typologie et son load dans le catalogue des cibles",
};
export const texteManque = (p: SansSource) => (p.manque ?? []).map(m => MANQUE[m] ?? m).join(", ") || "n.d.";
/** D'où vient la valeur proposée, avec les nombres qui l'ont produite. */
export function detailProposition(p: SansSource, jours: number | null | undefined): string {
  const k = p.k ? ` × K ${dec(p.k)}` : "", D = jours ?? "n.d.";
  switch (p.source) {
    case "COMPTEUR_NON_CONFIRME": return `Compteur Grid : ${kwh(p.mesure)} sur ${p.jours} j, ramenés à ${D} j${k}. Ni facture ni compteur AC pour le confirmer.`;
    case "GRID_PARTIEL": return `Compteur Grid : ${kwh(p.mesure)} sur ${p.jours} j seulement, × ${D} / ${p.jours}${k}.`;
    case "ACM_PARTIEL": return `Compteur AC : ${kwh(p.mesure)} sur ${p.jours} j seulement, × ${D} / ${p.jours}.`;
    case "MOIS_PRECEDENT": return `Conso mesurée ${p.mois ? deMois(p.mois) : ""} (${p.compteur === "ACM" ? "compteur AC" : "compteur Grid"}), par jour × ${D} j${k}.`;
    case "CIBLE_DERNIER_LOAD": return `Cible Aktivco avec ${p.load_origine === "MESURE" ? "le load mesuré" : p.load_origine === "FACTURE" ? "la puissance facturée" : "le dernier load connu"}${p.load_w ? ` : ${nf0.format(p.load_w)} W` : ""}${p.mois ? `, ${deMois(p.mois)}` : ""}.`;
    default: return "n.d.";
  }
}

/** Une ligne de la fiche : ok = contrôle réussi (vrai), échoué (faux) ou étape de calcul (null). */
export type Ligne = { ok: boolean | null; texte: string };

/** Étapes du calcul d'un site, dans l'ordre où le moteur les a appliquées. */
export function lignesCalcul(r: EstimationResult, batch: EstimationBatch): Ligne[] {
  const L: Ligne[] = [];
  const flags = new Set(r.indicateurs ?? []);
  const D = r.nb_jours_mois;
  const brute = num(r.mesure_brute_kwh), jours = r.mesure_jours ?? 0;
  const mesure = num(r.grid_conso_kwh), h = num(r.histo_kwh), acm = num(r.acm_conso_kwh);
  const theo = num(r.theorique_conso_kwh), cible = num(r.target_conso_kwh), conso = num(r.conso_estimee_kwh);

  if (r.etape === "0") return [{ ok: null, texte: "Site hors périmètre GRID (pas de redevance) : pas d'estimation." }];

  // 1. Mesure du mois
  if (brute === null || !jours) L.push({ ok: false, texte: "Pas de mesure FMS Grid sur la période." });
  else if (flags.has("PARTIAL_COVERAGE")) L.push({ ok: false, texte: `Mesure FMS sur ${jours} j < 20 j : mesure écartée (couverture insuffisante).` });
  else if (mesure !== null) L.push({ ok: true, texte: `Couverture ${jours} j ≥ 20 j → mesure du mois = ${kwh(brute)} × ${D} / ${jours} = **${kwh(mesure)}**` });

  // 2. Garde-fous
  if (mesure !== null) {
    const ref = h !== null ? `l'historique (${kwh(h)})` : cible !== null ? `la cible (${kwh(cible)})` : null;
    if (flags.has("ZERO_METER")) L.push({ ok: false, texte: `Compteur à zéro : mesure < 5 % de ${ref ?? "la référence"} → mesure écartée.` });
    else if (flags.has("SPIKE")) L.push({ ok: false, texte: `Pic : mesure > 3 × ${ref ?? "la référence"} et > 5 000 kWh → mesure écartée.` });
    else L.push({ ok: true, texte: ref ? `Ni compteur à zéro, ni pic par rapport à ${ref}.` : "Pas de référence (ni historique ni cible) : garde-fous non applicables." });
  }
  const mesureRetenue = mesure !== null && !flags.has("ZERO_METER") && !flags.has("SPIKE");

  // 3. Historique
  if (h !== null) {
    const s = r.s_utilise ? ` × S ${dec(r.s_utilise)}` : batch.s_saison ? ` × S ${dec(batch.s_saison)}` : "";
    L.push({ ok: true, texte: `Historique H = moyenne journalière des ${r.histo_nb_mois ?? "n.d."} dernière(s) facture(s) non nulle(s) × ${D} j${s} = **${kwh(h)}**` });
  } else L.push({ ok: false, texte: "Pas d'historique Senelec exploitable (aucune facture non nulle)." });

  // 4. Comparaison et étape
  if (mesureRetenue && h !== null && h > 0) {
    const e = Math.abs(mesure! / h - 1);
    L.push({ ok: e <= 0.2, texte: `|${kwh(mesure)} / ${kwh(h)} − 1| = ${pct(e)} ${e <= 0.2 ? "≤" : ">"} 20 % → étape ${e <= 0.2 ? "1 (mesure retenue)" : "2a (mesure rejetée, historique retenu)"}` });
  } else if (mesureRetenue && h === null) {
    if (acm !== null && mesure! > 0) {
      const e = Math.abs(acm / mesure! - 1);
      L.push({ ok: e <= 0.1, texte: `ACM ${kwh(acm)} face à la mesure : |${kwh(acm)} / ${kwh(mesure)} − 1| = ${pct(e)} ${e <= 0.1 ? "≤" : ">"} 10 % → ${e <= 0.1 ? "étape 3 (mesure confirmée)" : "mesure non confirmée"}` });
    } else L.push({ ok: false, texte: "Pas d'historique ni d'ACM pour confirmer la mesure : mesure non retenue." });
  }
  if (flags.has("THEO_GAP") && theo !== null) L.push({ ok: null, texte: `Signal : la mesure s'écarte de plus de 40 % de la théorique (${kwh(theo)}). Elle n'est pas rejetée pour autant.` });

  // 5. Conso retenue
  if (r.etape === "1" || r.etape === "3") {
    const ks = r.k_source === "SITE" ? `K du site (${r.k_periodes ?? "?"} période(s) facturée(s))` : "K réseau";
    L.push({ ok: null, texte: `Conso = ${kwh(mesure)} × ${ks} ${dec(r.k_utilise)} = **${kwh(conso)}**` });
  } else if (r.etape === "2a" || r.etape === "2b") {
    L.push({ ok: null, texte: `Conso = historique H = **${kwh(conso)}**` });
  } else if (r.etape === "4") {
    const src = r.load_source ?? "";
    let calc = SOURCE_THEO[src] ?? src;
    if (num(r.load_w) !== null) calc = `${SOURCE_THEO[src] ?? src} ${nf0.format(Math.round(num(r.load_w)!))} W × 24 h × ${D} j / 1 000${r.f_utilise ? ` × F ${dec(r.f_utilise, 3)}` : ""}`;
    L.push({ ok: null, texte: `Théorique (rang ${r.load_rang ?? "?"}) : ${calc} = **${kwh(conso)}**${flags.has("F_DEFAULT") ? " (F par défaut)" : ""}` });
  } else if (r.etape === "NC") {
    L.push({ ok: false, texte: "Aucune source utilisable (mesure, historique, loads, cible) : estimation à faire manuellement." });
    const p = r.diagnostic?.sans_source;
    if (p?.statut === "PROPOSE") L.push({ ok: null, texte: `Valeur proposée, hors provision tant que le Grid Manager ne l'a pas retenue : **${kwh(p.kwh)}**. ${detailProposition(p, D)}` });
    if (p?.statut === "SANS_DONNEE") L.push({ ok: false, texte: `Aucune donnée propre au site. Il manque : ${texteManque(p)}.` });
  }

  // 6. Montant
  const m = num(r.montant_estime);
  if (m !== null && m > 0) {
    const c = composantesMontant(r);
    const cos = c.cosphi === null ? "" : ` ${c.cosphi < 0 ? "−" : "+"} cos φ ${fcfa(Math.abs(c.cosphi))}${r.taux_cosphi != null && num(r.taux_cosphi) !== 0 ? ` (${dec(r.taux_cosphi, 2)} %)` : ""}${r.cosphi_source ? ` [${SOURCE_COSPHI[r.cosphi_source] ?? r.cosphi_source}]` : ""}`;
    L.push({ ok: null, texte: `Montant = énergie ${fcfa(c.energie)}${r.part_k2 ? ` (K2 ${pct(Number(r.part_k2))})` : ""} + prime fixe ${fcfa(c.abonnement)}${cos} + redevance ${fcfa(c.redevance)} + TCO ${fcfa(c.tco)} = **${fcfa(m)} HTVA**` });
  } else if (conso !== null && conso > 0) {
    L.push({ ok: false, texte: flags.has("UNKNOWN_TARIFF") ? "Montant non calculé : tarif du site inconnu." : "Montant non calculé." });
  }

  if (r.c27_ecart !== null && r.c27_ecart !== undefined) {
    const lab = [...flags].find(f => f.startsWith("METER_"));
    L.push({ ok: lab ? null : true, texte: `Concordance FMS / Senelec (C27) : écart ${pct(Number(r.c27_ecart))}${lab ? ` → ${CONTROLE_LABEL[lab] ?? lab}` : " (dans les seuils)"}` });
  }
  return L;
}

/** Texte sans les marqueurs de gras. */
/** Cible du site ; pour un lot calculé avant le 30/12/2026, celle relue dans le catalogue par comparer_nouveau_calcul. */
export const cibleSite = (r: EstimationResult) => num(r.target_conso_kwh) ?? r.diagnostic?.cible?.kwh ?? null;
export const sansGras = (t: string) => t.replace(/\*\*/g, "");
