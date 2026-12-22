// Bloc « Sites boostés (GE mobiles) » — addendum v1.1, lot M (17/12/2026).
// Sites sans GE fixe qui ont reçu du carburant : aucune variation de stock, conso boost = carburant entré − carburant laissé,
// classée « Perte d'exploitation — site solaire défaillant ». Chargé seulement quand le bloc est ouvert.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getSitesBoostes, type SiteBoosteLigne } from "@/services/fuelTracking";
import { FT } from "../theme";

const VIOLET = "#6B3FC2";
const L = (v: number | null | undefined) => (v === null || v === undefined ? "n.d." : `${Math.round(v).toLocaleString("fr-FR")} L`);

function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div style={{ border: `1px solid ${FT.border}`, borderRadius: 10, padding: "8px 12px", background: FT.card, minWidth: 150, flex: "1 1 150px" }}>
      <div style={{ fontSize: 11, color: FT.textSub, fontWeight: 700 }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 800, color: value === "n.d." ? FT.textSub : VIOLET, fontVariantNumeric: "tabular-nums" }}>{value}</div>
      {sub && <div style={{ fontSize: 10.5, color: FT.textSub }}>{sub}</div>}
    </div>
  );
}

/** `fixe` (onglet « Sites boostés », 22/12/2026) : contenu affiché directement, titre simple sans repli. */
export function SitesBoostesSection({ debut, fin, defaultOpen = false, fixe = false }: { debut?: string; fin?: string; defaultOpen?: boolean; fixe?: boolean }) {
  const [ouvert, setOpen] = useState(defaultOpen || fixe);
  const open = fixe || ouvert;
  const [tous, setTous] = useState(false);
  const q = useQuery({
    queryKey: ["fuel", "sites-boostes", debut, fin],
    queryFn: () => getSitesBoostes({ date_debut: debut, date_fin: fin }),
    enabled: open && !!debut && !!fin,
    staleTime: 5 * 60_000,
  });
  const d = q.data;
  const th = { padding: "4px 8px", fontSize: 11, fontWeight: 800, color: FT.textMid, textAlign: "right" as const, borderBottom: `2px solid ${FT.border}`, whiteSpace: "nowrap" as const };
  const td = { padding: "3px 8px", fontSize: 12, textAlign: "right" as const, fontVariantNumeric: "tabular-nums" as const, borderBottom: `1px solid ${FT.border}` };
  // Tableau des sites : en-têtes bleu nuit et contenu centré, comme le tableau détaillé (22/12/2026).
  const thT = { padding: "9px 10px", fontSize: 11, fontWeight: 700, color: "#fff", background: "#1F3864", border: "1px solid #8EA9DB", textAlign: "center" as const, verticalAlign: "middle" as const, lineHeight: 1.25 };
  const tdT = { padding: "8px 10px", fontSize: 12.5, textAlign: "center" as const, verticalAlign: "middle" as const, fontVariantNumeric: "tabular-nums" as const, borderBottom: `1px solid ${FT.border}` };
  const n0 = (v: number) => Math.round(v).toLocaleString("fr-FR");
  const nd = <span style={{ color: FT.textSub }} title="Suivi des boosts (SUIVI_BOOST) non fourni">n.d.</span>;
  const lignes: SiteBoosteLigne[] = d ? (tous ? d.rows : d.top10) : [];
  const maxReg = Math.max(1, ...(d?.regions.map((r) => r.conso_boost_l) ?? [1]));

  return (
    <section aria-label="Sites boostés (GE mobiles)" style={{ border: FT.borderCrisp, background: FT.card, borderRadius: 14, boxShadow: FT.shadow, padding: "10px 14px" }}>
      {fixe ? (
        <div style={{ fontSize: 14, fontWeight: 800, color: FT.navy }}>Sites boostés par GE mobile — pertes d'exploitation des sites solaires défaillants</div>
      ) : <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)}
        style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", background: "transparent", border: "none", cursor: "pointer", padding: 0, textAlign: "left" }}>
        <span aria-hidden style={{ fontSize: 12, color: VIOLET }}>{open ? "▾" : "▸"}</span>
        <span style={{ fontSize: 14, fontWeight: 800, color: FT.text }}>Sites boostés (GE mobiles)</span>
        <span style={{ fontSize: 11.5, color: FT.textSub }}>sites sans GE fixe qui ont reçu du carburant · perte d'exploitation — sites solaires défaillants</span>
      </button>}
      {open && (
        <div style={{ marginTop: 10, display: "grid", gap: 12 }}>
          {q.isLoading && <div role="status" style={{ fontSize: 12, color: FT.textSub }}>Chargement des sites boostés…</div>}
          {q.isError && (
            <div role="alert" style={{ fontSize: 12, color: FT.red, fontWeight: 700 }}>
              Impossible de charger les sites boostés. <button type="button" onClick={() => void q.refetch()}>Réessayer</button>
            </div>
          )}
          {d && d.kpis.sites === 0 && <div role="status" style={{ fontSize: 12, color: FT.textSub }}>Aucun site sans GE fixe n'a reçu de carburant sur la période.</div>}
          {d && d.kpis.sites > 0 && (
            <>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                <Kpi label="Sites boostés" value={d.kpis.sites.toLocaleString("fr-FR")} />
                <Kpi label="Carburant consommé (conso boost)" value={L(d.kpis.conso_boost_l)} sub="carburant entré − laissé" />
                <Kpi label="Valeur" value={d.kpis.conso_boost_fcfa == null ? "n.d." : `${Math.round(d.kpis.conso_boost_fcfa).toLocaleString("fr-FR")} FCFA`} sub="aucun prix du litre" />
                <Kpi label="Nombre de boosts" value={d.kpis.nb_boosts == null ? "n.d." : String(d.kpis.nb_boosts)} sub="suivi des boosts absent" />
                <Kpi label="Boosts « Conforme »" value={d.kpis.part_conformes_pct == null ? "n.d." : `${d.kpis.part_conformes_pct} %`} sub={d.kpis.controle} />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>
                <div>
                  <div style={{ fontSize: 12.5, fontWeight: 800, color: FT.text, marginBottom: 4 }}>Répartition par région</div>
                  <table style={{ borderCollapse: "collapse", width: "100%" }}>
                    <thead><tr><th style={{ ...th, textAlign: "left" }}>Région</th><th style={th}>Sites</th><th style={th}>Conso boost</th><th style={{ ...th, width: "35%" }} aria-label="Part" /></tr></thead>
                    <tbody>
                      {d.regions.map((r) => (
                        <tr key={r.region}>
                          <td style={{ ...td, textAlign: "left" }}>{r.region}</td><td style={td}>{r.sites}</td><td style={td}>{L(r.conso_boost_l)}</td>
                          <td style={td}><div style={{ height: 8, borderRadius: 4, background: VIOLET, width: `${(100 * r.conso_boost_l) / maxReg}%` }} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div>
                  <div style={{ fontSize: 12.5, fontWeight: 800, color: FT.text, marginBottom: 4 }}>Anomalies à corriger</div>
                  {d.anomalies.length === 0 ? <div style={{ fontSize: 12, color: FT.textSub }}>Aucune anomalie sur la période.</div> : (
                    <div style={{ display: "grid", gap: 6 }}>
                      {d.anomalies.map((a) => (
                        <div key={a.type} style={{ fontSize: 12, color: FT.textMid, padding: "8px 10px", borderRadius: 10, background: FT.slateL }}>
                          <b style={{ color: "#B7791F" }}>{a.type}</b> ({a.sites.length}) : {a.sites.join(", ")}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 800, color: FT.text }}>{tous ? `Tous les sites (${d.rows.length})` : "Top 10 des sites"}</div>
                  {d.rows.length > 10 && (
                    <button type="button" onClick={() => setTous((t) => !t)}
                      style={{ fontSize: 11.5, fontWeight: 700, padding: "2px 9px", borderRadius: 7, border: `1px solid ${FT.border}`, background: FT.card, cursor: "pointer", color: FT.textMid }}>
                      {tous ? "Voir le top 10" : `Voir les ${d.rows.length} sites`}
                    </button>
                  )}
                </div>
                <div style={{ overflowX: "auto" }}>
                  <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 820 }}>
                    <thead>
                      <tr>{["Site", "Région", "Carburant entré (L)", "Laissé dans le GE mobile (L)", "Conso boost (L)", "GE mobile", "Contrôle boost"].map((h) => <th key={h} style={thT}>{h}</th>)}</tr>
                    </thead>
                    <tbody>
                      {lignes.map((r, k) => {
                        const controlable = r.heures != null && r.theorique_l != null;
                        return (
                          <tr key={r.site_id} style={{ background: k % 2 ? FT.cardAlt : FT.card }}>
                            <td style={{ ...tdT, fontWeight: 700 }} title={r.tickets.join(", ")}>{r.site_id}{r.site_name ? <div style={{ color: FT.textSub, fontWeight: 400, fontSize: 11.5 }}>{r.site_name}</div> : null}</td>
                            <td style={tdT}>{r.region ?? <span style={{ color: FT.textSub }}>—</span>}</td>
                            <td style={tdT} title={`livré ${L(r.livre_l)} · ajouts ${L(r.ajout_l)} · retraits ${L(r.retrait_l)}`}>{n0(r.fuel_entre_l)}</td>
                            <td style={tdT}>{r.fuel_laisse_l == null ? <span style={{ color: FT.textSub }}>à renseigner</span> : n0(r.fuel_laisse_l)}</td>
                            <td style={{ ...tdT, fontWeight: 800, color: VIOLET }}>{n0(r.conso_boost_l)}</td>
                            <td style={{ ...tdT, whiteSpace: "nowrap" }}>{r.ge_mobiles ?? <span style={{ color: FT.textSub }}>à renseigner</span>}</td>
                            <td style={{ ...tdT, whiteSpace: "nowrap", color: controlable ? FT.text : FT.textSub }}>{controlable ? r.statut : "Non contrôlable — suivi boost absent"}</td>
                          </tr>
                        );
                      })}
                      <tr>
                        <td colSpan={2} style={{ ...tdT, fontWeight: 800, background: "#FFF2CC" }}>Total · {d.rows.length.toLocaleString("fr-FR")} sites</td>
                        <td style={{ ...tdT, fontWeight: 800, background: "#FFF2CC" }}>{n0(d.rows.reduce((t, r) => t + r.fuel_entre_l, 0))}</td>
                        <td style={{ ...tdT, fontWeight: 800, background: "#FFF2CC" }}>{d.rows.some((r) => r.fuel_laisse_l != null) ? n0(d.rows.reduce((t, r) => t + (r.fuel_laisse_l ?? 0), 0)) : ""}</td>
                        <td style={{ ...tdT, fontWeight: 800, background: "#FFF2CC", color: VIOLET }}>{d.kpis.conso_boost_l == null ? "n.d." : n0(d.kpis.conso_boost_l)}</td>
                        <td colSpan={2} style={{ ...tdT, background: "#FFF2CC" }} />
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div style={{ fontSize: 12, color: FT.textMid, marginTop: 8, lineHeight: 1.45 }}>
                  Quand le suivi des boosts sera importé (ID du GE mobile, kVA, compteurs, carburant trouvé / introduit / laissé), la colonne « Contrôle boost » comparera le carburant brûlé
                  au théorique F0 × kVA × cos φ × h + F1 × kWh (tolérance −30 % / +15 %). Cible : le GE mobile suivi comme une cuve mobile.
                </div>
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 11, color: FT.textSub, lineHeight: 1.5 }}>
                {d.notes.map((n) => <li key={n}>{n}</li>)}
              </ul>
            </>
          )}
        </div>
      )}
    </section>
  );
}
