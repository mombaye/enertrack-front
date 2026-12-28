// src/features/grid-v11/ui.tsx
// Petits éléments d'interface partagés par les écrans du dossier Améliorations GRID v1.1.
import type { CSSProperties, ReactNode } from "react";

export const card: CSSProperties = { background: "#fff", border: "1px solid rgba(30,58,138,.10)", borderRadius: 12, padding: 16 };
export const th: CSSProperties = { padding: "9px 12px", textAlign: "left", fontSize: 10.5, fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: ".06em" };
export const td: CSSProperties = { padding: "8px 12px", fontSize: 12, borderBottom: "1px solid rgba(30,58,138,.05)", verticalAlign: "top" };
export const select: CSSProperties = { padding: "6px 10px", borderRadius: 8, border: "1px solid rgba(30,58,138,.2)", fontSize: 12.5 };

const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
export const moisLabel = (y?: number | null, m?: number | null) => (y && m ? `${MOIS[m - 1]} ${y}` : "—");
/** Taux 0–1 en pourcentage ; « — » si non calculable (jamais 0 %). */
export const pct = (v: number | null | undefined, signe = false) =>
  v == null ? "—" : `${signe && v > 0 ? "+" : ""}${(v * 100).toFixed(1)} %`;

export const Info = ({ children }: { children: ReactNode }) => (
  <div style={{ padding: 24, textAlign: "center", color: "#94a3b8", fontSize: 13 }}>{children}</div>
);

export const Erreur = ({ children }: { children: ReactNode }) => (
  <div role="alert" style={{ ...card, color: "#dc2626" }}>{children}</div>
);

export function Kpi({ label, value, color = "#0f172a" }: { label: string; value: ReactNode; color?: string }) {
  return (
    <div style={{ minWidth: 110 }}>
      <div style={{ fontSize: 11, color: "#64748b", fontWeight: 800, textTransform: "uppercase", letterSpacing: ".04em" }}>{label}</div>
      <div style={{ fontSize: 26, fontWeight: 800, color, lineHeight: 1.25, fontVariantNumeric: "tabular-nums" }}>{value}</div>
    </div>
  );
}

/** Liste d'une réponse API, qu'elle soit un tableau ou paginée ({ count, results }) ; sinon liste vide. */
export function asList<T>(d: unknown): T[] {
  if (Array.isArray(d)) return d as T[];
  const r = (d as { results?: unknown } | null | undefined)?.results;
  return Array.isArray(r) ? (r as T[]) : [];
}
