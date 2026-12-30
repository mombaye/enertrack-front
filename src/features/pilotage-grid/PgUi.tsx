// Éléments d'affichage communs des sections Pilotage Grid — design du module Fuel (23/12/2026), contenu inchangé.
import type { CSSProperties, ReactNode } from "react";
import { FT } from "@/features/fuel-tracking/theme";
import { CarteKpi, GrilleKpi } from "../../components/CarteKpi";

export const card: CSSProperties = { background: FT.card, border: `1px solid ${FT.border}`, borderRadius: FT.radius, boxShadow: FT.shadow };

export function Panel({ title, note, children, style }: { title: string; note?: string; children: ReactNode; style?: CSSProperties }) {
  return (
    <section style={{ ...card, padding: "14px 16px", minWidth: 0, ...style }}>
      <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 800, color: FT.text }}>{title}</h3>
      {note && <p style={{ margin: "4px 0 10px", fontSize: 12, color: FT.textSub }}>{note}</p>}
      {children}
    </section>
  );
}

/** Indicateurs : une carte par chiffre, bordure gauche bleue, libellé en capitales (comme les KPI Fuel). */
export function KpiRow({ items, expliquer }: { items: Array<[string, string, string]>; expliquer?: (i: number, valeur: string) => void }) {
  return <GrilleKpi nb={items.length}>{items.map(([label, value, sub], i) => <CarteKpi key={label} label={label} valeur={value} sous={sub} onExpliquer={expliquer ? () => expliquer(i, value) : undefined} />)}</GrilleKpi>;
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

/** Classe « pg-action » : la dernière colonne (bouton) reste visible quand le tableau défile vers la droite. */
export const STYLE_ACTION = ".pg-action td:last-child:not([colspan]),.pg-action th:last-child{position:sticky;right:0;box-shadow:-1px 0 0 rgba(15,23,42,.12)}.pg-action td:last-child:not([colspan]){background:#fff}.pg-action th:last-child{z-index:2!important}";

export const smallBtn: CSSProperties = { padding: "6px 11px", borderRadius: 8, border: `1px solid ${FT.border}`, background: FT.card, fontSize: 12, fontWeight: 700,
  color: FT.navy, cursor: "pointer" };
