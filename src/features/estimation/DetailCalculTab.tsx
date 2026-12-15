// src/features/estimation/DetailCalculTab.tsx
//
// Onglet « Détail du calcul » de l'Estimation GRID : sources disponibles, contrôles de la mesure,
// parcours par étape de la cascade, et fiche de calcul d'un site. Lecture seule, à partir des champs
// déjà enregistrés par le moteur (EstimationBatch / EstimationResult) : aucun chiffre recalculé
// ni inventé ; une valeur absente est affichée « n.d. ».

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, CheckCircle2, XCircle, ArrowRight, AlertTriangle, Info, Search } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { EstimationBatch, EstimationResult, fetchAllResults } from "@/features/estimation/api";

// ─── Formats ──────────────────────────────────────────────────────────────────
const nf0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const num = (v: string | number | null | undefined) => (v === null || v === undefined || v === "" ? null : Number(v));
const kwh = (v: string | number | null | undefined) => { const n = num(v); return n === null || isNaN(n) ? "n.d." : `${nf0.format(Math.round(n))} kWh`; };
const fcfa = (v: string | number | null | undefined) => { const n = num(v); return n === null || isNaN(n) ? "n.d." : `${nf0.format(Math.round(n))} F`; };
const mwh = (n: number) => `${nf0.format(Math.round(n / 1000))} MWh`;
const mF = (n: number) => (Math.abs(n) >= 1e6 ? `${nf0.format(Math.round(n / 1e6))} M F` : `${nf0.format(Math.round(n))} F`);
const pct = (x: number) => `${(x * 100).toFixed(1).replace(".", ",")} %`;
const dec = (v: string | number | null | undefined, d = 4) => { const n = num(v); return n === null ? "n.d." : n.toFixed(d).replace(".", ","); };

// ─── Référentiel (algo v1.1, DEFAULT_PARAMS_ESTIMATION) ──────────────────────
const ETAPES: { key: string; regle: string; conf: string }[] = [
  { key: "1",  regle: "Mesure FMS × K (à ±20 % de l'historique)", conf: "A" },
  { key: "2a", regle: "Historique Senelec (mesure rejetée, écart > 20 %)", conf: "B" },
  { key: "2b", regle: "Historique Senelec (pas de mesure exploitable)", conf: "B" },
  { key: "3",  regle: "Mesure FMS × K (pas d'historique, confirmée par l'ACM à ±10 %)", conf: "B" },
  { key: "4",  regle: "Théorique : ACM, puis load PwC/PwM, load proposé, load M−1 (× F), puis cible", conf: "C" },
  { key: "NC", regle: "Aucune source : traitement manuel", conf: "—" },
  { key: "0",  regle: "Hors périmètre (pas de redevance GRID)", conf: "—" },
];

const CONTROLES: { code: string; label: string; ton: "warn" | "danger" | "info" }[] = [
  { code: "PARTIAL_COVERAGE",      label: "Couverture FMS < 20 jours (mesure écartée)", ton: "warn" },
  { code: "ZERO_METER",            label: "Compteur à zéro (mesure < 5 % de la référence)", ton: "warn" },
  { code: "SPIKE",                 label: "Pic (mesure > 3 × la référence et > 5 000 kWh)", ton: "warn" },
  { code: "MEASURE_REJECTED",      label: "Mesure rejetée : écart > 20 % avec l'historique", ton: "danger" },
  { code: "MEASURE_NOT_CONFIRMED", label: "Mesure sans historique non confirmée par l'ACM", ton: "danger" },
  { code: "THEO_GAP",              label: "Écart > 40 % avec la théorique (signal seul)", ton: "info" },
  { code: "METER_UNDER",           label: "Compteur FMS sous Senelec > 15 % (C27)", ton: "info" },
  { code: "METER_UNDER_PERSISTENT", label: "Sous-mesure FMS persistante (C27)", ton: "info" },
  { code: "METER_OVER",            label: "Compteur FMS au-dessus de Senelec > 10 % (C27)", ton: "info" },
  { code: "METER_OVER_PERSISTENT", label: "Sur-mesure FMS persistante (C27)", ton: "info" },
  { code: "F_DEFAULT",             label: "Facteur F par défaut (typologie inconnue)", ton: "info" },
  { code: "UNKNOWN_TARIFF",        label: "Tarif inconnu : montant non calculé", ton: "danger" },
  { code: "COSPHI_NOT_MEASURED",   label: "Cos φ non mesuré (part K2 tirée des factures)", ton: "info" },
];
const CONTROLE_LABEL = Object.fromEntries(CONTROLES.map(c => [c.code, c.label]));
const TON = {
  warn:   { color: "#b45309", bg: "#fffbeb", border: "#fde68a" },
  danger: { color: "#b91c1c", bg: "#fef2f2", border: "#fecaca" },
  info:   { color: "#475569", bg: "#f8fafc", border: "#e2e8f0" },
};
const SOURCE_THEO: Record<string, string> = {
  ACM: "énergie ACM", LOAD_AC: "load AC", PWC: "load PwC", PWM: "load PwM",
  ANALYSIS_LOAD: "load proposé", LOAD_M1: "load du mois précédent", TARGET: "cible Aktivco",
};
const CONF_COLOR: Record<string, string> = { A: "#059669", B: "#d97706", C: "#dc2626" };

const card: React.CSSProperties = { border: "1px solid rgba(30,58,138,.10)", borderRadius: 10, padding: "10px 12px", background: "white" };
const titre: React.CSSProperties = { fontSize: 13, fontWeight: 800, color: "#0f172a", margin: "18px 0 8px" };
const mono: React.CSSProperties = { fontFamily: "'JetBrains Mono', monospace" };

// ─── Onglet ───────────────────────────────────────────────────────────────────
export default function DetailCalculTab({ batch }: { batch: EstimationBatch }) {
  const q = useQuery({
    queryKey: ["estimation-results-all", batch.id, batch.finished_at],
    queryFn: () => fetchAllResults(batch.id),
    staleTime: 5 * 60 * 1000,
  });
  const [filtre, setFiltre] = useState<{ type: "etape" | "controle"; v: string } | null>(null);
  const [recherche, setRecherche] = useState("");
  const [page, setPage] = useState(1);
  const [fiche, setFiche] = useState<EstimationResult | null>(null);

  const rows = q.data ?? [];
  const stats = useMemo(() => {
    const perimetre = rows.filter(r => r.etape !== "0" && r.source_utilisee !== "HORS_SCOPE");
    const etapes: Record<string, { n: number; kwh: number; montant: number; sansMontant: number }> = {};
    const controles: Record<string, number> = {};
    let conso = 0, montant = 0, sansEtape = 0;
    for (const r of rows) {
      const e = r.etape ?? "";
      if (!e) sansEtape++;
      const s = (etapes[e] ??= { n: 0, kwh: 0, montant: 0, sansMontant: 0 });
      s.n++;
      const c = num(r.conso_estimee_kwh), m = num(r.montant_estime);
      if (c !== null) { s.kwh += c; conso += c; }
      if (m !== null && m > 0) { s.montant += m; montant += m; } else if (c !== null && c > 0) s.sansMontant++;
      for (const f of r.indicateurs ?? []) controles[f] = (controles[f] ?? 0) + 1;
    }
    const theo: Record<string, number> = {};
    for (const r of perimetre) if (r.load_source && num(r.theorique_conso_kwh) !== null) theo[r.load_source] = (theo[r.load_source] ?? 0) + 1;
    return {
      perimetre: perimetre.length, etapes, controles, conso, montant, sansEtape,
      mesureRecue: perimetre.filter(r => (r.mesure_jours ?? 0) > 0).length,
      mesure20: perimetre.filter(r => r.grid_disponible).length,
      acm: perimetre.filter(r => r.acm_disponible).length,
      histo: perimetre.filter(r => r.histo_disponible).length,
      theo, theoTotal: Object.values(theo).reduce((a, b) => a + b, 0),
      cible: perimetre.filter(r => (num(r.target_conso_kwh) ?? 0) > 0).length,
    };
  }, [rows]);

  const liste = useMemo(() => {
    const t = recherche.trim().toLowerCase();
    return rows.filter(r =>
      (!filtre || (filtre.type === "etape" ? (r.etape ?? "") === filtre.v : (r.indicateurs ?? []).includes(filtre.v))) &&
      (!t || (r.site_id ?? "").toLowerCase().includes(t) || (r.site_name ?? "").toLowerCase().includes(t)),
    );
  }, [rows, filtre, recherche]);
  const PAR_PAGE = 50;
  const nbPages = Math.max(1, Math.ceil(liste.length / PAR_PAGE));
  const pageCourante = Math.min(page, nbPages);

  if (q.isLoading) return <div style={{ padding: 40, textAlign: "center", color: "#64748b" }}><Loader2 size={18} className="animate-spin" style={{ display: "inline" }} /> Chargement des {batch.total} sites…</div>;
  if (q.isError) return <div style={{ padding: 24, color: "#b91c1c" }}>Impossible de charger les résultats du lot.</div>;

  const choisir = (f: { type: "etape" | "controle"; v: string }) => {
    setFiltre(cur => (cur && cur.type === f.type && cur.v === f.v ? null : f));
    setPage(1);
  };
  const kpi = (label: string, valeur: string, sous?: string) => (
    <div style={{ ...card, background: "#f8fafc", border: "none" }}>
      <div style={{ fontSize: 11.5, color: "#64748b" }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 800, color: "#0f172a" }}>{valeur}</div>
      {sous && <div style={{ fontSize: 10.5, color: "#94a3b8" }}>{sous}</div>}
    </div>
  );
  const sourceCard = (label: string, n: number, sous?: string) => (
    <div style={card}>
      <div style={{ fontSize: 11.5, color: "#475569" }}>{label}</div>
      <div style={{ fontSize: 15, fontWeight: 800, color: "#0f172a" }}>{nf0.format(n)} <span style={{ fontSize: 11, fontWeight: 500, color: "#94a3b8" }}>/ {nf0.format(stats.perimetre)}</span></div>
      {sous && <div style={{ fontSize: 10.5, color: "#94a3b8" }}>{sous}</div>}
    </div>
  );
  const origine = (o?: string) => (o === "CALCULE" ? "calculé" : o === "FORCE" ? "forcé" : o === "DEFAUT" ? "valeur par défaut" : o || "");

  return (
    <div style={{ padding: "6px 18px 20px", fontFamily: "'DM Sans', sans-serif" }}>
      {stats.sansEtape > 0 && (
        <div style={{ margin: "12px 0 0", padding: "8px 12px", borderRadius: 8, background: "#fffbeb", border: "1px solid #fde68a", color: "#92400e", fontSize: 12 }}>
          <AlertTriangle size={13} style={{ display: "inline", marginRight: 6, verticalAlign: -2 }} />
          {stats.sansEtape} site(s) ont été calculés avant l'algorithme v1 : leur étape et leurs contrôles ne sont pas enregistrés.
          Relancez l'estimation du mois pour obtenir le détail complet.
        </div>
      )}

      <div style={titre}>Coefficients et totaux du mois</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 8 }}>
        {kpi("K réseau (FMS → Senelec)", dec(batch.k_reseau), batch.k_reseau ? `${origine(batch.k_origine)}${batch.k_nb_sites ? ` · ${nf0.format(batch.k_nb_sites)} sites` : ""}` : undefined)}
        {kpi("S saison (historique)", dec(batch.s_saison), batch.s_saison ? `${origine(batch.s_origine)}${batch.s_nb_sites ? ` · ${nf0.format(batch.s_nb_sites)} sites` : ""}` : undefined)}
        {kpi("Conso estimée", mwh(stats.conso), `${nf0.format(rows.length)} sites dans le lot`)}
        {kpi("Montant HTVA", mF(stats.montant), batch.version_algo ? `algorithme ${batch.version_algo}` : undefined)}
      </div>
      {batch.fms_erreur && <div style={{ marginTop: 8, fontSize: 12, color: "#b91c1c" }}>Erreur FMS au calcul : {batch.fms_erreur}</div>}

      <div style={titre}>1. Sources disponibles par site <span style={{ fontWeight: 500, color: "#94a3b8", fontSize: 11.5 }}>(sites dans le périmètre)</span></div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8 }}>
        {sourceCard("Mesure FMS Grid reçue", stats.mesureRecue, `dont ≥ 20 jours : ${nf0.format(stats.mesure20)}`)}
        {sourceCard("ACM (≥ 20 jours)", stats.acm)}
        {sourceCard("Historique Senelec", stats.histo, "factures non nulles, 3 max")}
        {sourceCard("Conso théorique", stats.theoTotal, Object.entries(stats.theo).map(([k, v]) => `${SOURCE_THEO[k] ?? k} ${v}`).join(" · ") || undefined)}
        {sourceCard("Cible Aktivco", stats.cible)}
      </div>

      <div style={titre}>2. Contrôles déclenchés <span style={{ fontWeight: 500, color: "#94a3b8", fontSize: 11.5 }}>(cliquer pour lister les sites)</span></div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {CONTROLES.filter(c => stats.controles[c.code]).map(c => {
          const t = TON[c.ton], actif = filtre?.type === "controle" && filtre.v === c.code;
          return (
            <button key={c.code} onClick={() => choisir({ type: "controle", v: c.code })}
              style={{ fontSize: 11.5, padding: "4px 9px", borderRadius: 6, cursor: "pointer", color: t.color, background: t.bg,
                       border: `1px solid ${actif ? t.color : t.border}`, fontWeight: actif ? 800 : 600 }}>
              {c.label} : {nf0.format(stats.controles[c.code])}
            </button>
          );
        })}
        {!CONTROLES.some(c => stats.controles[c.code]) && <span style={{ fontSize: 12, color: "#94a3b8" }}>Aucun contrôle enregistré pour ce lot.</span>}
      </div>

      <div style={titre}>3. Étape retenue <span style={{ fontWeight: 500, color: "#94a3b8", fontSize: 11.5 }}>(cliquer pour lister les sites)</span></div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
          <thead>
            <tr style={{ color: "#64748b", textAlign: "left" }}>
              {["Étape", "Règle appliquée", "Confiance", "Sites", "Conso", "Montant HTVA"].map((h, i) => (
                <th key={h} style={{ padding: "6px 8px", fontWeight: 700, textAlign: i >= 3 ? "right" : "left" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...ETAPES, ...(stats.etapes[""] ? [{ key: "", regle: "Calculé avant l'algorithme v1 (étape non enregistrée)", conf: "—" }] : [])]
              .filter(e => stats.etapes[e.key]).map(e => {
                const s = stats.etapes[e.key], actif = filtre?.type === "etape" && filtre.v === e.key;
                return (
                  <tr key={e.key || "vide"} onClick={() => choisir({ type: "etape", v: e.key })}
                      style={{ borderTop: "1px solid rgba(30,58,138,.07)", cursor: "pointer", background: actif ? "#faf5ff" : undefined,
                               color: e.key === "NC" ? "#b91c1c" : "#0f172a" }}>
                    <td style={{ padding: "6px 8px", fontWeight: 800 }}>{e.key || "—"}</td>
                    <td style={{ padding: "6px 8px" }}>{e.regle}</td>
                    <td style={{ padding: "6px 8px", fontWeight: 800, color: CONF_COLOR[e.conf] ?? "#94a3b8" }}>{e.conf}</td>
                    <td style={{ padding: "6px 8px", textAlign: "right" }}>{nf0.format(s.n)}</td>
                    <td style={{ padding: "6px 8px", textAlign: "right" }}>{s.kwh ? mwh(s.kwh) : "—"}</td>
                    <td style={{ padding: "6px 8px", textAlign: "right" }}>
                      {s.montant ? mF(s.montant) : "—"}
                      {s.sansMontant > 0 && <div style={{ fontSize: 10.5, color: "#b45309" }}>{s.sansMontant} sans montant</div>}
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>

      <div style={{ ...titre, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span>4. Sites — {nf0.format(liste.length)}{filtre ? ` · ${filtre.type === "etape" ? `étape ${filtre.v || "non enregistrée"}` : CONTROLE_LABEL[filtre.v]}` : ""}</span>
        {filtre && <button onClick={() => { setFiltre(null); setPage(1); }} style={{ fontSize: 11, border: "1px solid #e2e8f0", background: "white", borderRadius: 6, padding: "2px 8px", cursor: "pointer", color: "#475569" }}>Retirer le filtre</button>}
        <span style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 6, fontWeight: 500 }}>
          <Search size={13} color="#94a3b8" />
          <input value={recherche} onChange={e => { setRecherche(e.target.value); setPage(1); }} placeholder="Site ou nom"
                 style={{ fontSize: 12, border: "1px solid #e2e8f0", borderRadius: 6, padding: "4px 8px", width: 180 }} />
        </span>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
          <thead>
            <tr style={{ color: "#64748b", textAlign: "left" }}>
              {["Site", "Étape", "Mesure du mois", "Historique H", "Conso retenue", "Montant HTVA", "Contrôles"].map((h, i) => (
                <th key={h} style={{ padding: "6px 8px", fontWeight: 700, textAlign: i >= 2 && i <= 5 ? "right" : "left" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {liste.slice((pageCourante - 1) * PAR_PAGE, pageCourante * PAR_PAGE).map(r => (
              <tr key={r.id} onClick={() => setFiche(r)} title="Voir la fiche de calcul"
                  style={{ borderTop: "1px solid rgba(30,58,138,.07)", cursor: "pointer" }}>
                <td style={{ padding: "6px 8px" }}><div style={{ fontWeight: 700, ...mono }}>{r.site_id}</div><div style={{ fontSize: 10.5, color: "#94a3b8" }}>{r.site_name}</div></td>
                <td style={{ padding: "6px 8px", whiteSpace: "nowrap" }}>{r.etape ?? "—"}{r.confiance ? <span style={{ marginLeft: 6, fontWeight: 800, color: CONF_COLOR[r.confiance] }}>{r.confiance}</span> : null}</td>
                <td style={{ padding: "6px 8px", textAlign: "right" }}>{r.grid_conso_kwh ? kwh(r.grid_conso_kwh) : "—"}</td>
                <td style={{ padding: "6px 8px", textAlign: "right" }}>{r.histo_kwh ? kwh(r.histo_kwh) : "—"}</td>
                <td style={{ padding: "6px 8px", textAlign: "right", fontWeight: 700 }}>{r.conso_estimee_kwh ? kwh(r.conso_estimee_kwh) : "—"}</td>
                <td style={{ padding: "6px 8px", textAlign: "right" }}>{num(r.montant_estime) ? fcfa(r.montant_estime) : "—"}</td>
                <td style={{ padding: "6px 8px", fontSize: 10.5, color: "#64748b", ...mono }}>{(r.indicateurs ?? []).join(" · ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {nbPages > 1 && (
        <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 8, marginTop: 8, fontSize: 12, color: "#64748b" }}>
          <button disabled={pageCourante <= 1} onClick={() => setPage(pageCourante - 1)} style={{ border: "1px solid #e2e8f0", background: "white", borderRadius: 6, padding: "2px 8px", cursor: "pointer" }}>Précédent</button>
          page {pageCourante} / {nbPages}
          <button disabled={pageCourante >= nbPages} onClick={() => setPage(pageCourante + 1)} style={{ border: "1px solid #e2e8f0", background: "white", borderRadius: 6, padding: "2px 8px", cursor: "pointer" }}>Suivant</button>
        </div>
      )}

      <FicheCalculDialog r={fiche} batch={batch} onClose={() => setFiche(null)} />
    </div>
  );
}

// ─── Fiche de calcul d'un site ────────────────────────────────────────────────
type Ligne = { ok: boolean | null; texte: React.ReactNode };

function lignesCalcul(r: EstimationResult, batch: EstimationBatch): Ligne[] {
  const L: Ligne[] = [];
  const flags = new Set(r.indicateurs ?? []);
  const D = r.nb_jours_mois;
  const brute = num(r.mesure_brute_kwh), jours = r.mesure_jours ?? 0;
  const mesure = num(r.grid_conso_kwh), h = num(r.histo_kwh), acm = num(r.acm_conso_kwh);
  const theo = num(r.theorique_conso_kwh), cible = num(r.target_conso_kwh), conso = num(r.conso_estimee_kwh);

  if (r.etape === "0") return [{ ok: null, texte: "Site hors périmètre GRID (pas de redevance) : pas d'estimation." }];

  // 1. Mesure du mois
  if (brute === null || !jours) L.push({ ok: false, texte: "Pas de mesure FMS Grid sur la période." });
  else if (flags.has("PARTIAL_COVERAGE")) L.push({ ok: false, texte: <>Mesure FMS sur {jours} j &lt; 20 j : mesure écartée (couverture insuffisante).</> });
  else if (mesure !== null) L.push({ ok: true, texte: <>Couverture {jours} j ≥ 20 j → mesure du mois = {kwh(brute)} × {D} / {jours} = <b>{kwh(mesure)}</b></> });

  // 2. Garde-fous
  if (mesure !== null) {
    const ref = h !== null ? `l'historique (${kwh(h)})` : cible !== null ? `la cible (${kwh(cible)})` : null;
    if (flags.has("ZERO_METER")) L.push({ ok: false, texte: <>Compteur à zéro : mesure &lt; 5 % de {ref ?? "la référence"} → mesure écartée.</> });
    else if (flags.has("SPIKE")) L.push({ ok: false, texte: <>Pic : mesure &gt; 3 × {ref ?? "la référence"} et &gt; 5 000 kWh → mesure écartée.</> });
    else L.push({ ok: true, texte: ref ? <>Ni compteur à zéro, ni pic par rapport à {ref}.</> : "Pas de référence (ni historique ni cible) : garde-fous non applicables." });
  }
  const mesureRetenue = mesure !== null && !flags.has("ZERO_METER") && !flags.has("SPIKE");

  // 3. Historique
  if (h !== null) L.push({ ok: true, texte: <>Historique H = moyenne journalière des {r.histo_nb_mois ?? "n.d."} dernière(s) facture(s) non nulle(s) × {D} j{r.s_utilise ? <> × S {dec(r.s_utilise)}</> : batch.s_saison ? <> × S {dec(batch.s_saison)}</> : null} = <b>{kwh(h)}</b></> });
  else L.push({ ok: false, texte: "Pas d'historique Senelec exploitable (aucune facture non nulle)." });

  // 4. Comparaison et étape
  if (mesureRetenue && h !== null && h > 0) {
    const e = Math.abs(mesure! / h - 1);
    L.push({ ok: e <= 0.2, texte: <>|{kwh(mesure)} / {kwh(h)} − 1| = {pct(e)} {e <= 0.2 ? "≤" : ">"} 20 % → étape {e <= 0.2 ? "1 (mesure retenue)" : "2a (mesure rejetée, historique retenu)"}</> });
  } else if (mesureRetenue && h === null) {
    if (acm !== null && mesure! > 0) {
      const e = Math.abs(acm / mesure! - 1);
      L.push({ ok: e <= 0.1, texte: <>ACM {kwh(acm)} face à la mesure : |{kwh(acm)} / {kwh(mesure)} − 1| = {pct(e)} {e <= 0.1 ? "≤" : ">"} 10 % → {e <= 0.1 ? "étape 3 (mesure confirmée)" : "mesure non confirmée"}</> });
    } else L.push({ ok: false, texte: "Pas d'historique ni d'ACM pour confirmer la mesure : mesure non retenue." });
  }
  if (flags.has("THEO_GAP") && theo !== null) L.push({ ok: null, texte: <>Signal : la mesure s'écarte de plus de 40 % de la théorique ({kwh(theo)}). Elle n'est pas rejetée pour autant.</> });

  // 5. Conso retenue
  if (r.etape === "1" || r.etape === "3") {
    const k = r.k_utilise;
    const ks = r.k_source === "SITE" ? `K du site (${r.k_periodes ?? "?"} période(s) facturée(s))` : "K réseau";
    L.push({ ok: null, texte: <>Conso = {kwh(mesure)} × {ks} {dec(k)} = <b>{kwh(conso)}</b></> });
  } else if (r.etape === "2a" || r.etape === "2b") {
    L.push({ ok: null, texte: <>Conso = historique H = <b>{kwh(conso)}</b></> });
  } else if (r.etape === "4") {
    const src = r.load_source ?? "";
    let calc: React.ReactNode = SOURCE_THEO[src] ?? src;
    if (num(r.load_w) !== null) calc = <>{SOURCE_THEO[src] ?? src} {nf0.format(Math.round(num(r.load_w)!))} W × 24 h × {D} j / 1 000{r.f_utilise ? <> × F {dec(r.f_utilise, 3)}</> : null}</>;
    L.push({ ok: null, texte: <>Théorique (rang {r.load_rang ?? "?"}) : {calc} = <b>{kwh(conso)}</b>{flags.has("F_DEFAULT") ? " (F par défaut)" : ""}</> });
  } else if (r.etape === "NC") {
    L.push({ ok: false, texte: "Aucune source utilisable (mesure, historique, loads, cible) : estimation à faire manuellement." });
  }

  // 6. Montant
  const m = num(r.montant_estime);
  if (m !== null && m > 0) {
    const ab = num(r.montant_abonnement), red = num(r.montant_redevance), tco = num(r.montant_tco);
    const prime = ab !== null ? ab - (red ?? 0) - (tco ?? 0) : null;
    L.push({ ok: null, texte: <>Montant = énergie {fcfa(r.montant_nrj)}{r.part_k2 ? <> (K2 {pct(Number(r.part_k2))})</> : null} + prime fixe {fcfa(prime)} + redevance {fcfa(red)} + TCO {fcfa(tco)} = <b>{fcfa(m)} HTVA</b></> });
  } else if (conso !== null && conso > 0) {
    L.push({ ok: false, texte: flags.has("UNKNOWN_TARIFF") ? "Montant non calculé : tarif du site inconnu." : "Montant non calculé." });
  }

  if (r.c27_ecart !== null && r.c27_ecart !== undefined) {
    const lab = [...flags].find(f => f.startsWith("METER_"));
    L.push({ ok: lab ? null : true, texte: <>Concordance FMS / Senelec (C27) : écart {pct(Number(r.c27_ecart))}{lab ? ` → ${CONTROLE_LABEL[lab] ?? lab}` : " (dans les seuils)"}</> });
  }
  return L;
}

function FicheCalculDialog({ r, batch, onClose }: { r: EstimationResult | null; batch: EstimationBatch; onClose: () => void }) {
  return (
    <Dialog open={!!r} onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent style={{ maxWidth: 760, maxHeight: "88vh", overflowY: "auto" }}>
        {r && <>
          <DialogTitle style={{ fontSize: 15 }}>
            Fiche de calcul — <span style={mono}>{r.site_id}</span> {r.site_name}
            {r.etape && <span style={{ marginLeft: 8, fontSize: 12, color: "#64748b" }}>étape {r.etape}{r.confiance ? <> · confiance <b style={{ color: CONF_COLOR[r.confiance] }}>{r.confiance}</b></> : null}</span>}
          </DialogTitle>
          <div style={{ fontSize: 11.5, color: "#94a3b8", marginTop: -4 }}>{batch.label} · {r.nb_jours_mois ?? "?"} jours · contrat {r.numero_compte_contrat || "n.d."}</div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 8, marginTop: 12 }}>
            {[
              ["Mesure FMS", r.mesure_brute_kwh ? `${kwh(r.mesure_brute_kwh)} / ${r.mesure_jours ?? "?"} j` : "n.d."],
              ["ACM du mois", kwh(r.acm_conso_kwh)],
              ["Historique H", r.histo_kwh ? `${kwh(r.histo_kwh)} (${r.histo_nb_mois ?? "?"} fact.)` : "n.d."],
              ["Théorique", r.theorique_conso_kwh ? `${kwh(r.theorique_conso_kwh)} (${SOURCE_THEO[r.load_source ?? ""] ?? r.load_source ?? "?"})` : "n.d."],
              ["Cible", kwh(r.target_conso_kwh)],
            ].map(([l, v]) => (
              <div key={l} style={{ ...card, padding: "8px 10px" }}>
                <div style={{ fontSize: 11, color: "#64748b" }}>{l}</div>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: v === "n.d." ? "#94a3b8" : "#0f172a" }}>{v}</div>
              </div>
            ))}
          </div>

          {!r.etape ? (
            <div style={{ marginTop: 14, fontSize: 12.5, color: "#92400e", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 8, padding: "8px 12px" }}>
              Ce site a été calculé avant l'algorithme v1 : les étapes ne sont pas enregistrées. Conso retenue {kwh(r.conso_estimee_kwh)}, montant {fcfa(r.montant_estime)}. Relancez le mois pour obtenir le détail.
            </div>
          ) : (
            <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 6 }}>
              {lignesCalcul(r, batch).map((l, i) => (
                <div key={i} style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 12.5, color: "#0f172a", lineHeight: 1.5 }}>
                  <span style={{ marginTop: 2, flexShrink: 0 }}>
                    {l.ok === true ? <CheckCircle2 size={14} color="#059669" /> : l.ok === false ? <XCircle size={14} color="#dc2626" /> : <ArrowRight size={14} color="#7c3aed" />}
                  </span>
                  <span>{l.texte}</span>
                </div>
              ))}
            </div>
          )}

          {r.error_message && (
            <div style={{ marginTop: 12, fontSize: 12, color: "#b91c1c" }}><Info size={13} style={{ display: "inline", verticalAlign: -2, marginRight: 4 }} />{r.error_message}</div>
          )}
          {!!r.indicateurs?.length && (
            <div style={{ marginTop: 10, fontSize: 11, color: "#94a3b8", ...mono }}>Indicateurs : {r.indicateurs.join(" · ")}</div>
          )}
        </>}
      </DialogContent>
    </Dialog>
  );
}

export { FicheCalculDialog };
