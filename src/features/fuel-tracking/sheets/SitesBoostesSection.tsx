// Bloc « Sites boostés (GE mobiles) » — addendum v1.1, lot M (17/12/2026).
// Sites sans GE fixe qui ont reçu du carburant : aucune variation de stock, conso boost = carburant entré − carburant laissé,
// classée « Perte d'exploitation — site solaire défaillant ». Chargé seulement quand le bloc est ouvert.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getSitesBoostes, type SiteBoosteLigne } from "@/services/fuelTracking";
import { FT } from "../theme";

const VIOLET = "#6B3FC2";
const L = (v: number | null | undefined) => (v === null || v === undefined ? "n.d." : `${Math.round(v).toLocaleString("fr-FR")} L`);
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const mois = (m: string) => { const [y, n] = m.split("-").map(Number); return `${MOIS[n - 1]} ${y}`; };

function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div style={{ border: `1px solid ${FT.border}`, borderRadius: 10, padding: "8px 12px", background: FT.card, minWidth: 150, flex: "1 1 150px" }}>
      <div style={{ fontSize: 11, color: FT.textSub, fontWeight: 700 }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 800, color: value === "n.d." ? FT.textSub : VIOLET, fontVariantNumeric: "tabular-nums" }}>{value}</div>
      {sub && <div style={{ fontSize: 10.5, color: FT.textSub }}>{sub}</div>}
    </div>
  );
}

export function SitesBoostesSection({ debut, fin, defaultOpen = false }: { debut?: string; fin?: string; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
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
  const nd = <span style={{ color: FT.textSub }} title="Suivi des boosts (SUIVI_BOOST) non fourni">n.d.</span>;
  const lignes: SiteBoosteLigne[] = d ? (tous ? d.rows : d.top10) : [];
  const maxReg = Math.max(1, ...(d?.regions.map((r) => r.conso_boost_l) ?? [1]));

  return (
    <section aria-label="Sites boostés (GE mobiles)" style={{ border: FT.borderCrisp, background: FT.card, borderRadius: 14, boxShadow: FT.shadow, padding: "10px 14px" }}>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)}
        style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", background: "transparent", border: "none", cursor: "pointer", padding: 0, textAlign: "left" }}>
        <span aria-hidden style={{ fontSize: 12, color: VIOLET }}>{open ? "▾" : "▸"}</span>
        <span style={{ fontSize: 14, fontWeight: 800, color: FT.text }}>Sites boostés (GE mobiles)</span>
        <span style={{ fontSize: 11.5, color: FT.textSub }}>sites sans GE fixe qui ont reçu du carburant · perte d'exploitation — sites solaires défaillants</span>
      </button>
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
                  <div style={{ fontSize: 12.5, fontWeight: 800, color: FT.text, marginBottom: 4 }}>Tendance sur 6 mois (carburant reçu, ENOC)</div>
                  <table style={{ borderCollapse: "collapse", width: "100%" }}>
                    <thead><tr><th style={{ ...th, textAlign: "left" }}>Mois</th><th style={th}>Sites</th><th style={th}>Carburant reçu</th></tr></thead>
                    <tbody>
                      {d.tendance.map((t) => (
                        <tr key={t.mois}><td style={{ ...td, textAlign: "left" }}>{mois(t.mois)}</td><td style={td}>{t.sites ?? "n.d."}</td><td style={td}>{L(t.carburant_recu_l)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                  {d.anomalies.length > 0 && (
                    <div style={{ marginTop: 8, fontSize: 12 }}>
                      <div style={{ fontWeight: 800, color: FT.text }}>Anomalies</div>
                      {d.anomalies.map((a) => (
                        <div key={a.type} style={{ color: FT.textMid }}><b style={{ color: "#B7791F" }}>{a.type}</b> ({a.sites.length}) : {a.sites.join(", ")}</div>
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
                  <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 980 }}>
                    <thead>
                      <tr>
                        <th style={{ ...th, textAlign: "left" }}>Site</th><th style={{ ...th, textAlign: "left" }}>Région</th><th style={{ ...th, textAlign: "left" }}>Type</th>
                        <th style={th}>Apports ENOC</th><th style={th}>Boosts</th><th style={th}>GE mobile(s)</th>
                        <th style={th}>Carburant entré</th><th style={th}>Carburant laissé</th><th style={th}>Conso boost</th>
                        <th style={th}>Heures</th><th style={th}>kWh</th><th style={th}>L/kWh</th><th style={th}>Théorique</th>
                        <th style={{ ...th, textAlign: "left" }}>Statut</th><th style={{ ...th, textAlign: "left" }}>Anomalies</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lignes.map((r) => (
                        <tr key={r.site_id}>
                          <td style={{ ...td, textAlign: "left", fontWeight: 700 }} title={r.tickets.join(", ")}>{r.site_id}{r.site_name ? <span style={{ color: FT.textSub, fontWeight: 400 }}> · {r.site_name}</span> : null}</td>
                          <td style={{ ...td, textAlign: "left" }}>{r.region ?? <span style={{ color: FT.textSub }}>—</span>}</td>
                          <td style={{ ...td, textAlign: "left" }}>{r.sous_palier}</td>
                          <td style={td} title={`livré ${L(r.livre_l)} · ajouts ${L(r.ajout_l)} · retraits ${L(r.retrait_l)}`}>{r.nb_apports}</td>
                          <td style={td}>{r.nb_boosts ?? nd}</td><td style={td}>{r.ge_mobiles ?? nd}</td>
                          <td style={td}>{L(r.fuel_entre_l)}</td>
                          <td style={td}>{r.fuel_laisse_l == null ? <span style={{ color: FT.textSub }} title="Non renseigné (pas de suivi des boosts) : compté 0">n.d.</span> : L(r.fuel_laisse_l)}</td>
                          <td style={{ ...td, fontWeight: 800, color: VIOLET }}>{L(r.conso_boost_l)}</td>
                          <td style={td}>{r.heures ?? nd}</td><td style={td}>{r.kwh ?? nd}</td><td style={td}>{r.l_par_kwh ?? nd}</td><td style={td}>{r.theorique_l ?? nd}</td>
                          <td style={{ ...td, textAlign: "left", fontSize: 11, color: FT.textSub }}>{r.statut}</td>
                          <td style={{ ...td, textAlign: "left", fontSize: 11, color: "#B7791F" }}>{r.anomalies.join(", ") || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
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
