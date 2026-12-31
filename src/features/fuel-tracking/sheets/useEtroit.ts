// src/features/fuel-tracking/sheets/useEtroit.ts
import { useEffect, useState } from "react";

/** Vrai sous `px` pixels de large (F15 : cartes à la place du tableau). Suit la fenêtre et la rotation du téléphone. */
export function useEtroit(px = 700): boolean {
  const media = () => (typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(`(max-width: ${px - 0.02}px)`) : null);
  const [etroit, setEtroit] = useState(() => media()?.matches ?? false);
  useEffect(() => {
    const m = media();
    if (!m) return;
    const suivre = () => setEtroit(m.matches);
    suivre();
    m.addEventListener("change", suivre);
    return () => m.removeEventListener("change", suivre);
  }, [px]); // eslint-disable-line react-hooks/exhaustive-deps
  return etroit;
}
