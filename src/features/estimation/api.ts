import { api } from "@/services/api";

// ─── Types ────────────────────────────────────────────────────────────────────
export interface EstimationBatch {
  id: number;
  year: number;
  month: number;
  label: string;
  status: "PENDING" | "RUNNING" | "DONE" | "FAILED";
  /** En attente / en cours sans aucune activité depuis 45 min (worker redémarré, tâches perdues). */
  bloque?: boolean;
  created_at: string;
  finished_at: string | null;
  total: number;
  count_acm: number;
  count_grid: number;
  count_histo: number;
  count_nc: number;
  count_hors_scope: number;

  count_senelec: number;
  count_target: number;
  count_theorique: number;

  // Algorithme v1.0 (dossier Améliorations v1.1)
  version_algo?: string;
  version_moteur?: string;
  k_reseau?: string | null;
  k_nb_sites?: number | null;
  k_origine?: string;
  s_saison?: string | null;
  s_nb_sites?: number | null;
  s_origine?: string;
  fms_erreur?: string;
  repartition_etapes?: Record<string, number>;
  f_facteurs?: Record<string, [string, number]>;
  // Corrections v1.1 (note Energy Desk du 22/12/2026)
  s_brut?: string | null;
  s_periode?: string;
  s_hors_bornes?: boolean;
  s_valide_le?: string | null;
  s_valide_par_nom?: string | null;
  rapport?: RapportBatch | Record<string, never>;
  lance_auto?: boolean;
}

/** A1 / A8 : rapport publié avec chaque batch (vide pour un batch antérieur au 22/12/2026). */
export interface RapportBatch {
  attendus?: number;
  estimes?: number;
  non_estimes?: number;
  nc_par_motif?: Record<string, number>;
  par_perimetre?: Record<string, number>;
  hors_scope?: number;
  provision_gm_mois?: string;
  provision_gm_nb?: number;
  provision_gm_absents_sans_motif?: number;
  sites_inconnus_provision_gm?: string[];
  hors_scope_avec_facture_ou_provision?: string[];
  indicateurs?: Record<string, number>;
  s?: { retenu: string | null; brut: string | null; nb_sites: number | null; periode: string; hors_bornes: boolean; valide: boolean };
  fiabilite?: number | null;
}

export interface EstimationResult {
  id: number;
  batch: number;
  site_id: string;
  site_name: string;
  numero_compte_contrat: string;
  source_utilisee:
  | "ACM"
  | "GRID"
  | "SENELEC"
  | "HISTO"
  | "THEORIQUE"
  | "TARGET"
  | "NC"
  | "HORS_SCOPE";
  acm_disponible: boolean;
  acm_conso_kwh: string | null;
  grid_disponible: boolean;
  grid_conso_kwh: string | null;
  grid_nb_points?: number | null;
  target_conso_kwh?: string | null;
  theorique_conso_kwh?: string | null;
  fiabilite_grid: "CORRECT" | "NOT_CORRECT" | "MISSING" | "NA";
  fiabilite_ratio: string | null;
  histo_disponible: boolean;
  histo_conso_30j: string | null;
  histo_nb_mois: number | null;
  nb_jours_mois: number | null;
  conso_estimee_kwh: string | null;
  montant_estime: string | null;
  montant_nrj: string | null;
  montant_abonnement: string | null;
  montant_redevance: string | null;
  montant_tco: string | null;
  // A6 (moteur 1.2.0) : poste cos φ, taux appliqué (%) et source de la règle. null = batch antérieur (anciennes colonnes).
  montant_cosphi?: string | null;
  taux_cosphi?: string | null;
  cosphi_source?: string;
  error_message: string | null;
  computed_at: string;

  // Algorithme v1.0 : étape de la cascade, confiance, indicateurs
  etape?: "0" | "1" | "2a" | "2b" | "3" | "4" | "NC" | null;
  confiance?: "A" | "B" | "C" | null;
  indicateurs?: string[];
  mesure_brute_kwh?: string | null;
  mesure_jours?: number | null;
  histo_kwh?: string | null;
  k_utilise?: string | null;
  s_utilise?: string | null;
  part_k2?: string | null;
  // v1.1 : K du site, conso théorique hiérarchisée, concordance compteurs (C27)
  k_source?: "SITE" | "RESEAU" | null;
  k_periodes?: number | null;
  load_rang?: number | null;
  load_source?: string | null;
  load_w?: string | null;
  f_utilise?: string | null;
  c27_ecart?: string | null;
  // Corrections v1.1 (22/12/2026) : K brut, origine de F, périmètre, motif, diagnostic
  k_brut?: string | null;
  f_source?: string | null;
  perimetre?: "IN_SCOPE" | "FACTURE_6M" | "PROVISION_GM" | "HORS_SCOPE" | null;
  motif_nc?: string | null;
  diagnostic?: {
    reference_outlier_kwh?: string | null;
    factures_suspectes?: string[];
    k_brut?: string | null;
    k_periodes?: [string, string][];
    f_site?: string | null;
    f_site_brut?: string | null;
    f_site_n?: number | null;
    f_site_load?: string | null;
    f_site_periodes?: [string, string][];
  };
}

// ES-11 / C25 : provision face aux factures certifiées
export interface ControleIndicateurs {
  nb_sites: number;
  estime_kwh?: number;
  facture_kwh?: number;
  biais: number | null;
  ecart_median: number | null;
  part_10pct: number | null;
  part_5pct?: number | null;
}

export interface ComparaisonMontants { nb_sites: number; estime_htva: number | null; certifie_htva: number | null; ecart: number | null }
/** EnerTrack et fichier estimé importé, chacun face aux factures certifiées du mois. */
export interface ComparaisonFacture {
  fichier_importe: boolean;
  seuil_correspondance?: number;
  sites_fichier?: number;
  sites_communs?: { enertrack: ControleIndicateurs; externe: ControleIndicateurs; montants: { enertrack: ComparaisonMontants; externe: ComparaisonMontants } };
  par_source?: { enertrack: ControleIndicateurs; externe: ControleIndicateurs; montants: { enertrack: ComparaisonMontants; externe: ComparaisonMontants } };
}

export interface ControleAPosteriori {
  batch_id: number;
  label: string;
  global: ControleIndicateurs;
  par_etape: Record<string, ControleIndicateurs>;
  par_confiance: Record<string, ControleIndicateurs>;
  c25: { provision_htva: number; certifie_htva: number; ecart: number | null; tolerance: number; conforme: boolean | null };
  sites_sans_facture_certifiee: number;
  factures_non_certifiees: number;
  sites: { site_id: string; etape: string | null; confiance: string | null; estime_kwh: number | null; facture_kwh: number | null; ecart: number | null;
           externe_kwh?: number | null; ecart_externe?: number | null }[];
  comparaison_facture?: ComparaisonFacture;
}

export const fetchControle = async (batchId: number): Promise<ControleAPosteriori> => {
  const { data } = await api.get<ControleAPosteriori>(`/estimation/batches/${batchId}/controle/`);
  return data;
}

// ─── API ──────────────────────────────────────────────────────────────────────
export const fetchBatches = async (): Promise<{ results: EstimationBatch[]; count: number }> => {
  const { data } = await api.get("/estimation/batches/");
  return data;
};

export const fetchBatchStatus = async (id: number): Promise<EstimationBatch> => {
  const { data } = await api.get(`/estimation/batches/${id}/status/`);
  return data;
};

export const fetchResults = async (batchId: number, page: number, source?: string): Promise<{ results: EstimationResult[]; count: number }> => {
  const { data } = await api.get("/estimation/results/", {
    params: { batch: batchId, page, page_size: 25, ...(source ? { source } : {}) },
  });
  return data;
};

/** Tous les résultats d'un lot en une fois (le serveur accepte page_size ≤ 10 000) : onglet « Détail du calcul ». */
export const fetchAllResults = async (batchId: number): Promise<EstimationResult[]> => {
  const all: EstimationResult[] = [];
  for (let page = 1; ; page++) {
    const { data } = await api.get<{ results: EstimationResult[]; count: number; next?: string | null }>(
      "/estimation/results/", { params: { batch: batchId, page, page_size: 5000 } });
    all.push(...data.results);
    if (!data.results.length || all.length >= data.count) return all;
  }
};

/** Arrête un lot en attente / en cours : il passe « Échoué » et le mois peut être relancé. */
export const arreterBatch = async (id: number): Promise<{ batch_id: number; label: string; status: string; detail: string }> => {
  const { data } = await api.post(`/estimation/batches/${id}/arreter/`);
  return data;
};

/** Supprime un lot « Échoué » et ses résultats (refusé pour un lot en cours ou terminé). */
export const supprimerBatch = async (id: number): Promise<{ detail: string; label: string }> => {
  const { data } = await api.delete(`/estimation/batches/${id}/`);
  return data;
};

/** A3 : validation par l'Energy Desk d'un coefficient S brut hors [0,90 ; 1,10]. */
export const validerS = async (id: number): Promise<EstimationBatch> => {
  const { data } = await api.post(`/estimation/batches/${id}/valider-s/`);
  return data;
};

export const launchBatch = async ({ year, month }: { year: number; month: number }) => {
  const { data } = await api.post("/estimation/batches/launch/", { year, month });
  return data;
};



export interface HistoryImportResult {
  message:               string;
  total_parsed:          number;
  imported:              number;
  periods:               string[];
  skipped_unknown_sites: number;
  skipped_invalid_dates: number;
  relaunched: {
    batch_id:        number;
    year:            number;
    month:           number;
    label:           string;
    status:          EstimationBatch["status"];
    already_running: boolean;
  };
}
 
export interface ExternalImportResult {
  imported: number;
  periods: string[];
  skipped_invalid_dates: number;
}

export interface CompareRow {
  site_id: string;
  site_name: string;
  enertrack_conso: number | null;
  enertrack_montant: number | null;
  enertrack_source: string | null;
  external_conso: number | null;
  external_montant: number | null;
  external_source: string | null;
  ecart_conso: number | null;
  ecart_conso_pct: number | null;
  ecart_montant: number | null;
  ecart_montant_pct: number | null;
  match: boolean;
}

export interface CompareScore {
  total_enertrack: number;
  total_external: number;
  comparable: number;
  matched: number;
  /** null : aucun site comparable — non calculable. */
  match_pct: number | null;
  threshold_pct: number;
}

export interface CompareData {
  year: number;
  month: number;
  has_external: boolean;
  score: CompareScore;
  rows: CompareRow[];
}

export const importExternalEstimation = async (file: File): Promise<ExternalImportResult> => {
  const fd = new FormData();
  fd.append("file", file);
  const { data } = await api.post<ExternalImportResult>(
    "/estimation/external/import/",
    fd,
    { headers: { "Content-Type": "multipart/form-data" } },
  );
  return data;
};

export const fetchComparison = async (year: number, month: number): Promise<CompareData> => {
  const { data } = await api.get<CompareData>("/estimation/compare/", {
    params: { year, month },
  });
  return data;
};

export const importEstimationHistory = async (
  file: File,
  onProgress?: (pct: number) => void
): Promise<HistoryImportResult> => {
  const fd = new FormData();
  fd.append("file", file);

  const { data } = await api.post<HistoryImportResult>(
    "/estimation/history/import/",
    fd,
    {
      headers: { "Content-Type": "multipart/form-data" },
      onUploadProgress: (e) => {
        if (onProgress && e.total) {
          onProgress(Math.round((e.loaded / e.total) * 100));
        }
      },
    }
  );

  return data;
};