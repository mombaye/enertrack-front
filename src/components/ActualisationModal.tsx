// Fenêtre « Actualisation des données » : rend visible le rechargement lancé par un bouton Actualiser.
// Le pourcentage est réel : part des lectures de l'écran (requêtes TanStack Query) déjà revenues sur toutes celles lancées
// depuis le clic. Il ne recule jamais et ne vaut 100 % que lorsque plus rien ne charge. Aucune donnée n'est modifiée ici.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import { FT } from "@/features/fuel-tracking/theme";

const STYLE = `
@keyframes et-actu-rayures { from { background-position: 0 0 } to { background-position: 28px 0 } }
.et-actu-barre { background-image: linear-gradient(45deg, rgba(255,255,255,.28) 25%, transparent 25%, transparent 50%, rgba(255,255,255,.28) 50%, rgba(255,255,255,.28) 75%, transparent 75%);
  background-size: 28px 28px; animation: et-actu-rayures .8s linear infinite; }
@media (prefers-reduced-motion: reduce) { .et-actu-barre { animation: none } }`;

/** Délai sans aucune lecture en cours avant de conclure que l'actualisation est finie (lectures lancées en cascade). */
const CALME_MS = 300;
/** Temps d'affichage de « 100 % » avant la fermeture automatique (sans erreur). */
const FERMETURE_MS = 700;

export function useActualisation(titre = "Actualisation des données") {
  const [cle, setCle] = useState(0);   // 0 : fenêtre fermée ; sinon identifiant du lancement
  const lancer = useCallback((fn?: () => void) => {
    setCle(Date.now());
    fn?.();
  }, []);
  const fermer = useCallback(() => setCle(0), []);
  const modal: ReactNode = cle ? <ActualisationModal key={cle} titre={titre} onFermer={fermer} /> : null;
  return { lancer, modal, ouvert: cle !== 0 };
}

export function ActualisationModal({ titre, onFermer }: { titre: string; onFermer: () => void }) {
  const qc = useQueryClient();
  const enCours = useIsFetching();
  const pic = useRef(0);
  const pctMax = useRef(0);
  const [fini, setFini] = useState(false);
  const [erreurs, setErreurs] = useState(0);
  const [secondes, setSecondes] = useState(0);
  const bouton = useRef<HTMLButtonElement>(null);

  pic.current = Math.max(pic.current, enCours);
  const total = pic.current;
  const faits = total - enCours;

  // lectures en échec depuis l'ouverture
  useEffect(() => qc.getQueryCache().subscribe((e) => {
    if (e.type === "updated" && e.action.type === "error") setErreurs((n) => n + 1);
  }), [qc]);

  // fin : plus aucune lecture pendant CALME_MS ; une lecture qui repart rouvre l'attente
  useEffect(() => {
    if (enCours > 0) {
      if (fini) setFini(false);
      return;
    }
    if (fini) return;
    const t = setTimeout(() => setFini(true), CALME_MS);
    return () => clearTimeout(t);
  }, [enCours, fini]);

  // rien n'a eu besoin d'être chargé (période déjà en mémoire) : fermeture immédiate, sans rien afficher
  useEffect(() => {
    if (!fini || erreurs > 0) return;
    const t = setTimeout(onFermer, total === 0 ? 0 : FERMETURE_MS);
    return () => clearTimeout(t);
  }, [fini, erreurs, onFermer, total]);

  useEffect(() => {
    if (fini) return;
    const t = setInterval(() => setSecondes((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [fini]);

  const visible = total > 0 || erreurs > 0;
  useEffect(() => { if (visible) bouton.current?.focus(); }, [visible]);
  useEffect(() => {
    const echap = (e: KeyboardEvent) => { if (e.key === "Escape") onFermer(); };
    window.addEventListener("keydown", echap);
    return () => window.removeEventListener("keydown", echap);
  }, [onFermer]);

  const brut = fini ? 100 : total > 0 ? Math.min(99, Math.floor((100 * faits) / total)) : 0;
  pctMax.current = Math.max(pctMax.current, brut);
  const pct = pctMax.current;
  const message = fini
    ? erreurs > 0 ? `Actualisation terminée : ${erreurs} lecture(s) en échec. Les blocs concernés affichent leur erreur.` : "Données à jour."
    : total > 0 ? `${faits} bloc(s) chargé(s) sur ${total}` : "Lancement…";

  if (!visible) return null;
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(8,26,61,.38)", display: "grid", placeItems: "center", padding: 16 }}>
      <style>{STYLE}</style>
      <div role="dialog" aria-modal="true" aria-labelledby="et-actu-titre"
        style={{ width: "min(400px, 100%)", background: FT.card, borderRadius: 14, padding: "18px 20px", boxShadow: "0 18px 50px rgba(8,26,61,.28)", display: "grid", gap: 12 }}>
        <div id="et-actu-titre" style={{ fontSize: 15, fontWeight: 800, color: FT.navy }}>{titre}</div>
        <div role="progressbar" aria-label="Avancement de l'actualisation" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}
          style={{ height: 12, borderRadius: 12, background: "rgba(15,23,42,.08)", overflow: "hidden" }}>
          <div className={fini ? undefined : "et-actu-barre"}
            style={{ width: `${Math.max(pct, fini ? 100 : 4)}%`, height: "100%", borderRadius: 12, transition: "width .35s ease",
                     backgroundColor: fini && erreurs > 0 ? FT.orange : fini ? FT.green : FT.navy }} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
          <span style={{ fontSize: 24, fontWeight: 800, color: FT.navy, fontVariantNumeric: "tabular-nums" }}>{pct} %</span>
          {!fini && <span style={{ fontSize: 12, color: FT.textSub, fontVariantNumeric: "tabular-nums" }}>{secondes} s</span>}
        </div>
        <div role="status" aria-live="polite" style={{ fontSize: 12.5, color: fini && erreurs > 0 ? FT.red : FT.textMid }}>{message}</div>
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button ref={bouton} type="button" onClick={onFermer}
            style={{ height: 32, padding: "0 14px", borderRadius: 9, border: `1px solid ${FT.borderStrong}`, background: FT.card, color: FT.text, fontWeight: 700, fontSize: 12.5, cursor: "pointer" }}>
            {fini ? "Fermer" : "Masquer (le chargement continue)"}
          </button>
        </div>
      </div>
    </div>
  );
}
