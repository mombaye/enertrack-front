// Bascule globale GRID / Fuel (MVP0 Pilotage ESCO, 21/12/2026) : met au premier plan le pilotage GRID ou Fuel.
// Mémorisée par utilisateur sur ce navigateur ; « Tout » = vue complète (défaut). Placée dans l'en-tête de la page
// Pilotage ESCO seulement (21/12/2026 : pas de bandeau sur les autres pages, menu inchangé) ; elle filtre les blocs de cette page.
import { useSyncExternalStore } from "react";
import { Fuel, Layers, Zap } from "lucide-react";

export type Focus = "TOUT" | "GRID" | "FUEL";
const CLE = "enertrack:focus-pilotage";
const abonnes = new Set<() => void>();

function lire(): Focus {
  try {
    const v = localStorage.getItem(CLE);
    return v === "GRID" || v === "FUEL" ? v : "TOUT";
  } catch { return "TOUT"; }
}

export function definirFocus(f: Focus) {
  try { localStorage.setItem(CLE, f); } catch { /* stockage indisponible */ }
  abonnes.forEach((a) => a());
}

export function useFocus(): Focus {
  return useSyncExternalStore((a) => { abonnes.add(a); return () => abonnes.delete(a); }, lire, () => "TOUT");
}

const OPTIONS: { v: Focus; label: string; icon: React.ReactNode; couleur: string }[] = [
  { v: "TOUT", label: "Tout", icon: <Layers size={14} />, couleur: "#003c71" },
  { v: "GRID", label: "GRID", icon: <Zap size={14} />, couleur: "#0284c7" },
  { v: "FUEL", label: "Fuel", icon: <Fuel size={14} />, couleur: "#d97706" },
];

export function BasculeFocus() {
  const focus = useFocus();
  return (
    <div role="radiogroup" aria-label="Focus du pilotage" className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
      <span className="px-2 text-xs font-medium text-slate-500">Focus</span>
      {OPTIONS.map((o) => {
        const actif = focus === o.v;
        return (
          <button key={o.v} type="button" role="radio" aria-checked={actif} onClick={() => definirFocus(o.v)}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1"
            style={actif ? { background: o.couleur, color: "#fff" } : { color: "#475569" }}>
            {o.icon}{o.label}
          </button>
        );
      })}
    </div>
  );
}
