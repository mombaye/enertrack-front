// Lot R2 (addendum PO-1 § 2.2, 17/12/2026) : effectif du périmètre unique « sites avec GE », affiché par chacun des 7 écrans
// Fuel. Un écran qui exclut des sites le dit : « 405 calculés sur 501 sites avec GE ».
import { Layers } from "lucide-react";
import type { PerimetreGe } from "@/services/fuelTracking";
import { FT } from "../theme";

export function PerimetreGeLine({ p }: { p?: PerimetreGe | null }) {
  if (!p) return null;
  const partiel = p.disponible && p.sites_avec_ge != null && p.calcules < p.sites_avec_ge;
  const titre = p.disponible
    ? `Sites avec GE = sites au statut « GE fixe » du référentiel (Configuration). ${p.hors_perimetre ? `${p.hors_perimetre} site(s) de l'écran hors de cet ensemble.` : ""}`
    : "Référentiel GE pas encore calculé : l'écran applique sa règle propre.";
  return (
    <div
      role="note"
      title={titre}
      style={{
        display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 12px", borderRadius: 999, marginBottom: 12,
        background: !p.disponible ? FT.orangeL : partiel ? FT.goldL : FT.greenL,
        color: !p.disponible ? FT.orange : partiel ? FT.gold : FT.green, fontSize: 12.5, fontWeight: 600,
      }}
    >
      <Layers size={14} aria-hidden />
      <span>Périmètre : {p.libelle}</span>
      <span style={{ fontWeight: 400, color: FT.textMid }}>— {p.source}</span>
    </div>
  );
}
