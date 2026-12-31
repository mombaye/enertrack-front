// src/features/fuel-tracking/sheets/CartesSites.tsx
// F15 (note de l'Energy Desk du 31/12/2026) : sous 700 px de large, « Sites à traiter » devient une liste de cartes, une par site.
// Mêmes valeurs et mêmes pastilles que le tableau ; un appui ouvre la fiche du site.
import type { ConsoRow } from "@/services/fuelTracking";
import { FT } from "../theme";
import { certificationBadge } from "./certificationBadge";
import { pastilleFin, URGENCE } from "./lectureTableau";
import { cellulePourquoi, dernierReleveReel } from "./stockFinal";

export function CartesSites({ rows, onSite }: { rows: ConsoRow[]; onSite: (r: ConsoRow) => void }) {
  if (!rows.length) return <p style={{ padding: "0 12px 12px", margin: 0, fontSize: 13, color: FT.textMid }}>Aucun site ne correspond aux filtres pour cette période.</p>;
  return (
    <ul aria-label="Sites à traiter" style={{ listStyle: "none", margin: 0, padding: "0 12px 12px", display: "grid", gap: 8 }}>
      {rows.map((r) => {
        const niveau = r.fin_periode?.niveau, stock = r.stock_final_terrain?.retenue_l, faute = r.incoherences?.liste?.[0];
        return (
          <li key={r.site_id}>
            <button type="button" onClick={() => onSite(r)} aria-label={`Ouvrir la fiche du site ${r.site_id}`}
              style={{ display: "grid", gap: 6, width: "100%", boxSizing: "border-box", textAlign: "left", font: "inherit", fontSize: 12.5, color: FT.text, background: FT.card, cursor: "pointer",
                border: `1px solid ${FT.border}`, borderLeft: `5px solid ${niveau ? URGENCE[niveau].barre : FT.border}`, borderRadius: 12, padding: "10px 12px" }}>
              <span><b style={{ fontSize: 14 }}>{r.site_id}</b> <span style={{ color: FT.textMid }}>{r.site_name ?? ""}</span></span>
              <span style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>{pastilleFin(r)}{!r.boost && certificationBadge(r.analyse_variation?.certification)}</span>
              {cellulePourquoi(r)}
              <span>Dernier relevé : {dernierReleveReel(r)}</span>
              {stock != null && <span>Stock final retenu : <b>{stock.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} L</b></span>}
              {faute && <span style={{ color: "#A32020", fontWeight: 600 }}>≠ {faute.motif}</span>}
            </button>
          </li>);
      })}
    </ul>
  );
}
