// src/features/certification/CertificationPage.tsx
// v4 — "Precision Finance" design · Grid primaire · ACM fallback · MESURE_A_VERIFIER

import { useState, useEffect, useRef, useCallback } from "react";
import ControlesCertificationPanel from "@/features/grid-v11/ControlesCertificationPanel";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ShieldCheck, Wifi, WifiOff, Upload, FileSpreadsheet,
  X, ChevronLeft, ChevronRight, Loader2, CheckCircle2,
  AlertTriangle, RefreshCw, BarChart3, Filter,
  Zap, Check, Database, Calendar, FileDown,
  Cpu, Receipt, Activity, TrendingUp, Trash2, ListChecks, RotateCcw,
  Search, History, MapPin, Clock, XCircle, Info,
} from "lucide-react";
import {
  listCertBatches, launchCertification, pollBatchStatus,
  listCertResults, checkEfmsHealth, pollBillingImportStatus, deleteCertBatch, resumeCertBatch,
  decideCertResult, getCertResultHistory, exportCertResults, getCertBatchKpis, getCertBatchSites, countersDone,
} from "@/services/certification";
import type { CertCounters, CertCategory, CertProgressInfo, CertResultFilters } from "@/services/certification";
import { CertSummaryDialog } from "./CertSummaryDialog";
import {
  CertificationBatch, CertResultStatus, CertificationResult,
} from "@/services/certification";
import { api } from "@/services/api";
import { toast } from "react-toastify";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

// ─── Import billing ──────────────────────────────────────────────────────────
async function importBillingFile(file: File, echeance: string) {
  const form = new FormData();
  form.append("file", file);
  form.append("echeance", echeance);
  const { data } = await api.post("/sonatel-billing/batches/import/", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data as { batch: { id: number; source_filename: string }; task_id: string; detail: string };
}

// ─── Config statuts ───────────────────────────────────────────────────────────
// Taille de page du tableau des résultats (pagination serveur).
const RESULTS_PAGE_SIZE = 50;

// Grille des statuts du cahier des charges v4 (§2.1) + décisions manuelles (§2.5).
const STATUS_CFG: Record<string, { label: string; dot: string; pill: string }> = {
  PENDING_CERTIFICATION: { label: "En attente certification", dot: "bg-slate-300", pill: "bg-slate-50 text-slate-500 border-slate-200" },
  CERTIFIED_FMS:         { label: "Certifié FMS",  dot: "bg-emerald-500", pill: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  CERTIFIED_SENELEC:     { label: "Certifié Sénélec", dot: "bg-sky-500",  pill: "bg-sky-50     text-sky-700    border-sky-200" },
  CERTIFIED_WITH_GAP:    { label: "Certifié avec écart", dot: "bg-teal-500", pill: "bg-teal-50 text-teal-700 border-teal-200" },
  NEEDS_REVIEW:          { label: "Analyses FMS à faire", dot: "bg-amber-400", pill: "bg-amber-50 text-amber-700 border-amber-200" },
  ANALYSES_SENELEC:      { label: "Analyses Sénélec à faire", dot: "bg-yellow-400", pill: "bg-yellow-50 text-yellow-800 border-yellow-200" },
  MONTANT_NON_COHERENT:  { label: "Montant non cohérent", dot: "bg-orange-400", pill: "bg-orange-50 text-orange-700 border-orange-200" },
  UNKNOWN_CONTRACT:      { label: "Contrat inconnu", dot: "bg-red-400",   pill: "bg-red-50     text-red-600    border-red-200" },
  PERIODE_DEJA_FACTUREE: { label: "Période déjà facturée", dot: "bg-rose-500", pill: "bg-rose-50 text-rose-700 border-rose-200" },
  PERIODE_IMPAYEE:       { label: "Période facturée impayée", dot: "bg-rose-400", pill: "bg-rose-50 text-rose-700 border-rose-200" },
  REJECTED:              { label: "Rejeté", dot: "bg-red-600", pill: "bg-red-50 text-red-700 border-red-300" },
  FMS_UNAVAILABLE:       { label: "FMS indispo",   dot: "bg-orange-400",  pill: "bg-orange-50  text-orange-600 border-orange-200" },
  // ✅ v4
  MESURE_A_VERIFIER:     { label: "Mesure à vérifier", dot: "bg-orange-500", pill: "bg-orange-50 text-orange-700 border-orange-300" },
};

// Statuts résolus par Approuver / Rejeter, et statut obtenu après « Approuver » (§2.5).
const APPROVE_TO: Record<string, string> = {
  MESURE_A_VERIFIER: "CERTIFIED_FMS", NEEDS_REVIEW: "CERTIFIED_FMS",
  ANALYSES_SENELEC: "CERTIFIED_SENELEC", MONTANT_NON_COHERENT: "CERTIFIED_WITH_GAP",
};

// ✅ Grid primaire / ACM fallback — libellés corrigés
const RULE_LABELS: Record<string, string> = {
  FMS_PERIODE: "Grid · Période",
  FMS_30J:     "Grid · 30j",
  ACM_PERIODE: "ACM · Période",
  ACM_30J:     "ACM · 30j",
  HISTO_3MOIS: "Histo 3 mois",
};

const RULE_PILL: Record<string, string> = {
  FMS_PERIODE: "bg-sky-50    text-sky-800    border-sky-200",
  FMS_30J:     "bg-sky-50    text-sky-800    border-sky-200",
  ACM_PERIODE: "bg-violet-50 text-violet-800 border-violet-200",
  ACM_30J:     "bg-violet-50 text-violet-800 border-violet-200",
  HISTO_3MOIS: "bg-slate-50  text-slate-700  border-slate-200",
};

// ✅ Grid = primaire, ACM = fallback
function getSourceTag(r: CertificationResult): { label: string; cls: string; title: string } {
  if (!r.fms_available && !r.acm_available)
    return { label: "—",    cls: "bg-slate-50   text-slate-400  border-slate-200",  title: "Aucune source eFMS" };
  if (r.acm_available)
    return { label: "ACM",  cls: "bg-violet-50  text-violet-700 border-violet-200", title: "ACM (fallback Grid absent)" };
  return { label: "Grid",   cls: "bg-sky-50     text-sky-700    border-sky-200",    title: "FMS Grid (source primaire)" };
}

// ─── Formatters ───────────────────────────────────────────────────────────────
function fmt(n: string | number | null, dec = 0) {
  if (n == null) return "—";
  const v = parseFloat(String(n));
  if (isNaN(v)) return "—";
  return new Intl.NumberFormat("fr-FR", { minimumFractionDigits: dec, maximumFractionDigits: dec }).format(v);
}
function fmtDate(s: string | null) {
  if (!s) return "—";
  return new Date(s).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
}
function fmtDT(s: string | null) {
  if (!s) return "—";
  return new Date(s).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}
function pct(n: number, t: number) { return t === 0 ? 0 : Math.round((n / t) * 100); }

type Step = "upload" | "certify" | "results";

// ─── Sub-components ───────────────────────────────────────────────────────────

function StepBar({ current }: { current: Step }) {
  const steps: { key: Step; label: string }[] = [
    { key: "upload",  label: "Import" },
    { key: "certify", label: "Certification" },
    { key: "results", label: "Résultats" },
  ];
  const idx = steps.findIndex(s => s.key === current);
  return (
    <div className="flex items-center gap-1">
      {steps.map((s, i) => (
        <div key={s.key} className="flex items-center gap-1">
          <div className={`flex items-center gap-1.5 px-3 py-1 rounded text-[11px] font-semibold tracking-wide transition-all ${i === idx ? "bg-white/15 text-white" : i < idx ? "text-emerald-300" : "text-blue-200/70"}`}>
            <span className={`w-4 h-4 rounded-full text-[10px] flex items-center justify-center font-bold shrink-0 ${i < idx ? "bg-emerald-500 text-white" : i === idx ? "bg-white text-blue-900" : "bg-white/15 text-blue-200/70"}`}>
              {i < idx ? <Check className="w-2.5 h-2.5" /> : i + 1}
            </span>
            {s.label}
          </div>
          {i < steps.length - 1 && <div className={`h-px w-4 ${i < idx ? "bg-emerald-500/50" : "bg-white/20"}`} />}
        </div>
      ))}
    </div>
  );
}

function EfmsDot({ reachable, loading }: { reachable: boolean | undefined; loading: boolean }) {
  if (loading) return (
    <div className="flex items-center gap-1.5 text-[11px] text-blue-200/70">
      <Loader2 className="w-3 h-3 animate-spin" /> Snowflake…
    </div>
  );
  return (
    <div className={`flex items-center gap-1.5 text-[11px] font-medium ${reachable ? "text-emerald-300" : "text-red-300"}`}>
      {reachable ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
      {reachable ? "Snowflake connecté" : "Snowflake hors ligne"}
    </div>
  );
}

function StatusBadge({ status, hasAlert }: { status: string; hasAlert?: boolean }) {
  const cfg = STATUS_CFG[status] ?? STATUS_CFG.PENDING_CERTIFICATION;
  // ✅ v5 — Une facture certifiée peut aussi être en alerte mesure
  // (signal orthogonal : la facture est dans la tolérance de certification mais la mesure est suspecte)
  const isCertifiedWithAlert =
    !!hasAlert &&
    (status === "CERTIFIED_FMS" || status === "CERTIFIED_SENELEC");

  return (
    <span
      title={isCertifiedWithAlert ? "Certifiée — mesure suspecte à investiguer" : undefined}
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold whitespace-nowrap ${cfg.pill}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${cfg.dot}`} />
      {cfg.label}
      {isCertifiedWithAlert && (
        <AlertTriangle className="w-2.5 h-2.5 text-orange-500 ml-0.5 -mr-0.5" />
      )}
    </span>
  );
}


function RatioPill({ value, threshold = 0.95 }: { value: string | null; threshold?: number }) {
  if (!value) return <span className="text-slate-300 text-xs">—</span>;
  const v = parseFloat(value);
  const ok = v >= threshold;
  return (
    <span className={`font-mono text-[12px] font-bold tabular-nums ${ok ? "text-emerald-600" : v >= threshold * 0.85 ? "text-amber-600" : "text-slate-400"}`}>
      {(v * 100).toFixed(1)}%
    </span>
  );
}

// ─── Progress complet (avec mesure_alert v4) ──────────────────────────────────
type Counters = Partial<CertCounters> & { total: number };

// Campagne à reprendre : arrêtée, bloquée depuis plus de 2 h (même délai que le serveur), ou terminée avec des factures en attente.
const STUCK_AFTER_MS = 2 * 3600 * 1000;
function pendingCount(b: CertificationBatch) {
  return Math.max(0, b.total - countersDone(b));
}
function canResume(b: CertificationBatch) {
  if (b.status === "FAILED") return true;
  if (b.status === "RUNNING" || b.status === "PENDING") return Date.now() - new Date(b.launched_at).getTime() > STUCK_AFTER_MS;
  return pendingCount(b) > 0;
}

/** Libellé de la phase en cours (calcul par lots, cahier v4) — rien n'est inventé : sans information, rien n'est affiché. */
function progressLabel(p: CertProgressInfo | null | undefined, status: string): string | null {
  if (!p) return null;
  const lot = p.chunk && p.chunks ? ` — lot ${p.chunk} / ${p.chunks}${p.size ? ` (${p.size} factures)` : ""}` : "";
  if (status === "RUNNING") {
    if (p.phase === "prepare") return "Préparation des factures…";
    if (p.phase === "prefetch") return `Lecture des données FMS (Snowflake)${lot}`;
    if (p.phase === "compute") return `Calcul des factures${lot}`;
  }
  if (status === "FAILED" && p.phase === "failed" && p.pending)
    return `${p.pending} facture(s) restée(s) en attente : données FMS non lues (Snowflake indisponible ou trop lent). « Reprendre le calcul » ne recalcule que celles-ci.`;
  return null;
}

function CertProgress({ counters, status, progress }: { counters: Counters; status: string; progress?: CertProgressInfo | null }) {
  const phase = progressLabel(progress, status);
  const t = Math.max(counters.total, 1);
  const processed = countersDone(counters);
  const targetPct = counters.total > 0 ? pct(processed, t) : 0;
  const [displayPct, setDisplayPct] = useState(targetPct);
  const animRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (animRef.current) clearInterval(animRef.current);
    if (status !== "RUNNING" || targetPct === displayPct) { setDisplayPct(targetPct); return; }
    const step = Math.max((targetPct - displayPct) / 25, 0.5);
    animRef.current = setInterval(() => {
      setDisplayPct(prev => {
        const next = Math.min(prev + step, targetPct);
        if (next >= targetPct && animRef.current) { clearInterval(animRef.current); animRef.current = null; }
        return next;
      });
    }, 60);
    return () => { if (animRef.current) clearInterval(animRef.current); };
  }, [targetPct, status]);

  // ✅ Inclut mesure_alert avec couleur orange
  const c = (k: keyof CertCounters) => counters[k] ?? 0;
  const segments = [
    { val: c("certified_fms"),      color: "bg-emerald-500" },
    { val: c("certified_senelec"),  color: "bg-sky-500" },
    { val: c("certified_with_gap"), color: "bg-teal-500" },
    { val: c("mesure_alert"),       color: "bg-orange-400" }, // ✅ v4
    { val: c("needs_review"),       color: "bg-amber-400" },
    { val: c("analyses_senelec"),   color: "bg-yellow-400" },
    { val: c("montant_incoherent"), color: "bg-orange-300" },
    { val: c("unknown_contract"),   color: "bg-red-400" },
    { val: c("periode_deja_facturee") + c("periode_impayee"), color: "bg-rose-400" },
    { val: c("rejected"),           color: "bg-red-600" },
    { val: c("fms_unavailable"),    color: "bg-slate-300" },
  ];

  const kpis = [
    { label: "Certifié FMS",     val: c("certified_fms"),      cls: "text-emerald-600" },
    { label: "Certifié Sénélec", val: c("certified_senelec"),  cls: "text-sky-600" },
    { label: "Certifié avec écart", val: c("certified_with_gap"), cls: "text-teal-600" },
    { label: "⚠ Mesure à vérifier", val: c("mesure_alert"),   cls: "text-orange-600" }, // ✅ v4
    { label: "Analyses FMS",     val: c("needs_review"),       cls: "text-amber-600" },
    { label: "Analyses Sénélec", val: c("analyses_senelec"),   cls: "text-yellow-700" },
    { label: "Montant non cohérent", val: c("montant_incoherent"), cls: "text-orange-500" },
    { label: "Contrat inconnu",  val: c("unknown_contract"),   cls: "text-red-500" },
    { label: "Période déjà facturée / impayée", val: c("periode_deja_facturee") + c("periode_impayee"), cls: "text-rose-600" },
    { label: "Rejeté",           val: c("rejected"),           cls: "text-red-700" },
    { label: "FMS indispo",      val: c("fms_unavailable"),    cls: "text-slate-400" },
  ];

  const circumference = 2 * Math.PI * 28;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-5">
        <div className="relative w-16 h-16 shrink-0">
          <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64">
            <circle cx="32" cy="32" r="28" fill="none" stroke="#e2e8f0" strokeWidth="6" />
            <circle cx="32" cy="32" r="28" fill="none"
              stroke={status === "DONE" ? "#10b981" : "#0ea5e9"}
              strokeWidth="6"
              strokeDasharray={circumference}
              strokeDashoffset={circumference * (1 - displayPct / 100)}
              strokeLinecap="round"
              style={{ transition: "stroke-dashoffset 0.1s linear" }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-base font-bold text-slate-800 leading-none tabular-nums">{Math.round(displayPct)}%</span>
          </div>
        </div>
        <div className="flex-1 space-y-2">
          <div className="flex items-center gap-2">
            {status === "RUNNING" && <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-500" />}
            {status === "DONE"    && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />}
            {status === "FAILED"  && <AlertTriangle className="w-3.5 h-3.5 text-red-500" />}
            <span className="text-[13px] font-semibold text-slate-700">
              {status === "RUNNING" ? "Certification en cours…" : status === "DONE" ? "Terminée" : status === "FAILED" ? "Échec" : status}
            </span>
            <span className="ml-auto text-[11px] text-slate-400 tabular-nums">{processed} / {counters.total}</span>
          </div>
          {phase && <div className={`text-[11px] ${status === "FAILED" ? "text-red-600" : "text-slate-500"}`} role="status">{phase}</div>}
          <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden flex">
            {segments.map((s, i) => s.val > 0 && (
              <div key={i} className={`${s.color} transition-all duration-700 ease-out`} style={{ width: `${pct(s.val, t)}%` }} />
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 xl:grid-cols-11">
        {kpis.map((k, i) => (
          <div key={i} className="text-center py-2 px-1 rounded-lg bg-slate-50 border border-slate-100">
            <div className={`text-lg font-bold tabular-nums ${k.cls}`}>{k.val}</div>
            <div className="text-[10px] text-slate-400 leading-tight mt-0.5">{k.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Detail panel ─────────────────────────────────────────────────────────────
function DataCard({ title, icon, badge, children }: {
  title: string; icon: React.ReactNode;
  badge?: { label: string; cls: string };
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-slate-100 bg-white overflow-hidden">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-50 bg-slate-50/60">
        <span className="text-slate-400 flex items-center">{icon}</span>
        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{title}</span>
        {badge && <span className={`ml-auto text-[10px] font-bold px-2 py-0.5 rounded border ${badge.cls}`}>{badge.label}</span>}
      </div>
      <div className="p-3 space-y-1.5">{children}</div>
    </div>
  );
}

function DataRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between items-baseline gap-2">
      <span className="text-[11px] text-slate-400 shrink-0">{label}</span>
      <span className="text-[12px] font-medium text-slate-700 text-right">{children}</span>
    </div>
  );
}

// ─── Table row ────────────────────────────────────────────────────────────────
// src/features/certification/CertificationPage.tsx
// PATCH — affichage double source Grid + ACM
//
// SEUL ResultRow est modifié.
// Logique :
//   - Grid card  : toujours affichée si Grid était disponible (acm_available=False)
//   - ACM card   : toujours affichée si estim_conso_acm_* est non-null
//     · acm_available=True  → badge "Source active"    (ACM utilisé pour la certification)
//     · acm_available=False → badge "Référence"         (ACM affiché pour information, Grid a certifié)
//   - Aucune donnée → "Indisponible" dans les deux cas
//
// Tout le reste du fichier (imports, helpers, autres composants, Page) est identique.

// ─── Validation Approuver / Rejeter (cahier v4 §3.2) + historique des statuts ──
function ValidationPanel({ result, open, onDecided }: {
  result: CertificationResult; open: boolean; onDecided: (r: CertificationResult) => void;
}) {
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState<"APPROVE" | "REJECT" | null>(null);
  const [comment, setComment] = useState("");
  const { data: history } = useQuery({
    queryKey: ["cert-result-history", result.id, result.status],
    queryFn: () => getCertResultHistory(result.id),
    enabled: open,
  });
  const mut = useMutation({
    mutationFn: (d: "APPROVE" | "REJECT") => decideCertResult(result.id, d, comment || undefined),
    onSuccess: (r) => {
      toast.success(`Facture ${r.numero_facture} : ${STATUS_CFG[r.status]?.label ?? r.status}`);
      setConfirm(null);
      onDecided(r);   // la fiche affiche le nouveau statut ; la liste est rechargée à sa fermeture
      qc.invalidateQueries({ queryKey: ["cert-batches"] });
      qc.invalidateQueries({ queryKey: ["cert-kpis", r.cert_batch] });
      qc.invalidateQueries({ queryKey: ["cert-result-history", r.id] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.detail ?? "Décision impossible"),
  });
  const approveTo = APPROVE_TO[result.status];

  return (
    <div className="mt-3 grid gap-2.5 md:grid-cols-2">
      <DataCard title="Validation" icon={<ShieldCheck className="w-3 h-3" />}>
        {result.decision_validation ? (
          <div className="text-[12px] text-slate-700 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold">
              {result.decision_validation === "APPROVED"
                ? <><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Approuvée</>
                : <><XCircle className="w-3.5 h-3.5 text-red-600" /> Rejetée</>}
              <span className="font-normal text-slate-500">
                par {result.decision_by_username ?? "—"} le {fmtDT(result.date_decision)}
              </span>
            </div>
            {result.status_avant_decision && (
              <div className="text-[11px] text-slate-500">
                Statut avant décision : {STATUS_CFG[result.status_avant_decision]?.label ?? result.status_avant_decision}
              </div>
            )}
            {result.decision_comment && <div className="text-[11px] text-slate-600 italic">« {result.decision_comment} »</div>}
          </div>
        ) : approveTo ? (
          <div className="space-y-2">
            <p className="text-[11px] text-slate-500">
              {result.status === "MESURE_A_VERIFIER"
                ? "Vérifiez la facture ET la source de mesure (AC Meter ou historique Sénélec) avant de décider."
                : "Vérifiez les données FMS, l'historique Sénélec et le recalcul HTVA avant de décider."}
            </p>
            <textarea value={comment} onChange={e => setComment(e.target.value)} rows={2}
              placeholder="Commentaire (facultatif)" aria-label="Commentaire de validation"
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-[12px] focus:outline-none focus:ring-1 focus:ring-sky-400" />
            {confirm ? (
              <div role="alertdialog" aria-label="Confirmer la décision" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 space-y-2">
                <div className="text-[12px] text-amber-900">
                  {confirm === "APPROVE"
                    ? <>Approuver : la facture passe en <strong>{STATUS_CFG[approveTo]?.label}</strong>.</>
                    : <>Rejeter : la facture passe en <strong>Rejeté</strong>.</>}
                  {" "}Action irréversible.
                </div>
                <div className="flex gap-2 justify-end">
                  <button onClick={() => setConfirm(null)} disabled={mut.isPending}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-600">Annuler</button>
                  <button onClick={() => mut.mutate(confirm)} disabled={mut.isPending}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-white ${confirm === "APPROVE" ? "bg-emerald-600 hover:bg-emerald-700" : "bg-red-600 hover:bg-red-700"}`}>
                    {mut.isPending && <Loader2 className="w-3 h-3 animate-spin" />} Confirmer
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex gap-2">
                <button onClick={() => setConfirm("APPROVE")}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-bold">
                  <Check className="w-3.5 h-3.5" /> Approuver
                </button>
                <button onClick={() => setConfirm("REJECT")}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 text-[12px] font-bold">
                  <X className="w-3.5 h-3.5" /> Rejeter
                </button>
              </div>
            )}
          </div>
        ) : (
          <p className="text-[11px] text-slate-400">
            {result.status.startsWith("CERTIFIED") ? "Certification automatique — aucune action requise."
              : result.status === "UNKNOWN_CONTRACT" ? "Corriger le référentiel contrat → site puis « Reprendre le calcul »."
              : result.status === "PERIODE_DEJA_FACTUREE" ? "Rejet automatique : vérifier la facture et clôturer."
              : result.status === "PERIODE_IMPAYEE" ? "Rejet automatique : régularisation puis relance."
              : "Aucune validation manuelle pour ce statut."}
          </p>
        )}
        {result.date_cloture && <div className="text-[10px] text-slate-400 pt-1">Clôturée le {fmtDT(result.date_cloture)}</div>}
      </DataCard>

      <DataCard title="Historique des statuts" icon={<History className="w-3 h-3" />}>
        {!history ? (
          <p className="text-[11px] text-slate-400">Chargement…</p>
        ) : history.length === 0 ? (
          <p className="text-[11px] text-slate-400">Aucun historique (facture calculée avant le suivi des statuts).</p>
        ) : (
          <ol className="space-y-1">
            {history.map((h, i) => (
              <li key={i} className="text-[11px] text-slate-600">
                <span className="tabular-nums text-slate-400">{fmtDT(h.changed_at)}</span>{" · "}
                {h.from_status ? `${STATUS_CFG[h.from_status]?.label ?? h.from_status} → ` : ""}
                <strong>{STATUS_CFG[h.to_status]?.label ?? h.to_status}</strong>
                {" · "}{h.source === "AUTO" ? "automatique" : h.source === "DECISION" ? `décision ${h.changed_by ?? ""}` : "relance"}
                {h.comment ? <span className="italic"> — {h.comment}</span> : null}
              </li>
            ))}
          </ol>
        )}
      </DataCard>
    </div>
  );
}

function ResultRow({ result: listed }: { result: CertificationResult }) {
  const qc = useQueryClient();
  const [open, setOpenState] = useState(false);
  const [decided, setDecided] = useState<CertificationResult | null>(null);
  const result = decided ?? listed;
  const setOpen = (o: boolean) => {
    setOpenState(o);
    if (!o && decided) qc.invalidateQueries({ queryKey: ["cert-results"] });
  };
  useEffect(() => { setDecided(null); }, [listed]);
  const src = getSourceTag(result);

  // Grid était-il la source de certification ?
  const gridUsed = result.fms_available && !result.acm_available;
  // ACM était-il la source de certification (fallback Grid absent) ?
  const acmUsed  = result.acm_available;
  // Y a-t-il une donnée ACM disponible pour affichage (même si pas utilisée) ?
  const acmDataAvailable =
    result.estim_conso_acm_periode != null ||
    result.estim_conso_acm_30j != null;

  const isAlert = result.flag_mesure_alert;

  return (
    <>
      <tr
        onClick={() => setOpen(true)}
        className={`group border-b border-slate-100 cursor-pointer transition-all hover:bg-slate-50/80 ${result.status === "MESURE_A_VERIFIER" ? "bg-orange-100/70" : isAlert ? "bg-orange-50/30" : ""}`}
      >
        <td className="pl-4 pr-2 py-2.5 w-6">
          <span className="text-slate-300 group-hover:text-slate-500 transition-colors">
            <ChevronRight className="w-3.5 h-3.5" />
          </span>
        </td>

        <td className="px-3 py-2.5">
          {isAlert && <AlertTriangle className="w-3 h-3 text-orange-500 inline mr-1 -mt-0.5" />}
          <span className="font-mono text-[12px] font-semibold text-slate-800">{result.numero_facture}</span>
          <div className="text-[10px] text-slate-400 mt-0.5">{result.numero_compte_contrat}</div>
        </td>

        <td className="px-3 py-2.5">
          <div className="text-[12px] font-semibold text-slate-700">{result.site_id ?? "—"}</div>
          <div className="text-[10px] text-slate-400 max-w-[120px] truncate">{result.site_name ?? ""}</div>
        </td>

        <td className="px-3 py-2.5 text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
          {fmtDate(result.date_debut_periode)}<span className="mx-1 text-slate-300">→</span>{fmtDate(result.date_fin_periode)}
        </td>

        <td className="px-3 py-2.5 text-right font-mono text-[12px] font-semibold text-slate-700 tabular-nums">
          {result.montant_ttc ? `${fmt(result.montant_ttc)} F` : "—"}
        </td>

        <td className="px-3 py-2.5"><StatusBadge status={result.status} hasAlert={isAlert} /></td>

        <td className="px-3 py-2.5 text-center">
          {result.montant_coherent === null ? (
            <span className="text-slate-300 text-[11px]">—</span>
          ) : result.montant_coherent ? (
            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
              <Check className="w-2.5 h-2.5" />
              {result.variation_montant_pct ? `${parseFloat(result.variation_montant_pct) >= 0 ? "+" : ""}${parseFloat(result.variation_montant_pct).toFixed(1)}%` : "OK"}
            </span>
          ) : (
            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-red-700 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded">
              <AlertTriangle className="w-2.5 h-2.5" />
              {result.variation_montant_pct ? `${parseFloat(result.variation_montant_pct) >= 0 ? "+" : ""}${parseFloat(result.variation_montant_pct).toFixed(1)}%` : "NOK"}
            </span>
          )}
        </td>

        <td className="px-3 py-2.5 text-center">
          <span className={`text-[10px] px-2 py-0.5 rounded border font-bold ${src.cls}`} title={src.title}>
            {src.label}
          </span>
        </td>

        <td className="px-3 py-2.5 text-center">
          {result.observations ? (
            <span title={result.observations} aria-label={result.observations}
              className={`inline-flex items-center ${result.flag_index_incoherent || result.doublon_facture ? "text-amber-600" : "text-slate-400"}`}>
              {result.flag_index_incoherent || result.doublon_facture ? <AlertTriangle className="w-3.5 h-3.5" /> : <Info className="w-3.5 h-3.5" />}
            </span>
          ) : <span className="text-slate-300 text-[11px]">—</span>}
        </td>
      </tr>

      {/* ── Detail modal ── */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="p-0 gap-0 border-0"
          style={{
            background: "white",
            borderRadius: 20,
            width: "100%",
            maxWidth: 980,
            maxHeight: "calc(100vh - 48px)",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
        >
          <div className="px-6 pt-5 pb-4 border-b border-slate-100 shrink-0">
            <div className="flex items-center gap-2.5 mb-1">
              {isAlert && <AlertTriangle className="w-4 h-4 text-orange-500 shrink-0" />}
              <DialogTitle asChild>
                <div className="font-mono text-[15px] font-bold text-slate-900">{result.numero_facture}</div>
              </DialogTitle>
              <StatusBadge status={result.status} hasAlert={isAlert} />
            </div>
            <div className="text-[11px] text-slate-500">
              {result.site_id ?? "—"}{result.site_name ? ` · ${result.site_name}` : ""}
              {" · "}{fmtDate(result.date_debut_periode)} → {fmtDate(result.date_fin_periode)}
              {" · "}<span className="font-mono">{result.numero_compte_contrat}</span>
            </div>
          </div>

          <div className="px-6 py-4 overflow-y-auto">

            {/* Alerte mesure v4 */}
            {/* ✅ v5 — Bandeau adaptatif : message différent selon certification */}
            {isAlert && (() => {
              const isCertified =
                result.status === "CERTIFIED_FMS" ||
                result.status === "CERTIFIED_SENELEC";
              return (
                <div className="mb-3 flex items-start gap-2.5 bg-orange-50 border border-orange-200 rounded-lg px-3 py-2.5">
                  <AlertTriangle className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-[12px] font-bold text-orange-800">
                      {isCertified ? "Certifiée avec alerte mesure" : "Alerte mesure"}
                    </div>
                    <div className="text-[11px] text-orange-600 mt-0.5">
                      {isCertified ? (
                        <>
                          La facture <strong>passe</strong> le seuil de certification (écart mesure ≤ 5 %),
                          mais la mesure FMS présente une anomalie : écart &gt; 50 % dans un sens ou dans l'autre,
                          ou écart &gt; 50pts entre période et 30j.
                          <br />
                          <span className="text-orange-700 font-medium">
                            À investiguer côté capteur — pas côté facture.
                          </span>
                        </>
                      ) : (
                        <>
                          Consommation facturée anormale (&lt; 50% ou &gt; 150% de la mesure FMS / historique),
                          ou incohérence interne entre période et 30 derniers jours.
                          <br />
                          <span className="text-orange-700 font-medium">
                            Vérifier la facture ET la source de mesure.
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {result.observations && (
              <div className="mb-3 flex items-start gap-2.5 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2.5">
                <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="text-[12px] font-bold text-amber-900">Observations</div>
                  <ul className="text-[11px] text-amber-800 mt-0.5 list-disc pl-4">
                    {result.observations.split("\n").map((o, i) => <li key={i}>{o}</li>)}
                  </ul>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5">

              {/* ── Consommations ───────────────────────────────────────── */}
              <DataCard title="Consommations" icon={<Activity className="w-3 h-3" />}>
                <DataRow label="Période">{result.conso_facturee_periode ? `${fmt(result.conso_facturee_periode, 1)} kWh` : "—"}</DataRow>
                <DataRow label="Norm. 30j">{result.conso_facturee_30j ? `${fmt(result.conso_facturee_30j, 1)} kWh` : "—"}</DataRow>
                <DataRow label="Nb jours">{result.nb_jours_facturation ?? "—"}</DataRow>
                <div className="border-t border-slate-50 pt-1.5 mt-0.5">
                  <DataRow label="Histo dernier">{result.histo_last_conso ? `${fmt(result.histo_last_conso, 1)} kWh` : "—"}</DataRow>
                  <DataRow label="Histo 3M avg">{result.histo_3mois_avg ? `${fmt(result.histo_3mois_avg, 1)} kWh` : "—"}</DataRow>
                  <DataRow label="Ratio histo"><RatioPill value={result.ratio_histo_3mois} /></DataRow>
                </div>
              </DataCard>

              {/* ── FMS Grid — source PRIMAIRE ───────────────────────────── */}
              <DataCard
                title="FMS Grid"
                icon={<Database className="w-3 h-3" />}
                badge={
                  gridUsed
                    ? { label: "Source active", cls: "bg-sky-50 text-sky-700 border-sky-200" }
                    : acmUsed
                    ? { label: "Indisponible",  cls: "bg-slate-50 text-slate-400 border-slate-200" }
                    : undefined
                }
              >
                {/* Grid indispo (ACM utilisé à la place) */}
                {acmUsed ? (
                  <p className="text-[11px] text-slate-400">
                    Grid indisponible — ACM utilisé pour la certification
                  </p>
                ) : !result.fms_available ? (
                  <p className="text-[11px] text-slate-400">Aucune donnée eFMS</p>
                ) : (
                  /* Grid disponible et utilisé */
                  <>
                    <DataRow label="Conso période">
                      {result.conso_fms_periode ? `${fmt(result.conso_fms_periode, 1)} kWh` : "—"}
                    </DataRow>
                    <DataRow label="Conso 30j">
                      {result.conso_fms_30j ? `${fmt(result.conso_fms_30j, 1)} kWh` : "—"}
                    </DataRow>
                    <DataRow label="Dernier mois">{fmtDate(result.fms_last_complete_month)}</DataRow>
                    <div className="border-t border-slate-50 pt-1.5 mt-0.5">
                      <DataRow label="Ratio période"><RatioPill value={result.ratio_fms_periode} /></DataRow>
                      <DataRow label="Ratio 30j"><RatioPill value={result.ratio_fms_30j} /></DataRow>
                    </div>
                    {result.fms_error && (
                      <div className="text-[10px] text-orange-600 bg-orange-50 border border-orange-200 rounded px-2 py-1 mt-1">
                        {result.fms_error}
                      </div>
                    )}
                  </>
                )}
              </DataCard>

              {/* ── ACM — fallback OU référence informatif ───────────────── */}
              <DataCard
                title="AC Power Meter"
                icon={<Cpu className="w-3 h-3" />}
                badge={
                  acmUsed
                    // ACM a certifié (Grid était absent)
                    ? { label: "Source active",  cls: "bg-violet-50 text-violet-700 border-violet-200" }
                    : acmDataAvailable
                    // ACM disponible mais Grid a certifié → affichage informatif
                    ? { label: "Référence",      cls: "bg-slate-50 text-slate-500 border-slate-200" }
                    : undefined
                }
              >
                {!acmDataAvailable ? (
                  /* Pas de donnée ACM du tout */
                  <p className="text-[11px] text-slate-400">Indisponible</p>
                ) : (
                  /* Donnée ACM présente — certifié via ACM OU juste affiché */
                  <>
                    <DataRow label="Conso période">
                      {result.estim_conso_acm_periode ? `${fmt(result.estim_conso_acm_periode, 1)} kWh` : "—"}
                    </DataRow>
                    <DataRow label="Conso 30j">
                      {result.estim_conso_acm_30j ? `${fmt(result.estim_conso_acm_30j, 1)} kWh` : "—"}
                    </DataRow>
                    {(result.ratio_acm_periode != null || result.ratio_acm_30j != null) && (
                      <div className="border-t border-slate-50 pt-1.5 mt-0.5">
                        <DataRow label="Ratio période"><RatioPill value={result.ratio_acm_periode} /></DataRow>
                        <DataRow label="Ratio 30j"><RatioPill value={result.ratio_acm_30j} /></DataRow>
                      </div>
                    )}
                    {/* Note informative quand Grid a certifié mais ACM est affiché */}
                    {!acmUsed && (
                      <p className="text-[10px] text-slate-400 mt-1.5">
                        Affiché à titre informatif — Grid utilisé pour la certification
                      </p>
                    )}
                    {result.acm_error && (
                      <div className="text-[10px] text-orange-600 bg-orange-50 border border-orange-200 rounded px-2 py-1 mt-1">
                        {result.acm_error}
                      </div>
                    )}
                  </>
                )}
              </DataCard>

              {/* ── Cohérence Montant ────────────────────────────────────── */}
              <DataCard title="Cohérence Montant" icon={<Receipt className="w-3 h-3" />}>
                <DataRow label="HTVA facturé">{result.montant_hors_tva ? `${fmt(result.montant_hors_tva)} F` : "—"}</DataRow>
                <DataRow label="HTVA recalculé">{result.montant_htva_calcule ? `${fmt(result.montant_htva_calcule)} F` : "—"}</DataRow>
                {result.variation_montant_pct != null && (
                  <DataRow label="Variation">
                    <span className={`font-mono font-bold ${result.montant_coherent ? "text-emerald-600" : result.montant_coherent === false ? "text-red-600" : "text-slate-500"}`}>
                      {parseFloat(result.variation_montant_pct) >= 0 ? "+" : ""}{parseFloat(result.variation_montant_pct).toFixed(2)}%
                    </span>
                  </DataRow>
                )}
                <div className="border-t border-slate-50 pt-1.5 mt-0.5">
                  <DataRow label="Tolérance 7%">
                    {result.montant_coherent === null ? (
                      <span className="text-slate-400">—</span>
                    ) : result.montant_coherent ? (
                      <span className="text-emerald-600 font-semibold flex items-center gap-0.5">
                        <CheckCircle2 className="w-3 h-3" /> Cohérent
                      </span>
                    ) : (
                      <span className="text-red-600 font-semibold flex items-center gap-0.5">
                        <AlertTriangle className="w-3 h-3" /> Incohérent
                      </span>
                    )}
                  </DataRow>
                </div>
                {result.montant_check_error && (
                  <div className="text-[10px] text-orange-600 bg-orange-50 border border-orange-200 rounded px-2 py-1 mt-1">
                    {result.montant_check_error}
                  </div>
                )}
              </DataCard>

            </div>

            {/* Règle de certification */}
            {result.certified_by_rule && (
              <div className="mt-2.5 flex items-center gap-2">
                <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-[11px] text-slate-500">Certifié par</span>
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${RULE_PILL[result.certified_by_rule] ?? "bg-slate-50 text-slate-600 border-slate-200"}`}>
                  {RULE_LABELS[result.certified_by_rule] ?? result.certified_by_rule}
                </span>
              </div>
            )}

            <ValidationPanel result={result} open={open} onDecided={setDecided} />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ─── Tableau de bord de la campagne : KPI et monitoring des sites (cahier v4 §3.1, §2.4) ──
function Kpi({ label, value, sub, tone = "text-slate-800", alert, onClick }: {
  label: string; value: string; sub?: string; tone?: string; alert?: "red" | "orange" | "amber"; onClick?: () => void;
}) {
  const ring = alert === "red" ? "border-red-300 bg-red-50" : alert === "orange" ? "border-orange-300 bg-orange-50"
    : alert === "amber" ? "border-amber-300 bg-amber-50" : "border-slate-100 bg-slate-50";
  const Tag = onClick ? "button" : "div";
  return (
    <Tag onClick={onClick} className={`text-left rounded-lg border px-3 py-2 ${ring} ${onClick ? "hover:brightness-95 transition" : ""}`}>
      <div className={`text-[17px] font-extrabold tabular-nums leading-tight ${tone}`}>{value}</div>
      <div className="text-[10px] font-semibold text-slate-500 leading-tight mt-0.5">{label}</div>
      {sub && <div className="text-[10px] text-slate-400 leading-tight">{sub}</div>}
    </Tag>
  );
}

const pctStr = (v: number | null | undefined) => (v == null ? "—" : `${v.toLocaleString("fr-FR")} %`);
const numStr = (v: number | null | undefined, unit = "") => (v == null ? "—" : `${v.toLocaleString("fr-FR")}${unit}`);

function BatchDashboard({ batchId, status }: { batchId: number; status: string }) {
  const [showSites, setShowSites] = useState(false);
  const live = status === "RUNNING" || status === "PENDING";
  const { data: k } = useQuery({
    queryKey: ["cert-kpis", batchId], queryFn: () => getCertBatchKpis(batchId), refetchInterval: live ? 10000 : false,
  });
  const { data: sites, isError: sitesError } = useQuery({
    queryKey: ["cert-sites", batchId], queryFn: () => getCertBatchSites(batchId), staleTime: 60000,
  });
  const over = (v: number | null | undefined, max: number) => v != null && v > max;

  return (
    <div className="mt-4">
      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Tableau de bord de l'échéance</div>
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2">
        <Kpi label="Sites monitorés" value={sites ? numStr(sites.nb_sites_monitores) : sitesError ? "—" : "…"} sub="référentiel contrats" />
        <Kpi label="Sites avec facture" value={sites ? numStr(sites.nb_sites_avec_facture) : "…"} />
        <Kpi label="⚠ Sites sans facture" value={sites ? numStr(sites.nb_sites_sans_facture) : "…"}
          tone={sites && sites.nb_sites_sans_facture > 0 ? "text-red-700" : "text-slate-800"}
          alert={sites && sites.nb_sites_sans_facture > 0 ? "red" : undefined}
          sub={sites ? `${sites.nb_derniere_facture_ancienne} dernière facture > ${sites.seuil_jours_derniere_facture ?? 60} j · voir la liste` : undefined}
          onClick={sites ? () => setShowSites(true) : undefined} />
        <Kpi label="⚠ Mesures à vérifier" value={k ? numStr(k.mesures_a_verifier) : "…"}
          tone={k && k.mesures_a_verifier > 0 ? "text-orange-700" : "text-slate-800"}
          alert={k && k.mesures_a_verifier > 0 ? "orange" : undefined} sub={k ? `taux ${pctStr(k.taux_alerte_mesure)} · cible < 5 %` : undefined} />
        <Kpi label="Taux de certification auto" value={k ? pctStr(k.taux_certification_auto) : "…"} sub="cible > 80 %"
          tone={k && k.taux_certification_auto != null && k.taux_certification_auto < 80 ? "text-amber-700" : "text-emerald-700"} />
        <Kpi label="Taux d'anomalie" value={k ? pctStr(k.taux_anomalie) : "…"} sub="alerte si > 15 %"
          alert={k && over(k.taux_anomalie, 15) ? "amber" : undefined} />
        <Kpi label="Taux de rejet auto" value={k ? pctStr(k.taux_rejet_auto) : "…"} sub="alerte si > 5 %"
          alert={k && over(k.taux_rejet_auto, 5) ? "amber" : undefined} />
        <Kpi label="À valider" value={k ? numStr(k.en_attente_decision) : "…"} sub={k ? `${numStr(k.incoherences_index)} incohérence(s) d'index` : undefined} />
        <Kpi label="Délai traitement auto" value={k ? numStr(k.delai_traitement_auto_h, " h") : "…"} sub="cible < 2 h" />
        <Kpi label="Délai moyen validation" value={k ? numStr(k.delai_validation_j, " j") : "…"} sub="cible < 3 j" />
        <Kpi label="Taux d'approbation manuelle" value={k ? pctStr(k.taux_approbation_manuelle) : "…"} />
        <Kpi label="Écart montant moyen" value={k ? pctStr(k.ecart_montant_moyen_pct) : "…"} sub="cible < 3 %" />
      </div>

      <Dialog open={showSites} onOpenChange={setShowSites}>
        <DialogContent className="max-w-3xl" style={{ maxHeight: "calc(100vh - 48px)", overflowY: "auto" }}>
          <DialogTitle className="text-[15px] font-bold text-slate-900 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-red-500" /> Sites sans facture — échéance {sites?.echeance}
          </DialogTitle>
          <DialogDescription className="text-[12px] text-slate-500">
            {sites ? `${sites.nb_sites_sans_facture.toLocaleString("fr-FR")} site(s) monitoré(s) sur ${sites.nb_sites_monitores.toLocaleString("fr-FR")} sans facture Sénélec sur l'échéance. ` : ""}
            Dernière facture = fin de la dernière période facturée reçue ; en ambre si elle date de plus de {sites?.seuil_jours_derniere_facture ?? 60} jours avant l'échéance.
          </DialogDescription>
          {sites && (
            <table className="w-full text-left text-[12px]">
              <thead className="text-[10px] uppercase tracking-widest text-slate-400 border-b border-slate-100">
                <tr><th className="py-1.5">Site</th><th>Nom</th><th>Dernière facture</th><th className="text-right">Jours</th></tr>
              </thead>
              <tbody>
                {sites.sites.filter(r => !r.has_facture_echeance).map(r => (
                  <tr key={r.site_id} className="border-b border-slate-50">
                    <td className="py-1.5 font-semibold text-slate-700">{r.site_id}</td>
                    <td className="text-slate-500 truncate max-w-[220px]">{r.site_name ?? "—"}</td>
                    <td className={r.alerte_derniere_ancienne ? "text-amber-700 font-semibold" : "text-slate-600"}>
                      {r.alerte_derniere_ancienne && <Clock className="w-3 h-3 inline mr-1 -mt-0.5" />}
                      {r.last_invoice_date ? fmtDate(r.last_invoice_date) : "Aucune facture reçue"}
                    </td>
                    <td className={`text-right tabular-nums ${r.alerte_derniere_ancienne ? "text-amber-700 font-semibold" : "text-slate-500"}`}>
                      {r.jours_depuis_derniere ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Upload zone ──────────────────────────────────────────────────────────────
function UploadZone({ onFile }: { onFile: (f: File) => void }) {
  const [drag, setDrag] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const handle = useCallback((f: File) => {
    if (!f.name.match(/\.(xlsx|xls|csv)$/i)) { toast.error("Format non supporté"); return; }
    onFile(f);
  }, [onFile]);
  return (
    <div
      onDragOver={e => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={e => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) handle(f); }}
      onClick={() => ref.current?.click()}
      className={`relative cursor-pointer rounded-xl border-2 border-dashed transition-all duration-200 p-10 text-center group ${drag ? "border-sky-400 bg-sky-50/50" : "border-slate-200 hover:border-slate-300 hover:bg-slate-50/50"}`}
    >
      <input ref={ref} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) handle(f); }} />
      <div className={`w-12 h-12 rounded-xl mx-auto mb-3 flex items-center justify-center border transition-all ${drag ? "bg-sky-500 border-sky-500 text-white" : "bg-white border-slate-200 text-slate-400 group-hover:border-slate-300"}`}>
        <FileSpreadsheet className="w-6 h-6" />
      </div>
      <p className="text-[13px] font-semibold text-slate-700 mb-0.5">{drag ? "Relâchez pour importer" : "Déposer le fichier Sénélec"}</p>
      <p className="text-[11px] text-slate-400">.xlsx · .xls · .csv</p>
    </div>
  );
}

// ─── Page principale ──────────────────────────────────────────────────────────
export default function CertificationPage() {
  const qc = useQueryClient();
  const [step, setStep]       = useState<Step>("upload");
  const [uploadedFile, setUploadedFile]   = useState<File | null>(null);
  const [importResult, setImportResult]   = useState<{
    batchId: number; filename: string; taskId: string | null;
    taskStatus: "PENDING"|"RUNNING"|"SUCCESS"|"FAILURE"|null;
    taskProgress: number; taskMessage: string | null;
    rowsCreated: number; rowsUpdated: number; missingSites: number;
    monthlyRowsCreated: number; issuesLogged: number;
    skippedMissingRequired: number; skippedInvalidPeriod: number; skippedDuplicateInFile: number;
  } | null>(null);
  const [echeance, setEcheance]           = useState("");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [pollingBatchId, setPollingBatchId] = useState<number | null>(null);
  const [selectedBatchId, setSelectedBatchId] = useState<number | null>(null);
  // Filtres du cahier v4 §3.3
  const [statusSel, setStatusSel]         = useState<string[]>([]);
  const [category, setCategory]           = useState<CertCategory | "">("");
  const [siteQ, setSiteQ]                 = useState("");
  const [dateFrom, setDateFrom]           = useState("");
  const [dateTo, setDateTo]               = useState("");
  const [decisionF, setDecisionF]         = useState<"" | "APPROVED" | "REJECTED" | "PENDING">("");
  const [variationMin, setVariationMin]   = useState(0);
  const [onlyAlerts, setOnlyAlerts]       = useState(false); // ✅ v4 filtre alerte
  const [onlyIndex, setOnlyIndex]         = useState(false);
  const [debouncedSiteQ, setDebouncedSiteQ] = useState("");
  useEffect(() => { const t = setTimeout(() => setDebouncedSiteQ(siteQ.trim()), 350); return () => clearTimeout(t); }, [siteQ]);
  const [resultsPage, setResultsPage]     = useState(1);
  const [summaryBatchId, setSummaryBatchId] = useState<number | null>(null);
  // Campagne à supprimer (fenêtre de confirmation ouverte tant que non null).
  const [deleteTargetId, setDeleteTargetId] = useState<number | null>(null);
  const [isExporting, setIsExporting]     = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);

  const { data: efms, isLoading: efmsLoading } = useQuery({
    queryKey: ["efms-health"], queryFn: checkEfmsHealth, refetchInterval: 60000, retry: false,
  });
  const { data: batchesRaw, refetch: refetchBatches } = useQuery({
    queryKey: ["cert-batches"], queryFn: () => listCertBatches(),
    // Une campagne en cours se met à jour seule (progression et fin), sans rouvrir la fenêtre d'import.
    refetchInterval: (q) => {
      const d: any = q.state.data;
      const list: CertificationBatch[] = Array.isArray(d) ? d : d?.results ?? [];
      return list.some(b => b.status === "RUNNING" || b.status === "PENDING") ? 5000 : false;
    },
  });
  const certBatches: CertificationBatch[] = Array.isArray(batchesRaw) ? batchesRaw : (batchesRaw as any)?.results ?? [];

  // ✅ Par défaut, on affiche la dernière campagne (la plus récente)
  useEffect(() => {
    if (selectedBatchId === null && certBatches.length > 0) {
      const latest = [...certBatches].sort(
        (a, b) => new Date(b.launched_at).getTime() - new Date(a.launched_at).getTime()
      )[0];
      setSelectedBatchId(latest.id);
    }
  }, [certBatches, selectedBatchId]);

  const { data: pollData, isError: pollError } = useQuery({
    queryKey: ["cert-batch-status", pollingBatchId],
    queryFn: () => pollBatchStatus(pollingBatchId!),
    enabled: pollingBatchId !== null,
    refetchInterval: (q) => {
      if (q.state.status === "error") return false;          // 404 / 500 : on arrête de relancer la requête
      const d = q.state.data;
      return (!d || d.status === "RUNNING" || d.status === "PENDING") ? 2500 : false;
    },
  });
  useEffect(() => {                                           // campagne introuvable ou erreur serveur : fin du suivi
    if (pollError) setPollingBatchId(null);
  }, [pollError]);

  const billingBatchId = importResult?.batchId ?? null;
  const { data: billingPoll } = useQuery({
    queryKey: ["billing-task-status", billingBatchId],
    queryFn: () => pollBillingImportStatus(billingBatchId!),
    enabled: billingBatchId !== null && step === "upload",
    refetchInterval: (q) => {
      if (q.state.status === "error") return false;          // 404 / 500 : on arrête de relancer la requête
      const d = q.state.data;
      return (!d || d.task_status === "PENDING" || d.task_status === "RUNNING") ? 2000 : false;
    },
  });

  useEffect(() => {
    if (!billingPoll || !importResult) return;
    setImportResult(prev => !prev ? prev : {
      ...prev,
      taskStatus:   billingPoll.task_status ?? null,
      taskProgress: billingPoll.task_progress ?? 0,
      taskMessage:  billingPoll.task_message ?? null,
      rowsCreated:  billingPoll.task_meta?.rows_created ?? 0,
      rowsUpdated:  billingPoll.task_meta?.rows_updated ?? 0,
      missingSites: billingPoll.task_meta?.invoices_without_site_count ?? 0,
      monthlyRowsCreated:     billingPoll.task_meta?.monthly_rows_created ?? 0,
      issuesLogged:           billingPoll.task_meta?.issues_logged ?? 0,
      skippedMissingRequired: billingPoll.task_meta?.skipped_missing_required ?? 0,
      skippedInvalidPeriod:   billingPoll.task_meta?.skipped_invalid_period ?? 0,
      skippedDuplicateInFile: billingPoll.task_meta?.skipped_duplicate_in_file ?? 0,
    });
    if (billingPoll.task_status === "SUCCESS") {
      toast.success(`Import terminé — ${(billingPoll.task_meta?.rows_created ?? 0) + (billingPoll.task_meta?.rows_updated ?? 0)} factures`);
      setStep("certify");
    }
    if (billingPoll.task_status === "FAILURE") toast.error(billingPoll.task_message ?? "Échec import");
  }, [billingPoll]);

  useEffect(() => {
    if (pollData?.status === "DONE" || pollData?.status === "FAILED") {
      setPollingBatchId(null);
      qc.invalidateQueries({ queryKey: ["cert-batches"] });
      if (pollData.status === "DONE") {
        toast.success("✓ Certification terminée");
        setSelectedBatchId(pollData.cert_batch_id);
        qc.invalidateQueries({ queryKey: ["cert-summary", pollData.cert_batch_id] });
        // Fin du calcul : on remplace la fenêtre d'import par le résumé de la campagne.
        setTimeout(() => { setShowImportModal(false); setSummaryBatchId(pollData.cert_batch_id); }, 600);
      } else {
        toast.error("Certification échouée");
      }
    }
  }, [pollData]);

  // Pagination serveur : l'API renvoie les résultats par pages ; sans elle, seules les 20 premières factures s'affichaient.
  const filters: CertResultFilters = {
    cert_batch: selectedBatchId ?? undefined,
    status: statusSel.length ? statusSel.join(",") : undefined,
    category: category || undefined,
    site_q: debouncedSiteQ || undefined,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
    decision: decisionF || undefined,
    variation_min: variationMin > 0 ? variationMin : undefined,
    flag_mesure_alert: onlyAlerts ? true : undefined, // ✅ v4
    flag_index_incoherent: onlyIndex ? true : undefined,
  };
  const filtersKey = JSON.stringify(filters);
  const filtersActive = statusSel.length > 0 || !!category || !!siteQ || !!dateFrom || !!dateTo || !!decisionF
    || variationMin > 0 || onlyAlerts || onlyIndex;
  const resetFilters = () => {
    setStatusSel([]); setCategory(""); setSiteQ(""); setDateFrom(""); setDateTo(""); setDecisionF("");
    setVariationMin(0); setOnlyAlerts(false); setOnlyIndex(false);
  };
  useEffect(() => { setResultsPage(1); }, [filtersKey]);
  const { data: resultsRaw, isLoading: loadingResults, isError: resultsError } = useQuery({
    queryKey: ["cert-results", selectedBatchId, filtersKey, resultsPage],
    queryFn: () => listCertResults({ ...filters, page: resultsPage, page_size: RESULTS_PAGE_SIZE }),
    enabled: selectedBatchId !== null,
    placeholderData: (prev) => prev,
  });
  const results: CertificationResult[] = Array.isArray(resultsRaw) ? resultsRaw : (resultsRaw as any)?.results ?? [];
  const resultsTotal: number = Array.isArray(resultsRaw) ? resultsRaw.length : (resultsRaw as any)?.count ?? results.length;
  const resultsPages = Math.max(1, Math.ceil(resultsTotal / RESULTS_PAGE_SIZE));
  const selectedBatch = certBatches.find(b => b.id === selectedBatchId);
  const deleteTarget = deleteTargetId === null ? undefined : certBatches.find(b => b.id === deleteTargetId);
  const batchLabel = (b: { echeance: string; import_batch: number }) => (b.echeance !== "N/A" ? b.echeance : `#${b.import_batch}`);

  // Export serveur (cahier v4 §3.4) : résultats filtrés, CERTIFICATION_GRID_{mois}_{annee}_{statut}_{horodatage}.
  const handleExport = async (fmt: "xlsx" | "csv") => {
    if (!selectedBatchId) return;
    setIsExporting(true);
    try {
      const name = await exportCertResults(filters, fmt);
      toast.success(`Export — ${resultsTotal.toLocaleString("fr-FR")} factures · ${name}`);
    } catch { toast.error("Erreur export"); }
    finally { setIsExporting(false); }
  };

  // Import resté « en file d'attente » trop longtemps : le service de traitement est saturé ou arrêté — on le dit au lieu d'attendre sans fin.
  const [queuedTooLong, setQueuedTooLong] = useState(false);
  useEffect(() => {
    setQueuedTooLong(false);
    if (!importResult || importResult.taskStatus !== "PENDING") return;
    const t = setTimeout(() => setQueuedTooLong(true), 90_000);
    return () => clearTimeout(t);
  }, [importResult?.batchId, importResult?.taskStatus]);

  const uploadMut = useMutation({
    mutationFn: async (file: File) => {
      setUploadProgress(0);
      const iv = setInterval(() => setUploadProgress(p => Math.min(p + 8, 85)), 200);
      try { const r = await importBillingFile(file, echeance); clearInterval(iv); setUploadProgress(100); return r; }
      catch (e) { clearInterval(iv); setUploadProgress(0); throw e; }
    },
    onSuccess: (data) => {
      setImportResult({
        batchId: data.batch.id, filename: data.batch.source_filename, taskId: data.task_id ?? null,
        taskStatus: "PENDING", taskProgress: 0, taskMessage: "En file d'attente…",
        rowsCreated: 0, rowsUpdated: 0, missingSites: 0,
        monthlyRowsCreated: 0, issuesLogged: 0,
        skippedMissingRequired: 0, skippedInvalidPeriod: 0, skippedDuplicateInFile: 0,
      });
      toast.info("Fichier reçu — import en cours…");
    },
    onError: (err: any) => toast.error(err?.response?.data?.detail ?? "Erreur import"),
  });

  const resumeMut = useMutation({
    mutationFn: (id: number) => resumeCertBatch(id),
    onSuccess: (d) => {
      toast.success(d.pending > 0
        ? `Reprise lancée — ${d.pending.toLocaleString("fr-FR")} facture(s) restant à calculer`
        : "Aucune facture en attente — la campagne est marquée terminée");
      setPollingBatchId(d.cert_batch_id);
      qc.invalidateQueries({ queryKey: ["cert-batches"] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.detail ?? "Reprise impossible"),
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) => deleteCertBatch(id),
    onSuccess: (_d, id) => {
      toast.success("Campagne supprimée — les factures importées sont conservées");
      setDeleteTargetId(null);
      if (selectedBatchId === id) setSelectedBatchId(null);
      qc.invalidateQueries({ queryKey: ["cert-batches"] });
      qc.removeQueries({ queryKey: ["cert-results", id] });
      qc.removeQueries({ queryKey: ["cert-summary", id] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.detail ?? "Suppression impossible"),
  });

  const launchMut = useMutation({
    mutationFn: () => launchCertification(importResult!.batchId),
    onSuccess: (data) => {
      toast.success("Certification lancée !");
      setPollingBatchId(data.cert_batch_id);
      setSelectedBatchId(data.cert_batch_id);
      qc.invalidateQueries({ queryKey: ["cert-batches"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.detail ?? "Erreur lancement");
      if (err?.response?.status === 409) setStep("upload");
    },
  });

  const isRunning    = pollingBatchId !== null;
  const activePoll   = isRunning ? pollData : null;

  const importBusy = uploadMut.isPending || isRunning ||
    (importResult != null && importResult.taskStatus !== "SUCCESS" && importResult.taskStatus !== "FAILURE");

  function openImportModal() {
    if (!importBusy) {
      setStep("upload");
      setImportResult(null);
      setUploadedFile(null);
      setUploadProgress(0);
      uploadMut.reset();
      setEcheance("");
    }
    setShowImportModal(true);
  }

  // Catégories de statut (boutons radio) et statuts (multi-sélection) — cahier v4 §3.3.
  const CATEGORY_FILTERS: { val: CertCategory | ""; label: string }[] = [
    { val: "", label: "Tous" },
    { val: "CERTIFIE", label: "Certifié" },
    { val: "ANOMALIE", label: "Anomalie" },
    { val: "ALERTE_MESURE", label: "⚠ Alerte mesure" },
    { val: "REJET", label: "Rejet" },
  ];
  const STATUS_CHOICES = [
    "CERTIFIED_FMS", "CERTIFIED_SENELEC", "CERTIFIED_WITH_GAP", "MESURE_A_VERIFIER", "NEEDS_REVIEW", "ANALYSES_SENELEC",
    "MONTANT_NON_COHERENT", "UNKNOWN_CONTRACT", "PERIODE_DEJA_FACTUREE", "PERIODE_IMPAYEE", "REJECTED",
    "PENDING_CERTIFICATION", "FMS_UNAVAILABLE",
  ];
  const toggleStatus = (st: string) => setStatusSel(sel => sel.includes(st) ? sel.filter(x => x !== st) : [...sel, st]);

  return (
    <div className="min-h-screen bg-[#F5F5F3]">
      <main className="px-6 py-6 space-y-4">

        {/* ── Header simple (même design que Tableau de bord / Suivi Facturation) ── */}
        <div className="bg-white rounded-[20px] shadow-[0_1px_3px_rgba(15,23,42,.04),0_8px_28px_rgba(15,23,42,.06)]">
          <div className="px-6 py-5 flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h1 className="text-[22px] font-extrabold text-slate-900 tracking-tight leading-tight">Certification</h1>
              <p className="text-[13px] text-slate-500 mt-1">Validation Sénélec × FMS Grid/ACM · statuts, alertes mesure et export.</p>
            </div>
            <div className="flex items-center gap-3">
              <EfmsDot reachable={efms?.efms_reachable} loading={efmsLoading} />
              <button onClick={openImportModal}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-950 text-white font-bold text-[13px] rounded-xl hover:bg-slate-800 transition-all shadow-lg shadow-slate-950/20">
                <Upload className="w-3.5 h-3.5" /> Importer une facture
              </button>
            </div>
          </div>
        </div>

        {/* ── Liste des campagnes + résultats ── */}
        <div className="space-y-3">

          {/* sélecteur campagne */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)] px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest shrink-0">Campagne</span>
              {certBatches.length === 0 ? (
                <span className="text-[11px] text-slate-400">Aucune campagne</span>
              ) : (
                <div className="flex gap-1.5 flex-wrap">
                  {certBatches.map(b => {
                    const active = selectedBatchId === b.id;
                    return (
                      <div key={b.id} className={`inline-flex items-stretch rounded border text-[11px] font-semibold transition-all ${
                        active ? "bg-slate-950 text-white border-slate-950" : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
                      }`}>
                        <button onClick={() => setSelectedBatchId(b.id)} aria-pressed={active} className="pl-2.5 pr-1.5 py-1">
                          {batchLabel(b)}
                          <span className="ml-1 text-[10px] text-slate-400">({b.total})</span>
                        </button>
                        <button onClick={() => setDeleteTargetId(b.id)}
                          aria-label={`Supprimer la campagne ${batchLabel(b)}`} title="Supprimer cette campagne"
                          className={`px-1.5 border-l ${active ? "border-slate-700 text-slate-400 hover:text-red-400" : "border-slate-200 text-slate-400 hover:text-red-600 hover:bg-red-50"} rounded-r transition`}>
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => refetchBatches()} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 transition"><RefreshCw className="w-3.5 h-3.5" /></button>
              <button onClick={openImportModal} className="flex items-center gap-1 text-[11px] font-semibold text-slate-600 px-3 py-1.5 rounded-lg hover:bg-slate-100 border border-slate-200 transition">
                <Upload className="w-3 h-3" /> Nouveau batch
              </button>
            </div>
          </div>

          {!selectedBatchId ? (
            <div className="bg-white rounded-xl border border-slate-200 min-h-[280px] flex flex-col items-center justify-center p-12 text-center shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
              <BarChart3 className="w-8 h-8 text-slate-200 mb-2.5" />
              <div className="text-[13px] text-slate-400 font-medium">Sélectionnez une campagne</div>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">

              {/* entête batch */}
              {selectedBatch && (
                <div className="px-6 py-5 border-b border-slate-100">
                  <div className="flex items-start justify-between mb-5 flex-wrap gap-2">
                    <div>
                      <h3 className="text-[15px] font-bold text-slate-900">Échéance {selectedBatch.echeance}</h3>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {selectedBatch.launched_by_username ?? "—"} · {fmtDT(selectedBatch.launched_at)}
                        {selectedBatch.finished_at && <> · fin {fmtDT(selectedBatch.finished_at)}</>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {canResume(selectedBatch) && (
                        <button onClick={() => resumeMut.mutate(selectedBatch.id)} disabled={resumeMut.isPending}
                          title="Calcule uniquement les factures encore en attente — rien n'est supprimé"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-sky-200 bg-sky-50 text-[11px] font-semibold text-sky-700 hover:bg-sky-100 disabled:opacity-50 transition">
                          {resumeMut.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <RotateCcw className="w-3 h-3" />} Reprendre le calcul
                        </button>
                      )}
                      <button onClick={() => setSummaryBatchId(selectedBatch.id)} disabled={selectedBatch.status !== "DONE"}
                        title={selectedBatch.status !== "DONE" ? "Disponible à la fin du calcul" : undefined}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition">
                        <ListChecks className="w-3 h-3" /> Résumé
                      </button>
                      <button onClick={() => setDeleteTargetId(selectedBatch.id)}
                        aria-label={`Supprimer la campagne ${selectedBatch.echeance}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 text-[11px] font-semibold text-red-600 hover:bg-red-50 transition">
                        <Trash2 className="w-3 h-3" /> Supprimer
                      </button>
                      <span className={`text-[11px] px-2.5 py-1 rounded font-bold border ${
                        selectedBatch.status === "DONE"    ? "bg-emerald-50 text-emerald-700 border-emerald-200" :
                        selectedBatch.status === "RUNNING" ? "bg-sky-50 text-sky-700 border-sky-200" :
                        "bg-slate-50 text-slate-500 border-slate-200"
                      }`}>{selectedBatch.status}</span>
                    </div>
                  </div>
                  <CertProgress status={selectedBatch.status} counters={selectedBatch} progress={selectedBatch.progress} />
                  <BatchDashboard batchId={selectedBatch.id} status={selectedBatch.status} />
                  {selectedBatch.status === "DONE" && <ControlesCertificationPanel batchId={selectedBatch.id} />}
                </div>
              )}

              {/* filtres — cahier v4 §3.3 */}
              <div className="px-5 py-3 border-b border-slate-100 space-y-2 bg-slate-50/50">
                <div className="flex items-center gap-2 flex-wrap" role="radiogroup" aria-label="Catégorie de statut">
                  <Filter className="w-3 h-3 text-slate-300 shrink-0" />
                  {CATEGORY_FILTERS.map(f => (
                    <button key={f.val} role="radio" aria-checked={category === f.val} onClick={() => setCategory(f.val)}
                      className={`px-2.5 py-0.5 rounded text-[11px] font-semibold border transition-all ${
                        category === f.val ? "bg-slate-950 text-white border-slate-950" : "bg-white text-slate-500 border-slate-200 hover:border-slate-300"
                      }`}>{f.label}</button>
                  ))}
                  <span className="mx-1 h-4 w-px bg-slate-200" />
                  <div className="relative">
                    <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
                    <input value={siteQ} onChange={e => setSiteQ(e.target.value)} placeholder="Site / Site_ID" aria-label="Rechercher un site"
                      className="pl-6 pr-2 py-0.5 w-40 rounded border border-slate-200 text-[11px] bg-white focus:outline-none focus:ring-1 focus:ring-sky-400" />
                  </div>
                  <label className="flex items-center gap-1 text-[11px] text-slate-500">
                    Période du
                    <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} aria-label="Début de période"
                      className="rounded border border-slate-200 px-1.5 py-0.5 text-[11px] bg-white" />
                    au
                    <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} aria-label="Fin de période"
                      className="rounded border border-slate-200 px-1.5 py-0.5 text-[11px] bg-white" />
                  </label>
                  <select value={decisionF} onChange={e => setDecisionF(e.target.value as any)} aria-label="Décision de validation"
                    className="rounded border border-slate-200 px-1.5 py-0.5 text-[11px] bg-white text-slate-600">
                    <option value="">Décision : toutes</option>
                    <option value="PENDING">En attente de décision</option>
                    <option value="APPROVED">Approuvé</option>
                    <option value="REJECTED">Rejeté</option>
                  </select>
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-500" title="Écart absolu entre HTVA Sénélec et HTVA recalculé">
                    Variation montant ≥ <span className="tabular-nums font-semibold text-slate-700 w-9">{variationMin} %</span>
                    <input type="range" min={0} max={100} step={1} value={variationMin} onChange={e => setVariationMin(Number(e.target.value))}
                      aria-label="Variation montant minimale" className="w-24 accent-slate-900" />
                  </label>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mr-1">Statuts</span>
                  {STATUS_CHOICES.map(st => {
                    const on = statusSel.includes(st);
                    return (
                      <button key={st} onClick={() => toggleStatus(st)} aria-pressed={on}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10.5px] font-semibold transition ${
                          on ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-500 border-slate-200 hover:border-slate-300"}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${STATUS_CFG[st]?.dot}`} />{STATUS_CFG[st]?.label ?? st}
                      </button>
                    );
                  })}
                  {/* ✅ v4 — toggle alerte mesure */}
                  <button onClick={() => setOnlyAlerts(o => !o)} aria-pressed={onlyAlerts}
                    className={`ml-1 flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-semibold border transition-all ${
                      onlyAlerts ? "bg-orange-500 text-white border-orange-500" : "bg-white text-orange-600 border-orange-200 hover:border-orange-300"
                    }`}>
                    <AlertTriangle className="w-3 h-3" /> Alertes mesure seulement
                  </button>
                  <button onClick={() => setOnlyIndex(o => !o)} aria-pressed={onlyIndex}
                    className={`flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-semibold border transition-all ${
                      onlyIndex ? "bg-amber-500 text-white border-amber-500" : "bg-white text-amber-700 border-amber-200 hover:border-amber-300"
                    }`}>
                    <Info className="w-3 h-3" /> Incohérences d'index
                  </button>
                  {filtersActive && (
                    <button onClick={resetFilters} className="text-[11px] font-semibold text-slate-500 underline underline-offset-2 ml-1">Réinitialiser</button>
                  )}

                  <div className="ml-auto flex items-center gap-2">
                    <span className="text-[11px] text-slate-400 tabular-nums">{resultsTotal.toLocaleString("fr-FR")} résultat{resultsTotal > 1 ? "s" : ""}</span>
                    {selectedBatch?.status === "DONE" && (
                      <>
                        <button onClick={() => handleExport("xlsx")} disabled={isExporting}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-bold transition-all">
                          {isExporting ? <Loader2 className="w-3 h-3 animate-spin" /> : <FileDown className="w-3 h-3" />} Export Excel
                        </button>
                        <button onClick={() => handleExport("csv")} disabled={isExporting}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-300 text-emerald-700 hover:bg-emerald-50 disabled:opacity-50 text-[11px] font-bold transition-all">
                          CSV
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* table */}
              <div className="overflow-x-auto" style={{ maxHeight: "560px", overflowY: "auto" }}>
                {loadingResults ? (
                  <div className="flex items-center justify-center py-16 text-slate-400 gap-2 text-[13px]">
                    <Loader2 className="w-4 h-4 animate-spin" /> Chargement…
                  </div>
                ) : resultsError ? (
                  <div role="alert" className="flex flex-col items-center justify-center py-16 text-red-600">
                    <AlertTriangle className="w-6 h-6 mb-2" />
                    <span className="text-[13px]">Impossible de charger les résultats</span>
                  </div>
                ) : results.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                    <BarChart3 className="w-6 h-6 mb-2" />
                    <span className="text-[13px]">Aucun résultat</span>
                  </div>
                ) : (
                  <table className="w-full text-left">
                    <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-100">
                      <tr className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                        <th className="pl-4 pr-2 py-2.5 w-6" />
                        <th className="px-3 py-2.5">Facture</th>
                        <th className="px-3 py-2.5">Site</th>
                        <th className="px-3 py-2.5">Période</th>
                        <th className="px-3 py-2.5 text-right">Montant TTC</th>
                        <th className="px-3 py-2.5">Statut</th>
                        <th className="px-3 py-2.5 text-center">
                          <span className="flex items-center justify-center gap-1"><Receipt className="w-3 h-3" /> Montant</span>
                        </th>
                        {/* ✅ "Source" — Grid primaire */}
                        <th className="px-3 py-2.5 text-center">
                          <span className="flex items-center justify-center gap-1"><Database className="w-3 h-3" /> Source</span>
                        </th>
                        <th className="px-3 py-2.5 text-center">Obs.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {results.map(r => <ResultRow key={r.id} result={r} />)}
                    </tbody>
                  </table>
                )}
              </div>
              {resultsPages > 1 && (
                <div className="px-4 py-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span className="tabular-nums">
                    {((resultsPage - 1) * RESULTS_PAGE_SIZE + 1).toLocaleString("fr-FR")}–{Math.min(resultsPage * RESULTS_PAGE_SIZE, resultsTotal).toLocaleString("fr-FR")} sur {resultsTotal.toLocaleString("fr-FR")}
                  </span>
                  <div className="flex items-center gap-1">
                    <button onClick={() => setResultsPage(p => Math.max(1, p - 1))} disabled={resultsPage <= 1}
                      aria-label="Page précédente"
                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 transition"><ChevronLeft className="w-3.5 h-3.5" /></button>
                    <span className="px-2 tabular-nums font-semibold text-slate-700">Page {resultsPage} / {resultsPages}</span>
                    <button onClick={() => setResultsPage(p => Math.min(resultsPages, p + 1))} disabled={resultsPage >= resultsPages}
                      aria-label="Page suivante"
                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 transition"><ChevronRight className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* ── Modal import + certification ── */}
      <CertSummaryDialog
        batchId={summaryBatchId}
        onClose={() => setSummaryBatchId(null)}
        onShowStatus={(st) => { if (summaryBatchId) setSelectedBatchId(summaryBatchId); resetFilters(); setStatusSel(st ? [st] : []); }}
      />

      <Dialog open={deleteTarget !== undefined} onOpenChange={(o) => { if (!o && !deleteMut.isPending) setDeleteTargetId(null); }}>
        <DialogContent className="max-w-md">
          <DialogTitle className="text-[15px] font-bold text-slate-900">Supprimer la campagne {deleteTarget ? batchLabel(deleteTarget) : ""} ?</DialogTitle>
          <DialogDescription className="text-[13px] text-slate-600">
            Les {deleteTarget ? deleteTarget.total.toLocaleString("fr-FR") : ""} résultats de certification seront supprimés définitivement.
            Les factures importées sont conservées : vous pourrez relancer la certification.
          </DialogDescription>
          {deleteTarget?.status === "RUNNING" && (
            <p className="text-[12px] text-amber-700">Calcul en cours : il sera arrêté, et les factures restantes ne seront pas calculées.</p>
          )}
          <div className="flex justify-end gap-2 mt-2">
            <button onClick={() => setDeleteTargetId(null)} disabled={deleteMut.isPending}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-[12px] font-semibold text-slate-600 hover:bg-slate-50">Annuler</button>
            <button onClick={() => deleteTarget && deleteMut.mutate(deleteTarget.id)} disabled={deleteMut.isPending || !deleteTarget}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-[12px] font-bold">
              {deleteMut.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />} Supprimer
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showImportModal} onOpenChange={(next) => { if (!next) setShowImportModal(false); }}>
        <DialogContent
          className="p-0 gap-0 border-0 max-w-2xl"
          style={{ maxHeight: "calc(100vh - 48px)", overflowY: "auto" }}
        >
          <div className="px-6 pt-5 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2.5 mb-3">
              <div className="w-8 h-8 rounded-lg bg-slate-950 flex items-center justify-center shrink-0">
                <Upload className="w-4 h-4 text-white" />
              </div>
              <DialogTitle asChild>
                <div className="text-[16px] font-bold text-slate-900">Importer une facture</div>
              </DialogTitle>
            </div>
            <StepBar current={step === "results" ? "certify" : step} />
          </div>

          <div className="p-6 space-y-4">
            {/* ── sous-étape : upload ── */}
            {step === "upload" && (
              <div className="space-y-3">
                {!uploadMut.isPending && !importResult && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-slate-50 border border-slate-100">
                      <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="text-[12px] font-semibold text-slate-600">Échéance <span className="text-red-400">*</span></span>
                      <input type="date" value={echeance} onChange={e => setEcheance(e.target.value)}
                        className="ml-auto rounded-lg border border-slate-200 px-2.5 py-1 text-[12px] focus:outline-none focus:ring-1 focus:ring-sky-400 focus:border-sky-400 bg-white" />
                    </div>
                    {!echeance && <p className="text-[11px] text-amber-600 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> Sélectionnez la date d'échéance</p>}
                    <div className={!echeance ? "opacity-40 pointer-events-none" : ""}>
                      <UploadZone onFile={f => { setUploadedFile(f); uploadMut.mutate(f); }} />
                    </div>
                  </div>
                )}

                {uploadMut.isPending && uploadedFile && (
                  <div className="rounded-lg border border-sky-100 bg-sky-50/40 p-4">
                    <div className="flex items-center gap-3 mb-3">
                      <FileSpreadsheet className="w-5 h-5 text-sky-500 shrink-0" />
                      <span className="text-[12px] font-semibold text-slate-700 truncate">{uploadedFile.name}</span>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-500 ml-auto shrink-0" />
                    </div>
                    <div className="h-1 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-sky-500 rounded-full transition-all duration-300" style={{ width: `${uploadProgress}%` }} />
                    </div>
                  </div>
                )}

                {importResult && (
                  <div className={`rounded-lg border p-4 flex items-center gap-3 ${
                    importResult.taskStatus === "SUCCESS" ? "border-emerald-200 bg-emerald-50/40" :
                    importResult.taskStatus === "FAILURE" ? "border-red-200 bg-red-50/40" :
                    "border-sky-200 bg-sky-50/30"
                  }`}>
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      importResult.taskStatus === "SUCCESS" ? "bg-emerald-500" :
                      importResult.taskStatus === "FAILURE" ? "bg-red-500" : "bg-sky-500"
                    }`}>
                      {importResult.taskStatus === "SUCCESS" ? <Check className="w-4.5 h-4.5 text-white" /> :
                       importResult.taskStatus === "FAILURE" ? <AlertTriangle className="w-4 h-4 text-white" /> :
                       <Loader2 className="w-4 h-4 text-white animate-spin" />}
                    </div>
                    <div>
                      <div className="text-[12px] font-bold text-slate-800">{importResult.filename}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {importResult.taskStatus === "SUCCESS" ? `${importResult.rowsCreated + importResult.rowsUpdated} factures importées` :
                         importResult.taskStatus === "FAILURE" ? "Import échoué" :
                         `${importResult.taskMessage ?? "En cours…"} (${importResult.taskProgress}%)`}
                      </div>
                      {queuedTooLong && importResult.taskStatus === "PENDING" && (
                        <div role="alert" className="text-[11px] text-amber-700 mt-1">
                          Toujours en attente après 90 s : le service de traitement des imports semble occupé ou arrêté. Le fichier est bien reçu (lot #{importResult.batchId}) et sera traité dès que le service reprend ; contactez l'administrateur si cela dure.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── sous-étape : certify ── */}
            {(step === "certify" || step === "results") && importResult && (
              <div className="space-y-4">
                {/* fichier importé */}
                <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                  </div>
                  <div className="flex-1">
                    <div className="text-[13px] font-bold text-slate-800">{importResult.filename}</div>
                    <div className="text-[11px] text-slate-500">{importResult.rowsCreated + importResult.rowsUpdated} factures · Batch #{importResult.batchId}{echeance && <> · <span className="font-semibold text-sky-600">{echeance}</span></>}</div>
                  </div>
                  {!isRunning && (
                    <button onClick={() => { setStep("upload"); setImportResult(null); setUploadedFile(null); setUploadProgress(0); uploadMut.reset(); setEcheance(""); }}
                      className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 transition"><X className="w-3.5 h-3.5" /></button>
                  )}
                </div>

                {/* Détail de l'import, avant de lancer quoi que ce soit — pour
                    vérifier que le fichier a bien été traité comme attendu
                    (nombre de lignes, doublons, factures sans site, etc.) */}
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <div className="text-[12px] font-bold text-slate-800 mb-3">Détail de l'import — à vérifier avant certification</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2.5">
                      <div className="text-[17px] font-extrabold text-emerald-700">{importResult.rowsCreated}</div>
                      <div className="text-[10.5px] text-emerald-700/80 font-semibold">Factures créées</div>
                      <div className="text-[10px] text-emerald-700/60 mt-0.5">Nouvelles, absentes avant cet import</div>
                    </div>
                    <div className="rounded-lg bg-sky-50 border border-sky-200 px-3 py-2.5">
                      <div className="text-[17px] font-extrabold text-sky-700">{importResult.rowsUpdated}</div>
                      <div className="text-[10.5px] text-sky-700/80 font-semibold">Factures mises à jour</div>
                      <div className="text-[10px] text-sky-700/60 mt-0.5">Existaient déjà, juste actualisées</div>
                    </div>
                    <div className={`rounded-lg px-3 py-2.5 border ${importResult.missingSites > 0 ? "bg-amber-50 border-amber-200" : "bg-slate-50 border-slate-200"}`}>
                      <div className={`text-[17px] font-extrabold ${importResult.missingSites > 0 ? "text-amber-700" : "text-slate-500"}`}>{importResult.missingSites}</div>
                      <div className={`text-[10.5px] font-semibold ${importResult.missingSites > 0 ? "text-amber-700/80" : "text-slate-500"}`}>Sans site rattaché</div>
                      <div className={`text-[10px] mt-0.5 ${importResult.missingSites > 0 ? "text-amber-700/60" : "text-slate-400"}`}>Contrat non reconnu — importée quand même, à relier plus tard</div>
                    </div>
                    <div className={`rounded-lg px-3 py-2.5 border ${importResult.issuesLogged > 0 ? "bg-amber-50 border-amber-200" : "bg-slate-50 border-slate-200"}`}>
                      <div className={`text-[17px] font-extrabold ${importResult.issuesLogged > 0 ? "text-amber-700" : "text-slate-500"}`}>{importResult.issuesLogged}</div>
                      <div className={`text-[10.5px] font-semibold ${importResult.issuesLogged > 0 ? "text-amber-700/80" : "text-slate-500"}`}>Issues (voir détail)</div>
                      <div className={`text-[10px] mt-0.5 ${importResult.issuesLogged > 0 ? "text-amber-700/60" : "text-slate-400"}`}>Points à vérifier — pas des erreurs bloquantes</div>
                    </div>
                  </div>
                  <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-slate-500">
                    <div><strong className="text-slate-700">{importResult.rowsCreated + importResult.rowsUpdated}</strong> facture(s) au total dans ce batch <span className="text-slate-400">(= le même nombre que dans le fichier)</span></div>
                    <div><strong className="text-slate-700">{importResult.monthlyRowsCreated}</strong> ligne(s) mensuelles générées</div>
                    {importResult.skippedMissingRequired > 0 && <div className="text-red-600"><strong>{importResult.skippedMissingRequired}</strong> vraiment ignorée(s) — il manque un champ obligatoire (contrat, n° facture ou dates)</div>}
                    {importResult.skippedInvalidPeriod > 0 && <div className="text-red-600"><strong>{importResult.skippedInvalidPeriod}</strong> vraiment ignorée(s) — la date de fin est avant la date de début</div>}
                    {importResult.skippedDuplicateInFile > 0 && <div className="text-slate-500"><strong>{importResult.skippedDuplicateInFile}</strong> doublon(s) dans le fichier — même facture présente 2 fois, une seule gardée</div>}
                  </div>
                </div>

                {!efmsLoading && !efms?.efms_reachable && (
                  <div className="flex items-start gap-2.5 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                    <div className="text-[11px]"><span className="font-bold text-amber-800">Snowflake hors ligne</span> — les mesures FMS ne peuvent pas être lues : seuls les contrats inconnus seront classés, les autres factures resteront « En attente ». Vous pourrez « Reprendre le calcul » quand Snowflake sera revenu.</div>
                  </div>
                )}

                <div className="bg-white rounded-xl border border-slate-200 p-8">
                  {!isRunning ? (
                    <div className="text-center space-y-6">
                      <div className="w-14 h-14 rounded-2xl bg-slate-950 mx-auto flex items-center justify-center">
                        <ShieldCheck className="w-7 h-7 text-white" />
                      </div>
                      <div>
                        <h3 className="text-[15px] font-bold text-slate-900 mb-1.5">Lancer la certification</h3>
                        <p className="text-[12px] text-slate-500 max-w-sm mx-auto leading-relaxed">
                          Chaque facture est certifiée via le <strong>FMS Grid</strong> (source principale), puis l'<strong>ACM</strong> en fallback, l'historique Sénélec et le recalcul du montant HTVA.
                        </p>
                      </div>

                      {/* ✅ Grid en premier */}
                      <div className="flex items-center justify-center gap-6 text-[11px] text-slate-500 flex-wrap">
                        <div className="flex items-center gap-1.5">
                          <Database className="w-3 h-3 text-sky-500" />
                          <span className="font-bold text-sky-700">Grid (principal)</span>
                        </div>
                        <span className="text-slate-300">→</span>
                        <div className="flex items-center gap-1.5">
                          <Cpu className="w-3 h-3 text-violet-500" />
                          <span>ACM (fallback)</span>
                        </div>
                        <span className="text-slate-300">→</span>
                        <div className="flex items-center gap-1.5">
                          <TrendingUp className="w-3 h-3 text-slate-400" />
                          <span>Histo Sénélec</span>
                        </div>
                        <span className="text-slate-300">→</span>
                        <div className="flex items-center gap-1.5">
                          <Receipt className="w-3 h-3 text-slate-400" />
                          <span>Recalcul HTVA</span>
                        </div>
                      </div>

                      <button onClick={() => launchMut.mutate()} disabled={launchMut.isPending}
                        className="inline-flex items-center gap-2 px-7 py-2.5 bg-slate-950 text-white font-bold text-[13px] rounded-xl hover:bg-slate-800 disabled:opacity-50 transition-all shadow-lg shadow-slate-950/20 hover:-translate-y-0.5 active:translate-y-0">
                        {launchMut.isPending ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Lancement…</> : <><Zap className="w-3.5 h-3.5" /> Lancer la certification</>}
                      </button>
                    </div>
                  ) : (
                    <CertProgress
                      status={activePoll?.status ?? "RUNNING"}
                      progress={activePoll?.progress}
                      counters={{
                        ...(activePoll?.counters ?? {}),
                        total: activePoll?.counters?.total ?? (importResult.rowsCreated + importResult.rowsUpdated),
                      }}
                    />
                  )}
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}