// src/features/estimation/EstimationPage.tsx

import { useMemo, useState, useEffect, useRef } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import {
  Calculator, CalendarDays, ChevronDown, ChevronLeft, ChevronRight,
  CheckCircle2, XCircle, Download,
  Zap, Server, BarChart3, HelpCircle, Loader2,
  TrendingUp,
  Upload, ArrowLeftRight, FileSpreadsheet,
} from "lucide-react";
import * as XLSX from "xlsx";
import { useSearchParams } from "react-router-dom";
import { api } from "@/services/api";
import CoefficientsPanel from "@/features/grid-v11/CoefficientsPanel";
import DetailCalculTab, { FicheCalculDialog } from "@/features/estimation/DetailCalculTab";
import NouveauCalculTab from "@/features/estimation/NouveauCalculTab";
import MethodeCalculTab from "@/features/estimation/MethodeCalculTab";
import { CarteCliquable, ExplicationProvider } from "@/components/Explication";
import { disponibiliteSource, explicationSourceLot, perimetreLot, type SourceLot } from "@/features/estimation/explicationsLot";
import FiabiliteTab from "@/features/estimation/FiabiliteTab";
import {
  ChoisirMoisDialog, LancerEstimationDialog, ProgressBar, StatusBadge, dernierLot, enCours, libelleLot, majuscule, nbTraites,
} from "@/features/estimation/LotsEstimation";
import SansSourceDialog from "@/features/estimation/SansSourceDialog";
import { ActionsBandeau, BoutonBandeau, OngletsBandeau } from "@/components/ActionsBandeau";
import { GrilleKpi } from "@/components/CarteKpi";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import ComparaisonFactureBloc from "@/features/estimation/ComparaisonFactureBloc";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

import {
  EstimationBatch, EstimationResult,
  fetchBatches, fetchBatchStatus, fetchResults,
  HistoryImportResult, importEstimationHistory, launchBatch, arreterBatch, supprimerBatch,
  ExternalImportResult, CompareData, importExternalEstimation, fetchComparison,
  fetchControle, fetchSourcesLot, ControleAPosteriori, ControleIndicateurs,
} from '@/features/estimation/api'




// ─── Helpers ──────────────────────────────────────────────────────────────────
const fmt = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
import { SOURCE_PROPOSEE, composantesMontant, detailProposition } from "@/features/estimation/calculTexte";
const fmtM = (v: string | number | null) => {
  if (v === null || v === undefined) return "—";
  const n = Number(v);
  if (isNaN(n)) return "—";
  if (Math.abs(n) >= 1_000_000) return `${fmt.format(Math.round(n / 1_000_000))} M`;
  if (Math.abs(n) >= 1_000) return `${fmt.format(Math.round(n / 1_000))} k`;
  return fmt.format(Math.round(n));
};
const money = (v: string | number | null) =>
  v === null || v === undefined || Number(v) === 0 ? "—" : `${fmt.format(Math.round(Number(v)))} F`;

// ─── Source config ────────────────────────────────────────────────────────────
const SOURCE_CONFIG: Record<string, { label: string; color: string; bg: string; border: string; icon: React.ReactNode }> = {
  ACM:        { label: "ACM",        color: "#059669", bg: "#f0fdf4", border: "#bbf7d0", icon: <Zap size={11}/> },
  GRID:       { label: "Grid",       color: "#0891b2", bg: "#f0f9ff", border: "#bae6fd", icon: <Server size={11}/> },
  HISTO:      { label: "Historique", color: "#7c3aed", bg: "#faf5ff", border: "#ddd6fe", icon: <BarChart3 size={11}/> },
  NC:         { label: "NC",         color: "#dc2626", bg: "#fef2f2", border: "#fecaca", icon: <XCircle size={11}/> },
  HORS_SCOPE: { label: "Hors scope", color: "#94a3b8", bg: "#f8fafc", border: "#e2e8f0", icon: <HelpCircle size={11}/> },
  THEORIQUE:  { label: "Théorique",  color: "#d97706", bg: "#fffbeb", border: "#fde68a", icon: <Calculator size={11}/> },
  TARGET:     { label: "Cible",      color: "#1e3a8a", bg: "#eff6ff", border: "#bfdbfe", icon: <TrendingUp size={11}/> },
};

function SourceBadge({ source }: { source: string }) {
  const cfg = SOURCE_CONFIG[source] ?? SOURCE_CONFIG["NC"];
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 4,
      fontSize: 11, fontWeight: 700,
      color: cfg.color, background: cfg.bg,
      border: `1px solid ${cfg.border}`,
      borderRadius: 6, padding: "2px 8px",
    }}>
      {cfg.icon} {cfg.label}
    </span>
  );
}

// ─── Étape de la cascade v1.0 ─────────────────────────────────────────────────
const ETAPE_LABEL: Record<string, string> = {
  "0": "Hors périmètre", "1": "Mesure × K", "2a": "Historique (mesure rejetée)", "2b": "Historique",
  "3": "Mesure corroborée × K", "4": "Théorique", NC: "Non calculable",
};
const CONFIANCE_COLOR: Record<string, string> = { A: "#059669", B: "#d97706", C: "#dc2626" };
const LOAD_LABEL: Record<string, string> = {
  ACM: "énergie ACM", LOAD_DC: "load du mois (Snowflake)", PWC: "load PwC", PWM: "load PwM", ANALYSIS_LOAD: "load proposé",
  LOAD_M1: "load M−1", TARGET: "cible Aktivco",
};

const pct = (v: number | null | undefined, signe = false) =>
  v == null ? "—" : `${signe && v > 0 ? "+" : ""}${(v * 100).toFixed(1)} %`;

// ─── ES-11 : contrôle a posteriori ────────────────────────────────────────────
function ControleTab({ data, isLoading }: { data: ControleAPosteriori | null; isLoading: boolean }) {
  if (isLoading) return <div style={{ padding: 32, textAlign: "center", color: "#94a3b8", fontSize: 13 }}>Chargement…</div>;
  if (!data) return <div style={{ padding: 32, textAlign: "center", color: "#94a3b8", fontSize: 13 }}>Contrôle indisponible</div>;
  const ligne = (label: string, k: ControleIndicateurs) => (
    <tr key={label} style={{ borderBottom: "1px solid rgba(30,58,138,.05)" }}>
      <td style={{ padding: "8px 14px", fontWeight: 700, fontSize: 12 }}>{label}</td>
      <td style={{ padding: "8px 14px", fontSize: 12 }}>{k.nb_sites}</td>
      <td style={{ padding: "8px 14px", fontSize: 12 }}>{pct(k.biais, true)}</td>
      <td style={{ padding: "8px 14px", fontSize: 12 }}>{pct(k.ecart_median)}</td>
      <td style={{ padding: "8px 14px", fontSize: 12 }}>{pct(k.part_10pct)}</td>
    </tr>
  );
  const th = (h: string) => (
    <th key={h} style={{ padding: "9px 14px", textAlign: "left", fontSize: 10.5, fontWeight: 700, color: "#fff", background: "#1F3864", textTransform: "uppercase", letterSpacing: ".06em" }}>{h}</th>
  );
  return (
    <div style={{ padding: "14px 18px", display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ fontSize: 12, color: "#64748b" }}>
        Provision du mois comparée aux factures <strong>certifiées</strong> attribuées au mois (milieu de période), ramenées au mois.
        {" "}{data.sites_sans_facture_certifiee} sites sans facture certifiée · {data.factures_non_certifiees} factures du mois pas encore certifiées.
      </div>
      {data.global.nb_sites === 0 ? (
        <div style={{ padding: 24, textAlign: "center", color: "#94a3b8", fontSize: 13 }}>Aucune facture certifiée pour ce mois : contrôle non calculable pour l'instant.</div>
      ) : (
        <>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr style={{ background: "#f8faff" }}>{["", "Sites", "Biais", "Écart médian", "À ±10 %"].map(th)}</tr></thead>
            <tbody>
              {ligne("Total", data.global)}
              {Object.entries(data.par_etape).map(([k, v]) => ligne(`Étape ${k}`, v))}
              {Object.entries(data.par_confiance).map(([k, v]) => ligne(`Confiance ${k}`, v))}
            </tbody>
          </table>
          <div style={{ fontSize: 12, color: data.c25.conforme === false ? "#dc2626" : "#059669", fontWeight: 700 }}>
            C25 — provision HTVA {money(String(data.c25.provision_htva))} face au certifié {money(String(data.c25.certifie_htva))} :
            écart {pct(data.c25.ecart, true)} (tolérance ±{(data.c25.tolerance * 100).toFixed(0)} %)
          </div>
          {data.provision_validee && (
            <div style={{ fontSize: 12, color: data.provision_validee.conforme === false ? "#dc2626" : "#059669", fontWeight: 700 }}>
              {data.provision_validee.validee ? "Provision validée par le Grid Manager" : "Provision avec les ajustements saisis (pas encore validée)"}{" "}
              {money(String(data.provision_validee.provision_htva))} face au certifié {money(String(data.provision_validee.certifie_htva))} :
              écart {pct(data.provision_validee.ecart, true)} · {data.provision_validee.nb_ajustes} site(s) ajusté(s)
            </div>
          )}
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr style={{ background: "#f8faff" }}>{["Site", "Étape", "Estimé", "Facturé", "Écart", ...(data.comparaison_facture?.fichier_importe ? ["Fichier estimé", "Écart fichier"] : [])].map(th)}</tr></thead>
            <tbody>
              {data.sites.slice(0, 50).map(x => (
                <tr key={x.site_id} style={{ borderBottom: "1px solid rgba(30,58,138,.05)" }}>
                  <td style={{ padding: "7px 14px", fontSize: 12, fontWeight: 700 }}>{x.site_id}</td>
                  <td style={{ padding: "7px 14px", fontSize: 12 }}>{x.etape ?? "—"} {x.confiance ? `· ${x.confiance}` : ""}</td>
                  <td style={{ padding: "7px 14px", fontSize: 12 }}>{x.estime_kwh != null ? `${fmt.format(Math.round(x.estime_kwh))} kWh` : "—"}</td>
                  <td style={{ padding: "7px 14px", fontSize: 12 }}>{x.facture_kwh != null ? `${fmt.format(Math.round(x.facture_kwh))} kWh` : "—"}</td>
                  <td style={{ padding: "7px 14px", fontSize: 12, color: x.ecart != null && Math.abs(x.ecart) > 0.1 ? "#dc2626" : "#0f172a" }}>{pct(x.ecart, true)}</td>
                  {data.comparaison_facture?.fichier_importe && <>
                    <td style={{ padding: "7px 14px", fontSize: 12 }}>{x.externe_kwh != null ? `${fmt.format(Math.round(x.externe_kwh))} kWh` : "—"}</td>
                    <td style={{ padding: "7px 14px", fontSize: 12, color: x.ecart_externe != null && Math.abs(x.ecart_externe) > 0.1 ? "#dc2626" : "#0f172a" }}>{pct(x.ecart_externe, true)}</td>
                  </>}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}

function EtapeCell({ r }: { r: EstimationResult }) {
  if (!r.etape) return <span style={{ color: "#94a3b8" }}>—</span>;
  return (
    <div>
      <div style={{ fontSize: 12, fontWeight: 700, color: "#0f172a", whiteSpace: "nowrap" }}>
        {r.etape} · {ETAPE_LABEL[r.etape] ?? r.etape}
        {r.confiance && (
          <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 800, color: CONFIANCE_COLOR[r.confiance] ?? "#64748b" }}>
            confiance {r.confiance}
          </span>
        )}
      </div>
      {(r.k_utilise || r.load_source) && (
        <div style={{ fontSize: 10, color: "#64748b", fontFamily: "'JetBrains Mono', monospace" }}>
          {r.k_utilise ? `K ${Number(r.k_utilise).toFixed(4)} (${r.k_source === "SITE" ? `site, ${r.k_periodes} pér.` : "réseau"})` : ""}
          {r.load_source && (r.etape === "4" || r.etape === "NC") ? `rang ${r.load_rang} · ${LOAD_LABEL[r.load_source] ?? r.load_source}${r.f_utilise ? ` × F ${Number(r.f_utilise).toFixed(3)}` : ""}` : ""}
        </div>
      )}
      {!!r.indicateurs?.length && (
        <div style={{ fontSize: 10, color: "#94a3b8", fontFamily: "'JetBrains Mono', monospace", whiteSpace: "normal" }}>
          {r.indicateurs.join(" · ")}
        </div>
      )}
    </div>
  );
}

// ─── Fiabilité badge ──────────────────────────────────────────────────────────
function FiabBadge({ v }: { v: string }) {
  const map: Record<string, { label: string; color: string }> = {
    CORRECT:     { label: "✓ Correct",    color: "#059669" },
    NOT_CORRECT: { label: "✗ Incorrect",  color: "#dc2626" },
    MISSING:     { label: "Manquant",     color: "#d97706" },
    NA:          { label: "—",            color: "#94a3b8" },
  };
  const cfg = map[v] ?? { label: v, color: "#94a3b8" };
  return <span style={{ fontSize: 11, fontWeight: 700, color: cfg.color }}>{cfg.label}</span>;
}

// ─── Export ───────────────────────────────────────────────────────────────────
function exportResults(results: EstimationResult[], batch: EstimationBatch) {
  const rows = results.map(r => ({
    "Site ID":           r.site_id,
    "Site Nom":          r.site_name,
    "N° Contrat":        r.numero_compte_contrat,
    "Source":            r.source_utilisee,
    "Étape":             r.etape ?? "",
    "Confiance":         r.confiance ?? "",
    "Indicateurs":       (r.indicateurs ?? []).join(" | "),
    "Mesure FMS brute (kWh)": r.mesure_brute_kwh ?? "",
    "Jours mesurés":     r.mesure_jours ?? "",
    "Historique H (kWh)": r.histo_kwh ?? "",
    "K":                 r.k_utilise ?? "",
    "S":                 r.s_utilise ?? "",
    "Part K2":           r.part_k2 ?? "",
    "Source K":          r.k_source ?? "",
    "Périodes K":        r.k_periodes ?? "",
    "Rang théorique":    r.load_rang ?? "",
    "Source théorique":  r.load_source ?? "",
    "Load (W)":          r.load_w ?? "",
    "F":                 r.f_utilise ?? "",
    "Origine F":         r.f_source ?? "",
    "F site (3 périodes)": r.diagnostic?.f_site ?? "",
    "F site brut":       r.diagnostic?.f_site_brut ?? "",
    "Périodes F site":   (r.diagnostic?.f_site_periodes ?? []).map(([a, b]) => `${a}→${b}`).join(" | "),
    "K brut":            r.k_brut ?? "",
    "Dates périodes K":   (r.diagnostic?.k_periodes ?? []).map(([a, b]) => `${a}→${b}`).join(" | "),
    "Référence R (kWh)": r.diagnostic?.reference_outlier_kwh ?? "",
    "Factures suspectes": (r.diagnostic?.factures_suspectes ?? []).join(" | "),
    "Périmètre":         r.perimetre ?? "",
    "Motif non estimé":  r.motif_nc ?? "",
    "Écart C27":         r.c27_ecart ?? "",
    "Conso estimée (kWh)": Number(r.conso_estimee_kwh) || "",
    "Montant estimé (FCFA)": Number(r.montant_estime) || "",
    "Énergie (FCFA)":    composantesMontant(r).energie ?? "",
    "Prime fixe / abonnement (FCFA)": composantesMontant(r).abonnement ?? "",
    "Cos φ (FCFA)":      composantesMontant(r).cosphi ?? "n.d.",
    "Taux cos φ (%)":    r.taux_cosphi ?? "",
    "Règle cos φ":       r.cosphi_source ?? "",
    "Redevance (FCFA)":  Number(r.montant_redevance) || "",
    "TCO (FCFA)":        Number(r.montant_tco) || "",
    "ACM dispo":         r.acm_disponible ? "Oui" : "Non",
    "Grid dispo":        r.grid_disponible ? "Oui" : "Non",
    "Fiabilité Grid":    r.fiabilite_grid,
    "Ratio kWh/kVAh":    r.fiabilite_ratio ?? "",
    "Histo dispo":       r.histo_disponible ? "Oui" : "Non",
    "Histo conso 30j":   r.histo_conso_30j ?? "",
    "Nb mois histo":     r.histo_nb_mois ?? "",
    "Erreur":            r.error_message ?? "",
  }));

  const wb  = XLSX.utils.book_new();
  const ws  = XLSX.utils.json_to_sheet(rows);
  ws["!cols"] = [
    { wch: 14 }, { wch: 26 }, { wch: 18 }, { wch: 12 },
    { wch: 18 }, { wch: 20 }, { wch: 14 }, { wch: 16 },
    { wch: 16 }, { wch: 10 }, { wch: 10 }, { wch: 10 },
    { wch: 14 }, { wch: 14 }, { wch: 12 }, { wch: 14 },
    { wch: 12 }, { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, "Estimations");
  XLSX.writeFile(wb, `estimation_${batch.label}.xlsx`);
}

// ─── Comparison export ───────────────────────────────────────────────────────
function exportComparaisonChoix(
  data: CompareData,
  choices: Record<string, "enertrack" | "external">,
  batch: EstimationBatch,
) {
  const f = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
  const rows = data.rows.map(r => {
    const src = choices[r.site_id] ?? "enertrack";
    return {
      "Site ID":             r.site_id,
      "Site Nom":            r.site_name,
      "Source retenue":      src === "enertrack" ? "EnerTrack" : "Externe",
      "Conso retenue (kWh)": src === "enertrack" ? (r.enertrack_conso ?? "") : (r.external_conso ?? ""),
      "Montant retenu (F)":  src === "enertrack" ? (r.enertrack_montant ?? "") : (r.external_montant ?? ""),
      "EnerTrack conso":     r.enertrack_conso ?? "",
      "Externe conso":       r.external_conso ?? "",
      "Écart conso %":       r.ecart_conso_pct !== null ? `${r.ecart_conso_pct > 0 ? "+" : ""}${r.ecart_conso_pct.toFixed(1)}%` : "",
      "EnerTrack montant":   r.enertrack_montant ?? "",
      "Externe montant":     r.external_montant ?? "",
      "Match":               r.match ? "✓" : "✗",
    };
  });
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  ws["!cols"] = [{ wch: 14 }, { wch: 26 }, { wch: 14 }, { wch: 18 }, { wch: 18 }, { wch: 16 }, { wch: 16 }, { wch: 12 }, { wch: 18 }, { wch: 18 }, { wch: 8 }];
  XLSX.utils.book_append_sheet(wb, ws, "Comparaison");
  XLSX.writeFile(wb, `comparaison_${batch.label}.xlsx`);
}

// ─── Comparison tab ───────────────────────────────────────────────────────────
const fmtPct = (v: number | null) =>
  v === null ? "—" : `${v > 0 ? "+" : ""}${v.toFixed(1)}%`;

function EcartBadge({ pct }: { pct: number | null }) {
  if (pct === null) return <span style={{ color: "#94a3b8" }}>—</span>;
  const abs = Math.abs(pct);
  const color = abs <= 5 ? "#059669" : abs <= 15 ? "#d97706" : "#dc2626";
  return (
    <span style={{ fontSize: 11, fontWeight: 700, color }}>
      {fmtPct(pct)}
    </span>
  );
}

function MatchBadge({ match }: { match: boolean }) {
  return match
    ? <span style={{ fontSize: 11, fontWeight: 700, color: "#059669", background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 5, padding: "2px 7px" }}>✓ OK</span>
    : <span style={{ fontSize: 11, fontWeight: 700, color: "#dc2626", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 5, padding: "2px 7px" }}>✗ Écart</span>;
}

function ComparisonTab({
  data, isLoading, isError, onRequestImport,
  chosenSource, onChoose, onChooseAll, onExportChoices,
}: {
  data: CompareData | null;
  isLoading: boolean;
  isError: boolean;
  onRequestImport: () => void;
  chosenSource: Record<string, "enertrack" | "external">;
  onChoose: (siteId: string, src: "enertrack" | "external") => void;
  onChooseAll: (src: "enertrack" | "external") => void;
  onExportChoices: () => void;
}) {
  const fmt = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

  if (isLoading) return (
    <div style={{ padding: "40px", textAlign: "center", color: "#94a3b8", fontSize: 13 }}>
      <Loader2 size={20} style={{ animation: "spin 1s linear infinite", display: "block", margin: "0 auto 8px" }}/>
      Chargement de la comparaison…
    </div>
  );

  if (isError) return (
    <div style={{ padding: "40px", textAlign: "center", color: "#dc2626", fontSize: 13 }}>
      Erreur lors du chargement.
    </div>
  );

  if (!data || !data.has_external) return (
    <div style={{ padding: "48px 24px", textAlign: "center" }}>
      <ArrowLeftRight size={40} style={{ display: "block", margin: "0 auto 12px", opacity: .2 }}/>
      <p style={{ fontSize: 14, fontWeight: 600, color: "#334155", marginBottom: 6 }}>
        Aucun fichier externe importé pour cette période
      </p>
      <p style={{ fontSize: 12.5, color: "#64748b", marginBottom: 18 }}>
        Importez un fichier déjà estimé via le bouton <strong>Import fichier estimé</strong> pour comparer les résultats.
      </p>
      <button
        onClick={onRequestImport}
        style={{
          display: "inline-flex", alignItems: "center", gap: 7,
          padding: "10px 20px", borderRadius: 10,
          background: "#0891b2", color: "white", border: "none",
          fontSize: 13, fontWeight: 700, cursor: "pointer",
          boxShadow: "0 4px 12px rgba(8,145,178,.25)",
          fontFamily: "inherit",
        }}
      >
        <FileSpreadsheet size={14}/> Importer maintenant
      </button>
    </div>
  );

  const s = data.score;
  const nEnertrack = data.rows.filter(r => (chosenSource[r.site_id] ?? "enertrack") === "enertrack").length;
  const nExternal  = data.rows.length - nEnertrack;

  return (
    <div>
      {/* Score cards */}
      <div style={{ padding: "16px 18px", borderBottom: "1px solid rgba(30,58,138,.07)" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10, marginBottom: 12 }}>
          {[
            { label: "Sites EnerTrack",   value: s.total_enertrack, color: "#7c3aed" },
            { label: "Sites fichier ext.", value: s.total_external,  color: "#0891b2" },
            { label: "Comparables",        value: s.comparable,      color: "#334155" },
            { label: "Correspondances",    value: s.matched,         color: "#059669" },
          ].map(k => (
            <div key={k.label} style={{
              background: "#f8faff", borderRadius: 10, padding: "12px 14px",
              border: "1px solid rgba(30,58,138,.07)",
            }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: ".07em", marginBottom: 4 }}>
                {k.label}
              </div>
              <div style={{ fontVariantNumeric: "tabular-nums", fontSize: 22, fontWeight: 800, color: k.color }}>
                {k.value.toLocaleString("fr-FR")}
              </div>
            </div>
          ))}
        </div>
        {/* Score bar — aucun site comparable : « non calculable » (pas 0 %) */}
        {s.match_pct == null ? (
          <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", borderRadius: 10, background: "#f8fafc", border: "1px solid #e2e8f0" }}>
            <div style={{ fontVariantNumeric: "tabular-nums", fontSize: 16, fontWeight: 800, color: "#64748b", flexShrink: 0 }}>
              Non calculable
            </div>
            <div style={{ fontSize: 11.5, color: "#64748b" }}>
              aucun site comparable entre l'estimation EnerTrack et le fichier
            </div>
          </div>
        ) : (() => {
          const pct = s.match_pct;
          const tone = pct >= 90 ? ["#f0fdf4", "#bbf7d0", "#059669"] : pct >= 70 ? ["#fffbeb", "#fde68a", "#d97706"] : ["#fef2f2", "#fecaca", "#dc2626"];
          return (
            <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", borderRadius: 10, background: tone[0], border: `1px solid ${tone[1]}` }}>
              <div style={{ flex: 1 }}>
                <div style={{ height: 8, background: "rgba(0,0,0,.06)", borderRadius: 99, overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${pct}%`, borderRadius: 99, background: tone[2], transition: "width .4s" }}/>
                </div>
              </div>
              <div style={{ fontVariantNumeric: "tabular-nums", fontSize: 20, fontWeight: 800, color: tone[2], flexShrink: 0 }}>
                {pct.toFixed(1)}%
              </div>
              <div style={{ fontSize: 11.5, color: "#64748b", flexShrink: 0 }}>
                de correspondance (seuil ±{s.threshold_pct}% conso)
              </div>
            </div>
          );
        })()}
      </div>

      {/* Selection toolbar */}
      {data.rows.length > 0 && (
        <div style={{ padding: "10px 18px", borderBottom: "1px solid rgba(30,58,138,.07)", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: "#64748b", marginRight: 2 }}>Sélection :</span>
          {(["enertrack", "external"] as const).map(src => (
            <button
              key={src}
              onClick={() => onChooseAll(src)}
              style={{
                padding: "5px 12px", borderRadius: 8, border: "1.5px solid",
                fontSize: 11, fontWeight: 700, cursor: "pointer",
                background: "white",
                color: src === "enertrack" ? "#7c3aed" : "#0891b2",
                borderColor: src === "enertrack" ? "#7c3aed" : "#0891b2",
                fontFamily: "inherit",
              }}
            >
              Tout {src === "enertrack" ? "EnerTrack" : "Externe"}
            </button>
          ))}
          <div style={{ flex: 1 }}/>
          <span style={{ fontSize: 11, color: "#64748b" }}>
            <span style={{ fontWeight: 700, color: "#7c3aed" }}>{nEnertrack}</span> EnerTrack ·{" "}
            <span style={{ fontWeight: 700, color: "#0891b2" }}>{nExternal}</span> Externe
          </span>
          <button
            onClick={onExportChoices}
            style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "6px 14px", borderRadius: 8, border: "none",
              background: "#0B1F4D", color: "white",
              fontSize: 11.5, fontWeight: 700, cursor: "pointer",
              boxShadow: "none",
              fontFamily: "inherit",
            }}
          >
            <Download size={12}/> Exporter les choix
          </button>
        </div>
      )}

      {/* Comparison table */}
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: "#1F3864" }}>
              {["Site", "EnerTrack conso", "Fichier ext. conso", "Écart conso", "EnerTrack montant", "Fichier ext. montant", "Écart montant", "Match", "Source retenue"].map(h => (
                <th key={h} style={{ padding: "9px 12px", textAlign: "left", fontSize: 10, fontWeight: 700, color: "#fff", textTransform: "uppercase", letterSpacing: ".06em", whiteSpace: "nowrap" }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.length === 0 ? (
              <tr><td colSpan={9} style={{ padding: "32px", textAlign: "center", color: "#94a3b8", fontSize: 13 }}>Aucune donnée</td></tr>
            ) : (
              data.rows.map(r => {
                const chosen = chosenSource[r.site_id] ?? "enertrack";
                return (
                  <tr key={r.site_id} className="ep-row" style={{ borderBottom: "1px solid rgba(30,58,138,.05)" }}>
                    <td style={{ padding: "9px 12px", minWidth: 130 }}>
                      <div style={{ fontWeight: 700, fontSize: 12.5, color: "#0f172a" }}>{r.site_id}</div>
                      <div style={{ fontSize: 10.5, color: "#94a3b8", maxWidth: 120, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.site_name}</div>
                      {r.enertrack_source && <SourceBadge source={r.enertrack_source} />}
                    </td>
                    <td style={{ padding: "9px 12px", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", fontSize: 13, fontWeight: 800, color: chosen === "enertrack" ? "#7c3aed" : "#94a3b8", opacity: chosen === "enertrack" ? 1 : 0.45 }}>
                      {r.enertrack_conso !== null ? `${fmt.format(Math.round(r.enertrack_conso))} kWh` : <span style={{ color: "#94a3b8", fontFamily: "'DM Sans'" }}>—</span>}
                    </td>
                    <td style={{ padding: "9px 12px", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", fontSize: 13, fontWeight: 800, color: chosen === "external" ? "#0891b2" : "#94a3b8", opacity: chosen === "external" ? 1 : 0.45 }}>
                      {r.external_conso !== null ? `${fmt.format(Math.round(r.external_conso))} kWh` : <span style={{ color: "#94a3b8", fontFamily: "'DM Sans'" }}>—</span>}
                    </td>
                    <td style={{ padding: "9px 12px", whiteSpace: "nowrap" }}>
                      <EcartBadge pct={r.ecart_conso_pct} />
                      {r.ecart_conso !== null && (
                        <div style={{ fontSize: 10, color: "#94a3b8" }}>{r.ecart_conso > 0 ? "+" : ""}{fmt.format(Math.round(r.ecart_conso))} kWh</div>
                      )}
                    </td>
                    <td style={{ padding: "9px 12px", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", fontSize: 13, fontWeight: 800, color: chosen === "enertrack" ? "#7c3aed" : "#94a3b8", opacity: chosen === "enertrack" ? 1 : 0.45 }}>
                      {r.enertrack_montant !== null ? `${fmt.format(Math.round(r.enertrack_montant))} F` : <span style={{ color: "#94a3b8", fontFamily: "'DM Sans'" }}>—</span>}
                    </td>
                    <td style={{ padding: "9px 12px", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", fontSize: 13, fontWeight: 800, color: chosen === "external" ? "#0891b2" : "#94a3b8", opacity: chosen === "external" ? 1 : 0.45 }}>
                      {r.external_montant !== null ? `${fmt.format(Math.round(r.external_montant))} F` : <span style={{ color: "#94a3b8", fontFamily: "'DM Sans'" }}>—</span>}
                    </td>
                    <td style={{ padding: "9px 12px", whiteSpace: "nowrap" }}>
                      <EcartBadge pct={r.ecart_montant_pct} />
                      {r.ecart_montant !== null && (
                        <div style={{ fontSize: 10, color: "#94a3b8" }}>{r.ecart_montant > 0 ? "+" : ""}{fmt.format(Math.round(r.ecart_montant))} F</div>
                      )}
                    </td>
                    <td style={{ padding: "9px 12px" }}>
                      <MatchBadge match={r.match} />
                    </td>
                    {/* Source choice toggle */}
                    <td style={{ padding: "9px 12px", whiteSpace: "nowrap" }}>
                      <div style={{ display: "flex", gap: 4 }}>
                        {(["enertrack", "external"] as const).map(src => (
                          <button
                            key={src}
                            onClick={() => onChoose(r.site_id, src)}
                            style={{
                              padding: "4px 9px", borderRadius: 7,
                              border: `1.5px solid ${src === "enertrack" ? "#7c3aed" : "#0891b2"}`,
                              fontSize: 10.5, fontWeight: 700, cursor: "pointer",
                              fontFamily: "inherit",
                              transition: "all .12s",
                              background: chosen === src ? (src === "enertrack" ? "#7c3aed" : "#0891b2") : "white",
                              color: chosen === src ? "white" : (src === "enertrack" ? "#7c3aed" : "#0891b2"),
                            }}
                          >
                            {src === "enertrack" ? "ET" : "Ext"}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
const PARTIES = [
  ["resultats", "Résultats EnerTrack"], ["fiabilite", "Fiabilité et validation", "Fiabilité"], ["detail", "Détail du calcul"], ["comparaison", "Comparaison"],
  ["controle", "Contrôle a posteriori", "Contrôle"], ["coefficients", "Coefficients K · S · F", "Coefficients"], ["nouveau", "Nouveau calcul"],
  ["methode", "Méthode calcul conso"],
] as const;
type EstimationTab = typeof PARTIES[number][0];

/** Part en % entier ; « < 1 % » plutôt que 0 % quand il y a au moins un site. */
const partSites = (n: number, total: number) => (n > 0 && n / total < 0.01 ? "< 1 %" : `${Math.round(n / total * 100)} %`);

export default function EstimationPage() {
  const qc = useQueryClient();

  // Mois affiché : d'office le dernier estimé, puis celui choisi dans la fenêtre « Choisir le mois ».
  const [lotId, setLotId] = useState<number | null>(null);
  const [fenetre, setFenetre] = useState<"mois" | "lancer" | "sans-source" | null>(null);
  const [resultPage,  setResultPage]  = useState(1);
  const [fiche, setFiche] = useState<EstimationResult | null>(null);
  const [filterSource, setFilterSource] = useState("");

  const [showImport,    setShowImport]    = useState(false);
  const [importFile,    setImportFile]    = useState<File | null>(null);
  const [importing,     setImporting]     = useState(false);
  const [importPct,     setImportPct]     = useState(0);
  const [importResult,  setImportResult]  = useState<HistoryImportResult | null>(null);
  const [importError,   setImportError]   = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  // L'onglet peut être ouvert par un lien (?onglet=coefficients|controle|comparaison), p. ex. depuis le Dossier GRID v1.1.
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<EstimationTab>(() => {
    const o = searchParams.get("onglet");
    return PARTIES.find(([k]) => k === o)?.[0] ?? "resultats";
  });
  const [chosenSource, setChosenSource] = useState<Record<string, "enertrack" | "external">>({});

  const [showExternalImport,    setShowExternalImport]    = useState(false);
  const [externalImportFile,    setExternalImportFile]    = useState<File | null>(null);
  const [externalImporting,     setExternalImporting]     = useState(false);
  const [externalImportResult,  setExternalImportResult]  = useState<ExternalImportResult | null>(null);
  const [externalImportError,   setExternalImportError]   = useState<string | null>(null);
  const externalImportInputRef = useRef<HTMLInputElement>(null);

  function ouvrirImportEstime() {
    setShowExternalImport(true); setExternalImportFile(null); setExternalImportResult(null); setExternalImportError(null);
  }

  async function handleExternalImport() {
    if (!externalImportFile) return;
    setExternalImporting(true);
    setExternalImportError(null);
    setExternalImportResult(null);
    try {
      const res = await importExternalEstimation(externalImportFile);
      setExternalImportResult(res);
      qc.invalidateQueries({ queryKey: ["estimation-compare"] });
    } catch (e: any) {
      setExternalImportError(e?.response?.data?.detail || "Erreur lors de l'import.");
    } finally {
      setExternalImporting(false);
    }
  }

  async function handleImportHistory() {
    if (!importFile) return;
    setImporting(true);
    setImportError(null);
    setImportResult(null);
    setImportPct(0);
    try {
      const res = await importEstimationHistory(importFile, setImportPct);
      setImportResult(res);
      qc.invalidateQueries({ queryKey: ["estimation-compare"] });
      const fresh = await batchesQ.refetch();
      const relaunched = fresh.data?.results?.find(b => b.id === res.relaunched?.batch_id);
      if (relaunched) {
        choisirLot(relaunched.id);
        setActiveTab("comparaison");
      }
    } catch (e: any) {
      setImportError(e?.response?.data?.detail || "Erreur lors de l'import.");
    } finally {
      setImporting(false);
    }
  }
 

  // ── Queries
  const batchesQ = useQuery({
    queryKey: ["estimation-batches"],
    queryFn:  fetchBatches,
    refetchInterval: (q) => {
      const inProgress = q.state.data?.results?.some(b => b.status === "RUNNING" || b.status === "PENDING");
      return inProgress ? 3000 : false;
    },
  });

  const batches = useMemo(() => batchesQ.data?.results ?? [], [batchesQ.data]);
  const selectedBatch = batches.find(b => b.id === lotId) ?? null;
  const autreEnCours = batches.find(b => enCours(b) && b.id !== lotId);

  function choisirLot(id: number) {
    setLotId(id); setResultPage(1); setFilterSource(""); setChosenSource({}); setFiche(null);
  }

  // À l'ouverture (ou si le mois affiché vient d'être supprimé) : le dernier mois estimé.
  useEffect(() => {
    if (!selectedBatch && batches.length) choisirLot(dernierLot(batches)!.id);
  }, [batches, selectedBatch]);

  // Polling automatique si le batch sélectionné est en attente ou en cours
  const selectedInProgress = !!selectedBatch && enCours(selectedBatch);
  const statusQ = useQuery({
    queryKey: ["estimation-batch-status", selectedBatch?.id],
    queryFn:  () => fetchBatchStatus(selectedBatch!.id),
    enabled:  selectedInProgress && !selectedBatch?.bloque,   // lot bloqué : la liste suffit (rafraîchie toute seule)
    refetchInterval: 3000,
  });

  // /status/ renvoie un résumé (sans id/year/month) : on relit le batch depuis la liste.
  useEffect(() => {
    if (statusQ.data && statusQ.data.status !== "RUNNING" && statusQ.data.status !== "PENDING") {
      qc.invalidateQueries({ queryKey: ["estimation-batches"] });
      qc.invalidateQueries({ queryKey: ["estimation-compare"] });
    }
  }, [statusQ.data]);

  const resultsQ = useQuery({
    queryKey: ["estimation-results", selectedBatch?.id, resultPage, filterSource],
    queryFn:  () => fetchResults(selectedBatch!.id, resultPage, filterSource || undefined),
    enabled:  !!selectedBatch && selectedBatch.status === "DONE",
    placeholderData: keepPreviousData,
  });

  const compareQ = useQuery({
    queryKey: ["estimation-compare", selectedBatch?.year, selectedBatch?.month],
    queryFn:  () => fetchComparison(selectedBatch!.year, selectedBatch!.month),
    enabled:  !!selectedBatch && selectedBatch.status === "DONE" && activeTab === "comparaison",
    staleTime: 30 * 1000,
  });

  const controleQ = useQuery({
    queryKey: ["estimation-controle", selectedBatch?.id],
    queryFn:  () => fetchControle(selectedBatch!.id),
    enabled:  !!selectedBatch && selectedBatch.status === "DONE" && (activeTab === "controle" || activeTab === "comparaison"),
    staleTime: 30 * 1000,
  });

  // Auto-init choices when comparison data loads (default: all EnerTrack)
  useEffect(() => {
    if (compareQ.data?.rows) {
      setChosenSource(prev => {
        const next: Record<string, "enertrack" | "external"> = {};
        compareQ.data!.rows.forEach(r => {
          next[r.site_id] = prev[r.site_id] ?? "enertrack";
        });
        return next;
      });
    }
  }, [compareQ.data]);

  // Export : charger toutes les pages
  const [exporting, setExporting] = useState(false);
  async function handleExport() {
    if (!selectedBatch) return;
    setExporting(true);
    try {
      let all: EstimationResult[] = [];
      let p = 1;
      while (true) {
        const res = await fetchResults(selectedBatch.id, p, undefined);
        all = [...all, ...res.results];
        if (all.length >= res.count) break;
        p++;
      }
      exportResults(all, selectedBatch);
    } catch (e) {
      toast.error("Export échoué");
    } finally {
      setExporting(false);
    }
  }

  // ── Launch mutation
  const launchMut = useMutation({
    mutationFn: launchBatch,
    onSuccess: async (res) => {
      toast.success(`Estimation ${res.label} lancée`);
      // La liste d'abord : le mois lancé s'affiche avec son avancement, la fenêtre se ferme ensuite.
      await batchesQ.refetch();
      choisirLot(res.batch_id);
      setFenetre(null);
    },
    onError: (e: any) => toast.error(e?.response?.data?.detail || "Erreur au lancement"),
  });

  const arreterMut = useMutation({
    mutationFn: arreterBatch,
    onSuccess: (res) => {
      toast.success(res.detail);
      qc.invalidateQueries({ queryKey: ["estimation-batches"] });
    },
    onError: (e: any) => toast.error(e?.response?.data?.detail || "Erreur à l'arrêt"),
  });

  const supprimerMut = useMutation({
    mutationFn: supprimerBatch,
    onSuccess: (res) => {
      toast.success(res.detail);
      qc.invalidateQueries({ queryKey: ["estimation-batches"] });
    },
    onError: (e: any) => toast.error(e?.response?.data?.detail || "Erreur à la suppression"),
  });

  const results  = resultsQ.data?.results ?? [];
  const totalRes = resultsQ.data?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalRes / 25));

  const inputStyle: React.CSSProperties = {
    background: "#f8faff", border: "1.5px solid #dde5ff",
    borderRadius: 8, padding: "8px 12px",
    fontSize: 13, color: "#1e3a8a",
    fontFamily: "inherit", outline: "none",
  };

  // ── Résumé du batch sélectionné : sites estimés avec chaque source (en grand), et sites qui ont la donnée (en petit)
  const sourcesQ = useQuery({
    queryKey: ["estimation-sources", selectedBatch?.id, selectedBatch?.finished_at],
    queryFn: () => fetchSourcesLot(selectedBatch!.id),
    enabled: selectedBatch?.status === "DONE",
    staleTime: 5 * 60 * 1000,
  });
  const sources = selectedBatch?.status === "DONE" ? sourcesQ.data : undefined;
  const batchKpis = useMemo((): { label: SourceLot; estimes: number; color: string }[] | null => {
    if (!selectedBatch || !selectedBatch.total) return null;
    const b = selectedBatch;
    return ([
      ["ACM", b.count_acm, "#059669"], ["Grid", b.count_grid, "#0891b2"], ["Historique", b.count_histo, "#7c3aed"],
      ["Cible", b.count_target ?? 0, "#1e3a8a"], ["Théorique", b.count_theorique ?? 0, "#d97706"], ["NC", b.count_nc, "#dc2626"],
    ] as const).map(([label, estimes, color]) => ({ label, estimes, color }));
  }, [selectedBatch]);
  const aEstimer = selectedBatch ? perimetreLot(selectedBatch) : 0;

  const montantTotal = useMemo(() =>
    results.reduce((a, r) => a + (Number(r.montant_estime) || 0), 0),
    [results]
  );

  return (
    <ExplicationProvider>
      <style>{`
        .ep * { box-sizing: border-box; }
        @keyframes spin { to { transform: rotate(360deg); } }
        .ep-row { transition: background .12s; }
        .ep-row:hover { background: #f8faff !important; }
        .lot-mois:hover { border-color: #1A56C4 !important; }
        .lot-mois:focus-visible { outline: 2px solid #1A56C4; outline-offset: 2px; }
        .ep input:focus, .ep select:focus {
          outline: none; border-color: #1e3a8a !important;
          box-shadow: 0 0 0 3px rgba(30,58,138,.09) !important;
        }
      `}</style>

      <div className="ep" style={{ display: "flex", flexDirection: "column", gap: 12 }}>

        {/* Actions de la page, dans le bandeau bleu comme sur Suivi Conso (demande du 30/12/2026) */}
        <ActionsBandeau>
          <BoutonBandeau onClick={() => setFenetre("mois")} disabled={!batches.length} aria-haspopup="dialog" title="Choisir le mois affiché">
            <CalendarDays size={14}/> {selectedBatch ? majuscule(libelleLot(selectedBatch)) : "Choisir le mois"} <ChevronDown size={14}/>
          </BoutonBandeau>
          <BoutonBandeau onClick={() => setFenetre("lancer")} aria-haspopup="dialog">
            Lancer estimation
          </BoutonBandeau>
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <BoutonBandeau>Importer <ChevronDown size={14}/></BoutonBandeau>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" style={{ minWidth: 210, borderRadius: 10, padding: 5 }}>
              {([
                { icone: <Upload/>, texte: "Importer historique", fn: () => { setShowImport(true); setImportFile(null); setImportResult(null); setImportError(null); } },
                { icone: <FileSpreadsheet/>, texte: "Import fichier estimé", fn: ouvrirImportEstime },
                { icone: <ArrowLeftRight/>, texte: "Voir la comparaison", inactif: !batches.some(b => b.status === "DONE"), fn: () => {
                  const latest = batches.find(b => b.status === "DONE");
                  if (latest && selectedBatch?.status !== "DONE") choisirLot(latest.id);
                  setActiveTab("comparaison");
                } },
              ]).map(a => (
                <DropdownMenuItem key={a.texte} disabled={a.inactif} onSelect={a.fn} style={{ fontSize: 13, fontWeight: 700, color: "#0B1F4D", padding: "8px 10px", cursor: "pointer" }}>
                  {a.icone} {a.texte}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </ActionsBandeau>
        <OngletsBandeau label="Parties de l'estimation" onglets={PARTIES} actif={activeTab} onChoisir={setActiveTab}
          inactif={selectedBatch && selectedBatch.status !== "DONE" ? "Disponible quand l'estimation du mois est terminée" : undefined} />

        {/* Un autre mois se calcule pendant qu'on lit celui-ci */}
        {autreEnCours && (
          <div role="status" style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 16px", borderRadius: 10, background: "#eff6ff", border: "1px solid #bfdbfe", fontSize: 13, color: "#1e40af" }}>
            <StatusBadge status={autreEnCours.status} bloque={autreEnCours.bloque} />
            <span style={{ flex: 1 }}>Estimation {libelleLot(autreEnCours)} : {nbTraites(autreEnCours)} sites traités{autreEnCours.total > 0 ? ` sur ${autreEnCours.total}` : ""}</span>
            <button type="button" onClick={() => choisirLot(autreEnCours.id)} style={{ border: "1px solid #bfdbfe", background: "white", color: "#1e40af", borderRadius: 8, padding: "5px 12px", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>Voir</button>
          </div>
        )}

          {/* Mois affiché : indicateurs puis tableau, sur toute la largeur */}
          <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>

            {!selectedBatch ? (
              <div className="ep-card" style={{
                background: "white", borderRadius: 10,
                border: "1px solid rgba(30,58,138,.08)",
                padding: "60px 24px", textAlign: "center",
                color: "#94a3b8",
              }}>
                <Calculator size={36} style={{ margin: "0 auto 12px", display: "block", opacity: .3 }}/>
                <div role="status" style={{ fontSize: 14, fontWeight: 600 }}>
                  {batchesQ.isError ? "Données indisponibles : le serveur n'a pas répondu." : batchesQ.isSuccess && !batches.length ? "Aucune estimation pour le moment" : "Chargement…"}
                </div>
                {batchesQ.isError
                  ? <button type="button" onClick={() => batchesQ.refetch()} style={{ marginTop: 10, border: "1px solid rgba(0,0,0,.1)", background: "white", borderRadius: 8, padding: "6px 14px", fontSize: 12.5, fontWeight: 700, color: "#475569", cursor: "pointer", fontFamily: "inherit" }}>Réessayer</button>
                  : batchesQ.isSuccess && !batches.length && <div style={{ fontSize: 12.5, marginTop: 4 }}>Cliquez sur « Lancer estimation » pour calculer un premier mois.</div>}
              </div>
            ) : (
              <>
                {/* KPI cards source breakdown */}
                {batchKpis && (
                  <div>
                  <div style={{ fontSize: 12.5, color: "#475569", margin: "0 2px 8px" }}>
                    <strong style={{ color: "#0f172a" }}>Sites estimés avec chaque source</strong>
                    {batchKpis.reduce((t, k) => t + k.estimes, 0) === aEstimer && ` : ${aEstimer.toLocaleString("fr-FR")} sites au total`}
                  </div>
                  <GrilleKpi surUneLigne label={`Sites estimés avec chaque source, ${libelleLot(selectedBatch)}`}>
                    {batchKpis.map(k => (
                      <CarteCliquable key={k.label} e={() => explicationSourceLot(k.label, selectedBatch, k.estimes, sources)} style={{
                        background: "white", borderRadius: 10, padding: "11px 14px",
                        border: "1px solid rgba(30,58,138,.08)",
                        boxShadow: "0 1px 2px rgba(15,23,42,.04), 0 1px 1px rgba(15,23,42,.03)",
                      }}>
                        <div style={{ fontSize: 10, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: ".08em", marginBottom: 6 }}>
                          {k.label}
                        </div>
                        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", columnGap: 6 }}>
                          <span style={{ fontVariantNumeric: "tabular-nums", fontSize: 22, fontWeight: 800, color: k.color }}>{k.estimes.toLocaleString("fr-FR")}</span>
                          <span style={{ fontSize: 11.5, fontWeight: 600, color: "#475569" }}>{k.label === "NC" ? "à estimer à la main" : k.estimes > 1 ? "sites estimés" : "site estimé"}</span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6 }}>
                          <ProgressBar done={k.estimes} total={aEstimer} color={k.color} />
                          <span style={{ fontSize: 10, color: "#94a3b8", flexShrink: 0 }}>{aEstimer > 0 ? partSites(k.estimes, aEstimer) : ""}</span>
                        </div>
                        <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 5 }}>
                          {k.label === "NC" ? "Aucune source utilisable" : sources ? disponibiliteSource(k.label, k.estimes, sources) : sourcesQ.isLoading ? "Donnée disponible : …" : sourcesQ.isError ? "Donnée disponible : n.d." : ""}
                        </div>
                      </CarteCliquable>
                    ))}
                  </GrilleKpi>
                  </div>
                )}

                {selectedBatch.status === "FAILED" && (
                  <div role="status" style={{ padding: "16px 20px", borderRadius: 10, background: "#fef2f2", border: "1px solid #fecaca", fontSize: 13, color: "#991b1b" }}>
                    L'estimation de {libelleLot(selectedBatch)} a échoué ou a été arrêtée. Relancez-la avec « Lancer estimation », ou choisissez un autre mois.
                  </div>
                )}

                {/* Running state */}
                {(selectedBatch.status === "RUNNING" || selectedBatch.status === "PENDING") && (
                  <div className="ep-card" style={{
                    background: selectedBatch.bloque ? "#fff7ed" : "#eff6ff", borderRadius: 10,
                    border: `1px solid ${selectedBatch.bloque ? "#fed7aa" : "#bfdbfe"}`, padding: "16px 20px",
                    display: "flex", alignItems: "center", gap: 12,
                  }}>
                    {selectedBatch.bloque
                      ? <XCircle size={18} color="#b45309" style={{ flexShrink: 0 }}/>
                      : <Loader2 size={18} color="#2563eb" style={{ animation: "spin 1s linear infinite", flexShrink: 0 }}/>}
                    <div style={{ flex: 1 }}>
                      <div role="status" style={{ fontSize: 13, fontWeight: 700, color: selectedBatch.bloque ? "#9a3412" : "#1e40af" }}>
                        {selectedBatch.bloque
                          ? "Estimation bloquée : aucune activité depuis plus de 45 minutes."
                          : selectedBatch.status === "PENDING" ? "Estimation en attente de démarrage…" : "Estimation en cours…"}
                      </div>
                      <div style={{ fontSize: 12, color: selectedBatch.bloque ? "#c2410c" : "#3b82f6" }}>
                        {nbTraites(selectedBatch)} sites traités
                        {selectedBatch.total > 0 ? ` sur ${selectedBatch.total}` : ""}
                        {selectedBatch.bloque
                          ? " — arrêtez-la, ou relancez directement le mois avec « Lancer estimation »."
                          : activeTab === "comparaison" && " — la comparaison avec le fichier s'affichera à la fin."}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Arrêter l'estimation ${libelleLot(selectedBatch)} ? Le mois pourra être relancé.`))
                          arreterMut.mutate(selectedBatch.id);
                      }}
                      disabled={arreterMut.isPending}
                      style={{
                        flexShrink: 0, padding: "7px 14px", borderRadius: 9, fontSize: 12, fontWeight: 700,
                        border: "1px solid #fecaca", background: "white", color: "#dc2626",
                        cursor: arreterMut.isPending ? "not-allowed" : "pointer",
                      }}
                    >
                      {arreterMut.isPending ? "Arrêt…" : "Arrêter"}
                    </button>
                  </div>
                )}

                {/* Résultats */}
                {selectedBatch.status === "DONE" && (
                  <div className="ep-card" style={{
                    background: "white", borderRadius: 10,
                    border: "1px solid rgba(30,58,138,.08)",
                    boxShadow: "0 1px 2px rgba(15,23,42,.04), 0 1px 1px rgba(15,23,42,.03)",
                    overflow: "hidden",
                  }}>
                    {/* Au-dessus du tableau : nombre de sites et total à gauche, filtre et export à droite */}
                    {activeTab === "resultats" && (
                      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", padding: "9px 12px 9px 14px" }}>
                        <span style={{ fontSize: 12, color: "#64748b" }}>{totalRes.toLocaleString("fr-FR")} sites</span>
                        {montantTotal > 0 && (
                          <span title="Somme des montants des sites affichés sur cette page du tableau" style={{
                            fontSize: 12, fontWeight: 700, color: "#0B1F4D",
                            background: "#EBF2FF", border: "1px solid #BFD4F8",
                            borderRadius: 6, padding: "2px 8px",
                          }}>
                            Cette page : {money(montantTotal)}
                          </span>
                        )}
                        {selectedBatch.count_nc > 0 && (
                          <button type="button" onClick={() => setFenetre("sans-source")} aria-haspopup="dialog" style={{
                            display: "flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: 9, marginLeft: "auto",
                            background: "white", color: "#0B1F4D", border: "1.5px solid #BFD4F8", fontSize: 12, fontWeight: 700, fontFamily: "inherit", cursor: "pointer",
                          }}>
                            <Calculator size={13}/> Calculer les sites sans source ({selectedBatch.count_nc.toLocaleString("fr-FR")})
                          </button>
                        )}
                        <select
                          value={filterSource}
                          onChange={e => { setFilterSource(e.target.value); setResultPage(1); }}
                          aria-label="Filtrer par source"
                          style={{ ...inputStyle, width: 150, padding: "6px 10px", marginLeft: selectedBatch.count_nc > 0 ? 0 : "auto" }}
                        >
                          <option value="">Toutes sources</option>
                          {["ACM", "GRID", "HISTO", "TARGET", "THEORIQUE", "NC", "HORS_SCOPE"].map(s => (
                            <option key={s} value={s}>{SOURCE_CONFIG[s]?.label ?? s}</option>
                          ))}
                        </select>
                        <button
                          onClick={handleExport}
                          disabled={exporting}
                          style={{
                            display: "flex", alignItems: "center", gap: 6,
                            padding: "7px 14px", borderRadius: 9,
                            background: exporting ? "#94a3b8" : "#0B1F4D",
                            color: "white", border: "none",
                            fontSize: 12, fontWeight: 700, cursor: exporting ? "not-allowed" : "pointer",
                            boxShadow: "none",
                            fontFamily: "inherit",
                            transition: "all .15s",
                          }}
                        >
                          {exporting
                            ? <Loader2 size={12} style={{ animation: "spin 1s linear infinite" }}/>
                            : <Download size={12}/>
                          }
                          Exporter
                        </button>
                      </div>
                    )}

                    {/* ── Onglet Résultats ─────────────────────────────── */}
                    {activeTab === "resultats" && <div style={{ overflowX: "auto" }}>
                    <div style={{ overflowX: "auto" }}>
                      <table style={{ width: "100%", borderCollapse: "collapse" }}>
                        <thead>
                          <tr style={{ background: "#1F3864" }}>
                            {["Site", "Source", "Conso estimée", "Montant estimé", "Étape", "Historique H", "Erreur"].map(h => (
                              <th key={h} style={{ padding: "9px 14px", textAlign: "left", fontSize: 10.5, fontWeight: 700, color: "#fff", textTransform: "uppercase", letterSpacing: ".06em", whiteSpace: "nowrap" }}>
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {resultsQ.isLoading ? (
                            <tr><td colSpan={7} style={{ padding: "32px", textAlign: "center", color: "#94a3b8", fontSize: 13 }}>Chargement…</td></tr>
                          ) : results.length === 0 ? (
                            <tr><td colSpan={7} style={{ padding: "32px", textAlign: "center", color: "#94a3b8", fontSize: 13 }}>Aucun résultat</td></tr>
                          ) : (
                            results.map(r => (
                              <tr key={r.id} className="ep-row" onClick={() => setFiche(r)} tabIndex={0} onKeyDown={e => { if (e.key === "Enter") setFiche(r); }}
                                  title="Voir la source et le calcul" style={{ borderBottom: "1px solid rgba(30,58,138,.05)", cursor: "pointer" }}>
                                {/* Site */}
                                <td style={{ padding: "10px 14px", minWidth: 160 }}>
                                  <div style={{ fontWeight: 700, fontSize: 13, color: "#0f172a" }}>{r.site_id}</div>
                                  <div style={{ fontSize: 11, color: "#94a3b8", maxWidth: 140, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.site_name}</div>
                                </td>
                                {/* Source */}
                                <td style={{ padding: "10px 14px" }}>
                                  <SourceBadge source={r.source_utilisee} />
                                </td>
                                {/* Conso */}
                                <td style={{ padding: "10px 14px", whiteSpace: "nowrap" }}>
                                  {r.conso_estimee_kwh
                                    ? <span style={{ fontVariantNumeric: "tabular-nums", fontSize: 13, fontWeight: 800, color: "#0f172a" }}>{fmt.format(Math.round(Number(r.conso_estimee_kwh)))} kWh</span>
                                    : r.diagnostic?.sans_source?.statut === "PROPOSE"
                                    ? <span title={`Valeur proposée, hors provision. ${detailProposition(r.diagnostic.sans_source, r.nb_jours_mois)}`} style={{ display: "block", fontVariantNumeric: "tabular-nums", fontSize: 13, fontWeight: 800, color: "#b45309" }}>
                                        {fmt.format(Math.round(Number(r.diagnostic.sans_source.kwh)))} kWh
                                        <span style={{ display: "block", fontSize: 11, fontWeight: 600 }}>{r.decision_gm === "AJUSTE" ? "tranché par le Grid Manager" : "proposé, à confirmer"}</span>
                                      </span>
                                    : <span style={{ color: "#94a3b8" }}>—</span>
                                  }
                                </td>
                                {/* Montant */}
                                <td style={{ padding: "10px 14px", whiteSpace: "nowrap" }}>
                                  {r.montant_estime
                                    ? <span style={{ fontVariantNumeric: "tabular-nums", fontSize: 13, fontWeight: 800, color: "#7c3aed" }}>{money(r.montant_estime)}</span>
                                    : <span style={{ color: "#94a3b8" }}>—</span>
                                  }
                                </td>
                                {/* Fiabilité grid */}
                                <td style={{ padding: "10px 14px" }}>
                                  <EtapeCell r={r} />
                                </td>
                                {/* Histo */}
                                <td style={{ padding: "10px 14px", whiteSpace: "nowrap" }}>
                                  {r.histo_disponible && (r.histo_kwh ?? r.histo_conso_30j)
                                    ? (r.histo_kwh
                                      ? <span style={{ fontSize: 12, color: "#7c3aed" }}>{fmt.format(Math.round(Number(r.histo_kwh)))} kWh <span style={{ color: "#94a3b8" }}>({r.histo_nb_mois} fact.)</span></span>
                                      : <span style={{ fontSize: 12, color: "#7c3aed" }}>{fmt.format(Math.round(Number(r.histo_conso_30j)))} kWh/30j <span style={{ color: "#94a3b8" }}>({r.histo_nb_mois} mois)</span></span>)
                                    : <span style={{ color: "#94a3b8", fontSize: 12 }}>—</span>
                                  }
                                </td>
                                {/* Erreur */}
                                <td style={{ padding: "10px 14px", maxWidth: 220 }}>
                                  {r.diagnostic?.sans_source?.source
                                    ? <span style={{ fontSize: 11.5, color: "#b45309" }}>Proposé d'après : {SOURCE_PROPOSEE[r.diagnostic.sans_source.source]}</span>
                                    : r.error_message
                                    ? <span style={{ fontSize: 11, color: "#dc2626", overflow: "hidden", textOverflow: "ellipsis", display: "block", whiteSpace: "nowrap" }} title={r.error_message}>{r.error_message}</span>
                                    : <span style={{ color: "#94a3b8" }}>—</span>
                                  }
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>

                    <FicheCalculDialog r={fiche} batch={selectedBatch} onClose={() => setFiche(null)} />

                    {/* Pagination */}
                    <div style={{ padding: "12px 18px", borderTop: "1px solid rgba(30,58,138,.06)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                      <span style={{ fontSize: 12, color: "#64748b" }}>
                        Page <strong>{resultPage}</strong> / {totalPages} · <strong>{totalRes}</strong> résultats
                      </span>
                      <div style={{ display: "flex", gap: 6 }}>
                        {[
                          { icon: <ChevronLeft size={14}/>, disabled: resultPage <= 1,          fn: () => setResultPage(p => p - 1) },
                          { icon: <ChevronRight size={14}/>, disabled: resultPage >= totalPages, fn: () => setResultPage(p => p + 1) },
                        ].map(({ icon, disabled, fn }, i) => (
                          <button key={i} disabled={disabled} onClick={fn} style={{
                            width: 30, height: 30, borderRadius: 8, border: "1px solid rgba(30,58,138,.12)",
                            background: "white", cursor: disabled ? "not-allowed" : "pointer",
                            opacity: disabled ? .4 : 1, color: "#1e3a8a",
                            display: "grid", placeItems: "center",
                          }}>
                            {icon}
                          </button>
                        ))}
                      </div>
                    </div>
                    </div>}

                    {/* ── Onglet Contrôle a posteriori (ES-11 / C25) ─────── */}
                    {activeTab === "controle" && <ComparaisonFactureBloc data={controleQ.data?.comparaison_facture} isLoading={controleQ.isLoading} />}
                    {activeTab === "controle" && <ControleTab data={controleQ.data ?? null} isLoading={controleQ.isLoading} />}
                    {activeTab === "fiabilite" && <FiabiliteTab key={selectedBatch.id} batch={selectedBatch} />}
                    {activeTab === "coefficients" && <CoefficientsPanel batch={selectedBatch} />}
                    {activeTab === "detail" && <DetailCalculTab batch={selectedBatch} />}
                    {activeTab === "nouveau" && <NouveauCalculTab key={selectedBatch.id} batch={selectedBatch} />}
                    {activeTab === "methode" && <MethodeCalculTab batch={selectedBatch} />}

                    {/* ── Onglet Comparaison ────────────────────────────── */}
                    {activeTab === "comparaison" && (
                      <ComparaisonFactureBloc data={controleQ.data?.comparaison_facture} isLoading={controleQ.isLoading} />
                    )}
                    {activeTab === "comparaison" && (
                      <ComparisonTab
                        data={compareQ.data ?? null}
                        isLoading={compareQ.isLoading}
                        isError={compareQ.isError}
                        onRequestImport={ouvrirImportEstime}
                        chosenSource={chosenSource}
                        onChoose={(siteId, src) => setChosenSource(prev => ({ ...prev, [siteId]: src }))}
                        onChooseAll={(src) => {
                          if (!compareQ.data) return;
                          const next: Record<string, "enertrack" | "external"> = {};
                          compareQ.data.rows.forEach(r => { next[r.site_id] = src; });
                          setChosenSource(next);
                        }}
                        onExportChoices={() => {
                          if (compareQ.data && selectedBatch) exportComparaisonChoix(compareQ.data, chosenSource, selectedBatch);
                        }}
                      />
                    )}
                  </div>
                )}
              </>
            )}
          </div>
      </div>

      {fenetre === "mois" && (
        <ChoisirMoisDialog
          lots={batches}
          choisi={lotId}
          suppression={supprimerMut.isPending}
          onChoisir={b => { choisirLot(b.id); setFenetre(null); }}
          onSupprimer={b => supprimerMut.mutate(b.id)}
          onClose={() => setFenetre(null)}
        />
      )}
      {fenetre === "lancer" && (
        <LancerEstimationDialog lots={batches} enAttente={launchMut.isPending} onLancer={v => launchMut.mutate(v)} onClose={() => setFenetre(null)} />
      )}

      {fenetre === "sans-source" && selectedBatch && <SansSourceDialog batch={selectedBatch} onClose={() => setFenetre(null)} />}

            {showImport && (
      <Dialog open onOpenChange={(next) => { if (!next && !importing) setShowImport(false); }}>
        <DialogContent
          className="p-0 gap-0 border-0"
          style={{
            background: "white", borderRadius: 10, padding: 32,
            maxWidth: 500, width: "100%",
            boxShadow: "0 32px 80px rgba(0,0,0,.22)",
          }}
        >
            {/* Header */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20 }}>
              <div>
                <DialogTitle asChild>
                  <h3 style={{ fontSize: 16, fontWeight: 700, color: "#0f172a", margin: "0 0 4px" }}>
                    Importer l'historique des provisions
                  </h3>
                </DialogTitle>
                <p style={{ fontSize: 12.5, color: "#64748b", margin: 0 }}>
                  Fichier <strong>Provisions_GRID_Conso.xlsx</strong> — colonnes :
                  site_ID · Site_Name · Conso_Kwh · Montant · Source · Mois
                </p>
              </div>
            </div>

            {!importResult ? (
              <>
                {/* Drop zone */}
                <div
                  onClick={() => importInputRef.current?.click()}
                  style={{
                    border: `2px dashed ${importFile ? "rgba(5,150,105,.4)" : "rgba(124,58,237,.2)"}`,
                    borderRadius: 10, padding: "28px 20px", textAlign: "center",
                    cursor: "pointer",
                    background: importFile ? "rgba(5,150,105,.03)" : "rgba(248,250,252,1)",
                    marginBottom: 16,
                  }}
                >
                  <input
                    ref={importInputRef}
                    type="file"
                    accept=".xlsx,.xls"
                    style={{ display: "none" }}
                    onChange={e => e.target.files?.[0] && setImportFile(e.target.files[0])}
                  />
                  <Upload size={28} color={importFile ? "#059669" : "#94a3b8"} style={{ marginBottom: 10 }} />
                  {importFile ? (
                    <div>
                      <p style={{ fontSize: 13, fontWeight: 600, color: "#059669", margin: "0 0 2px" }}>
                        {importFile.name}
                      </p>
                      <p style={{ fontSize: 11.5, color: "#94a3b8", margin: 0 }}>
                        {(importFile.size / 1024 / 1024).toFixed(1)} Mo
                      </p>
                    </div>
                  ) : (
                    <div>
                      <p style={{ fontSize: 13, fontWeight: 600, color: "#374151", margin: "0 0 2px" }}>
                        Glisser-déposer ou cliquer
                      </p>
                      <p style={{ fontSize: 11.5, color: "#94a3b8", margin: 0 }}>.xlsx — Feuil1 requis</p>
                    </div>
                  )}
                </div>
 
                {/* Déroulé */}
                <div style={{
                  padding: "10px 14px", borderRadius: 10, marginBottom: 14,
                  background: "rgba(124,58,237,.05)",
                  border: "1px solid rgba(124,58,237,.12)",
                  fontSize: 11.5, color: "#5b21b6", lineHeight: 1.55,
                }}>
                  <strong>Après l'import :</strong> les valeurs du fichier deviennent la référence de comparaison
                  (sans écraser les résultats du programme), l'estimation est relancée pour le mois le plus récent
                  du fichier, puis l'onglet <strong>Comparaison</strong> s'ouvre.
                </div>

                {/* Progress */}
                {importing && importPct > 0 && (
                  <div style={{ marginBottom: 12 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                      <span style={{ fontSize: 12, color: "#64748b" }}>Upload en cours…</span>
                      <span style={{ fontSize: 12, fontWeight: 700, color: "#7c3aed" }}>{importPct}%</span>
                    </div>
                    <div style={{ height: 4, background: "#f1f5f9", borderRadius: 99 }}>
                      <div style={{ height: "100%", width: `${importPct}%`, background: "#7c3aed", borderRadius: 99, transition: "width .2s" }} />
                    </div>
                  </div>
                )}
 
                {importing && importPct === 100 && (
                  <div style={{ marginBottom: 12, display: "flex", alignItems: "center", gap: 8,
                    padding: "10px 14px", borderRadius: 10,
                    background: "rgba(124,58,237,.05)", border: "1px solid rgba(124,58,237,.12)" }}>
                    <Loader2 size={14} color="#7c3aed" style={{ animation: "spin 1s linear infinite" }}/>
                    <span style={{ fontSize: 12.5, color: "#7c3aed", fontWeight: 600 }}>
                      Import en cours (67k lignes, ~20s)…
                    </span>
                  </div>
                )}
 
                {importError && (
                  <div style={{ padding: "10px 14px", borderRadius: 10, marginBottom: 14,
                    background: "rgba(220,38,38,.07)", border: "1px solid rgba(220,38,38,.15)",
                    fontSize: 12.5, color: "#dc2626", fontWeight: 500 }}>
                    ⚠ {importError}
                  </div>
                )}
 
                <div style={{ display: "flex", gap: 10 }}>
                  <button onClick={() => setShowImport(false)} disabled={importing}
                    style={{ flex: 1, padding: "9px 0", borderRadius: 10,
                      border: "1.5px solid rgba(0,0,0,.1)", background: "white",
                      fontSize: 13, fontWeight: 600, color: "#374151",
                      cursor: importing ? "not-allowed" : "pointer" }}>
                    Annuler
                  </button>
                  <button
                    disabled={!importFile || importing}
                    onClick={handleImportHistory}
                    style={{ flex: 2, padding: "9px 0", borderRadius: 10, border: "none",
                      background: importFile && !importing ? "#0B1F4D" : "rgba(11,31,77,.25)",
                      fontSize: 13, fontWeight: 600, color: "white",
                      cursor: importFile && !importing ? "pointer" : "not-allowed",
                      display: "flex", alignItems: "center", justifyContent: "center", gap: 7,
                    }}>
                    {importing && <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} />}
                    {importing ? "Import en cours…" : "Importer"}
                  </button>
                </div>
              </>
            ) : (
              /* Résultat */
              <div>
                <div style={{ textAlign: "center", padding: "8px 0 20px" }}>
                  <CheckCircle2 size={40} color="#059669" style={{ marginBottom: 10 }} />
                  <h4 style={{ fontSize: 15, fontWeight: 700, color: "#0f172a", margin: "0 0 4px" }}>
                    Import terminé
                  </h4>
                  <p style={{ fontSize: 12.5, color: "#64748b", margin: "0 0 16px" }}>
                    {importResult.periods.length} période(s) importée(s)
                    {importResult.periods.length > 0 && ` (${importResult.periods[0]} → ${importResult.periods[importResult.periods.length - 1]})`}
                    {" · "}{importResult.total_parsed.toLocaleString("fr-FR")} lignes
                  </p>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginBottom: 12 }}>
                    {[
                      { label: "Lignes de référence", value: importResult.imported,              color: "#7c3aed" },
                      { label: "Sites inconnus",      value: importResult.skipped_unknown_sites, color: "#f59e0b" },
                      { label: "Dates invalides",     value: importResult.skipped_invalid_dates, color: "#94a3b8" },
                    ].map(s => (
                      <div key={s.label} style={{ padding: "8px 10px", borderRadius: 10,
                        background: "rgba(0,0,0,.03)", border: "1px solid rgba(0,0,0,.06)" }}>
                        <div style={{ fontSize: 18, fontWeight: 800, color: s.color,
                          fontVariantNumeric: "tabular-nums" }}>{s.value.toLocaleString("fr-FR")}</div>
                        <div style={{ fontSize: 10.5, fontWeight: 600, color: "#94a3b8" }}>{s.label}</div>
                      </div>
                    ))}
                  </div>
                  <div role="status" style={{ padding: "10px 14px", borderRadius: 10, textAlign: "left",
                    background: "rgba(37,99,235,.06)", border: "1px solid rgba(37,99,235,.15)",
                    fontSize: 12.5, color: "#1e40af" }}>
                    {!importResult.relaunched
                      ? <>La provision du mois est déjà validée : elle n'a pas été recalculée.</>
                      : importResult.relaunched.already_running
                      ? <>Une estimation <strong>{importResult.relaunched.label}</strong> était déjà en cours : la comparaison utilisera son résultat.</>
                      : <>Estimation <strong>{importResult.relaunched.label}</strong> relancée. La comparaison s'affichera dès la fin du calcul.</>}
                  </div>
                </div>
                <button onClick={() => setShowImport(false)}
                  style={{ width: "100%", padding: "10px 0", borderRadius: 10, border: "none",
                    background: "#0B1F4D", fontSize: 13, fontWeight: 600, color: "white",
                    cursor: "pointer" }}>
                  Voir la comparaison
                </button>
              </div>
            )}
        </DialogContent>
      </Dialog>
      )}

      {/* External import modal */}
      {showExternalImport && (
        <Dialog open onOpenChange={(next) => { if (!next && !externalImporting) setShowExternalImport(false); }}>
          <DialogContent
            className="p-0 gap-0 border-0"
            style={{
              background: "white", borderRadius: 10, padding: 32,
              maxWidth: 500, width: "100%",
              boxShadow: "0 32px 80px rgba(0,0,0,.22)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20 }}>
              <div>
                <DialogTitle asChild>
                  <h3 style={{ fontSize: 16, fontWeight: 700, color: "#0f172a", margin: "0 0 4px" }}>
                    Importer un fichier déjà estimé
                  </h3>
                </DialogTitle>
                <p style={{ fontSize: 12.5, color: "#64748b", margin: 0 }}>
                  Fichier avec colonnes : site_ID · Conso_Kwh · Montant · Source · Mois
                </p>
              </div>
            </div>

            {!externalImportResult ? (
              <>
                <div
                  onClick={() => externalImportInputRef.current?.click()}
                  style={{
                    border: `2px dashed ${externalImportFile ? "rgba(8,145,178,.4)" : "rgba(8,145,178,.2)"}`,
                    borderRadius: 10, padding: "28px 20px", textAlign: "center",
                    cursor: "pointer",
                    background: externalImportFile ? "rgba(8,145,178,.03)" : "#f8fafc",
                    marginBottom: 16,
                  }}
                >
                  <input
                    ref={externalImportInputRef}
                    type="file"
                    accept=".xlsx,.xls"
                    style={{ display: "none" }}
                    onChange={e => e.target.files?.[0] && setExternalImportFile(e.target.files[0])}
                  />
                  <FileSpreadsheet size={28} color={externalImportFile ? "#0891b2" : "#94a3b8"} style={{ marginBottom: 10 }} />
                  {externalImportFile ? (
                    <div>
                      <p style={{ fontSize: 13, fontWeight: 600, color: "#0891b2", margin: "0 0 2px" }}>
                        {externalImportFile.name}
                      </p>
                      <p style={{ fontSize: 11.5, color: "#94a3b8", margin: 0 }}>
                        {(externalImportFile.size / 1024 / 1024).toFixed(1)} Mo
                      </p>
                    </div>
                  ) : (
                    <div>
                      <p style={{ fontSize: 13, fontWeight: 600, color: "#374151", margin: "0 0 2px" }}>
                        Glisser-déposer ou cliquer
                      </p>
                      <p style={{ fontSize: 11.5, color: "#94a3b8", margin: 0 }}>.xlsx — Feuil1 requis</p>
                    </div>
                  )}
                </div>

                <div style={{
                  padding: "10px 14px", borderRadius: 10, marginBottom: 14,
                  background: "rgba(8,145,178,.05)",
                  border: "1px solid rgba(8,145,178,.15)",
                  fontSize: 11.5, color: "#0e7490",
                }}>
                  Les données seront comparées avec les résultats du programme EnerTrack pour la même période.
                  Chaque import remplace les données externes du même mois.
                </div>

                {externalImportError && (
                  <div style={{ padding: "10px 14px", borderRadius: 10, marginBottom: 14,
                    background: "rgba(220,38,38,.07)", border: "1px solid rgba(220,38,38,.15)",
                    fontSize: 12.5, color: "#dc2626", fontWeight: 500 }}>
                    ⚠ {externalImportError}
                  </div>
                )}

                <div style={{ display: "flex", gap: 10 }}>
                  <button onClick={() => setShowExternalImport(false)} disabled={externalImporting}
                    style={{ flex: 1, padding: "9px 0", borderRadius: 10,
                      border: "1.5px solid rgba(0,0,0,.1)", background: "white",
                      fontSize: 13, fontWeight: 600, color: "#374151",
                      cursor: externalImporting ? "not-allowed" : "pointer" }}>
                    Annuler
                  </button>
                  <button
                    disabled={!externalImportFile || externalImporting}
                    onClick={handleExternalImport}
                    style={{ flex: 2, padding: "9px 0", borderRadius: 10, border: "none",
                      background: externalImportFile && !externalImporting ? "#0891b2" : "rgba(8,145,178,.25)",
                      fontSize: 13, fontWeight: 600, color: "white",
                      cursor: externalImportFile && !externalImporting ? "pointer" : "not-allowed",
                      display: "flex", alignItems: "center", justifyContent: "center", gap: 7,
                    }}>
                    {externalImporting && <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} />}
                    {externalImporting ? "Import en cours…" : "Importer pour comparaison"}
                  </button>
                </div>
              </>
            ) : (
              <div>
                <div style={{ textAlign: "center", padding: "8px 0 20px" }}>
                  <CheckCircle2 size={40} color="#0891b2" style={{ marginBottom: 10 }} />
                  <h4 style={{ fontSize: 15, fontWeight: 700, color: "#0f172a", margin: "0 0 4px" }}>
                    Fichier importé
                  </h4>
                  <p style={{ fontSize: 12.5, color: "#64748b", margin: "0 0 16px" }}>
                    {externalImportResult.imported.toLocaleString("fr-FR")} sites sur {externalImportResult.periods.join(", ")}
                  </p>
                  <p style={{ fontSize: 12, color: "#64748b", marginBottom: 16 }}>
                    Ouvrez l'onglet <strong>Comparaison</strong> d'un batch pour voir les écarts.
                  </p>
                </div>
                <button onClick={() => { setShowExternalImport(false); setActiveTab("comparaison"); }}
                  style={{ width: "100%", padding: "10px 0", borderRadius: 10, border: "none",
                    background: "#0891b2", fontSize: 13, fontWeight: 600, color: "white",
                    cursor: "pointer" }}>
                  Voir la comparaison
                </button>
              </div>
            )}
          </DialogContent>
        </Dialog>
      )}
    </ExplicationProvider>
  );
}
