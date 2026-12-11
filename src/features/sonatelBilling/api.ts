import { api } from "@/services/api";

export type DRFList<T> = { count: number; next: string | null; previous: string | null; results: T[] };

export type SiteLite = {
  id: number;        // pk Site
  site_id: string;   // code site
  name?: string;
};

export type SonatelInvoice = {
  id: number;
  site?: SiteLite | null;

  numero_compte_contrat: string;
  numero_facture: string;
  date_comptable_facture?: string | null;

  date_debut_periode: string; // YYYY-MM-DD
  date_fin_periode: string;

  montant_hors_tva: string | null;
  montant_ttc: string | null;
  montant_cosinus_phi?: string | null;

  // ✅ données cibles
  abonnement_calcule: string | null;
  penalite_abonnement_calculee: string | null;
  energie_calculee: string | null;

  status: "CREATED" | "VALIDATED" | "CONTESTED";
  
  // ✅ FIX: Renommé de status_payment → payment_status (pour matcher le backend)
  payment_status?: "PAID" | "UNPAID" | "OUT_OF_SCOPE" | "CANCELLED" | null;
  payment_status_updated_at?: string | null;
};

export type MonthlySynthesis = {
  id: number;
  year: number;
  month: number;

  numero_compte_contrat: string;
  numero_facture: string;

  // ✅ enrichi côté serializer (pour "site partout")
  site_id?: string | null;
  site_name?: string | null;

  conso: string | null;
  montant_hors_tva: string | null;
  montant_ttc: string | null;

  abonnement_calcule: string | null;
  penalite_abonnement_calculee: string | null;
  energie_calculee: string | null;

  status: "CREATED" | "VALIDATED" | "CONTESTED";
};

export type ContractMonth = {
  id: number;
  year: number;
  month: number;
  numero_compte_contrat: string;

  // ✅ enrichi côté serializer
  site_id?: string | null;
  site_name?: string | null;

  conso: string | null;
  montant_hors_tva: string | null;
  montant_ttc: string | null;

  abonnement_calcule: string | null;
  penalite_abonnement_calculee: string | null;
  energie_calculee: string | null;

  invoices_count: number;
};

export type ImportBatch = {
  id: number;
  kind: string;
  source_filename: string;
  imported_at: string;
  imported_by?: number | null;
};

export type ImportIssue = {
  id: number;
  row_number: number | null;
  severity: "INFO" | "WARN" | "ERROR";
  field?: string | null;
  message: string;
  raw_data?: any;
  created_at: string;
};

function qs(params: Record<string, any>) {
  const p = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === undefined || v === null || v === "") return;
    p.set(k, String(v));
  });
  const s = p.toString();
  return s ? `?${s}` : "";
}

// -------------------- LISTS --------------------
export async function listInvoices(params: {
  search?: string;
  status?: string;
  site?: string;
  page?: number;
  page_size?: number;
  start?: string;
  end?: string;
  payment_status?: string;  // ✅ FIX: Renommé de status_payment → payment_status
}) {
  const { data } = await api.get<DRFList<SonatelInvoice>>(`/sonatel-billing/records/${qs(params)}`);
  return data;
}

export async function listMonthly(params: {
  year?: number;
  month?: number;
  account?: string;
  facture?: string;
  status?: string;
  site?: string;
  page?: number;
  page_size?: number;
  start?: string;
  end?: string;
}) {
  const { data } = await api.get<DRFList<MonthlySynthesis>>(`/sonatel-billing/monthly/${qs(params)}`);
  return data;
}

export async function listContractMonths(params: {
  year?: number;
  month?: number;
  account?: string;
  status?: string;
  site?: string;
  page?: number;
  page_size?: number;
  start?: string;
  end?: string;
}) {
  const { data } = await api.get<DRFList<ContractMonth>>(`/sonatel-billing/contract-months/${qs(params)}`);
  return data;
}

// -------------------- IMPORTS --------------------
export async function importInvoicesFile(file: File) {
  const fd = new FormData();
  fd.append("file", file);
  const { data } = await api.post(`/sonatel-billing/batches/import/`, fd, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

export async function importStatusUpdateFile(file: File) {
  const fd = new FormData();
  fd.append("file", file);
  const { data } = await api.post(`/sonatel-billing/batches/import-status-update/`, fd, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

// -------------------- BATCHES / ISSUES --------------------
export async function listBatches(params: { kind?: string; page?: number; page_size?: number }) {
  const { data } = await api.get<DRFList<ImportBatch>>(`/sonatel-billing/batches/${qs(params)}`);
  return data;
}

export async function listBatchIssues(batchId: number, params: { severity?: string } = {}) {
  const { data } = await api.get<ImportIssue[]>(`/sonatel-billing/batches/${batchId}/issues/${qs(params)}`);
  return data;
}

// -------------------- STATS --------------------
export type SonatelBillingStats = {
  range: { start: string; end: string };
  top: {
    conso_vs_montant: Array<any>;
    cosphi: Array<any>;
    pen_prime: Array<any>;
    abonnement: Array<any>;
  };
  evolution: Array<{
    period: string;
    invoices: number;
    montant_ht: string;
    montant_ttc: string;
    nrj: string;
    abonnement: string;
    penalite_prime: string;
    cosphi: string;
  }>;
  distribution_ht: {
    total_ht: string;
    parts: Array<{ key: string; label: string; value: string; percent: number }>;
  };
};

export function getSonatelBillingStats(params: { start: string; end: string}) {
  return api.get("/sonatel-billing/stats/", { params }).then((r) => r.data as SonatelBillingStats);
}


// Ajouter après listInvoices(...)

export async function updateInvoiceStatus(
  id: number,
  payload: { status?: string; payment_status?: string }
) {
  const { data } = await api.patch<SonatelInvoice>(
    `/sonatel-billing/records/${id}/update-status/`,
    payload
  );
  return data;
}

export type PaymentStatusImportResult = {
  updated: number;
  not_found: number;
  total_rows: number;
  col_facture: string;
  col_statut: string | null;
  default_when_missing: string;
  rows: Array<{ numero_facture: string; payment_status: string; action: "updated" | "not_found" }>;
};

export async function importPaymentStatus(file: File): Promise<PaymentStatusImportResult> {
  const form = new FormData();
  form.append("file", file);
  const { data } = await api.post<PaymentStatusImportResult>(
    "/sonatel-billing/batches/import-payment-status/",
    form,
    { headers: { "Content-Type": "multipart/form-data" } }
  );
  return data;
}

// ─── Types FNP ───────────────────────────────────────────────────────────────
export type FNPRow = {
  site_id: string;
  site_name: string | null;
  numero_compte_contrat: string;
  year: number;
  month: number;
  period: string;
  est_conso: string | null;
  est_montant_ht: string | null;
  est_montant_ttc: string | null;
  est_abonnement: string | null;
  est_penalite: string | null;
  est_nrj: string | null;
  history_months: number;    // nb mois d'historique dispo pour l'estimation
  last_invoice_period: string | null;
  typology: string | null;
};

export type FNPSummary = {
  fnp_count: number;
  sites_count: number;
  estimated_total_ht: string;
  estimated_total_ttc?: string;
  months_covered: number;
  months_with_fnp: number;
  /** FNP sans historique (nouveau site) ; absent sur une API antérieure. */
  no_history_count?: number;
};

export type FNPResponse = {
  range: { start: string; end: string };
  horizon: number;
  summary: FNPSummary;
  rows: FNPRow[];
};

export function getFNPSites(params: {
  start: string;
  end: string;
  site?: string;
  horizon?: number;
}) {
  return api
    .get<FNPResponse>("/sonatel-billing/fnp/", { params })
    .then((r) => r.data);
}

// ─── Liste Sites GRID ────────────────────────────────────────────────────────
export type GridSiteListResponse = {
  filename: string;
  total: number;
  columns: string[];
  rows: (string | null)[][];
};

export function getGridSiteList() {
  return api
    .get<GridSiteListResponse>("/billing/grid-site-list/")
    .then((r) => r.data);
}