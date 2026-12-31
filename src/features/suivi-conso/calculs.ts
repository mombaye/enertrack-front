// src/features/suivi-conso/calculs.ts
// Lignes et règles de calcul de « Suivi Conso », communes à l'écran et aux fenêtres qui expliquent chaque chiffre.

export const MONTHS_FR = ["Jan", "Fév", "Mar", "Avr", "Mai", "Jun", "Jul", "Aoû", "Sep", "Oct", "Nov", "Déc"];

export type TargetStatus = "OK" | "NOK" | "NO_TARGET" | "NO_DATA";
export type TargetSource = "FACTUREE" | "FMS" | "ESTIMATION" | "NONE";
export const LIBELLE_SOURCE: Record<TargetSource, string> = { FACTUREE: "facturée", FMS: "Snowflake", ESTIMATION: "estimée", NONE: "aucune" };

export type ConsoRow = {
  site_id: string;
  site_name: string | null;
  zone: string | null;
  year: number;
  month: number;
  period?: string;
  nb_jours: number | null;

  conso_kwh: string | null;
  conso_facturee_kwh?: string | null;

  fms_grid_kwh: string | null;
  fms_grid_src: string | null;
  fms_acm_kwh: string | null;
  fms_acm_src: string | null;
  /** Jours mesurés du Grid, et valeur ramenée au mois entier parce que des jours manquent. */
  fms_grid_jours?: number | null;
  fms_grid_ramene?: boolean;
  /** Pourquoi l'ACM est « n.d. » (index du compteur revenu en arrière). */
  fms_acm_motif?: string | null;

  solar_kwh: string | null;
  /** Pourquoi le solaire est « n.d. » (supervision absente 25 jours ou plus : le 0 de Snowflake n'est pas une mesure). */
  solar_motif?: string | null;
  solar_target: string | null;
  solar_target_kwh?: string | null;
  unavail_hours: number | null;

  /** Réseau électrique (Snowflake) ; absent : serveur pas encore à jour. */
  grid_etat?: "MESURE" | "HORS_RESEAU" | "ND";
  grid_motif?: string | null;
  grid_dispo_h_jour?: number | null;
  grid_coupures?: number | null;
  grid_coupures_min?: number | null;
  grid_jours_mesures?: number | null;

  conso_estimee_kwh?: string | null;
  source_estimation?: string | null;
  estimation_available?: boolean;
  est_acm_kwh?: string | null;
  est_grid_kwh?: string | null;
  est_histo_kwh?: string | null;
  est_target_kwh?: string | null;
  est_theorique_kwh?: string | null;

  conso_target: string | null;
  typology: string | null;
  load_w: number | null;
  hors_catalogue?: boolean;
  /** « 2026-10 » : load du mois absent, target calculée avec le load de ce mois-là. */
  load_repris_de?: string | null;
  /** D'où vient le load (financial/origineLoad.ts) : provisoire s'il est mesuré, repris ou facturé. */
  load_origine?: string | null;
};

/** « 2026-10 » → « Oct 2026 ». */
export const fmtMois = (p: string) => fmtPeriod(Number(p.slice(0, 4)), Number(p.slice(5, 7)));
export const fmtPeriod = (y: number, m: number) => `${MONTHS_FR[m - 1]} ${y}`;

export const maybeNum = (v: string | number | null | undefined): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const parsed = typeof v === "number" ? v : Number(String(v).replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
};

export const fmtInt = (v: number) => v.toLocaleString("fr-FR", { maximumFractionDigits: 0 });

export const fmtKwh = (v: string | number | null | undefined): string => {
  const value = maybeNum(v);
  if (value === null) return "—";
  return `${value.toLocaleString("fr-FR", { maximumFractionDigits: 0 })} kWh`;
};

export const fmtPct = (v: number | null): string => {
  if (v === null || !Number.isFinite(v)) return "—";
  return `${v > 0 ? "+" : ""}${v.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
};

/** Somme d'une colonne ; null si aucune ligne n'a de valeur (affiché « — », jamais « 0 kWh » : null ≠ 0). */
export function sommeOuNull(rows: ConsoRow[], valeur: (r: ConsoRow) => string | number | null | undefined): number | null {
  let total: number | null = null;
  for (const r of rows) {
    const v = maybeNum(valeur(r));
    if (v !== null) total = (total ?? 0) + v;
  }
  return total;
}

export function deltaPct(actual: string | number | null | undefined, ref: string | number | null | undefined): number | null {
  const a = maybeNum(actual);
  const b = maybeNum(ref);
  if (a === null || b === null || b === 0) return null;
  return (a / b - 1) * 100;
}

export function getReferenceConso(r: ConsoRow): { value: number | null; source: TargetSource } {
  const facturee = maybeNum(r.conso_facturee_kwh ?? r.conso_kwh);
  const fms = maybeNum(r.fms_grid_kwh) ?? maybeNum(r.fms_acm_kwh);
  const estimation = maybeNum(r.conso_estimee_kwh);

  if (facturee !== null && facturee > 0) return { value: facturee, source: "FACTUREE" };
  if (fms !== null && fms > 0) return { value: fms, source: "FMS" };
  if (estimation !== null && estimation > 0) return { value: estimation, source: "ESTIMATION" };
  return { value: null, source: "NONE" };
}

export function getTargetStatus(r: ConsoRow): { status: TargetStatus; source: TargetSource; gapPct: number | null; reference: number | null; target: number | null } {
  const target = maybeNum(r.conso_target);
  const ref = getReferenceConso(r);

  if (target === null || target <= 0) return { status: "NO_TARGET", source: ref.source, gapPct: null, reference: ref.value, target };
  if (ref.value === null) return { status: "NO_DATA", source: ref.source, gapPct: null, reference: null, target };

  const gapPct = (ref.value / target - 1) * 100;
  return { status: ref.value <= target ? "OK" : "NOK", source: ref.source, gapPct, reference: ref.value, target };
}

/** 250 → « 4 h 10 » ; 45 → « 45 min ». */
export function fmtDuree(minutes: number): string {
  const h = Math.floor(minutes / 60), m = Math.round(minutes % 60);
  return h ? `${h.toLocaleString("fr-FR")} h${m ? ` ${String(m).padStart(2, "0")}` : ""}` : `${m} min`;
}
