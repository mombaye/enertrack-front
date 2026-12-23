// Barre de filtres commune : région, porteur, catégorie tarifaire, tension, période. L'état est porté par l'URL (lien partageable).
import type { PgFacets, PgFilterState } from "@/services/pilotageGrid";
import { SlidersHorizontal } from "lucide-react";
import { FT } from "@/features/fuel-tracking/theme";
import { ml } from "./format";

// Design du module Fuel (23/12/2026) : bande de filtres blanche, libellés en petites capitales.
const sel = { height: 34, padding: "0 8px", borderRadius: 8, border: `1px solid ${FT.border}`, background: FT.card, fontSize: 13, color: FT.text, fontWeight: 600 } as const;
const lab = { display: "grid", gap: 3, fontSize: 10.5, fontWeight: 800, letterSpacing: ".04em", textTransform: "uppercase", color: FT.textSub } as const;

export function PgFilterBar({ facets, value, onChange }: { facets: PgFacets | undefined; value: PgFilterState; onChange: (v: PgFilterState) => void }) {
  const set = (k: keyof PgFilterState, v: string) => onChange({ ...value, [k]: v || undefined });
  const from = value.from ?? facets?.default_from ?? "";
  const to = value.to ?? facets?.default_to ?? "";
  const opt = (list: string[] | undefined) => (list ?? []).map((o) => <option key={o} value={o}>{o}</option>);
  return (
    <div role="search" aria-label="Filtres" style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end", padding: "10px 14px",
      background: FT.card, border: `1px solid ${FT.border}`, borderRadius: FT.radius, boxShadow: FT.shadow }}>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, alignSelf: "center", fontSize: 12.5, fontWeight: 800, color: FT.textMid }}>
        <SlidersHorizontal size={15} color={FT.textSub} aria-hidden /> Filtres
      </span>
      <label style={lab}>Région<select value={value.region ?? ""} onChange={(e) => set("region", e.target.value)} style={sel}><option value="">Toutes</option>{opt(facets?.regions)}</select></label>
      <label style={lab}>Porteur<select value={value.porteur ?? ""} onChange={(e) => set("porteur", e.target.value)} style={sel}><option value="">Tous</option>{opt(facets?.porteurs)}</select></label>
      <label style={lab}>Catégorie tarifaire<select value={value.tarif ?? ""} onChange={(e) => set("tarif", e.target.value)} style={sel}><option value="">Toutes</option>{opt(facets?.tarifs)}</select></label>
      <label style={lab}>Tension<select value={value.tension ?? ""} onChange={(e) => set("tension", e.target.value)} style={sel}><option value="">Toutes</option><option>BT</option><option>MT</option></select></label>
      <label style={lab}>Période, de
        <select value={from} onChange={(e) => set("from", e.target.value)} style={sel}>{(facets?.months ?? []).map((m) => <option key={m} value={m}>{ml(m)}</option>)}</select>
      </label>
      <label style={lab}>à
        <select value={to} onChange={(e) => set("to", e.target.value)} style={sel}>{(facets?.months ?? []).map((m) => <option key={m} value={m}>{ml(m)}</option>)}</select>
      </label>
      <button type="button" onClick={() => onChange({})} style={{ ...sel, cursor: "pointer", fontWeight: 700, background: FT.slateL, color: FT.textMid }}>Réinitialiser les filtres</button>
    </div>
  );
}
