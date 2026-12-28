// En-tête commun des pages GRID et Administration, au design du module Fuel : bandeau dégradé « ESCO SN · … ».
// Dans une page fusionnée (barre d'onglets déjà bleue), il devient une bande blanche compacte : pas deux bandeaux l'un sur l'autre.
import type { CSSProperties, ReactNode } from "react";
import { FT } from "@/features/fuel-tracking/theme";
import { fusionDe } from "@/layouts/fusions";

const base: CSSProperties = { display: "inline-flex", alignItems: "center", gap: 7, height: 36, padding: "0 14px", borderRadius: 9, fontSize: 12.5, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap" };
/** Boutons du bandeau bleu : contour blanc ; blanc plein pour l'action principale. */
export const btnEntete: CSSProperties = { ...base, border: "1px solid rgba(255,255,255,.45)", background: "transparent", color: "#fff" };
export const btnEntetePlein: CSSProperties = { ...base, border: "none", background: "#fff", color: FT.navy };
/** Boutons sur fond blanc. */
export const btnContour: CSSProperties = { ...base, height: 34, border: `1px solid ${FT.navy}`, background: "#fff", color: FT.navy };
export const btnPlein: CSSProperties = { ...base, height: 34, border: "none", background: FT.navy, color: "#fff" };
export const champEntete: CSSProperties = { height: 36, borderRadius: 9, border: "none", padding: "0 10px", fontSize: 12.5, fontWeight: 700, color: FT.text, background: "#fff" };

export function EnTetePage({ titre, sousTitre, children, bas, style }: { titre: string; sousTitre?: ReactNode; children?: ReactNode; bas?: ReactNode; style?: CSSProperties }) {
  // Lecture directe de l'adresse : le composant sert aussi dans des pages testées sans routeur.
  const compact = !!fusionDe(window.location.pathname);
  return (
    <header style={{ ...(compact
      ? { background: FT.card, border: `1px solid ${FT.border}`, boxShadow: FT.shadow, color: FT.text, padding: "10px 14px" }
      : { background: FT.headerGrad, color: FT.textOnDark, padding: "16px 20px" }), borderRadius: FT.radius, ...style }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
        <div style={{ flex: "1 1 320px", minWidth: 0 }}>
          {compact
            ? <h2 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: FT.text }}>{titre}</h2>
            : <h1 style={{ margin: 0, fontSize: 19, fontWeight: 800, letterSpacing: "-.01em", color: "#fff" }}>ESCO SN · {titre}</h1>}
          {sousTitre && <div style={{ fontSize: 12.5, color: compact ? FT.textMid : FT.textOnDarkSub, marginTop: 4 }}>{sousTitre}</div>}
        </div>
        {children && <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>{children}</div>}
      </div>
      {bas}
    </header>
  );
}
