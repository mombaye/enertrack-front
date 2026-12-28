// src/features/estimation/exportDetailCalcul.ts
//
// Export Excel de l'onglet « Détail du calcul » : explique, en français simple, comment chaque site a été estimé.
// Feuilles : Lisez-moi (méthode et vocabulaire), Synthèse du mois, Étapes, Contrôles, Sites (une ligne par site, avec le
// choix fait et pourquoi) et Calcul pas à pas (une ligne par étape de calcul de chaque site, même texte que la fiche à
// l'écran). Seulement les champs enregistrés par le moteur : rien n'est recalculé ; une valeur absente reste vide / « n.d. ».

import * as XLSX from "xlsx";
import type { EstimationBatch, EstimationResult } from "@/features/estimation/api";
import { CONTROLES, CONTROLE_LABEL, ETAPE, ETAPES, SOURCE_THEO, composantesMontant, lignesCalcul, num, sansGras } from "@/features/estimation/calculTexte";

type Cell = string | number | null;
const n = (v: string | number | null | undefined): number | null => { const x = num(v); return x === null || isNaN(x) ? null : Math.round(x * 100) / 100; };
/** Coefficients (K, S, F, écart C27) : 4 décimales, comme à l'écran. */
const coef = (v: string | number | null | undefined): number | null => { const x = num(v); return x === null || isNaN(x) ? null : Math.round(x * 1e4) / 1e4; };
const origine = (o?: string | null) => (o === "CALCULE" ? "calculé sur le mois" : o === "FORCE" ? "forcé manuellement" : o === "DEFAUT" ? "valeur par défaut" : o || "n.d.");

/** Phrase simple : quelle source a été retenue pour le site, et pourquoi. */
export function choixSite(r: EstimationResult): string {
  if (!r.etape) return "Calculé avant l'algorithme v1 : étape non enregistrée (relancer l'estimation du mois pour avoir le détail).";
  const e = ETAPE[r.etape];
  const ctl = (r.indicateurs ?? []).filter(f => CONTROLE_LABEL[f]).map(f => CONTROLE_LABEL[f]);
  return `Étape ${r.etape}${e?.conf && e.conf !== "—" ? ` (confiance ${e.conf})` : ""} : ${e?.simple ?? r.etape}${ctl.length ? ` Contrôles : ${ctl.join(" ; ")}.` : ""}`;
}

const LISEZ_MOI: Cell[][] = [
  ["ESTIMATION GRID — DÉTAIL DU CALCUL"],
  [],
  ["À quoi sert ce fichier ?", "Il explique, site par site, comment la consommation électrique GRID (Senelec) du mois a été estimée, quelle source a été choisie et pourquoi, puis comment le montant en F CFA a été calculé."],
  ["Comment le lire ?", "1) Cette feuille : la méthode et le vocabulaire. 2) « Synthèse du mois » : les coefficients et les totaux. 3) « Étapes » : les règles et le nombre de sites par règle. 4) « Contrôles » : les vérifications automatiques. 5) « Sites » : une ligne par site avec le choix fait. 6) « Calcul pas à pas » : le détail de chaque site, dans l'ordre du calcul (filtrer sur un site)."],
  ["Valeur vide ou « n.d. »", "La donnée n'existe pas (jamais remplacée par 0)."],
  [],
  ["VOCABULAIRE"],
  ["FMS", "Compteur électrique télé-relevé installé sur le site (mesure Grid du mois)."],
  ["Mesure du mois", "Énergie mesurée par le FMS, ramenée au mois entier : mesure brute × jours du mois / jours mesurés. Utilisée seulement si au moins 20 jours sont mesurés."],
  ["Historique H", "Moyenne journalière des 3 dernières factures Senelec non nulles du site × jours du mois × S."],
  ["K (coefficient réseau ou du site)", "Écart moyen entre ce que mesure le FMS et ce que facture Senelec. Mesure × K = mesure exprimée en « kWh Senelec ». K du site s'il a assez de périodes facturées, sinon K réseau."],
  ["S (saison)", "Corrige l'historique de l'effet de saison (ex. plus de climatisation en saison chaude)."],
  ["ACM", "Énergie mesurée par le contrôleur du site ; sert à confirmer une mesure quand il n'y a pas d'historique."],
  ["Load (W) et F", "Puissance consommée par les équipements. Conso théorique = load × 24 h × jours / 1 000 × F (F corrige selon la typologie du site)."],
  ["Cible Aktivco", "Consommation cible du site ; dernier recours du calcul théorique."],
  ["Confiance", "A = mesure confirmée par l'historique ; B = historique, ou mesure confirmée par l'ACM ; C = théorique ; — = pas d'estimation."],
  [],
  ["LA MÉTHODE, DANS L'ORDRE (algorithme v1.1)"],
  ["1. Mesure du mois", "Si le FMS a au moins 20 jours de mesure, on la ramène au mois. Sinon elle est écartée."],
  ["2. Garde-fous", "Mesure écartée si le compteur semble à zéro (< 5 % de la référence) ou en pic (> 3 × la référence et > 5 000 kWh)."],
  ["3. Historique", "Moyenne des 3 dernières factures Senelec non nulles, corrigée par S."],
  ["4. Comparaison", "Mesure à ±20 % de l'historique → étape 1. Plus de 20 % → étape 2a (historique). Pas d'historique : mesure confirmée par l'ACM à ±10 % → étape 3."],
  ["5. Repli", "Pas de mesure utilisable mais un historique → étape 2b. Ni l'un ni l'autre → calcul théorique (étape 4). Rien du tout → NC (manuel)."],
  ["6. Montant", "Montant HTVA = énergie (tarif du site, avec la part K2 d'énergie réactive) + prime fixe + redevance + TCO."],
  ["7. Concordance (C27)", "Comparaison du compteur FMS avec Senelec sur les factures passées : signal seulement, ne change pas le calcul."],
  [],
  ["LES ÉTAPES POSSIBLES"],
  ...ETAPES.map(e => [`Étape ${e.key}${e.conf !== "—" ? ` (confiance ${e.conf})` : ""}`, e.simple] as Cell[]),
];

function feuille(rows: Cell[][], largeurs: number[]): XLSX.WorkSheet {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"] = largeurs.map(wch => ({ wch }));
  return ws;
}

/** Classeur complet (séparé de l'écriture du fichier pour pouvoir le tester). */
export function classeurDetailCalcul(batch: EstimationBatch, rows: EstimationResult[]): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, feuille(LISEZ_MOI, [34, 140]), "Lisez-moi");

  // Synthèse
  const perim = rows.filter(r => r.etape !== "0" && r.source_utilisee !== "HORS_SCOPE");
  /** Somme des valeurs présentes ; aucune valeur → null (cellule vide, jamais 0). */
  const somme = (xs: EstimationResult[], k: keyof EstimationResult): number | null => {
    const v = xs.map(r => n(r[k] as string)).filter((x): x is number => x !== null);
    return v.length ? Math.round(v.reduce((a, b) => a + b, 0)) : null;
  };
  const theo: Record<string, number> = {};
  for (const r of perim) if (r.load_source && num(r.theorique_conso_kwh) !== null) theo[r.load_source] = (theo[r.load_source] ?? 0) + 1;
  const synth: Cell[][] = [
    [`SYNTHÈSE — ${batch.label}`], [],
    ["Indicateur", "Valeur", "Explication"],
    ["Algorithme", batch.version_algo ?? "n.d.", "Version des règles utilisées pour ce calcul."],
    ["K réseau", coef(batch.k_reseau), `Coefficient FMS → Senelec : ${origine(batch.k_origine)}${batch.k_nb_sites ? ` sur ${batch.k_nb_sites} sites` : ""}.`],
    ["S saison", coef(batch.s_saison), `Correction de saison de l'historique : ${origine(batch.s_origine)}${batch.s_nb_sites ? ` sur ${batch.s_nb_sites} sites` : ""}.`],
    ["Sites dans le lot", rows.length, "Tous les sites calculés, y compris hors périmètre."],
    ["Sites dans le périmètre GRID", perim.length, "Sites avec redevance GRID (hors étape 0)."],
    ["Conso estimée totale (kWh)", somme(rows, "conso_estimee_kwh"), "Somme des consos retenues."],
    ["Montant HTVA total (F)", somme(rows, "montant_estime"), "Somme des montants calculés (sites sans tarif non compris)."],
    [], ["SOURCES DISPONIBLES (sites du périmètre)", "Sites", "Explication"],
    ["Mesure FMS reçue", perim.filter(r => (r.mesure_jours ?? 0) > 0).length, "Au moins un jour de mesure Grid."],
    ["Mesure FMS ≥ 20 jours", perim.filter(r => r.grid_disponible).length, "Assez de jours pour être utilisée."],
    ["ACM ≥ 20 jours", perim.filter(r => r.acm_disponible).length, "Peut confirmer une mesure sans historique."],
    ["Historique Senelec", perim.filter(r => r.histo_disponible).length, "Au moins une facture non nulle (3 au plus)."],
    ["Conso théorique", Object.values(theo).reduce((a, b) => a + b, 0),
     Object.entries(theo).map(([k, v]) => `${SOURCE_THEO[k] ?? k} : ${v}`).join(" · ") || "—"],
    ["Cible Aktivco", perim.filter(r => (num(r.target_conso_kwh) ?? 0) > 0).length, "Dernier recours du calcul théorique."],
  ];
  if (batch.fms_erreur) synth.push([], ["Erreur FMS au calcul", batch.fms_erreur, ""]);
  XLSX.utils.book_append_sheet(wb, feuille(synth, [38, 18, 90]), "Synthèse du mois");

  // Étapes
  const etapes: Cell[][] = [["Étape", "Règle", "Explication simple", "Confiance", "Sites", "Conso (kWh)", "Montant HTVA (F)"]];
  for (const e of [...ETAPES, { key: "", regle: "Calculé avant l'algorithme v1", conf: "—", simple: "Étape non enregistrée : relancer le mois." }]) {
    const xs = rows.filter(r => (r.etape ?? "") === e.key);
    if (xs.length) etapes.push([e.key || "—", e.regle, e.simple, e.conf, xs.length, somme(xs, "conso_estimee_kwh"), somme(xs, "montant_estime")]);
  }
  XLSX.utils.book_append_sheet(wb, feuille(etapes, [8, 50, 110, 10, 8, 14, 18]), "Étapes");

  // Contrôles
  const ctl: Cell[][] = [["Code", "Contrôle", "Conséquence sur le calcul", "Sites concernés"]];
  for (const c of CONTROLES) ctl.push([c.code, c.label, c.effet, rows.filter(r => (r.indicateurs ?? []).includes(c.code)).length]);
  XLSX.utils.book_append_sheet(wb, feuille(ctl, [24, 52, 80, 14]), "Contrôles");

  // Sites
  const sites: Cell[][] = [[
    "Site", "Nom", "Contrat", "Étape", "Confiance", "Choix retenu et pourquoi",
    "Mesure FMS brute (kWh)", "Jours mesurés", "Jours du mois", "Mesure du mois (kWh)", "Historique H (kWh)", "Nb factures",
    "ACM (kWh)", "Théorique (kWh)", "Source théorique", "Load (W)", "F", "Cible (kWh)", "K utilisé", "Source K",
    "Conso retenue (kWh)", "Énergie (F)", "Prime fixe / abonnement (F)", "Cos φ (F)", "Redevance (F)", "TCO (F)", "Montant HTVA (F)", "Écart C27", "Contrôles",
  ]];
  for (const r of rows) { const c = composantesMontant(r); sites.push([
    r.site_id, r.site_name ?? "", r.numero_compte_contrat || "", r.etape ?? "", r.confiance ?? "", choixSite(r),
    n(r.mesure_brute_kwh), r.mesure_jours ?? null, r.nb_jours_mois ?? null, n(r.grid_conso_kwh), n(r.histo_kwh), r.histo_nb_mois ?? null,
    n(r.acm_conso_kwh), n(r.theorique_conso_kwh), r.load_source ? (SOURCE_THEO[r.load_source] ?? r.load_source) : "", n(r.load_w), coef(r.f_utilise),
    n(r.target_conso_kwh), coef(r.k_utilise), r.k_source === "SITE" ? "K du site" : r.k_utilise ? "K réseau" : "",
    n(r.conso_estimee_kwh), c.energie, c.abonnement, c.cosphi, c.redevance, c.tco, n(r.montant_estime),
    r.c27_ecart !== null && r.c27_ecart !== undefined ? coef(r.c27_ecart) : null,
    (r.indicateurs ?? []).map(f => CONTROLE_LABEL[f] ?? f).join(" ; "),
  ]); }
  const wsSites = feuille(sites, [12, 26, 14, 7, 10, 110, 12, 8, 8, 12, 12, 8, 12, 12, 18, 10, 8, 12, 10, 10, 13, 13, 16, 12, 12, 12, 15, 10, 60]);
  wsSites["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: sites.length - 1, c: sites[0].length - 1 } }) };
  XLSX.utils.book_append_sheet(wb, wsSites, "Sites");

  // Calcul pas à pas
  const pas: Cell[][] = [["Site", "Nom", "Étape", "N°", "Résultat", "Détail du calcul"]];
  for (const r of rows) {
    const L = r.etape ? lignesCalcul(r, batch) : [{ ok: null, texte: choixSite(r) }];
    L.forEach((l, i) => pas.push([r.site_id, r.site_name ?? "", r.etape ?? "", i + 1,
      l.ok === true ? "✔ vérifié" : l.ok === false ? "✘ non retenu / absent" : "→ calcul", sansGras(l.texte)]));
  }
  const wsPas = feuille(pas, [12, 26, 7, 5, 22, 140]);
  wsPas["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: pas.length - 1, c: 5 } }) };
  XLSX.utils.book_append_sheet(wb, wsPas, "Calcul pas à pas");
  return wb;
}

export function exporterDetailCalcul(batch: EstimationBatch, rows: EstimationResult[]) {
  XLSX.writeFile(classeurDetailCalcul(batch, rows), `detail_calcul_estimation_${batch.label.replace(/\s+/g, "_")}.xlsx`);
}
