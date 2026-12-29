// src/features/fuel-tracking/sheets/ControleCphSheet.tsx
// Onglet Contrôle CPH — instruction globale Suivi Carburant / CPH (abaque PRP
// 50 Hz). Calcul site/jour sur la plage EXACTE choisie, entièrement côté
// backend (fuel_tracking/services/cph_engine.py) : cet écran n'affiche que des
// valeurs traçables, une valeur absente reste « — » avec son motif.

import { createContext, Fragment, useContext, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, BookOpen, CalendarRange, CheckCircle2, ChevronRight, Columns3, Download, FileUp, Fuel, Gauge, HelpCircle, Info, ListChecks, Scale, Search, SlidersHorizontal, XCircle } from "lucide-react";

import {
  approveCphCurve,
  autoMatchCphMappings,
  exportCph,
  getCphPeriod,
  getCphReferentiel,
  getCphSiteDetail,
  importCphAbaque,
  importCphObservations,
  revokeCphCurve,
  unvalidateCphMapping,
  validateCphMapping,
  type CphAbaqueImportResult,
  type CphFilters,
  type CphGroupe,
  type CphMeta,
  type CphPeriodResponse,
  type CphObservationImportResult,
  type CphReconciliation,
  type CphReconciliationStatus,
  type CphAncienStatus,
  type CphReferentielMapping,
  type CphSiteDetail,
  type CphSiteRow,
  type CphSynthesis,
  type FuelConsommationSources,
  type PerimetreGe,
  type CphCibleVerdict,
} from "@/services/fuelTracking";
import { Card, EmptyState, KpiCard, Modal, Pager, Skeleton } from "../ui";
import { FT } from "../theme";
import { PerimetreGeLine } from "./PerimetreGeLine";
import { FilePlaquesPanel } from "./FilePlaquesPanel";
import { CarteKpi, GrilleKpi } from "@/components/CarteKpi";
import { useActualisation } from "@/components/ActualisationModal";
import { periodLabel } from "./ConsoPeriodPicker";
import { SourcePill, tdCompact, thCompact } from "./SuivisConsoVues";
import { CorrespondanceCell, curveSourceCode, CurveStatusBadge, FreshnessWarning, GLOSSARY, HelpTip, MATCH_LABELS, MatchBadge, MOTIF_LABELS } from "./cphBadges";
import { AcReferencePanel, BlocageDiagnostic, HorsReferentielTag, CoverageKpis, PeriodeIncompleteBanner, POWER_METHOD_LABELS, PowerTrace, StatutCphBadge, StatutRapproBadge } from "./cphDiagnostics";

// ─── Libellés ────────────────────────────────────────────────────────────────

const RUNTIME_SOURCE_LABELS: Record<string, string> = {
  DSE: "DSE",
  REDRESSEUR: "Redresseur",
  DAY_DG_ON: "Day DG On",
  COMPTEUR_TERRAIN: "Compteur terrain",
  AUCUNE: "Aucune source",
};

const POWER_SOURCE_LABELS: Record<string, string> = {
  PRODUCTION_GE: "Production GE",
  DC_REDRESSEUR: "P_DC / rendement",
  ESTIMATION_HISTORIQUE_LOAD_AC: "ESTIMATION_HISTORIQUE_LOAD_AC (indoor)",
  AUCUNE: "Aucune",
};

const STATUT_LABELS: Record<CphReconciliationStatus, string> = {
  CERTIFIE: "Certifié",
  NON_CERTIFIE: "Non certifié",
  DONNEES_INCOMPLETES: "Données incomplètes",
  CPH_NON_CALCULE: "CPH non calculé",
  NON_CONCERNE: "Hors calcul (sans GE)",
};

const STATUT_COLORS: Record<CphReconciliationStatus, string> = {
  CERTIFIE: FT.green,
  NON_CERTIFIE: FT.red,
  DONNEES_INCOMPLETES: FT.slate,
  CPH_NON_CALCULE: FT.violet,
  NON_CONCERNE: FT.slate,
};

const ANCIEN_LABELS: Record<CphAncienStatus, string> = { OK: "OK", A_JUSTIFIER: "à justifier", A_INVESTIGUER: "à investiguer" };

const CPH_STATUS_LABELS: Record<string, string> = {
  COMPLET: "Complet",
  PARTIEL: "Partiel",
  NON_CALCULE: "Non calculé",
};

const DAY_STATUS_LABELS: Record<string, string> = {
  CPH_CALCULE: "CPH calculé",
  GE_A_L_ARRET: "GE à l'arrêt (0 h)",
  RUNTIME_ABSENT: "Runtime absent",
  PUISSANCE_ABSENTE: "Puissance absente",
  COURBE_ABSENTE: "Courbe absente",
  PUISSANCE_HORS_PLAFOND: "Puissance > 105 %",
  CPH_HORS_DOMAINE: "Hors domaine courbe",
};

// Bulles d'aide par mesure (instruction §9) : formule, unité SI, source.
const HELP: Record<string, string> = {
  runtime: "Runtime GE journalier (h). Priorité stricte : DSE (GENSET_REPORT.DG_RUNTIME_CONTROLLER, 0-24 h, 0 valide) > redresseur actif par créneaux 5 min (sites off-grid) > Day DG On (GENSET_REPORT.DG_RUNTIME_CALCULATED, contrôle de coalescence à 0) > compteur terrain (GFMS_DATA_TRACKER_NC). Une source n'est exploitable que si elle est disponible ≥ 50 % des jours de la période.",
  disponibilite: "Disponibilité d'une source (%) = jours avec une valeur non nulle ÷ jours de la période. Jamais de COALESCE à 0.",
  puissance: GLOSSARY.puissance,
  courbe: "mapping_status (correspondance libellé GE Base GE + kVA → courbe de l'abaque PRP 50 Hz) : appliquée si AUTO_VALIDE_COMPATIBLE (candidat unique, score ≥ 70 %, sans contradiction) ou VALIDE_MANUELLEMENT. Le second badge est curve_source_status (VALIDE_CONSTRUCTEUR, HISTORIQUE_A_VALIDER, ARCHIVE, DISTRIBUTEUR), jamais modifié par le mapping.",
  cph: `${GLOSSARY.cph} ${GLOSSARY.charge} Une charge < 50 % est une extrapolation mathématique. Moyenne pondérée par le runtime.`,
  cphReel: "CPH réel (L/h) = conso réelle ÷ heures de marche, sur la même période. À comparer au CPH attendu. Affiché seulement pour un site qui a un verdict ; il ne change aucun verdict.",
  suiviConsoReelle: "Conso réelle (L) : la conso retenue de Suivi Conso Fuel (stock de départ + entrées − sorties − stock de fin). Même chiffre sur les deux écrans. « Estimée » : pas de relevé réel, donc ni écart ni verdict.",
  suiviConsoAttendue: "Conso attendue (L) : la conso théorique de Suivi Conso Fuel = heures de marche × CPH. Même chiffre sur les deux écrans. Quand des jours d'heures ne sont pas encore reçus, elle est ramenée à toute la période pour calculer l'écart : ce chiffre est écrit en dessous.",
  suiviHeures: "Heures de marche du GE retenues par Suivi Conso Fuel, avec leur source.",
  suiviCph: "CPH attendu (L/h) : le CPH retenu par Suivi Conso Fuel. En dessous, le CPH de l'abaque : la courbe du GE à la charge observée, calculée jour par jour.",
  suiviEcart: "Écart (L) = conso réelle − conso attendue, sur tous les jours de la période et sans la régularisation d'un mois déjà envoyé. + : le GE a consommé plus que prévu. Suivi Conso Fuel affiche le même écart avec le signe inverse (théorique − réelle).",
  conso: "Consommation théorique (L) = Σ runtime GE (h) × CPH (L/h) sur chaque jour de la plage. Affichée uniquement si TOUS les jours sont calculés ; sinon la somme partielle est indiquée à part.",
  stock: "Stocks et mouvements (L) issus du fichier d'observation standard. Une cellule vide reste vide, jamais 0.",
  livraisons: "Livraisons ENOC (L). Tant que la source ENOC réelle n'est pas raccordée, elles restent « à contrôler » et bloquent le rapprochement.",
  consoStock: "Consommation stock (L) = stock initial + livraisons + rajouts − retraits − vols − vidanges − stock final.",
  ecart: "Écart (L) = consommation stock − consommation théorique ; écart (%) = 100 × écart ÷ consommation théorique.",
  statut: "Certifié si |écart| ≤ max(50 L ; 5 % de la théorique) et, sous 100 L de théorique, si stock / théorique est entre 0,5 et 1,5 ; Non certifié sinon. Données incomplètes / CPH non calculé si un élément manque.",
  statutUnique: "Statut des bilans terrain du mois, le même que Suivi Conso Fuel : certifié si |écart| ≤ max(50 L ; 5 % de la théorique) entre deux relevés réels, sans autre condition. Données incomplètes : relevé de fin absent, borne ou livraison estimée.",
  statutAnalyse: "Période libre, pour information : écart dans le seuil si |écart| ≤ max(50 L ; 5 % de la théorique). La certification se fait sur un mois entier.",
};

/** Le moteur CPH écrit ses motifs avec des codes (« RUNTIME_ABSENT (30 j) : DSE… ») : traduits avant affichage. */
const enClair = (x: string | null | undefined) => x?.replace(/\b[A-Z]+(?:_[A-Z]+)+\b/g, (c) => DAY_STATUS_LABELS[c] ?? (RUNTIME_SOURCE_LABELS as Record<string, string>)[c] ?? c) ?? null;
const majuscule = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
const minuscule = (x: string) => (/^[A-ZÀ-Ý][a-zà-ÿ]/.test(x) ? x.charAt(0).toLowerCase() + x.slice(1) : x);   // « CPH incomplet » reste tel quel
/** « 29/31 j » : jours d'heures de marche reçus dans la période. */
const joursRecus = (r: CphReconciliation) => (r.jours_conso_calculee == null ? null : `${r.jours_conso_calculee}/${r.jours_observation} j`);
const estSuiviConso = (rec: CphReconciliation | null | undefined) => rec?.source_comparaison === "CONSO_RETENUE";
/** Litres attendus qui font l'écart : la théorique ramenée à tous les jours, sinon celle affichée. */
const attendueComparee = (rec: CphReconciliation) => (estSuiviConso(rec) ? rec.theorique_comparee_l ?? null : rec.conso_theorique_l);
/** Sous la conso réelle : ce qui la distingue du terme de l'écart (estimée, régularisation comprise). */
const noteReelle = (rec: CphReconciliation) => (rec.borne_estimee ? "borne estimée" : rec.conso_estimee ? "estimée"
  : rec.regularisation_l ? `dont régularisation ${signe(rec.regularisation_l, 0, " L")}, hors de l'écart` : null);
/** Sous la conso attendue : la base de l'écart, quand elle diffère du chiffre affiché. */
const noteAttendue = (rec: CphReconciliation) => {
  const c = attendueComparee(rec);
  if (c == null || rec.ecart_l == null || (rec.conso_theorique_l != null && Math.abs(c - rec.conso_theorique_l) < 1)) return null;
  return rec.conso_theorique_l != null && rec.jours_conso_calculee != null && rec.jours_conso_calculee < rec.jours_observation
    ? `ramenée à ${rec.jours_observation} j : ${nf(c, 0, " L")}` : `base de l'écart : ${nf(c, 0, " L")}`;
};

// ─── Petits composants ───────────────────────────────────────────────────────

function nf(value: number | null | undefined, digits = 1, suffix = "") {
  if (value === null || value === undefined) return null;
  return `${value.toLocaleString("fr-FR", { minimumFractionDigits: digits, maximumFractionDigits: digits })}${suffix}`;
}

/** Écart avec son signe : + le GE a consommé plus que prévu, − moins que prévu. */
const signe = (v: number, digits = 0, suffix = "") => { const n = Number(v.toFixed(digits)) || 0; return `${n > 0 ? "+" : ""}${nf(n, digits, suffix)}`; };   // « || 0 » : jamais « -0 »

/** Valeur numérique honnête : null → « — » avec motif, 0 reste 0. */
type NumProps = { value: number | null | undefined; digits?: number; suffix?: string; reason?: string | null };
function Num({ value, digits = 1, suffix = "", reason, tableau }: NumProps & { tableau?: boolean }) {
  const txt = nf(value, digits, suffix);
  if (txt === null) {
    return <span style={{ color: FT.textSub, cursor: reason ? "help" : undefined }} title={reason ?? undefined} aria-label={reason ? `non disponible : ${reason}` : "non disponible"}>—</span>;
  }
  return <span style={tableau ? undefined : { fontFamily: "ui-monospace, Menlo, monospace", fontWeight: 600 }}>{txt}</span>;
}
/** Chiffre d'un tableau de l'écran : police de la page, comme Suivi Conso Fuel. */
const Val = (p: NumProps) => <Num {...p} tableau />;

/** Règle de la période affichée. `unique` : mois entier à partir de décembre 2026, statut des bilans terrain (§ 15.3).
 *  `analyse` : période libre à partir de décembre 2026, l'écart est lu « dans / hors seuil », jamais « certifié ». */
export const RegleCph = createContext<{ unique: boolean; analyse: boolean }>({ unique: false, analyse: false });
const libelleStatut = (s: CphReconciliationStatus, analyse: boolean) => (analyse && s === "CERTIFIE" ? "Écart dans le seuil" : analyse && s === "NON_CERTIFIE" ? "Écart hors seuil" : STATUT_LABELS[s]);

function StatutBadge({ statut }: { statut: CphReconciliationStatus }) {
  const { analyse } = useContext(RegleCph);
  const color = STATUT_COLORS[statut];
  return (
    <span style={{ display: "inline-block", padding: "2px 8px", borderRadius: 999, fontSize: 11, fontWeight: 800, color, background: `${color}1f`, border: `1px solid ${color}44`, whiteSpace: "nowrap" }}>
      {libelleStatut(statut, analyse)}
    </span>
  );
}

function Tag({ children, tone = FT.slate }: { children: ReactNode; tone?: string }) {
  return (
    <span style={{ display: "inline-block", fontSize: 10.5, fontWeight: 800, color: tone, background: `${tone}14`, border: `1px solid ${tone}33`, borderRadius: 6, padding: "1px 6px", whiteSpace: "nowrap" }}>
      {children}
    </span>
  );
}

const th: CSSProperties = {
  position: "sticky", top: 0, zIndex: 2, background: FT.slateL, color: FT.text, fontSize: 10.5, fontWeight: 800,
  textTransform: "uppercase", letterSpacing: ".04em", textAlign: "center", padding: "9px 10px",
  borderBottom: `1px solid ${FT.borderStrong}`, whiteSpace: "nowrap",
};
const td: CSSProperties = { padding: "8px 10px", borderBottom: `1px solid ${FT.border}`, fontSize: 12.5, textAlign: "center", whiteSpace: "nowrap" };
const control: CSSProperties = { border: `1px solid ${FT.border}`, background: FT.slateL, borderRadius: 9, padding: "7px 11px", fontSize: 12.5, color: FT.text, fontWeight: 700 };
const btn: CSSProperties = { display: "inline-flex", alignItems: "center", gap: 6, border: `1px solid ${FT.border}`, background: FT.card, color: FT.text, cursor: "pointer", fontSize: 12, fontWeight: 800, borderRadius: 9, padding: "7px 12px" };

function fmtDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function isoDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Dernier mois entier terminé : la période d'ouverture de Suivi Conso Fuel aussi. */
function dernierMoisEntier() {
  const auj = new Date();
  return { start: isoDate(new Date(auj.getFullYear(), auj.getMonth() - 1, 1)), end: isoDate(new Date(auj.getFullYear(), auj.getMonth(), 0)) };
}

function daysBetween(start: string, end: string) {
  return Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function apiError(e: unknown) {
  const err = e as { response?: { data?: { detail?: string } }; message?: string };
  return err?.response?.data?.detail ?? err?.message ?? "Erreur inconnue";
}

// ─── Détail d'un site (jour par jour) ────────────────────────────────────────

function ReconciliationBlock({ r }: { r: CphReconciliation }) {
  const suivi = estSuiviConso(r);
  return (
    <div style={{ border: `1px solid ${FT.border}`, borderRadius: 9, padding: 12, marginTop: 8 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 8 }}>
        <strong style={{ fontSize: 12.5 }}>{suivi ? "Suivi Conso Fuel" : "Observation"} {fmtDate(r.observation_start)} → {fmtDate(r.observation_end)}</strong>
        <StatutBadge statut={r.statut} />
        {r.statut_ancien && (
          <span style={{ fontSize: 11, color: FT.textSub }} title="Ancien verdict CPH (max(100 L ; 10 %) / max(200 L ; 20 %)), affiché à côté pendant un mois (lot R1)">
            ancienne règle : {ANCIEN_LABELS[r.statut_ancien]}
          </span>
        )}
        {r.certification?.motif && <span style={{ fontSize: 11, color: FT.textMid }}>{r.certification.motif}</span>}
        {r.livraisons_statut === "LIVRAISONS_ENOC_A_CONTROLER" && <Tag tone={FT.orange}>Livraisons ENOC à contrôler</Tag>}
        {!suivi && <span style={{ fontSize: 11, color: FT.textSub }}>Fichier : {r.import_file ?? "—"} · statut observation : {r.observation_status ?? "—"}</span>}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 8, fontSize: 12 }}>
        {([
          ["Stock initial", r.stock_initial_l], ["Livraisons", r.livraisons_l], ["Rajouts", r.rajouts_l],
          ["Retraits", r.retraits_l], ["Vols", r.vols_l], ["Vidanges", r.vidanges_l], ["Stock final", r.stock_final_l],
          ["Conso théorique", r.conso_theorique_l], [suivi ? "Conso réelle" : "Conso stock", r.conso_stock_l], ["Écart", r.ecart_l],
        ] as Array<[string, number | null]>).map(([label, v]) => (
          <div key={label}>
            <div style={{ color: FT.textSub, fontSize: 10.5, fontWeight: 800, textTransform: "uppercase" }}>{label}</div>
            <Num value={v} digits={1} suffix=" L" />
          </div>
        ))}
        <div>
          <div style={{ color: FT.textSub, fontSize: 10.5, fontWeight: 800, textTransform: "uppercase" }}>Écart %</div>
          <Num value={r.ecart_pct} digits={1} suffix=" %" />
        </div>
      </div>
      <div style={{ fontSize: 11, color: FT.textSub, marginTop: 6 }}>
        {suivi ? <>Heures de marche : source {r.heures_source ?? "n.d."}{joursRecus(r) ? ` · ${joursRecus(r)} reçus` : ""}.</> : <>Conso théorique calculée sur {r.jours_conso_calculee}/{r.jours_observation} jour(s).</>}
        {suivi && noteAttendue(r) ? <> Conso théorique {noteAttendue(r)}.</> : null}
        {suivi && (r.borne_estimee || r.conso_estimee) ? <> Conso réelle estimée : aucun écart mesurable.</> : null}
        {r.regularisation_l ? <> Hors écart : {signe(r.regularisation_l, 0, " L")} de régularisation d'un mois déjà envoyé, compris dans la conso réelle.</> : null}
      </div>
      {r.motifs.length > 0 && (
        <ul style={{ margin: "8px 0 0", paddingLeft: 18, fontSize: 11.5, color: FT.textMid }}>
          {r.motifs.map((m) => <li key={m}>{m}</li>)}
        </ul>
      )}
    </div>
  );
}

// ─── Chaîne de calcul d'un site (résumé lisible en tête du détail) ──────────

function CalculationChain({ d }: { d: CphSiteDetail }) {
  const { analyse } = useContext(RegleCph);
  const rec = d.rapprochement;
  const suivi = estSuiviConso(rec);
  const motif = rec?.motifs[0] ?? null;
  type Etape = { label: string; value: string | null; sub: string; reason: string | null };
  // Chiffres de Suivi Conso Fuel : ce sont eux qui font l'écart et le verdict
  const etapesSuivi: Etape[] = [
    { label: "Heures de marche", value: nf(rec?.heures_h, 1, " h"), sub: [rec?.heures_source ?? "Suivi Conso Fuel", rec && joursRecus(rec)].filter(Boolean).join(" · "), reason: "n.d. dans Suivi Conso Fuel" },
    { label: "CPH retenu", value: nf(rec?.cph_l_h, 2, " L/h"), sub: d.cph_reel_l_h != null ? `CPH réel ${nf(d.cph_reel_l_h, 2, " L/h")}` : "Suivi Conso Fuel", reason: "n.d. dans Suivi Conso Fuel" },
    { label: "Conso attendue", value: nf(rec?.conso_theorique_l, 0, " L"), sub: (rec && noteAttendue(rec)) ?? "heures × CPH", reason: rec?.theorique_motif ?? motif },
    { label: "Conso réelle", value: nf(rec?.conso_stock_l, 0, " L"), sub: (rec && noteReelle(rec)) ?? "conso retenue de Suivi Conso Fuel", reason: rec?.conso_motif ?? motif },
    { label: "Écart", value: rec?.ecart_l != null ? signe(rec.ecart_l, 0, " L") : null, sub: rec?.ecart_pct != null ? signe(rec.ecart_pct, 1, " %") : libelleStatut(d.rapprochement_statut, analyse), reason: motif ?? "Pas de comparaison" },
  ];
  const etapes: Etape[] = [
    {
      label: "Heures de marche", value: nf(d.runtime_total_h, 1, " h"),
      sub: `${d.runtime_days}/${d.days} j${d.runtime_source_main ? ` · ${RUNTIME_SOURCE_LABELS[d.runtime_source_main]}` : ""}`,
      reason: "Aucune source fiable",
    },
    {
      label: "Puissance GE", value: nf(d.p_ge_moy_kw, 2, " kW"),
      sub: d.power_source_main ? POWER_SOURCE_LABELS[d.power_source_main] : "—", reason: "Non disponible",
    },
    { label: "Courbe", value: d.curve ? d.curve.curve_id : null, sub: d.curve ? d.curve.label : d.ge_label ?? "GE inconnu", reason: d.curve_reason ? `Pas de courbe : ${d.curve_reason}` : "Pas de courbe" },
    { label: "CPH", value: nf(d.cph_moy_l_h, 2, " L/h"), sub: `${d.cph_days}/${d.days} j calculés`, reason: "Non calculé" },
    {
      label: "Conso théorique", value: nf(d.conso_theorique_l, 0, " L"),
      sub: d.conso_partielle_l !== null ? `partiel ${nf(d.conso_partielle_l, 0, " L")} (${d.conso_days}/${d.days} j)` : CPH_STATUS_LABELS[d.cph_status] ?? "",
      reason: d.conso_partielle_l !== null ? "Période incomplète" : "Non calculée",
    },
    ...(suivi ? [] : [{ label: "Conso stock", value: nf(rec?.conso_stock_l, 0, " L"), sub: rec ? `relevé ${fmtDate(rec.observation_start)} → ${fmtDate(rec.observation_end)}` : "aucun relevé", reason: rec ? "Non calculée — voir le verdict" : "Aucun relevé" },
    { label: "Écart", value: nf(rec?.ecart_l, 0, " L"), sub: rec?.ecart_pct !== null && rec?.ecart_pct !== undefined ? nf(rec.ecart_pct, 1, " %") ?? "" : libelleStatut(d.rapprochement_statut, analyse), reason: "Pas de comparaison" }]),
  ];
  const chaine = (steps: Etape[]) => (
      <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", gap: 6, flexWrap: "wrap", alignItems: "stretch" }}>
        {steps.map((st, i) => {
          const ok = st.value !== null;
          return (
            <li key={st.label} style={{ display: "flex", alignItems: "center", gap: 6, flex: "1 1 130px", minWidth: 0 }}>
              <div style={{ flex: 1, minWidth: 0, border: `1px solid ${FT.border}`, borderTop: `3px solid ${ok ? FT.green : FT.slate}`, borderRadius: 9, padding: "7px 9px", background: ok ? FT.card : FT.slateL, height: "100%" }}>
                <div style={{ fontSize: 10.5, fontWeight: 800, color: FT.textSub, textTransform: "uppercase" }}>{i + 1}. {st.label}</div>
                <div style={{ fontSize: 14, fontWeight: 800, color: ok ? FT.text : FT.textSub }}>{st.value ?? "—"}</div>
                <div style={{ fontSize: 10.5, color: ok ? FT.textMid : FT.orange, overflowWrap: "anywhere", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }} title={ok ? st.sub : st.reason ?? undefined}>
                  {ok ? st.sub : st.reason}
                </div>
              </div>
              {i < steps.length - 1 && <ChevronRight size={14} color={FT.textSub} aria-hidden style={{ flexShrink: 0 }} />}
            </li>
          );
        })}
      </ol>
  );
  const sousTitre: CSSProperties = { fontSize: 12, fontWeight: 800, color: FT.text, margin: "0 0 6px" };
  return (
    <section aria-label="Chaîne de calcul du site">
      {suivi && <><div style={sousTitre}>Chiffres de Suivi Conso Fuel</div>{chaine(etapesSuivi)}<div style={{ ...sousTitre, marginTop: 12 }}>Contrôle par l'abaque <span style={{ fontWeight: 500, color: FT.textSub }}>· courbe du GE à la charge observée, jour par jour ; pour information</span></div></>}
      {chaine(etapes)}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, flexWrap: "wrap", fontSize: 12.5 }}>
        <strong>Correspondance :</strong>
        <MatchBadge statut={d.correspondance?.statut} />
        {d.correspondance?.score !== null && d.correspondance?.score !== undefined && <span style={{ fontSize: 11.5, color: FT.textSub }}>score {d.correspondance.score} % · {d.correspondance.methode}</span>}
        {(d.correspondance?.courbe_statut || d.curve?.status) && <>
          <strong style={{ marginLeft: 6 }}>Qualité courbe :</strong> <CurveStatusBadge status={d.correspondance?.courbe_statut ?? d.curve?.status} />
        </>}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, flexWrap: "wrap", fontSize: 12.5 }}>
        <strong>Calcul CPH :</strong> <StatutCphBadge statut={d.statut_cph} />
        <span style={{ fontSize: 11.5, color: FT.textSub }}>{d.conso_days}/{d.days} j calculés</span>
        <strong style={{ marginLeft: 6 }}>Stock :</strong> <StatutRapproBadge statut={d.statut_rapprochement_calcul} />
        <strong style={{ marginLeft: 6 }}>Verdict :</strong> <StatutBadge statut={d.rapprochement_statut} />
        {d.blocage && (
          <span style={{ color: d.blocage.etape === "cph" ? FT.violet : FT.orange }}>
            Point bloquant : <strong>{d.blocage.label}</strong>{d.blocage.detail ? ` — ${enClair(d.blocage.detail)}` : ""}
          </span>
        )}
      </div>
    </section>
  );
}

export function SiteDetailModal({ siteId, start, end, onClose }: { siteId: string; start: string; end: string; onClose: () => void }) {
  const q = useQuery({ queryKey: ["cph-site", siteId, start, end], queryFn: () => getCphSiteDetail(siteId, { start, end }) });
  const d = q.data;
  return (
    <Modal title={`${siteId} — détail du ${fmtDate(start)} au ${fmtDate(end)}`} onClose={onClose} maxWidth={1180}>
      {q.isLoading && <Skeleton h={320} />}
      {q.isError && <div role="alert" style={{ color: FT.red, fontSize: 13 }}>Impossible de charger le détail : {apiError(q.error)}</div>}
      {d && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14, fontSize: 12.5 }}>
          <CalculationChain d={d} />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
            <div><strong>Site</strong> : {d.site_name ?? "—"} · {d.zone ?? "zone —"} · {d.country ?? "—"}</div>
            <div><strong>Type</strong> : {d.kind ?? "inconnu"}{d.kind_source ? ` (${d.kind_source})` : ""} · réseau : {d.grid_supply ?? "inconnu"}</div>
            <div><strong>GE inventaire</strong> : {d.ge_label ?? "—"} · DG_COUNT {d.dg_count ?? "—"}</div>
            <div>
              <strong>Courbe</strong> :{" "}
              {d.curve ? (
                <>
                  {d.curve.curve_id} {d.curve.label} — PRP {nf(d.curve.prp_kva, 0)} kVA / {nf(d.curve.prp_kw, 1)} kW, cos φ {nf(d.curve.power_factor, 2)} ·
                  a={d.curve.a} b={d.curve.b} c={d.curve.c} <Tag tone={FT.green}>{d.curve.status}</Tag>
                </>
              ) : (
                <span style={{ color: FT.orange }}>aucune — {d.curve_reason}</span>
              )}
            </div>
          </div>
          {d.data_issue && <div role="alert" style={{ color: FT.red }}>{d.data_issue}</div>}

          <div>
            <div style={{ fontWeight: 800, marginBottom: 6 }}>Sources de runtime sur la période <HelpTip label="disponibilité" text={HELP.disponibilite} /></div>
            <table style={{ borderCollapse: "collapse", width: "100%" }}>
              <thead>
                <tr>
                  <th scope="col" style={th}>Priorité</th><th scope="col" style={th}>Source</th><th scope="col" style={th}>Disponibilité</th>
                  <th scope="col" style={th}>Jours valides</th><th scope="col" style={th}>Exploitable</th><th scope="col" style={{ ...th, textAlign: "left" }}>Motif de rejet</th>
                </tr>
              </thead>
              <tbody>
                {(["DSE", "REDRESSEUR", "DAY_DG_ON", "COMPTEUR_TERRAIN"] as const).map((s, i) => {
                  const ev = d.sources[s];
                  return (
                    <tr key={s}>
                      <td style={td}>{i + 1}</td>
                      <td style={td}>{RUNTIME_SOURCE_LABELS[s]}</td>
                      <td style={td}><Num value={ev.availability_pct} digits={0} suffix=" %" /></td>
                      <td style={td}>{ev.days_valid}/{d.days}</td>
                      <td style={td}>{ev.exploitable ? <Tag tone={FT.green}>Oui</Tag> : <Tag tone={FT.slate}>Non</Tag>}</td>
                      <td style={{ ...td, textAlign: "left", whiteSpace: "normal" }}>{ev.rejection ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <PeriodeIncompleteBanner periode={d.periode} />
          {d.ac_reference && (
            <div style={{ border: `1px solid ${FT.border}`, borderRadius: 9, padding: 12 }}>
              <div style={{ fontWeight: 800, marginBottom: 8 }}>Load AC historique (indoor) — jours réseau sans GE</div>
              <AcReferencePanel ac={d.ac_reference} />
            </div>
          )}
          <div style={{ fontSize: 11.5, color: FT.textSub }}>{d.batterie ?? "BATTERIE_NON_INTEGREE — validation du sens énergétique requise"} : aucune puissance batterie n'est ajoutée à P_DC.</div>

          <div>
            <div style={{ fontWeight: 800, marginBottom: 6 }}>Rapprochement stock</div>
            {d.reconciliations.length === 0
              ? <div style={{ color: FT.textSub }}>Aucune observation de stock entièrement incluse dans la période — statut Données incomplètes.</div>
              : d.reconciliations.map((r) => <ReconciliationBlock key={`${r.observation_start}-${r.observation_end}`} r={r} />)}
          </div>

          <div>
            <div style={{ fontWeight: 800, marginBottom: 6 }}>Détail jour par jour</div>
            <div style={{ overflow: "auto", maxHeight: 420, border: `1px solid ${FT.border}`, borderRadius: 9 }}>
              <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 1250 }}>
                <thead>
                  <tr>
                    <th scope="col" style={th}>Date</th>
                    <th scope="col" style={th}>Runtime (h)</th>
                    <th scope="col" style={th}>Source</th>
                    <th scope="col" style={th}>Brut DSE / Redr. / DG On / Compteur (h)</th>
                    <th scope="col" style={th}>P GE (kW)</th>
                    <th scope="col" style={th}>Source puissance</th>
                    <th scope="col" style={th}>Charge</th>
                    <th scope="col" style={th}>CPH (L/h)</th>
                    <th scope="col" style={th}>Conso (L)</th>
                    <th scope="col" style={th}>Statut</th>
                    <th scope="col" style={{ ...th, textAlign: "left" }}>Détail / motifs</th>
                  </tr>
                </thead>
                <tbody>
                  {d.daily.map((day) => (
                    <tr key={day.date}>
                      <td style={td}>{fmtDate(day.date)}</td>
                      <td style={td}><Num value={day.runtime_h} digits={2} reason={day.runtime_h === null ? day.motifs[0] : null} /></td>
                      <td style={td}>{day.runtime_source ? RUNTIME_SOURCE_LABELS[day.runtime_source] : "—"}</td>
                      <td style={{ ...td, fontFamily: "ui-monospace, Menlo, monospace", fontSize: 11.5 }}>
                        {(["DSE", "REDRESSEUR", "DAY_DG_ON", "COMPTEUR_TERRAIN"] as const).map((s) => nf(day.raw[s], 2) ?? "—").join(" / ")}
                      </td>
                      <td style={td}><Num value={day.p_ge_kw} digits={2} /></td>
                      <td style={td}>{day.power_method ? POWER_METHOD_LABELS[day.power_method] : day.power_source ? POWER_SOURCE_LABELS[day.power_source] : "—"}</td>
                      <td style={td}>
                        <Num value={day.charge_pct} digits={1} suffix=" %" />
                        {day.extrapolated && <> <Tag tone={FT.orange}>&lt; 50 % extrapolé</Tag></>}
                      </td>
                      <td style={td}><Num value={day.cph_l_h} digits={2} /></td>
                      <td style={td}><Num value={day.conso_l} digits={1} /></td>
                      <td style={td}>
                        <Tag tone={day.status === "CPH_CALCULE" || day.status === "GE_A_L_ARRET" ? FT.green : FT.slate}>{DAY_STATUS_LABELS[day.status] ?? day.status}</Tag>
                        {day.motif_code && <div style={{ fontSize: 10.5, color: FT.violet, fontFamily: "ui-monospace, Menlo, monospace" }}>{day.motif_code}</div>}
                      </td>
                      <td style={{ ...td, textAlign: "left", whiteSpace: "normal", minWidth: 280, fontSize: 11.5, color: FT.textMid }}>
                        {day.power_trace ? (
                          <details>
                            <summary style={{ cursor: "pointer" }}>{[day.power_detail, ...day.motifs].filter(Boolean).join(" · ") || "Méthodes de puissance tentées"}</summary>
                            <div style={{ marginTop: 6 }}><PowerTrace day={day} /></div>
                          </details>
                        ) : [day.power_detail, ...day.motifs].filter(Boolean).join(" · ") || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

// ─── Préparation des données : ce qui doit être prêt avant de lire les résultats ─

type PrepItem = { key: string; title: string; short: string; ready: boolean; partial?: boolean; pending?: boolean; status: ReactNode; actions?: ReactNode };
type PrepHandlers = { onAbaque: () => void; onReferentiel: () => void; onObservations: () => void };

function prepTone(item: PrepItem) {
  return item.ready ? (item.partial ? FT.orange : FT.green) : item.pending ? FT.orange : FT.red;
}

function prepItems(meta: CphMeta, h: PrepHandlers, suivi = false): PrepItem[] {
  const primary: CSSProperties = { ...btn, background: FT.navy, color: "#fff", borderColor: FT.navy };
  const hasAbaque = meta.curves_total > 0;
  const obs = meta.observations_last_import;
  const sync = meta.facts_last_sync;
  return [
    {
      key: "snowflake", title: "Données Snowflake (heures de marche, puissance)", ready: !!meta.facts_last_date && !meta.facts_stale && !meta.last_sync_failed,
      short: meta.facts_last_date ? `Snowflake jusqu'au ${fmtDate(meta.facts_last_date)}` : "Snowflake : aucune donnée",
      status: meta.facts_last_date
        ? <>Disponibles jusqu'au <strong>{fmtDate(meta.facts_last_date)}</strong> · mise à jour automatique toutes les heures.</>
        : <>Aucune donnée synchronisée{sync ? ` (dernier essai : ${sync.status}${sync.error ? ` — ${sync.error}` : ""})` : " — la synchronisation n'a encore jamais tourné"}.</>,
    },
    {
      key: "abaque", title: "Abaque CPH (courbes des GE)", ready: hasAbaque,
      short: hasAbaque ? `Abaque : ${meta.curves_usable}/${meta.curves_total} courbes` : "Abaque non importé",
      status: hasAbaque
        ? <>{meta.curves_usable}/{meta.curves_total} courbes utilisables · {meta.abaque_file ?? "abaque"}{meta.abaque_imported_at ? `, importé le ${new Date(meta.abaque_imported_at).toLocaleDateString("fr-FR")}` : ""}</>
        : "Non importé : aucun CPH ne peut être calculé.",
      actions: <button type="button" onClick={h.onAbaque} style={hasAbaque ? btn : primary}><FileUp size={13} aria-hidden /> {hasAbaque ? "Mettre à jour" : "Importer l'abaque CPH"}</button>,
    },
    {
      key: "plaques", title: "Correspondances plaque → courbe", ready: meta.mappings_validated > 0, partial: meta.mappings_validated < meta.mappings_total,
      short: `Correspondances : ${meta.mappings_validated}/${meta.mappings_total} actives`,
      status: !hasAbaque ? "Disponible après l'import de l'abaque."
        : <>
            <strong>{meta.mappings_validated}</strong>/{meta.mappings_total} types de GE avec une courbe appliquée
            ({meta.mappings_by_status?.AUTO_VALIDE_COMPATIBLE ?? 0} auto, {meta.mappings_by_status?.VALIDE_MANUELLEMENT ?? 0} manuelles).
            À traiter : {meta.mappings_by_status?.A_VALIDER ?? 0} à valider, {meta.mappings_by_status?.MODELE_AMBIGU ?? 0} ambiguës, {meta.mappings_by_status?.COURBE_CPH_MANQUANTE ?? 0} sans courbe.
          </>,
      actions: <button type="button" onClick={h.onReferentiel} disabled={!hasAbaque} style={{ ...(hasAbaque && meta.mappings_validated === 0 ? primary : btn), opacity: hasAbaque ? 1 : 0.5, cursor: hasAbaque ? "pointer" : "not-allowed" }}><BookOpen size={13} aria-hidden /> Traiter les exceptions</button>,
    },
    {
      key: "obs", title: "Relevés de stock (fichier d'observation)", ready: suivi || !!obs,
      short: suivi ? "Relevés : Suivi Conso Fuel" : obs ? `Relevés : ${obs.file_name}` : "Aucun relevé de stock",
      status: suivi ? <>Les stocks viennent de <strong>Suivi Conso Fuel</strong> : aucun fichier à importer. L'import ne sert que si cet écran est indisponible.</> : obs
        ? <>{obs.file_name} · {obs.rows_imported} ligne(s){obs.rows_rejected ? `, ${obs.rows_rejected} rejetée(s)` : ""} · {new Date(obs.at).toLocaleDateString("fr-FR")}</>
        : "Aucun relevé importé : pas de comparaison avec le stock.",
      actions: <>
        <button type="button" onClick={h.onObservations} style={obs || suivi ? btn : primary}><FileUp size={13} aria-hidden /> Importer les relevés</button>
        <button type="button" onClick={downloadObservationTemplate} style={btn}><Download size={13} aria-hidden /> Modèle</button>
      </>,
    },
    {
      key: "enoc", title: "Livraisons ENOC", ready: suivi || meta.enoc_deliveries_connected, pending: true,
      short: suivi ? "Livraisons : Suivi Conso Fuel" : meta.enoc_deliveries_connected ? "Livraisons ENOC raccordées" : "Livraisons ENOC à contrôler",
      status: suivi ? <>Lues par <strong>Suivi Conso Fuel</strong> à la date de chaque livraison.</> : meta.enoc_deliveries_connected
        ? "Raccordées : les rapprochements peuvent conclure."
        : <>Non raccordées : les rapprochements restent <strong>« à contrôler »</strong> (aucun verdict OK / À justifier / À investiguer).</>,
    },
  ];
}

function PrepIcon({ item, size = 15 }: { item: PrepItem; size?: number }) {
  const Icon = item.ready && !item.partial ? CheckCircle2 : item.ready || item.pending ? AlertTriangle : XCircle;
  return <Icon size={size} color={prepTone(item)} aria-hidden style={{ flexShrink: 0 }} />;
}

function PrepTile({ item }: { item: PrepItem }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, border: `1px solid ${FT.border}`, borderTop: `3px solid ${prepTone(item)}`, borderRadius: 10, padding: "10px 12px", background: FT.card, minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
        <PrepIcon item={item} />
        <h4 style={{ margin: 0, fontSize: 12.5, fontWeight: 800, color: FT.text }}>{item.title}</h4>
      </div>
      <div style={{ fontSize: 11.5, color: FT.textMid, flex: 1, overflowWrap: "anywhere" }}>{item.status}</div>
      {item.actions && <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{item.actions}</div>}
    </div>
  );
}

function PreparationModal({ meta, handlers, suivi, onClose }: { meta: CphMeta; handlers: PrepHandlers; suivi?: boolean; onClose: () => void }) {
  const items = prepItems(meta, handlers, suivi);
  const group = (title: string, list: PrepItem[]) => (
    <div>
      <div style={{ fontSize: 10.5, fontWeight: 800, color: FT.textSub, textTransform: "uppercase", letterSpacing: ".05em", marginBottom: 6 }}>{title}</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 8 }}>
        {list.map((i) => <PrepTile key={i.key} item={i} />)}
      </div>
    </div>
  );
  return (
    <Modal title={`Préparation des données — ${items.filter((i) => i.ready).length}/${items.length} prêtes`} onClose={onClose} maxWidth={900}>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {group("Pour calculer la consommation théorique", items.slice(0, 3))}
        {group("Pour comparer avec le stock", items.slice(3))}
      </div>
    </Modal>
  );
}

// ─── Comment le contrôle est calculé ─────────────────────────────────────────

function FBox({ title, sub, tone }: { title: string; sub: string; tone: string }) {
  return (
    <div style={{ border: `1px solid ${tone}40`, background: `${tone}0d`, borderRadius: 9, padding: "7px 10px", minWidth: 150, flex: "1 1 150px" }}>
      <div style={{ fontSize: 12.5, fontWeight: 800, color: tone }}>{title}</div>
      <div style={{ fontSize: 11, color: FT.textMid }}>{sub}</div>
    </div>
  );
}

const op: CSSProperties = { fontSize: 18, fontWeight: 800, color: FT.textSub, padding: "0 2px" };

function HowItWorksModal({ onClose, ruleVersion, suivi }: { onClose: () => void; ruleVersion?: string; suivi?: boolean }) {
  const { unique, analyse } = useContext(RegleCph);
  return (
    <Modal title="Comment le contrôle est-il calculé ?" onClose={onClose} maxWidth={860}>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {suivi && <div style={{ fontSize: 12.5, color: FT.text, background: FT.blueL, border: `1px solid ${FT.border}`, borderRadius: 8, padding: "8px 12px" }}>
          La conso réelle, la conso attendue, les heures de marche et le CPH sont ceux de <strong>Suivi Conso Fuel</strong> sur la même période : les deux écrans donnent les mêmes chiffres.
          Seul le signe de l'écart change : ici conso réelle − conso attendue.
        </div>}
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <FBox title="Heures de marche GE" sub={suivi ? "retenues par Suivi Conso Fuel" : "DSE en priorité, sinon sources de secours contrôlées"} tone={FT.blue} />
          <span style={op} aria-label="multiplié par">×</span>
          <FBox title="CPH (L/h)" sub={suivi ? "retenu par Suivi Conso Fuel" : "courbe du GE (abaque) à la charge observée"} tone={FT.violet} />
          <span style={op} aria-label="égal">=</span>
          <FBox title={suivi ? "Conso attendue (L)" : "Conso théorique (L)"} sub={suivi ? "ce que le GE aurait dû consommer sur la période" : "ce que le GE aurait dû consommer, jour par jour"} tone={FT.cyan} />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <FBox title={suivi ? "Conso réelle (L)" : "Conso stock (L)"} sub="stock initial + livraisons ± mouvements − stock final" tone={FT.slate} />
          <span style={op} aria-label="moins">−</span>
          <FBox title={suivi ? "Conso attendue (L)" : "Conso théorique (L)"} sub="calculée ci-dessus" tone={FT.cyan} />
          <span style={op} aria-label="égal">=</span>
          <FBox title="Écart (L)" sub="positif : plus de gasoil sorti du stock que prévu" tone={FT.orange} />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <FBox title={suivi ? "Conso réelle (L)" : "Conso stock (L)"} sub="sur les sites qui ont un verdict" tone={FT.slate} />
          <span style={op} aria-label="divisé par">÷</span>
          <FBox title="Heures de marche GE" sub="sur la même période" tone={FT.blue} />
          <span style={op} aria-label="égal">=</span>
          <FBox title="CPH réel (L/h)" sub="à lire à côté du CPH attendu ; il ne change aucun verdict" tone={FT.violet} />
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", fontSize: 11.5, color: FT.textMid }}>
          {unique ? <>Verdict : statut des bilans terrain du mois, le même que Suivi Conso Fuel · <StatutBadge statut="CERTIFIE" /> écart ≤ max(50 L ; 5 % de la théorique) entre deux relevés réels · <StatutBadge statut="NON_CERTIFIE" /> au-delà · sans relevé de fin, ou avec une borne ou une livraison estimée : données incomplètes.</>
            : <>{analyse ? "Lecture de l'écart, pour information" : "Verdict (règle unique du module Fuel)"} : <StatutBadge statut="CERTIFIE" /> écart ≤ max(50 L ; 5 % de la théorique){analyse && suivi ? "" : " et, sous 100 L de théorique, stock / théorique entre 0,5 et 1,5"} · <StatutBadge statut="NON_CERTIFIE" /> sinon.
              {analyse ? " La certification se fait sur un mois entier." : " L'ancien verdict (max(100 L ; 10 %) / max(200 L ; 20 %)) reste affiché dans le détail pendant un mois."}</>}
        </div>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 11.5, color: FT.textMid, display: "grid", gap: 3 }}>
          <li><strong>Consomme trop</strong> : écart au-dessus du seuil, le GE a pris plus de gasoil que prévu.</li>
          <li><strong>Consomme moins que prévu</strong> : écart en dessous du seuil, souvent une livraison ou un relevé à vérifier.</li>
          <li><strong>Bilan à qualifier</strong> : l'écart du mois est dans le seuil, mais le bilan terrain n'est pas certifié.</li>
          <li><strong>Conforme</strong> : le site a un verdict favorable. <strong>Sans contrôle</strong> : une donnée manque, il n'y a pas de verdict.</li>
        </ul>
        <div style={{ fontSize: 11.5, color: FT.textMid }}>
          Une donnée absente reste « — » : elle n'est jamais remplacée par 0{suivi ? <>. Une conso seulement estimée ne donne aucun verdict. Le CPH de l'<strong>abaque</strong> (courbe du GE à la charge observée, jour par jour) reste affiché à côté, pour information.</>
            : <> ni estimée. La consommation théorique n'est affichée que si <strong>tous</strong> les jours de la période sont calculés.</>}
          {ruleVersion && <> Règle {ruleVersion}.</>}
        </div>
      </div>
    </Modal>
  );
}

// ─── Blocages : pourquoi des sites n'ont pas de verdict ─────────────────────

type CibleAction = "referentiel" | "abaque" | "observations" | "conso";
const VOIR_CONSO = { label: "Voir Suivi Conso Fuel", target: "conso" as const };
/** Les chiffres viennent de Suivi Conso Fuel : c'est là qu'une donnée manquante se voit ; un import de relevés n'y changerait rien. */
const actionDe = (code: string, suivi: boolean): { label: string; target: CibleAction } | undefined => (suivi ? VOIR_CONSO : BLOCAGE_ACTIONS[code]);
const BLOCAGE_ACTIONS: Record<string, { label: string; target: CibleAction }> = {
  MAPPAGE_NON_VALIDE: { label: "Valider la correspondance", target: "referentiel" },
  MAPPAGE_AMBIGU: { label: "Choisir la courbe", target: "referentiel" },
  COURBE_CPH_MANQUANTE: { label: "Compléter l'abaque", target: "abaque" },
  OBSERVATION_ABSENTE: { label: "Importer les relevés", target: "observations" },
  OBSERVATION_INCOMPLETE: { label: "Corriger les relevés", target: "observations" },
  NON_CERTIFIABLE: { label: "Compléter les relevés", target: "observations" },
};

function BlocagesModal({ s, active, onSelect, onAction, onClose, activeDiag, onDiag, suivi = false }: {
  suivi?: boolean;
  s: CphSynthesis; active?: string; onSelect: (code: string) => void; activeDiag?: string; onDiag: (code: string) => void;
  onAction: (target: CibleAction) => void; onClose: () => void;
}) {
  const list = s.blocages ?? [];
  const max = Math.max(1, ...list.map((b) => b.sites));
  const section = (etape: "cph" | "rapprochement", title: string) => {
    const items = list.filter((b) => b.etape === etape);
    if (items.length === 0) return null;
    return (
      <div>
        <div style={{ fontSize: 11, fontWeight: 800, color: FT.textSub, textTransform: "uppercase", letterSpacing: ".05em", margin: "10px 0 6px" }}>{title}</div>
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
          {items.map((b) => {
            const isActive = active === b.code;
            const action = suivi ? undefined : BLOCAGE_ACTIONS[b.code];
            return (
              <li key={b.code} style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => { onSelect(isActive ? "" : b.code); onClose(); }}
                  title="Afficher ces sites dans le tableau"
                  style={{ flex: "1 1 260px", minWidth: 0, textAlign: "left", cursor: "pointer", border: `1px solid ${isActive ? FT.blue : FT.border}`, background: isActive ? FT.blueL : FT.card, borderRadius: 8, padding: "7px 10px" }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12.5, fontWeight: 700, color: FT.text }}>
                    <span>{b.label}</span>
                    <span style={{ fontWeight: 800 }}>{b.sites.toLocaleString("fr-FR")} site{b.sites > 1 ? "s" : ""}</span>
                  </div>
                  <div aria-hidden style={{ height: 5, borderRadius: 3, background: FT.slateL, marginTop: 5, overflow: "hidden" }}>
                    <div style={{ width: `${(100 * b.sites) / max}%`, height: "100%", background: etape === "cph" ? FT.violet : FT.orange }} />
                  </div>
                </button>
                {action && (
                  <button type="button" onClick={() => { onClose(); onAction(action.target); }} style={{ ...btn, padding: "6px 10px", fontSize: 11.5 }}>
                    {action.label} <ChevronRight size={12} aria-hidden />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    );
  };
  return (
    <Modal title="Pourquoi des sites sans contrôle ?" onClose={onClose} maxWidth={960}>
      <div style={{ fontSize: 12.5, color: FT.textMid }}>
        Sans contrôle = sans verdict : une donnée manque pour comparer. Voici le premier point bloquant de chaque site, dans l'ordre du calcul. Cliquez sur une ligne pour afficher ces sites dans le tableau.
        {suivi && <div style={{ marginTop: 6 }}>Les données viennent de Suivi Conso Fuel : ce qui manque se corrige là. <button type="button" style={{ ...linkBtn, color: FT.blue }} onClick={() => { onClose(); onAction("conso"); }}>{VOIR_CONSO.label}</button></div>}
      </div>
      {list.length === 0 ? (
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12, fontSize: 12.5, color: FT.green }}>
          <CheckCircle2 size={16} aria-hidden /> {s.sites > 0 ? "Aucun blocage : tous les sites ont un verdict." : "Aucun site sur ce périmètre."}
        </div>
      ) : (
        <>
          {section("cph", "Calcul de la consommation théorique")}
          {section("rapprochement", "Comparaison avec le stock")}
        </>
      )}
      <div style={{ fontSize: 11, fontWeight: 800, color: FT.textSub, textTransform: "uppercase", letterSpacing: ".05em", margin: "16px 0 6px" }}>
        {suivi ? "Contrôle par l'abaque : ce qui bloque la courbe du GE (chaque méthode échouée compte)" : "Synthèse détaillée des blocages (chaque méthode échouée compte)"}
      </div>
      <BlocageDiagnostic items={s.diagnostic_blocages} active={activeDiag} onSelect={(code) => { onDiag(code ?? ""); onClose(); }} />
    </Modal>
  );
}

// ─── Import du fichier d'observation ─────────────────────────────────────────

const OBSERVATION_COLUMNS = ["country", "site_id", "site_name", "observation_start", "observation_end", "opening_fuel_l", "closing_fuel_l", "fuel_deliveries_l", "fuel_transfer_in_l", "fuel_transfer_out_l", "fuel_theft_l", "fuel_drain_l", "observation_status", "comment", "justificatif"];

function downloadObservationTemplate() {
  downloadBlob(new Blob([`\ufeff${OBSERVATION_COLUMNS.join(";")}\r\n`], { type: "text/csv;charset=utf-8" }), "modele_observation_stock.csv");
}

const linkBtn: CSSProperties = { border: "none", background: "transparent", color: FT.blue, fontWeight: 800, textDecoration: "underline", cursor: "pointer", padding: 0, fontSize: "inherit" };

function ObservationImportModal({ onClose, onImported, onOpenAbaque }: { onClose: () => void; onImported: () => void; onOpenAbaque: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<CphObservationImportResult | null>(null);
  const mut = useMutation({
    mutationFn: (f: File) => importCphObservations(f),
    onSuccess: (r) => { setResult(r); onImported(); },
  });
  const inputId = useId();
  const looksLikeAbaque = !!file && /abaque/i.test(file.name);
  const errorText = mut.isError ? apiError(mut.error) : null;
  return (
    <Modal title="Importer les observations stock (inventaires de cuve)" onClose={onClose} maxWidth={680}>
      <p style={{ fontSize: 12.5, color: FT.textMid, marginTop: 0 }}>
        Relevés de cuve par site et par période (stock initial / final, livraisons, transferts, vols, vidanges) servant au rapprochement.
        Une cellule vide reste vide (jamais 0) ; une valeur illisible rejette la ligne.
      </p>
      <div role="note" style={{ fontSize: 12, padding: "8px 11px", borderRadius: 8, background: FT.blueL, color: FT.navy, marginBottom: 12 }}>
        Vous voulez charger l'abaque <code>ABAQUE_CPH_GE_PRP_50HZ.xlsx</code> (courbes CPH) ?{" "}
        <button type="button" onClick={onOpenAbaque} style={linkBtn}>Utilisez « Importer l'abaque CPH »</button>.
      </div>
      <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 5 }}>Colonnes attendues en 1<sup>re</sup> ligne (.xlsx ou .csv)</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 8 }}>
        {OBSERVATION_COLUMNS.map((c) => <code key={c} style={{ fontSize: 11, background: FT.slateL, border: `1px solid ${FT.border}`, borderRadius: 5, padding: "1px 5px" }}>{c}</code>)}
      </div>
      <button type="button" onClick={downloadObservationTemplate} style={{ ...btn, marginBottom: 14 }}><Download size={13} color={FT.blue} /> Télécharger le modèle (.csv)</button>
      <label htmlFor={inputId} style={{ display: "block", fontSize: 12, fontWeight: 800 }}>Fichier d'observation</label>
      <input id={inputId} type="file" accept=".xlsx,.csv" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setResult(null); mut.reset(); }} style={{ display: "block", margin: "6px 0 10px" }} />
      {looksLikeAbaque && (
        <div role="alert" style={{ fontSize: 12.5, color: FT.orange, background: FT.orangeL, padding: "8px 11px", borderRadius: 8, marginBottom: 10 }}>
          « {file?.name} » ressemble à l'abaque CPH, pas à un fichier d'observation.{" "}
          <button type="button" onClick={onOpenAbaque} style={{ ...linkBtn, color: FT.orange }}>Importer ce fichier comme abaque</button>
        </div>
      )}
      <button type="button" disabled={!file || mut.isPending} onClick={() => file && mut.mutate(file)} style={{ ...btn, background: FT.navy, color: "#fff", opacity: !file || mut.isPending ? 0.5 : 1 }}>
        <FileUp size={13} /> {mut.isPending ? "Import…" : "Importer les observations"}
      </button>
      {errorText && (
        <div role="alert" style={{ color: FT.red, fontSize: 12.5, marginTop: 10 }}>
          {errorText}
          {/abaque/i.test(errorText) && <> <button type="button" onClick={onOpenAbaque} style={{ ...linkBtn, color: FT.red }}>Ouvrir l'import de l'abaque</button></>}
          {/modèle|Colonnes manquantes/i.test(errorText) && <> <button type="button" onClick={downloadObservationTemplate} style={{ ...linkBtn, color: FT.red }}>Télécharger le modèle</button></>}
        </div>
      )}
      {result && (
        <div role="status" style={{ marginTop: 12, fontSize: 12.5 }}>
          <strong>{result.rows_imported}</strong> ligne(s) importée(s), <strong>{result.rows_rejected}</strong> rejetée(s) sur {result.rows_total} — règle {result.rule_version}.
          {result.errors.length > 0 && (
            <ul style={{ fontSize: 11.5, color: FT.red, paddingLeft: 18 }}>
              {result.errors.map((e) => <li key={`${e.line}-${e.error}`}>Ligne {e.line} ({e.site_id ?? "site ?"}) : {e.error}</li>)}
            </ul>
          )}
        </div>
      )}
    </Modal>
  );
}

// ─── Référentiel : courbes et mappages (validation métier) ──────────────────

function MappingRow({ m, canValidate, onChanged }: { m: CphReferentielMapping; canValidate: boolean; onChanged: () => void }) {
  const [curveId, setCurveId] = useState(m.validated_curve_id ?? m.candidates[0]?.curve_id ?? "");
  const [comment, setComment] = useState("");
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const validate = useMutation({ mutationFn: () => validateCphMapping(m.id, curveId, comment), onSuccess: () => { setError(null); setEditing(false); setComment(""); onChanged(); }, onError: (e) => setError(apiError(e)) });
  const unvalidate = useMutation({ mutationFn: () => unvalidateCphMapping(m.id, comment), onSuccess: () => { setComment(""); onChanged(); }, onError: (e) => setError(apiError(e)) });
  const [showHistory, setShowHistory] = useState(false);
  const applied = m.candidates.find((c) => c.curve_id === m.validated_curve_id);
  const showForm = canValidate && m.candidates.length > 0 && (editing || !m.validated_curve_id);
  return (
    <tr>
      <td style={{ ...td, textAlign: "left" }}><strong>{m.inventory_label}</strong></td>
      <td style={td}>{nf(m.inventory_kva, 0) ?? "—"}</td>
      <td style={td}>{m.site_count ?? "—"}</td>
      <td style={{ ...td, textAlign: "left", whiteSpace: "normal", minWidth: 250 }}>
        <span style={{ display: "inline-flex", gap: 5, alignItems: "center" }}>
          <MatchBadge statut={m.match_status} />
          {m.match_score !== null && m.match_score !== undefined && <span style={{ fontSize: 10.5, color: FT.textSub }}>score {m.match_score} %</span>}
        </span>
        <div style={{ fontSize: 10.5, color: FT.textSub, marginTop: 2 }}>
          {m.match_method || "—"}{m.matched_at ? ` · ${new Date(m.matched_at).toLocaleDateString("fr-FR")}` : ""}{m.validated_by ? ` · ${m.validated_by}` : ""}
        </div>
        {(m.match_reasons ?? []).length > 0 && (
          <ul style={{ margin: "3px 0 0", paddingLeft: 16, fontSize: 11, color: FT.textMid }}>
            {(m.match_reasons ?? []).slice(0, 4).map((r) => <li key={r}>{r}</li>)}
          </ul>
        )}
        {(m.history ?? []).length > 0 && (
          <div style={{ marginTop: 4 }}>
            <button type="button" aria-expanded={showHistory} onClick={() => setShowHistory((v) => !v)} style={{ border: "none", background: "transparent", color: FT.blue, fontSize: 11, fontWeight: 800, cursor: "pointer", padding: 0 }}>
              {showHistory ? "Masquer l'historique" : `Historique (${m.history!.length})`}
            </button>
            {showHistory && (
              <ol style={{ margin: "4px 0 0", paddingLeft: 16, fontSize: 10.5, color: FT.textMid }}>
                {m.history!.map((h, i) => (
                  <li key={`${h.changed_at}-${i}`} style={{ marginBottom: 3 }}>
                    <strong>{new Date(h.changed_at).toLocaleString("fr-FR")}</strong> · {h.old_status || "∅"} → {h.new_status}
                    {(h.old_curve_id || h.new_curve_id) && ` · courbe ${h.old_curve_id || "∅"} → ${h.new_curve_id || "∅"}`}
                    {h.score !== null && ` · score ${h.score} %`} · {h.changed_by ?? "automatique"}
                    <div style={{ color: FT.textSub }}>{h.rule}{h.comment ? ` — ${h.comment}` : ""}</div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </td>
      <td style={{ ...td, textAlign: "left", whiteSpace: "normal", minWidth: 220 }}>
        {m.candidates.length === 0 ? <span style={{ fontSize: 11.5, color: FT.textSub }}>Aucune courbe dans l'abaque</span> : m.candidates.map((c) => (
          <div key={c.curve_id} style={{ fontSize: 11.5, marginBottom: 2 }}>
            <strong style={{ fontWeight: c.curve_id === m.validated_curve_id ? 800 : 500 }}>{c.curve_id}</strong> {c.manufacturer} {c.model} ({nf(c.prp_kva, 0)} kVA / {nf(c.prp_kw, 1)} kW){" "}
            <CurveStatusBadge status={c.status} />
          </div>
        ))}
      </td>
      <td style={{ ...td, textAlign: "left", whiteSpace: "normal", minWidth: 260 }}>
        {applied && !editing && (
          <div style={{ fontSize: 11.5 }}>
            Courbe appliquée : <strong>{applied.curve_id}</strong> <CurveStatusBadge status={applied.status} />
            {m.validation_comment && <div style={{ color: FT.textSub }}>{m.validation_comment}</div>}
            {canValidate && (
              <div style={{ display: "flex", gap: 4, marginTop: 4, flexWrap: "wrap" }}>
                <button type="button" onClick={() => setEditing(true)} style={{ ...btn, padding: "3px 8px" }}>Corriger</button>
                <button type="button" onClick={() => unvalidate.mutate()} style={{ ...btn, padding: "3px 8px", color: FT.red }} title="Statut REJETE : l'automatique ne le réactivera plus ; une validation manuelle reste possible">Rejeter</button>
              </div>
            )}
          </div>
        )}
        {showForm && (
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <select aria-label={`Courbe pour ${m.inventory_label}`} value={curveId} onChange={(e) => setCurveId(e.target.value)} style={{ ...control, padding: "4px 8px" }}>
              {m.candidates.map((c) => <option key={c.curve_id} value={c.curve_id}>{c.curve_id} — {c.manufacturer} {c.model} ({curveSourceCode(c.status)})</option>)}
            </select>
            <input aria-label={`Commentaire de validation pour ${m.inventory_label}`} placeholder="Référence plaque signalétique…" value={comment} onChange={(e) => setComment(e.target.value)} style={{ ...control, padding: "4px 8px" }} />
            <span style={{ display: "flex", gap: 4 }}>
              <button type="button" disabled={!comment.trim() || validate.isPending} onClick={() => validate.mutate()} style={{ ...btn, padding: "4px 8px", opacity: !comment.trim() ? 0.5 : 1 }}>Valider manuellement</button>
              {editing && <button type="button" onClick={() => setEditing(false)} style={{ ...btn, padding: "4px 8px" }}>Annuler</button>}
            </span>
          </div>
        )}
        {!applied && !showForm && <span style={{ fontSize: 11.5, color: FT.textSub }}>{m.candidates.length === 0 ? "Compléter l'abaque" : "Validation réservée admin / manager"}</span>}
        {error && <div role="alert" style={{ color: FT.red, fontSize: 11.5 }}>{error}</div>}
      </td>
    </tr>
  );
}

function AbaqueImport({ onImported }: { onImported: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<CphAbaqueImportResult | null>(null);
  const inputId = useId();
  const mut = useMutation({
    mutationFn: (f: File) => importCphAbaque(f),
    onSuccess: (r) => { setResult(r); onImported(); },
  });
  return (
    <div style={{ border: `1px solid ${FT.border}`, borderRadius: 9, padding: 12 }}>
      <label htmlFor={inputId} style={{ fontSize: 12.5, fontWeight: 800 }}>Importer / mettre à jour l'abaque (ABAQUE_CPH_GE_PRP_50HZ.xlsx)</label>
      <div style={{ fontSize: 11.5, color: FT.textSub, margin: "3px 0 8px" }}>
        Feuilles « Abaque CPH » et « Mappage inventaire ». Après l'import, les correspondances fiables sont activées automatiquement (AUTO_VALIDE_COMPATIBLE) ; les corrections manuelles déjà saisies sont conservées.
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <input id={inputId} type="file" accept=".xlsx,.xlsm" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setResult(null); }} />
        <button type="button" disabled={!file || mut.isPending} onClick={() => file && mut.mutate(file)} style={{ ...btn, background: FT.navy, color: "#fff", opacity: !file || mut.isPending ? 0.5 : 1 }}>
          <FileUp size={13} /> {mut.isPending ? "Import…" : "Importer l'abaque"}
        </button>
      </div>
      {mut.isError && <div role="alert" style={{ color: FT.red, fontSize: 12, marginTop: 8 }}>{apiError(mut.error)}</div>}
      {result && (
        <div role="status" style={{ fontSize: 12, marginTop: 8 }}>
          {result.curves} courbes ({Object.entries(result.status_counts).map(([k, v]) => `${k} : ${v}`).join(", ")}) et {result.mappings} mappages importés depuis {result.file_name}.
          {result.warnings.length > 0 && <div style={{ color: FT.orange }}>Avertissements : {result.warnings.join(" · ")}</div>}
          {result.validations_reset.length > 0 && <div style={{ color: FT.orange }}>Validations annulées (courbe plus candidate) : {result.validations_reset.join(", ")}</div>}
        </div>
      )}
    </div>
  );
}

function AbaqueImportModal({ onClose, canValidate, onOpenReferentiel }: { onClose: () => void; canValidate: boolean; onOpenReferentiel: () => void }) {
  const qc = useQueryClient();
  const [done, setDone] = useState(false);
  const refresh = () => { setDone(true); qc.invalidateQueries({ queryKey: ["cph-referentiel"] }); qc.invalidateQueries({ queryKey: ["cph-period"] }); };
  return (
    <Modal title="Importer l'abaque CPH (courbes PRP 50 Hz)" onClose={onClose} maxWidth={640}>
      <p style={{ fontSize: 12.5, color: FT.textMid, marginTop: 0 }}>
        Fichier de référence des courbes de consommation des GE (<code>ABAQUE_CPH_GE_PRP_50HZ.xlsx</code>). Après l'import, les correspondances
        fiables sont activées automatiquement ; les exceptions (à valider, ambiguës, sans courbe) se traitent dans le référentiel.
      </p>
      {canValidate ? <AbaqueImport onImported={refresh} /> : (
        <div role="note" style={{ fontSize: 12.5, color: FT.orange, background: FT.orangeL, padding: "8px 11px", borderRadius: 8 }}>
          Import réservé aux rôles admin et manager : demandez-leur de charger l'abaque.
        </div>
      )}
      {done && (
        <button type="button" onClick={onOpenReferentiel} style={{ ...btn, marginTop: 12 }}>
          <BookOpen size={13} color={FT.blue} /> Étape suivante : voir les correspondances et les exceptions
        </button>
      )}
    </Modal>
  );
}

function ReferentielModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["cph-referentiel"], queryFn: getCphReferentiel });
  const [filter, setFilter] = useState("");
  const [approveTarget, setApproveTarget] = useState<string | null>(null);
  const [approveComment, setApproveComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("");
  const refresh = () => { qc.invalidateQueries({ queryKey: ["cph-referentiel"] }); qc.invalidateQueries({ queryKey: ["cph-period"] }); };
  const rerun = useMutation({ mutationFn: () => autoMatchCphMappings(false), onSuccess: () => { setError(null); refresh(); }, onError: (e) => setError(apiError(e)) });
  const approve = useMutation({ mutationFn: () => approveCphCurve(approveTarget!, approveComment), onSuccess: () => { setApproveTarget(null); setApproveComment(""); setError(null); refresh(); }, onError: (e) => setError(apiError(e)) });
  const revoke = useMutation({ mutationFn: (id: string) => revokeCphCurve(id), onSuccess: refresh, onError: (e) => setError(apiError(e)) });
  const data = q.data;
  const mappings = (data?.mappings ?? []).filter((m) => (!filter || m.inventory_label.toLowerCase().includes(filter.toLowerCase())) && (!statusFilter || m.match_status === statusFilter));
  const byStatus = (data?.mappings ?? []).reduce<Record<string, number>>((acc, m) => { const k = m.match_status ?? "A_VALIDER"; acc[k] = (acc[k] ?? 0) + 1; return acc; }, {});
  const nonConstructor = (data?.curves ?? []).filter((c) => c.status !== "VALIDÉ_CONSTRUCTEUR" && (!filter || `${c.curve_id} ${c.manufacturer} ${c.model}`.toLowerCase().includes(filter.toLowerCase())));
  return (
    <Modal title="Référentiel courbes CPH PRP 50 Hz — correspondances plaque → courbe" onClose={onClose} maxWidth={1180}>
      {q.isLoading && <Skeleton h={300} />}
      {data && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ fontSize: 12.5, color: FT.textMid }}>
            Les correspondances fiables sont activées automatiquement (<strong>AUTO_VALIDE_COMPATIBLE</strong> : candidat unique, score ≥ 70 %, sans contradiction de modèle, marque, puissance ou fréquence).
            Les exceptions restent à traiter ici ; une correction manuelle (<strong>VALIDE_MANUELLEMENT</strong>) prime toujours sur l'automatique.
            Le statut d'origine de la courbe (VALIDE_CONSTRUCTEUR, HISTORIQUE_A_VALIDER, ARCHIVE, DISTRIBUTEUR) est affiché à part et n'est jamais modifié par un mapping.
            Tolérance puissance : 15 % entre le kVA inventaire et le kVA de la courbe (configurable). Rejet : statut REJETE, jamais réactivé automatiquement ; chaque changement est historisé.
            {!data.can_validate && " Import de l'abaque et corrections réservés aux rôles admin et manager."}
          </div>
          {data.can_validate && <AbaqueImport onImported={refresh} />}
          {data.curves.length === 0 && (
            <div role="note" style={{ color: FT.red, fontSize: 12.5 }}>
              Aucune courbe en base : l'abaque n'a pas encore été importé{data.can_validate ? " — utilisez l'import ci-dessus." : " — demandez à un admin ou manager de l'importer."}
            </div>
          )}
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 7, ...control, maxWidth: 320, flex: "1 1 220px" }}>
              <Search size={14} color={FT.textSub} aria-hidden />
              <input aria-label="Filtrer le référentiel" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Libellé, modèle ou ID courbe…" style={{ border: "none", outline: "none", background: "transparent", flex: 1, fontSize: 12.5, minWidth: 0 }} />
            </div>
            <select aria-label="Statut de correspondance" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ ...control, cursor: "pointer" }}>
              <option value="">Correspondance : toutes ({data.mappings.length})</option>
              {Object.entries(byStatus).map(([k, n]) => <option key={k} value={k}>{k} ({n})</option>)}
            </select>
            {data.can_validate && (
              <button type="button" onClick={() => rerun.mutate()} disabled={rerun.isPending} style={btn} title="Réévalue les mappages non traités par un humain">
                {rerun.isPending ? "Correspondance en cours…" : "Relancer la correspondance automatique"}
              </button>
            )}
          </div>
          {error && <div role="alert" style={{ color: FT.red, fontSize: 12.5 }}>{error}</div>}
          <div style={{ overflow: "auto", maxHeight: 380, border: `1px solid ${FT.border}`, borderRadius: 9 }}>
            <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 1000 }}>
              <thead>
                <tr>
                  <th scope="col" style={{ ...th, textAlign: "left" }}>Libellé inventaire</th><th scope="col" style={th}>kVA</th><th scope="col" style={th}>Sites</th>
                  <th scope="col" style={{ ...th, textAlign: "left" }}>Correspondance (score, méthode, motifs)</th><th scope="col" style={{ ...th, textAlign: "left" }}>Courbes candidates (qualité)</th><th scope="col" style={{ ...th, textAlign: "left" }}>Courbe appliquée / correction</th>
                </tr>
              </thead>
              <tbody>
                {mappings.map((m) => <MappingRow key={m.id} m={m} canValidate={data.can_validate} onChanged={refresh} />)}
              </tbody>
            </table>
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: 12.5, marginBottom: 6 }}>Courbes non constructeur ({nonConstructor.length}) — vérification métier (information de qualité, sans effet sur le calcul)</div>
            <div style={{ overflow: "auto", maxHeight: 260, border: `1px solid ${FT.border}`, borderRadius: 9 }}>
              <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 900 }}>
                <thead>
                  <tr>
                    <th scope="col" style={th}>ID</th><th scope="col" style={{ ...th, textAlign: "left" }}>Modèle</th><th scope="col" style={th}>PRP</th>
                    <th scope="col" style={th}>50 / 75 / 100 % (L/h)</th><th scope="col" style={th}>Statut</th><th scope="col" style={{ ...th, textAlign: "left" }}>Vérification</th>
                  </tr>
                </thead>
                <tbody>
                  {nonConstructor.map((c) => (
                    <tr key={c.curve_id}>
                      <td style={td}>{c.curve_id}</td>
                      <td style={{ ...td, textAlign: "left" }}>{c.manufacturer} {c.model} {c.variant}</td>
                      <td style={td}>{nf(c.prp_kva, 0)} kVA / {nf(c.prp_kw, 1)} kW · cos φ {nf(c.power_factor, 2) ?? "—"}</td>
                      <td style={td}>{nf(c.conso_50_l_h, 1)} / {nf(c.conso_75_l_h, 1)} / {nf(c.conso_100_l_h, 1)}</td>
                      <td style={td}><CurveStatusBadge status={c.status} /></td>
                      <td style={{ ...td, textAlign: "left" }}>
                        {c.business_approved ? (
                          <span style={{ fontSize: 11.5 }}>
                            <Tag tone={FT.green}>Vérifiée</Tag> par {c.business_approved_by ?? "—"}
                            {data.can_validate && <button type="button" onClick={() => revoke.mutate(c.curve_id)} style={{ ...btn, padding: "3px 8px", marginLeft: 6 }}>Retirer</button>}
                          </span>
                        ) : data.can_validate ? (
                          approveTarget === c.curve_id ? (
                            <span style={{ display: "inline-flex", gap: 4 }}>
                              <input aria-label={`Justification de vérification ${c.curve_id}`} autoFocus value={approveComment} onChange={(e) => setApproveComment(e.target.value)} placeholder="Justification métier…" style={{ ...control, padding: "3px 8px" }} />
                              <button type="button" disabled={!approveComment.trim()} onClick={() => approve.mutate()} style={{ ...btn, padding: "3px 8px" }}>Confirmer</button>
                              <button type="button" onClick={() => setApproveTarget(null)} style={{ ...btn, padding: "3px 8px" }}>Annuler</button>
                            </span>
                          ) : (
                            <button type="button" onClick={() => { setApproveTarget(c.curve_id); setApproveComment(""); }} style={{ ...btn, padding: "3px 8px" }}>Marquer vérifiée…</button>
                          )
                        ) : "Non vérifiée"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

// ─── Tableaux ────────────────────────────────────────────────────────────────

// Même tableau que Suivi Conso Fuel : bandeau de groupes coloré, titres bleu nuit, contenu centré, petit espace entre les groupes.
type Groupe = [string, number, string];
const GROUPES_SIMPLE: Groupe[] = [["Site et résultat", 2, FT.navy], ["Consommation", 3, "#1A56C4"], ["Marche du GE et CPH", 3, "#6D28D9"], ["Que faire", 1, "#475569"]];
const GROUPES_COMPLET: Groupe[] = [["Identification", 2, FT.navy], ["CPH de l'abaque", 6, "#6D28D9"], ["Stock", 5, "#0F7A52"], ["Comparaison", 6, "#1A56C4"]];
const thGroupe: CSSProperties = { padding: "6px 10px", fontSize: 10.5, fontWeight: 800, color: "#fff", textAlign: "center", letterSpacing: ".03em", textTransform: "uppercase" };
const thTab: CSSProperties = { ...thCompact };
const tdTab: CSSProperties = { ...tdCompact, whiteSpace: "nowrap" };
const sousLigne: CSSProperties = { fontSize: 11.5, color: FT.textSub, marginTop: 2 };
const lienSite: CSSProperties = { fontWeight: 800, color: FT.blue, background: "none", border: "none", cursor: "pointer", padding: 0, fontSize: 12.5 };
const ESPACE: CSSProperties = { width: 14, minWidth: 14, maxWidth: 14, padding: 0, border: "none", background: "#fff" };
const Espace = ({ titre = false }: { titre?: boolean }) => (titre ? <th aria-hidden style={ESPACE} /> : <td aria-hidden style={ESPACE} />);
const LigneGroupes = ({ groupes }: { groupes: Groupe[] }) => (
  <tr>{groupes.map(([g, n, c], k) => <Fragment key={g}>{k > 0 && <Espace titre />}<th colSpan={n} scope="colgroup" style={{ ...thGroupe, background: c }}>{g}</th></Fragment>)}</tr>
);

// Lecture d'un site : un seul groupe, une piste de vérification en clair. Le verdict officiel reste écrit dessous.
const GROUPES: Record<CphGroupe, { label: string; ton: string; piste: string }> = {
  SURCONSO: { label: "Consomme trop", ton: FT.red, piste: "Vérifier : vol ou fuite, livraison non reçue, relevé de stock, courbe du GE." },
  SOUS_CONSO: { label: "Consomme moins que prévu", ton: FT.orange, piste: "Vérifier : livraison non saisie, relevé de stock, heures de marche." },
  BILAN_A_QUALIFIER: { label: "Bilan à qualifier", ton: FT.violet, piste: "L'écart du mois est dans le seuil, mais le bilan terrain n'est pas certifié. Voir la fiche." },
  DANS_SEUIL: { label: "Conforme", ton: FT.green, piste: "Rien à faire." },
  NON_CONTROLE: { label: "Sans contrôle", ton: FT.slate, piste: "Voir la fiche pour la donnée manquante." },
};

function GroupeBadge({ g }: { g: CphGroupe }) {
  const { label, ton } = GROUPES[g];
  return <span style={{ display: "inline-block", padding: "2px 9px", borderRadius: 999, fontSize: 11.5, fontWeight: 800, color: ton, background: `${ton}1a`, border: `1px solid ${ton}40`, whiteSpace: "nowrap" }}>{label}</span>;
}

/** Écart au-dessus du seuil unique, max(50 L ; 5 %) : un bilan terrain peut être certifié alors que l'écart du mois le dépasse. */
const depasseSeuil = (rec: CphReconciliation | null) => {
  const attendue = rec && attendueComparee(rec);
  return rec?.ecart_l != null && attendue != null && Math.abs(rec.ecart_l) > Math.max(50, 0.05 * attendue);
};

/** Ce qu'il faut vérifier, avec le vrai motif du site quand il existe. */
function pisteDe(r: CphSiteRow, g: CphGroupe): string {
  const rec = r.rapprochement;
  if (g === "NON_CONTROLE") return majuscule(enClair(rec?.motifs[0] ?? r.blocage?.detail) ?? GROUPES[g].piste);
  if (g === "BILAN_A_QUALIFIER") return majuscule(rec?.motifs[0] ?? rec?.certification?.motif ?? GROUPES[g].piste);
  if (g === "DANS_SEUIL" && depasseSeuil(rec)) return `${rec?.certification?.libelle ?? "Bilan terrain certifié"} ; l'écart du mois seul dépasse le seuil. Voir la fiche.`;
  return GROUPES[g].piste;
}

/** Les chiffres d'une ligne portent tous sur la même période : ceux de Suivi Conso Fuel ; à défaut ceux du relevé comparé, puis ceux de l'abaque. */
function chiffresDe(r: CphSiteRow) {
  const rec = r.rapprochement, suivi = estSuiviConso(rec), compare = !suivi && rec?.ecart_l != null;
  if (rec && (suivi || compare)) {
    const cph = suivi ? rec.cph_l_h : rec.heures_h && rec.conso_theorique_l != null ? rec.conso_theorique_l / rec.heures_h : null;
    const fenetre = compare && (rec.observation_start !== r.start || rec.observation_end !== r.end) ? `relevé du ${fmtDate(rec.observation_start)} au ${fmtDate(rec.observation_end)}` : null;
    return { suivi, theorique: rec.conso_theorique_l, heures: rec.heures_h ?? null, cph: cph ?? null, source: suivi ? [rec.heures_source, joursRecus(rec)].filter(Boolean).join(" · ") || null : null, fenetre, partiel: false,
      noteReelle: suivi ? noteReelle(rec) : null, noteAttendue: suivi ? noteAttendue(rec) : null };
  }
  return { suivi, theorique: r.conso_theorique_l, heures: r.runtime_total_h, cph: r.cph_moy_l_h, source: null, fenetre: null, noteReelle: null, noteAttendue: null, partiel: r.conso_theorique_l === null && r.conso_partielle_l !== null };
}

function SimpleTable({ rows, suivi, parEcart, onDetail, onAction }: { rows: CphSiteRow[]; suivi: boolean; parEcart: boolean; onDetail: (siteId: string) => void; onAction: (cible: CibleAction) => void }) {
  const { analyse } = useContext(RegleCph);
  return (
    <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 1240 }}>
      <caption className="sr-only">Contrôle CPH par site : consommation réelle comparée à la consommation attendue, {parEcart ? "plus gros écarts en premier" : "dans l'ordre des sites"}</caption>
      <thead style={{ position: "sticky", top: 0, zIndex: 3 }}>
        <LigneGroupes groupes={GROUPES_SIMPLE} />
        <tr>
          <th scope="col" style={{ ...thTab, position: "sticky", left: 0, zIndex: 3 }}>Site</th>
          <th scope="col" style={thTab}>Résultat</th>
          <Espace titre />
          <th scope="col" style={thTab}>Conso réelle (L)<HelpTip label="consommation réelle" text={suivi ? HELP.suiviConsoReelle : HELP.consoStock} /></th>
          <th scope="col" style={thTab}>Conso attendue (L)<HelpTip label="consommation attendue" text={suivi ? HELP.suiviConsoAttendue : HELP.conso} /></th>
          <th scope="col" style={thTab}>Écart<HelpTip label="écart" text={suivi ? HELP.suiviEcart : HELP.ecart} /></th>
          <Espace titre />
          <th scope="col" style={thTab}>Heures GE<HelpTip label="heures de marche" text={suivi ? HELP.suiviHeures : HELP.runtime} /></th>
          <th scope="col" style={thTab}>CPH réel (L/h)<HelpTip label="CPH réel" text={HELP.cphReel} /></th>
          <th scope="col" style={thTab}>CPH attendu (L/h)<HelpTip label="CPH attendu" text={suivi ? HELP.suiviCph : HELP.cph} /></th>
          <Espace titre />
          <th scope="col" style={thTab}>À vérifier</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => {
          const rec = r.rapprochement;
          const fond = i % 2 ? FT.cardAlt : FT.card;
          const g = r.controle ?? null;
          const action = g === "NON_CONTROLE" && r.blocage ? actionDe(r.blocage.code, suivi) : undefined;
          const x = chiffresDe(r), motif = enClair(rec?.motifs[0]);
          return (
            <tr key={r.site_id} style={{ background: fond }}>
              <td style={{ ...tdTab, minWidth: 170, position: "sticky", left: 0, zIndex: 1, background: fond }}>
                <button type="button" style={lienSite} onClick={() => onDetail(r.site_id)} aria-label={`Ouvrir la fiche CPH de ${r.site_id}`}>{r.site_id}</button>
                {r.hors_referentiel && <HorsReferentielTag />}
                <div style={sousLigne}>{r.site_name ?? "—"} · {r.kind === "INDOOR" ? "Indoor" : r.kind === "OUTDOOR" ? "Outdoor" : "type ?"} · {r.ge_label ?? "GE inconnu"}</div>
              </td>
              <td style={{ ...tdTab, whiteSpace: "normal", minWidth: 190, maxWidth: 280 }}>
                {g ? <GroupeBadge g={g} /> : <StatutBadge statut={r.rapprochement_statut} />}
                {g && <div style={sousLigne}>{libelleStatut(r.rapprochement_statut, analyse)}</div>}
                {r.blocage && (!g || g === "NON_CONTROLE") && <div style={{ ...sousLigne, color: FT.textMid }} title={enClair(r.blocage.detail) ?? undefined}>{r.blocage.label}</div>}
              </td>
              <Espace />
              <td style={tdTab}><Val value={rec?.conso_stock_l} digits={0} reason={rec ? enClair(rec.conso_motif) ?? motif ?? "Non calculée : voir le résultat." : "Aucun relevé de stock sur la période."} />{(x.fenetre ?? x.noteReelle) && <div style={{ ...sousLigne, whiteSpace: "normal" }}>{x.fenetre ?? x.noteReelle}</div>}</td>
              <td style={tdTab}>
                {!x.partiel ? <><Val value={x.theorique} digits={0} reason={x.suivi ? enClair(rec?.theorique_motif) ?? motif : "Aucun jour calculé."} />{x.noteAttendue && <div style={{ ...sousLigne, whiteSpace: "normal" }}>{x.noteAttendue}</div>}</> : (
                  <span title="Somme partielle : certains jours ne sont pas calculés">
                    <span style={{ color: FT.textSub }}>—</span>
                    <div style={{ fontSize: 11, color: FT.orange }}>partiel {nf(r.conso_partielle_l, 0)} L ({r.conso_days}/{r.days} j)</div>
                  </span>
                )}
              </td>
              <td style={{ ...tdTab, fontWeight: 800, color: g && g !== "NON_CONTROLE" && g !== "DANS_SEUIL" ? GROUPES[g].ton : FT.text }}>
                {rec?.ecart_l != null ? signe(rec.ecart_l, 0, " L") : <Val value={null} reason="Pas de comparaison possible (voir le résultat)." />}
                {rec?.ecart_pct != null && <div style={{ ...sousLigne, fontWeight: 400 }}>{signe(rec.ecart_pct, 1, " %")}</div>}
              </td>
              <Espace />
              <td style={tdTab}>
                <Val value={x.heures} digits={1} reason={x.suivi ? "Heures de marche n.d. dans Suivi Conso Fuel." : "Aucune source d'heures de marche fiable sur la période."} />
                <div style={sousLigne}>{x.suivi ? x.source ?? "" : `${r.runtime_days}/${r.days} j${r.runtime_source_main ? ` · ${RUNTIME_SOURCE_LABELS[r.runtime_source_main]}` : ""}`}</div>
              </td>
              <td style={{ ...tdTab, fontWeight: 700 }}><Val value={r.cph_reel_l_h} digits={2} reason={r.cph_reel_motif} /></td>
              <td style={tdTab}>
                <Val value={x.cph} digits={2} reason={x.suivi ? "CPH n.d. dans Suivi Conso Fuel." : r.motif_cph ? `${MOTIF_LABELS[r.motif_cph.code] ?? r.motif_cph.code}${r.motif_cph.detail ? ` — ${enClair(r.motif_cph.detail)}` : ""}` : null} />
                {(x.suivi ? r.cph_moy_l_h : r.charge_moy_pct) != null && <div style={sousLigne} title={x.suivi && r.charge_moy_pct != null ? `CPH de la courbe du GE à ${nf(r.charge_moy_pct, 0)} % de charge` : undefined}>{x.suivi ? `abaque ${nf(r.cph_moy_l_h, 2)}` : `charge ${nf(r.charge_moy_pct, 0)} %`}</div>}
              </td>
              <Espace />
              <td style={{ ...tdTab, whiteSpace: "normal", minWidth: 220, maxWidth: 320, fontSize: 12, color: FT.textMid }}>
                {g && <div>{pisteDe(r, g)}</div>}
                {action && <button type="button" onClick={() => onAction(action.target)} style={{ ...btn, padding: "5px 9px", fontSize: 11.5 }}>{action.label} <ChevronRight size={12} aria-hidden /></button>}
                <button type="button" onClick={() => onDetail(r.site_id)} aria-label={`Voir le détail de ${r.site_id}`} style={{ ...lienSite, fontSize: 12, marginTop: 4, marginLeft: action ? 8 : 0 }}>Voir le détail</button>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function LegacyTable({ rows, suivi, onDetail }: { rows: CphSiteRow[]; suivi: boolean; onDetail: (siteId: string) => void }) {
  const regle = useContext(RegleCph);
  const setDetailSite = onDetail;
  return (
    <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 2400 }}>
      <thead style={{ position: "sticky", top: 0, zIndex: 3 }}>
        <LigneGroupes groupes={GROUPES_COMPLET} />
        <tr>
          <th scope="col" style={{ ...thTab, position: "sticky", left: 0, zIndex: 3 }}>Site</th>
          <th scope="col" style={thTab}>Dates</th>
          <Espace titre />
          <th scope="col" style={thTab}>Runtime (h)<HelpTip label="runtime" text={HELP.runtime} /></th>
          <th scope="col" style={thTab}>Source runtime<HelpTip label="disponibilité" text={HELP.disponibilite} /></th>
          <th scope="col" style={thTab}>Puissance (kW)<HelpTip label="puissance" text={HELP.puissance} /></th>
          <th scope="col" style={thTab}>Courbe<HelpTip label="courbe" text={HELP.courbe} /></th>
          <th scope="col" style={thTab}>CPH (L/h)<HelpTip label="CPH" text={HELP.cph} /></th>
          <th scope="col" style={thTab}>Conso théorique abaque (L)<HelpTip label="consommation théorique de l'abaque" text={HELP.conso} /></th>
          <Espace titre />
          <th scope="col" style={thTab}>Stock initial (L)<HelpTip label="stocks" text={HELP.stock} /></th>
          <th scope="col" style={thTab}>Livraisons (L)<HelpTip label="livraisons" text={HELP.livraisons} /></th>
          <th scope="col" style={thTab}>Rajouts / retraits / vols / vidanges (L)</th>
          <th scope="col" style={thTab}>Stock final (L)</th>
          <th scope="col" style={thTab}>Conso stock (L)<HelpTip label="consommation stock" text={HELP.consoStock} /></th>
          <Espace titre />
          <th scope="col" style={thTab}>Conso attendue (L)<HelpTip label="consommation attendue" text={suivi ? HELP.suiviConsoAttendue : HELP.conso} /></th>
          <th scope="col" style={thTab}>Écart (L / %)<HelpTip label="écart" text={suivi ? HELP.suiviEcart : HELP.ecart} /></th>
          <th scope="col" style={thTab}>Heures GE<HelpTip label="heures de marche" text={suivi ? HELP.suiviHeures : HELP.runtime} /></th>
          <th scope="col" style={thTab}>CPH réel / attendu (L/h)<HelpTip label="CPH réel" text={HELP.cphReel} /></th>
          <th scope="col" style={thTab}>Statut<HelpTip label="statut" text={regle.unique ? HELP.statutUnique : regle.analyse ? HELP.statutAnalyse : HELP.statut} /></th>
          <th scope="col" style={thTab}>Motifs</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r: CphSiteRow, i) => {
          const rec = r.rapprochement;
          const x = chiffresDe(r);
          const motifs = [r.data_issue, ...(r.curve ? [] : [r.curve_reason]), ...(rec?.motifs ?? []), ...r.motifs.map((m) => enClair(m)), ...(!rec ? ["Aucune observation de stock sur la période"] : [])].filter(Boolean) as string[];
          const moves = rec ? [rec.rajouts_l, rec.retraits_l, rec.vols_l, rec.vidanges_l].map((v) => nf(v, 0) ?? "—").join(" / ") : null;
          return (
            <tr key={r.site_id} style={{ background: i % 2 ? FT.cardAlt : FT.card }}>
              <td style={{ ...tdTab, position: "sticky", left: 0, zIndex: 1, background: i % 2 ? FT.cardAlt : FT.card }}>
                <button type="button" onClick={() => setDetailSite(r.site_id)} aria-label={`Détail jour par jour de ${r.site_id}`} style={lienSite}>
                  {r.site_id}
                </button>
                <div style={sousLigne}>{r.site_name ?? "—"} · {r.kind ?? "type ?"} · {r.zone ?? "zone ?"}</div>
              </td>
              <td style={tdTab}>{fmtDate(r.start)} → {fmtDate(r.end)}<div style={sousLigne}>{r.days} j</div></td>
              <Espace />
              <td style={tdTab}>
                <Val value={r.runtime_total_h} digits={1} reason="Aucune source de runtime ne passe les contrôles sur la période." />
                <div style={sousLigne}>{r.runtime_days}/{r.days} j</div>
              </td>
              <td style={tdTab} title={Object.entries(r.sources).map(([k, v]) => `${RUNTIME_SOURCE_LABELS[k]} : ${v.availability_pct} %${v.rejection ? ` — ${v.rejection}` : ""}`).join("\n")}>
                {r.runtime_source_main ? RUNTIME_SOURCE_LABELS[r.runtime_source_main] : "—"}
                <div style={sousLigne}>
                  {(["DSE", "REDRESSEUR", "DAY_DG_ON", "COMPTEUR_TERRAIN"] as const).map((k) => `${k === "COMPTEUR_TERRAIN" ? "Cpt" : k === "DAY_DG_ON" ? "DGOn" : k === "REDRESSEUR" ? "Red" : "DSE"} ${r.sources[k]?.availability_pct ?? 0}%`).join(" · ")}
                </div>
              </td>
              <td style={tdTab}>
                <Val value={r.p_ge_moy_kw} digits={2} reason="Aucun jour avec puissance GE qualifiée et CPH calculé." />
                <div style={sousLigne}>{r.power_source_main ? POWER_SOURCE_LABELS[r.power_source_main] : "—"}</div>
              </td>
              <td style={tdTab} title={r.curve ? `${r.curve.label} · a=${r.curve.a} b=${r.curve.b} c=${r.curve.c}` : r.curve_reason ?? undefined}>
                <CorrespondanceCell c={r.correspondance} fallbackCurveId={r.curve?.curve_id} />
                <div style={sousLigne}>{r.ge_label ?? "GE inconnu"}</div>
              </td>
              <td style={tdTab}>
                <Val value={r.cph_moy_l_h} digits={2} reason="Aucun jour avec runtime, puissance et courbe validée." />
                {r.extrapolated_days > 0 && <div><Tag tone={FT.orange}>{r.extrapolated_days} j &lt; 50 %</Tag></div>}
              </td>
              <td style={tdTab}>
                {r.conso_theorique_l !== null ? (
                  <Val value={r.conso_theorique_l} digits={1} />
                ) : r.conso_partielle_l !== null ? (
                  <span title="Somme partielle : certains jours n'ont pas de consommation calculée">
                    <span style={{ color: FT.textSub }}>—</span>
                    <div style={{ fontSize: 11, color: FT.orange }}>partiel {nf(r.conso_partielle_l, 1)} L ({r.conso_days}/{r.days} j)</div>
                  </span>
                ) : (
                  <Val value={null} reason="Aucun jour calculé." />
                )}
                <div style={sousLigne}>{CPH_STATUS_LABELS[r.cph_status]}</div>
              </td>
              <Espace />
              <td style={tdTab}><Val value={rec?.stock_initial_l} digits={0} reason={x.suivi ? "n.d. dans Suivi Conso Fuel." : rec ? "Absent du fichier d'observation." : "Aucune observation."} /></td>
              <td style={tdTab}>
                <Val value={rec?.livraisons_l} digits={0} reason={x.suivi ? "n.d. dans Suivi Conso Fuel." : rec ? "Absent du fichier d'observation." : "Aucune observation."} />
                {rec?.livraisons_statut === "LIVRAISONS_ENOC_A_CONTROLER" && <div><Tag tone={FT.orange}>à contrôler</Tag></div>}
              </td>
              <td style={tdTab}>{moves ?? <Val value={null} reason="Aucune observation." />}</td>
              <td style={tdTab}><Val value={rec?.stock_final_l} digits={0} reason={x.suivi ? "n.d. dans Suivi Conso Fuel." : rec ? "Absent du fichier d'observation." : "Aucune observation."} /></td>
              <td style={tdTab}><Val value={rec?.conso_stock_l} digits={0} reason={enClair(rec?.conso_motif) ?? "Rapprochement non effectué (voir motifs)."} />{x.noteReelle && <div style={{ ...sousLigne, whiteSpace: "normal" }}>{x.noteReelle}</div>}</td>
              <Espace />
              <td style={tdTab}><Val value={x.theorique} digits={0} reason={x.suivi ? enClair(rec?.theorique_motif ?? rec?.motifs[0]) : "Tous les jours ne sont pas calculés."} />{x.noteAttendue && <div style={{ ...sousLigne, whiteSpace: "normal" }}>{x.noteAttendue}</div>}</td>
              <td style={{ ...tdTab, fontWeight: 800, color: r.rapprochement_statut === "NON_CERTIFIE" ? FT.red : FT.text }}>
                <Val value={rec?.ecart_l} digits={0} reason="Rapprochement non effectué (voir motifs)." />
                <div style={{ ...sousLigne, fontWeight: 400 }}><Val value={rec?.ecart_pct} digits={1} suffix=" %" /></div>
              </td>
              <td style={tdTab}><Val value={x.heures} digits={1} reason="Heures de marche n.d." />{x.source && <div style={sousLigne}>{x.source}</div>}</td>
              <td style={tdTab}><b><Val value={r.cph_reel_l_h} digits={2} reason={r.cph_reel_motif} /></b> / <Val value={x.cph} digits={2} reason="CPH n.d." /></td>
              <td style={tdTab}><StatutBadge statut={r.rapprochement_statut} />{r.controle && <div style={{ marginTop: 4 }}><GroupeBadge g={r.controle} /></div>}</td>
              <td style={{ ...tdTab, textAlign: "left", whiteSpace: "normal", minWidth: 280, maxWidth: 420, fontSize: 11.5, color: FT.textMid }}>
                {motifs.length === 0 ? "—" : motifs.slice(0, 3).join(" · ")}
                {motifs.length > 3 && (
                  <button type="button" onClick={() => setDetailSite(r.site_id)} style={{ border: "none", background: "transparent", color: FT.blue, cursor: "pointer", fontSize: 11, fontWeight: 800, padding: 0, marginLeft: 4 }}>
                    +{motifs.length - 3}
                  </button>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

// ─── Écran principal ─────────────────────────────────────────────────────────

function periodPresets() {
  const auj = new Date(), y = new Date();
  y.setDate(y.getDate() - 1);
  const back = (n: number) => { const d = new Date(y); d.setDate(d.getDate() - n); return isoDate(d); };
  const mois = (n: number) => ({ start: isoDate(new Date(auj.getFullYear(), auj.getMonth() - n, 1)), end: isoDate(new Date(auj.getFullYear(), auj.getMonth() - n + 1, 0)) });
  const enCours = mois(0);
  return [
    { label: `${periodLabel(enCours.start, enCours.end)} (en cours)`, ...enCours },                                        // même période que Suivi Conso Fuel
    ...(auj.getDate() > 1 ? [{ label: "Mois en cours", start: enCours.start, end: isoDate(y) }] : []),                      // le 1er, aucun jour n'est encore passé
    { label: "Mois précédent", ...mois(1) },
    { label: "7 derniers jours", start: back(6), end: isoDate(y) },
    { label: "30 derniers jours", start: back(29), end: isoDate(y) },
    ...[2, 3, 4, 5, 6].map((n) => { const m = mois(n); return { label: periodLabel(m.start, m.end), ...m }; }),
  ];
}
const libellePeriode = (p: { label: string; start: string; end: string }) =>
  p.label === "Mois précédent" ? `${p.label} (${periodLabel(p.start, p.end).toLowerCase()})` : p.label === "Mois en cours" ? `Mois en cours, jusqu'au ${fmtDate(p.end)}` : p.label;

// Boutons du bandeau bleu : mêmes tailles que Suivi Conso Fuel et Commande Fuel.
const actionBandeau: CSSProperties = { height: 36, padding: "0 15px", borderRadius: 10, fontSize: 13, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap" };
const actionPleine: CSSProperties = { ...actionBandeau, border: "none", background: "#fff", color: FT.navy };
const actionContour: CSSProperties = { ...actionBandeau, border: "1px solid rgba(255,255,255,.45)", background: "transparent", color: "#fff" };
const lienBandeau: CSSProperties = { display: "inline-flex", alignItems: "center", gap: 7, padding: "10px 12px", border: "none", background: "none", cursor: "pointer", fontSize: 13.5, fontWeight: 700, color: FT.textOnDark };

const nSites = (n: number) => `${n.toLocaleString("fr-FR")} site${n > 1 ? "s" : ""}`;

/** Les cinq chiffres utiles : combien de gasoil en trop, quel CPH réel, quels sites aller voir, ce qui échappe encore au contrôle. */
function LectureKpis({ s, suivi, charge, groupe, onGroupe }: { s: CphSynthesis | undefined; suivi: boolean; charge: boolean; groupe?: CphGroupe; onGroupe: (g: CphGroupe) => void }) {
  if (!s) return <Skeleton h={130} />;
  const c = s.controle;
  const aucun = c ? "aucun site avec un verdict sur cette période" : "indicateur pas encore fourni par le serveur";
  const cause = [...(s.blocages ?? [])].sort((a, b) => b.sites - a.sites)[0];
  const carte = (g: CphGroupe, label: string, sous: string, aide: string) => {
    const x = c && (c.sites_compares > 0 || g === "NON_CONTROLE") ? c.groupes[g] : undefined;      // rien de comparé : n.d., pas « 0 site »
    return <CarteKpi label={label} valeur={x ? nSites(x.sites) : "n.d."} ton={GROUPES[g].ton} sous={x ? sous : aucun} aide={aide} actif={groupe === g} onClick={c ? () => onGroupe(g) : undefined} />;
  };
  const litres = (g: CphGroupe) => (c?.groupes[g].ecart_l != null ? signe(c.groupes[g].ecart_l, 0, " L") : null);
  return (
    <div className="cph-lecture" aria-busy={charge} style={{ opacity: charge ? 0.55 : 1 }}>
    <style>{".cph-lecture button.carte-kpi{display:flex!important;flex-direction:column;align-items:stretch;justify-content:flex-start}"}</style>
    <GrilleKpi label="Indicateurs du contrôle CPH">
      <CarteKpi label="Consommation réelle" valeur={c?.conso_stock_l != null ? nf(c.conso_stock_l, 0, " L") : "n.d."} aide={`${suivi ? HELP.suiviConsoReelle : HELP.consoStock} Total des seuls sites dont l'écart est mesuré ; le total de Suivi Conso Fuel compte aussi les sites estimés ou sans verdict.`}
        sous={c?.conso_stock_l != null && c.conso_theorique_l != null && c.ecart_l != null
          ? <>attendu {nf(c.conso_theorique_l, 0, " L")} · écart <b>{signe(c.ecart_l, 0, " L")}</b>{c.ecart_pct != null ? ` (${signe(c.ecart_pct, 1, " %")})` : ""} · {nSites(c.sites_compares)} comparé{c.sites_compares > 1 ? "s" : ""}</> : aucun} />
      <CarteKpi label="CPH réel du parc" valeur={c?.cph_reel_l_h != null ? nf(c.cph_reel_l_h, 2, " L/h") : "n.d."} aide={HELP.cphReel}
        sous={c?.cph_reel_l_h != null && c.cph_theorique_l_h != null
          ? `attendu ${nf(c.cph_theorique_l_h, 2, " L/h")}${c.cph_ecart_pct != null ? ` (${signe(c.cph_ecart_pct, 1, " %")})` : ""}` : c && c.sites_compares > 0 ? "aucune heure de marche sur ces sites" : aucun} />
      {carte("SURCONSO", "Consomment trop", litres("SURCONSO") ? `${litres("SURCONSO")} par rapport à l'attendu` : "aucun site au-dessus du seuil", GROUPES.SURCONSO.piste)}
      {carte("SOUS_CONSO", "Consomment moins", litres("SOUS_CONSO") ? `${litres("SOUS_CONSO")} : livraison ou relevé à vérifier` : "aucun site en dessous du seuil", GROUPES.SOUS_CONSO.piste)}
      {carte("NON_CONTROLE", "Sans contrôle",
        [cause ? `surtout : ${minuscule(cause.label)}` : null, c?.part_controlee_pct != null ? `${c.part_controlee_pct.toLocaleString("fr-FR")} % des sites avec GE ont un verdict` : null].filter(Boolean).join(" · ") || "tous les sites ont un verdict",
        "Sites avec GE sans verdict : une donnée manque pour comparer la conso réelle à la conso attendue.")}
    </GrilleKpi>
    </div>
  );
}

function GroupeButtons({ value, onChange, s }: { value?: CphGroupe; onChange: (v: CphGroupe | undefined) => void; s: CphSynthesis | undefined }) {
  const g = s?.controle && s.controle.sites_compares > 0 ? s.controle.groupes : undefined;
  const options: Array<{ key: CphGroupe | undefined; label: string; n: number | undefined }> = [
    { key: undefined, label: "Tous", n: s?.sites },
    { key: "SURCONSO", label: "Consomment trop", n: g?.SURCONSO.sites },
    { key: "SOUS_CONSO", label: "Moins que prévu", n: g?.SOUS_CONSO.sites },
    ...(g?.BILAN_A_QUALIFIER.sites || value === "BILAN_A_QUALIFIER" ? [{ key: "BILAN_A_QUALIFIER" as const, label: "Bilans à qualifier", n: g?.BILAN_A_QUALIFIER.sites }] : []),
    { key: "DANS_SEUIL", label: "Conformes", n: g?.DANS_SEUIL.sites },
    { key: "NON_CONTROLE", label: "Sans contrôle", n: s?.controle?.groupes.NON_CONTROLE.sites },
  ];
  return (
    <div role="group" aria-label="Sites à afficher"
      style={{ display: "flex", flexWrap: "wrap", gap: 4, padding: 4, background: FT.slateL, border: `1px solid ${FT.border}`, borderRadius: 11 }}>
      {options.map((opt) => {
        const actif = opt.key === value;
        return (
          <button key={opt.key ?? "tous"} type="button" aria-pressed={actif} onClick={() => onChange(opt.key)}
            style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "7px 12px", borderRadius: 8, cursor: "pointer", fontSize: 12.5, border: "none",
                     fontWeight: 800, color: actif ? "#fff" : FT.textMid, background: actif ? FT.navy : "transparent" }}>
            {opt.label}
            {opt.n !== undefined && <span style={{ fontSize: 11.5, fontWeight: 700, padding: "1px 7px", borderRadius: 999, fontVariantNumeric: "tabular-nums",
                                                   background: actif ? "rgba(255,255,255,.2)" : FT.card, color: actif ? "#fff" : FT.textMid }}>{opt.n.toLocaleString("fr-FR")}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Verdict officiel (règle inchangée), avec ses nombres : filtre des « Filtres ». */
function optionsVerdict(s: CphSynthesis | undefined): Array<{ key: string; label: string; n: number | undefined }> {
  const compares = s?.certification_unique ? " parmi les sites comparés" : "";
  return [
    { key: "CERTIFIE", label: s?.analyse ? "Écart dans le seuil" : `Certifiés${compares}`, n: s?.certifies },
    { key: "NON_CERTIFIE", label: s?.analyse ? "Écart hors seuil" : `Non certifiés${compares}`, n: s?.non_certifies },
    { key: "DONNEES_INCOMPLETES", label: "Données incomplètes", n: s?.donnees_incompletes },
    { key: "CPH_NON_CALCULE", label: "CPH non calculé", n: s?.rapprochement_cph_non_calcule },
  ];
}

/** Ce qui empêche tout calcul, ou le fausse : reste en haut de page. */
function AlertesCph({ meta, handlers }: { meta: CphMeta | undefined; handlers: PrepHandlers }) {
  if (!meta) return null;
  const warnStyle: CSSProperties = { padding: "8px 12px", borderRadius: 6, background: "#fffbe6", border: "1px solid #ffe58f", color: "#ad6800", fontSize: 12 };
  const warnLink: CSSProperties = { ...linkBtn, color: "#ad6800" };
  return (
    <>
      {meta.curves_total === 0 ? (
        <div role="note" style={warnStyle}>⚠ Abaque CPH non importé — aucun CPH ne peut être calculé. <button type="button" onClick={handlers.onAbaque} style={warnLink}>Importer l'abaque</button></div>
      ) : meta.mappings_validated === 0 ? (
        <div role="note" style={warnStyle}>⚠ Aucune correspondance plaque → courbe active — aucun CPH ne peut être calculé. <button type="button" onClick={handlers.onReferentiel} style={warnLink}>Ouvrir le référentiel</button></div>
      ) : null}
      <FreshnessWarning meta={meta} />
    </>
  );
}

/** Le technique, rangé au même endroit : couverture du calcul, préparation des données, base de comparaison, plaques à valider. */
function QualiteCalcul({ s, meta, suivi, onPreparation, handlers, perimetre, cible, comparaison, children }: {
  suivi: boolean;
  s: CphSynthesis; meta: CphMeta; onPreparation: () => void; handlers: PrepHandlers; perimetre?: PerimetreGe; cible?: CphCibleVerdict; comparaison?: CphPeriodResponse["comparaison"]; children?: ReactNode;
}) {
  const pct = (v: number) => (s.sites > 0 ? `${Math.round((100 * v) / s.sites)} %` : "—");
  const items = prepItems(meta, handlers, suivi);
  return (
    <details style={{ background: FT.card, borderRadius: FT.radius, border: `1px solid ${FT.border}`, boxShadow: FT.shadow, padding: "14px 18px" }}>
      <summary style={{ cursor: "pointer", fontSize: 13.5, fontWeight: 800, color: FT.text }}>
        Qualité du calcul, préparation des données et plaques à valider <span style={{ fontWeight: 500, color: FT.textMid }}>· {items.filter((i) => i.ready).length}/{items.length} données prêtes</span>
      </summary>
      <div style={{ display: "grid", gap: 14, marginTop: 14 }}>
        <div>
          <PerimetreGeLine p={perimetre} />
          <GrilleKpi label="Couverture du calcul CPH">
            <CarteKpi label="Sites avec GE" valeur={s.sites.toLocaleString("fr-FR")} sous="inventaire Snowflake (DG_COUNT > 0)" />
            <CarteKpi label="CPH calculé" valeur={s.cph_calcules.toLocaleString("fr-FR")} sous={`${pct(s.cph_calcules)} des sites · ${s.conso_theorique_complete.toLocaleString("fr-FR")} complets sur la période`} />
            <CarteKpi label="Comparés au stock" valeur={s.rapprochements_calcules.toLocaleString("fr-FR")}
              sous={s.certification_unique ? `${s.certification_unique.sites_certifies.toLocaleString("fr-FR")} sites certifiés sur le mois : bilans terrain, le même compteur que Suivi Conso Fuel${s.non_certifiables ? ` · dont ${s.non_certifiables.toLocaleString("fr-FR")} comparés mais non certifiables` : ""}`
                : s.analyse ? `${s.certifies} écarts dans le seuil · ${s.non_certifies} hors seuil, pour information` : `${s.certifies} certifiés · ${s.non_certifies} non certifiés${s.changent_de_statut != null ? ` · ${s.changent_de_statut} changent de statut vs l'ancienne règle` : ""}`} />
            {cible && <CarteKpi label="Sites avec GE ayant un verdict" valeur={cible.pct == null ? "n.d." : `${cible.pct.toLocaleString("fr-FR")} %`} ton={cible.atteinte ? FT.green : FT.orange}
              sous={`${cible.sites_avec_verdict.toLocaleString("fr-FR")} / ${cible.sites_avec_ge.toLocaleString("fr-FR")} · cible ${cible.cible_pct} % (${cible.cible_statut.toLowerCase()})`} />}
          </GrilleKpi>
        </div>
        {s.couvertures && <CoverageKpis items={s.couvertures} />}
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", fontSize: 11.5, color: FT.textSub }}>
          <span>Préparation :</span>
          {items.map((i) => (
            <button key={i.key} type="button" onClick={onPreparation} title={`${i.title} — ouvrir la préparation des données`}
              style={{ display: "inline-flex", alignItems: "center", gap: 5, border: `1px solid ${FT.border}`, background: FT.cardAlt, borderRadius: 999, padding: "3px 9px", fontSize: 11.5, fontWeight: 700, color: FT.textMid, cursor: "pointer" }}>
              <PrepIcon item={i} size={12} /> {i.short}
            </button>
          ))}
        </div>
        <div role="note" style={{ fontSize: 12.5, color: FT.textMid, lineHeight: 1.5 }}>
          {comparaison && <div>
            <b>Base de comparaison :</b> {comparaison.libelle}.{comparaison.motif ? ` ${comparaison.motif.charAt(0).toUpperCase()}${comparaison.motif.slice(1)}.` : " Les deux écrans donnent les mêmes chiffres et le même statut."}
          </div>}
          <div><b>Abaque :</b> la courbe du GE à la charge observée est toujours calculée jour par jour. {suivi ? "Son CPH est affiché sous le CPH attendu et dans la fiche du site, pour information : il ne fait ni l'écart ni le verdict." : "Elle donne ici la conso théorique."}</div>
        </div>
        {children}
      </div>
    </details>
  );
}

export function ControleCphSheet({ sources, onActualiser, actualisation, onSuiviConso }: {
  sources?: FuelConsommationSources; onActualiser?: () => void; actualisation?: boolean; onSuiviConso?: (p: { debut: string; fin: string }) => void;
} = {}) {
  const qc = useQueryClient();
  const actu = useActualisation();
  const [datesLibres, setDatesLibres] = useState(false);
  const [period, setPeriod] = useState(dernierMoisEntier);
  const [filters, setFilters] = useState<Omit<CphFilters, "start" | "end">>({ perimetre: "GE" });
  const [siteInput, setSiteInput] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);
  const [detailSite, setDetailSite] = useState<string | null>(null);
  const [modal, setModal] = useState<null | "import" | "referentiel" | "abaque" | "preparation" | "blocages" | "how">(null);
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [detailedView, setDetailedView] = useState(false);
  const [exporting, setExporting] = useState<null | "controle" | "anomalies">(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const nbDays = daysBetween(period.start, period.end);
  const periodError = !period.start || !period.end ? "Dates requises." : nbDays < 1 ? "La date de fin précède la date de début." : nbDays > 92 ? "Période limitée à 92 jours." : null;
  const params: CphFilters = { ...period, ...filters, site: siteInput.trim() || undefined };
  const [parEcart, setParEcart] = useState(true);
  const presets = useMemo(periodPresets, []);

  const attenteDepuis = useRef<number | null>(null);
  const q = useQuery({
    queryKey: ["cph-period", params, parEcart, page, limit],
    queryFn: () => getCphPeriod({ ...params, ...(parEcart ? { tri: "priorite" as const } : {}), page, limit }),
    enabled: !periodError,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    // Relevés ENOC encore lus en tâche de fond : la page se relit seule toutes les 15 s, 20 min au plus (comme Suivi Conso Fuel)
    refetchInterval: (query) => {
      if (!query.state.data?.comparaison?.sources_en_attente) { attenteDepuis.current = null; return false; }
      attenteDepuis.current ??= Date.now();
      return Date.now() - attenteDepuis.current < 20 * 60_000 ? 15_000 : false;
    },
  });
  const enAttente = q.data?.comparaison?.sources_en_attente ?? 0;

  const setFilter = (key: keyof typeof filters, value: string) => {
    setFilters((f) => ({ ...f, [key]: value || undefined }));
    setPage(1);
  };
  // Un groupe ne porte que sur les sites avec GE ; un autre verdict ou un point bloquant resté actif donnerait une liste vide.
  const setGroupe = (g: CphGroupe | undefined) => {
    setFilters((f) => ({ ...f, controle: g, ...(g ? { perimetre: "GE" as const, statut: undefined, ...(g === "NON_CONTROLE" ? {} : { blocage: undefined, diag: undefined }) } : {}) }));
    setPage(1);
  };
  const setFiltreAvance = (key: "statut" | "blocage" | "diag" | "perimetre", value: string) => {
    setFilters((f) => ({ ...f, [key]: value || undefined, ...(value && f.controle && !(f.controle === "NON_CONTROLE" && key === "blocage") && !(key === "perimetre" && value === "GE") ? { controle: undefined } : {}) }));
    setPage(1);
  };
  const effacerFiltres = () => { setFilters({ perimetre: "GE" }); setSiteInput(""); setPage(1); };
  const choosePeriod = (start: string, end: string) => { setPeriod({ start, end }); setPage(1); };

  async function handleExport(kind: "controle" | "anomalies") {
    setExporting(kind);
    setExportError(null);
    try {
      const blob = await exportCph(kind, params);
      downloadBlob(blob, `${kind === "controle" ? "controle_complet_cph" : "anomalies_fuel"}_${period.start}_${period.end}.csv`);
    } catch (e) {
      setExportError(apiError(e));
    } finally {
      setExporting(null);
    }
  }

  const ouvrirAction = (cible: CibleAction) => {
    if (cible === "conso") onSuiviConso?.({ debut: period.start, fin: period.end });
    else setModal(cible === "observations" ? "import" : cible);
  };
  const handlers: PrepHandlers = {
    onAbaque: () => setModal("abaque"),
    onReferentiel: () => setModal("referentiel"),
    onObservations: () => setModal("import"),
  };

  const data = q.data;
  const s = data?.synthesis;
  const meta = data?.meta;
  const suivi = data?.comparaison?.source === "CONSO_RETENUE";       // chiffres de Suivi Conso Fuel ; sinon bilan de stock du moteur CPH
  const attente = q.isPlaceholderData;                                 // les chiffres affichés sont encore ceux de la période d'avant
  const rows = data?.data ?? [];
  const sortedRuntimeSources = useMemo(() => data?.filters.runtime_sources ?? [], [data?.filters.runtime_sources]);
  const advancedCount = [filters.perimetre !== "GE", filters.statut, filters.blocage, filters.diag, filters.country, filters.zone, filters.runtime_source, filters.power_source, filters.cph_status,
    filters.dispo_runtime, filters.correspondance, filters.curve_source_status, filters.motif_cph].filter(Boolean).length;
  const presetActive = presets.find((p) => p.start === period.start && p.end === period.end)?.label ?? "";
  const finMois = isoDate(new Date(Number(period.start.slice(0, 4)), Number(period.start.slice(5, 7)), 0));
  const titrePeriode = presetActive.endsWith("(en cours)") ? presetActive : presetActive === "Mois en cours" && period.end !== finMois ? `${periodLabel(period.start, finMois)}, jusqu'au ${fmtDate(period.end).slice(0, 5)}` : periodLabel(period.start, period.end);
  const moisAffiche = !periodError && !titrePeriode.includes("→");   // dates libres : elles sont déjà dans la ligne du dessous
  const montrerDates = datesLibres || !presetActive;
  const dateChamp: CSSProperties = { border: "none", outline: "none", background: "transparent", fontSize: 12.5, fontWeight: 700, color: FT.text };
  const caseBandeau: CSSProperties = { display: "flex", alignItems: "center", gap: 7, border: `1px solid ${FT.border}`, background: FT.slateL, borderRadius: 9, padding: "5px 10px" };
  const blocages = s?.blocages ?? [];
  const sansVerdict = s ? s.donnees_incompletes + s.rapprochement_cph_non_calcule : undefined;

  const regle = useMemo(() => ({ unique: !!s?.certification_unique || !!data?.comparaison?.bilans_terrain, analyse: !!s?.analyse }), [s?.certification_unique, s?.analyse, data?.comparaison?.bilans_terrain]);

  return (
    <RegleCph.Provider value={regle}>
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <header style={{ background: FT.headerGrad, color: FT.textOnDark, borderRadius: FT.radius, padding: "16px 20px 0", display: "grid", gap: 12 }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
          <div style={{ flex: "1 1 320px" }}>
            <h1 style={{ margin: 0, fontSize: 19, fontWeight: 800, letterSpacing: "-.01em", color: "inherit" }}>ESCO SN · Contrôle CPH{moisAffiche ? ` — ${titrePeriode}` : ""}</h1>
            <div style={{ fontSize: 12.5, color: FT.textOnDarkSub, marginTop: 4 }}>
              {periodError ? "Période n.d." : `Du ${fmtDate(period.start)} au ${fmtDate(period.end)}`}
              {data?.pagination ? ` · ${data.pagination.total.toLocaleString("fr-FR")} sites` : ""} · {suivi && !attente ? "mêmes chiffres que Suivi Conso Fuel" : "conso réelle comparée à la conso attendue"}
            </div>
          </div>
          <div style={{ background: "#fff", borderRadius: 10, color: FT.text, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <label style={caseBandeau} title="Période du contrôle (92 jours au plus)">
              <CalendarRange size={14} color={FT.textSub} aria-hidden />
              <select aria-label="Période" value={montrerDates ? "libre" : presetActive} style={{ ...dateChamp, cursor: "pointer" }}
                onChange={(e) => {
                  if (e.target.value === "libre") { setDatesLibres(true); return; }
                  setDatesLibres(false);
                  const p = presets.find((x) => x.label === e.target.value);
                  if (p) choosePeriod(p.start, p.end);
                }}>
                {presets.map((p) => <option key={p.label} value={p.label}>{libellePeriode(p)}</option>)}
                <option value="libre">Période personnalisée…</option>
              </select>
            </label>
            {montrerDates && (
              <div style={caseBandeau}>
                <input aria-label="Date de début" type="date" value={period.start} max={period.end} onChange={(e) => choosePeriod(e.target.value, period.end)} style={dateChamp} />
                <span aria-hidden style={{ color: FT.textSub, fontSize: 12 }}>→</span>
                <input aria-label="Date de fin" type="date" value={period.end} min={period.start} onChange={(e) => choosePeriod(period.start, e.target.value)} style={dateChamp} />
              </div>
            )}
          </div>
          <SourcePill label="Snowflake" status={sources?.snowflake} />
          <SourcePill label="ENOC" status={sources?.enoc} />
          {onActualiser && <button type="button" onClick={() => actu.lancer(onActualiser)} style={actionContour}>{actualisation || q.isFetching ? "Actualisation…" : "Actualiser"}</button>}
          {actu.modal}
          <button type="button" onClick={() => handleExport("anomalies")} disabled={!!exporting || !!periodError} style={{ ...actionContour, opacity: exporting ? 0.6 : 1 }} title="Export CSV des anomalies Fuel">
            {exporting === "anomalies" ? "Export en cours…" : "Anomalies Fuel"}
          </button>
          <button type="button" onClick={() => handleExport("controle")} disabled={!!exporting || !!periodError} style={{ ...actionPleine, opacity: exporting ? 0.6 : 1 }} title="Export CSV du contrôle complet">
            {exporting === "controle" ? "Export en cours…" : "Exporter le contrôle"}
          </button>
        </div>
        <nav aria-label="Aides du contrôle CPH" style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 4, borderTop: "1px solid rgba(255,255,255,.16)" }}>
          <button type="button" onClick={() => setModal("blocages")} disabled={!s} style={lienBandeau}>
            <HelpCircle size={14} aria-hidden /> Pourquoi des sites sans contrôle ?{sansVerdict !== undefined ? ` (${sansVerdict.toLocaleString("fr-FR")})` : ""}
          </button>
          <button type="button" onClick={() => setModal("preparation")} disabled={!meta} style={lienBandeau}>
            <ListChecks size={14} aria-hidden /> Préparation des données{meta ? ` (${prepItems(meta, handlers, suivi).filter((i) => i.ready).length}/5)` : ""}
          </button>
          {onSuiviConso && !periodError && <button type="button" onClick={() => ouvrirAction("conso")} style={lienBandeau} title="Même période, mêmes chiffres : stocks, livraisons et détail du calcul">
            <Fuel size={14} aria-hidden /> Voir dans Suivi Conso Fuel
          </button>}
          <button type="button" onClick={() => setModal("how")} style={lienBandeau}>
            <Info size={14} aria-hidden /> Comment c'est calculé ?
          </button>
        </nav>
      </header>
      {periodError && <div role="alert" style={{ color: FT.red, fontSize: 12.5 }}>{periodError}</div>}
      {exportError && <div role="alert" style={{ color: FT.red, fontSize: 12.5 }}>Export impossible : {exportError}</div>}

      <AlertesCph meta={meta} handlers={handlers} />
      <LectureKpis s={s} suivi={suivi} charge={attente} groupe={filters.controle} onGroupe={(g) => setGroupe(filters.controle === g ? undefined : g)} />
      {enAttente > 0 && !attente && (
        <div role="status" style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12.5, fontWeight: 700, color: FT.text, padding: "10px 16px", borderRadius: FT.radius, background: FT.blueL }}>
          <Info size={15} color={FT.blue} aria-hidden />
          <span>Lecture des relevés ENOC de {nSites(enAttente)} : les chiffres se mettent à jour automatiquement, comme dans Suivi Conso Fuel.</span>
        </div>
      )}
      {data?.comparaison?.source === "STOCK_CPH" && !attente && (
        <div role="note" style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12.5, color: FT.textMid, padding: "10px 16px", borderRadius: FT.radius, background: "#fffbe6", border: "1px solid #ffe58f" }}>
          <Info size={15} color={FT.orange} aria-hidden />
          <span>{data.comparaison.motif ? `${majuscule(data.comparaison.motif)}. ` : ""}Seuls les sites dont les relevés ont été importés sont comparés.</span>
        </div>
      )}

      <Card padded={false} style={{ padding: "14px 0 12px" }}>
        <div style={{ padding: "0 16px" }}>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}>
          <GroupeButtons value={filters.controle} onChange={setGroupe} s={s} />
          <div style={{ flex: 1 }} />
          <div style={{ display: "flex", alignItems: "center", gap: 7, ...control, minWidth: 180, flex: "0 1 220px" }}>
            <Search size={14} color={FT.textSub} aria-hidden />
            <input aria-label="Rechercher un site" value={siteInput} onChange={(e) => { setSiteInput(e.target.value); setPage(1); }} placeholder="Site ID ou nom..." style={{ border: "none", outline: "none", background: "transparent", flex: 1, fontSize: 12.5, minWidth: 0 }} />
          </div>
          <button type="button" aria-expanded={showMoreFilters || advancedCount > 0} aria-controls="cph-more-filters" onClick={() => setShowMoreFilters((v) => !v)} style={btn} title="Verdict, point bloquant, périmètre, pays, zone, sources, calcul CPH">
            <SlidersHorizontal size={13} aria-hidden /> Filtres{advancedCount > 0 ? ` (${advancedCount})` : ""}
          </button>
          <button type="button" aria-pressed={detailedView} onClick={() => setDetailedView((v) => !v)} style={{ ...btn, ...(detailedView ? { background: FT.navy, color: "#fff", borderColor: FT.navy } : {}) }}>
            <Columns3 size={13} aria-hidden /> {detailedView ? "Vue simple" : "Toutes les colonnes"}
          </button>
        </div>
        {(showMoreFilters || advancedCount > 0) && (
          <div id="cph-more-filters" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 12, padding: 10, borderRadius: 10, background: FT.cardAlt, border: `1px solid ${FT.border}` }}>
            <select aria-label="Périmètre" value={filters.perimetre ?? ""} onChange={(e) => setFiltreAvance("perimetre", e.target.value)} style={control}>
              <option value="GE">Sites avec GE (calculés){s ? ` (${s.sites})` : ""}</option>
              <option value="SANS_GE">Sans GE confirmé (hors calcul){s?.sites_sans_ge !== undefined ? ` (${s.sites_sans_ge})` : ""}</option>
              <option value="">Tout le parc{s?.sites_total !== undefined ? ` (${s.sites_total})` : ""}</option>
            </select>
            <select aria-label="Verdict du rapprochement" value={filters.statut ?? ""} onChange={(e) => setFiltreAvance("statut", e.target.value)} style={control}>
              <option value="">Verdict : tous</option>
              {optionsVerdict(s).map((o) => <option key={o.key} value={o.key}>{o.label}{o.n !== undefined ? ` (${o.n.toLocaleString("fr-FR")})` : ""}</option>)}
            </select>
            <select aria-label="Point bloquant" value={filters.blocage ?? ""} onChange={(e) => setFiltreAvance("blocage", e.target.value)} style={{ ...control, maxWidth: 300 }}>
              <option value="">Point bloquant : tous</option>
              {blocages.map((b) => <option key={b.code} value={b.code}>{b.label} ({b.sites})</option>)}
              {filters.blocage && !blocages.some((b) => b.code === filters.blocage) && <option value={filters.blocage}>{filters.blocage}</option>}
            </select>
            <select aria-label="Tri du tableau" value={parEcart ? "ecart" : "site"} onChange={(e) => { setParEcart(e.target.value === "ecart"); setPage(1); }} style={control}>
              <option value="ecart">Tri : plus gros écarts d'abord</option>
              <option value="site">Tri : ordre des sites</option>
            </select>
            <select aria-label="Pays" value={filters.country ?? ""} onChange={(e) => setFilter("country", e.target.value)} style={control}>
              <option value="">Pays : tous</option>
              {(data?.filters.countries ?? []).map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select aria-label="Zone" value={filters.zone ?? ""} onChange={(e) => setFilter("zone", e.target.value)} style={control}>
              <option value="">Zone : toutes</option>
              {(data?.filters.zones ?? []).map((z) => <option key={z} value={z}>{z}</option>)}
            </select>
            <select aria-label="Source des heures de marche" value={filters.runtime_source ?? ""} onChange={(e) => setFilter("runtime_source", e.target.value)} style={control}>
              <option value="">Source heures de marche : toutes</option>
              {sortedRuntimeSources.map((r) => <option key={r} value={r}>{RUNTIME_SOURCE_LABELS[r] ?? r}</option>)}
            </select>
            <select aria-label="Source de la puissance" value={filters.power_source ?? ""} onChange={(e) => setFilter("power_source", e.target.value)} style={control}>
              <option value="">Source puissance : toutes</option>
              {(data?.filters.power_sources ?? []).map((p) => <option key={p} value={p}>{POWER_SOURCE_LABELS[p] ?? p}</option>)}
            </select>
            <select aria-label="Calcul du CPH" value={filters.cph_status ?? ""} onChange={(e) => setFilter("cph_status", e.target.value)} style={control}>
              <option value="">Calcul CPH : tous</option>
              {Object.entries(CPH_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select aria-label="Disponibilité runtime" value={filters.dispo_runtime ?? ""} onChange={(e) => setFilter("dispo_runtime", e.target.value)} style={control}>
              <option value="">Disponibilité runtime : toutes</option>
              <option value="90+">≥ 90 %</option><option value="50+">≥ 50 %</option><option value="lt50">&lt; 50 %</option><option value="aucune">aucune source retenue</option>
            </select>
            <select aria-label="Statut mapping" value={filters.correspondance ?? ""} onChange={(e) => setFilter("correspondance", e.target.value)} style={control}>
              <option value="">Statut mapping : tous</option>
              {Object.keys(MATCH_LABELS).map((k) => <option key={k} value={k}>{k}{s?.correspondances ? ` (${s.correspondances[k as keyof typeof MATCH_LABELS] ?? 0})` : ""}</option>)}
            </select>
            <select aria-label="Statut courbe" value={filters.curve_source_status ?? ""} onChange={(e) => setFilter("curve_source_status", e.target.value)} style={control}>
              <option value="">Statut courbe : tous</option>
              {["VALIDE_CONSTRUCTEUR", "HISTORIQUE_A_VALIDER", "ARCHIVE", "DISTRIBUTEUR"].map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
            <select aria-label="Motif CPH" value={filters.motif_cph ?? ""} onChange={(e) => setFilter("motif_cph", e.target.value)} style={control}>
              <option value="">Motif CPH : tous</option>
              {Object.keys(MOTIF_LABELS).map((k) => <option key={k} value={k}>{k}{s?.motifs_cph ? ` (${s.motifs_cph[k as keyof typeof MOTIF_LABELS] ?? 0})` : ""}</option>)}
            </select>
            {advancedCount > 0 && <button type="button" onClick={effacerFiltres} style={btn}><XCircle size={13} aria-hidden /> Effacer les filtres</button>}
          </div>
        )}
        </div>

        {q.isLoading ? (
          <div style={{ padding: "0 16px" }}><Skeleton h={420} /></div>
        ) : q.isError ? (
          <div role="alert" style={{ color: FT.red, fontSize: 13, padding: "0 16px" }}>Calcul impossible : {apiError(q.error)}</div>
        ) : rows.length === 0 ? (
          <EmptyState icon={<Gauge size={20} />} title="Aucun site" subtitle={filters.controle || advancedCount || siteInput ? "Aucun site ne correspond à ces filtres." : "Aucun site avec GE sur ce périmètre, ou les données Snowflake ne sont pas encore synchronisées."} />
        ) : (
          <>
            <div style={{ overflow: "auto", maxHeight: 640, borderTop: `1px solid ${FT.border}`, borderBottom: `1px solid ${FT.border}`, opacity: q.isFetching ? 0.6 : 1 }} aria-busy={q.isFetching}>
              {detailedView ? <LegacyTable rows={rows} suivi={suivi} onDetail={setDetailSite} /> : <SimpleTable rows={rows} suivi={suivi} parEcart={parEcart} onDetail={setDetailSite} onAction={ouvrirAction} />}
            </div>
            {data && (
              <div style={{ padding: "0 16px" }}>
              <Pager
                page={data.pagination.page}
                totalPages={data.pagination.totalPages}
                hasPrev={data.pagination.hasPrev}
                hasNext={data.pagination.hasNext}
                onPrev={() => setPage((p) => Math.max(1, p - 1))}
                onNext={() => setPage((p) => p + 1)}
                pageSize={limit}
                onPageSizeChange={(n) => { setLimit(n); setPage(1); }}
                pageSizeOptions={[25, 50, 100, 200]}
              />
              </div>
            )}
          </>
        )}
      </Card>

      {s && meta ? (
        <QualiteCalcul s={s} meta={meta} suivi={suivi} perimetre={data?.perimetre_ge} cible={data?.cible_verdict} comparaison={data?.comparaison} onPreparation={() => setModal("preparation")} handlers={handlers}>
          {!periodError && <FilePlaquesPanel start={period.start} end={period.end} />}
        </QualiteCalcul>
      ) : !periodError && <FilePlaquesPanel start={period.start} end={period.end} />}

      {detailSite && <SiteDetailModal siteId={detailSite} start={period.start} end={period.end} onClose={() => setDetailSite(null)} />}
      {modal === "preparation" && meta && <PreparationModal meta={meta} handlers={handlers} suivi={suivi} onClose={() => setModal(null)} />}
      {modal === "blocages" && s && (
        <BlocagesModal s={s} active={filters.blocage} onSelect={(v) => setFiltreAvance("blocage", v)} activeDiag={filters.diag} onDiag={(v) => setFiltreAvance("diag", v)} suivi={suivi} onAction={ouvrirAction} onClose={() => setModal(null)} />
      )}
      {modal === "how" && <HowItWorksModal onClose={() => setModal(null)} ruleVersion={meta?.rule_version} suivi={suivi} />}
      {modal === "import" && (
        <ObservationImportModal
          onClose={() => setModal(null)}
          onImported={() => qc.invalidateQueries({ queryKey: ["cph-period"] })}
          onOpenAbaque={() => setModal("abaque")}
        />
      )}
      {modal === "abaque" && (
        <AbaqueImportModal
          onClose={() => setModal(null)}
          canValidate={meta?.can_validate ?? true}
          onOpenReferentiel={() => setModal("referentiel")}
        />
      )}
      {modal === "referentiel" && <ReferentielModal onClose={() => setModal(null)} />}
    </div>
    </RegleCph.Provider>
  );
}
