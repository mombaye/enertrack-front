// src/services/certification.ts
import { api } from "@/services/api";

export type CertBatchStatus = "PENDING" | "RUNNING" | "DONE" | "FAILED";

export type CertResultStatus =
  | "PENDING_CERTIFICATION"
  | "UNKNOWN_CONTRACT"
  | "FMS_UNAVAILABLE"
  | "CERTIFIED_FMS"
  | "CERTIFIED_SENELEC"
  | "NEEDS_REVIEW"        // Analyses FMS à faire
  | "ANALYSES_SENELEC"    // Analyses Senelec à faire
  | "MESURE_A_VERIFIER"   // ✅ v4 — alerte mesure (Conso_Facturée < 50% FMS ou Histo)
  | "MONTANT_NON_COHERENT"
  | "PERIODE_DEJA_FACTUREE"
  | "PERIODE_IMPAYEE"
  | "CERTIFIED_WITH_GAP"  // Certifié avec écart (montant approuvé malgré l'écart)
  | "REJECTED";

/** Catégories de statut du cahier des charges v4 (§3.3). */
export type CertCategory = "CERTIFIE" | "ANOMALIE" | "ALERTE_MESURE" | "REJET";
export type CertDecision = "APPROVED" | "REJECTED";

/** Compteurs de campagne : un par statut calculé (segments exclusifs). */
export type CertCounters = {
  total: number;
  certified_fms: number;
  certified_senelec: number;
  needs_review: number;
  unknown_contract: number;
  fms_unavailable: number;
  mesure_alert: number;
  analyses_senelec: number;
  montant_incoherent: number;
  periode_deja_facturee: number;
  periode_impayee: number;
  certified_with_gap: number;
  rejected: number;
};

/** Nombre de factures déjà traitées (tout statut autre que « En attente certification »). */
export function countersDone(c: Partial<CertCounters>) {
  return (c.certified_fms ?? 0) + (c.certified_senelec ?? 0) + (c.needs_review ?? 0) + (c.unknown_contract ?? 0)
    + (c.fms_unavailable ?? 0) + (c.mesure_alert ?? 0) + (c.analyses_senelec ?? 0) + (c.montant_incoherent ?? 0)
    + (c.periode_deja_facturee ?? 0) + (c.periode_impayee ?? 0) + (c.certified_with_gap ?? 0) + (c.rejected ?? 0);
}

export type CertifiedByRule =
  | "FMS_PERIODE"   // Grid primaire — période
  | "FMS_30J"       // Grid primaire — 30j
  | "ACM_PERIODE"   // ACM fallback  — période
  | "ACM_30J"       // ACM fallback  — 30j
  | "HISTO_3MOIS";

/** Phase en cours d'une campagne (calcul par lots) ; null quand rien n'est en cours. */
export type CertProgressInfo = {
  phase: "prepare" | "prefetch" | "compute" | "failed";
  chunk?: number;
  chunks?: number;
  size?: number;
  pending?: number;
  error?: string | null;
  since: string;
};

export type CertificationBatch = {
  id: number;
  import_batch: number;
  echeance: string;
  echeance_year: number | null;
  echeance_month: number | null;
  status: CertBatchStatus;
  celery_task_id: string | null;
  launched_by: number | null;
  launched_by_username: string | null;
  launched_at: string;
  finished_at: string | null;
  progress?: CertProgressInfo | null;
} & CertCounters;

export type CertificationBatchDetail = CertificationBatch & {
  breakdown: {
    certified_fms_pct: number;
    certified_senelec_pct: number;
    needs_review_pct: number;
    unknown_contract_pct: number;
    fms_unavailable_pct: number;
    mesure_alert_pct: number; // ✅ v4
  };
};

export type CertificationResult = {
  id: number;
  cert_batch: number;
  invoice: number;

  // Infos facture
  numero_facture: string;
  numero_compte_contrat: string;
  date_debut_periode: string;
  date_fin_periode: string;
  montant_ttc: string | null;
  montant_hors_tva: string | null;

  // Infos site
  site: number | null;
  site_id: string | null;
  site_name: string | null;

  // Statut
  status: CertResultStatus;
  certified_by_rule: CertifiedByRule | null;
  computed_at: string;

  // Étape 4 — consommations normalisées
  conso_facturee_periode: string | null;
  nb_jours_facturation: number | null;
  conso_facturee_30j: string | null;

  // Étape 5 — FMS Grid (source PRIMAIRE)
  fms_available: boolean;
  conso_fms_periode: string | null;
  conso_fms_30j: string | null;
  fms_last_complete_month: string | null;
  fms_error: string | null;

  // Étape 6 — Historique Sénélec
  histo_last_conso: string | null;
  histo_3mois_avg: string | null;

  // Étape 7A — Ratios FMS Grid
  ratio_fms_periode: string | null;
  ratio_fms_30j: string | null;
  ratio_histo_3mois: string | null;

  // Étape 7B — AC Power Meter (fallback si Grid absent)
  acm_available: boolean;
  estim_conso_acm_periode: string | null;
  estim_conso_acm_30j: string | null;
  ratio_acm_periode: string | null;
  ratio_acm_30j: string | null;
  acm_error: string | null;

  // Étape 9 — Alerte mesure v4
  flag_mesure_alert: boolean; // ✅ v4 — TRUE si Conso < 50% FMS ou Histo

  // Étape 10 — Cohérence montant
  montant_htva_calcule: string | null;
  variation_montant_pct: string | null;
  montant_coherent: boolean | null;
  montant_check_error: string | null;

  // Étapes 4-5 et suivi / validation (cahier v4 §2.3)
  doublon_facture: string | null;
  flag_index_incoherent: boolean;
  flag_facture_estimee: boolean;
  observations: string | null;
  // Contrôles du dossier v1.1 (C01, C03, C04, C08, C15, C16, C22, C27)
  controles?: { code: string; resultat: "OK" | "KO" | "NON_EVALUABLE"; message: string; [k: string]: unknown }[];
  date_statut: string | null;
  status_avant_decision: CertResultStatus | null;
  decision_validation: CertDecision | null;
  decision_by_username: string | null;
  decision_comment: string | null;
  date_decision: string | null;
  date_cloture: string | null;
};

export type BatchStatusPoll = {
  cert_batch_id: number;
  status: CertBatchStatus;
  echeance: string;
  launched_at: string;
  finished_at: string | null;
  celery_task_id: string | null;
  progress?: CertProgressInfo | null;
  counters: CertCounters;
};

export type EfmsHealth = {
  efms_reachable: boolean;
  checked_at: string;
};

const BASE = "/certification";

export async function launchCertification(import_batch_id: number) {
  const { data } = await api.post<{
    cert_batch_id: number;
    celery_task_id: string;
    status: CertBatchStatus;
    echeance: string;
    detail: string;
  }>(`${BASE}/batches/launch/`, { import_batch_id });
  return data;
}

export async function listCertBatches(params?: {
  status?: CertBatchStatus;
  year?: number;
  month?: number;
}) {
  // Liste paginée par l'API ({ count, results }) ; tableau accepté pour compatibilité.
  const { data } = await api.get<CertificationBatch[] | { count: number; results: CertificationBatch[] }>(`${BASE}/batches/`, { params });
  return data;
}

export async function getCertBatch(id: number) {
  const { data } = await api.get<CertificationBatchDetail>(`${BASE}/batches/${id}/`);
  return data;
}

export async function pollBatchStatus(id: number) {
  const { data } = await api.get<BatchStatusPoll>(`${BASE}/batches/${id}/status/`);
  return data;
}

/** Filtres de l'interface (cahier v4 §3.3). `status` accepte plusieurs statuts séparés par des virgules. */
export type CertResultFilters = {
  cert_batch?: number;
  status?: string;
  category?: CertCategory;
  site?: string;
  site_q?: string;
  invoice?: string;
  date_from?: string;
  date_to?: string;
  decision?: CertDecision | "PENDING";
  variation_min?: number;
  variation_max?: number;
  fms_available?: boolean;
  flag_mesure_alert?: boolean; // ✅ v4
  flag_index_incoherent?: boolean;
  tri?: "montant";
};

export async function listCertResults(params?: CertResultFilters & { page?: number; page_size?: number }) {
  const { data } = await api.get(`${BASE}/results/`, { params });
  return data;
}

/** Approuver / Rejeter une facture en anomalie ou en alerte mesure (irréversible). */
export async function decideCertResult(id: number, decision: "APPROVE" | "REJECT", comment?: string) {
  const { data } = await api.post<CertificationResult>(`${BASE}/results/${id}/decision/`, { decision, comment });
  return data;
}

export type CertStatusHistoryEntry = {
  from_status: CertResultStatus | null;
  to_status: CertResultStatus;
  source: "AUTO" | "DECISION" | "RELANCE";
  changed_at: string;
  changed_by: string | null;
  comment: string | null;
};

export async function getCertResultHistory(id: number) {
  const { data } = await api.get<CertStatusHistoryEntry[]>(`${BASE}/results/${id}/history/`);
  return data;
}

/** Export CSV / Excel des résultats filtrés — nom de fichier fourni par le serveur (CERTIFICATION_GRID_…). */
export async function exportCertResults(params: CertResultFilters, fmt: "xlsx" | "csv") {
  const resp = await api.get(`${BASE}/results/export/`, { params: { ...params, fmt }, responseType: "blob" });
  const cd: string = resp.headers?.["content-disposition"] ?? "";
  const name = /filename="?([^";]+)"?/.exec(cd)?.[1] ?? `CERTIFICATION_GRID.${fmt}`;
  const url = URL.createObjectURL(resp.data as Blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
  return name;
}

export type CertKpis = {
  total: number;
  total_traite: number;
  taux_certification_auto: number | null;
  taux_anomalie: number | null;
  taux_alerte_mesure: number | null;
  taux_rejet_auto: number | null;
  mesures_a_verifier: number;
  en_attente_decision: number;
  incoherences_index: number;
  delai_traitement_auto_h: number | null;
  delai_validation_j: number | null;
  taux_approbation_manuelle: number | null;
  ecart_montant_moyen_pct: number | null;
  cibles: Record<string, number>;
};

export async function getCertBatchKpis(id: number) {
  const { data } = await api.get<CertKpis>(`${BASE}/batches/${id}/kpis/`);
  return data;
}

export type CertSiteMonitoringRow = {
  site_id: string;
  site_name: string | null;
  has_facture_echeance: boolean;
  last_invoice_date: string | null;
  jours_depuis_derniere: number | null;
  alerte_derniere_ancienne: boolean;
};

export type CertSiteMonitoring = {
  echeance: string;
  nb_sites_monitores: number;
  nb_sites_avec_facture: number;
  nb_sites_sans_facture: number;
  nb_derniere_facture_ancienne: number;
  /** Seuil « dernière facture ancienne » en jours (paramètre daté côté back, CE-19). */
  seuil_jours_derniere_facture?: number;
  sites: CertSiteMonitoringRow[];
};

export async function getCertBatchSites(id: number, onlyMissing = false) {
  const { data } = await api.get<CertSiteMonitoring>(`${BASE}/batches/${id}/sites/`,
    { params: onlyMissing ? { only_missing: 1 } : undefined });
  return data;
}

export async function checkEfmsHealth() {
  const { data } = await api.get<EfmsHealth>(`${BASE}/efms-health/`);
  return data;
}

export type BillingImportTaskStatus = "PENDING" | "RUNNING" | "SUCCESS" | "FAILURE";

export type BillingBatchTaskStatus = {
  id: number;
  task_id: string | null;
  task_status: BillingImportTaskStatus | null;
  task_progress: number;
  task_message: string | null;
  task_meta?: {
    rows_created?: number;
    rows_updated?: number;
    monthly_rows_created?: number;
    skipped_missing_required?: number;
    skipped_invalid_period?: number;
    skipped_duplicate_in_file?: number;
    issues_logged?: number;
    invoices_without_site_count?: number;
    invoices_without_site_sample?: string[];
  } | null;
  task_updated_at: string | null;
  source_filename: string;
  imported_at: string | null;
};

export async function pollBillingImportStatus(batchId: number) {
  const { data } = await api.get<BillingBatchTaskStatus>(
    `/sonatel-billing/batches/${batchId}/task-status/`
  );
  return data;
}
// ─── Suppression et résumé d'une campagne ────────────────────────────────────
/** Supprime la campagne et ses résultats (les factures importées sont conservées). 409 si calcul en cours. */
export async function deleteCertBatch(id: number) {
  await api.delete(`${BASE}/batches/${id}/`);
}

/** Reprend une campagne arrêtée ou bloquée : seules les factures « En attente » sont calculées, rien n'est supprimé. 409 si calcul en cours. */
export async function resumeCertBatch(id: number) {
  const { data } = await api.post<{ cert_batch_id: number; pending: number; celery_task_id: string }>(`${BASE}/batches/${id}/resume/`);
  return data;
}

export type CertSummaryGroup = { count: number; pct: number | null; montant_ttc: number };

export type CertSummaryRow = {
  result_id: number;
  numero_facture: string;
  numero_compte_contrat: string;
  site_id: string | null;
  site_name: string | null;
  status: CertResultStatus;
  montant_ttc: number | null;
  variation_montant_pct: number | null;
  ratio_fms_periode: number | null;
  flag_mesure_alert: boolean;
};

export type CertBatchSummary = {
  cert_batch_id: number;
  echeance: string;
  status: CertBatchStatus;
  launched_at: string;
  finished_at: string | null;
  duration_s: number | null;
  total: number;
  montant_ttc_total: number;
  factures_sans_montant: number;
  groups: Record<"certified" | "to_review" | "unknown_contract" | "fms_unavailable" | "pending" | "rejected", CertSummaryGroup>;
  by_status: Record<CertResultStatus, { count: number; montant_ttc: number }>;
  certified_by_rule: Partial<Record<CertifiedByRule, number>>;
  coverage: { sites_rattaches: number; factures_avec_site: number; factures_avec_fms: number; factures_avec_acm: number };
  montant_check: { incoherent: number; non_verifie: number };
  top_to_review: CertSummaryRow[];
  unknown_contracts_sample: string[];
  unknown_contracts_total: number;
};

export async function getCertBatchSummary(id: number) {
  const { data } = await api.get<CertBatchSummary>(`${BASE}/batches/${id}/summary/`);
  return data;
}

// ─── Contrôles v1.1 (C01…C27) : synthèse d'une campagne ──────────────────────
export type CertControleLigne = {
  code: string; libelle: string; ok: number; ko: number; non_evaluable: number;
  taux_couverture?: number | null; taux_conformite?: number | null;
};
export type CertControleAnomalie = {
  result_id: number; site_id: string | null; numero_facture: string; numero_compte_contrat: string;
  status: CertResultStatus; code: string; message: string;
};
export type CertControlesSynthese = {
  batch_id: number; echeance_year: number | null; echeance_month: number | null;
  nb_resultats: number; nb_controles: number; nb_non_controles: number; nb_avec_anomalie: number;
  /** CE-29 : part des contrôles évaluables / part des évaluables conformes ; null = rien d'évaluable. */
  taux_couverture?: number | null; taux_conformite?: number | null;
  par_code: CertControleLigne[]; anomalies: CertControleAnomalie[]; anomalies_tronquees: boolean;
};

export async function getCertBatchControles(id: number) {
  const { data } = await api.get<CertControlesSynthese>(`${BASE}/batches/${id}/controles/`);
  return data;
}
