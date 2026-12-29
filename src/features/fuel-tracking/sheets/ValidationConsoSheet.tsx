// src/features/fuel-tracking/sheets/ValidationConsoSheet.tsx
// Validation mensuelle des consommations fuel — spécification Fuel Manager v1.2 (Energy Desk, 09/12/2026).
// Run du mois → statut par site (CONFORME / A_SURVEILLER / A_INSTRUIRE / NON_VALIDABLE), drapeaux avec rôle et action,
// forçage motivé (R-51), verrouillage (R-53), export Finance (§11.3). Aucune valeur n'est calculée ici : tout vient de l'API.
import type { Certification } from "@/services/fuelTracking";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Lock, Play, RefreshCw, ShieldCheck } from "lucide-react";
import {
  exportValidationRun,
  forceValidationSite,
  getValidationRun,
  getValidationRuns,
  getValidationSite,
  launchValidationRun,
  lockValidationRun,
  replayValidationRun,
  type ValidationSiteRow,
  type VStatut,
} from "@/services/fuelValidation";
import { Card, EmptyState, KpiCard, Modal, Pager, Pill, SheetTitle, Skeleton } from "../ui";
import { FT, type Tone } from "../theme";
import { PerimetreGeLine } from "./PerimetreGeLine";
import { actionBtn, fmtDateTime, tdStyle, thStyle } from "./stockRegistryUi";

const STATUTS: Array<{ v: VStatut; label: string; tone: Tone }> = [
  { v: "CONFORME", label: "Conforme", tone: "green" },
  { v: "A_SURVEILLER", label: "À surveiller", tone: "orange" },
  { v: "A_INSTRUIRE", label: "À instruire", tone: "red" },
  { v: "NON_VALIDABLE", label: "Non validable", tone: "slate" },
  { v: "HORS_PERIMETRE", label: "Hors périmètre", tone: "slate" },
];
const STATUT = Object.fromEntries(STATUTS.map((s) => [s.v, s])) as Record<VStatut, (typeof STATUTS)[number]>;
const GRAV_TONE: Record<string, Tone> = { BLOQUANT: "red", MAJEUR: "orange", INFO: "slate" };

const L = (v: number | null | undefined, d = 0) =>
  v === null || v === undefined ? "n.d." : `${v.toLocaleString("fr-FR", { maximumFractionDigits: d })} L`;
const N = (v: number | null | undefined, d = 1) => (v === null || v === undefined ? "n.d." : v.toLocaleString("fr-FR", { maximumFractionDigits: d }));

function prevMonth(): string {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function errText(e: unknown): string {
  const d = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
  return d || (e instanceof Error ? e.message : "Erreur inconnue");
}

export function ValidationConsoSheet() {
  const qc = useQueryClient();
  const [mois, setMois] = useState(prevMonth());
  const [runId, setRunId] = useState<number | null>(null);
  const [statut, setStatut] = useState("");
  const [q, setQ] = useState("");
  const [tri, setTri] = useState("ecart");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);
  const [siteId, setSiteId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  // Après « Lancer un run » : la liste est relue toutes les 4 s jusqu'à l'arrivée du nouveau run (au plus 10 min),
  // au lieu de demander à l'utilisateur d'actualiser lui-même.
  const [attente, setAttente] = useState<{ dernierId: number; depuis: number } | null>(null);
  const runsQ = useQuery({
    queryKey: ["validation-runs", mois],
    queryFn: () => getValidationRuns(mois),
    refetchInterval: attente ? 4000 : false,
  });
  const runs = runsQ.data?.runs ?? [];
  useEffect(() => {
    if (!attente) return;
    const nouveau = runs.find(r => r.id > attente.dernierId);
    if (nouveau) {
      setAttente(null);
      setRunId(nouveau.id);
      setMsg(`Run ${mois} terminé.`);
    } else if (Date.now() - attente.depuis > 10 * 60_000) {
      setAttente(null);
      setMsg(`Run ${mois} toujours en cours après 10 min : cliquez sur « Actualiser » plus tard.`);
    }
  }, [runsQ.data]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // 14/12/2026 : garder le run choisi tant qu'il est dans la liste (le rafraîchissement ne ramène plus au dernier run).
    setRunId(prev => (prev !== null && runs.some(r => r.id === prev) ? prev : runs.length ? runs[0].id : null));
  }, [runsQ.data]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setPage(1), [runId, statut, q, tri, limit]);

  const runQ = useQuery({
    queryKey: ["validation-run", runId, statut, q, tri, page, limit],
    queryFn: () => getValidationRun(runId as number, { statut, q, tri, page, limit }),
    enabled: runId !== null,
    placeholderData: (p) => p,
  });
  const run = runQ.data?.run;
  const can = !!runsQ.data?.peut_valider;
  const locked = run?.statut === "VERROUILLE";

  const launch = useMutation({
    mutationFn: () => launchValidationRun(mois),
    onSuccess: () => {
      setMsg(`Run ${mois} en cours de calcul…`);
      setAttente({ dernierId: runs.reduce((m, r) => Math.max(m, r.id), 0), depuis: Date.now() });
    },
    onError: (e) => setMsg(errText(e)),
  });
  const lock = useMutation({
    mutationFn: () => lockValidationRun(runId as number),
    onSuccess: () => {
      setMsg("Run verrouillé : toute correction ira en ajustement sur M+1 (R-53).");
      void qc.invalidateQueries({ queryKey: ["validation-runs"] });
      void qc.invalidateQueries({ queryKey: ["validation-run"] });
    },
    onError: (e) => setMsg(errText(e)),
  });
  const replay = useMutation({
    mutationFn: () => replayValidationRun(runId as number),
    onSuccess: (r) =>
      setMsg(r.differents.length ? `Reproductibilité : ${r.differents.length} site(s) différent(s) — ${r.differents.slice(0, 10).join(", ")}` : `Reproductibilité vérifiée : ${r.sites} sites identiques (R-01).`),
    onError: (e) => setMsg(errText(e)),
  });
  const exp = useMutation({
    mutationFn: async (f: "csv" | "xlsx") => saveBlob(await exportValidationRun(runId as number, f), `finance_fuel_${run?.mois}_run${runId}.${f}`),
    onError: (e) => setMsg(errText(e)),
  });

  const res = run?.resume ?? {};
  const totalPages = runQ.data ? Math.max(1, Math.ceil(runQ.data.total / runQ.data.limit)) : 1;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <Card>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <SheetTitle icon={<ShieldCheck size={18} aria-hidden />} title="Validation conso (spec v1.2)"
            subtitle="Variation de stock mesurée comparée à la consommation théorique en bande ; statut, drapeaux et sorties Finance par site." />
          <div style={{ flex: 1 }} />
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 700, color: FT.textMid }}>
            Mois
            <input type="month" value={mois} onChange={(e) => setMois(e.target.value)} aria-label="Mois validé"
              style={{ border: `1px solid ${FT.border}`, borderRadius: 8, padding: "5px 8px", fontSize: 12.5 }} />
          </label>
          <select value={runId ?? ""} onChange={(e) => setRunId(Number(e.target.value))} aria-label="Run" disabled={!runs.length}
            style={{ border: `1px solid ${FT.border}`, borderRadius: 8, padding: "6px 8px", fontSize: 12.5 }}>
            {runs.length === 0 && <option value="">Aucun run</option>}
            {runs.map((r) => (
              <option key={r.id} value={r.id}>Run {r.id} — {fmtDateTime(r.ts, true)} — {r.statut === "VERROUILLE" ? "verrouillé" : "brouillon"}</option>
            ))}
          </select>
          <button type="button" style={actionBtn("slate")} onClick={() => { void runsQ.refetch(); void runQ.refetch(); }} aria-label="Actualiser">
            <RefreshCw size={13} aria-hidden /> Actualiser
          </button>
          {can && (
            <button type="button" style={actionBtn("blue", launch.isPending)} disabled={launch.isPending} onClick={() => launch.mutate()}>
              <Play size={13} aria-hidden /> Lancer un run
            </button>
          )}
        </div>
        {msg && <div role="status" style={{ marginTop: 10, fontSize: 12.5, color: FT.navy, background: FT.blueL, borderRadius: 8, padding: "8px 10px" }}>{msg}</div>}
      </Card>

      {runsQ.isLoading && <Skeleton h={120} />}
      {runsQ.isError && <Card><div role="alert" style={{ color: FT.red }}>Runs non lus : {errText(runsQ.error)}</div></Card>}
      {!runsQ.isLoading && !runs.length && (
        <Card><EmptyState icon={<ShieldCheck size={22} />} title={`Aucun run pour ${mois}`} subtitle={can ? "Lancez un run pour calculer les statuts du mois." : "Un run doit être lancé par l'Energy Desk."} /></Card>
      )}

      {run && (
        <>
          <PerimetreGeLine p={res.perimetre_ge} />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 }}>
            <KpiCard label="Couverture (début et fin admis)" tone="blue"
              value={res.couverture?.pct === null || res.couverture?.pct === undefined ? "n.d." : `${N(res.couverture.pct)} %`}
              sub={`${res.couverture?.sites_debut_et_fin ?? 0} / ${res.nb_sites ?? 0} sites (§15.1)`} />
            {STATUTS.slice(0, 4).map((s) => (
              <KpiCard key={s.v} label={s.label} tone={s.tone} value={String(res.statuts?.[s.v] ?? 0)} sub="sites" />
            ))}
            {run.certification_unique ? (
              <KpiCard label="Sites certifiés du mois" tone="green" value={run.certification_unique.sites_certifies.toLocaleString("fr-FR")}
                sub={`bilans terrain, le même compteur que Suivi Conso Fuel · ${run.certification_unique.sites.toLocaleString("fr-FR")} sites avec un bilan terrain`} />
            ) : res.certification && (
              <KpiCard label="Règle unique : certifiés" tone="green" value={String(res.certification.CERTIFIE)}
                sub={`${res.certification.NON_CERTIFIE} non certifiés · ${res.certification.NON_CALCULABLE} non calculables · ${res.certification.changent_de_statut} changent vs v1.2`} />
            )}
            <KpiCard label="Validés avec un stock calculé" tone={res.sites_valides_stock_calcule ? "red" : "green"}
              value={String(res.sites_valides_stock_calcule ?? 0)} sub="G2 : doit valoir 0" />
            <KpiCard label="Réseau des ponctions" tone="violet" value={L(res.reseau_ponctions?.solde_l)}
              sub={`${res.reseau_ponctions?.nb_ajouts ?? 0} ajouts / ${res.reseau_ponctions?.nb_retraits ?? 0} retraits (R-42)`} />
          </div>

          <Card>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", fontSize: 12, color: FT.textMid }}>
              <span>Run {run.id} — lancé par {run.lance_par || "n.d."} — paramètres {run.param_version} — instantané {run.data_snapshot_id.slice(0, 12)} — durée {N(run.duree_s)} s</span>
              <Pill label={locked ? `Verrouillé le ${fmtDateTime(run.verrouille_le, true)}` : "Brouillon"} tone={locked ? "violet" : "slate"} />
              <div style={{ flex: 1 }} />
              <button type="button" style={actionBtn("slate", replay.isPending)} disabled={replay.isPending} onClick={() => replay.mutate()}>Vérifier la reproductibilité</button>
              <button type="button" style={actionBtn("green")} onClick={() => exp.mutate("xlsx")}><Download size={13} aria-hidden /> Finance XLSX</button>
              <button type="button" style={actionBtn("green")} onClick={() => exp.mutate("csv")}><Download size={13} aria-hidden /> Finance CSV</button>
              {can && !locked && (
                <button type="button" style={actionBtn("violet", lock.isPending)} disabled={lock.isPending}
                  onClick={() => { if (window.confirm("Verrouiller ce run ? Toute correction ultérieure ira en ajustement sur M+1.")) lock.mutate(); }}>
                  <Lock size={13} aria-hidden /> Verrouiller
                </button>
              )}
            </div>
            {!!res.erreurs?.length && (
              <div role="alert" style={{ marginTop: 8, fontSize: 12, color: FT.red }}>Sources non lues pendant ce run : {res.erreurs.join(" ; ")}</div>
            )}
            {!!res.points_ouverts?.length && (
              <details style={{ marginTop: 8, fontSize: 12, color: FT.textMid }}>
                <summary style={{ cursor: "pointer", fontWeight: 700 }}>Points ouverts de la spécification ({res.points_ouverts.length}) — non tranchés dans le code</summary>
                <ul style={{ margin: "6px 0 0 18px" }}>{res.points_ouverts.map((p) => <li key={p}>{p}</li>)}</ul>
              </details>
            )}
          </Card>

          <Card padded={false}>
            <div style={{ display: "flex", gap: 8, padding: 12, flexWrap: "wrap", alignItems: "center" }}>
              <select value={statut} onChange={(e) => setStatut(e.target.value)} aria-label="Filtrer par statut"
                style={{ border: `1px solid ${FT.border}`, borderRadius: 8, padding: "6px 8px", fontSize: 12.5 }}>
                <option value="">Tous les statuts</option>
                {STATUTS.map((s) => <option key={s.v} value={s.v}>{s.label}</option>)}
              </select>
              <select value={tri} onChange={(e) => setTri(e.target.value)} aria-label="Trier"
                style={{ border: `1px solid ${FT.border}`, borderRadius: 8, padding: "6px 8px", fontSize: 12.5 }}>
                <option value="ecart">Écart hors bande décroissant (R-33)</option>
                <option value="vs">Variation de stock décroissante</option>
                <option value="site">Site</option>
              </select>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un site" aria-label="Rechercher un site"
                style={{ border: `1px solid ${FT.border}`, borderRadius: 8, padding: "6px 10px", fontSize: 12.5, minWidth: 180 }} />
              <span style={{ fontSize: 12, color: FT.textSub }}>{runQ.data?.total ?? 0} site(s)</span>
            </div>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    {["Site", "Statut", "Sens", "Confiance", "Jours", "VS", "Bande théorique (basse – haute)", "Tolérance", "Hors bande", "Heures", "τ / CPH", "Conso mois (Finance)", "Drapeaux"].map((h) => (
                      <th key={h} style={thStyle}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {runQ.isError && <tr><td colSpan={13} style={{ ...tdStyle, color: FT.red }}>Résultats non lus : {errText(runQ.error)}</td></tr>}
                  {runQ.data?.sites.length === 0 && <tr><td colSpan={13} style={{ ...tdStyle, color: FT.textSub }}>Aucun site pour ces filtres.</td></tr>}
                  {runQ.data?.sites.map((r) => <SiteRow key={r.site_id} r={r} onOpen={() => setSiteId(r.site_id)} />)}
                </tbody>
              </table>
            </div>
            <div style={{ padding: "0 12px 12px" }}>
              <Pager page={page} totalPages={totalPages} hasPrev={page > 1} hasNext={page < totalPages} onPrev={() => setPage(page - 1)}
                onNext={() => setPage(page + 1)} pageSize={limit} onPageSizeChange={setLimit} pageSizeOptions={[25, 50, 100, 200]} />
            </div>
          </Card>
        </>
      )}

      {siteId && runId !== null && (
        <SiteDetail runId={runId} siteId={siteId} canForce={can && !locked} onClose={() => setSiteId(null)}
          onForced={() => { void qc.invalidateQueries({ queryKey: ["validation-run"] }); void qc.invalidateQueries({ queryKey: ["validation-site"] }); }} />
      )}
    </div>
  );
}

function SiteRow({ r, onOpen }: { r: ValidationSiteRow; onOpen: () => void }) {
  const s = STATUT[r.statut];
  return (
    <tr>
      <td style={tdStyle}>
        <button type="button" onClick={onOpen} style={{ border: "none", background: "none", color: FT.blue, fontWeight: 800, cursor: "pointer", padding: 0 }}>{r.site_id}</button>
        {r.zone && <div style={{ fontSize: 11, color: FT.textSub }}>{r.zone}</div>}
      </td>
      <td style={tdStyle}><Pill label={s?.label ?? r.statut} tone={s?.tone ?? "slate"} />{r.force && <div style={{ fontSize: 11, color: FT.violet }}>forcé</div>}</td>
      <td style={tdStyle}>{r.sens_ecart && r.sens_ecart !== "NUL" ? r.sens_ecart : "—"}</td>
      <td style={tdStyle}>{r.confiance ?? "—"}</td>
      <td style={tdStyle}>{r.nb_jours_intervalle ?? "n.d."}</td>
      <td style={tdStyle}>{L(r.vs_l)}</td>
      <td style={tdStyle}>
        {r.methode_reference === "THEORIQUE" ? `${L(r.theo_basse_l)} – ${L(r.theo_haute_l)}` : r.methode_reference === "REPLI_M1" ? "repli M-1" : "non calculable"}
      </td>
      <td style={tdStyle}>{r.methode_reference === "THEORIQUE" ? L(r.tolerance_l) : "—"}</td>
      <td style={tdStyle}>{r.ecart_hors_bande_l ? L(r.ecart_hors_bande_l) : "—"}</td>
      <td style={tdStyle}>{r.heures_min === null ? "n.d." : r.heures_min === r.heures_max ? `${N(r.heures_min)} h` : `${N(r.heures_min)}–${N(r.heures_max)} h`}</td>
      <td style={tdStyle}>{r.tau === null ? "n.d." : `${N(r.tau * 100, 0)} % / ${N(r.cph_central, 2)} L/h${r.cph_methode && r.cph_methode !== "QUAD" ? ` (${r.cph_methode.toLowerCase()})` : ""}`}</td>
      <td style={tdStyle}>{L(r.conso_mois_l)} {r.finance_statut === "ESTIME" && <Pill label="estimé" tone="orange" />}</td>
      <td style={tdStyle}>
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
          {r.drapeaux.BLOQUANT > 0 && <Pill label={`${r.drapeaux.BLOQUANT} bloquant`} tone="red" />}
          {r.drapeaux.MAJEUR > 0 && <Pill label={`${r.drapeaux.MAJEUR} majeur`} tone="orange" />}
        </div>
        <div style={{ fontSize: 10.5, color: FT.textSub, marginTop: 2 }}>{r.drapeaux.codes.filter((c) => c !== "TODO_SPEC").join(", ")}</div>
      </td>
    </tr>
  );
}

function SiteDetail({ runId, siteId, canForce, onClose, onForced }: { runId: number; siteId: string; canForce: boolean; onClose: () => void; onForced: () => void }) {
  const dq = useQuery({ queryKey: ["validation-site", runId, siteId], queryFn: () => getValidationSite(runId, siteId) });
  const [motif, setMotif] = useState("");
  const [piece, setPiece] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const force = useMutation({
    mutationFn: () => forceValidationSite(runId, siteId, motif, piece),
    onSuccess: () => { setErr(null); onForced(); },
    onError: (e) => setErr(errText(e)),
  });
  const d = dq.data;
  const r = d?.resultat;
  const usedIds = new Set([...(r?.reading_start_id ?? []), ...(r?.reading_end_id ?? [])]);
  const releves = (d?.entrees.cuves ?? []).flatMap((c) => c.releves ?? []);
  const row = (k: string, v: string) => (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 12.5, padding: "3px 0", borderBottom: `1px dashed ${FT.border}` }}>
      <span style={{ color: FT.textMid }}>{k}</span><strong style={{ color: FT.text, textAlign: "right" }}>{v}</strong>
    </div>
  );
  return (
    <Modal title={`${siteId} — détail de validation`} onClose={onClose} maxWidth={920}>
      {dq.isLoading && <Skeleton h={200} />}
      {dq.isError && <div role="alert" style={{ color: FT.red }}>Détail non lu : {errText(dq.error)}</div>}
      {d && r && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12, maxHeight: "70vh", overflowY: "auto" }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <Pill label={STATUT[r.statut]?.label ?? r.statut} tone={STATUT[r.statut]?.tone ?? "slate"} />
            {r.statut_brut && r.statut_brut !== r.statut && <span style={{ fontSize: 12, color: FT.textMid }}>verdict brut : {r.statut_brut} (plafonné par les drapeaux, R-34)</span>}
            <span style={{ fontSize: 12, color: FT.textMid }}>confiance {r.confiance ?? "—"} — référence {r.methode_reference}</span>
            {r.force && <Pill label={`forcé par ${r.force_par} (avant : ${r.statut_avant_forcage})`} tone="violet" />}
          </div>
          {r.sens_ecart && r.sens_ecart !== "NUL" && d.sens_txt[r.sens_ecart] && (
            <div style={{ fontSize: 12.5, background: FT.orangeL, color: FT.orange, padding: "8px 10px", borderRadius: 8 }}>
              Écart {r.sens_ecart} : {d.sens_txt[r.sens_ecart]}.
            </div>
          )}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 4 }}>Variation de stock (R-14)</div>
              {row("Intervalle", `${fmtDateTime(r.ts_start, true) ?? "n.d."} → ${fmtDateTime(r.ts_end, true) ?? "n.d."} (${r.nb_jours_intervalle ?? "n.d."} j)`)}
              {row("Stock début", L(r.stock_start_l))}
              {row("+ Livraisons", L(r.livraisons_l))}
              {row("+ Ajouts (ponctions reçues)", L(r.ajouts_l))}
              {row("− Retraits (ponctions données)", L(r.retraits_l))}
              {row("− Vols / pertes déclarés", `${L(r.vols_l)} / ${L(r.pertes_l)}`)}
              {row("− Stock fin", L(r.stock_end_l))}
              {row("= VS", L(r.vs_l))}
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 4 }}>Théorique en bande (§7)</div>
              {(r.heures_sources ?? []).map((h, i) => h && (
                <div key={i}>{row("Heures par source", Object.entries(h.sources ?? {}).map(([k, v]) => `${k} ${v === null ? "n.d." : `${N(v)} h`}`).join(" · ") || "aucune")}
                  {row("Sources retenues / règle", `${(h.retenues ?? []).join(", ") || "aucune"} / R-23.${h.regle ?? "?"}`)}</div>
              ))}
              {row("Heures retenues", r.heures_min === null ? "n.d." : `${N(r.heures_min)} – ${N(r.heures_max)} h`)}
              {row("Taux de charge τ / CPH", r.tau === null ? "n.d." : `${N(r.tau * 100, 0)} % / ${N(r.cph_central, 3)} L/h (${r.cph_methode ?? ""})`)}
              {row("THEO basse / centrale / haute", `${L(r.theo_basse_l)} / ${L(r.theo_centrale_l)} / ${L(r.theo_haute_l)}`)}
              {row("Tolérance", L(r.tolerance_l))}
              {row("Écart hors bande", L(r.ecart_hors_bande_l))}
              {(() => {
                // Lot R1 : statut de la règle unique (même statut que Suivis Consommations et Contrôle CPH), à côté du statut v1.2
                const c = (r.detail as { certification?: Certification } | undefined)?.certification;
                if (!c) return null;
                return <>
                  {row("Règle unique (Certification)", `${c.libelle}${c.motif ? ` : ${c.motif}` : ""}`)}
                  {c.drapeaux && c.drapeaux.length > 0 && row("Motifs (drapeaux)", c.drapeaux.join(" · "))}
                  {row("Version de la règle", `${c.regle_version} · ${c.regle}`)}
                </>;
              })()}
            </div>
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 4 }}>Sorties Finance (§11)</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <div>
                {row("Stock début de mois", L(r.stock_debut_mois_l))}
                {row("Conso du mois", `${L(r.conso_mois_l)}${r.finance_statut === "ESTIME" ? " (estimée, R-49)" : ""}`)}
                {row("Stock fin de mois", L(r.stock_fin_mois_l))}
              </div>
              <div>
                {row("Conso journalière", L(r.conso_jour_l, 1))}
                {row("Conso prorata", L(r.conso_mois_prorata_l))}
                {row("Écart de bouclage", L(r.ecart_bouclage_l))}
              </div>
            </div>
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 4 }}>Drapeaux ({d.drapeaux.length})</div>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr>{["Code", "Gravité", "Message", "Action attendue", "Rôle"].map((h) => <th key={h} style={thStyle}>{h}</th>)}</tr></thead>
              <tbody>
                {d.drapeaux.map((f, i) => (
                  <tr key={i}>
                    <td style={tdStyle}>{f.code}</td>
                    <td style={tdStyle}><Pill label={f.gravite} tone={GRAV_TONE[f.gravite] ?? "slate"} /></td>
                    <td style={tdStyle}>{f.message}{f.objet_ref && <div style={{ fontSize: 10.5, color: FT.textSub }}>réf. {f.objet_ref}</div>}</td>
                    <td style={tdStyle}>{f.action_attendue}</td>
                    <td style={tdStyle}>{f.role_cible}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <details>
            <summary style={{ cursor: "pointer", fontWeight: 800, fontSize: 13 }}>Relevés lus ({releves.length}) et mouvements ({d.entrees.mouvements?.length ?? 0})</summary>
            <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 6 }}>
              <thead><tr>{["Relevé", "Date", "Méthode", "Litres", "Source", "Retenu"].map((h) => <th key={h} style={thStyle}>{h}</th>)}</tr></thead>
              <tbody>
                {releves.map((x) => (
                  <tr key={x.reading_id}>
                    <td style={tdStyle}>{x.reading_id}</td>
                    <td style={tdStyle}>{fmtDateTime(x.ts, true)}</td>
                    <td style={tdStyle}>{x.methode}{x.methode === "SONDE" && !x.sonde_fiable ? " (non fiable)" : ""}</td>
                    <td style={tdStyle}>{L(x.litres_declares)}</td>
                    <td style={tdStyle}>{x.source_system}</td>
                    <td style={tdStyle}>{usedIds.has(x.reading_id) ? "oui" : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 6 }}>
              <thead><tr>{["Ticket", "Type", "Date", "Statut", "Qté réelle", "Qté approuvée"].map((h) => <th key={h} style={thStyle}>{h}</th>)}</tr></thead>
              <tbody>
                {(d.entrees.mouvements ?? []).map((m) => (
                  <tr key={m.movement_id}>
                    <td style={tdStyle}>{m.ticket ?? m.movement_id}</td>
                    <td style={tdStyle}>{m.type}</td>
                    <td style={tdStyle}>{fmtDateTime(m.ts, true)}</td>
                    <td style={tdStyle}>{m.statut}</td>
                    <td style={tdStyle}>{L(m.qte_reelle_l)}</td>
                    <td style={tdStyle}>{L(m.qte_approuvee_l)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
          {canForce && (r.statut === "A_SURVEILLER" || r.statut === "A_INSTRUIRE") && (
            <div style={{ border: `1px solid ${FT.border}`, borderRadius: 8, padding: 10 }}>
              <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 6 }}>Forcer la validation (Energy Desk, R-51)</div>
              <textarea value={motif} onChange={(e) => setMotif(e.target.value)} rows={2} aria-label="Motif du forçage" placeholder="Motif (20 caractères minimum)"
                style={{ width: "100%", border: `1px solid ${FT.border}`, borderRadius: 8, padding: 8, fontSize: 12.5 }} />
              {(r.ecart_hors_bande_l ?? 0) > 200 && (
                <input value={piece} onChange={(e) => setPiece(e.target.value)} aria-label="Pièce justificative" placeholder="Référence ou lien de la pièce justificative (obligatoire, écart > 200 L)"
                  style={{ width: "100%", border: `1px solid ${FT.border}`, borderRadius: 8, padding: 8, fontSize: 12.5, marginTop: 6 }} />
              )}
              {err && <div role="alert" style={{ color: FT.red, fontSize: 12, marginTop: 6 }}>{err}</div>}
              <button type="button" style={{ ...actionBtn("violet", force.isPending || motif.trim().length < 20), marginTop: 6 }}
                disabled={force.isPending || motif.trim().length < 20} onClick={() => force.mutate()}>Forcer en conforme</button>
            </div>
          )}
          {d.historique.length > 0 && (
            <div style={{ fontSize: 12, color: FT.textMid }}>
              Historique : {d.historique.map((h) => `${h.mois.slice(0, 7)} ${h.statut} (VS ${L(h.vs_l)})`).join(" · ")}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
