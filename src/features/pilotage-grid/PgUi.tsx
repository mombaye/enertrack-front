// Éléments d'affichage communs des sections Pilotage Grid — design du module Fuel (23/12/2026), contenu inchangé.
import type { CSSProperties, ReactNode } from "react";
import { FT } from "@/features/fuel-tracking/theme";

export const card: CSSProperties = { background: FT.card, border: `1px solid ${FT.border}`, borderRadius: FT.radius, boxShadow: FT.shadow };

export function Panel({ title, note, children, style }: { title: string; note?: string; children: ReactNode; style?: CSSProperties }) {
  return (
    <section style={{ ...card, padding: "14px 16px", ...style }}>
      <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 800, color: FT.text }}>{title}</h3>
      {note && <p style={{ margin: "4px 0 10px", fontSize: 12, color: FT.textSub }}>{note}</p>}
      {children}
    </section>
  );
}

/** Indicateurs : une carte par chiffre, bordure gauche bleue, libellé en capitales (comme les KPI Fuel). */
export function KpiRow({ items }: { items: Array<[string, string, string]> }) {
  const n = items.length;
  return (
    <div role="group" aria-label="Indicateurs" className="pg-kpis"
      style={{ display: "grid", gridTemplateColumns: `repeat(${n <= 5 ? n : n % 3 === 0 ? 3 : 4}, minmax(0, 1fr))`, gap: 12 }}>
      <style>{"@media (max-width:1100px){.pg-kpis{grid-template-columns:repeat(2,minmax(0,1fr))!important}}@media (max-width:640px){.pg-kpis{grid-template-columns:1fr!important}}"}</style>
      {items.map(([label, value, sub]) => (
        <div key={label} style={{ ...card, padding: "12px 14px", borderLeft: `4px solid ${FT.gold}`, minWidth: 0 }}>
          <div style={{ fontSize: 10.5, fontWeight: 800, color: FT.textSub, textTransform: "uppercase", letterSpacing: ".04em" }}>{label}</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: FT.navy, fontVariantNumeric: "tabular-nums", margin: "4px 0 2px" }}>{value}</div>
          <div style={{ fontSize: 11.5, color: FT.textSub, lineHeight: 1.35 }}>{sub}</div>
        </div>
      ))}
    </div>
  );
}

export function StateBox({ kind, children }: { kind: "loading" | "error" | "empty"; children: ReactNode }) {
  const err = kind === "error";
  return (
    <div role={err ? "alert" : "status"}
      style={{ ...card, padding: 18, color: err ? FT.red : FT.textMid, background: err ? FT.redL : FT.card, fontWeight: err ? 700 : 500, fontSize: 13 }}>
      {children}
    </div>
  );
}

// Tableaux : en-tête bleu nuit (comme les tableaux Fuel), lignes séparées d'un trait fin.
export const th: CSSProperties = { padding: "9px 10px", fontSize: 11, fontWeight: 700, color: "#fff", background: "#1F3864", textAlign: "left",
  borderBottom: "1px solid #8EA9DB", whiteSpace: "nowrap", position: "sticky", top: 0, zIndex: 1 };
export const thn: CSSProperties = { ...th, textAlign: "right" };
export const td: CSSProperties = { padding: "8px 10px", fontSize: 12.5, color: FT.text, borderBottom: `1px solid ${FT.border}`, whiteSpace: "nowrap" };
export const tdn: CSSProperties = { ...td, textAlign: "right", fontVariantNumeric: "tabular-nums" };

export const smallBtn: CSSProperties = { padding: "6px 11px", borderRadius: 8, border: `1px solid ${FT.border}`, background: FT.card, fontSize: 12, fontWeight: 700,
  color: FT.navy, cursor: "pointer" };
