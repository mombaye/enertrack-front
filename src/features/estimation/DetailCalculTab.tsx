// src/features/estimation/DetailCalculTab.tsx
//
// Onglet « Détail du calcul » de l'Estimation GRID : sources disponibles, contrôles de la mesure,
// parcours par étape de la cascade, et fiche de calcul d'un site. Lecture seule, à partir des champs
// déjà enregistrés par le moteur (EstimationBatch / EstimationResult) : aucun chiffre recalculé
// ni inventé ; une valeur absente est affichée « n.d. ».

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, AlertTriangle, Info, Search, FileSpreadsheet } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { EstimationBatch, EstimationResult, fetchAllResults, fetchSourcesLot } from "@/features/estimation/api";
import { CONF_COLOR, CONTROLES, CONTROLE_LABEL, ETAPES, cibleSite, SOURCE_THEO, dec, fcfa, kwh, lignesCalcul, nf0, num } from "@/features/estimation/calculTexte";
import { LignesCalcul } from "@/features/estimation/LignesCalcul";
import { mentionLoad } from "@/features/financial/origineLoad";
import { explicationLot, type CleLot } from "@/features/estimation/explicationsLot";
import { ExplicationProvider, CarteCliquable, LignesCalculees } from "@/components/Explication";
import { METHODES, lignesNouveauCalcul } from "@/features/estimation/nouveauCalcul";
import { exporterDetailCalcul } from "@/features/estimation/exportDetailCalcul";

// ─── Formats ──────────────────────────────────────────────────────────────────
const mwh = (n: number) => `${nf0.format(Math.round(n / 1000))} MWh`;
const mF = (n: number) => (Math.abs(n) >= 1e6 ? `${nf0.format(Math.round(n / 1e6))} M F` : `${nf0.format(Math.round(n))} F`);
const TON = {
  warn:   { color: "#b45309", bg: "#fffbeb", border: "#fde68a" },
  danger: { color: "#b91c1c", bg: "#fef2f2", border: "#fecaca" },
  info:   { color: "#475569", bg: "#f8fafc", border: "#e2e8f0" },
};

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
  // La cible est relue dans le catalogue : juste aussi pour les lots calculés avant le 30/12/2026.
  const cibleCatalogue = useQuery({ queryKey: ["estimation-sources", batch.id, batch.finished_at], queryFn: () => fetchSourcesLot(batch.id), staleTime: 5 * 60 * 1000 }).data?.cible.donnees;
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
      cible: cibleCatalogue ?? perimetre.filter(r => (cibleSite(r) ?? 0) > 0).length,
    };
  }, [rows, cibleCatalogue]);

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
  const expliquer = (cle: CleLot, valeur: string) => () => explicationLot(cle, batch, stats, valeur);
  const carteCliquable: React.CSSProperties = { width: "100%" };
  const kpi = (cle: CleLot, label: string, valeur: string, sous?: string) => (
    <CarteCliquable e={expliquer(cle, valeur)} style={{ ...card, ...carteCliquable, background: "#f8fafc", border: "none" }}>
      <div style={{ fontSize: 11.5, color: "#64748b" }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 800, color: "#0f172a" }}>{valeur}</div>
      {sous && <div style={{ fontSize: 10.5, color: "#94a3b8" }}>{sous}</div>}
    </CarteCliquable>
  );
  const sourceCard = (cle: CleLot, label: string, n: number, sous?: string) => (
    <CarteCliquable e={expliquer(cle, `${nf0.format(n)} sites sur ${nf0.format(stats.perimetre)}`)} style={{ ...card, ...carteCliquable }}>
      <div style={{ fontSize: 11.5, color: "#475569" }}>{label}</div>
      <div style={{ fontSize: 15, fontWeight: 800, color: "#0f172a" }}>{nf0.format(n)} <span style={{ fontSize: 11, fontWeight: 500, color: "#94a3b8" }}>/ {nf0.format(stats.perimetre)}</span></div>
      {sous && <div style={{ fontSize: 10.5, color: "#94a3b8" }}>{sous}</div>}
    </CarteCliquable>
  );
  const origine = (o?: string) => (o === "CALCULE" ? "calculé" : o === "FORCE" ? "forcé" : o === "DEFAUT" ? "valeur par défaut" : o || "");

  return (
    <ExplicationProvider>
    <div style={{ padding: "6px 18px 20px", fontFamily: "'DM Sans', sans-serif" }}>
      {stats.sansEtape > 0 && (
        <div style={{ margin: "12px 0 0", padding: "8px 12px", borderRadius: 8, background: "#fffbeb", border: "1px solid #fde68a", color: "#92400e", fontSize: 12 }}>
          <AlertTriangle size={13} style={{ display: "inline", marginRight: 6, verticalAlign: -2 }} />
          {stats.sansEtape} site(s) ont été calculés avant l'algorithme v1 : leur étape et leurs contrôles ne sont pas enregistrés.
          Relancez l'estimation du mois pour obtenir le détail complet.
        </div>
      )}

      <div style={{ ...titre, display: "flex", alignItems: "center", gap: 10 }}>
        <span>Coefficients et totaux du mois</span>
        <button onClick={() => exporterDetailCalcul(batch, rows)} disabled={!rows.length}
                title="Fichier Excel : explication des étapes, synthèse du mois, contrôles et fiche de calcul de chaque site"
                style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700,
                         border: "1px solid #bbf7d0", background: "#f0fdf4", color: "#15803d", borderRadius: 7, padding: "5px 10px", cursor: "pointer" }}>
          <FileSpreadsheet size={14} /> Exporter le détail (Excel)
        </button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 8 }}>
        {kpi("k", "K réseau (FMS → Senelec)", dec(batch.k_reseau), batch.k_reseau ? `${origine(batch.k_origine)}${batch.k_nb_sites ? ` · ${nf0.format(batch.k_nb_sites)} sites` : ""}` : undefined)}
        {kpi("s", "S saison (historique)", dec(batch.s_saison), batch.s_saison ? `${origine(batch.s_origine)}${batch.s_nb_sites ? ` · ${nf0.format(batch.s_nb_sites)} sites` : ""}` : undefined)}
        {kpi("conso", "Conso estimée", mwh(stats.conso), `${nf0.format(rows.length)} sites dans le lot`)}
        {kpi("montant", "Montant HTVA", mF(stats.montant), batch.version_algo ? `algorithme ${batch.version_algo}` : undefined)}
      </div>
      {batch.fms_erreur && <div style={{ marginTop: 8, fontSize: 12, color: "#b91c1c" }}>Erreur FMS au calcul : {batch.fms_erreur}</div>}

      <div style={titre}>1. Sources disponibles par site <span style={{ fontWeight: 500, color: "#94a3b8", fontSize: 11.5 }}>(sites dans le périmètre)</span></div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8 }}>
        {sourceCard("mesure", "Mesure FMS Grid reçue", stats.mesureRecue, `dont ≥ 20 jours : ${nf0.format(stats.mesure20)}`)}
        {sourceCard("acm", "ACM (≥ 20 jours)", stats.acm)}
        {sourceCard("histo", "Historique Senelec", stats.histo, "factures non nulles, 3 max")}
        {sourceCard("theorique", "Conso théorique", stats.theoTotal, Object.entries(stats.theo).map(([k, v]) => `${SOURCE_THEO[k] ?? k} ${v}`).join(" · ") || undefined)}
        {sourceCard("cible", "Cible Aktivco", stats.cible)}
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
    </ExplicationProvider>
  );
}

// ─── Fiche de calcul d'un site ────────────────────────────────────────────────
/** « a **b** c » → a <b>b</b> c (valeur mise en avant). */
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
              ["Cible", `${kwh(cibleSite(r))}${mentionLoad(r.diagnostic?.cible?.origine, r.diagnostic?.cible?.load_mois) ? ` (${mentionLoad(r.diagnostic!.cible!.origine, r.diagnostic!.cible!.load_mois)})` : ""}`],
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
            <LignesCalcul lignes={lignesCalcul(r, batch)} />
          )}

          {r.diagnostic?.v12 && (
            <section aria-label="Nouveau calcul">
              <div style={titre}>Nouveau calcul, pour comparer</div>
              <div style={{ fontSize: 12.5, color: "#475569" }}>{METHODES[r.diagnostic.v12.etape ?? "NC"].regle} La provision garde le calcul ci-dessus.</div>
              <LignesCalculees lignes={lignesNouveauCalcul(r.diagnostic.v12)} />
            </section>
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
