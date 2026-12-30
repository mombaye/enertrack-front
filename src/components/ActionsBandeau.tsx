// src/components/ActionsBandeau.tsx
// Emplacement d'actions dans le bandeau d'une page fusionnée (layouts/fusions.tsx) : la page garde son état (période…)
// et l'affiche dans le bandeau, à gauche des onglets. Sans bandeau à l'écran, les actions restent à leur place dans la page.
import { useLayoutEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

const ID = "actions-bandeau";

export function EmplacementActions() {
  return <div id={ID} style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }} />;
}

export function ActionsBandeau({ children }: { children: ReactNode }) {
  const [cible, setCible] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => setCible(document.getElementById(ID)), []);
  return cible ? createPortal(children, cible) : <>{children}</>;
}
