// src/features/fuel-tracking/sheets/OutputFormatTable.tsx
// Tableau de Suivi Conso au format du fichier « Output App Fuel » : blocs INVENTAIRE, DONNÉES DE STOCK INITIAL et DONNÉES DE RAVITAILLEMENT.
// Toutes les valeurs du stock initial sont prises à la DATE EXACTE du relevé initial du fichier (aucune autre période).
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { BlocTerrain, ConsoRavitaillement, ConsoRow, ConsoStockInitialSources, Certification, CertificationFuelSensor, FiabiliteFuelSensor, LigneTotaux, MoisAnalyse, ReleveEnoc, ReleveEnocPoint, SeuilAlerte } from "@/services/fuelTracking";
import { ColumnFilterMenu, type ColValue } from "./ColumnFilterMenu";
import { baseCourte, estLitres, estMoyenne, finTexte, formuleDelta, formuleTheorique, formuleVariation, pastilleFin, teinte, texteFiltre, titreCourt, URGENCE } from "./lectureTableau";
import { CartesSites } from "./CartesSites";
import { autresSources, autresTexte, cellulePourquoi, dernierReleveReel, libelleCapteur, pourquoiEtAction } from "./stockFinal";
import { certificationBadge } from "./certificationBadge";

const NAVY = "#1F3864";
const GAP = 8;      // largeur (px) de l'espace entre deux blocs du tableau
const TOT_H = 26;   // hauteur de la ligne « Total », figée sous le bandeau des blocs
const fr = (v: string | null | undefined) => (v ? v.split("-").reverse().join("/") : "—");
const num = (v: number | null | undefined, d = 0) => (v === null || v === undefined ? <span style={{ color: "#94A0B4" }}>n.d.</span>
  : v.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d }));
const txt = (v: string | null | undefined) => (v ? v : <span style={{ color: "#94A0B4" }}>n.d.</span>);
// Source retenue ; si une valeur Fuel Sensor existait mais a été écartée (fiabilité absente ou < seuil), la raison au survol
const srcTxt = (v: string | null | undefined, ecarte: string | null | undefined) => (ecarte
  ? <span title={ecarte}>{v ?? <span style={{ color: "#94A0B4" }}>n.d.</span>} <span style={{ color: "#B7791F" }}>ⓘ</span></span>
  : txt(v));

// Survol « Source de donnée index compteur » : explication simple du choix, étape par étape (ordre Index FMS → ENOC → terrain)
const TYPE_ENOC: Record<string, string> = { gardien: "relevé du gardien", gardien_fichier: "relevé de la société de gardiennage (fichier importé)", gardien_fichier_estime: "relevé de la société de gardiennage en cm, converti avec la cuve proposée (estimé, avec réserve)", avant: "compteur avant refueling", apres: "compteur après refueling",
  apres_estime: "estimation refueling" };
function processCompteur(b: ConsoStockInitialSources | null | undefined): string {
  if (!b) return "Aucun relevé à cette date.";
  const h = (v: number | null | undefined) => (v == null ? null : `${v.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} h`);
  const src = b.source_compteur ?? "";
  const pris = { fms: src.startsWith("Index Compteur FMS"), enoc: src === "Relevé de gardien (ENOC)" || src === "Refueling ENOC" || src === "Sociétés de gardiennage",
    terrain: src.startsWith("Relevé de terrain") };
  const dejaPris = "présent mais non utilisé : une source prioritaire a été retenue";
  const rc = b.releve_enoc?.releve_compteur;
  const enocDetail = rc ? ` (${TYPE_ENOC[rc.type] ?? rc.type}${rc.ref ? ` ${rc.ref}` : ""}${rc.heure ? `, ${rc.heure.replace("T", " ")}` : ""})` : "";
  const l1 = b.compteur_fms_h == null ? "absent"
    : pris.fms ? `${h(b.compteur_fms_h)} → RETENU`
    : b.compteur_fms_fige ? `${h(b.compteur_fms_h)} → écarté : ${b.compteur_fms_motif ?? "index figé"}`
    : `${h(b.compteur_fms_h)} → ${dejaPris}`;
  const l2 = b.compteur_gardiennage_h == null ? "absent"
    : pris.enoc ? `${h(b.compteur_gardiennage_h)}${enocDetail} → RETENU`
    : pris.fms ? `${h(b.compteur_gardiennage_h)}${enocDetail} → ${dejaPris}` : `${h(b.compteur_gardiennage_h)}${enocDetail}`;
  const l3 = b.compteur_terrain_h == null ? "absent"
    : pris.terrain ? `${h(b.compteur_terrain_h)} → RETENU` : `${h(b.compteur_terrain_h)} → ${dejaPris}`;
  return [
    `Index compteur GE retenu${b.date ? ` au ${b.date.split("-").reverse().join("/")}` : ""} : ${h(b.compteur_retenu_h) ?? "n.d."}${src ? ` — ${src}` : ""}`,
    "",
    "Process : la première source disponible et valable est retenue, dans cet ordre :",
    `1. Index Compteur FMS (panel GE, Snowflake), retenu si le panel a envoyé une mesure le jour du relevé (aucune condition sur le Fuel Sensor) : ${l1}`,
    `2. Relevé ENOC (gardien ou refueling) ou société de gardiennage (fichier importé, novembre et après), le plus récent du jour : ${l2}`,
    `3. Relevé de terrain (fichier de clôture) : ${l3}`,
    ...(b.compteur_retenu_h == null ? ["", "Aucune source valable : index n.d. (jamais remplacé par 0)."] : []),
  ].join("\n");
}

const srcCompteur = (b: ConsoStockInitialSources | null | undefined) => (
  <span title={processCompteur(b)} style={{ cursor: "help" }}>
    {b?.source_compteur ?? <span style={{ color: "#94A0B4" }}>n.d.</span>} <span style={{ color: b?.compteur_fms_fige ? "#B7791F" : "#94A0B4" }}>ⓘ</span>
  </span>);

type Brut = string | number | null | undefined;
/** `x` : valeur écrite dans l'export Excel quand elle n'est pas simplement celle du champ `f`. */
/** `parts` : colonnes réunies dans celle-ci à l'écran (F8) ; l'export de la vue les écrit une par une. */
type Col = { h: string; w: number; f?: string; left?: boolean; tot?: [string, string]; x?: (r: ConsoRow) => Brut; render: (r: ConsoRow) => ReactNode; parts?: Col[] };
export type ColFilters = Record<string, string[]>;
type ColFilterProps = { colFilters?: ColFilters; onColFilter?: (key: string, values: string[] | null) => void; loadValues?: (key: string) => Promise<ColValue[]> };
export type ConsoTotaux = Record<string, Record<string, { total: number | null; sites: number; comptage?: boolean; oui?: boolean; valeur?: string;
  moyenne?: number | null; autres?: Record<string, number> }>> | null | undefined;

// Fiabilité Fuel Sensor (%) : calculée avec les seules données FMS, affichée pour information. Règle du Fuel Manager (02/12/2026) :
// le Fuel Sensor n'est retenu (stock et compteur) que si son statut DÉCLARÉ est « Oui » (fichier « Fiabilité capteurs »), sinon
// relevé ENOC, sinon relevé de terrain ; le survol explique les paramètres
const fiabilite = (pct: number | null | undefined, f: FiabiliteFuelSensor | undefined) => {
  if (pct === null || pct === undefined) {
    return <span style={{ color: "#94A0B4" }} title={`Fiabilité Fuel Sensor n.d. : ${f?.fiabilite_motif ?? "lecture FMS en cours"}`}>n.d.</span>;
  }
  const ecarts = Object.entries(f?.fiabilite_ecarts ?? {});
  const tip = [
    `Fiabilité Fuel Sensor = ${f?.fiabilite_jours_fiables ?? "?"} jour(s) fiable(s) sur ${f?.fiabilite_jours ?? 30} (du ${fr(f?.fiabilite_debut)} au ${fr(f?.fiabilite_fin)}) = ${pct.toLocaleString("fr-FR")} %.`,
    "Un jour est fiable si :", ...(f?.fiabilite_criteres ?? []).map((c) => `  • ${c}`),
    ecarts.length ? `Jours non fiables : ${ecarts.map(([k, n]) => `${n} × ${k}`).join(" ; ")}.` : "Aucun jour non fiable.",
    "Source : données FMS uniquement (Snowflake VW_FUEL_REPORT). Le Fuel Sensor est retenu pour le stock si ce taux atteint le seuil et si son statut de fiabilité (colonne voisine) n'est ni « Décalé » ni « Non fiable » ; sinon relevé ENOC, sinon relevé de terrain.",
  ].join("\n");
  const color = pct >= 80 ? "#1E7B3C" : pct >= 50 ? "#B7791F" : "#B42318";
  return <span title={tip} style={{ fontWeight: 700, color }}>{pct.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %</span>;
};

// Statut de fiabilité Fuel Sensor (16/12/2026) : 3 contrôles cuve ; le survol explique ce qui a été appliqué
const CERT_STYLE: Record<CertificationFuelSensor["code"], { bg: string; fg: string; icone: string }> = {
  CERTIFIE: { bg: "#E6F4EA", fg: "#1E7B3C", icone: "✓" }, PROBABLE: { bg: "#FFF8E1", fg: "#8A6100", icone: "≈" },
  DECALE: { bg: "#FFF1E6", fg: "#B4530A", icone: "↕" }, NON_CERTIFIE: { bg: "#F1F3F6", fg: "#5B6B82", icone: "✗" },
  SANS_PREUVE: { bg: "#F1F3F6", fg: "#5B6B82", icone: "?" },
};
const statutFiabilite = (f: FiabiliteFuelSensor | undefined) => {
  const c = f?.certification;
  if (!c) {
    const motif = f?.fiabilite_pct == null ? (f?.fiabilite_motif ?? "pas de données Fuel Sensor") : "statut pas encore calculé (rechargez la période)";
    return <span style={{ color: "#94A0B4" }} title={`Statut de fiabilité n.d. : ${motif}`}>n.d.</span>;
  }
  const st = CERT_STYLE[c.code];
  const retenu = c.code === "DECALE" || c.code === "NON_CERTIFIE" ? "Fuel Sensor NON retenu pour le stock : relevé ENOC, sinon relevé de terrain."
    : c.code === "SANS_PREUVE" ? "Fuel Sensor retenu avec réserve (aucune preuve cuve sur la période)." : "Fuel Sensor retenu pour le stock.";
  const tip = [
    `Statut : ${libelleCapteur(c)} — ${c.pourquoi}.`, retenu, "",
    `Contrôles appliqués (${c.periode ?? "60 jours avant le relevé"}) :`,
    ...(c.controles ?? []).map((x) => `  • ${x.controle} : ${x.resultat} — ${x.detail}`), "",
    c.regle ?? "",
  ].join("\n");
  return <span title={tip} style={{ display: "inline-block", padding: "2px 8px", borderRadius: 10, fontWeight: 700, fontSize: 12,
    background: st.bg, color: st.fg, whiteSpace: "nowrap", cursor: "help" }}>{st.icone} {libelleCapteur(c)}</span>;
};

// Relevé ENOC retenu (quantité et compteur) : le plus récent du jour entre le relevé de gardien et les refuelings ; d'où il vient au survol
const POINT_LABEL: Record<ReleveEnocPoint["type"], string> = {
  gardien: "relevé de gardien", gardien_fichier: "relevé de la société de gardiennage (fichier importé)", gardien_fichier_estime: "relevé de la société de gardiennage en cm, converti avec la cuve proposée (estimé, avec réserve)", avant: "niveau avant refueling", apres: "niveau après refueling",
  apres_estime: "niveau après refueling estimé (niveau avant + quantité, sans niveau après déclaré)",
};
const heureFr = (h: string | null | undefined) => (h ? `${fr(h.slice(0, 10))}${h.length > 10 ? ` à ${h.slice(11, 16)}` : ""}` : "heure inconnue");
const releveEnoc = (v: number | null | undefined, rel: ReleveEnoc | null | undefined, quoi: "quantite" | "compteur", d = 0) => {
  const p = quoi === "quantite" ? rel?.releve : rel?.releve_compteur;
  const lines = [
    p ? `Source : ${p.type.startsWith("gardien_fichier") ? "Sociétés de gardiennage" : "ENOC"} — ${POINT_LABEL[p.type]}${p.ref ? ` ${p.ref}` : ""}, ${heureFr(p.heure)}.` : "Aucun relevé ENOC utilisable ce jour-là.",
    "Règle : relevé le plus récent du jour entre le gardien ENOC, les refuelings (niveau avant, niveau après) et, novembre et après, le fichier importé de la société de gardiennage.",
    ...(quoi === "quantite" ? ["Stock retenu depuis un ticket de refueling (règle du 05/12/2026) : ticket non clôturé → relevé de terrain, sinon niveau avant + quantité approuvée ; ticket clôturé → niveau après ravitaillement déclaré, sinon relevé de terrain."] : []),
    ...(rel?.nb_releves && rel.nb_releves > 1 ? [`${rel.nb_releves} relevés ENOC ce jour-là.`] : []),
    ...(rel?.ecartes?.length ? ["Écartés : " + rel.ecartes.join(" ; ") + "."] : []),
  ];
  const tip = lines.join("\n");
  if (v === null || v === undefined) return <span style={{ color: "#94A0B4" }} title={tip}>n.d.</span>;
  return <span title={tip} style={p?.type === "apres_estime" ? { color: "#B7791F" } : undefined}>
    {v.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d })}{p?.type === "apres_estime" ? " *" : ""}</span>;
};

// Statut de fiabilité du Fuel Sensor déclaré par le Fuel Manager (fichier « Fiabilité capteurs ») : seul « OUI » permet de retenir
// le Fuel Sensor pour les stocks (règle du 02/12/2026) ; détail du fichier au survol ; n.d. + raison si absent
const FS_COULEUR: Record<string, string> = { "OUI": "#1E7B3C", "NON": "#B42318", "NON INSTALLÉ": "#5B6B82" };
const fuelSensorFiable = (r: ConsoRow) => {
  const v = r.inventaire?.fuel_sensor_fiable;
  const d = r.inventaire?.fuel_sensor_fiable_detail;
  if (!v) return <span style={{ color: "#94A0B4" }} title={`Statut n.d. : ${d?.motif ?? "aucun fichier « Fiabilité capteurs » importé (Configuration)"}`}>n.d.</span>;
  const tip = [`Statut déclaré par le Fuel Manager (fichier « ${d?.fichier ?? "Fiabilité capteurs"} »)`,
    v === "OUI" ? "Fuel Sensor retenu en priorité pour les stocks initial et final et le compteur"
      : "Fuel Sensor non retenu : relevé ENOC, sinon relevé de terrain (règle du 02/12/2026)",
    d?.niveau_l_fichier != null && d.niveau_l_fichier !== "" ? `Niveau dans le fichier : ${d.niveau_l_fichier}` : null,
    d?.derniere_donnee_fs ? `Dernière donnée reçue du Fuel Sensor : ${d.derniere_donnee_fs}` : null,
    d?.debitmetre ? `Débitmètre fiable : ${d.debitmetre}` : null].filter(Boolean).join("\n");
  return <span title={tip} style={{ fontWeight: 700, color: FS_COULEUR[v] ?? "#0B1220" }}>{v}</span>;
};

// Bloc INVENTAIRE : colonnes du fichier Base GE (VF7, 16/12/2026), dans l'ordre du fichier ; sa valeur passe devant Gestion des
// sites / Snowflake ; la source est donnée au survol ; case vide → n.d.
type InvKey = Exclude<keyof NonNullable<ConsoRow["inventaire"]>, "fuel_sensor_fiable_detail" | "sources" | "latitude" | "longitude">;
const inv = (k: InvKey) => (r: ConsoRow) => {
  const v = r.inventaire?.[k] as string | number | null | undefined;
  if (v === null || v === undefined || v === "") return txt(null);
  const s = r.inventaire?.sources?.[k] ?? (r.inventaire?.base_ge_fichier ? "Fichier Base GE" : null);
  const tip = s ? `Source : ${s}${r.inventaire?.base_ge_fichier && s === "Fichier Base GE" ? ` (${r.inventaire.base_ge_fichier})` : ""}` : undefined;
  return <span title={tip}>{typeof v === "number" ? v.toLocaleString("fr-FR") : v}</span>;
};
const INVENTAIRE: Col[] = [
  { h: "Nom du site", w: 150, f: "site_name", left: true, render: (r) => r.site_name ?? "—" },
  { h: "Statut Facturation", w: 90, f: "inventaire.statut_facturation", render: inv("statut_facturation") },
  { h: "Batch opérationnel", w: 95, f: "inventaire.batch_operationnel", render: inv("batch_operationnel") },
  { h: "Ville", w: 100, f: "inventaire.ville", render: inv("ville") },
  { h: "Zone (Urbain / Rural)", w: 85, f: "inventaire.zone_urbain_rural", render: inv("zone_urbain_rural") },
  { h: "Type de site (Greenfield / Rooftop)", w: 100, f: "inventaire.type_site", render: inv("type_site") },
  { h: "Région O&M", w: 110, f: "inventaire.region", render: inv("region") },
  { h: "Typologie réelle", w: 105, f: "inventaire.typologie_reelle", render: inv("typologie_reelle") },
  { h: "Typo simple", w: 120, f: "inventaire.typo_simple", render: inv("typo_simple") },
  { h: "Typologie Facturée", w: 110, f: "inventaire.typologie_facturee", render: inv("typologie_facturee") },
  { h: "Typologie facturée standard", w: 100, f: "inventaire.typologie_facturee_standard", render: inv("typologie_facturee_standard") },
  { h: "Détails Typologie facturée standard", w: 160, f: "inventaire.details_typologie_facturee_standard", left: true, render: inv("details_typologie_facturee_standard") },
  { h: "Statut Site facturé avec ou sans GE", w: 130, f: "inventaire.statut_facture_ge", left: true, render: inv("statut_facture_ge") },
  { h: "Cohérence inventaire", w: 120, f: "inventaire.coherence_inventaire", render: (r) => { const i = r.inventaire;
    return !i?.coherence_inventaire ? ND("Statut de facturation absent : rien à comparer")
      : <span title={i.coherence_motif ?? "Statut de facturation, Base GE et stock concordent"} style={i.coherence_motif ? { color: "#8A4B00", fontWeight: 700 } : { color: "#1E7B3C" }}>
          {i.coherence_inventaire}{i.coherence_motif ? <span style={{ display: "block", fontSize: 10.5, fontWeight: 500, whiteSpace: "normal" }}>{i.coherence_motif}</span> : null}</span>; } },
  { h: "Typologie Cible Contractuelle", w: 110, f: "inventaire.typologie_cible", render: inv("typologie_cible") },
  { h: "Puissance contractuelle", w: 95, f: "inventaire.puissance_contractuelle", render: inv("puissance_contractuelle") },
  { h: "Indoor / Outdoor", w: 90, f: "inventaire.indoor_outdoor", render: inv("indoor_outdoor") },
  { h: "On-Grid / Off-Grid", w: 90, f: "inventaire.on_grid", render: inv("on_grid") },
  { h: "Priorité", w: 70, f: "inventaire.priorite", render: inv("priorite") },
  { h: "Catégorie", w: 95, f: "inventaire.categorie", render: inv("categorie") },
  { h: "Site class", w: 75, f: "inventaire.site_class", render: inv("site_class") },
  { h: "Données Fuel Sensor fiables (Fuel Manager)", w: 110, f: "inventaire.fuel_sensor_fiable", render: fuelSensorFiable },
];
const STOCK_INITIAL: Col[] = [
  { h: "Date de Relevé Initiale", w: 95, f: "stock_initial_sources.date", render: (r) => fr(r.stock_initial_sources?.date) },
  { h: "Quantité laissée à la date initiale (relevé de terrain)", w: 115, f: "stock_initial_sources.terrain_l", tot: ["stock_initial_sources", "terrain_l"], render: (r) => num(r.stock_initial_sources?.terrain_l) },
  { h: "Quantité laissée à la date initiale (Société de gardiennage / Refueling ENOC)", w: 115, f: "stock_initial_sources.gardiennage_l", tot: ["stock_initial_sources", "gardiennage_l"], render: (r) => releveEnoc(r.stock_initial_sources?.gardiennage_l, r.stock_initial_sources?.releve_enoc, "quantite") },
  { h: "Quantité laissée à la date initiale (Fuel Sensor FMS)", w: 115, f: "stock_initial_sources.fms_l", tot: ["stock_initial_sources", "fms_l"], render: (r) => num(r.stock_initial_sources?.fms_l) },
  { h: "Fiabilité Fuel Sensor", w: 90, f: "stock_initial_sources.fms_fiabilite_pct", render: (r) => fiabilite(r.stock_initial_sources?.fms_fiabilite_pct, r.stock_initial_sources?.fms_fiabilite) },
  { h: "Statut de fiabilité Fuel Sensor", w: 130, f: "stock_initial_sources.fms_certification", render: (r) => statutFiabilite(r.stock_initial_sources?.fms_fiabilite) },
  { h: "Quantité laissée retenue", w: 100, f: "stock_initial_sources.retenue_l", tot: ["stock_initial_sources", "retenue_l"], render: (r) => <b>{num(r.stock_initial_sources?.retenue_l)}</b> },
  { h: "Source de donnée de stock", w: 150, f: "stock_initial_sources.source", left: true, render: (r) => srcTxt(r.stock_initial_sources?.source, [r.stock_initial_sources?.fms_ecarte_motif, r.stock_initial_sources?.enoc_ecarte_motif].filter(Boolean).join(" ; ") || null) },
  { h: "Relevé visuel du compteur GE (relevé de terrain)", w: 115, f: "stock_initial_sources.compteur_terrain_h", tot: ["stock_initial_sources", "compteur_terrain_h"], render: (r) => num(r.stock_initial_sources?.compteur_terrain_h, 2) },
  { h: "Relevé visuel du compteur GE (Société de gardiennage / Refueling ENOC)", w: 115, f: "stock_initial_sources.compteur_gardiennage_h", tot: ["stock_initial_sources", "compteur_gardiennage_h"], render: (r) => releveEnoc(r.stock_initial_sources?.compteur_gardiennage_h, r.stock_initial_sources?.releve_enoc, "compteur", 2) },
  { h: "Relevé visuel du compteur GE (Index Compteur FMS)", w: 115, f: "stock_initial_sources.compteur_fms_h", tot: ["stock_initial_sources", "compteur_fms_h"], render: (r) => idxPanel(r.stock_initial_sources) },
  { h: "Relevé du compteur GE retenu", w: 105, f: "stock_initial_sources.compteur_retenu_h", tot: ["stock_initial_sources", "compteur_retenu_h"], render: (r) => <b>{num(r.stock_initial_sources?.compteur_retenu_h, 2)}</b> },
  { h: "Source de donnée index compteur", w: 150, f: "stock_initial_sources.source_compteur", left: true, render: (r) => srcCompteur(r.stock_initial_sources) },
];
// C7 (décembre 2026 et après) : relevés réels de la chaîne terrain, à leur date et avec leur source ; aucune quantité projetée. Les stocks figé et projeté
// restent dans le seul bloc « Estimation stock fuel ».
type CleTerrain = "stock_initial_terrain" | "stock_final_terrain";
const ND = (title?: string) => <span style={{ color: "#94A0B4" }} title={title}>n.d.</span>;
const colsTerrain = (bloc: CleTerrain, quand: "initiale" | "finale", suite: Col[]): Col[] => {
  const b = (r: ConsoRow): BlocTerrain | null | undefined => r[bloc];
  const ouverte = (r: ConsoRow) => b(r)?.jours_ouverts != null;
  const qte = (cle: "terrain_l" | "gardiennage_l" | "fms_l", lib: string): Col => ({ h: `Quantité laissée à la date ${quand} (${lib})`, w: 115, f: `${bloc}.${cle}`, tot: [bloc, cle],
    render: (r) => (b(r)?.[cle] == null ? ND(ouverte(r) ? b(r)?.motif ?? "période ouverte" : b(r)?.date ? `aucune valeur de cette source le ${fr(b(r)!.date)}` : b(r)?.motif ?? undefined) : num(b(r)![cle])) });
  return [
    { h: `Date de relevé ${quand}`, w: 95, f: `${bloc}.date`, tot: quand === "finale" ? [bloc, "date"] : undefined, x: (r) => (b(r)?.date ? fr(b(r)!.date) : ouverte(r) ? "" : null),
      render: (r) => (b(r)?.date ? <span title="Date réelle du relevé retenu">{fr(b(r)!.date)}</span> : ouverte(r) ? <span title={b(r)?.motif ?? undefined} aria-label="aucun relevé" /> : ND(b(r)?.motif ?? undefined)) },
    qte("terrain_l", "relevé de terrain"), qte("gardiennage_l", "société de gardiennage / refueling ENOC"), qte("fms_l", "Fuel Sensor FMS"),
    suite[4], suite[5],                                                  // fiabilité du Fuel Sensor
    { h: "Quantité laissée retenue", w: 100, f: `${bloc}.retenue_l`, tot: [bloc, "retenue_l"], x: (r) => b(r)?.retenue_l ?? (ouverte(r) ? "" : null),
      render: (r) => (b(r)?.retenue_l == null ? (ouverte(r) ? <span title={b(r)?.motif ?? undefined} aria-label="aucun relevé" /> : ND(b(r)?.motif ?? undefined)) : <b>{num(b(r)!.retenue_l, Number.isInteger(b(r)!.retenue_l) ? 0 : 1)}</b>) },
    { h: "Source de donnée de stock", w: 190, f: `${bloc}.source`, left: true, x: (r) => [b(r)?.source, b(r)?.mention].filter(Boolean).join(", ") || null,
      render: (r) => (!b(r)?.source ? ND(b(r)?.motif ?? undefined)
        : <span title={[b(r)?.ref ? `Ticket ${b(r)!.ref}` : null, b(r)?.motif].filter(Boolean).join(" ; ") || undefined} style={{ whiteSpace: "normal", ...(ouverte(r) ? { color: "#8A4B00", fontWeight: 700 } : {}) }}>
            {b(r)!.source}{b(r)?.mention ? <span style={{ display: "block", fontSize: 11, color: "#8A5A00" }}>{b(r)!.mention}</span> : null}</span>) },
    ...(quand === "finale" ? DERNIER : []),
    ...suite.slice(8),                                                   // index du compteur GE
  ];
};
// § 3.4 : dernier relevé réel connu, à côté du relevé de fin. Il ne le remplace pas : la date finale reste vide tant qu'aucun relevé ne ferme le mois.
const DERNIER: Col[] = [
  { h: "Dernier relevé réel connu : date", w: 105, f: "dernier_releve.date", tot: ["dernier_releve", "date"], render: (r) => { const d = r.dernier_releve;
    return d?.date ? <b title={d.remarque ?? "Ce relevé ferme le mois"}>{fr(d.date)}</b> : ND(d?.motif ?? undefined); } },
  { h: "Dernier relevé réel connu : quantité (L)", w: 110, f: "dernier_releve.quantite_l", render: (r) => { const d = r.dernier_releve;
    return d?.quantite_l == null ? ND(d?.motif ?? undefined) : num(d.quantite_l, Number.isInteger(d.quantite_l) ? 0 : 1); } },
  { h: "Dernier relevé réel connu : source", w: 170, f: "dernier_releve.source", left: true, x: (r) => [r.dernier_releve?.source, r.dernier_releve?.mention].filter(Boolean).join(", ") || null,
    render: (r) => { const d = r.dernier_releve; return !d?.source ? ND(d?.motif ?? undefined) : <span title={d.ref ? `Référence : ${d.ref}` : undefined} style={{ display: "block", whiteSpace: "normal" }}>{d.source}
      {d.mention ? <span style={{ display: "block", fontSize: 11, color: "#8A5A00" }}>{d.mention}</span> : null}</span>; } },
  { h: "Pourquoi il ne ferme pas le mois", w: 210, f: "dernier_releve.remarque", left: true, x: (r) => (r.dernier_releve?.date ? r.dernier_releve.remarque ?? "" : null), render: (r) => { const d = r.dernier_releve;
    return !d?.date ? ND(d?.motif ?? undefined) : d.remarque ? <span style={{ display: "block", whiteSpace: "normal" }}>{d.remarque}</span> : <span style={{ color: "#94A0B4" }} title="Ce relevé ferme le mois">—</span>; } },
  { h: "Fuel Sensor, dernier niveau : date (information)", w: 110, f: "dernier_releve.fms_date", tot: ["dernier_releve", "fms_date"],
    render: (r) => (r.dernier_releve?.fms_date ? fr(r.dernier_releve.fms_date) : ND("Aucun niveau Fuel Sensor reçu dans la période")) },
  { h: "Fuel Sensor, dernier niveau : quantité (L) (information)", w: 115, f: "dernier_releve.fms_l",
    render: (r) => (r.dernier_releve?.fms_l == null ? ND("Aucun niveau Fuel Sensor reçu dans la période") : <span title="Pour information : le Fuel Sensor n'est pas admis comme relevé de fin de mois">{num(r.dernier_releve.fms_l)}</span>) },
];
// F6 : période fermée, ou jours sans relevé réel ; se trie sur les jours, se filtre sur l'état
const FIN_PERIODE: Col = { h: "Fin de période", w: 125, f: "fin_periode.etat", tot: ["fin_periode", "etat"], x: finTexte, render: pastilleFin };
const REFUS: Col[] = [
  { h: "Tickets refusés comme borne", w: 190, f: "tickets_refuses.libelle", left: true, render: (r) => { const t = r.tickets_refuses;
    return !t || t.nb == null ? ND(t?.motif_nd ?? undefined) : t.nb === 0 ? "0" : <span style={{ display: "block", whiteSpace: "normal" }}>{t.libelle}</span>; } },
  { h: "Motif du refus", w: 230, f: "tickets_refuses.motifs", left: true, x: (r) => (r.tickets_refuses?.nb === 0 ? "" : r.tickets_refuses?.motifs), render: (r) => { const t = r.tickets_refuses;
    return !t || t.nb == null ? ND(t?.motif_nd ?? undefined) : t.nb === 0 ? <span style={{ color: "#94A0B4" }} title="Aucun ticket refusé">—</span>
      : <span style={{ display: "block", whiteSpace: "normal" }}>{t.motifs}</span>; } },
];
// F8 : à l'écran, 6 colonnes au lieu de 15 pour le stock final ; compteur du GE et tickets refusés ne changent pas. Tout revient avec « détail », et l'export du tableau garde tout
function regrouperFinal(cols: Col[]): Col[] {
  const de = (f: string) => cols.find((c) => c.f === f)!;
  const S = "stock_final_terrain", D = "dernier_releve", F = "stock_final_sources";
  const source = de(`${S}.source`), ouverte = (r: ConsoRow) => r.stock_final_terrain?.jours_ouverts != null;      // « Fin de période » le dit déjà : pas de source sans relevé de fin
  return [FIN_PERIODE,
    { ...de(`${S}.retenue_l`), h: "Stock final retenu (L)" }, { ...source, h: "Source retenue", x: (r) => (ouverte(r) ? null : source.x!(r)), render: (r) => (ouverte(r) ? ND(r.stock_final_terrain?.source ?? undefined) : source.render(r)) },
    { h: "Dernier relevé réel", w: 190, f: `${D}.date`, left: true, tot: [D, "date"], parts: [de(`${D}.date`), de(`${D}.quantite_l`), de(`${D}.source`)], render: dernierReleveReel },
    { h: "Pourquoi et action", w: 240, f: `${D}.remarque`, left: true, x: (r) => { const p = pourquoiEtAction(r); return [p.pourquoi, p.action].filter(Boolean).join(" ; ") || null; }, render: cellulePourquoi,
      parts: [{ h: "Pourquoi", w: 0, x: (r) => pourquoiEtAction(r).pourquoi, render: () => null }, { h: "Action", w: 0, x: (r) => pourquoiEtAction(r).action ?? "", render: () => null }] },
    { h: "Autres sources", w: 200, left: true, x: autresTexte, render: autresSources,
      parts: [`${S}.terrain_l`, `${S}.gardiennage_l`, `${S}.fms_l`, `${F}.fms_fiabilite_pct`, `${F}.fms_certification`, `${D}.fms_date`, `${D}.fms_l`].map(de) },
    ...cols.filter((c) => /^(stock_final_sources\.(compteur_|source_compteur)|tickets_refuses\.)/.test(c.f ?? ""))];
}
const DATE_FINALE_SRC: Record<string, string> = {
  FICHIER: "Date lue dans la ligne du fichier de clôture (Closing / Output App Fuel)",
  RELEVE: "Date du relevé de stock retenu, le dernier jour du mois (R-08)",
  CALCULEE: "Dernier jour du mois : aucun relevé ENOC ni Fuel Sensor fiable du J−15 au J+1 (R-08), stock final n.d.",
  DECALEE: "Date du relevé admis le plus proche du dernier jour du mois, entre J−15 et J+1 (R-08)",
};
const dateFinaleTitle = (rv: ConsoRavitaillement | null | undefined) => {
  const base = DATE_FINALE_SRC[rv?.date_finale_source ?? "FICHIER"] ?? DATE_FINALE_SRC.FICHIER;
  const dd = rv?.date_finale_decalee;
  return dd ? `${base} (dernier jour : ${fr(dd.date_cible)}, écart ${dd.jours > 0 ? "+" : ""}${dd.jours} j)` : base;
};
// Bloc stock final : à la Date de Relevé Finale du fichier ; retenu = FMS si statut déclaré « Oui », sinon relevé ENOC, sinon relevé de terrain.
// Novembre et après (sans fichier) : relevé admis (FMS fiabilité calculée ≥ 90 % ou ENOC) le plus proche du dernier jour, J−15 à J+1 (R-08), sinon n.d. motivé
const STOCK_FINAL: Col[] = [
  { h: "Date de Relevé Finale", w: 95, f: "ravitaillement.date_finale_fichier", render: (r) => (r.ravitaillement?.date_finale_fichier
    ? <span title={dateFinaleTitle(r.ravitaillement)}>{fr(r.ravitaillement.date_finale_fichier)}</span>
    : <span style={{ color: "#94A0B4" }} title="Absente du fichier de clôture">n.d.</span>) },
  { h: "Quantité laissée à la date finale (relevé de terrain)", w: 115, f: "stock_final_sources.terrain_l", tot: ["stock_final_sources", "terrain_l"], render: (r) => num(r.stock_final_sources?.terrain_l) },
  { h: "Quantité laissée à la date finale (Société de gardiennage / Refueling ENOC)", w: 115, f: "stock_final_sources.gardiennage_l", tot: ["stock_final_sources", "gardiennage_l"], render: (r) => releveEnoc(r.stock_final_sources?.gardiennage_l, r.stock_final_sources?.releve_enoc, "quantite") },
  { h: "Quantité laissée à la date finale (Fuel Sensor FMS)", w: 115, f: "stock_final_sources.fms_l", tot: ["stock_final_sources", "fms_l"], render: (r) => num(r.stock_final_sources?.fms_l) },
  { h: "Fiabilité Fuel Sensor", w: 90, f: "stock_final_sources.fms_fiabilite_pct", render: (r) => fiabilite(r.stock_final_sources?.fms_fiabilite_pct, r.stock_final_sources?.fms_fiabilite) },
  { h: "Statut de fiabilité Fuel Sensor", w: 130, f: "stock_final_sources.fms_certification", render: (r) => statutFiabilite(r.stock_final_sources?.fms_fiabilite) },
  { h: "Quantité laissée retenue", w: 100, f: "stock_final_sources.retenue_l", tot: ["stock_final_sources", "retenue_l"], render: (r) => <b>{num(r.stock_final_sources?.retenue_l)}</b> },
  { h: "Source de donnée de stock", w: 150, f: "stock_final_sources.source", left: true, render: (r) => srcTxt(r.stock_final_sources?.source, [r.stock_final_sources?.retenue_motif, r.stock_final_sources?.fms_ecarte_motif, r.stock_final_sources?.enoc_ecarte_motif].filter(Boolean).join(" ; ") || null) },
  { h: "Relevé visuel du compteur GE (relevé de terrain)", w: 115, f: "stock_final_sources.compteur_terrain_h", tot: ["stock_final_sources", "compteur_terrain_h"], render: (r) => num(r.stock_final_sources?.compteur_terrain_h, 2) },
  { h: "Relevé visuel du compteur GE (Société de gardiennage / Refueling ENOC)", w: 115, f: "stock_final_sources.compteur_gardiennage_h", tot: ["stock_final_sources", "compteur_gardiennage_h"], render: (r) => releveEnoc(r.stock_final_sources?.compteur_gardiennage_h, r.stock_final_sources?.releve_enoc, "compteur", 2) },
  { h: "Relevé visuel du compteur GE (Index Compteur FMS)", w: 115, f: "stock_final_sources.compteur_fms_h", tot: ["stock_final_sources", "compteur_fms_h"], render: (r) => idxPanel(r.stock_final_sources) },
  { h: "Relevé du compteur GE retenu", w: 105, f: "stock_final_sources.compteur_retenu_h", tot: ["stock_final_sources", "compteur_retenu_h"], render: (r) => <b>{num(r.stock_final_sources?.compteur_retenu_h, 2)}</b> },
  { h: "Source de donnée index compteur", w: 150, f: "stock_final_sources.source_compteur", left: true, render: (r) => srcCompteur(r.stock_final_sources) },
];
// Fabricant et type de GE : fichier Base GE (Configuration) d'abord — fabricant lu dans le libellé « Type de GE » — puis Snowflake / ENOC ; source affichée ; plusieurs GE séparés par « / »
// Puissance PRP : GENSET DB du fichier de clôture (type de GE exact) ; plusieurs GE séparés par « / » ; raison au survol si absente
const prp = (r: ConsoRow, v: number[] | null | undefined) => (v && v.length
  ? <span title={r.estimation_theorique?.prp_source ?? undefined}>{v.map((x) => x.toLocaleString("fr-FR", { maximumFractionDigits: 2 })).join(" / ")}</span>
  : <span style={{ color: "#94A0B4" }} title={r.estimation_theorique?.prp_motif ?? "Type de GE inconnu"}>n.d.</span>);
// Temps de marche GE (h) sur la plage du fichier ; au survol : source et jours renseignés / jours de la période
const heures = (v: number | null | undefined, tip: string) => (v === null || v === undefined
  ? <span style={{ color: "#94A0B4" }} title={tip}>n.d.</span>
  : <span title={tip}>{v.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>);
const joursTip = (r: ConsoRow, n: number | null | undefined, src: string) =>
  `${src} — ${n ?? 0} jour(s) renseigné(s) sur ${r.estimation_theorique?.tm_jours_periode ?? "?"} (lendemain de la date initiale → date finale)`;
// Puissance (kW) : n.d. si non mesurée (jamais 0 par défaut), source / raison au survol
// CPH aux puissances minimale / médiane / maximale de la SOURCE de la puissance retenue (décision du 05/12/2026) :
// redresseur retenu → puissances redresseur, GE → GE, Load DC (+ recharge batterie) → Load DC, Grid → Grid
const CPH_NOM = { min: "minimale", median: "médiane", max: "maximale" } as const;
const cphNiveau = (e: ConsoRow["estimation_theorique"] | undefined, k: "min" | "median" | "max") => {
  const v = e?.[`cph_${k}_l_h`], p = e?.[`cph_${k}_p_kw`], x = e?.[`cph_${k}_taux_charge`], motif = e?.[`cph_${k}_motif`];
  const fmt = (n: number, d = 2) => n.toLocaleString("fr-FR", { maximumFractionDigits: d });
  const tip = [
    `CPH à la puissance ${CPH_NOM[k]} de la source retenue (${e?.p_retenue_source ?? "n.d."})`,
    p != null ? `Puissance ${CPH_NOM[k]} : ${fmt(p)} kW${x != null ? ` → taux de charge ${fmt(x * 100, 1)} %` : ""}` : null,
    e?.cph_a != null ? `CPH = a·x² + b·x + c avec a = ${e.cph_a}, b = ${e.cph_b}, c = ${e.cph_c} (GENSET DB, type ${e.type_ge ?? "?"})` : null,
    k === "median" ? "Le CPH médian est le CPH théorique." : "Min / max : mêmes valeurs journalières que la médiane de cette source.",
    motif ?? null,
  ].filter(Boolean).join("\n");
  if (v == null) return <span style={{ color: "#94A0B4" }} title={tip}>n.d.</span>;
  return <span title={tip} style={e?.[`cph_${k}_extrapolation`] ? { color: "#B7791F" } : undefined}>
    {v.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{e?.[`cph_${k}_extrapolation`] ? " *" : ""}</span>;
};
const kw = (v: number | null | undefined, tip: string) => (v === null || v === undefined
  ? <span style={{ color: "#94A0B4" }} title={tip}>n.d.</span>
  : <span title={tip}>{v.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>);
// Min / max d'une puissance : mêmes valeurs journalières que la médiane ; n.d. quand la médiane l'est (jamais 0)
type MinMax = "p_rect" | "p_ge" | "p_grid";
const SOURCE_MM: Record<MinMax, string> = {
  p_rect: "jours qualifiés (≥ 50 % de disponibilité), sinon mesures valides de la période (RECTIFIER_EFFICIENCY_STATUS)",
  p_ge: "jours de marche (production GE ÷ heures de marche, GENSET_REPORT) ; jour au-delà de 105 % × kVA × 0,8 écarté",
  p_grid: "puissances AC journalières (compteur AC, Snowflake), mesures > 0",
};
// % du temps de la période passé à chaque niveau de la puissance (crête / médiane / minimale, ± 20 % de la médiane)
type Niveau = "crete" | "mediane" | "min";
const NIVEAU_DEF: Record<Niveau, string> = {
  crete: "niveau crête (mesures plus proches de la puissance max que de la médiane)", mediane: "niveau médian (mesures plus proches de la médiane que du min et du max)",
  min: "niveau minimal (mesures plus proches de la puissance min que de la médiane)",
};
const pctTemps = (r: ConsoRow, p: MinMax, n: Niveau) => {
  const e = r.estimation_theorique as Record<string, unknown> | undefined;
  const v = e?.[`${p}_pct_${n}`] as number | null | undefined;
  if (v == null) return null;
  const moy = n === "mediane" ? null : (e?.[`${p}_${n === "crete" ? "crete" : "min"}_moy_kw`] as number | null | undefined);
  const tip = `${v.toLocaleString("fr-FR")} % du temps mesuré au ${NIVEAU_DEF[n]}${p === "p_ge" ? " (pondéré par les heures de marche GE de chaque jour)"
    : p === "p_rect" ? " — mesures de 5 min, comparées au min, à la médiane et au max de leur jour"
    : p === "p_grid" ? " — relevés AC du jour, comparés au min, à la médiane et au max de leur jour" : ""}`
    + (moy != null ? ` ; puissance moyenne du niveau ${moy.toLocaleString("fr-FR")} kW` : "");
  return <div title={tip} style={{ fontSize: 10.5, color: "#5B6B82", marginTop: 2 }}>{v.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} % du temps</div>;
};
// Méthode « 5 minutes » de l'équipe data (extraction energy_runtime, F. Paulus LOKO ROKA) : colonnes de comparaison, calculées sur
// les pas de 5 min de GFMS_DATA_TRACKER_NC ; n'entrent dans aucun calcul (puissance retenue et conso théorique inchangées)
const GE5_METHODE = "Méthode « 5 minutes » de l'équipe data (energy_runtime) : pas de 5 min où le GE débite (puissance active > 0), "
  + "seuils bas / haut = 10e et 90e centiles du jour ; pour comparaison, n'entre dans aucun calcul";
const ge5 = (which: "min" | "mediane" | "max"): Col => {
  const champ = which === "mediane" ? "p5_ge_kw" : `p5_ge_${which}_kw`;
  const pct = which === "min" ? "p5_ge_pct_bas" : which === "max" ? "p5_ge_pct_haut" : "p5_ge_pct_milieu";
  const lib = which === "min" ? "min" : which === "max" ? "max" : "médiane";
  const niveau = which === "min" ? "puissance basse (sous le 10e centile)" : which === "max" ? "puissance haute (au-dessus du 90e centile)" : "puissance moyenne (entre les 10e et 90e centiles)";
  return {
    h: `Puissance ${lib} générateur — méthode 5 min (kW)`, w: 115, f: `estimation_theorique.${champ}`,
    tot: which === "mediane" ? ["estimation_theorique", champ] : undefined,
    x: (r) => (r.estimation_theorique as Record<string, unknown> | undefined)?.[champ] as number | null ?? (r.estimation_theorique?.p5_ge_arret ? "n.d. — GE à l'arrêt" : null),
    render: (r) => {
      const e = r.estimation_theorique as Record<string, unknown> | undefined;
      const v = e?.[champ] as number | null | undefined;
      const p = e?.[pct] as number | null | undefined;
      const tip = v == null ? ((e?.p5_ge_motif as string | null | undefined) ?? "Aucune mesure de 5 min sur la période")
        : `${GE5_METHODE}. ${which === "mediane" ? "Médiane des médianes du jour pondérée par le temps de marche" : which === "min" ? "Plus petite puissance > 0 mesurée" : "Plus grande puissance mesurée"} `
          + `sur ${(e?.p5_ge_jours as number | undefined) ?? "?"} jour(s), ${(e?.p5_ge_heures_actives as number | undefined)?.toLocaleString("fr-FR") ?? "?"} h où le GE débite ; `
          + `${p != null ? `${p.toLocaleString("fr-FR")} % du temps en ${niveau}` : ""}`;
      if (v == null && e?.p5_ge_arret) return <span style={{ color: "#5B6577" }} title={tip}>n.d. — GE à l'arrêt</span>;
      return <div style={{ lineHeight: 1.25 }}>{kw(v, tip)}{v != null && p != null
        && <div style={{ fontSize: 10.5, color: "#5A6B73" }}>{p.toLocaleString("fr-FR")} % du temps</div>}</div>;
    },
  };
};
const GE5_COLS: Col[] = [ge5("min"), ge5("mediane"), ge5("max"),
  { h: "Heures GE en marche — statut 5 min (h)", w: 110, f: "estimation_theorique.tm_ge_status1_h", tot: ["estimation_theorique", "tm_ge_status1_h"],
    render: (r) => {
      const e = r.estimation_theorique as Record<string, unknown> | undefined;
      const v = e?.tm_ge_status1_h as number | null | undefined;
      return kw(v, v == null ? ((e?.tm_ge_status_motif as string | null | undefined) ?? "Aucun statut GE reçu")
        : `Pas de 5 min au statut GE_STATUS = 1 (GE en marche) × 5 min, sur ${(e?.tm_ge_status_jours as number | undefined) ?? "?"} jour(s) de la période du site (méthode de l'équipe data) ; pour comparaison, n'entre dans aucun calcul`);
    } },
];

const mm = (p: MinMax, which: "min" | "max", label: string): Col => ({
  h: `Puissance ${which} mesurée ${label} (kW)`, w: 105, f: `estimation_theorique.${p}_${which}_kw`,
  render: (r) => {
    const e = r.estimation_theorique as Record<string, unknown> | undefined;
    const v = e?.[`${p}_${which}_kw`] as number | null | undefined;
    const moyJour = p === "p_rect" || p === "p_grid";   // décision du 03/12/2026 : moyenne des min / max journaliers
    const motifMm = moyJour ? (e?.[`${p}_min_max_motif`] as string | null | undefined) : null;
    const mesure = p === "p_rect" ? "mesure valide (P_DC ÷ rendement, RECTIFIER_EFFICIENCY_STATUS)" : "relevé AC > 0 (compteur AC, AC_METER)";
    const tip = v == null ? (motifMm ?? (e?.[`${p}_motif`] as string | null | undefined) ?? "Aucune mesure sur la période")
      : moyJour
        ? `Moyenne, sur les ${(e?.[`${p}_min_max_jours`] as number | undefined) ?? "?"} jour(s) de la période du site (Date initiale → Date finale), du ${which === "min" ? "plus petit" : "plus grand"} ${mesure} de chaque jour${motifMm ? ` ; ${motifMm}` : ""}`
        : `${which === "min" ? "Plus petite" : "Plus grande"} des valeurs qui servent à la médiane : ${SOURCE_MM[p]}`;
    return <>{kw(v, tip)}{pctTemps(r, p, which === "min" ? "min" : "crete")}</>;
  },
});
// Visibilité de chaque source de temps de marche GE (%) : seule une source vue sur plus de 50 % de la période est retenue
const VIS_DEF: Record<string, string> = {
  tm_dg_on: "jours renseignés (GENSET_REPORT) ÷ jours de la période",
  tm_rectifier: "créneaux 5 min reçus (RECTIFIER_EFFICIENCY_STATUS) ÷ (288 × jours de la période)",
  tm_terrain: "compteur cumulatif relevé aux deux dates du fichier : l'écart couvre toute la période (100 %)",
  tm_index_fms: "compteur cumulatif FMS lu aux deux dates du fichier : l'écart couvre toute la période (100 %)",
  tm_controleur: "100 % quand les deux index compteur panel GE (initial et final) existent, sinon n.d.",
};
const TM_ORDRE = "Ordre : Index Compteur FMS → compteur contrôleur GE → relevé de terrain → Alarme day_dg_on FMS → redresseur (day_rectifier_on), seulement hors réseau et sans day_dg_on ; seules les sources vues sur plus de 50 % de la période et cohérentes avec les kWh produits par le GE (kWh ÷ h ≤ PRP + 10 %, pas de 0 h quand le GE a tourné)";
const vis = (k: string, label: string): Col => ({
  h: `Visibilité ${label} (%)`, w: 90, f: `estimation_theorique.${k}_visibilite_pct`, render: (r) => {
    const e = r.estimation_theorique as Record<string, unknown> | undefined;
    const v = e?.[`${k}_visibilite_pct`] as number | null | undefined;
    const tip = `Visibilité = ${VIS_DEF[k]} ; retenue seulement au-dessus de 50 %`;
    if (v == null) return <span style={{ color: "#94A0B4" }} title={`${tip} — aucune valeur pour cette source`}>n.d.</span>;
    const low = v <= 50;
    return <span title={low ? `${tip} — ${v.toLocaleString("fr-FR")} % : source non retenue` : tip} style={low ? { color: "#B7791F" } : undefined}>
      {v.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %{low ? " *" : ""}</span>;
  },
});
// Valeur d'une source écartée (visibilité ≤ 50 %) : affichée en ocre avec « * », raison au survol
const heuresV = (ecart: string | null | undefined, v: number | null | undefined, tip: string) => (ecart && v != null
  ? <span style={{ color: "#B7791F" }} title={`${tip} — ${ecart}`}>{v.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} *</span>
  : heures(v, tip));
/** F9 : valeur calculée, soulignée en pointillé ; la formule et sa base sont au survol. */
const CALCULEE: CSSProperties = { borderBottom: "1px dotted #8C99AD", cursor: "help" };
/** Dates des deux relevés réels qui portent le chiffre : elles ne sont pas celles du mois affiché. */
const base = (r: ConsoRow) => { const b = baseCourte(r); return b && <span style={{ display: "block", fontSize: 10.5, fontWeight: 500, color: "#5B6577" }}>{b}</span>; };
const ESTIMATION_THEORIQUE: Col[] = [
  { h: "Fabricant GE", w: 130, f: "estimation_theorique.fabricant_ge", left: true, tot: ["estimation_theorique", "fabricant_ge"], render: (r) => txt(r.estimation_theorique?.fabricant_ge) },
  { h: "Type de GE", w: 130, f: "estimation_theorique.type_ge", left: true, tot: ["estimation_theorique", "type_ge"], render: (r) => txt(r.estimation_theorique?.type_ge) },
  { h: "Source de donnée GE", w: 170, f: "estimation_theorique.source_ge", left: true, tot: ["estimation_theorique", "source_ge"], render: (r) => txt(r.estimation_theorique?.source_ge) },
  { h: "Puissance PRP (kVA)", w: 95, f: "estimation_theorique.prp_kva", tot: ["estimation_theorique", "prp_kva"], render: (r) => prp(r, r.estimation_theorique?.prp_kva) },
  { h: "Puissance PRP (kW)", w: 95, f: "estimation_theorique.prp_kw", tot: ["estimation_theorique", "prp_kw"], render: (r) => prp(r, r.estimation_theorique?.prp_kw) },
  { h: "Temps de marche GE (Alarme day_dg_on FMS)", w: 115, f: "estimation_theorique.tm_dg_on_h", tot: ["estimation_theorique", "tm_dg_on_h"], render: (r) => heuresV(r.estimation_theorique?.tm_dg_on_ecart_motif, r.estimation_theorique?.tm_dg_on_h,
    joursTip(r, r.estimation_theorique?.tm_dg_on_jours, "Snowflake GENSET_REPORT (Day DG On)")) },
  vis("tm_dg_on", "Alarme day_dg_on FMS"),
  { h: "Temps de marche du redresseur (day_rectifier_on, contrôle)", w: 115, f: "estimation_theorique.tm_rectifier_h", tot: ["estimation_theorique", "tm_rectifier_h"], render: (r) => heuresV(r.estimation_theorique?.tm_rectifier_ecart_motif, r.estimation_theorique?.tm_rectifier_h,
    r.estimation_theorique?.tm_rectifier_controle ?? r.estimation_theorique?.tm_rectifier_motif ?? `${joursTip(r, r.estimation_theorique?.tm_rectifier_jours, r.estimation_theorique?.tm_rectifier_source && !r.estimation_theorique.tm_rectifier_source.startsWith("RECTIFIER_EFFICIENCY") ? `Snowflake ${r.estimation_theorique.tm_rectifier_source}, par jour borné à 24 h` : "Snowflake RECTIFIER_EFFICIENCY_STATUS : créneaux 5 min Good / Aged / Warning")} — disponibilité ${r.estimation_theorique?.tm_rectifier_dispo_pct ?? "n.d."} %${r.estimation_theorique?.tm_rectifier_off_grid === true ? "" : r.estimation_theorique?.tm_rectifier_off_grid === false ? " — site raccordé au réseau : heures réseau + GE, non retenues comme temps de marche GE" : " — type de raccordement inconnu : non retenues comme temps de marche GE"}`) },
  vis("tm_rectifier", "redresseur (day_rectifier_on)"),
  { h: "Temps de marche GE (relevé de terrain)", w: 115, f: "estimation_theorique.tm_terrain_h", tot: ["estimation_theorique", "tm_terrain_h"], render: (r) => heuresV(r.estimation_theorique?.tm_terrain_ecart_motif, r.estimation_theorique?.tm_terrain_h,
    r.estimation_theorique?.tm_terrain_motif ?? `Relevé visuel du compteur GE (relevé de terrain) : relevé final − relevé initial${r.estimation_theorique?.tm_terrain_source ? ` — source : ${r.estimation_theorique.tm_terrain_source}` : ""}`) },
  vis("tm_terrain", "relevé de terrain"),
  // Contrôle du relevé de terrain contre les autres sources (affichage seulement, le temps de marche retenu ne change pas)
  { h: "Contrôle relevé de terrain Vs FMS (day_dg_on, day_rectifier_on, index, contrôleur)", w: 150, f: "estimation_theorique.tm_terrain_controle",
    tot: ["estimation_theorique", "tm_terrain_controle"], render: (r) => {
      const e = r.estimation_theorique;
      const c = e?.tm_terrain_controle;
      if (!c) return <span style={{ color: "#94A0B4" }} title={e?.tm_terrain_controle_motif ?? "Relevé de terrain absent"}>n.d.</span>;
      if (c === "Non comparable") return <span style={{ color: "#5B6577" }} title={e?.tm_terrain_controle_motif ?? ""}>Non comparable</span>;
      const nb = (x: number) => x.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const lines: CalcLine[] = [{ label: "Relevé de terrain (compteur final − initial)", value: `${nb(e?.tm_terrain_h ?? 0)} h`, strong: false },
        ...(e?.tm_terrain_controle_detail ?? []).map((x) => ({ label: `${x.coherent ? "✓" : "✗"} ${x.source}`, value: `${nb(x.h)} h`,
          note: `écart ${x.ecart_h > 0 ? "+" : ""}${nb(x.ecart_h)} h${x.ecart_pct != null ? ` (${x.ecart_pct > 0 ? "+" : ""}${x.ecart_pct.toLocaleString("fr-FR")} %)` : ""} — toléré ± ${nb(x.tolerance_h)} h` }))];
      const foot = c === "En écart"
        ? "Écart au-delà de max(10 h, 20 %) : relevé de terrain faux, compteur FMS / alarme qui ne remonte pas, ou GE remplacé. Le temps de marche retenu n'est pas modifié."
        : "Toutes les sources comparées sont dans la tolérance max(10 h, 20 %).";
      const badge = <span style={{ fontWeight: 700, color: c === "En écart" ? "#B7791F" : "#2F7D4F" }}>{c}{c === "En écart" ? " *" : ""}</span>;
      return <CalcTip title="Relevé de terrain Vs autres sources — contrôle" lines={lines} foot={foot}>{badge}</CalcTip>;
    } },
  { h: "Temps de marche GE (Index Compteur FMS)", w: 115, f: "estimation_theorique.tm_index_fms_h", tot: ["estimation_theorique", "tm_index_fms_h"], render: (r) => heuresV(r.estimation_theorique?.tm_index_fms_ecart_motif, r.estimation_theorique?.tm_index_fms_h,
    r.estimation_theorique?.tm_index_fms_motif ?? "Relevé visuel du compteur GE (Index Compteur FMS) : relevé final − relevé initial") },
  vis("tm_index_fms", "Index Compteur FMS"),
  { h: "Temps de marche GE (compteur contrôleur)", w: 115, f: "estimation_theorique.tm_controleur_h", tot: ["estimation_theorique", "tm_controleur_h"], render: (r) => heuresV(r.estimation_theorique?.tm_controleur_ecart_motif, r.estimation_theorique?.tm_controleur_h,
    r.estimation_theorique?.tm_controleur_h == null ? (r.estimation_theorique?.tm_controleur_motif ?? "Index compteur panel GE initial ou final absent : n.d.")
      : `Index compteur panel GE (Snowflake GENSET_REPORT) : final ${(r.estimation_theorique.tm_controleur_index_final_h ?? 0).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} h − initial ${(r.estimation_theorique.tm_controleur_index_initial_h ?? 0).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} h`) },
  vis("tm_controleur", "compteur contrôleur"),
  { h: "Temps de marche GE retenu", w: 105, f: "estimation_theorique.tm_retenu_h", tot: ["estimation_theorique", "tm_retenu_h"], render: (r) => <><b>{heuresV(
    r.estimation_theorique?.tm_retenu_reserve ? r.estimation_theorique.tm_retenu_reserve_motif ?? "valeur avec réserve" : null, r.estimation_theorique?.tm_retenu_h,
    [r.estimation_theorique?.tm_source ? `Retenu : ${r.estimation_theorique.tm_source}` : "Aucune source de temps de marche pour ce site",
     r.estimation_theorique?.tm_fenetre_h ? `${r.estimation_theorique.tm_fenetre_h.toLocaleString("fr-FR")} h au plus sur la période` : null,
     r.estimation_theorique?.tm_alerte_plafond ?? null, r.estimation_theorique?.tm_non_fiable_motif ?? null,
     r.estimation_theorique?.tm_compteur_motif ? `Compteur à vérifier — ${r.estimation_theorique.tm_compteur_motif}` : null].filter(Boolean).join(" ; "))}</b>
    {r.estimation_theorique?.tm_compteur_a_verifier ? <span style={{ color: "#B7791F", marginLeft: 4 }} title={`Compteur à vérifier — ${r.estimation_theorique.tm_compteur_motif ?? ""}`}>⚠</span> : null}</> },
  { h: "Source de donnée Temps de marche GE", w: 160, f: "estimation_theorique.tm_source", left: true, tot: ["estimation_theorique", "tm_source"], render: (r) => (r.estimation_theorique?.tm_source
    ? <span title={`${TM_ORDRE}${r.estimation_theorique.tm_kwh_ge != null ? ` — énergie GE ${r.estimation_theorique.tm_kwh_ge.toLocaleString("fr-FR")} kWh` : ""}${r.estimation_theorique.tm_sources_ecartees?.length ? ` — écartée(s) : ${r.estimation_theorique.tm_sources_ecartees.join(", ")}` : ""}`}>{r.estimation_theorique.tm_source}</span>
    : <span style={{ color: "#94A0B4" }} title={r.estimation_theorique?.tm_sources_ecartees?.length
      ? `Aucune source retenable (visibilité > 50 % et cohérente avec les kWh produits) — écartée(s) : ${r.estimation_theorique.tm_sources_ecartees.join(", ")}` : "Aucune source de temps de marche"}>n.d.</span>) },
  mm("p_rect", "min", "redresseur"),
  { h: "Puissance médiane mesurée redresseur (kW)", w: 115, f: "estimation_theorique.p_rect_kw", tot: ["estimation_theorique", "p_rect_kw"], render: (r) => <>{kw(r.estimation_theorique?.p_rect_kw,
    [`P_DC ÷ rendement (RECTIFIER_EFFICIENCY_STATUS) — source : ${r.estimation_theorique?.p_rect_source ?? "PUISSANCE_REDRESSEUR_INDISPONIBLE"}`,
     `${r.estimation_theorique?.p_rect_jours ?? 0} jour(s) qualifié(s) (≥ 50 % de disponibilité)`,
     r.estimation_theorique?.p_rect_dispo_pct != null ? `disponibilité période ${r.estimation_theorique.p_rect_dispo_pct.toLocaleString("fr-FR")} %` : null,
     r.estimation_theorique?.p_rect_motif ?? null].filter(Boolean).join(" ; "))}{pctTemps(r, "p_rect", "mediane")}</> },
  mm("p_rect", "max", "redresseur"),
  mm("p_ge", "min", "générateur"),
  { h: "Puissance médiane mesurée générateur (kW)", w: 115, f: "estimation_theorique.p_ge_kw", tot: ["estimation_theorique", "p_ge_kw"], render: (r) => <>{kw(r.estimation_theorique?.p_ge_kw,
    r.estimation_theorique?.p_ge_motif ?? `Médiane de la production GE ÷ heures de marche (GENSET_REPORT, Snowflake) — ${r.estimation_theorique?.p_ge_jours ?? 0} jour(s) de marche ; jour au-delà de 105 % × kVA × 0,8 écarté`)}{pctTemps(r, "p_ge", "mediane")}</> },
  mm("p_ge", "max", "générateur"),
  ...GE5_COLS,
  mm("p_grid", "min", "Grid"),
  { h: "Puissance Grid médiane mesurée (kW)", w: 115, f: "estimation_theorique.p_grid_kw", tot: ["estimation_theorique", "p_grid_kw"], render: (r) => <>{kw(r.estimation_theorique?.p_grid_kw,
    `Médiane des puissances AC journalières (compteur AC, Snowflake) — ${r.estimation_theorique?.p_grid_jours ?? 0} jour(s) mesuré(s)`)}{pctTemps(r, "p_grid", "mediane")}</> },
  mm("p_grid", "max", "Grid"),
  { h: "Puissance Médiane Load DC telco (kW)", w: 115, f: "estimation_theorique.p_load_dc_kw", tot: ["estimation_theorique", "p_load_dc_kw"], render: (r) => kw(r.estimation_theorique?.p_load_dc_kw,
    r.estimation_theorique?.p_load_dc_motif ?? `Médiane du load DC telco journalier (AVERAGE_LOAD, Snowflake) — ${r.estimation_theorique?.p_load_dc_jours ?? 0} jour(s) mesuré(s)`) },
  { h: "Puissance Médiane Recharge batterie (kW)", w: 115, f: "estimation_theorique.p_batt_kw", tot: ["estimation_theorique", "p_batt_kw"], render: (r) => {
    const e = r.estimation_theorique;
    const tip = [`Médiane des médianes journalières de l'équipe data (BATTERY_REPORT : courant × tension ÷ 1000, mesures en charge), jours ≥ 50 % de télémétrie — source : ${e?.p_batt_source ?? "BATTERY_CHARGE_TELEMETRY_UNAVAILABLE"}`,
      e?.p_batt_pos != null ? `${e.p_batt_pos} pas en charge` : null,
      e?.p_batt_current_a != null ? `courant médian ${e.p_batt_current_a.toLocaleString("fr-FR")} A` : null,
      e?.p_batt_voltage_v != null ? `tension médiane ${e.p_batt_voltage_v.toLocaleString("fr-FR")} V` : null,
      e?.p_batt_dispo_pct != null ? `disponibilité télémétrie ${e.p_batt_dispo_pct.toLocaleString("fr-FR")} %` : null,
      e?.p_batt_reserve ?? null, e?.p_batt_motif ?? null].filter(Boolean).join(" ; ");
    return e?.p_batt_kw != null && e.p_batt_reserve
      ? <span title={tip} style={{ color: "#B7791F" }}>{e.p_batt_kw.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 3 })} *</span>
      : kw(e?.p_batt_kw, tip);
  } },
  // Capacité batterie installée (Ah) : fichier Base GE (colonne « Capacité totale batterie installée Ah », décision du 07/12/2026),
  // à défaut la ligne du fichier de clôture ; affichage (utilisée par la formule du Closing) ; absente → n.d., jamais 0
  { h: "Capacité totale batterie installée (Ah)", w: 115, f: "estimation_theorique.batterie_ah", render: (r) => {
    const e = r.estimation_theorique;
    return e?.batterie_ah == null
      ? <span style={{ color: "#94A0B4" }} title="Capacité batterie absente du fichier Base GE et du fichier de clôture">n.d.</span>
      : <span title={`Source : ${e.batterie_ah_source ?? "?"}`}>{e.batterie_ah.toLocaleString("fr-FR", { maximumFractionDigits: 2 })}</span>;
  } },
  { h: "Puissance retenue (kW)", w: 110, f: "estimation_theorique.p_retenue_kw", tot: ["estimation_theorique", "p_retenue_kw"], render: (r) => {
    const e = r.estimation_theorique;
    const tip = [e?.p_retenue_source ? `Source : ${SELECTION_LABEL[e.p_retenue_source] ?? e.p_retenue_source}` : null,
      "Règle : maximum entre puissance médiane GE et puissance médiane redresseur ; sinon Load DC telco + Recharge batterie ; sinon puissance Grid médiane",
      e?.p_retenue_motif ?? null].filter(Boolean).join(" ; ");
    return e?.p_retenue_kw != null && e.p_retenue_reserve
      ? <span title={tip} style={{ color: "#B7791F" }}>{e.p_retenue_kw.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} *</span>
      : <b>{kw(e?.p_retenue_kw, tip)}</b>;
  } },
  { h: "Source de donnée Puissance retenue", w: 170, f: "estimation_theorique.p_retenue_source", left: true, tot: ["estimation_theorique", "p_retenue_source"], render: (r) => {
    const e = r.estimation_theorique;
    const src = e?.p_retenue_source;
    if (!src) return <span style={{ color: "#94A0B4" }} title={e?.p_retenue_motif ?? "Puissance retenue n.d."}>n.d.</span>;
    const tip = [SELECTION_ORIGINE[src] ?? null,
      "Ordre : maximum entre Puissance médiane générateur et Puissance médiane redresseur ; sinon Load DC telco + Recharge batterie ; sinon Puissance Grid médiane mesurée",
      e?.p_retenue_motif ?? null].filter(Boolean).join(" ; ");
    return <span title={tip} style={e?.p_retenue_reserve ? { color: "#B7791F" } : undefined}>
      {SELECTION_SOURCE[src] ?? src}{e?.p_retenue_reserve ? " *" : ""}</span>;
  } },
  { h: "Taux de charge GE (%)", w: 95, f: "estimation_theorique.taux_charge", render: (r) => {
    const e = r.estimation_theorique;
    const tip = e?.taux_charge_motif ?? "Puissance retenue ÷ Puissance PRP (kW) du GE";
    return e?.taux_charge == null ? <span style={{ color: "#94A0B4" }} title={tip}>n.d.</span>
      : <span title={tip}>{(e.taux_charge * 100).toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %</span>;
  } },
  { h: "CPH théorique (L/h)", w: 108, f: "estimation_theorique.cph_l_h", render: (r) => {
    const e = r.estimation_theorique;
    const tip = e?.cph_a != null
      ? `CPH = a·x² + b·x + c (x = taux de charge) avec a = ${e.cph_a}, b = ${e.cph_b}, c = ${e.cph_c} (GENSET DB, type ${e.type_ge ?? "?"})${e.cph_extrapolation ? " ; charge < 50 % : extrapolation de la courbe" : ""}`
      : (e?.conso_theorique_motif ?? "Courbe GENSET DB non disponible");
    return e?.cph_l_h != null && e.cph_extrapolation
      ? <span title={tip} style={{ color: "#B7791F" }}>{e.cph_l_h.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} *</span>
      : kw(e?.cph_l_h, tip);
  } },
  ...(["min", "median", "max"] as const).map((k): Col => ({
    h: `CPH ${{ min: "minimum", median: "médian", max: "maximum" }[k]} (L/h)`, w: 95, f: `estimation_theorique.cph_${k}_l_h`,
    render: (r) => cphNiveau(r.estimation_theorique, k),
  })),
  { h: "Consommation théorique (L)", w: 110, f: "estimation_theorique.conso_theorique_l", tot: ["estimation_theorique", "conso_theorique_l"], render: (r) => {
    const e = r.estimation_theorique;
    const tip = [formuleTheorique(r), e?.conso_theorique_motif].filter(Boolean).join("\n") || "CPH théorique × Temps de marche GE retenu";
    return e?.conso_theorique_l != null && e.cph_extrapolation
      ? <span title={tip} style={{ color: "#B7791F", ...CALCULEE }}>{e.conso_theorique_l.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} *</span>
      : <b>{kw(e?.conso_theorique_l, tip)}</b>;
  } },
  { h: "Consommation théorique pondérée par le temps (L)", w: 125, f: "estimation_theorique.conso_ponderee_l", tot: ["estimation_theorique", "conso_ponderee_l"], render: (r) => {
    const e = r.estimation_theorique;
    const det = (e?.conso_ponderee_detail ?? []).filter((d) => d.pct);
    const tip = e?.conso_ponderee_l != null && det.length
      ? ["Σ CPH(puissance du niveau) × temps de marche GE retenu × % du temps du niveau",
         ...det.map((d) => `${d.niveau} : ${d.p_kw?.toLocaleString("fr-FR") ?? "n.d."} kW × ${d.pct?.toLocaleString("fr-FR")} % = ${d.heures.toLocaleString("fr-FR")} h × ${d.cph_l_h?.toLocaleString("fr-FR") ?? "n.d."} L/h = ${d.litres.toLocaleString("fr-FR")} L`),
         e.conso_ponderee_motif].filter(Boolean).join("\n")
      : (e?.conso_ponderee_motif ?? "Répartition du temps par niveau de puissance non disponible");
    return e?.conso_ponderee_l != null && e.conso_ponderee_extrapolation
      ? <span title={tip} style={{ color: "#B7791F" }}>{e.conso_ponderee_l.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} *</span>
      : <b>{kw(e?.conso_ponderee_l, tip)}</b>;
  } },
  // AVANT / APRÈS : ancien calcul (baisses signalées par Snowflake) gardé à côté du nouveau (niveau de cuve) pour comparer
  { h: "Consommation Snowflake fuel sensor — Avant (L)", w: 120, f: "estimation_theorique.conso_fuel_sensor_avant_l",
    tot: ["estimation_theorique", "conso_fuel_sensor_avant_l"], render: (r) => {
    const e = r.estimation_theorique;
    const tip = ["AVANT (ancien calcul, plus utilisé) : somme, jour par jour, des seules baisses de niveau que Snowflake a lui-même signalées (VW_FUEL_REPORT, DROP_DETECTED). Un jour sans baisse signalée compte 0 L",
      "Ce signal ne se déclenche presque jamais pour la consommation normale du GE : d'où 0 L alors que le niveau de la cuve baisse",
      `${e?.conso_fuel_sensor_avant_baisses ?? 0} baisse(s) signalée(s) sur ${e?.conso_fuel_sensor_avant_jours ?? 0} jour(s) mesuré(s)`,
      e?.conso_fuel_sensor_avant_motif ?? null].filter(Boolean).join(" ; ");
    const v = e?.conso_fuel_sensor_avant_l;
    return v == null ? <span style={{ color: "#94A0B4" }} title={tip}>n.d.</span>
      : <span title={tip} style={{ color: "#6B7A90" }}>{v.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{e?.conso_fuel_sensor_avant_reserve ? " *" : ""}</span>;
  } },
  { h: "Consommation Snowflake fuel sensor — Après (L)", w: 120, f: "estimation_theorique.conso_fuel_sensor_l", tot: ["estimation_theorique", "conso_fuel_sensor_l"], render: (r) => {
    const e = r.estimation_theorique;
    const l2 = (v?: number | null) => v == null ? "n.d." : `${v.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} L`;
    const tip = ["APRÈS (nouveau calcul, validé par le Fuel Manager) : niveau de cuve FMS au relevé initial − niveau au relevé final + remplissages vus par le capteur (hausse ≥ 50 L d'un jour à l'autre ; en dessous = bruit du capteur)",
      e?.conso_fuel_sensor_niveau_debut_l != null && e?.conso_fuel_sensor_niveau_fin_l != null && e?.conso_fuel_sensor_l != null
        ? `Calcul : ${l2(e.conso_fuel_sensor_niveau_debut_l)} − ${l2(e.conso_fuel_sensor_niveau_fin_l)} + ${l2(e.conso_fuel_sensor_remplissages_l ?? 0)} = ${l2(e.conso_fuel_sensor_l)}` : null,
      `Niveau initial ${l2(e?.conso_fuel_sensor_niveau_debut_l)} · niveau final ${l2(e?.conso_fuel_sensor_niveau_fin_l)} · ${e?.conso_fuel_sensor_remplissages ?? 0} remplissage(s) vu(s) (${l2(e?.conso_fuel_sensor_remplissages_l ?? 0)})`,
      `${e?.conso_fuel_sensor_jours ?? 0} jour(s) avec niveau sur ${e?.conso_fuel_sensor_jours_periode ?? "?"}`,
      e?.conso_fuel_sensor_motif ?? null].filter(Boolean).join(" ; ");
    return e?.conso_fuel_sensor_l != null && e.conso_fuel_sensor_reserve
      ? <span title={tip} style={{ color: "#B7791F" }}>{e.conso_fuel_sensor_l.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} *</span>
      : kw(e?.conso_fuel_sensor_l, tip);
  } },
  { h: "Source de donnée Estimation Conso Fuel théorique", w: 170, f: "estimation_theorique.conso_retenue_source", left: true, render: (r) => {
    const e = r.estimation_theorique;
    return e?.conso_retenue_source
      ? <span title="CPH théorique (L/h) × Temps de marche GE retenu">{e.conso_retenue_source}</span>
      : <span style={{ color: "#94A0B4" }} title={e?.conso_retenue_motif ?? "Consommation théorique n.d."}>n.d.</span>;
  } },
];
// Bloc « ANALYSE VARIATION DE STOCK Vs ESTIMATION THÉORIQUE » : règles du fichier Output App Fuel d'Ops ; n.d. avec sa raison au survol
// Valeur négative (variation de stock, DELTA) : même signalement que le bloc Conso théorique (ocre + « * »), explication au survol
const NEG_VAR = "le stock final et les sorties dépassent le stock initial et les entrées : mouvement manquant ou relevé de stock erroné à vérifier";
const NEG_DELTA = "la variation de stock observée dépasse la consommation théorique : stock initial / final ou mouvement à vérifier";
const litres = (v: number | null | undefined, tip: string, bold = false, neg?: string) => (v === null || v === undefined
  ? <span style={{ color: "#94A0B4" }} title={tip}>n.d.</span>
  : v < 0 ? <span title={`Valeur négative${neg ? ` : ${neg}` : ""} — ${tip}`} style={{ color: "#B7791F", fontWeight: bold ? 700 : undefined }}>
      {v.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} *</span>
  : <span title={tip} style={bold ? { fontWeight: 700 } : undefined}>{v.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>);
const VAR_FORMULE = "Quantité laissée retenue (initiale) + EYDON + CARTE TOTAL + Ajout − Retrait − quantité volée − quantité vidangée / Fuite (fichier de closing) − Quantité laissée retenue (finale)";
// Sites facturés SANS GE qui ont reçu du carburant (Pure Solar boostés…), 17/12/2026 : repérés dans le tableau
const BOOST_STYLE = { background: "#F3EEFF", color: "#6B3FC2", border: "1px solid #D9CCF5" };
const lnb = (v: number) => `${Math.round(v).toLocaleString("fr-FR")} L`;
const boostTip = (b: NonNullable<ConsoRow["boost"]>) => [
  `${b.palier} — ${b.sous_palier}${b.details ? ` (${b.details})` : ""}${b.declare_sans_ge_cloture ? " · déclaré « sans GE et sans cuve » dans la clôture" : ""}`,
  `Carburant reçu sur la période : ${lnb(b.recu_l)}`,
  `  • livré (tickets clôturés) : ${lnb(b.livre_clos_l)} (${b.livre_clos_n} ticket${b.livre_clos_n > 1 ? "s" : ""})`,
  `  • validé non clôturé : ${lnb(b.valide_l)} (${b.valide_n})`,
  `  • ponctions reçues : ${lnb(b.ponction_l)} (${b.ponction_n})`,
  b.conso ? `Conso boost : ${lnb(b.conso.conso_boost_l)} = carburant entré ${lnb(b.conso.fuel_entre_l)} − carburant laissé (non renseigné : 0)` : "",
  "Aucune variation de stock (site sans GE fixe, addendum v1.1) : hors total de variation et hors des 3 analyses.",
  b.classement ? `Classement : ${b.classement}` : "",
  b.anomalies?.length ? `Anomalies : ${b.anomalies.join(", ")}` : "",
].filter(Boolean).join("\n");
// Périodes d'avant décembre 2026 : une seule chaîne, donc la conso théorique et la variation du fichier
const VARIATION_AVANT: Col[] = [
  { h: "Conso théorique retenue (L)", w: 120, f: "analyse_variation.conso_theorique_retenue_l", tot: ["analyse_variation", "conso_theorique_retenue_l"],
    render: (r) => litres(r.analyse_variation?.conso_theorique_retenue_l, r.analyse_variation?.conso_theorique_motif ?? "CPH théorique × Temps de marche GE retenu") },
  { h: "Variation de stock considérée (L)", w: 120, f: "analyse_variation.variation_l", tot: ["analyse_variation", "variation_l"],
    render: (r) => litres(r.analyse_variation?.variation_l, r.analyse_variation?.variation_motif ?? r.analyse_variation?.variation_formule ?? VAR_FORMULE, false, NEG_VAR) },
];
// C8 (décembre 2026 et après) : chaque grandeur sous son nom. La seule conso « théorique » est heures × CPH, dans le bloc précédent.
const VARIATION_CHAINES: Col[] = [
  { h: "Conso déclarée (chaîne comptable) (L)", w: 125, f: "analyse_variation.conso_declaree_l", tot: ["analyse_variation", "conso_declaree_l"],
    render: (r) => litres(r.analyse_variation?.conso_declaree_l, r.analyse_variation?.variation_motif ?? "Stock figé au 1er + entrées − pertes − stock au dernier jour, comme dans l'export Finance"
      + (r.moteur?.conso_estimee ? " ; stock de fin projeté" : ""), false, NEG_VAR) },
  { h: "Taux de projection (L/jour) et source", w: 190, f: "analyse_variation.taux_projection_l_j", left: true,
    x: (r) => { const a = r.analyse_variation; return a?.taux_projection_l_j == null ? (a?.conso_declaree_l != null ? "sans projection" : null) : `${a.taux_projection_l_j.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} L/jour : ${a.taux_projection_source ?? "source n.d."}`; },
    render: (r) => { const a = r.analyse_variation;
      if (a?.taux_projection_l_j == null) return a?.conso_declaree_l != null ? <span style={{ color: "#5B6577" }} title="Le stock de fin vient d'un relevé réel">sans projection</span> : ND(a?.variation_motif ?? undefined);
      return <span title="Taux qui projette le stock depuis le dernier relevé réel. Ce n'est pas une conso théorique." style={{ whiteSpace: "normal" }}>
        <b>{a.taux_projection_l_j.toLocaleString("fr-FR", { maximumFractionDigits: 2 })}</b><span style={{ display: "block", fontSize: 11, color: "#5B6577" }}>{a.taux_projection_source ?? "source n.d."}</span></span>; } },
  { h: "Variation de stock mesurée (chaîne terrain) (L)", w: 130, f: "analyse_variation.variation_mesuree_l", tot: ["analyse_variation", "variation_mesuree_l"],
    x: (r) => r.analyse_variation?.variation_mesuree_l ?? (r.moteur?.borne_estimee ? "" : null),
    render: (r) => { const a = r.analyse_variation;
      if (a?.variation_mesuree_l == null && r.moteur?.borne_estimee) return <span title={a?.variation_mesuree_motif ?? undefined} aria-label="vide : une borne est estimée" />;
      const v = litres(a?.variation_mesuree_l, [formuleVariation(r), a?.variation_mesuree_note ?? a?.variation_mesuree_motif].filter(Boolean).join("\n") || "Entre deux relevés réels", false, NEG_VAR);
      return a?.variation_mesuree_l == null ? v : <><span style={CALCULEE}>{v}</span>{base(r)}</>; } },
];
const BORNE_ESTIMEE = "n.d. — borne estimée";
const SEUIL_W = 230;      // la liste, sa mention « simulation » et la base du seuil tiennent en largeur
const analyseVariation = (moteurUnique: boolean): Col[] => [
  { h: "Type de site (sans GE boosté)", w: 140, f: "boost.sous_palier", x: (r) => r.boost?.sous_palier ?? "—", render: (r) => r.boost
    ? <span title={boostTip(r.boost)} style={{ ...BOOST_STYLE, borderRadius: 10, padding: "1px 7px", fontSize: 11, fontWeight: 700, whiteSpace: "nowrap" }}>
        {r.boost.sous_palier}</span>
    : <span style={{ color: "#94A0B4" }} title="Site du suivi habituel (GE déclaré dans la Base GE)">—</span> },
  { h: "Conso boost GE mobile (L)", w: 110, f: "analyse_variation.conso_boost_l", tot: ["analyse_variation", "conso_boost_l"], x: (r) => (r.boost ? r.analyse_variation?.conso_boost_l : "—"), render: (r) => r.boost
    ? <span title={boostTip(r.boost)} style={{ fontStyle: "italic", color: "#6B3FC2" }}>
        {r.analyse_variation?.conso_boost_l != null ? r.analyse_variation.conso_boost_l.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "n.d."}</span>
    : <span style={{ color: "#94A0B4" }} title="Site du suivi habituel : sa consommation est la variation de stock">—</span> },
  ...(moteurUnique ? VARIATION_CHAINES : VARIATION_AVANT),
  // Point 3 (17/12/2026) : variation n.d. mais preuve de conso → conso estimée (affichée à part, jamais une variation)
  { h: "Conso estimée sans variation (L)", w: 130, f: "conso_estimee.conso_l", tot: ["conso_estimee", "conso_l"], x: (r) => (r.conso_estimee?.applicable ? r.conso_estimee.conso_l : "—"), render: (r) => {
    const c = r.conso_estimee;
    if (!c?.applicable) return <span style={{ color: "#94A0B4" }} title="Variation de stock calculée : rien à estimer">—</span>;
    if (c.conso_l == null) return <span style={{ color: "#94A0B4" }} title={c.motif ?? "n.d."}>n.d.</span>;
    return <span title={[`Estimation (pas une mesure) : ${c.source}`, c.motif, c.variation_motif && `Variation n.d. : ${c.variation_motif}`].filter(Boolean).join("\n")}
      style={{ fontStyle: "italic", color: "#6B3FC2" }}>{c.conso_l.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ≈</span>;
  } },
  { h: "Source de l'estimation", w: 150, f: "conso_estimee.source", left: true, x: (r) => (r.conso_estimee?.applicable ? r.conso_estimee.source ?? "aucune preuve" : "—"), render: (r) => {
    const c = r.conso_estimee;
    if (!c?.applicable) return <span style={{ color: "#94A0B4" }}>—</span>;
    return c.source ? <span title={c.motif ?? undefined} style={{ fontSize: 11 }}>{c.source}</span>
      : <span style={{ color: "#94A0B4" }} title={c.motif ?? undefined}>aucune preuve</span>;
  } },
  { h: "Stock final estimé (L)", w: 120, f: "conso_estimee.stock_final_l", tot: ["conso_estimee", "stock_final_l"], x: (r) => (r.conso_estimee?.applicable ? r.conso_estimee.stock_final_l : "—"), render: (r) => {
    const c = r.conso_estimee;
    if (!c?.applicable) return <span style={{ color: "#94A0B4" }}>—</span>;
    if (c.stock_final_l == null) return <span style={{ color: "#94A0B4" }} title={c.stock_final_motif ?? (c.stock_initial_l != null ? "Stock final retenu disponible" : "n.d.")}>
      {c.stock_initial_l != null ? "—" : "n.d."}</span>;
    return <span title={`Estimation (jamais reprise comme relevé) : ${c.stock_final_calcul ?? ""}`} style={{ fontStyle: "italic", color: "#6B3FC2" }}>
      {c.stock_final_l.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ≈</span>;
  } },
  { h: "Analyse n° 3 : grande différence entre la conso observée et la conso théorique ?", w: 150, f: "analyse_variation.grande_difference",
    tot: ["analyse_variation", "grande_difference"], render: (r) => {
      const a = r.analyse_variation;
      if (!a?.grande_difference) return <span style={{ color: "#94A0B4" }} title={a?.motif ?? "DELTA non calculable"}>n.d.</span>;
      const oui = a.grande_difference === "Oui";
      return <span title={moteurUnique ? `« Oui » si l'écart affiché dépasse le seuil, dans un sens ou dans l'autre : ${a.alerte_motif ?? a.tolerance_formule ?? ""}`
        : `« Oui » si l'écart entre conso théorique et conso observée dépasse ${a.seuil_l} L (dans un sens ou dans l'autre)`}
        style={{ fontWeight: 800, color: oui ? "#B42318" : "#1E7B3C" }}>{a.grande_difference}</span>;
    } },
  // C8.4 : l'écart se lit entre deux relevés réels, jamais sur une borne estimée
  { h: moteurUnique ? "DELTA (conso théorique − variation mesurée) (L)" : "DELTA (conso théorique − conso observée) (L)", w: 130, f: moteurUnique ? "analyse_variation.delta_mesure_l" : "analyse_variation.delta_l",
    tot: ["analyse_variation", moteurUnique ? "delta_mesure_l" : "delta_l"],
    x: (r) => (moteurUnique ? r.analyse_variation?.delta_mesure_l ?? (r.moteur?.borne_estimee ? BORNE_ESTIMEE : null) : r.analyse_variation?.delta_l),
    render: (r) => {
      const a = r.analyse_variation, mu = r.moteur;
      if (!moteurUnique) return litres(a?.delta_l, a?.motif ?? "Conso théorique retenue − variation de stock considérée", true, NEG_DELTA);
      if (mu?.borne_estimee && a?.delta_mesure_l == null) return <span style={{ color: "#5B6577" }} title={a?.motif ?? a?.variation_mesuree_motif ?? undefined}>{BORNE_ESTIMEE}</span>;
      const reg = mu?.conso_l != null && mu.conso_comparee_l != null ? mu.conso_l - mu.conso_comparee_l : 0;
      const v = litres(a?.delta_mesure_l, a?.delta_mesure_l == null ? a?.motif ?? a?.variation_mesuree_motif ?? "n.d."
        : [formuleDelta(r) ?? `Conso théorique ${lnb(a.theorique_mesuree_l ?? 0)} − variation mesurée ${lnb(a.variation_mesuree_l ?? 0)}`, a.variation_mesuree_note,
           a.delta_l != null && Math.abs(a.delta_l - a.delta_mesure_l) >= 1 ? `dont part de la période affichée : ${lnb(a.delta_l)}` : null,
           Math.abs(reg) >= 1 ? `sans la régularisation d'un mois déjà envoyé (${reg > 0 ? "+" : "−"}${lnb(Math.abs(reg))})` : null].filter(Boolean).join("\n"), true, NEG_DELTA);
      return a?.delta_mesure_l == null ? v : <><span style={CALCULEE}>{v}</span>{base(r)}</>;
    } },
  // Seuil de tolérance de l'alerte : formule choisie dans la liste déroulante de l'en-tête (par défaut max(50 L ; 5 % × conso théorique))
  { h: "Seuil de tolérance Alerte (L)", w: moteurUnique ? SEUIL_W : 150, f: "analyse_variation.tolerance_l", render: (r) => {
    const a = r.analyse_variation;
    if (a?.tolerance_l == null) return <span style={{ color: "#94A0B4" }} title={a?.conso_theorique_motif ?? "Conso théorique n.d. : seuil non calculable"}>n.d.</span>;
    return <span title={a.tolerance_formule ?? `max(50 L ; 5 % × ${(a.conso_theorique_retenue_l ?? 0).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} L)`} style={{ cursor: "help" }}>
      {a.tolerance_l.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
      {/* D2 : la base du seuil est écrite, sans survol */}
      {moteurUnique && a.tolerance_formule && <span style={{ display: "block", fontSize: 11, color: "#5B6577", whiteSpace: "normal" }}>{a.tolerance_formule.replace(/ = [^=]*$/, "")}</span>}</span>;
  } },
  // D11 : ce que donnerait le seuil choisi ; la certification, elle, ne lit que la règle du process
  ...(moteurUnique ? [{ h: "Certifiable avec ce seuil", w: 110, f: "analyse_variation.certifiable_avec_seuil", tot: ["analyse_variation", "certifiable_avec_seuil"], render: (r) => {
    const a = r.analyse_variation;
    if (!a?.certifiable_avec_seuil) return <span style={{ color: "#94A0B4" }} title={a?.certifiable_motif ?? "Aucun écart mesuré"}>n.d.</span>;
    return <span title={`Simulation, la certification ne change pas : ${a.certifiable_motif ?? ""}`} style={{ fontWeight: 700, color: a.certifiable_avec_seuil === "Oui" ? "#1E7B3C" : "#5B6577" }}>{a.certifiable_avec_seuil}</span>;
  } } as Col] : []),
  // Lot R1 (17/12/2026) : règle UNIQUE de certification du module Fuel (même statut sur Suivis, Contrôle CPH et Validation conso)
  { h: "Certification (règle unique)", w: 170, f: "analyse_variation.certification.statut", x: (r) => r.analyse_variation?.certification?.libelle ?? r.analyse_variation?.certification?.statut,
    render: (r) => certificationBadge(r.analyse_variation?.certification) },
  // ANCIENNE règle (Alerte App Fuel, sans garde-fou) : affichée à côté pendant un mois (lot R1 § 1.4)
  // Process validation conso fuel : conforme si |Variation de stock − Consommation théorique| ≤ max(50 L ; 5 %)
  { h: "Alerte App Fuel", w: 160, f: "analyse_variation.alerte", tot: ["analyse_variation", "alerte"],
    render: (r) => alerteBadge(r.analyse_variation?.alerte, r.analyse_variation?.alerte_motif, "Variation de stock ou conso théorique n.d.") },
  // Détail de l'alerte en langage clair, affiché en entier (retour à la ligne), liseré de la couleur de l'alerte
  { h: "Détail Alerte App Fuel", w: 440, left: true, f: "analyse_variation.alerte_detail", x: (r) => r.analyse_variation?.alerte_detail, render: (r) => alerteDetail(r.analyse_variation?.alerte, r.analyse_variation?.alerte_detail) },
];
const verdict = (a: { alerte?: string | null; alerte_nd?: string | null } | null | undefined) => a?.alerte ?? (a?.alerte_nd ? `n.d. — ${a.alerte_nd}` : null);
// Badge « Alerte App Fuel » (analyse variation et analyse mensuelle) ; survol = motif / détail ; n.d. si non calculable
function alerteBadge(alerte: string | null | undefined, tip: string | null | undefined, nd: string, sansVerdict?: string | null) {
  if (!alerte && sansVerdict) return <span title={tip ?? nd} style={{ fontWeight: 700, padding: "2px 8px", borderRadius: 999, background: "#F1F3F6", color: "#5B6577" }}>n.d. — {sansVerdict}</span>;
  if (!alerte) return <span style={{ color: "#94A0B4" }} title={tip ?? nd}>n.d.</span>;
  // Variation de stock négative : alerte à part (violet), stock ou mouvement à corriger avant toute comparaison
  if (alerte === "Variation négative") return <span title={tip ?? undefined} style={{ fontWeight: 800, padding: "2px 8px", borderRadius: 999,
    background: "#F3E8FF", color: "#6B21A8", border: "1px solid #C4B5FD" }}>⊖ Variation négative</span>;
  const ecart = alerte === "En écart";
  return <span title={tip ?? undefined} style={{ fontWeight: 800, padding: "2px 8px", borderRadius: 999,
    background: ecart ? "#FDE8E8" : "#E6F4EA", color: ecart ? "#B42318" : "#1E7B3C" }}>{ecart ? "⚠ En écart" : "✓ Conforme"}</span>;
}
// Détail de l'Alerte App Fuel en langage clair, affiché en entier (retour à la ligne), liseré de la couleur de l'alerte
function alerteDetail(alerte: string | null | undefined, d: string | null | undefined) {
  if (!d) return <span style={{ color: "#94A0B4" }}>n.d.</span>;
  const color = alerte === "Variation négative" ? "#6B21A8" : alerte === "En écart" ? "#B42318" : alerte === "Conforme" ? "#1E7B3C" : "#94A0B4";
  return <span style={{ display: "block", width: 424, whiteSpace: "normal", lineHeight: 1.35, textAlign: "left", paddingLeft: 7,
    borderLeft: `3px solid ${color}`, color: alerte ? "#1B2433" : "#6B7A90" }}>{d}</span>;
}
// Colonne « Seuil de tolérance Alerte (L) » des blocs « Vs mois précédent » et « Vs TARGET » : comme la partie variation de stock,
// formule choisie dans la liste déroulante de l'en-tête (appliquée à tous les sites), base = équivalent N-1 ou Fuel target (L/mois) ;
// défaut max(50 L ; 5 %), comme la certification (C10)
const seuilBlocCol = (bloc: "analyse_mensuelle" | "analyse_target", deltaLib: string, nd: string): Col => ({
  h: "Seuil de tolérance Alerte (L)", w: 150, f: `${bloc}.tolerance_l`, render: (r) => {
    const a = r[bloc];
    if (a?.tolerance_l == null) return <span style={{ color: "#94A0B4" }} title={a?.tolerance_motif ?? nd}>n.d.</span>;
    return <span title={`${a.tolerance_formule ?? ""} — « Conforme » si |${deltaLib}| < seuil, « En écart » au-delà`}>
      {a.tolerance_l.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>;
  } });
// Bloc « ANALYSE ESTIMATION CONSOMMATION FUEL MENSUELLE Vs CONSOMMATION FUEL MOIS PRÉCÉDENT » (colonnes BX → CB du fichier
// Output App Fuel d'Ops) : en-têtes construits avec les mois de la période affichée (jamais figés) ; n.d. avec sa raison au survol
const analyseMensuelle = (m?: MoisAnalyse): Col[] => {
  const n = m?.mois_n_libelle ?? "MOIS EN COURS", n1 = m?.mois_n1_libelle ?? "MOIS PRÉCÉDENT", j = m?.jours_mois_n;
  const jtxt = j ? `${j} jours` : "nombre de jours du mois";
  return [
    { h: "Nombre de jours de consommation", w: 80, f: "analyse_mensuelle.nb_jours", render: (r) => {
      const a = r.analyse_mensuelle;
      return a?.nb_jours == null ? <span style={{ color: "#94A0B4" }} title="Dates de relevé absentes">n.d.</span>
        : <span title={`Date de Relevé Finale − Date de Relevé Initiale (${fr(r.stock_initial_sources?.date)} → ${fr(r.ravitaillement?.date_finale_fichier ?? r.stock_final_sources?.date)})`}>{a.nb_jours}</span>;
    } },
    { h: "Conso moyenne sur la période (L/jour)", w: 110, f: "analyse_mensuelle.conso_moyenne_l_j", tot: ["analyse_mensuelle", "conso_moyenne_l_j"],
      render: (r) => litres(r.analyse_mensuelle?.conso_moyenne_l_j, r.analyse_mensuelle?.conso_moyenne_motif
        ?? "Variation de stock Fuel considérée ÷ nombre de jours de consommation", false, NEG_VAR) },
    { h: `Estimation Consommation Mois de ${n}`, w: 130, f: "analyse_mensuelle.estimation_mois_l", tot: ["analyse_mensuelle", "estimation_mois_l"],
      render: (r) => litres(r.analyse_mensuelle?.estimation_mois_l, r.analyse_mensuelle?.conso_moyenne_motif
        ? `n.d. : ${r.analyse_mensuelle.conso_moyenne_motif}` : r.analyse_mensuelle?.estimation_mois_motif ? `n.d. : ${r.analyse_mensuelle.estimation_mois_motif}`
        : r.moteur?.type === "MOIS" ? `Conso déclarée du mois de ${n} : bilan de stock, sans projection` : `Conso Moyenne sur la période × ${jtxt} (${n})`, true, NEG_VAR) },
    { h: `Equivalent consommation Mois de ${n1} sur ${jtxt}`, w: 140, f: "analyse_mensuelle.equivalent_n1_l", tot: ["analyse_mensuelle", "equivalent_n1_l"],
      render: (r) => {
        const a = r.analyse_mensuelle;
        if (a?.equivalent_n1_l == null) return litres(null, a?.equivalent_n1_motif ?? "Fichier de closing N-1 absent");
        const per = a.periode_n1 ? ` du ${fr(a.periode_n1[0])} au ${fr(a.periode_n1[1])}` : "";
        const tip = `Source : fichier de closing de ${n1}${a.fichier_n1 ? ` (${a.fichier_n1})` : ""} — Quantité consommée considérée ${(a.conso_n1_l ?? 0).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} L`
          + `${per} (${a.jours_n1} jours) ÷ ${a.jours_n1} × ${a.jours_mois_n}` + (a.formule_n1_coherente === false ? " — formule du closing N-1 signalée incohérente : à vérifier" : "");
        return litres(a.equivalent_n1_l, tip);
      } },
    { h: `Delta conso ${n} Vs ${n1}`, w: 130, f: "analyse_mensuelle.delta_l", tot: ["analyse_mensuelle", "delta_l"],
      render: (r) => litres(r.analyse_mensuelle?.delta_l, r.analyse_mensuelle?.delta_motif
        ?? `Estimation Consommation Mois de ${n} − Equivalent consommation Mois de ${n1}`, true,
        `consommation estimée en ${n.toLowerCase()} inférieure au mois précédent (${n1.toLowerCase()})`) },
    seuilBlocCol("analyse_mensuelle", `Delta conso ${n} Vs ${n1}`, "Équivalent N-1 n.d. : seuil non calculable"),
    // Consigne du fichier Output App Fuel (colonne CB) : conforme si |Delta| < seuil, en écart au-delà (hausse ou baisse)
    { h: "Alerte App Fuel", w: 190, f: "analyse_mensuelle.alerte", tot: ["analyse_mensuelle", "alerte"], x: (r) => verdict(r.analyse_mensuelle), render: (r) => {
      const a = r.analyse_mensuelle;
      return alerteBadge(a?.alerte, a?.alerte_motif, `Delta conso ${n} Vs ${n1} n.d.`, a?.alerte_nd);
    } },
    { h: "Détail Alerte App Fuel", w: 440, left: true, f: "analyse_mensuelle.alerte_detail", x: (r) => r.analyse_mensuelle?.alerte_detail, render: (r) => alerteDetail(r.analyse_mensuelle?.alerte, r.analyse_mensuelle?.alerte_detail) },
  ];
};
// Infobulle de calcul : affichée dès le survol (ou le focus clavier), rendue hors du tableau (aucune coupure au défilement)
type CalcLine = { label: string; value: string; note?: string; strong?: boolean };
const CalcTip = ({ title, lines, foot, children }: { title: string; lines: CalcLine[]; foot?: string; children: ReactNode }) => {
  const [pos, setPos] = useState<{ x: number; y: number; up: boolean } | null>(null);
  const show = (el: HTMLElement) => {
    const b = el.getBoundingClientRect();
    const up = b.bottom + 220 > window.innerHeight;
    setPos({ x: Math.max(8, Math.min(b.left + b.width / 2 - 210, window.innerWidth - 428)), y: up ? b.top - 6 : b.bottom + 6, up });
  };
  return (
    <span tabIndex={0} style={{ cursor: "help", borderBottom: "1px dotted #94A0B4" }} aria-label={[title, ...lines.map((l) => `${l.label} ${l.value}`), foot].filter(Boolean).join(". ")}
      onMouseEnter={(e) => show(e.currentTarget)} onMouseLeave={() => setPos(null)} onFocus={(e) => show(e.currentTarget)} onBlur={() => setPos(null)}>
      {children}
      {pos && createPortal(
        <div role="tooltip" style={{ position: "fixed", left: pos.x, top: pos.y, transform: pos.up ? "translateY(-100%)" : undefined, zIndex: 9999,
          width: 420, background: "#fff", color: "#1A2233", border: `1px solid ${NAVY}`, borderRadius: 6, boxShadow: "0 6px 18px rgba(0,0,0,.18)",
          padding: "10px 12px", fontSize: 12, lineHeight: 1.45, textAlign: "left", whiteSpace: "normal", pointerEvents: "none", fontWeight: 400 }}>
          <div style={{ fontWeight: 700, color: NAVY, marginBottom: 6 }}>{title}</div>
          {lines.map((l) => (
            <div key={l.label} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "2px 0",
              borderTop: l.strong ? "1px solid #D5DCE8" : undefined, marginTop: l.strong ? 4 : 0, paddingTop: l.strong ? 6 : 2 }}>
              <span>{l.label}{l.note ? <span style={{ display: "block", color: "#5B6577", fontSize: 11 }}>{l.note}</span> : null}</span>
              <span style={{ fontWeight: l.strong ? 700 : 600, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{l.value}</span>
            </div>))}
          {foot ? <div style={{ marginTop: 6, color: "#5B6577", fontSize: 11 }}>{foot}</div> : null}
        </div>, document.body)}
    </span>
  );
};
// Bloc « ANALYSE ESTIMATION CONSOMMATION FUEL MENSUELLE Vs TARGET » (colonnes CE → CH du fichier Output App Fuel d'Ops) : target
// Snowflake du mois, sinon target calculé (fichier Fuel & Grid Targets), sinon fichier de clôture ; Delta = Target − Estimation (négatif = consommation au-dessus du target)
const analyseTarget = (m?: MoisAnalyse): Col[] => {
  const n = m?.mois_n_libelle ?? "MOIS EN COURS", j = m?.jours_mois_n;
  const jtxt = j ? `${j} jours` : "nombre de jours du mois";
  const src = (r: ConsoRow) => r.analyse_target?.target_source ? `Source : ${r.analyse_target.target_source}` : "";
  const fact = (r: ConsoRow) => r.analyse_target?.facturation_source ? `Source : ${r.analyse_target.facturation_source}` : "";
  return [
    // Typologie / Puissance facturées : onglet « Akt Inv. Senegal » du fichier Fuel & Grid Targets (Configuration)
    { h: "Typologie facturée", w: 130, f: "analyse_target.typologie_facturee", left: true,
      render: (r) => r.analyse_target?.typologie_facturee
        ? <span title={fact(r)}>{r.analyse_target.typologie_facturee}</span>
        : <span style={{ color: "#94A0B4" }} title={r.analyse_target?.typologie_facturee_motif ?? "Fichier Fuel & Grid Targets non importé"}>n.d.</span> },
    { h: "Puissance Facturée", w: 100, f: "analyse_target.puissance_facturee",
      render: (r) => r.analyse_target?.puissance_facturee != null
        ? <span title={fact(r)}>{r.analyse_target.puissance_facturee.toLocaleString("fr-FR", { maximumFractionDigits: 2 })}</span>
        : <span style={{ color: "#94A0B4" }} title={r.analyse_target?.puissance_facturee_motif ?? "Fichier Fuel & Grid Targets non importé"}>n.d.</span> },
    { h: "Fuel target (L/jour)", w: 100, f: "analyse_target.target_l_j", tot: ["analyse_target", "target_l_j"],
      render: (r) => litres(r.analyse_target?.target_l_j, r.analyse_target?.target_motif ? `n.d. : ${r.analyse_target.target_motif}`
        : `Fuel target (L/mois) ÷ ${jtxt} (${n}). ${src(r)}`) },
    { h: "Fuel target (L/mois)", w: 110, f: "analyse_target.target_mois_l", tot: ["analyse_target", "target_mois_l"],
      render: (r) => litres(r.analyse_target?.target_mois_l, r.analyse_target?.target_motif ? `n.d. : ${r.analyse_target.target_motif}`
        : `Fuel target (L/jour) × ${jtxt}. ${src(r)}`, true) },
    // Les 2 valeurs du calcul du Delta, affichées juste avant lui : (A) Fuel target du mois − (B) Estimation du mois
    // (B = même valeur que la colonne du bloc « Vs mois précédent »)
    { h: `(A) Fuel target ${n} retenu pour le Delta (L)`, w: 160, f: "analyse_target.target_mois_l", tot: ["analyse_target", "target_mois_l"],
      render: (r) => litres(r.analyse_target?.target_mois_l, r.analyse_target?.target_motif ? `n.d. : ${r.analyse_target.target_motif}`
        : `Valeur A du Delta = Fuel target (L/mois). ${src(r)}`, true) },
    { h: `(B) Estimation Consommation Mois de ${n} retenue pour le Delta (L)`, w: 150, f: "analyse_target.estimation_mois_l", tot: ["analyse_target", "estimation_mois_l"],
      render: (r) => litres(r.analyse_target?.estimation_mois_l, r.analyse_mensuelle?.conso_moyenne_motif
        ? `n.d. : ${r.analyse_mensuelle.conso_moyenne_motif}`
        : r.analyse_mensuelle?.estimation_mois_motif ? `n.d. : ${r.analyse_mensuelle.estimation_mois_motif}`
        : `Valeur B du Delta = « Estimation Consommation Mois de ${n} » (bloc Vs mois précédent) : ${r.moteur?.type === "MOIS" ? "conso déclarée du mois, bilan de stock, sans projection" : `Conso Moyenne sur la période × ${jtxt}`}`, true,
        "variation de stock négative sur la période") },
    { h: `Delta conso ${n} Vs Target = (A) − (B)`, w: 140, f: "analyse_target.delta_l", tot: ["analyse_target", "delta_l"],
      render: (r) => {
        const a = r.analyse_target, am = r.analyse_mensuelle;
        const L = (v: number | null | undefined) => v == null ? "n.d."
          : `${v.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L`;
        const nb = (v: number) => v.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        const jm = a?.jours_mois_n ?? j;
        const lines: CalcLine[] = [
          { label: `(A) Fuel target ${n}`, value: L(a?.target_mois_l),
            note: a?.target_mois_l == null ? `n.d. : ${a?.target_motif ?? "target absent"}` : (a?.target_source ?? undefined) },
          { label: `(B) Estimation Consommation Mois de ${n}`, value: L(a?.estimation_mois_l),
            note: a?.estimation_mois_l == null ? `n.d. : ${am?.conso_moyenne_motif ?? am?.estimation_mois_motif ?? "estimation du mois absente"}`
              : r.moteur?.type === "MOIS" ? "= conso déclarée du mois : bilan de stock, sans projection"
              : am?.conso_moyenne_l_j != null && jm ? `= Conso Moyenne ${nb(am.conso_moyenne_l_j)} L/jour × ${jm} jours` : undefined },
          { label: "Delta = (A) − (B)", strong: true,
            value: a?.delta_l != null && a.target_mois_l != null && a.estimation_mois_l != null
              ? `${nb(a.target_mois_l)} − ${nb(a.estimation_mois_l)} = ${L(a.delta_l)}` : "n.d." },
        ];
        const foot = a?.delta_l == null ? `Calcul impossible : ${a?.delta_motif ?? "(A) ou (B) n.d."}`
          : a.delta_l < 0 ? `Négatif : consommation estimée en ${n.toLowerCase()} au-dessus du target de ${L(-a.delta_l)}.`
          : `Positif : consommation estimée en ${n.toLowerCase()} sous le target de ${L(a.delta_l)}.`;
        const v = a?.delta_l;
        const txt = v == null ? <span style={{ color: "#94A0B4" }}>n.d.</span>
          : <span style={{ fontWeight: 700, color: v < 0 ? "#B7791F" : undefined }}>
              {v.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{v < 0 ? " *" : ""}</span>;
        return <CalcTip title={`Delta conso ${n} Vs Target — calcul`} lines={lines} foot={foot}>{txt}</CalcTip>;
      } },
    seuilBlocCol("analyse_target", `Delta conso ${n} Vs Target`, "Target n.d. : seuil non calculable"),
    // Consigne du fichier Output App Fuel (colonne CG) : conforme si |Delta| < seuil, en écart au-delà
    { h: "Alerte App Fuel", w: 190, f: "analyse_target.alerte", tot: ["analyse_target", "alerte"],
      x: (r) => verdict(r.analyse_target), render: (r) => alerteBadge(r.analyse_target?.alerte, r.analyse_target?.alerte_motif, `Delta conso ${n} Vs Target n.d.`, r.analyse_target?.alerte_nd) },
    { h: "Détail Alerte App Fuel", w: 440, left: true, f: "analyse_target.alerte_detail", x: (r) => r.analyse_target?.alerte_detail, render: (r) => alerteDetail(r.analyse_target?.alerte, r.analyse_target?.alerte_detail) },
  ];
};
// Bloc « ESTIMATION STOCK FUEL » (colonnes CJ / CK du fichier Output App Fuel d'Ops) : Quantité laissée retenue ramenée au premier
// jour du mois (− conso moyenne du mois précédent × jours depuis le relevé initial) et au dernier jour (− Conso Moyenne sur la
// période × jours restants après le relevé final), plancher 0 L ; calcul au survol
type StockEdge = { v: number | null | undefined; motif: string | null | undefined; plancher?: boolean; releve?: number | null;
  dateReleve?: string | null; dateEst?: string; jours?: number | null; taux?: number | null; tauxLib?: string; estLabel?: string;
  /** Moteur unique (décembre 2026 et après) : état du stock (figé, relevé, projeté) et sa phrase, écrits par le serveur. */
  statut?: string | null; calcul?: string | null };
const stockCell = (e: StockEdge, quoi: string, title: string) => {
  if (e.v == null) return <span style={{ color: "#94A0B4" }} title={`n.d. : ${e.motif ?? "donnée absente"}`}>n.d.</span>;
  const nb = (x: number) => x.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const dt = (x?: string | null) => x ? x.slice(0, 10).split("-").reverse().join("/") : "n.d.";
  // C7 : une projection n'est jamais présentée comme un relevé « fait ce jour-là »
  if (e.statut) return <CalcTip title={title} lines={[{ label: e.statut, value: `${nb(e.v)} L`, strong: true }]} foot={e.calcul ?? undefined}>
    <span style={{ fontWeight: 700 }}>{nb(e.v)}</span><span style={{ display: "block", fontSize: 11, color: "#5B6B84" }}>{e.statut}</span></CalcTip>;
  const lines: CalcLine[] = [{ label: `${quoi} au ${dt(e.dateReleve)}`, value: e.releve != null ? `${nb(e.releve)} L` : "n.d.", note: "Quantité laissée retenue" }];
  if (e.jours && e.taux != null)
    lines.push({ label: `− ${e.tauxLib ?? "conso moyenne"}`, value: `− ${nb(e.taux * e.jours)} L`,
      note: `${nb(e.taux)} L/jour × ${e.jours} jour${e.jours > 1 ? "s" : ""} (du ${dt(e.dateReleve)} au ${dt(e.dateEst)})` });
  lines.push({ label: `= Quantité estimée ${e.estLabel ?? `au ${dt(e.dateEst)}`}`, value: `${nb(e.v)} L`, strong: true });
  const foot = e.plancher ? "Estimation négative ramenée à 0 L (règle du fichier Output App Fuel) : stock ou conso moyenne à vérifier."
    : !e.jours ? `Relevé ${e.dateReleve && e.dateEst && e.dateReleve.slice(0, 10) > e.dateEst ? "postérieur à cette date" : "fait ce jour-là"} : stock repris sans ajustement (règle du fichier Output App Fuel).`
    : undefined;
  const txt = <span style={{ fontWeight: 700, color: e.plancher ? "#B7791F" : undefined }}>{nb(e.v)}{e.plancher ? " *" : ""}</span>;
  return <CalcTip title={title} lines={lines} foot={foot}>{txt}</CalcTip>;
};
const estimationStock = (m?: MoisAnalyse): Col[] => {
  const n = m?.mois_n_libelle ?? "du mois";
  return [
    { h: "Estimation de la quantité laissée au premier jour du mois", w: 140, f: "estimation_stock.stock_debut_mois_l", tot: ["estimation_stock", "stock_debut_mois_l"],
      render: (r) => { const e = r.estimation_stock; return stockCell({ v: e?.stock_debut_mois_l, motif: e ? e.stock_debut_motif : "bloc non calculé",
        plancher: e?.stock_debut_plancher, statut: e?.stock_debut_statut, calcul: e?.stock_debut_calcul, releve: e?.stock_debut_releve_l, dateReleve: e?.stock_debut_date_releve, dateEst: e?.stock_debut_date_estimee,
        jours: e?.stock_debut_jours, taux: e?.stock_debut_taux_l_j, tauxLib: e?.stock_debut_taux_lib,
        estLabel: e?.date_debut_mois ? `au début du ${e.date_debut_mois.split("-").reverse().join("/")} (fin de journée du ${(e.stock_debut_date_estimee ?? "").split("-").reverse().join("/")})` : undefined }, "Stock initial",
        `Quantité laissée au premier jour du mois (${n.toLowerCase()}) — calcul`); } },
    { h: "Estimation de la quantité laissée au dernier jour du mois", w: 140, f: "estimation_stock.stock_fin_mois_l", tot: ["estimation_stock", "stock_fin_mois_l"],
      render: (r) => { const e = r.estimation_stock; return stockCell({ v: e?.stock_fin_mois_l, motif: e ? e.stock_fin_motif : "bloc non calculé",
        plancher: e?.stock_fin_plancher, statut: e?.stock_fin_statut, calcul: e?.stock_fin_calcul, releve: e?.stock_fin_releve_l, dateReleve: e?.stock_fin_date_releve, dateEst: e?.stock_fin_date_estimee,
        jours: e?.stock_fin_jours, taux: e?.stock_fin_taux_l_j, tauxLib: e?.stock_fin_taux_lib }, "Stock final",
        `Quantité laissée au dernier jour du mois (${n.toLowerCase()}) — calcul`); } },
  ];
};
const SELECTION_LABEL: Record<string, string> = {
  PUISSANCE_MEDIANE_GE: "puissance médiane GE", PUISSANCE_MEDIANE_REDRESSEUR: "puissance médiane redresseur",
  LOAD_DC_PLUS_RECHARGE_BATTERIE: "Load DC telco + Recharge batterie", LOAD_DC_SEUL: "Load DC telco seul (recharge batterie n.d.)",
  PUISSANCE_GRID_MEDIANE: "puissance Grid médiane (dernier recours)",
  LOAD_PLUS_RECHARGE_BATTERIE_FORMULE_CLOSING: "Load + recharge batterie (formule du Closing)",
};
// Colonne « Source de donnée Puissance retenue » : libellé de la colonne d'où vient la valeur retenue, origine au survol
const SELECTION_SOURCE: Record<string, string> = {
  PUISSANCE_MEDIANE_GE: "Puissance médiane mesurée générateur", PUISSANCE_MEDIANE_REDRESSEUR: "Puissance médiane mesurée redresseur",
  LOAD_DC_PLUS_RECHARGE_BATTERIE: "Load DC telco + Recharge batterie", LOAD_DC_SEUL: "Load DC telco seul",
  PUISSANCE_GRID_MEDIANE: "Puissance Grid médiane mesurée",
  LOAD_PLUS_RECHARGE_BATTERIE_FORMULE_CLOSING: "Load + recharge batterie (formule Closing)",
};
const SELECTION_ORIGINE: Record<string, string> = {
  PUISSANCE_MEDIANE_GE: "Production GE ÷ heures de marche (GENSET_REPORT, Snowflake)",
  PUISSANCE_MEDIANE_REDRESSEUR: "P_DC ÷ rendement (RECTIFIER_EFFICIENCY_STATUS, Snowflake)",
  LOAD_DC_PLUS_RECHARGE_BATTERIE: "Load DC telco (AVERAGE_LOAD, Snowflake) + Recharge batterie (courant × tension, télémétrie gFMS)",
  LOAD_DC_SEUL: "Load DC telco (AVERAGE_LOAD, Snowflake) ; recharge batterie n.d. : puissance probablement sous-estimée",
  PUISSANCE_GRID_MEDIANE: "Médiane des puissances AC journalières (compteur AC, Snowflake) : retenue car GE, redresseur et load DC sont n.d.",
  LOAD_PLUS_RECHARGE_BATTERIE_FORMULE_CLOSING: "Sans puissance GE / redresseur ni recharge batterie Snowflake, GE en marche : Load DC × 1,05 × 1,025 ÷ 0,95 + Load AC × 1,025 + recharge disponible = min(PRP kVA × 0,8 − charge ; capacité batterie Ah × 0,19 × 56,4 V) (formule du Closing, décision du 05/12/2026)",
};
// 4 totaux lus dans ENOC sur la plage de dates de la ligne du fichier du site (Date de Relevé Initiale → Date de Relevé Finale)
const periodeEnoc = (r: ConsoRow) => (r.ravitaillement?.debut && r.ravitaillement?.fin
  ? `ENOC, du ${fr(r.ravitaillement.debut)} au ${fr(r.ravitaillement.fin)} (${r.ravitaillement.nb_mouvements_enoc ?? 0} mouvement(s) sur le site)`
  : "Pas de dates de relevé dans le fichier pour ce site : non calculé");
const enoc = (v: (r: ConsoRow) => number | null | undefined, col?: string) => (r: ConsoRow) => {
  const corr = (r.ravitaillement?.corrections_refueling ?? []).filter((c) => c.colonne === col);
  const tip = periodeEnoc(r) + (corr.length ? "\nCorrection (niveau après refueling retenu comme stock) : " + corr.map((c) => c.motif).join(" ; ") + "." : "");
  return <span title={tip} style={corr.length ? { color: "#1F4E9E", fontWeight: 700 } : undefined}>{num(v(r))}{corr.length ? " ↺" : ""}</span>;
};
// Total QTE volée / vidangée : lues telles quelles sur la ligne du fichier de closing de la période ; ce sont elles qui entrent
// dans la variation de stock. Période personnalisée (aucun bilan) : déclarations ENOC de la période (le fichier n'a que des totaux mensuels).
/** Déclarations ENOC (VOL-… / PER-…) d'une colonne : détail au survol, et repère quand elles ne sont pas dans le chiffre affiché. */
export function declarationsEnoc(r: ConsoRow, cle: "vole_l" | "fuite_l") {
  const d = r.ravitaillement?.declarations_enoc;
  const lignes = (d?.lignes ?? []).filter((l) => l.cle === cle);
  if (!d || !lignes.length) return null;
  const compte = (l: (typeof lignes)[number]) => d.comptees && l.compte;
  const hors = lignes.filter((l) => !compte(l));
  const pourquoi = (l: (typeof lignes)[number]) => compte(l) ? "déduite de la variation"
    : l.motif ?? (d.active ? "non déduite : pertes de cette période lues dans le fichier de closing"
      : "non déduite : règle en attente de l'accord du Fuel Manager");
  const detail = lignes.map((l) => `• ${l.code} — ${l.nature} — ${l.litres.toLocaleString("fr-FR")} L — ${l.mois ? `mois ${l.mois.slice(5)}/${l.mois.slice(0, 4)}` : "mois à préciser"}`
    + `${l.auteur ? ` — ${l.auteur}` : ""}${l.saisie_le ? `, saisie le ${fr(l.saisie_le)}` : ""}${l.commentaire ? ` — « ${l.commentaire} »` : ""} (${pourquoi(l)})`).join("\n");
  return { detail: `\nDéclarations ENOC du site :\n${detail}`, litresHors: hors.reduce((s, l) => s + l.litres, 0), nbHors: hors.length };
}
const closing = (v: (r: ConsoRow) => number | null | undefined, champ: string, quoi: string, cle: "vole_l" | "fuite_l") => (r: ConsoRow) => {
  const x = v(r);
  const decl = declarationsEnoc(r, cle);
  const cellule = (titre: string) => <span title={titre + (decl?.detail ?? "")}>{num(x)}
    {decl && decl.nbHors > 0 && <span style={{ display: "block", fontSize: 11, fontWeight: 600, color: "#8A5A00", whiteSpace: "nowrap" }}>
      ENOC : {decl.litresHors.toLocaleString("fr-FR")} L non déduits</span>}</span>;
  const per = r.ravitaillement?.debut && r.ravitaillement?.fin ? ` (période du ${fr(r.ravitaillement.debut)} au ${fr(r.ravitaillement.fin)})` : "";
  if (r.periode_personnalisee) {
    return cellule(x === null || x === undefined ? "Source : ENOC — pas de dates de relevé pour ce site : non calculé"
      : `Source : ENOC — ${quoi} déclarés dans ENOC${per}. Période personnalisée : le fichier de closing n'a que des totaux mensuels.`);
  }
  if (r.ravitaillement?.pertes_source?.startsWith("ENOC")) {
    return cellule(x === null || x === undefined ? "Source : ENOC (mois sans fichier de closing) — pas de dates de relevé pour ce site : non calculé"
      : `Source : ENOC — ${quoi} enregistrés dans ENOC${per}. Mois sans fichier de closing : valeur utilisée dans la variation de stock.`);
  }
  return cellule(x === null || x === undefined
    ? `Source : fichier de closing — « ${champ} » vide, ou site absent du fichier pour cette période : non renseigné (pas 0), variation de stock non calculée`
    : `Source : fichier de closing — colonne « ${champ} » de la ligne du site${per}. Valeur utilisée dans la variation de stock (vols / vidanges ENOC mis de côté).`);
};
const RAVITAILLEMENT: Col[] = [
  { h: "Livraisons EYDON, camion (L)", w: 105, f: "ravitaillement.eydon_l", tot: ["ravitaillement", "eydon_l"], render: enoc((r) => r.ravitaillement?.eydon_l, "eydon_l") },
  { h: "Livraisons Carte Total (L)", w: 105, f: "ravitaillement.carte_total_l", tot: ["ravitaillement", "carte_total_l"], render: enoc((r) => r.ravitaillement?.carte_total_l, "carte_total_l") },
  { h: "Ajouts (L)", w: 90, f: "ravitaillement.ajout_l", tot: ["ravitaillement", "ajout_l"], render: enoc((r) => r.ravitaillement?.ajout_l) },
  { h: "Retraits (L)", w: 90, f: "ravitaillement.retrait_l", tot: ["ravitaillement", "retrait_l"], render: enoc((r) => r.ravitaillement?.retrait_l) },
  { h: "Quantité volée déclarée (L)", w: 100, f: "ravitaillement.vole_retenu_l", tot: ["ravitaillement", "vole_retenu_l"],
    render: closing((r) => r.ravitaillement?.vole_retenu_l, "Qté volée", "vols", "vole_l") },
  { h: "Quantité vidangée, fuite ou écart de stock (L)", w: 120, f: "ravitaillement.vidange_retenu_l", tot: ["ravitaillement", "vidange_retenu_l"],
    render: closing((r) => r.ravitaillement?.vidange_retenu_l, "Qté vidangée / Fuite / Écart de stock", "vidanges / fuites / écarts", "fuite_l") },
];

// Index compteur panel GE : figé quand la carte panel est en perte de communication (dernière mesure avant le jour du relevé) —
// valeur affichée en orange, barrée de la sélection, raison au survol (décision du 04/12/2026)
function idxPanel(b?: { compteur_fms_h: number | null; compteur_fms_fige?: boolean | null; compteur_fms_motif?: string | null; compteur_fms_date?: string | null; compteur_fms_report_j?: number | null } | null) {
  if (b?.compteur_fms_h == null) return num(b?.compteur_fms_h, 2);
  const v = b.compteur_fms_h.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (b.compteur_fms_fige) return <span title={`${b.compteur_fms_motif ?? "index figé"} — non retenu`} style={{ color: "#B7791F", textDecoration: "line-through" }}>{v} ⚠</span>;
  return <span title={b.compteur_fms_motif ?? "Index compteur panel GE du jour du relevé (mesure reçue ce jour-là)"}>{v}
    {b.compteur_fms_report_j && b.compteur_fms_date ? <span style={{ display: "block", fontSize: 10.5, color: "#5B6577" }}>lu le {fr(b.compteur_fms_date.slice(0, 10))}</span> : null}</span>;
}

// ─────────────── Blocs du tableau (A11) : la même liste sert à l'écran et à l'export ───────────────
export type CleBloc = "inventaire" | "initial" | "ravitaillement" | "final" | "theorique" | "variation" | "mensuelle" | "target" | "estimation";
type Bloc = { cle: CleBloc; nom: string; court: string; fond: string; cols: Col[] };
export function blocsTableau(mois: MoisAnalyse | undefined, moteurUnique: boolean): Bloc[] {
  return [
    { cle: "inventaire", nom: "INVENTAIRE", court: "Inventaire", fond: "#5B6B86", cols: INVENTAIRE },
    { cle: "initial", nom: moteurUnique ? "DONNÉES DE STOCK INITIAL (relevés réels)" : "DONNÉES DE STOCK INITIAL", court: "Stock initial", fond: "#3E5C8A",
      cols: moteurUnique ? colsTerrain("stock_initial_terrain", "initiale", STOCK_INITIAL) : STOCK_INITIAL },
    { cle: "ravitaillement", nom: "DONNÉES DE RAVITAILLEMENT", court: "Ravitaillement", fond: "#B26B00", cols: RAVITAILLEMENT },
    { cle: "final", nom: moteurUnique ? "DONNÉES DE STOCK FINAL (relevés réels)" : "DONNÉES DE STOCK FINAL", court: "Stock final", fond: "#1F7A4D",
      cols: moteurUnique ? [FIN_PERIODE, ...colsTerrain("stock_final_terrain", "finale", STOCK_FINAL), ...REFUS] : STOCK_FINAL },
    { cle: "theorique", nom: "ESTIMATION CONSOMMATION FUEL THÉORIQUE", court: "GE et théorique", fond: "#6A4C93", cols: ESTIMATION_THEORIQUE },
    { cle: "variation", nom: "ANALYSE VARIATION DE STOCK VS ESTIMATION THÉORIQUE", court: "Analyse variation", fond: "#8E2A3B", cols: analyseVariation(moteurUnique) },
    { cle: "mensuelle", nom: "ANALYSE CONSOMMATION MENSUELLE VS MOIS PRÉCÉDENT", court: "Analyse mois précédent", fond: "#2F5FA8", cols: analyseMensuelle(mois) },
    { cle: "target", nom: "ANALYSE CONSOMMATION MENSUELLE VS TARGET", court: "Analyse target", fond: "#6B7A1E", cols: analyseTarget(mois) },
    { cle: "estimation", nom: moteurUnique ? "ESTIMATION STOCK FUEL (chaîne comptable : figé au 1er, projeté au dernier jour)" : "ESTIMATION STOCK FUEL", court: "Estimation stock", fond: "#127A85", cols: estimationStock(mois) },
  ];
}

// Points d'attention (A11) : la couleur est toujours accompagnée de son texte.
export type Attention = { niveau: "rouge" | "orange" | "bleu"; texte: string };
const ATTENTION: Record<Attention["niveau"], { c: string; lib: string }> = {
  rouge: { c: "#B42318", lib: "bloque la clôture" }, orange: { c: "#9A4B00", lib: "action du Fuel Manager" }, bleu: { c: "#1F4E9E", lib: "correction automatique" } };
export function attention(r: ConsoRow): Attention[] {
  const mu = r.moteur, out: Attention[] = [];
  if (!mu) return out;
  const al = r.analyse_variation?.alerte, refus = r.tickets_refuses?.nb ?? 0;
  if (mu.conso_l == null && !mu.hors_chaine && !r.boost) out.push({ niveau: "rouge", texte: "Conso non calculable" });
  if (mu.cuve_vide) out.push({ niveau: "rouge", texte: "Cuve vide probable" });
  // D11 : la règle du process, jamais le seuil simulé dans l'en-tête
  const ds = r.analyse_variation?.dans_seuil, ecart = al !== "Variation négative" && (ds != null ? !ds : al === "En écart");
  if (!mu.certifie && (ecart || al === "Variation négative")) out.push({ niveau: "rouge", texte: ecart ? "Écart au-delà du seuil" : "Variation négative" });
  if (mu.releve_a_faire || r.stock_final_terrain?.jours_ouverts != null) out.push({ niveau: "orange", texte: "Relevé de fin à faire" });
  if (r.estimation_theorique?.tm_non_fiable) out.push({ niveau: "orange", texte: "Temps de marche non fiable" });      // D8
  if (refus > 0) out.push({ niveau: "orange", texte: `${refus} ticket${refus > 1 ? "s" : ""} refusé${refus > 1 ? "s" : ""}` });
  if (r.ravitaillement?.corrections_refueling?.length) out.push({ niveau: "bleu", texte: "Livraison corrigée d'après le relevé" });
  if (r.estimation_theorique?.tm_plafonne) out.push({ niveau: "bleu", texte: "Temps de marche plafonné à la période" });
  if (Math.abs(mu.regularisation_cloture_l ?? 0) >= 1) out.push({ niveau: "bleu", texte: "Régularisation d'un mois déjà envoyé" });
  return out;
}

// F3 : moyenne sur les sites qui ont une valeur, pour ce qui ne s'additionne pas
const moyenneDe = (t: ConsoTotaux, f: string | undefined) => { const [b, k] = (f ?? "").split("."); return t?.[b]?.[k]; };
const ecrireMoyenne = (f: string | undefined, v: number) => (f?.endsWith(".taux_charge") ? `${(v * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`
  : f?.endsWith("_pct") ? `${v.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %` : v.toLocaleString("fr-FR", { maximumFractionDigits: 2 }));

// ─────────────── Export Excel du tableau détaillé (C7.5) : toutes les colonnes, blocs repliés compris ───────────────
const valeurBrute = (c: Col, r: ConsoRow): string | number => {
  const v = c.x ? c.x(r) : c.f ? c.f.split(".").reduce<unknown>((o, k) => (o == null ? o : (o as Record<string, unknown>)[k]), r) : null;
  if (v === null || v === undefined || (v === "" && !c.x)) return "n.d.";
  if (Array.isArray(v)) return v.join(" / ") || "n.d.";
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? "Oui" : "Non";
  return /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? fr(String(v)) : String(v);
};
export function lignesTableauDetaille(rows: ConsoRow[], totaux: LigneTotaux[] | null | undefined, mois: MoisAnalyse | undefined, moteurUnique: boolean) {
  return feuille(blocsTableau(mois, moteurUnique), rows, totaux, moteurUnique);
}
/** F16 : la vue telle qu'à l'écran, sur tous les sites du filtre : blocs dépliés seulement, colonnes vides masquées si l'option l'est, Stock final regroupé ou détaillé. */
export function lignesVue(rows: ConsoRow[], totaux: LigneTotaux[] | null | undefined, mois: MoisAnalyse | undefined, moteurUnique: boolean, a: Pick<Affichage, "replis" | "opts">, gardees: string[] = []) {
  const blocs = blocsVisibles(blocsEcran(mois, moteurUnique, a.opts.finalDetaille), rows, a.opts.masquerVides, gardees).filter((b) => !a.replis.includes(b.cle));
  return feuille(blocs.map((b) => ({ ...b, cols: b.cols.flatMap((c) => c.parts ?? [c]) })), rows, totaux, moteurUnique);
}
function feuille(blocs: Bloc[], rows: ConsoRow[], totaux: LigneTotaux[] | null | undefined, moteurUnique: boolean) {
  const cols = blocs.flatMap((b) => b.cols.map((c) => ({ c, h: `${b.court} · ${c.h}` })));
  return {
    entetes: ["ID du site", ...(moteurUnique ? ["Points d'attention"] : []), ...cols.map((x) => x.h)],
    lignes: [
      ...rows.map((r) => [r.site_id, ...(moteurUnique ? [attention(r).map((a) => a.texte).join(" ; ")] : []), ...cols.map((x) => valeurBrute(x.c, r))]),
      ...(totaux ?? []).map((l) => [l.libelle, ...(moteurUnique ? [l.note ?? ""] : []), ...cols.map(({ c }) => {
        const tot = c.tot && l.totaux?.[c.tot[0]]?.[c.tot[1]];
        if (estMoyenne(c.f)) { const m = moyenneDe(l.totaux, c.f); return m?.moyenne == null ? "" : `moy. ${ecrireMoyenne(c.f, m.moyenne)}`; }
        return !c.tot ? "" : tot?.oui || tot?.comptage ? `${tot.total ?? 0} site(s)` : tot?.total ?? "n.d.";
      })]),
    ] as Array<Array<string | number>>,
  };
}

// Blocs repliés : retenus d'une visite à l'autre sur ce navigateur ; aucune colonne n'est retirée
const REPLIS = "fuel-tableau-blocs";
const VUES_PROFIL: Array<[string, string, CleBloc[] | null]> = [
  ["tout", "Toutes les colonnes", null],
  ["fuel_manager", "Fuel Manager", ["initial", "ravitaillement", "final", "estimation"]],
  ["energy_desk", "Energy Desk", ["theorique", "variation", "mensuelle", "target", "estimation"]],
];
export const TOUS_BLOCS: CleBloc[] = ["inventaire", "initial", "ravitaillement", "final", "theorique", "variation", "mensuelle", "target", "estimation"];
const lireReplis = (): CleBloc[] => {
  try { const v: unknown = JSON.parse(localStorage.getItem(REPLIS) ?? "[]"); return Array.isArray(v) ? TOUS_BLOCS.filter((b) => v.includes(b)) : []; } catch { return []; }
};
const boutonVue = (actif: boolean): CSSProperties => ({ fontSize: 12, fontWeight: 700, padding: "5px 11px", borderRadius: 999, border: `1px solid ${actif ? NAVY : "#C9D3E3"}`,
  background: actif ? NAVY : "#fff", color: actif ? "#fff" : "#1B2433", cursor: "pointer" });

// Options d'affichage (F5, F7, F14) : retenues sur ce navigateur, comme les blocs repliés
const OPTIONS = "fuel-tableau-options";
type Options = { barres: boolean; masquerVides: boolean; figer: boolean; finalDetaille: boolean };
const lireOptions = (): Options => {
  const defaut = { barres: true, masquerVides: false, figer: false, finalDetaille: false };
  try { const v = JSON.parse(localStorage.getItem(OPTIONS) ?? "{}") as Partial<Options> | null; return { ...defaut, ...(v && typeof v === "object" ? v : {}) }; } catch { return defaut; }
};
/** Blocs repliés et options du tableau. La page les tient quand elle doit les lire ou les changer (vues enregistrées, export de la vue). */
export type Affichage = { replis: CleBloc[]; opts: Options; replier: (r: CleBloc[]) => void; regler: (x: Partial<Options>) => void };
export function useAffichage(): Affichage {
  const [replis, setReplis] = useState<CleBloc[]>(lireReplis);
  const [opts, setOpts] = useState<Options>(lireOptions);
  const retenir = (cle: string, v: unknown) => { try { localStorage.setItem(cle, JSON.stringify(v)); } catch { /* stockage du navigateur indisponible : valable pour cette visite */ } };
  return { replis, opts, replier: (r) => { setReplis(r); retenir(REPLIS, r); }, regler: (x) => { const o = { ...opts, ...x }; setOpts(o); retenir(OPTIONS, o); } };
}
/** Blocs tels qu'à l'écran : ceux du tableau, avec le bloc Stock final regroupé (F8) sauf si le détail est demandé. */
const blocsEcran = (mois: MoisAnalyse | undefined, moteurUnique: boolean, finalDetaille: boolean) => blocsTableau(mois, moteurUnique)
  .map((b) => (moteurUnique && !finalDetaille && b.cle === "final" ? { ...b, cols: regrouperFinal(b.cols) } : b));
/** F5 : sans les colonnes qui n'ont aucune valeur sur ces sites. Une colonne filtrée ou triée (`gardees`) reste visible, sinon son réglage le serait moins. */
function blocsVisibles(blocs: Bloc[], rows: ConsoRow[], masquerVides: boolean, gardees: string[]): Bloc[] {
  if (!masquerVides || !rows.length) return blocs;
  return blocs.map((g) => { const cols = g.cols.filter((c) => (c.f && gardees.includes(c.f)) || !rows.every((r) => VIDE.has(valeurBrute(c, r)))); return { ...g, cols: cols.length ? cols : g.cols.slice(0, 1) }; });
}
const INCOHERENCE = "incoherences.codes";
/** Colonnes DELTA : la barre dit si l'écart dépasse le seuil de la ligne (celui du process, jamais le seuil simulé). */
const seuilDelta = (r: ConsoRow, f: string | undefined): number | null | undefined => (f === "analyse_variation.delta_mesure_l" || f === "analyse_variation.delta_l" ? r.analyse_variation?.seuil_certification_l ?? r.analyse_variation?.tolerance_l
  : f === "analyse_mensuelle.delta_l" ? r.analyse_mensuelle?.tolerance_l : f === "analyse_target.delta_l" ? r.analyse_target?.tolerance_l : undefined);
const VIDE = new Set<string | number>(["n.d.", "", "—"]);

export function OutputFormatTable({ rows, onDetail, totaux, nbSites, colFilters, onColFilter, loadValues, seuil, onSeuil, mois, tri, onTri, seuilsUrgence,
  seuilTarget, onSeuilTarget, seuilMensuel, onSeuilMensuel, totauxLignes, affichage, cartes, moteurUnique = rows.some((r) => !!r.moteur) }: {
  affichage?: Affichage;                    // tenu par la page ; sinon par le tableau lui-même
  cartes?: boolean;                         // F15 : écran de moins de 700 px, une carte par site au lieu du tableau
  totauxLignes?: LigneTotaux[] | null;      // C11 : Total des lignes affichées, puis sites boostés, hors tableau et ensemble du parc
  moteurUnique?: boolean;                   // décembre 2026 et après : relevés réels de la chaîne terrain et conso déclarée de la chaîne comptable
  rows: ConsoRow[]; onDetail: (r: ConsoRow) => void; totaux?: ConsoTotaux; nbSites?: number;
  mois?: MoisAnalyse;   // mois N / N-1 de la période affichée (en-têtes du bloc d'analyse mensuelle)
  tri?: string; onTri?: (tri: string | null) => void;      // F4 : « bloc.champ:asc|desc », fait par le serveur sur tous les sites du filtre
  seuilsUrgence?: { ambre: number; rouge: number };        // F6 : jours sans relevé réel (réglages du serveur)
  seuil?: SeuilAlerte; onSeuil?: (code: string) => void;   // liste déroulante « Seuil de tolérance Alerte » : appliqué à tous les sites
  seuilTarget?: SeuilAlerte; onSeuilTarget?: (code: string) => void;     // idem, bloc mensuel Vs TARGET (base = target du mois)
  seuilMensuel?: SeuilAlerte; onSeuilMensuel?: (code: string) => void;   // idem, bloc Vs mois précédent (base = équivalent N-1)
} & ColFilterProps) {
  // Liste déroulante de seuil par colonne : variation de stock, bloc Vs mois précédent et bloc Vs TARGET
  const seuilMenus: Record<string, { s?: SeuilAlerte; on?: (code: string) => void; label: string }> = {
    "analyse_variation.tolerance_l": { s: seuil, on: onSeuil, label: "Formule du seuil de tolérance (tous les sites)" },
    "analyse_mensuelle.tolerance_l": { s: seuilMensuel, on: onSeuilMensuel, label: "Formule du seuil de tolérance Vs mois précédent (tous les sites)" },
    "analyse_target.tolerance_l": { s: seuilTarget, on: onSeuilTarget, label: "Formule du seuil de tolérance Vs target (tous les sites)" },
  };
  const [menu, setMenu] = useState<{ key: string; title: string; anchor: DOMRect } | null>(null);
  const [triCle, triSens] = (tri ?? "").split(":");
  // F4 : 1er clic croissant, 2e décroissant, 3e sans tri
  const trierPar = (key: string) => onTri?.(triCle !== key ? `${key}:asc` : triSens === "asc" ? `${key}:desc` : null);
  const ariaTri = (key?: string) => (key && onTri ? (triCle === key ? (triSens === "asc" ? "ascending" as const : "descending" as const) : "none" as const) : undefined);
  // En-tête de colonne : titre court (deux lignes au plus, complet au survol), tri au clic, bouton ▼ (filtre « comme Excel »).
  // Bouton plein quand un filtre est actif : un clic sur ce même bouton enlève alors le filtre de la colonne
  const head = (title: string, key?: string, fond = NAVY) => {
    const on = !!key && !!colFilters?.[key], trie = !!key && triCle === key;
    const deuxLignes: CSSProperties = { display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" };
    const court = titreCourt(title, key);
    return (
      <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
        {key && onTri ? <button type="button" onClick={() => trierPar(key)} aria-label={title} title={`${title}\n${!trie ? "Cliquer pour trier" : triSens === "asc" ? "Trié en ordre croissant" : "Trié en ordre décroissant, cliquer pour retirer le tri"}`}
            style={{ border: "none", background: "none", padding: 0, font: "inherit", color: "inherit", cursor: "pointer", textAlign: "inherit", display: "inline-flex", alignItems: "center", gap: 3 }}>
            <span style={deuxLignes}>{court}</span>{trie && <span aria-hidden style={{ color: "#1F5FBF", fontSize: 10 }}>{triSens === "asc" ? "▲" : "▼"}</span>}</button>
          : <span title={title} style={deuxLignes}>{court}</span>}
        {key && onColFilter && loadValues && <button type="button" aria-label={on ? `Enlever le filtre de la colonne ${title}` : `Filtrer la colonne ${title}`}
          aria-haspopup={on ? undefined : "dialog"} aria-expanded={on ? undefined : menu?.key === key}
          title={on ? `Filtre actif : ${texteFiltre(colFilters![key])} — cliquer pour enlever le filtre` : "Filtrer"}
          onClick={(e) => {
            if (on) { setMenu(null); onColFilter(key, null); return; }
            const a = (e.currentTarget as HTMLElement).getBoundingClientRect();
            setMenu(menu?.key === key ? null : { key, title, anchor: a });
          }}
          style={{ flex: "none", width: 18, height: 18, padding: 0, borderRadius: 4, border: `1px solid ${on ? "#1F5FBF" : fond}`, cursor: "pointer", fontSize: 9, lineHeight: 1,
            background: on ? "#1F5FBF" : "#fff", color: on ? "#fff" : fond }}>{on ? "▼●" : "▼"}</button>}
      </span>
    );
  };
  const interne = useAffichage();
  const { replis, opts, replier, regler } = affichage ?? interne;
  const tous = useMemo(() => blocsEcran(mois, moteurUnique, opts.finalDetaille), [mois, moteurUnique, opts.finalDetaille]);
  const gardees = [...Object.keys(colFilters ?? {}), triCle].join("|");
  const groups = useMemo(() => blocsVisibles(tous, rows, opts.masquerVides, gardees.split("|")), [tous, rows, opts.masquerVides, gardees]);
  const nbMasquees = tous.reduce((s, g, i) => s + g.cols.length - groups[i].cols.length, 0);
  // F14 : colonnes figées à côté de l'ID (elles restent aussi dans leur bloc)
  const figees = opts.figer && moteurUnique ? [FIN_PERIODE, ...tous.flatMap((g) => g.cols).filter((c) => c.f === "analyse_variation.certification.statut")] : [];
  // F7 : plus grande valeur affichée de chaque colonne en litres
  const maxi = useMemo(() => {
    const m: Record<string, number> = {};
    if (opts.barres) for (const g of tous) if (!replis.includes(g.cle)) for (const c of g.cols) if (estLitres(c.f)) {
      m[`${g.cle}|${c.h}`] = rows.reduce((x, r) => { const v = valeurBrute(c, r); return typeof v === "number" ? Math.max(x, Math.abs(v)) : x; }, 0);
    }
    return m;
  }, [opts.barres, rows, tous, replis]);
  const barre = (g: Bloc, c: Col, r: ConsoRow): CSSProperties | undefined => {
    const max = maxi[`${g.cle}|${c.h}`];
    if (!max) return undefined;
    const v = valeurBrute(c, r);
    if (typeof v !== "number" || v === 0) return undefined;
    const s = seuilDelta(r, c.f), delta = !!c.f && /\.delta(_mesure)?_l$/.test(c.f);
    const couleur = delta ? (s == null ? "#B8C2D1" : Math.abs(v) > s ? "#E08585" : "#7CC39B") : v < 0 ? "#E08585" : teinte(g.fond, 0.45);
    return { backgroundImage: `linear-gradient(${couleur}, ${couleur})`, backgroundSize: `${Math.max(2, Math.round((Math.abs(v) / max) * 100))}% 4px`, backgroundRepeat: "no-repeat", backgroundPosition: "left bottom" };
  };
  const lignesTot: Array<{ cle: string; libelle: string; sites?: number; note?: string | null; totaux: ConsoTotaux }> = totauxLignes?.length ? totauxLignes
    : [{ cle: "tableau", libelle: "Total", sites: nbSites, totaux }];
  // D7 (30/12/2026) : seuls « Total » et les en-têtes restent figés ; les autres totaux sont au bas du tableau, un bloc replié est une colonne étroite
  const [ligneTot, ...autresTot] = lignesTot;
  const G = 30, ID_W = 150, REPLI_W = 34;
  // F3 : bandeau du bloc, puis ligne Total, puis en-têtes ; les trois restent figés
  const hautTot = G, hautTitres = G + TOT_H;
  const TRAIT = "1px solid #E1E7F0";
  const th = (fond: string): CSSProperties => ({ background: teinte(fond, 0.09), color: "#1B2433", fontSize: 11, fontWeight: 700, padding: "7px 6px", borderRight: TRAIT, borderBottom: `2px solid ${fond}`, textAlign: "center",
    verticalAlign: "middle", lineHeight: 1.25, position: "sticky", top: hautTitres, zIndex: 2 });
  const group = (fond: string): CSSProperties => ({ background: fond, color: "#fff", fontSize: 12, fontWeight: 800, padding: "4px 10px", border: "none", borderRadius: "12px 12px 0 0", textAlign: "left",
    position: "sticky", top: 0, zIndex: 3, height: G, boxSizing: "border-box", whiteSpace: "nowrap" });
  // Lignes de totaux : somme (ou moyenne) sur TOUS les sites du filtre, pas seulement la page
  const totStyle = (k: number, fond: string): CSSProperties => ({ background: teinte(fond, k ? 0.07 : 0.16), color: "#0B1220", fontSize: 11.5, lineHeight: 1.3, fontWeight: k ? 600 : 800, padding: k ? "4px 6px" : "3px 6px", borderRight: TRAIT, borderBottom: TRAIT,
    textAlign: "center", ...(k ? {} : { position: "sticky", top: hautTot, zIndex: 3 }), height: TOT_H, boxSizing: "border-box", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" });
  const totCell = (c: Col, l: (typeof lignesTot)[number], k: number, fond: string, fige?: CSSProperties) => {
    const st = { ...totStyle(k, fond), ...fige }, n = l.sites, sur = n ? ` / ${n.toLocaleString("fr-FR")} site(s)` : "";
    const cle = `${fige ? "fige-" : ""}${c.h}`;
    if (estMoyenne(c.f)) {
      const m = moyenneDe(l.totaux, c.f);
      return <td key={cle} style={st} title={m?.moyenne != null ? `${l.libelle} : moyenne de ${m.sites} site(s) renseigné(s)${sur}. Une somme n'aurait pas de sens pour cette colonne.` : l.totaux ? "Aucune valeur" : "Total en cours de calcul"}>
        {m?.moyenne == null ? null : <><span style={{ fontWeight: 600, color: "#5B6577" }}>moy. </span>{ecrireMoyenne(c.f, m.moyenne)}</>}</td>;
    }
    const x = c.tot ? l.totaux?.[c.tot[0]]?.[c.tot[1]] : moyenneDe(l.totaux, c.f);
    if (!c.tot && x?.total == null) return <td key={cle} style={st} />;
    const v = x?.total, champ = (c.tot?.[1] ?? c.f?.split(".")[1] ?? "");
    return (
      <td key={cle} style={st}
        title={x ? (x.oui ? `${x.total ?? 0} site(s) « ${x.valeur ?? "Oui"} » sur ${x.sites} site(s) calculé(s)${sur}` : x.comptage ? `${x.sites} site(s) avec un ${c.h.toLowerCase()}${sur} — cases « n.d. » non comptées`
          : `${l.libelle} : somme de ${x.sites} site(s) renseigné(s)${sur} — cases « n.d. » non comptées`) : l.totaux ? "Aucune valeur" : "Total en cours de calcul"}>
        {v === null || v === undefined ? <span style={{ color: "#94A0B4" }}>{l.totaux ? "n.d." : "…"}</span>
          : x?.oui ? `${v.toLocaleString("fr-FR")} ${x.valeur ?? "Oui"}${Object.entries(x.autres ?? {}).map(([a, m]) => ` · ${m.toLocaleString("fr-FR")} ${a}`).join("")} / ${x.sites.toLocaleString("fr-FR")}`
          : x?.comptage ? `${v.toLocaleString("fr-FR")}${n ? ` / ${n.toLocaleString("fr-FR")}` : ""} sites`
          : v.toLocaleString("fr-FR", { maximumFractionDigits: champ.endsWith("_h") ? 2 : 1 })}
      </td>
    );
  };
  const td = (fond: string, i: number): CSSProperties => ({ fontSize: 12, padding: "5px 6px", borderRight: TRAIT, borderBottom: TRAIT, textAlign: "center", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap",
    backgroundColor: teinte(fond, i % 2 ? 0.07 : 0.035) });
  // Colonne vide entre deux blocs : séparation visuelle nette (aucune donnée, ignorée par les lecteurs d'écran)
  const gap: CSSProperties = { width: GAP, minWidth: GAP, maxWidth: GAP, padding: 0, border: "none", background: "#fff" };
  const gapFige = (top: number): CSSProperties => ({ ...gap, position: "sticky", top, zIndex: 3 });
  const plie = (g: Bloc) => replis.includes(g.cle);
  const vueActive = VUES_PROFIL.find(([, , blocs]) => { const r = blocs ? TOUS_BLOCS.filter((b) => !blocs.includes(b)) : []; return r.length === replis.length && r.every((b) => replis.includes(b)); })?.[0];
  const largeur = (c: Col) => { const w = c.f && seuilMenus[c.f]?.s?.simulation ? Math.max(c.w, SEUIL_W) : c.w; return { minWidth: w, maxWidth: w }; };
  /** Place d'une colonne figée : juste après l'ID, puis l'une après l'autre. */
  const place = (i: number, z: number): CSSProperties => ({ position: "sticky", left: ID_W + figees.slice(0, i).reduce((s, c) => s + c.w, 0), zIndex: z, width: figees[i].w, minWidth: figees[i].w, maxWidth: figees[i].w, boxSizing: "border-box" });
  const idFige: CSSProperties = { position: "sticky", left: 0, width: ID_W, minWidth: ID_W, maxWidth: ID_W, boxSizing: "border-box" };
  const largeurFigee = ID_W + figees.reduce((s, c) => s + c.w, 0);
  const totRow = (l: (typeof lignesTot)[number], k: number) => (
    <tr key={l.cle} aria-label={l.libelle}>
      <th scope="row" title={[l.note, !k && autresTot.length ? `Au bas du tableau : ${autresTot.map((x) => x.libelle).join(", ")}` : null].filter(Boolean).join("\n") || undefined}
        style={{ ...totStyle(k, NAVY), ...idFige, zIndex: k ? 1 : 6, textAlign: "left", ...(k ? { whiteSpace: "normal" } : {}) }}>{l.libelle}</th>
      {figees.map((c, i) => totCell(c, l, k, NAVY, place(i, k ? 1 : 6)))}
      {groups.map((g) => (
        <Fragment key={g.cle}>
          <td aria-hidden style={k ? gap : gapFige(hautTot)} />
          {plie(g) ? <td aria-hidden style={totStyle(k, g.fond)} /> : g.cols.map((c) => totCell(c, l, k, g.fond))}
        </Fragment>
      ))}
    </tr>
  );
  const nbCols = 1 + figees.length + groups.reduce((s, g) => s + 1 + (plie(g) ? 1 : g.cols.length), 0);
  // F13 : un clic mène au bloc, en le dépliant s'il est replié ; un bloc replié dit son chiffre clé
  const zone = useRef<HTMLDivElement>(null);
  const bandeaux = useRef<Partial<Record<CleBloc, HTMLTableCellElement | null>>>({});
  const [cible, setCible] = useState<CleBloc | null>(null);
  useEffect(() => {
    if (!cible) return;
    const el = bandeaux.current[cible], z = zone.current;
    // position dans la zone qui défile, pas dans la page : le menu de gauche ne doit pas compter
    if (el && z) z.scrollTo?.({ left: Math.max(0, el.getBoundingClientRect().left - z.getBoundingClientRect().left + z.scrollLeft - largeurFigee - GAP), behavior: "smooth" });
    setCible(null);
  }, [cible, largeurFigee]);
  const allerA = (cle: CleBloc) => { if (replis.includes(cle)) replier(replis.filter((b) => b !== cle)); setCible(cle); };
  const T = (b: string, k: string) => ligneTot.totaux?.[b]?.[k]?.total;
  const litresCle = (v: number | null | undefined) => (v == null ? null : `${Math.round(v).toLocaleString("fr-FR")} L`);
  const stockCle = moteurUnique ? "terrain" : "sources";
  const ecartCle = (b: string) => { const n = T(b, "alerte"); return n == null ? null : `${n.toLocaleString("fr-FR")} en écart`; };
  const chiffreCle: Record<CleBloc, () => string | null> = {
    inventaire: () => null, initial: () => litresCle(T(`stock_initial_${stockCle}`, "retenue_l")),
    ravitaillement: () => { const e = T("ravitaillement", "eydon_l"), c = T("ravitaillement", "carte_total_l"); return e == null && c == null ? null : `${litresCle((e ?? 0) + (c ?? 0))} livrés`; },
    final: () => litresCle(T(`stock_final_${stockCle}`, "retenue_l")), theorique: () => litresCle(T("estimation_theorique", "conso_theorique_l")),
    variation: () => { const n = T("analyse_variation", "certifies"); return n == null ? null : `${n.toLocaleString("fr-FR")} certifié${n > 1 ? "s" : ""}`; },
    mensuelle: () => ecartCle("analyse_mensuelle"), target: () => ecartCle("analyse_target"), estimation: () => litresCle(T("estimation_stock", "stock_fin_mois_l")),
  };
  // F2 : filtres et tri en cours, au-dessus du tableau, avec une croix pour les retirer
  const nomColonne = (key: string) => {
    if (key === "site_id") return "ID du site";
    if (key === INCOHERENCE) return "Incohérences";
    if (key === "analyse_variation.certification.libelle") return "Analyse variation · Certification";
    // noms des colonnes détaillées : un filtre posé avant le regroupement garde le sien
    for (const g of blocsTableau(mois, moteurUnique)) { const c = g.cols.find((x) => x.f === key); if (c) return `${g.court} · ${titreCourt(c.h, c.f)}`; }
    return key;
  };
  const filtres = Object.entries(colFilters ?? {});
  const puce: CSSProperties = { display: "inline-flex", alignItems: "center", gap: 4, border: "1px solid #B9CDEB", background: "#EAF2FD", color: "#173E75", borderRadius: 999, padding: "3px 4px 3px 10px", fontSize: 12, fontWeight: 600 };
  const croix: CSSProperties = { border: "none", background: "none", color: "inherit", fontSize: 15, lineHeight: 1, cursor: "pointer", padding: "2px 6px" };
  const surIncoherences = !!colFilters?.[INCOHERENCE], nbIncoherences = T("incoherences", "codes");
  const legende = (
    <div role="note" aria-label="Légende du tableau" style={{ padding: "0 12px 8px", fontSize: 11.5, color: "#4A5568", lineHeight: 1.6 }}>
      <b>Légende.</b> <b>*</b> valeur négative, plafonnée, extrapolée ou avec réserve · <b>≈</b> estimation, jamais un relevé · <b>↺</b> livraison corrigée d'après le relevé · <b>ⓘ ⚠</b> à vérifier · <b>n.d.</b> non disponible,
      jamais 0. Le motif s'affiche au survol.{moteurUnique && <> Barre à gauche de l'ID, jours sans relevé réel : {([["vert", "période fermée"], ["gris", seuilsUrgence ? `moins de ${seuilsUrgence.ambre} j` : "récent"], ["ambre", seuilsUrgence ? `${seuilsUrgence.ambre} à ${seuilsUrgence.rouge - 1} j` : "à surveiller"],
        ["rouge", seuilsUrgence ? `${seuilsUrgence.rouge} j et plus, ou pas de stock de départ` : "urgent, ou pas de stock de départ"], ["hors", "site boosté, hors bilan"]] as const).map(([k, lib], i) => <span key={k} style={{ whiteSpace: "nowrap" }}>{i ? ", " : ""}
          <span aria-hidden style={{ display: "inline-block", width: 5, height: 11, borderRadius: 2, background: URGENCE[k].barre, verticalAlign: "-1px", marginRight: 4 }} />{lib}</span>)}.
        {" "}Sous l'ID du site : {(["rouge", "orange", "bleu"] as const).map((k, i) => <span key={k}>{i ? ", " : ""}<b style={{ color: ATTENTION[k].c }}>{k}</b> {ATTENTION[k].lib}</span>)}.</>}
    </div>);
  const caseOption = (cle: keyof Options, lib: string, aide: string) => (
    <label title={aide} style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 600, color: "#1B2433", cursor: "pointer" }}>
      <input type="checkbox" checked={opts[cle]} onChange={(e) => regler({ [cle]: e.target.checked })} />{lib}</label>);
  return (
    <div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", padding: "8px 12px 6px" }}>
        {!cartes && <span role="group" aria-label="Vue du tableau par profil" style={{ display: "inline-flex", flexWrap: "wrap", gap: 6 }}>
          {VUES_PROFIL.map(([cle, lib, blocs]) => <button key={cle} type="button" aria-pressed={vueActive === cle} style={boutonVue(vueActive === cle)}
            title={blocs ? `Déplie ${groups.filter((g) => blocs.includes(g.cle)).map((g) => g.court.toLowerCase()).join(", ")} ; les autres blocs restent repliés, à portée de clic` : "Déplie les 9 blocs"}
            onClick={() => replier(blocs ? TOUS_BLOCS.filter((b) => !blocs.includes(b)) : [])}>{lib}</button>)}
        </span>}
        {!cartes && replis.length < TOUS_BLOCS.length && <button type="button" style={boutonVue(false)} onClick={() => replier(TOUS_BLOCS)}>Tout replier</button>}
        {moteurUnique && onColFilter && (nbIncoherences != null || surIncoherences) && <button type="button" aria-pressed={surIncoherences} disabled={!nbIncoherences && !surIncoherences}
          title="Sites où deux chiffres du tableau se contredisent : la case en cause est encadrée en rouge, sa raison est au survol" onClick={() => onColFilter(INCOHERENCE, surIncoherences ? null : ["sauf:"])}
          style={{ ...boutonVue(false), ...(surIncoherences ? { background: "#A32020", borderColor: "#A32020", color: "#fff" } : nbIncoherences ? { borderColor: "#E3A3A3", color: "#A32020" } : { color: "#5B6577", cursor: "default" }) }}>
          Sites avec incohérence : {(nbIncoherences ?? 0).toLocaleString("fr-FR")}</button>}
        {!cartes && <span role="group" aria-label="Options d'affichage" style={{ display: "inline-flex", flexWrap: "wrap", gap: 12, marginLeft: "auto" }}>
          {caseOption("masquerVides", `Masquer les colonnes vides${nbMasquees ? ` (${nbMasquees} masquée${nbMasquees > 1 ? "s" : ""})` : ""}`, "Colonnes sans aucune valeur sur les sites affichés ; l'export garde toutes les colonnes")}
          {caseOption("barres", "Barres", "Barre proportionnelle à la plus grande valeur affichée ; pour un DELTA, rouge au-delà du seuil, verte sinon")}
          {moteurUnique && caseOption("finalDetaille", "Stock final détaillé", "Montre une par une les colonnes regroupées du bloc Stock final")}
          {moteurUnique && caseOption("figer", "Figer fin de période et certification", "Garde ces deux colonnes à côté de l'ID pendant le défilement")}
        </span>}
      </div>
      {!cartes && <nav aria-label="Blocs du tableau" style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: "0 12px 6px" }}>
        {groups.map((g) => { const p = plie(g), chiffre = p ? chiffreCle[g.cle]() : null; return (
          <button key={g.cle} type="button" role="link" onClick={() => allerA(g.cle)} title={p ? `Déplier « ${g.nom} » et y aller` : `Aller à « ${g.nom} »`}
            style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11.5, fontWeight: 700, padding: "3px 9px", borderRadius: 8, border: "1px solid transparent", background: p ? "#F3F5F9" : teinte(g.fond, 0.09), color: "#1B2433", cursor: "pointer" }}>
            <span aria-hidden style={{ width: 9, height: 9, borderRadius: 3, background: g.fond }} />{g.court}{chiffre && <span style={{ fontWeight: 600, color: "#5B6577" }}>{chiffre}</span>}</button>); })}
      </nav>}
      {(filtres.length > 0 || triCle) && <div role="group" aria-label="Filtres et tri en cours" style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: "0 12px 6px" }}>
        {filtres.map(([key, v]) => <span key={key} style={puce}>
          {key !== INCOHERENCE && loadValues ? <button type="button" title="Modifier ce filtre" onClick={(e) => setMenu({ key, title: nomColonne(key), anchor: e.currentTarget.getBoundingClientRect() })}
            style={{ border: "none", background: "none", padding: 0, font: "inherit", color: "inherit", cursor: "pointer" }}><b>{nomColonne(key)}</b> : {texteFiltre(v)}</button> : <span><b>{nomColonne(key)}</b></span>}
          <button type="button" aria-label={`Retirer le filtre ${nomColonne(key)}`} style={croix} onClick={() => { setMenu(null); onColFilter?.(key, null); }}>×</button></span>)}
        {triCle && <span style={{ ...puce, background: "#F3F5F9", borderColor: "#C9D3E3", color: "#1B2433" }}><span>Tri : <b>{nomColonne(triCle)}</b> {triSens === "asc" ? "▲ croissant" : "▼ décroissant"}</span>
          <button type="button" aria-label="Retirer le tri" style={croix} onClick={() => onTri?.(null)}>×</button></span>}
      </div>}
      {cartes ? <details style={{ padding: "0 12px 8px", fontSize: 12 }}><summary style={{ cursor: "pointer", color: "#4A5568", fontWeight: 600 }}>Légende</summary>{legende}</details> : legende}
      {cartes ? <CartesSites rows={rows} onSite={onDetail} /> :
    <div ref={zone} style={{ overflow: "auto", maxHeight: "72vh", borderRadius: 14, border: TRAIT, margin: "0 8px 8px" }} tabIndex={0} role="region" aria-label="Tableau des sites au format du fichier Output App Fuel">
      <table style={{ borderCollapse: "separate", borderSpacing: 0, width: "max-content", minWidth: "100%" }}>
        <thead>
          <tr>
            <td colSpan={1 + figees.length} style={{ ...group(NAVY), background: "#fff", left: 0, zIndex: 5, borderRadius: 0 }} />
            {groups.map((g) => {
              const p = plie(g), actifs = g.cols.filter((c) => c.f && colFilters?.[c.f]).length;
              return (
                <Fragment key={g.cle}>
                  <td aria-hidden style={gapFige(0)} />
                  <th ref={(el) => { bandeaux.current[g.cle] = el; }} colSpan={p ? 1 : g.cols.length} scope="colgroup" style={{ ...group(g.fond), ...(p ? { padding: 0, textAlign: "center", width: REPLI_W } : {}) }}>
                    {/* le titre reste visible pendant le défilement horizontal du bloc */}
                    <button type="button" aria-expanded={!p} aria-label={p ? `▸ ${g.court}${actifs ? ` · filtre actif (${actifs})` : ""}` : undefined} onClick={() => replier(p ? replis.filter((b) => b !== g.cle) : [...replis, g.cle])}
                      title={p ? `Déplier « ${g.nom} » (${g.cols.length} colonnes)${actifs ? ` · filtre actif sur ${actifs} colonne(s)` : ""}` : `Replier « ${g.nom} »`}
                      style={{ position: p ? "static" : "sticky", left: largeurFigee + 18, border: "none", background: p && actifs ? "#1F5FBF" : "none", padding: 0, font: "inherit", color: "inherit", cursor: "pointer",
                        ...(p ? { width: "100%", height: "100%", borderRadius: "12px 12px 0 0" } : {}) }}>
                      {p ? "▸" : `▾ ${g.nom}`}</button>
                    {!p && moteurUnique && g.cle === "final" && <button type="button" aria-pressed={opts.finalDetaille} onClick={() => regler({ finalDetaille: !opts.finalDetaille })}
                      title={opts.finalDetaille ? "Regrouper les relevés du stock final en 6 colonnes" : "Montrer une par une les colonnes regroupées ; l'export du tableau détaillé les garde toutes"}
                      style={{ marginLeft: 12, border: "1px solid rgba(255,255,255,.65)", background: "none", color: "#fff", borderRadius: 999, padding: "1px 9px", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
                      {opts.finalDetaille ? "▾ regrouper" : "▸ détail"}</button>}
                  </th>
                </Fragment>);
            })}
          </tr>
          {totRow(ligneTot, 0)}
          <tr>
            <th data-titre="ID du site" aria-sort={ariaTri("site_id")} style={{ ...th(NAVY), ...idFige, zIndex: 4 }}>{head("ID du site", "site_id")}</th>
            {figees.map((c, i) => <th key={`fige-${c.h}`} scope="col" data-titre={c.h} aria-sort={ariaTri(c.f)} style={{ ...th(NAVY), ...place(i, 4) }}>{head(c.h, c.f)}</th>)}
            {groups.map((g) => (
              <Fragment key={g.cle}>
                <td aria-hidden style={{ ...gapFige(hautTitres), zIndex: 2 }} />
                {plie(g) ? <th scope="col" title={`${g.nom} : ${g.cols.length} colonnes repliées, cliquer pour déplier`} onClick={() => replier(replis.filter((b) => b !== g.cle))}
                    style={{ ...th(g.fond), width: REPLI_W, minWidth: REPLI_W, maxWidth: REPLI_W, padding: "6px 0", cursor: "pointer" }}>
                    <span style={{ writingMode: "vertical-rl", transform: "rotate(180deg)", whiteSpace: "nowrap" }}>{g.court} ({g.cols.length})</span></th>
                  : g.cols.map((c) => <th key={c.h} scope="col" data-titre={c.h} aria-sort={ariaTri(c.f)} style={{ ...th(g.fond), ...largeur(c) }}>{head(c.h, c.f, g.fond)}
                  {c.f && seuilMenus[c.f]?.s && seuilMenus[c.f]?.on && (() => {
                    const { s, on, label } = seuilMenus[c.f!] as { s: SeuilAlerte; on: (code: string) => void; label: string };
                    return (<>
                      <select aria-label={label} value={s.code} onChange={(e) => on(e.target.value)}
                        title={`Appliqué à tous les sites : ${s.options.find((o) => o.code === s.code)?.libelle ?? ""}`}
                        style={{ display: "block", width: "100%", marginTop: 5, fontSize: 10.5, fontWeight: 600, padding: "2px 3px", borderRadius: 5,
                          border: "1px solid #8EA9DB", background: s.code === s.defaut ? "#fff" : "#FFC000", color: "#000", cursor: "pointer" }}>
                        {s.options.map((o) => <option key={o.code} value={o.code}>{o.libelle}</option>)}
                      </select>
                      {/* D11 : la liste simule, elle ne branche rien sur la certification */}
                      {s.simulation && <span role="note" style={{ display: "block", marginTop: 4, fontSize: 10.5, fontWeight: 500, lineHeight: 1.3, textAlign: "left" }}>{s.simulation}</span>}
                      </>
                    );
                  })()}</th>)}
              </Fragment>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const pts = attention(r), inc = r.incoherences?.liste ?? [];
            const niveau = r.fin_periode?.niveau, tdId = { ...td(NAVY, i), background: i % 2 ? teinte(NAVY, 0.05) : "#fff" };
            const enCause = (c: Col) => (inc.length ? inc.filter((x) => c.f && x.colonnes.includes(c.f)) : []);
            const cellule = (c: Col, st: CSSProperties, cle: string) => { const faux = enCause(c); return (
              <td key={cle} title={faux.length ? `Incohérence : ${faux.map((x) => x.motif).join(" ; ")}` : undefined}
                style={{ ...st, ...(c.left ? { textAlign: "left" } : {}), ...(faux.length ? { boxShadow: "inset 0 0 0 2px #D13B3B" } : {}) }}>
                {c.render(r)}{faux.length > 0 && <span role="img" aria-label={`Incohérence : ${faux.map((x) => x.motif).join(" ; ")}`} title={faux.map((x) => x.motif).join("\n")} style={{ marginLeft: 4, color: "#A32020", fontWeight: 800, cursor: "help" }}>≠</span>}</td>); };
            return (
              <tr key={r.site_id}>
                <td title={r.fin_periode?.etat ? `${r.fin_periode.etat}${r.fin_periode.motif ? ` : ${r.fin_periode.motif}` : ""}` : undefined}
                  style={{ ...tdId, ...idFige, zIndex: 1, textAlign: "left", ...(niveau ? { boxShadow: `inset 5px 0 0 ${URGENCE[niveau].barre}`, paddingLeft: 11 } : {}) }}>
                  <button type="button" onClick={() => onDetail(r)} aria-label={`Voir le détail du site ${r.site_id}`} title="Voir le détail"
                    style={{ border: "none", background: "none", padding: 0, fontWeight: 800, fontSize: 12, color: NAVY, cursor: "pointer", textDecoration: "underline dotted" }}>{r.site_id}</button>
                  {r.boost && <span title={boostTip(r.boost)} aria-label="Site sans GE boosté"
                    style={{ ...BOOST_STYLE, marginLeft: 5, borderRadius: 8, padding: "0 5px", fontSize: 10, fontWeight: 800 }}>boost</span>}
                  {inc.length > 0 && <span title={`Incohérence :\n${inc.map((x) => x.motif).join("\n")}`} aria-label={`${inc.length} incohérence(s)`}
                    style={{ marginLeft: 5, borderRadius: 8, padding: "0 5px", fontSize: 10, fontWeight: 800, border: "1px solid #D13B3B", color: "#A32020", background: "#fff", cursor: "help" }}>≠ {r.incoherences?.codes}</span>}
                  {pts.length > 0 && <span title={pts.map((a) => `${a.texte} (${ATTENTION[a.niveau].lib})`).join("\n")}
                    style={{ display: "block", fontSize: 10.5, fontWeight: 700, color: ATTENTION[pts[0].niveau].c, maxWidth: ID_W, whiteSpace: "normal", lineHeight: 1.25 }}>
                    {pts[0].texte}{pts.length > 1 ? ` +${pts.length - 1}` : ""}</span>}
                </td>
                {figees.map((c, k) => cellule(c, { ...tdId, ...place(k, 1) }, `fige-${c.h}`))}
                {groups.map((g) => (
                  <Fragment key={g.cle}>
                    <td aria-hidden style={gap} />
                    {plie(g) ? <td aria-hidden style={td(g.fond, i)} />
                      : g.cols.map((c) => cellule(c, { ...td(g.fond, i), ...barre(g, c, r) }, c.h))}
                  </Fragment>
                ))}
              </tr>
            );
          })}
          {rows.length === 0 && <tr><td colSpan={nbCols} style={{ ...td(NAVY, 0), textAlign: "left", padding: 20 }}>Aucun site ne correspond aux filtres pour cette période.</td></tr>}
        </tbody>
        {autresTot.length > 0 && <tfoot>{autresTot.map((l, k) => totRow(l, k + 1))}</tfoot>}
      </table>
    </div>}
      {menu && loadValues && onColFilter && (
        <ColumnFilterMenu key={menu.key} title={menu.title} anchor={menu.anchor} selected={colFilters?.[menu.key]} load={() => loadValues(menu.key)}
          onApply={(v) => { onColFilter(menu.key, v); setMenu(null); }} onClose={() => setMenu(null)} />
      )}
    </div>
  );
}
