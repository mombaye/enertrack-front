// src/features/fuel-tracking/periodePartagee.ts
// Période choisie, commune à toutes les pages Suivi Carburant (29/12/2026) : le mois choisi dans une page reste choisi dans les autres,
// et après un rechargement, tant que l'onglet du navigateur est ouvert. Sans choix : le mois en cours.
import { useMemo, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { getConsommationsPeriodes } from "@/services/fuelTracking";

export type Periode = { debut: string; fin: string };

const CLE = "fuel-periode-choisie";
const FORME = /^(\d{4}-\d{2}-\d{2})\|(\d{4}-\d{2}-\d{2})$/;
const abonnes = new Set<() => void>();
let memoire: string | null = null;   // navigateur qui refuse sessionStorage : le choix tient jusqu'au rechargement

function lire(): string | null {
  try { return sessionStorage.getItem(CLE); } catch { return memoire; }
}

export function choisirPeriode(p: Periode) {
  const v = `${p.debut}|${p.fin}`;
  if (!FORME.test(v)) return;   // date en cours de saisie ; une fin avant le début est signalée par la page, comme avant
  memoire = v;
  try { sessionStorage.setItem(CLE, v); } catch { /* gardé en mémoire */ }
  abonnes.forEach((f) => f());
}

/** Mois « AAAA-MM » → du premier au dernier jour. */
export function moisEntier(mois: string): Periode {
  const [a, m] = mois.split("-").map(Number);
  return { debut: `${mois}-01`, fin: `${mois}-${String(new Date(a, m, 0).getDate()).padStart(2, "0")}` };
}

export function moisCourant(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

const abonner = (f: () => void) => { abonnes.add(f); return () => { abonnes.delete(f); }; };

/** Période choisie par l'utilisateur, ou null tant qu'il n'a rien choisi. */
export function usePeriodeChoisie(): Periode | null {
  const v = useSyncExternalStore(abonner, lire);
  return useMemo(() => { const m = FORME.exec(v ?? ""); return m ? { debut: m[1], fin: m[2] } : null; }, [v]);
}

/** Pages réglées sur un mois : le mois choisi (celui de la fin, pour une période libre), sinon le mois en cours. */
export function useMoisPartage(): [string, (mois: string) => void] {
  const choix = usePeriodeChoisie();
  return [choix?.fin.slice(0, 7) ?? moisCourant(), (mois) => choisirPeriode(moisEntier(mois))];
}

/** Pages de bilan : la période choisie, sinon celle du serveur (le mois en cours, ou le mois précédent tant que le mois en cours ne peut pas
 * encore être calculé). `prete` = false pendant la lecture de cette période : rien n'est demandé pour un mauvais mois. */
export function usePeriodeBilan(): { periode: Periode; prete: boolean } {
  const choix = usePeriodeChoisie();
  const q = useQuery({ queryKey: ["conso-periods"], queryFn: getConsommationsPeriodes, staleTime: 60_000, enabled: !choix });
  return { periode: choix ?? q.data?.defaut ?? moisEntier(moisCourant()), prete: !!choix || !q.isLoading };
}
