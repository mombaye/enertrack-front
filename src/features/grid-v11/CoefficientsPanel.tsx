// src/features/grid-v11/CoefficientsPanel.tsx
// Coefficients K réseau, S saisonnier et facteurs F d'un lot de provision (ES-06, ES-07, ES-13, ES-14).
// Onglet « Coefficients K · S · F » de l'écran Estimation.
import type { EstimationBatch } from "@/features/estimation/api";
import RapportBatch from "./RapportBatch";
import { card, Info, Kpi, td, th } from "./ui";

export default function CoefficientsPanel({ batch: b }: { batch: EstimationBatch }) {
  const f = Object.entries(b.f_facteurs && typeof b.f_facteurs === "object" ? b.f_facteurs : {}).map(([k, v]) => {
    const [val, n] = Array.isArray(v) ? v : [null, null];
    const [source, typo] = k.split("|");
    return { source, typo: typo || "toutes typologies", val, n };
  });
  return (
    <div style={{ display: "grid", gap: 14, padding: 16 }}>
      <RapportBatch batch={b} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 14 }}>
        <div style={card}>
          <div style={{ fontWeight: 800, marginBottom: 8 }}>K réseau (ES-06)</div>
          <Kpi label="Valeur" value={b.k_reseau ?? "—"} />
          <div style={{ fontSize: 12, color: "#64748b", marginTop: 6 }}>Origine : {b.k_origine || "—"}{b.k_nb_sites != null ? ` · ${b.k_nb_sites} sites calibrés` : ""}</div>
          <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 6 }}>Écart facture / FMS du réseau. Chaque site peut avoir son propre K (ES-13) s'il est stable à ±10 % sur 3 périodes, jamais sous le K réseau ; un K brut au-dessus de 1,25 fait passer le site sur l'historique (K_CAP).</div>
        </div>
        <div style={card}>
          <div style={{ fontWeight: 800, marginBottom: 8 }}>S saisonnier (ES-07)</div>
          <Kpi label="Valeur" value={b.s_saison ?? "—"} />
          <div style={{ fontSize: 12, color: "#64748b", marginTop: 6 }}>Origine : {b.s_origine || "—"}{b.s_nb_sites != null ? ` · ${b.s_nb_sites} sites calibrés` : ""}</div>
          <div style={{ fontSize: 12, color: b.s_hors_bornes ? "#b45309" : "#64748b", marginTop: 4 }}>
            S brut (avant bornes) : {b.s_brut ?? "n.d."}{b.s_periode ? ` · ${b.s_periode}` : ""}{b.s_hors_bornes ? " · hors [0,90 ; 1,10]" : ""}
          </div>
          <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 6 }}>Médiane des rapports par site, sur les sites à historique complet N−1 sans facture aberrante. Appliqué à l'historique (étapes 2a et 2b).</div>
        </div>
        <div style={card}>
          <div style={{ fontWeight: 800, marginBottom: 8 }}>Versions</div>
          <div style={{ fontSize: 12.5 }}>Algorithme : <strong>{b.version_algo || "— (avant v1.0)"}</strong></div>
          <div style={{ fontSize: 12.5 }}>Moteur tarifaire : <strong>{b.version_moteur || "—"}</strong></div>
          {b.fms_erreur && <div style={{ fontSize: 12, color: "#dc2626", marginTop: 6 }}>Lecture FMS : {b.fms_erreur}</div>}
        </div>
      </div>
      <div style={card}>
        <div style={{ fontWeight: 800, marginBottom: 8 }}>Facteur F de l'étape 4 (ES-14) — F réseau</div>
        {f.length === 0 ? <Info>Aucun facteur F calibré pour ce lot : F = 1,00 par défaut (indicateur F_DEFAULT).</Info> : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr style={{ background: "#f8faff" }}>{["Source du load", "Typologie", "F", "Sites"].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
            <tbody>
              {f.map((x) => (
                <tr key={`${x.source}|${x.typo}`}>
                  <td style={{ ...td, fontWeight: 700 }}>{x.source}</td>
                  <td style={td}>{x.typo}</td>
                  <td style={td}>{x.val ?? "—"}</td>
                  <td style={td}>{x.n ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 8 }}>Ordre de l'étape 4 : ACM → load PwC / PwM → load proposé → load du mois précédent → cible Aktivco. Load AC sauté : donnée absente (DA-17). Le F propre au site (3 dernières périodes facturées, borné 0,5–2,0) passe avant ce F réseau ; il figure dans l'export des résultats.</div>
      </div>
    </div>
  );
}
