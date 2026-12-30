// src/components/CarteKpi.tsx
// Carte d'indicateur unique des pages GRID, reprise de « Suivi Conso Fuel » (/modules/suivi-carburant/consommations) :
// carte blanche, libellé gris, grand chiffre, une ligne d'explication. Ni icône ni barre décorative ;
// la couleur du chiffre ne sert qu'à signaler (perte, gain, alerte).
import { Children, type CSSProperties, type ReactNode } from "react";
import { HelpCircle } from "lucide-react";
import { FT } from "@/features/fuel-tracking/theme";

const ABSENT = /^(n\.d\.|—|–|-|…|non disponible)/;
const ZERO = /^0(\D|$)(?![.,]?\d)/;

export type CarteKpiProps = {
  label: string;
  valeur: ReactNode;
  sous?: ReactNode;
  /** Couleur porteuse de sens (perte, gain, alerte) ; ignorée si la valeur est absente ou nulle. */
  ton?: string;
  aide?: string;
  tendance?: ReactNode;
  onClick?: () => void;
  /** Ouvre la source et le calcul du chiffre (voir Explication.tsx) : l'icône « ? » le signale, sans flèche. */
  onExpliquer?: () => void;
  /** Carte servant de filtre : état enfoncé. */
  actif?: boolean;
  /** Carte basse, pour une rangée unique au-dessus d'un tableau. */
  compact?: boolean;
};

export function CarteKpi({ label, valeur, sous, ton, aide, tendance, onClick: ouvrir, onExpliquer, actif, compact }: CarteKpiProps) {
  const onClick = ouvrir ?? onExpliquer;
  const texte = typeof valeur === "string" || typeof valeur === "number" ? String(valeur) : null;
  const absent = texte !== null && ABSENT.test(texte);
  const couleur = absent ? FT.textSub : texte !== null && ZERO.test(texte) ? FT.navy : ton ?? FT.navy;
  // Le chiffre s'adapte à la largeur de la carte : jamais coupé, jamais sur deux lignes.
  const taille = `clamp(17px, ${(160 / Math.max(texte?.length ?? 6, 5)).toFixed(1)}cqw, ${compact ? 22 : 34}px)`;
  const style: CSSProperties = { containerType: "inline-size", display: "block", width: "100%", minWidth: 0, boxSizing: "border-box", textAlign: "left", font: "inherit",
    border: `1px solid ${actif ? "#1A56C4" : FT.border}`, background: FT.card, borderRadius: FT.radius, boxShadow: actif ? "0 0 0 2px #BFD4F8" : FT.shadow, padding: compact ? "10px 12px" : "18px 20px", cursor: onClick ? "pointer" : undefined };
  const corps = (
    <>
      <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5, fontWeight: 800, color: FT.textSub, letterSpacing: ".04em", textTransform: "uppercase", lineHeight: 1.3 }}>
        <span>{label}</span>
        {aide && <span title={aide} aria-label={aide} role="img" style={{ display: "inline-flex", cursor: "help", flexShrink: 0 }}><HelpCircle size={13} aria-hidden /></span>}
        {!aide && onExpliquer && <HelpCircle size={13} aria-hidden style={{ flexShrink: 0 }} />}
      </span>
      <span style={{ display: "block", fontSize: taille, fontWeight: 800, color: couleur, margin: compact ? "3px 0 1px" : "8px 0 4px", lineHeight: 1.2, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{valeur}</span>
      {(sous || tendance) && <span style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", fontSize: compact ? 12 : 12.5, color: FT.textMid, lineHeight: 1.4 }}>{sous && <span>{sous}{ouvrir && actif === undefined ? " →" : ""}</span>}{tendance}</span>}
    </>
  );
  // Un bouton centre son contenu en hauteur : en colonne, les libellés restent alignés d'une carte à l'autre.
  if (onClick) Object.assign(style, { display: "flex", flexDirection: "column", justifyContent: "flex-start" });
  return onClick ? <button type="button" className="carte-kpi" aria-pressed={actif} title={!ouvrir ? "Voir la source et le calcul" : undefined} onClick={onClick} style={style}>{corps}</button> : <div className="carte-kpi" style={style}>{corps}</div>;
}

/** Grille régulière : lignes complètes autant que possible, 2 colonnes sur écran moyen, 1 sur mobile.
 *  `surUneLigne` : toutes les cartes côte à côte, puis 3 et 2 colonnes quand la place manque. */
export function GrilleKpi({ children, nb, label = "Indicateurs", style, surUneLigne }: { children: ReactNode; nb?: number; label?: string; style?: CSSProperties; surUneLigne?: boolean }) {
  const n = nb ?? Children.toArray(children).length;
  const cols = surUneLigne || n <= 5 ? Math.max(n, 1) : n % 3 === 0 && n < 12 ? 3 : 4;
  return (
    <div role="group" aria-label={label} className={surUneLigne ? "grille-kpi-ligne" : "grille-kpi"} style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: surUneLigne ? 10 : 12, ...style }}>
      {surUneLigne && <style>{"@media (max-width:1100px){.grille-kpi-ligne{grid-template-columns:repeat(3,minmax(0,1fr))!important}}@media (max-width:640px){.grille-kpi-ligne{grid-template-columns:repeat(2,minmax(0,1fr))!important}}"}</style>}
      <style>{"@media (max-width:1100px){.grille-kpi{grid-template-columns:repeat(2,minmax(0,1fr))!important}}@media (max-width:640px){.grille-kpi{grid-template-columns:1fr!important}}.carte-kpi{transition:border-color .15s}button.carte-kpi:hover{border-color:#94A3B8!important}button.carte-kpi:focus-visible{outline:2px solid #1A56C4;outline-offset:2px}"}</style>
      {children}
    </div>
  );
}
