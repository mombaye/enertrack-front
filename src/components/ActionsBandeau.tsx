// src/components/ActionsBandeau.tsx
// Emplacement d'actions dans le bandeau d'une page fusionnée (layouts/fusions.tsx) : la page garde son état (période…)
// et l'affiche dans le bandeau, à gauche des onglets. Sans bandeau à l'écran, les actions restent à leur place dans la page.
import { forwardRef, useLayoutEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { FT } from "@/features/fuel-tracking/theme";

const ID = "actions-bandeau";

export function EmplacementActions() {
  return <div id={ID} style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }} />;
}

export function ActionsBandeau({ children }: { children: ReactNode }) {
  const [cible, setCible] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => setCible(document.getElementById(ID)), []);
  return cible ? createPortal(children, cible) : <>{children}</>;
}

/** Bouton posé sur un bandeau bleu : blanc, texte marine, comme sur les écrans Fuel. */
export const BoutonBandeau = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement>>(({ style, children, ...props }, ref) => (
  <button ref={ref} type="button" {...props}
    style={{ height: 36, padding: "0 10px", borderRadius: 10, border: "none", background: "#fff", color: FT.navy, fontFamily: "inherit", fontWeight: 800, fontSize: 12.5, whiteSpace: "nowrap",
             display: "inline-flex", alignItems: "center", gap: 6, cursor: props.disabled ? "not-allowed" : "pointer", opacity: props.disabled ? 0.6 : 1, ...style }}>
    {children}
  </button>
));
BoutonBandeau.displayName = "BoutonBandeau";
