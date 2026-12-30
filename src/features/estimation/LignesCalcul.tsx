// src/features/estimation/LignesCalcul.tsx
// Étapes du calcul d'un site (coche, croix ou flèche) : fiche de calcul de l'Estimation et fenêtre d'explication du Suivi Conso.
import { ArrowRight, CheckCircle2, XCircle } from "lucide-react";
import type { Ligne } from "@/features/estimation/calculTexte";

function Gras({ t }: { t: string }) {
  return <>{t.split("**").map((p, i) => (i % 2 ? <b key={i}>{p}</b> : <span key={i}>{p}</span>))}</>;
}

export function LignesCalcul({ lignes }: { lignes: Ligne[] }) {
  return (
    <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 6 }}>
      {lignes.map((l, i) => (
        <div key={i} style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 12.5, color: "#0f172a", lineHeight: 1.5 }}>
          <span style={{ marginTop: 2, flexShrink: 0 }}>
            {l.ok === true ? <CheckCircle2 size={14} color="#059669" /> : l.ok === false ? <XCircle size={14} color="#dc2626" /> : <ArrowRight size={14} color="#7c3aed" />}
          </span>
          <span><Gras t={l.texte} /></span>
        </div>
      ))}
    </div>
  );
}
