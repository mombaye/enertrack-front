// src/features/fuel-tracking/sheets/StockProjectionExport.ts
// Bouton « Exporter » de Suivis Stock : un classeur Excel avec les mêmes parties que le fichier
// « Esco Senegal _Projection Stock & Sites a risque_v5.xlsx » — Dashboard, 1. DG RunTime Tracker,
// 2. Fuel Consumption Tracker, 3. Fuel Deliveries Tracker, 4. Fuel Stock Tracker, 5. Sites critiques.
// Construit dans le navigateur à partir des API déjà utilisées par l'écran (aucun calcul nouveau, aucun changement d'API).
// Une donnée absente reste une cellule vide, jamais 0.
import * as XLSX from "xlsx";
import {
  getStockProjection,
  getStockProjectionDetail,
  type ProjectionDetailRow,
  type ProjectionVue,
  type StockProjectionDashboard,
} from "@/services/fuelTracking";

type Cellule = string | number | null;
const v = (x: unknown): Cellule => (x === undefined || x === null || x === "" ? null : typeof x === "number" ? x : String(x));
const date = (s: unknown): Cellule => (typeof s === "string" && s.length >= 10 ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : null);
const PAGE = 200; // maximum accepté par l'API

/** Lit toutes les pages d'un tracker (tous les sites, sans filtre), comme l'onglet du fichier. */
export async function lireTracker(vue: ProjectionVue, onPage?: (fait: number, total: number) => void) {
  const rows: ProjectionDetailRow[] = [];
  let page = 1, pages = 1;
  let jours: string[] = [], joursProjection: string[] = [];
  do {
    const d = await getStockProjectionDetail({ vue, page, limit: PAGE });
    jours = d.jours; joursProjection = d.jours_projection;
    pages = Math.max(1, Math.ceil(d.count / PAGE));
    rows.push(...d.results);
    onPage?.(page, pages);
    page += 1;
  } while (page <= pages);
  return { rows, jours, joursProjection };
}

function feuille(wb: XLSX.WorkBook, nom: string, titre: string[], entetes: string[], lignes: Cellule[][]) {
  const haut = titre.map((t) => [t]);
  if (haut.length) haut.push([]);
  const ws = XLSX.utils.aoa_to_sheet([...haut, entetes, ...lignes]);
  const l0 = haut.length;
  ws["!cols"] = entetes.map((e, k) => ({ wch: Math.min(40, Math.max(9, e.length + 2, ...lignes.slice(0, 200).map((l) => String(l[k] ?? "").length + 1))) }));
  ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: l0, c: 0 }, e: { r: l0 + lignes.length, c: entetes.length - 1 } }) };
  ws["!freeze"] = { xSplit: 1, ySplit: l0 + 1 };
  XLSX.utils.book_append_sheet(wb, ws, nom.slice(0, 31));
}

const IDENT = ["ID du site", "Nom du site", "Région O&M"];
const ident = (r: ProjectionDetailRow): Cellule[] => [r.site_id, v(r.site_name), v(r.region ?? "Sans région")];

export function feuilleDashboard(wb: XLSX.WorkBook, d: StockProjectionDashboard) {
  const k = d.kpis;
  const lignes: Cellule[][] = [
    ["ESCO SN · Stocks projetés & sites à risque"],
    [`Données du tracker au ${date(d.date_donnees)} · projection sur 30 jours sans livraison`],
    [],
    ["INDICATEUR", "VALEUR"],
    ["Sites suivis", k.sites_suivis], ["dont sites avec GE", k.sites_ge], ["dont cuves sans GE", k.sites_sans_ge],
    ["Stock du parc [L]", k.stock_parc_l], ["Valeur du stock [FCFA]", v(k.valeur_parc_fcfa)],
    ["Immédiat (sites)", k.immediat], ["Immédiat : à commander [L]", k.immediat_qte_l], ["Immédiat : stock nul (sites)", k.immediat_stock_nul],
    ["Sous 3 jours (sites)", k.sous_3j], ["Sous 7 jours (sites)", k.sous_7j], ["Sous 7 jours : à commander [L]", k.sous_7j_qte_l],
    ["À sec sous 7 j (sites)", k.a_sec_7j], ["À sec sous 14 j (sites)", k.a_sec_14j],
    ["Stocks à confirmer (sites)", k.stocks_a_confirmer], ["dont prioritaires", k.a_confirmer_prioritaires], ["Sites prioritaires", k.prioritaires],
    ["Stocks inconnus (sites)", k.stocks_inconnus], ["Conso du parc [L/j]", k.conso_parc_l_j],
    ["Stock à J+30 [L]", k.stock_j30_l], ["Évolution à J+30", v(k.evolution_j30)],
    [],
    ["PARAMÈTRES", ""],
    ["Seuil par défaut [jours]", d.parametres.seuil_jours], ["Seuil minimum [L]", d.parametres.seuil_min_l],
    ["Délai de ravitaillement [j]", d.parametres.delai_j], ["Commande = au plus [j de conso]", d.parametres.commande_max_j],
    ["Mesure fiable si âge ≤ [j]", d.parametres.fraicheur_j], ["Prix du litre [FCFA]", v(d.prix_litre)],
    [],
    ["SITES À RISQUE PAR RÉGION", "Immédiat", "Sous 3 j", "Sous 7 j", "Total sous 7 j"],
    ...d.regions.map((r) => [r.region, r.immediat, r.sous_3j, r.sous_7j, r.total_7j]),
    [],
    ["PROJECTION DU STOCK DU PARC", "Stock projeté [L]"],
    ...d.jours_projection.map((j, i) => [date(j), v(d.projection_parc_l[i])]),
    [],
    ["HISTORIQUE", "Rh moyen [h/j]", "Conso du parc [L]", "Livraisons [L]"],
    ...d.historique.map((h) => [date(h.date), v(h.rh_moyen), h.conso_parc_l, h.livraisons_l]),
    [],
    ["À RETENIR"],
    ...d.retenir.map((t) => [t]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(lignes);
  ws["!cols"] = [{ wch: 42 }, { wch: 18 }, { wch: 16 }, { wch: 16 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(wb, ws, "Dashboard");
}

export function feuilleRuntime(wb: XLSX.WorkBook, rows: ProjectionDetailRow[], jours: string[]) {
  feuille(wb, "1.DG RunTime Tracker", ["DG RUNTIME TRACKER — temps de marche des GE (Rh par jour)"],
    [...IDENT, "Type de GE", "Fuel target [L/mois]", `Jours avec donnée FMS (sur ${jours.length})`, "Rh moyen de la fenêtre [h/j]",
      "Statut fonctionnement GE", "Rh moyen 7 derniers jours [h/j]", "Tendance 7 j vs fenêtre", "Target Rh [h/j]", ...jours.map((j) => date(j) as string)],
    rows.map((r) => [...ident(r), v(r.type_ge), v(r.target_l_mois), v(r.jours_fms), v(r.rh_moy), v(r.statut_ge), v(r.rh_7j), v(r.tendance_7j),
      v(r.target_rh), ...((r.rh as unknown[]) ?? []).map(v)]));
}

/** Onglet 2 : colonnes conso de l'onglet 4 (CPH, conso retenue, statut) + conso par jour de l'onglet 3, par site. */
export function feuilleConso(wb: XLSX.WorkBook, stock: ProjectionDetailRow[], livraisons: ProjectionDetailRow[], runtime: ProjectionDetailRow[], jours: string[]) {
  const parSite = (l: ProjectionDetailRow[]) => new Map(l.map((r) => [r.site_id, r]));
  const liv = parSite(livraisons), rt = parSite(runtime);
  feuille(wb, "2.Fuel Consumption Tracker", ["FUEL CONSUMPTION TRACKER — conso théorique par jour (CPH × Rh)"],
    [...IDENT, "Type de GE", "Fuel target [L/mois]", "CPH retenue [L/h]", "Rh retenu moyen [h/j]", "Conso journalière retenue [L/j]",
      "Origine de la conso", "Statut consommation", "Conso de la fenêtre [L]", ...jours.map((j) => date(j) as string)],
    stock.map((r) => {
      const conso = ((liv.get(r.site_id)?.conso as unknown[]) ?? []).map(v);
      const connus = conso.filter((x): x is number => typeof x === "number");
      return [...ident(r), v(r.type_ge), v(rt.get(r.site_id)?.target_l_mois), v(r.cph_l_h), v(r.rh_7j), v(r.conso_retenue_l_j), v(r.conso_source),
        v(r.statut_conso), connus.length ? Math.round(connus.reduce((a, b) => a + b, 0)) : null, ...jours.map((_, i) => conso[i] ?? null)];
    }));
}

const GRILLE: [string, string][] = [["grille_eydon", "Livré EYDON"], ["grille_total", "Livré TOTAL"], ["grille_ponction", "Ponction"],
  ["conso", "Conso [L]"], ["grille_stock", "Stock fin de journée [L]"], ["grille_ecart", "Écart fuel/vols [L]"]];

export function feuilleLivraisons(wb: XLSX.WorkBook, rows: ProjectionDetailRow[], jours: string[]) {
  feuille(wb, "3.Fuel Deliveries Tracker", ["FUEL DELIVERIES TRACKER — livraisons, conso et stock jour par jour"],
    [...IDENT, "Date du stock de départ", "Stock de départ [L]", "Source", "Livré EYDON (fenêtre) [L]", "Livré TOTAL (fenêtre) [L]",
      "Ponctions (fenêtre) [L]", "Jours avec livraison", "Date du dernier passage", "Jours depuis le dernier passage", "Total écart fuel/vols [L]",
      "Nb d'écarts < −50 L", ...jours.flatMap((j) => GRILLE.map(([, h]) => `${date(j)} · ${h}`))],
    rows.map((r) => [...ident(r), date(r.ancre_date), v(r.ancre_stock_l), v(r.ancre_source), v(r.livre_eydon_l), v(r.livre_total_l), v(r.ponctions_l),
      v(r.jours_avec_livraison), date(r.dernier_passage), v(r.jours_depuis_passage), v(r.ecart_total_l), v(r.nb_ecarts_50),
      ...jours.flatMap((_, i) => GRILLE.map(([k]) => v(((r[k] as unknown[]) ?? [])[i])))]));
}

const derniereMesure = (r: ProjectionDetailRow) => (r.recale_le && r.recale_le > (r.ancre_date ?? "") ? r.recale_le : r.ancre_date);
const sourceMesure = (r: ProjectionDetailRow) => (r.recale_le && r.recale_le > (r.ancre_date ?? "") ? "Jauge finale de refueling" : r.ancre_source);

export function feuilleStock(wb: XLSX.WorkBook, rows: ProjectionDetailRow[], joursProjection: string[], dateDonnees: string) {
  feuille(wb, "4.Fuel Stock Tracker", ["FUEL STOCK TRACKER — seuils, priorité de ravitaillement, projection 30 jours"],
    [...IDENT, "Rang", "Type de GE", "Cuve [L]", "Stock retenu [L]", "Date de la dernière mesure", "Source de la mesure", "Statut d'actualisation",
      "Alerte autonomie", "Seuil de ravitaillement [L]", "CPH [L/h]", "Rh retenu moyen [h/j]", "Conso journalière retenue [L/j]", "Origine de la conso",
      "Statut consommation", `Autonomie au ${date(dateDonnees)} [j]`, "Jours avant le seuil", "Date de passage sous le seuil", "Date limite de commande",
      "Marge avant commande [j]", "Date de rupture projetée", "Quantité à commander [L]", "Priorité de ravitaillement", "Mesure du stock",
      ...joursProjection.map((j) => date(j) as string)],
    rows.map((r) => [...ident(r), v(r.rang), v(r.type_ge), v(r.capacite_l), v(r.stock_l), date(derniereMesure(r)), v(sourceMesure(r)), v(r.actualisation),
      v(r.alerte), v(r.seuil_l), v(r.cph_l_h), v(r.rh_7j), v(r.conso_retenue_l_j), v(r.conso_source), v(r.statut_conso), v(r.autonomie_j),
      v(r.jours_avant_seuil), date(r.date_passage_seuil), date(r.date_limite_commande), v(r.marge_j), date(r.date_rupture),
      v(r.quantite_a_commander_l), v(r.priorite), v(r.mesure), ...((r.projection as unknown[]) ?? []).map(v)]));
}

/** Onglet 5 : sites dont l'alerte autonomie est « À RAVITAILLER », dans l'ordre de priorité (rang) de l'onglet 4. */
export function feuilleCritiques(wb: XLSX.WorkBook, stock: ProjectionDetailRow[], runtime: ProjectionDetailRow[], dateDonnees: string, prix: number | null) {
  const rt = new Map(runtime.map((r) => [r.site_id, r]));
  const crit = stock.filter((r) => r.alerte === "À RAVITAILLER").sort((a, b) => (a.rang ?? 1e9) - (b.rang ?? 1e9));
  const qte = crit.reduce((s, r) => s + (typeof r.quantite_a_commander_l === "number" ? r.quantite_a_commander_l : 0), 0);
  feuille(wb, "5.Site Critiques", [
    "SITES CRITIQUES — sites à ravitailler, par priorité",
    `Sites à ravitailler : ${crit.length} · À commander : ${Math.round(qte).toLocaleString("fr-FR")} L${prix ? ` · Coût estimé : ${Math.round(qte * prix).toLocaleString("fr-FR")} FCFA` : ""} · Date des données : ${date(dateDonnees)}`,
  ], ["Rang", "ID du site", "Nom du site", "Région O&M", "Type de GE", "Priorité de ravitaillement", "Stock retenu [L]", "Cuve [L]",
    "Conso journalière retenue [L/j]", `Autonomie au ${date(dateDonnees)} [j]`, "Seuil de ravitaillement [L]", "Date de rupture projetée",
    "Date limite de commande", "Quantité à commander [L]", ...(prix ? ["Coût estimé [FCFA]"] : []), "Date du relevé de stock", "Mesure du stock",
    "Statut fonctionnement GE", "Statut consommation"],
  crit.map((r) => [v(r.rang), r.site_id, v(r.site_name), v(r.region ?? "Sans région"), v(r.type_ge), v(r.priorite), v(r.stock_l), v(r.capacite_l),
    v(r.conso_retenue_l_j), v(r.autonomie_j), v(r.seuil_l), date(r.date_rupture), date(r.date_limite_commande), v(r.quantite_a_commander_l),
    ...(prix ? [typeof r.quantite_a_commander_l === "number" ? Math.round(r.quantite_a_commander_l * prix) : null] : []),
    date(derniereMesure(r)), v(r.mesure), v(rt.get(r.site_id)?.statut_ge), v(r.statut_conso)]));
}

/** Construit et télécharge le classeur complet. onEtape : libellé de l'étape en cours (pour l'affichage). */
export async function exporterStockProjection(onEtape?: (texte: string) => void): Promise<string> {
  onEtape?.("Tableau de bord…");
  const d = await getStockProjection({});
  const lire = (vue: ProjectionVue, nom: string) => lireTracker(vue, (f, t) => onEtape?.(`${nom} · page ${f}/${t}`));
  const rt = await lire("runtime", "DG RunTime");
  const liv = await lire("livraisons", "Livraisons");
  const st = await lire("stock", "Stock");
  onEtape?.("Création du fichier…");
  const wb = XLSX.utils.book_new();
  feuilleDashboard(wb, d);
  feuilleRuntime(wb, rt.rows, rt.jours);
  feuilleConso(wb, st.rows, liv.rows, rt.rows, liv.jours);
  feuilleLivraisons(wb, liv.rows, liv.jours);
  feuilleStock(wb, st.rows, st.joursProjection, d.date_donnees);
  feuilleCritiques(wb, st.rows, rt.rows, d.date_donnees, d.prix_litre);
  const nom = `ESCO SN - Projection Stock & Sites a risque - ${d.date_donnees}.xlsx`;
  XLSX.writeFile(wb, nom);
  return nom;
}
