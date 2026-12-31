// src/components/ActionsBandeau.tsx
// Emplacement d'actions dans le bandeau d'une page fusionnée (layouts/fusions.tsx) : la page garde son état (période…)
// et l'affiche dans le bandeau, à droite du titre. Sans bandeau à l'écran, les actions restent à leur place dans la page.
// Même principe pour les parties d'une page (`OngletsBandeau`) : deuxième ligne du bandeau, comme les vues de Suivi Conso Fuel.
import { forwardRef, useLayoutEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { FT } from "@/features/fuel-tracking/theme";

const ID = "actions-bandeau", ID_ONGLETS = "onglets-bandeau";

/** Élément du bandeau où poser le contenu (null : pas de bandeau à l'écran). */
function useEmplacement(id: string) {
  const [cible, setCible] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => setCible(document.getElementById(id)), [id]);
  return cible;
}

export function EmplacementActions() {
  return <div id={ID} style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }} />;
}

export function ActionsBandeau({ children }: { children: ReactNode }) {
  const cible = useEmplacement(ID);
  return cible ? createPortal(children, cible) : <>{children}</>;
}

/** Deuxième ligne du bandeau, à droite des onglets de la page fusionnée : vide tant que la page n'y pose pas ses parties. */
export function EmplacementOnglets() {
  return <div id={ID_ONGLETS} style={{ flex: "1 1 320px", minWidth: 0 }} />;
}

/** Parties de la page, dans le bandeau bleu : même présentation que les vues de Suivi Conso Fuel. Troisième valeur d'un onglet : début du nom,
 *  seul affiché sous 1 760 px pour que tout tienne sur la ligne des onglets ; le nom complet reste au survol et pour les lecteurs d'écran. */
export function OngletsBandeau<K extends string>({ label, onglets, actif, onChoisir, inactif }: {
  label: string; onglets: ReadonlyArray<readonly [K, string, string?]>; actif: K; onChoisir: (k: K) => void; inactif?: string;
}) {
  const cible = useEmplacement(ID_ONGLETS);
  const serre = onglets.length > 7;      // huit parties : resserrées pour tenir à côté des onglets, sur une ligne, à 1440 px
  const nav = (
    <nav aria-label={label} style={{ display: "flex", flexWrap: "wrap", gap: serre ? 0 : 2, ...(cible
      ? { borderLeft: "1px solid rgba(255,255,255,.2)", paddingLeft: 6 } : { justifyContent: "center", background: FT.headerGrad, borderRadius: FT.radius }) }}>
      <style>{"@media (max-width:1759px){.onglet-suite{display:none}}"}</style>
      {onglets.map(([k, lib, court]) => (
        <button key={k} type="button" aria-label={lib} aria-current={actif === k ? "page" : undefined} disabled={!!inactif} title={inactif ?? (court ? lib : undefined)} onClick={() => onChoisir(k)}
          style={{ padding: serre ? "10px clamp(4px, calc(3.2vw - 38.5px), 11px)" : "10px clamp(7px, calc(2vw - 18px), 11px)", border: "none", background: "none", fontFamily: "inherit", fontSize: serre ? "clamp(12px, .87vw, 13.5px)" : "clamp(12.5px, .95vw, 13.5px)", fontWeight: 700, whiteSpace: "nowrap", cursor: inactif ? "not-allowed" : "pointer",
                   color: actif === k ? "#fff" : FT.textOnDarkSub, borderBottom: `3px solid ${actif === k ? "#fff" : "transparent"}`, opacity: inactif ? 0.6 : 1 }}>
          {court ? <>{court}<span className="onglet-suite">{lib.slice(court.length)}</span></> : lib}
        </button>
      ))}
    </nav>
  );
  return cible ? createPortal(nav, cible) : nav;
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
