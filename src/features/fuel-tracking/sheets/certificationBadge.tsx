// src/features/fuel-tracking/sheets/certificationBadge.tsx
import type { Certification } from "@/services/fuelTracking";

// Badge de la règle unique (lot R1) ; survol = motif, écart, seuil, version de la règle ; n.d. si non calculable
export function certificationBadge(c: Certification | null | undefined) {
  if (!c) return <span style={{ color: "#94A0B4" }}>n.d.</span>;
  const tip = [c.motif, c.ecart_l != null && c.seuil_l != null ? `écart ${Math.round(c.ecart_l)} L, seuil ${Math.round(c.seuil_l)} L` : null,
    c.ratio != null ? `ratio retenue / théorique ${c.ratio}` : null, `${c.regle} (version ${c.regle_version})`].filter(Boolean).join(" · ");
  if (c.statut === "NON_CALCULABLE") return <span style={{ color: "#6B7A90", fontWeight: 700 }} title={tip}>{c.libelle || "Non calculable"}</span>;
  const ok = c.statut === "CERTIFIE";
  return <span title={tip} style={{ fontWeight: 800, padding: "2px 8px", borderRadius: 999,
    background: ok ? "#E6F4EA" : "#FDE8E8", color: ok ? "#1E7B3C" : "#B42318" }}>{ok ? "✓" : "✕"} {c.libelle || (ok ? "Certifié" : "Non certifié")}</span>;
}
