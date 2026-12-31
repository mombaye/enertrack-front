// src/features/financial/services.ts
import { api } from "@/services/api";
import { SonatelBillingStats } from "../sonatelBilling/api";

// ─── Period params helper ─────────────────────────────────────────────────────
// Toutes les fonctions acceptent les deux syntaxes :
//   • Mono-année (rétrocompat) : { year, month_start, month_end }
//   • Cross-year  (nouveau)    : { year_start, month_start, year_end, month_end }

export type PeriodParams = {
  year?:        number;
  month?:       number;
  month_start?: number;
  month_end?:   number;
  year_start?:  number;
  year_end?:    number;
};

// ─── Types ────────────────────────────────────────────────────────────────────

export interface LoadsPage {
  count:     number;
  page:      number;
  page_size: number;
  pages:     number;
  results:   SiteMonthlyLoad[];
}

export interface FinancialEvaluation {
  id:                  number;
  site_id:             string;
  site_name:           string;
  zone:                string | null;
  year:                number;
  month:               number;
  load_w:              number | null;
  /** D'où vient le load (origineLoad.ts) ; absent sur les lignes d'avant le 30/12/2026. */
  load_origine?:       string | null;
  load_mois?:          string | null;
  typology:            string | null;
  configuration:       string | null;
  redevance:           string | null;
  /** Redevance facturée par Aktivco, ramenée au mois entier, et écart (EnerTrack − facturée). */
  redevance_facturee?: string | null;
  ecart_redevance?:    string | null;
  redevance_facturee_recalculee?: boolean;
  ecart_cause?:        CauseEcart | null;
  facture_aktivco?:    string | null;
  montant_htva:        string | null;
  marge:               string | null;
  marge_statut:        "OK" | "NOK" | null;
  hors_catalogue:      boolean;
  fee_rule_load_w:     number | null;
  periode_courte:      boolean;
  nb_jours_factures:   number | null;
  recurrence_mois_nok: number;
  recurrence_type:     "light" | "critique" | null;

  calculation_source:
    | "PAID_INVOICE"
    | "RAW_UNPAID_INVOICE"
    | "ESTIMATION_ONLY"
    | "NO_DATA";

  is_provisional: boolean;
  calculation_warning: string | null;

  montant_base_calcul: string | null;
  montant_factures_payees: string | null;
  montant_factures_brutes: string | null;
  montant_factures_non_payees: string | null;
  montant_estime: string | null;

  marge_facture_brute: string | null;
  marge_estimee: string | null;

  paid_invoice_count: number;
  unpaid_invoice_count: number;
  raw_invoice_count: number;

  has_invoice_for_month: boolean;
  has_unpaid_invoice: boolean;
  estimation_source: string | null;
}

export interface EvaluationsPage {
  count:     number;
  page:      number;
  page_size: number;
  pages:     number;
  results:   FinancialEvaluation[];
}

export interface EvaluateResult {
  message:        string;
  processed:      number;
  ok:             number;
  nok:            number;
  no_load:        number;
  no_fee_rule:    number;
  no_invoice:     number;
  hors_catalogue: number;
  periode_courte: number;
}

export interface FeeRuleImportResult {
  message:       string;
  total_parsed:  number;
  created:       number;
  updated:       number;
  skipped:       number;
  errors_sample: { record: string; error: string }[];
}

export interface LoadImportResult {
  message:       string;
  created:       number;
  updated:       number;
  skipped:       number;
  errors_sample: { row: number; error: string }[];
}

// ── Dashboard types ───────────────────────────────────────────────────────────

export interface FacturesRedevancesPeriod {
  period:           string;  // "2026-01"
  total_redevance:  string;
  total_facture:    string;
  total_marge:      string;
  sites_ok:         number;
  sites_nok:        number;
}

export interface SiteMargeRow {
  site_id:       string;
  site_name:     string;
  marge_moyenne: string;
  nb_mois:       number;
  nb_nok:        number;
}

export interface SiteRecurrentRow {
  site_id:        string;
  site_name:      string;
  recurrence_type:"light" | "critique";
  mois_nok:       number;
  marge_moyenne:  string;
}

export interface EvaluationStats {
  total_redevance: string;
  total_facture:   string;
  total_marge:     string;
  count_ok:        number;
  count_nok:       number;
  count_pc:        number;   // période courte
  count_hc:        number;   // hors catalogue
  count_total:     number;
  /** Redevance des sites dont le coût du mois n'est pas connu : dans le total des redevances, pas dans la marge. */
  redevance_sans_cout?: string;
  count_sans_cout?:     number;
}

// ─── Analytics Types ──────────────────────────────────────────────────────────

export interface AnalyticsSummary {
  periode:               string;
  total_redevance:       string;
  total_facture:         string;
  total_marge:           string;
  marge_negative_totale: string;
  marge_positive_totale: string;
  avg_marge:             string;
  count_total:           number;
  count_ok:              number;
  count_nok:             number;
  taux_ok_pct:           number;
  taux_nok_pct:          number;
  count_hc:              number;
  count_pc:              number;
  count_no_load:         number;
  count_no_rule:         number;
  count_light:           number;
  count_critique:        number;
}

export interface CauseDetail {
  sites_count:        number;
  montant_facteur:    string;
  contribution_ecart: string;
  pct_ecart:          number;
}

export interface AnalyticsDecomposition {
  total_ecart_negatif: string;
  causes: {
    cosphi:               CauseDetail;
    depassement_puissance:CauseDetail;
    hors_catalogue:       CauseDetail;
    load_manquant:        CauseDetail;
    regle_manquante:      CauseDetail;
    autres:               CauseDetail;
  };
}

export interface EvolutionMonth {
  period:           string;
  month:            number;
  total_redevance:  string;
  total_facture:    string;
  total_marge:      string;
  avg_marge:        string;
  count_ok:         number;
  count_nok:        number;
  count_hc:         number;
  taux_nok_pct:     number;
}

export interface TopSiteNOK {
  site_id:           string;
  site_name:         string;
  zone:              string | null;
  marge_totale:      string;
  marge_moyenne:     string;
  nb_mois_nok:       number;
  nb_hors_catalogue: number;
  montant_cosphi:    string;
  montant_penalite:  string;
}

export interface ImpactFacteur {
  key:    string;
  label:  string;
  montant:string;
  pct:    number;
  color:  string;
}

export interface AnalyticsImpact {
  total_ht: string;
  facteurs: ImpactFacteur[];
}

export interface Recommandation {
  priorite:         "CRITIQUE" | "HAUTE" | "MOYENNE" | "BASSE";
  categorie:        string;
  titre:            string;
  description:      string;
  action:           string;
  impact_potentiel: string;
}

export interface AnalyticsFullReport {
  summary:         AnalyticsSummary;
  decomposition:   AnalyticsDecomposition;
  evolution:       EvolutionMonth[];
  top_sites:       TopSiteNOK[];
  impact:          AnalyticsImpact;
  recommandations: Recommandation[];
}

// ─── Evaluation Detail ────────────────────────────────────────────────────────

export interface EvaluationDetailDiagnostic {
  type:     string;
  severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  message:  string;
  detail:   string;
}

export interface EvaluationDetail {
  site: {
    site_id:         string;
    name:            string | null;
    zone:            string | null;
    typology:        string | null;
    configuration:   string | null;
    grid_fee:        boolean | null;
    invoice_payment: string | null;
  };
  period: {
    year:        number;
    month_start: number;
    month_end:   number;
  };
  contract_id: string | null;
  current: {
    period:            string;
    typology:          string | null;
    configuration:     string | null;
    load_w:            number | null;
    redevance:         string | null;
    montant_htva:      string | null;
    marge:             string | null;
    marge_statut:      "OK" | "NOK" | null;
    hors_catalogue:    boolean;
    recurrence_type:   "light" | "critique" | null;
    recurrence_mois:   number;
    periode_courte:    boolean;
    nb_jours_factures: number | null;
  } | null;
  summary: {
    total_marge:            string;
    count_ok:               number;
    count_nok:              number;
    count_hors_catalogue:   number;
    count_periode_courte:   number;
    billing_total_ht:       string;
    billing_total_cosphi:   string;
    billing_total_penalite: string;
    cert_count:             number;
    cert_status_counts:     Record<string, number>;
  };
  history: Array<{
    period:             string;
    year:               number;
    month:              number;
    redevance:          string | null;
    montant_htva:       string | null;
    marge:              string | null;
    marge_statut:       "OK" | "NOK" | null;
    load_w:             number | null;
    hors_catalogue:     boolean;
    periode_courte:     boolean;
    nb_jours:           number | null;
    recurrence_type:    "light" | "critique" | null;
    recurrence_mois_nok:number;
  }>;
  billing: {
    summary: {
      total_ht:       string;
      total_cosphi:   string;
      total_penalite: string;
    };
    rows: Array<{
      period:               string;
      year:                 number;
      month:                number;
      montant_hors_tva:     string;
      energie:              string;
      abonnement:           string;
      montant_cosinus_phi:  string;
      penalite_abonnement:  string;
      puissance_souscrite:  string | null;
      puissance_max:        string | null;
      cosphi:               string | null;
      nb_jours:             number | null;
    }>;
  };
  certification: {
    summary: Record<string, number>;
    rows: Array<{
      period:               string;
      status:               string;
      certified_by_rule:    string | null;
      ratio_fms:            string | null;
      ratio_fms_30j:        string | null;
      energie_fms:          string | null;
      energie_fms_30j:      string | null;
      energie_senelec:      string | null;
      energie_senelec_30j:  string | null;
      montant_coherent:     boolean | null;
      variation_montant:    string | null;
      fms_available:        boolean;
      acm_available:        boolean;
      fms_error:            string | null;
      acm_error:            string | null;
    }>;
  };
  diagnostics: EvaluationDetailDiagnostic[];
}

// ─── Model types ──────────────────────────────────────────────────────────────

export type SiteMonthlyLoad = {
  id:        number;
  site_id:   string;
  site_name: string;
  year:      number;
  month:     number;
  load_w:    number;
  source:    "aligne" | "previsionnel" | "manual" | "import";
};

export type FinancialFeeRule = {
  id:            number;
  typology:      string;
  configuration: "OUTDOOR" | "INDOOR";
  load_w:        number;
  redevance:     string;
  cible_kwh?:    string | null;
  cible_kwh_j?:  string | null;
};

export type PagedResult<T> = {
  count:     number;
  page:      number;
  page_size: number;
  pages:     number;
  results:   T[];
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Construit le suffix de nom de fichier CSV pour une plage cross-year */
function csvSuffix(p: PeriodParams): string {
  if (p.year_start && p.year_end) {
    return `${p.year_start}${String(p.month_start || 1).padStart(2,"0")}-${p.year_end}${String(p.month_end || 12).padStart(2,"0")}`;
  }
  if (p.month) return `${p.year || "all"}_${p.month}`;
  return `${p.year || "all"}_${p.month_start || 1}-${p.month_end || 12}`;
}

// ─── Evaluations ──────────────────────────────────────────────────────────────

export const fetchEvaluationStats = async (
  params: PeriodParams
): Promise<EvaluationStats> => {
  const { data } = await api.get("/financial/evaluations/stats/", { params });
  return data;
};

/** Lance le calcul pour UN mois/année donné (toujours mono-mois côté Django) */
export const runEvaluation = async (params: {
  year:  number;
  month: number;
}): Promise<EvaluateResult> => {
  const { data } = await api.post("/financial/evaluate/", params);
  return data;
};

export const fetchEvaluations = async (params?: PeriodParams & {
  statut?:          "OK" | "NOK";
  hors_catalogue?:  boolean;
  site?:            string;
  search?:          string;
  typology?:        string;
  zone?:            string;
  recurrence_type?: "light" | "critique";
  page?:            number;
  page_size?:       number;
}): Promise<EvaluationsPage> => {
  const { data } = await api.get("/financial/evaluations/", { params });
  return data;
};

export const exportEvaluationsCSV = (params?: PeriodParams & {
  statut?:          "OK" | "NOK";
  search?:          string;
  typology?:        string;
  zone?:            string;
  recurrence_type?: "light" | "critique";
}) => {
  return api.get("/financial/evaluations/", {
    params:       { ...params, export: "csv" },
    responseType: "blob",
  }).then(({ data }) => {
    const href = URL.createObjectURL(data);
    const a    = document.createElement("a");
    a.href     = href;
    a.download = `evaluations_${csvSuffix(params || {})}.csv`;
    a.click();
    URL.revokeObjectURL(href);
  });
};

// ─── Écart entre la redevance d'EnerTrack et celle facturée par Aktivco ──────
export type CauseEcart = "LOAD" | "TYPOLOGIE" | "LES_DEUX" | "MONTANT" | "EGAL" | "NON_FACTURE" | "ABSENT_FACTURE" | "SANS_REDEVANCE" | "MONTANT_INCONNU";
export interface LigneEcart {
  site_id: string; site_name: string | null; zone: string | null; cause: CauseEcart; ecart: string | null;
  /** Dans l'évaluation financière du mois ; dans la Gestion des sites. */
  evalue: boolean; connu: boolean;
  /** Site facturé sans redevance dans EnerTrack : la condition qui manque. */
  raison?: string | null;
  enertrack: { redevance: string | null; typologie: string | null; configuration: string | null; load_w: number | null; load_origine: string | null; load_mois: string | null } | null;
  aktivco: { typologie: string | null; configuration: string | null; load_w: number | null; prorata: string | null; redevance: string | null; mois_entier: string | null; cible_kwh: string | null; recalcule?: boolean } | null;
}
export interface EcartsRedevance {
  periode: string; date_facture: string | null; fichier: string | null; sites_compares: number; sites_en_ecart: number;
  redevance_enertrack: string; redevance_facturee: string; ecart_plus: string; ecart_moins: string;
  /** Facture plus récente en vigueur dans Configuration, dont la partie Grid n'est pas lue ; copie : le fichier est encore sur le serveur. */
  non_lu?: { fichier: string; date_facture: string; copie: boolean; sans_grid?: boolean } | null;
  /** CATALOGUE : le fichier dit seulement si le site est facturé (Oui ou 0), le montant est recalculé avec le catalogue Aktivco. */
  montants?: "FICHIER" | "CATALOGUE" | null;
  causes: Partial<Record<CauseEcart, { sites: number; ecart: string }>>; loads: Partial<Record<string, number>>; lignes: LigneEcart[];
}
export const fetchEcartsRedevance = async (year: number, month: number): Promise<EcartsRedevance> =>
  (await api.get("/financial/ecarts-redevance/", { params: { year, month } })).data;
export const exportEcartsRedevance = async (periode: string) => {
  const [year, month] = periode.split("-").map(Number);
  const { data } = await api.get("/financial/ecarts-redevance/", { params: { year, month, export: "csv" }, responseType: "blob" });
  const href = URL.createObjectURL(data), a = document.createElement("a");
  a.href = href;
  a.download = `ecarts_redevance_${periode}.csv`;
  a.click();
  URL.revokeObjectURL(href);
};

export const fetchEvaluationDetail = async (
  siteId: string,
  params: { year: number; month_start?: number; month_end?: number; month?: number }
): Promise<EvaluationDetail> => {
  const { data } = await api.get(`/financial/evaluations/${siteId}/detail/`, { params });
  return data;
};

// ─── Dashboards ───────────────────────────────────────────────────────────────

export const fetchFacturesVsRedevances = async (
  params?: PeriodParams
): Promise<FacturesRedevancesPeriod[]> => {
  const { data } = await api.get("/financial/dashboard/factures-vs-redevances/", { params });
  return data;
};

export const fetchMargeParSite = async (
  params?: PeriodParams & { limit?: number }
): Promise<SiteMargeRow[]> => {
  const { data } = await api.get("/financial/dashboard/marge-par-site/", { params });
  return data;
};

export const fetchSitesRecurrents = async (
  params?: PeriodParams & { recurrence_type?: "light" | "critique" }
): Promise<SiteRecurrentRow[]> => {
  const { data } = await api.get("/financial/dashboard/sites-recurrents/", { params });
  return data;
};

// ─── Analytics ────────────────────────────────────────────────────────────────

export const fetchAnalyticsFullReport = async (
  params: PeriodParams
): Promise<AnalyticsFullReport> => {
  const { data } = await api.get("/financial/analytics/full-report/", { params });
  return data;
};

export const fetchAnalyticsSummary = async (
  params: PeriodParams
): Promise<AnalyticsSummary> => {
  const { data } = await api.get("/financial/analytics/summary/", { params });
  return data;
};

export const fetchAnalyticsDecomposition = async (
  params: PeriodParams
): Promise<AnalyticsDecomposition> => {
  const { data } = await api.get("/financial/analytics/decomposition/", { params });
  return data;
};

export const fetchAnalyticsEvolution = async (
  params: PeriodParams
): Promise<EvolutionMonth[]> => {
  const { data } = await api.get("/financial/analytics/evolution/", { params });
  return data;
};

export const fetchAnalyticsTopSites = async (
  params: PeriodParams & { limit?: number }
): Promise<TopSiteNOK[]> => {
  const { data } = await api.get("/financial/analytics/top-sites/", { params });
  return data;
};

export const fetchAnalyticsRecommandations = async (
  params: PeriodParams
): Promise<Recommandation[]> => {
  const { data } = await api.get("/financial/analytics/recommandations/", { params });
  return data;
};

// ─── Loads ────────────────────────────────────────────────────────────────────

export async function fetchMonthlyLoads(params: {
  search?:    string;
  year?:      number;
  month?:     number;
  source?:    string;
  page?:      number;
  page_size?: number;
}) {
  const { data } = await api.get<PagedResult<SiteMonthlyLoad>>("/financial/loads/", { params });
  return data;
}

export async function updateMonthlyLoad(id: number, load_w: number) {
  const { data } = await api.patch<SiteMonthlyLoad>(`/financial/loads/${id}/`, { load_w });
  return data;
}

export async function importMonthlyLoads(file: File) {
  const fd = new FormData();
  fd.append("file", file);
  const { data } = await api.post("/financial/loads/import/", fd, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

// ─── Fee Rules ────────────────────────────────────────────────────────────────

export async function fetchFeeRules(params: {
  typology?:      string;
  configuration?: string;
}) {
  const { data } = await api.get<{ count: number; results: FinancialFeeRule[] }>(
    "/financial/fee-rules/", { params }
  );
  return data;
}

export async function importFeeRules(file: File) {
  const fd = new FormData();
  fd.append("file", file);
  const { data } = await api.post("/financial/fee-rules/import/", fd, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

// ─── Batch evaluation (range) ─────────────────────────────────────────────────

export type EvaluateFinancialMonthResult = {
  message:        string;
  processed:      number;
  ok:             number;
  nok:            number;
  no_load:        number;
  no_fee_rule:    number;
  no_invoice:     number;
  hors_catalogue: number;
  periode_courte: number;
};

export async function evaluateFinancialMonth(params: { year: number; month: number }) {
  const { data } = await api.post<EvaluateFinancialMonthResult>("/financial/evaluate/", params);
  return data;
}

/**
 * Lance le calcul sur une plage de mois, potentiellement inter-années.
 * Itère mois par mois en appelant sequentiellement l'API (qui est toujours mono-mois).
 *
 * Accepte :
 *   • { year, month }                            → mois unique
 *   • { year, month_start, month_end }           → plage mono-année
 *   • { year_start, month_start, year_end, month_end } → plage cross-year
 */
export async function evaluateFinancialRange(params: {
  year?:        number;
  month?:       number;
  month_start?: number;
  month_end?:   number;
  year_start?:  number;
  year_end?:    number;
}) {
  // ── Résolution des bornes ─────────────────────────────────────────────────
  let ys: number, ms: number, ye: number, me: number;

  if (params.year_start && params.year_end) {
    ys = params.year_start;
    ms = params.month_start ?? 1;
    ye = params.year_end;
    me = params.month_end   ?? 12;
  } else if (params.year) {
    ys = ye = params.year;
    if (params.month) {
      // Mois unique
      ms = me = params.month;
    } else {
      ms = params.month_start ?? 1;
      me = params.month_end   ?? 12;
    }
  } else {
    throw new Error("Paramètres de période invalides");
  }

  // Normalise si bornes inversées
  if (ys * 100 + ms > ye * 100 + me) {
    [ys, ms, ye, me] = [ye, me, ys, ms];
  }

  // ── Itération mois par mois ───────────────────────────────────────────────
  const months: Array<{ year: number; month: number } & EvaluateFinancialMonthResult> = [];

  let cy = ys, cm = ms;
  while (cy * 100 + cm <= ye * 100 + me) {
    const res = await evaluateFinancialMonth({ year: cy, month: cm });
    months.push({ year: cy, month: cm, ...res });

    // Avancer d'un mois
    if (cm === 12) { cy += 1; cm = 1; }
    else            { cm += 1; }
  }

  const totals = months.reduce(
    (acc, r) => {
      acc.processed      += r.processed      || 0;
      acc.ok             += r.ok             || 0;
      acc.nok            += r.nok            || 0;
      acc.no_load        += r.no_load        || 0;
      acc.no_fee_rule    += r.no_fee_rule    || 0;
      acc.no_invoice     += r.no_invoice     || 0;
      acc.hors_catalogue += r.hors_catalogue || 0;
      acc.periode_courte += r.periode_courte || 0;
      return acc;
    },
    { processed:0, ok:0, nok:0, no_load:0, no_fee_rule:0,
      no_invoice:0, hors_catalogue:0, periode_courte:0 }
  );

  return {
    mode:             months.length === 1 ? "single" as const : "range" as const,
    processed_months: months.length,
    months,
    totals,
  };
}

// ─── Sonatel Billing ──────────────────────────────────────────────────────────

export function getSonatelBillingStats(params: {
  start: string;
  end:   string;
  site?: string;
}) {
  return api.get("/sonatel-billing/stats/", { params }).then(r => r.data as SonatelBillingStats);
}