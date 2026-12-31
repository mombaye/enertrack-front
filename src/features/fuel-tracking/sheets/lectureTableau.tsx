// src/features/fuel-tracking/sheets/lectureTableau.tsx
// Lisibilité du tableau « Sites à traiter » (note de l'Energy Desk du 31/12/2026) : couleurs des blocs, titres courts, urgence, formules au survol.
// Aucun calcul de conso ou de stock ici : les textes reprennent les valeurs envoyées par le serveur.
import type { ConsoRow } from "@/services/fuelTracking";
import { valueLabel } from "./ColumnFilterMenu";

/** Couleur `hex` posée sur du blanc à `p` (0 à 1) : opaque, car les cellules figées passent au-dessus des autres. */
export function teinte(hex: string, p: number): string {
  const c = [1, 3, 5].map((i) => Math.round(255 - (255 - parseInt(hex.slice(i, i + 2), 16)) * p));
  return `rgb(${c.join(", ")})`;
}

// ─────────────── F3 : ce qui se moyenne et ce qui s'additionne ───────────────
/** CPH, puissances, taux, visibilités, fiabilité, index de compteur, seuils et L/jour ne s'additionnent pas. */
export const estMoyenne = (f: string | undefined) => !!f && /(_pct|_kw|_kva|_l_h|_l_j|\.taux_charge|\.tolerance_l|\.compteur_\w+_h)$/.test(f);
export const estLitres = (f: string | undefined) => !!f && /_l$/.test(f) && !estMoyenne(f);

// ─────────────── F6 : jours sans relevé réel ───────────────
type Niveau = NonNullable<NonNullable<ConsoRow["fin_periode"]>["niveau"]>;
export const URGENCE: Record<Niveau, { barre: string; fond: string; texte: string }> = {
  vert: { barre: "#2E9E62", fond: "#E3F4EA", texte: "#1B6B40" }, gris: { barre: "#8C99AD", fond: "#EDF0F5", texte: "#46536A" },
  ambre: { barre: "#E69A1E", fond: "#FFF1D9", texte: "#7A4B00" }, rouge: { barre: "#D13B3B", fond: "#FCE6E6", texte: "#A32020" },
  hors: { barre: "#C3CAD5", fond: "#F4F6F9", texte: "#5B6577" },
};
const jj = (d: string | null | undefined) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : "");
export function pastilleFin(r: ConsoRow) {
  const f = r.fin_periode;
  if (!f?.etat || !f.niveau) return <span style={{ color: "#94A0B4" }} title={f?.motif ?? undefined}>n.d.</span>;
  const c = URGENCE[f.niveau];
  const texte = f.niveau === "vert" ? `Fermée · ${jj(f.depuis)}` : f.niveau === "hors" ? "Hors bilan" : f.jours == null ? "Sans départ" : `Ouverte · ${f.jours} j`;
  return <span title={`${f.etat}${f.motif ? ` : ${f.motif}` : ""}`} style={{ display: "inline-block", padding: "2px 9px", borderRadius: 999, background: c.fond, color: c.texte, fontWeight: 700, whiteSpace: "nowrap" }}>{texte}</span>;
}
export const finTexte = (r: ConsoRow) => (r.fin_periode?.etat ? `${r.fin_periode.etat}${r.fin_periode.jours != null ? ` (${r.fin_periode.jours} j)` : ""}` : null);

// ─────────────── F9 : la formule avec les valeurs du site, et la base du calcul ───────────────
const L = (v: number, d = 1) => v.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
const jma = (d: string) => d.slice(0, 10).split("-").reverse().join("/");
/** Dates des deux relevés réels qui portent la variation et le DELTA, écrites sous le chiffre. */
export function baseCourte(r: ConsoRow): string | null {
  const m = r.moteur?.mesure;
  return m?.debut && m.fin ? `du ${jj(m.debut)} au ${jj(m.fin)}` : null;
}
export function formuleTheorique(r: ConsoRow): string | null {
  const e = r.estimation_theorique, d = r.moteur?.theorique_detail;
  if (e?.conso_theorique_l == null || e.tm_retenu_h == null || e.cph_l_h == null) return null;
  return `Théorique = temps de marche retenu ${L(e.tm_retenu_h, 2)} h × CPH ${L(e.cph_l_h, 2)} L/h = ${L(e.conso_theorique_l)} L${d?.du && d.au ? `\nBase : tout le mois affiché, du ${jma(d.du)} au ${jma(d.au)}` : ""}`;
}
export function formuleVariation(r: ConsoRow): string | null {
  const b = r.analyse_variation?.variation_mesuree_base, v = r.analyse_variation?.variation_mesuree_l, x = r.ravitaillement;
  if (!b || v == null) return null;
  const mois = (x?.eydon_l ?? 0) + (x?.carte_total_l ?? 0) + (x?.ajout_l ?? 0) - (x?.retrait_l ?? 0) - (x?.vole_retenu_l ?? 0) - (x?.vidange_retenu_l ?? 0);
  const bilan = b.entrees_l - b.pertes_l;
  return [`Variation = stock de départ ${L(b.stock_debut_l)} + entrées nettes ${L(b.entrees_l)} − pertes qualifiées ${L(b.pertes_l)} − stock de fin ${L(b.stock_fin_l)} = ${L(v)} L`,
    `Base : entre les deux relevés réels, du ${jma(b.debut)} au ${jma(b.fin)}`,
    x?.eydon_l != null && Math.abs(mois - bilan) >= 1 ? `Les colonnes Ravitaillement montrent ${L(mois)} L d'entrées nettes pour tout le mois : ${L(Math.abs(mois - bilan))} L d'écart, à des dates hors de ces deux relevés` : null].filter(Boolean).join("\n");
}
export function formuleDelta(r: ConsoRow): string | null {
  const a = r.analyse_variation, m = r.moteur?.mesure, mois = r.estimation_theorique?.conso_theorique_l;
  if (a?.delta_mesure_l == null || a.theorique_mesuree_l == null || a.variation_mesuree_l == null) return null;
  return [`DELTA = théorique ${L(a.theorique_mesuree_l)} − variation ${L(a.variation_mesuree_l)} = ${L(a.delta_mesure_l)} L`,
    m?.debut && m.fin ? `Base : les mêmes jours pour les deux, entre les relevés réels du ${jma(m.debut)} et du ${jma(m.fin)}` : null,
    mois != null && Math.abs(mois - a.theorique_mesuree_l) >= 1 ? `La colonne « Consommation théorique » (${L(mois)} L) couvre tout le mois : ce n'est pas elle qui est comparée` : null].filter(Boolean).join("\n");
}

// ─────────────── F2 : filtres actifs, écrits au-dessus du tableau ───────────────
const PLAGE_LIB: Record<string, string> = { "plage:0": "0", "plage:1-100": "1 à 100", "plage:>100": "plus de 100", "plage:<0": "négatif" };
export function texteFiltre(valeurs: string[]): string {
  const un = (v: string) => (v === "sauf:" ? "non vide" : v.startsWith("sauf:") ? `sauf ${v.slice(5)}` : PLAGE_LIB[v] ?? valueLabel(v));
  return valeurs.length <= 2 ? valeurs.map(un).join(", ") : `${un(valeurs[0])} et ${valeurs.length - 1} autres`;
}

// ─────────────── F12 : titres sur deux lignes au plus, titre complet au survol ───────────────
const STOCK: Record<string, string> = { date: "Date du relevé", terrain_l: "Relevé de terrain (L)", gardiennage_l: "Gardiennage / ENOC (L)", fms_l: "Fuel Sensor (L)", retenue_l: "Stock retenu (L)",
  source: "Source du stock", fms_certification: "Statut Fuel Sensor", fms_fiabilite_pct: "Fiabilité capteur", compteur_terrain_h: "Compteur, terrain (h)", compteur_gardiennage_h: "Compteur, gardien (h)", compteur_fms_h: "Compteur, FMS (h)",
  compteur_retenu_h: "Compteur retenu (h)", source_compteur: "Source du compteur" };
const THEO: Record<string, string> = { tm_dg_on_h: "Marche, alarme (h)", tm_dg_on_visibilite_pct: "Visibilité alarme", tm_rectifier_h: "Marche, redr. (h)", tm_rectifier_visibilite_pct: "Visibilité redr.",
  tm_terrain_h: "Marche, terrain (h)", tm_terrain_visibilite_pct: "Visibilité terrain", tm_terrain_controle: "Contrôle terrain contre FMS", tm_index_fms_h: "Marche, index FMS (h)", tm_index_fms_visibilite_pct: "Visibilité index",
  tm_controleur_h: "Marche, contrôleur (h)", tm_controleur_visibilite_pct: "Visibilité contrôleur", tm_retenu_h: "Marche retenue (h)", tm_source: "Source du temps de marche",
  p_rect_min_kw: "Redresseur min (kW)", p_rect_kw: "Redresseur médiane (kW)", p_rect_max_kw: "Redresseur max (kW)", p_ge_min_kw: "GE min (kW)", p_ge_kw: "GE médiane (kW)", p_ge_max_kw: "GE max (kW)",
  p5_ge_min_kw: "GE min, 5 min (kW)", p5_ge_kw: "GE médiane, 5 min (kW)", p5_ge_max_kw: "GE max, 5 min (kW)", tm_ge_status1_h: "Marche, 5 min (h)", p_grid_min_kw: "Grid min (kW)", p_grid_kw: "Grid médiane (kW)",
  p_grid_max_kw: "Grid max (kW)", p_load_dc_kw: "Load DC médian (kW)", p_batt_kw: "Recharge batterie (kW)", batterie_ah: "Batterie installée (Ah)", p_retenue_source: "Source de la puissance", taux_charge: "Taux de charge", cph_l_h: "CPH théor. (L/h)", cph_min_l_h: "CPH min (L/h)", cph_median_l_h: "CPH méd. (L/h)", cph_max_l_h: "CPH max (L/h)",
  conso_theorique_l: "Conso théorique (L)", conso_ponderee_l: "Théorique pondérée (L)",
  conso_fuel_sensor_avant_l: "Fuel Sensor, avant (L)", conso_fuel_sensor_l: "Fuel Sensor, après (L)", conso_retenue_source: "Source de la théorique" };
const AUTRES: Record<string, string> = {
  "inventaire.zone_urbain_rural": "Urbain / Rural", "inventaire.type_site": "Greenfield / Rooftop", "inventaire.typologie_facturee_standard": "Typologie standard", "inventaire.details_typologie_facturee_standard": "Détails de la typologie standard",
  "inventaire.statut_facture_ge": "Facturé avec ou sans GE", "inventaire.statut_facturation": "Site facturé", "inventaire.puissance_contractuelle": "Puissance contrat", "inventaire.typologie_cible": "Typologie cible", "inventaire.fuel_sensor_fiable": "Fuel Sensor fiable ?",
  "ravitaillement.eydon_l": "Camion EYDON (L)", "ravitaillement.carte_total_l": "Carte Total (L)", "ravitaillement.vole_retenu_l": "Volé déclaré (L)", "ravitaillement.vidange_retenu_l": "Vidange, fuite, écart (L)",
  "dernier_releve.date": "Dernier relevé, date", "dernier_releve.quantite_l": "Dernier relevé (L)", "dernier_releve.source": "Source du dernier relevé", "dernier_releve.fms_date": "Fuel Sensor, date", "dernier_releve.fms_l": "Fuel Sensor, niveau (L)",
  "boost.sous_palier": "Site sans GE boosté", "analyse_variation.conso_boost_l": "Conso boost (L)", "analyse_variation.conso_declaree_l": "Conso déclarée (L)", "analyse_variation.taux_projection_l_j": "Taux de projection (L/jour)",
  "analyse_variation.variation_mesuree_l": "Variation mesurée (L)", "analyse_variation.grande_difference": "Analyse n° 3 : grande différence ?", "analyse_variation.delta_mesure_l": "DELTA (L)", "analyse_variation.delta_l": "DELTA (L)",
  "conso_estimee.conso_l": "Conso estimée (L)", "conso_estimee.source": "Source de l'estimation", "analyse_mensuelle.nb_jours": "Nb jours", "analyse_mensuelle.conso_moyenne_l_j": "Conso moy. (L/jour)",
  "estimation_stock.stock_debut_mois_l": "Stock au 1er jour (L)", "estimation_stock.stock_fin_mois_l": "Stock au dernier jour (L)" };
/** « DÉCEMBRE 2026 » s'écrit « décembre 2026 » : les capitales prennent trop de place. */
const mois = (t: string) => t.replace(/[A-ZÉÛ]{3,} \d{4}/g, (m) => m.toLowerCase());
export function titreCourt(h: string, f: string | undefined): string {
  if (h.startsWith("(A) ")) return mois(h.replace(" retenu pour le Delta", "").replace("Fuel target", "Target"));
  if (h.startsWith("(B) ")) return mois(h.replace(" retenue pour le Delta", "").replace("Estimation Consommation Mois de", "Conso"));
  if (h.startsWith("Estimation Consommation Mois de ")) return mois(h.replace("Estimation Consommation Mois de", "Conso de"));
  if (h.startsWith("Equivalent consommation Mois de ")) return mois(h.replace("Equivalent consommation Mois de", "Équivalent").replace(/ sur \d+ jours$/, ""));
  if (h.startsWith("Delta conso ")) return mois(h.replace(/^Delta conso .* Vs Target.*/i, "DELTA contre target").replace(/^Delta conso .* Vs /, "DELTA contre "));
  if (!f) return h;
  const [bloc, champ] = f.split(".");
  return (/^stock_(initial|final)_/.test(bloc) ? STOCK[champ] : bloc === "estimation_theorique" ? THEO[champ] : AUTRES[f]) ?? h;
}
