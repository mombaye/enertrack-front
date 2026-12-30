// src/components/Explication.tsx
// Fenêtre « d'où vient ce chiffre ? » des pages GRID, sur le modèle des Suivis Stock du Fuel (StockProjectionAide) :
// valeur affichée, calcul avec les chiffres du site, source des données. Ouverte au clic sur un KPI ou une valeur.
// Un chiffre absent s'explique aussi : son motif est donné, jamais une valeur inventée.
import { createContext, useCallback, useContext, useState, type CSSProperties, type ReactNode } from "react";
import { Modal } from "@/features/fuel-tracking/ui";
import { FT } from "@/features/fuel-tracking/theme";

export type LigneCalcul = { label: string; valeur: string; note?: string; fort?: boolean };
export type Explication = {
  titre: string;
  /** Site et mois, ou période et filtres. */
  contexte?: string;
  valeur: ReactNode;
  bref: string;
  /** Pourquoi la valeur est absente. */
  motif?: string;
  calcul: string;
  /** Le calcul avec les vrais chiffres. */
  lignes?: LigneCalcul[];
  /** Détail lu à l'ouverture (factures, étapes de l'estimation). */
  detail?: ReactNode;
  lecture?: string;
  source: string;
};

export function Bloc({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <div>
      <div style={{ fontSize: 11, fontWeight: 800, color: FT.textSub, letterSpacing: ".04em", textTransform: "uppercase", marginBottom: 3 }}>{titre}</div>
      <div style={{ color: FT.textMid }}>{children}</div>
    </div>
  );
}

export function LignesCalculees({ lignes }: { lignes: LigneCalcul[] }) {
  return (
    <div style={{ border: `1px solid ${FT.border}`, borderRadius: 10, padding: "4px 12px", marginTop: 8 }}>
      {lignes.map((l, i) => (
        <div key={l.label} style={{ display: "flex", justifyContent: "space-between", gap: 14, padding: "5px 0", borderTop: i ? `1px solid ${FT.border}` : undefined, fontWeight: l.fort ? 800 : 500, color: l.fort ? FT.navy : FT.text }}>
          <span>{l.label}{l.note && <span style={{ display: "block", fontSize: 11.5, fontWeight: 500, color: FT.textMid }}>{l.note}</span>}</span>
          <span style={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{l.valeur}</span>
        </div>
      ))}
    </div>
  );
}

export function FenetreExplication({ e, onClose }: { e: Explication; onClose: () => void }) {
  return (
    <Modal title={e.titre} onClose={onClose} maxWidth={560}>
      <div style={{ display: "grid", gap: 12, fontSize: 13.5, color: FT.text, lineHeight: 1.5 }}>
        {e.contexte && <div style={{ fontSize: 12.5, color: FT.textMid, marginTop: -10 }}>{e.contexte}</div>}
        <div style={{ background: FT.blueL, borderRadius: 10, padding: "10px 14px" }}>
          <div style={{ fontSize: 10.5, fontWeight: 800, color: FT.textMid }}>VALEUR AFFICHÉE</div>
          <div style={{ fontSize: 20, fontWeight: 800, color: FT.navy }}>{e.valeur}</div>
          {e.motif && <div style={{ fontSize: 12.5, color: FT.textMid, marginTop: 2 }}>{e.motif}</div>}
        </div>
        <div style={{ fontSize: 14.5 }}>{e.bref}</div>
        <Bloc titre="Comment c'est calculé">{e.calcul}{!!e.lignes?.length && <LignesCalculees lignes={e.lignes} />}{e.detail}</Bloc>
        {e.lecture && <Bloc titre="Comment le lire">{e.lecture}</Bloc>}
        <Bloc titre="D'où viennent les données">{e.source}</Bloc>
      </div>
    </Modal>
  );
}

// ─── Ouvrir la fenêtre depuis n'importe quel KPI ou cellule ─────────────────
type Expliquer = (e: Explication) => void;
const ExplicationCtx = createContext<Expliquer | null>(null);
/** null hors d'un `ExplicationProvider` : la valeur reste alors un simple texte. */
export const useExpliquer = () => useContext(ExplicationCtx);

export function ExplicationProvider({ children }: { children: ReactNode }) {
  const [ouverte, setOuverte] = useState<Explication | null>(null);
  const fermer = useCallback(() => setOuverte(null), []);
  return (
    <ExplicationCtx.Provider value={setOuverte}>
      <style>{".valeur-expl{all:unset;box-sizing:border-box;cursor:pointer}.cellule-expl{cursor:pointer}.valeur-expl.carte:hover,.cellule-expl:hover{background:#DCE8FB!important}.valeur-expl:focus-visible{outline:2px solid #1A56C4;outline-offset:-2px}"}</style>
      {children}
      {ouverte && <FenetreExplication e={ouverte} onClose={fermer} />}
    </ExplicationCtx.Provider>
  );
}

/** Carte cliquable ; `e` n'est construite qu'au clic. */
export function CarteCliquable({ e, children, style }: { e: () => Explication; children: ReactNode; style?: CSSProperties }) {
  const expliquer = useExpliquer();
  if (!expliquer) return <div style={style}>{children}</div>;
  return <button type="button" className="valeur-expl carte" title="Voir la source et le calcul" onClick={() => expliquer(e())} style={{ ...style, display: "flex", flexDirection: "column", alignItems: "stretch", justifyContent: "flex-start" }}>{children}</button>;
}
