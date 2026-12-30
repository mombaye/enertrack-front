import { api } from "@/services/api";
import type { OrigineLoad } from "@/features/financial/origineLoad";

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
  statut_provision?: StatutProvision;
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
  fiabilite?: { indice: number | null } | null;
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
  // A7 : fiabilité et décision du Grid Manager
  score_fiabilite?: number | null;
  classe_fiabilite?: "A" | "B" | "C" | "D" | "NC" | "";
  motifs_fiabilite?: [string, number][];
  decision_gm?: "VALIDE" | "AJUSTE" | "REVUE_TERRAIN" | "";
  valeur_validee_kwh?: string | null;
  montant_valide?: string | null;
  decision_auteur_nom?: string | null;
  decision_date?: string | null;
  decision_commentaire?: string;
  // Corrections v1.1 (22/12/2026) : K brut, origine de F, périmètre, motif, diagnostic
  k_brut?: string | null;
  f_source?: string | null;
  perimetre?: "IN_SCOPE" | "FACTURE_6M" | "LOT_M1" | "PROVISION_GM" | "HORS_SCOPE" | null;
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
    v12?: NouveauCalculSite;
    /** Bouton « Calculer les sites sans source » : ce qu'il a donné pour ce site. */
    sans_source?: SansSource;
    cible?: { kwh: number | null; load_w: number | null; origine: OrigineLoad | null; load_mois: string | null; typologie: string | null; configuration: string | null; motif: string | null };
  };
}

// Nouveau calcul (v1.2), à côté de l'estimation en vigueur : ne change ni la conso retenue ni la provision
export interface CompteurNouveauCalcul { mesure: number | null; k: number | null; n: number; ecart: number | null; corrigee: number | null }
export interface NouveauCalculSite {
  version: string; kwh: number | null; etape: "M2" | "M1" | "MF" | "F" | null; score: number | null; motif: string | null; montant: number | null;
  compteurs: { grid: CompteurNouveauCalcul; acm: CompteurNouveauCalcul };
  acm_reculs: number | null;
  facture: { kwh: number; numero: string | null; fin: string | null; nb: number; ecart: number | null; recente: boolean; rattrapage?: boolean; moyenne?: number | null } | null;
}
export interface SiteNouveauCalcul {
  site_id: string | null; site_name: string | null; etape_actuelle: string | null; actuel_kwh: number | null; nouveau_kwh: number | null;
  etape: string | null; score: number | null; ecart: number | null; facture_kwh: number | null; ecart_actuel: number | null; ecart_nouveau: number | null;
  a_revoir: string | null; detail: NouveauCalculSite;
}
/** Sites qui ont, ou non, leur facture du mois précédent. */
export interface FacturesM1 { mois: string; sites: number; avec: number; sans: number }
/** Seuils des deux calculs, tels que paramétrés pour le mois. */
export interface SeuilsAlgos {
  jours_mesure: number; histo_nb: number; histo_ecart: number; acm_ecart: number; k_max: number; nb_periodes: number; nb_periodes_min: number;
  rapport: number[]; stabilite: number; stabilite_facture: number; accord_facture: number; accord_compteurs: number; garde: number[]; rattrapage: number; malus_facture: number;
}
/** Les deux calculs face aux factures certifiées d'un mois. version_actuelle vide : lot d'avant l'algorithme v1. */
export interface JustesseMois { year: number; month: number; version_actuelle: string; version_nouvelle: string; actuel: ControleIndicateurs; nouveau: ControleIndicateurs }
export interface NouveauCalcul {
  seuils?: SeuilsAlgos;
  disponible: boolean; version: string; nb_sites: number; factures_m1: FacturesM1 | null; score_attendu: number | null;
  totaux: { actuel_kwh: number; nouveau_kwh: number; actuel_montant: number; nouveau_montant: number; sites_kwh: number; sites_montant: number };
  factures: { actuel: ControleIndicateurs; nouveau: ControleIndicateurs };
  par_etape: { etape: string; sites: number; montant: number; score_moyen: number | null; actuel: ControleIndicateurs; nouveau: ControleIndicateurs }[];
  a_revoir: Record<string, number>; sites: SiteNouveauCalcul[];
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
  /** A7.6 : provision du Grid Manager (calcul + ajustements) face au facturé certifié. */
  provision_validee?: { validee: boolean; statut: StatutProvision; provision_htva: number; certifie_htva: number; ecart: number | null;
                        conforme: boolean | null; nb_ajustes: number; kwh: ControleIndicateurs };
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

/** Par source : sites du périmètre qui ont la donnée, et sites estimés avec. */
export interface SourceDonnees { donnees: number; utilises: number }
export interface SourcesLot {
  sites: number; nc: number; grid: SourceDonnees; historique: SourceDonnees; theorique: { donnees: number | null; utilises: number };   // null : jamais calculé (lots d'avant la v1)
  acm: SourceDonnees & { confirme: number; theorique: number };
  cible: SourceDonnees & { origines: Record<string, number>; motifs: Record<string, number> };
}
export const fetchSourcesLot = async (batchId: number): Promise<SourcesLot> => (await api.get(`/estimation/batches/${batchId}/sources/`)).data;
export const fetchNouveauCalcul = async (batchId: number): Promise<NouveauCalcul> => (await api.get(`/estimation/batches/${batchId}/nouveau-calcul/`)).data;
export const fetchJustesse = async (): Promise<JustesseMois[]> => (await api.get("/estimation/batches/justesse/")).data;
export const fetchFacturesM1 = async (year: number, month: number): Promise<FacturesM1> => (await api.get("/estimation/batches/factures-m1/", { params: { year, month } })).data;

// ─── API ──────────────────────────────────────────────────────────────────────
export const fetchBatches = async (): Promise<{ results: EstimationBatch[]; count: number }> => {
  const { data } = await api.get("/estimation/batches/", { params: { page_size: 200 } });   // tous les mois, pas les 20 derniers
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
// Sites « Aucune source disponible » : calcul demandé par le bouton de « Résultats EnerTrack »
export type SourceProposee = "COMPTEUR_NON_CONFIRME" | "GRID_PARTIEL" | "ACM_PARTIEL" | "MOIS_PRECEDENT" | "CIBLE_DERNIER_LOAD";
/** CALCULE : estimé avec les règles en vigueur. PROPOSE : valeur à confirmer, hors provision. SANS_DONNEE : ``manque`` dit quoi compléter. */
export interface SansSource {
  statut: "CALCULE" | "PROPOSE" | "SANS_DONNEE"; manque?: string[];
  source?: SourceProposee; kwh?: number | null; montant?: number | null; motif_montant?: string | null;
  mesure?: number; jours?: number; k?: number; mois?: string; compteur?: "GRID" | "ACM"; load_w?: number; load_origine?: OrigineLoad;
}
export interface LigneSansSource extends SansSource {
  id: number; site_id: string | null; site_name: string | null; etape?: string | null; load_source?: string | null;
  decision_gm: string; valeur_validee_kwh: number | null;
}
export interface EtatSansSource {
  sites: number; empechement: string | null; etat: "EN_COURS" | "TERMINE" | "ECHEC" | null; message: string | null; par: string | null; fini_le: string | null;
  bilan: { traites: number; calcules: number; proposes: number; sans_donnee: number } | null; lignes: LigneSansSource[];
}
export const fetchSansSource = async (batchId: number): Promise<EtatSansSource> => (await api.get(`/estimation/batches/${batchId}/sans-source/`)).data;
export const lancerSansSource = async (batchId: number): Promise<EtatSansSource> => (await api.post(`/estimation/batches/${batchId}/sans-source/`)).data;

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
  } | null;   // null : la provision du mois est validée, elle n'est pas recalculée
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
// ─── A7 (note grid v2) : fiabilité et circuit de validation du Grid Manager ───
export type StatutProvision = "CALCULE" | "A_VALIDER" | "EN_REVUE_GM" | "VALIDE" | "TRANSMIS_COMPTA";
export type DecisionGM = "VALIDE" | "AJUSTE" | "REVUE_TERRAIN";
export interface ClasseFiabilite {
  classe: "A" | "B" | "C" | "D" | "NC";
  sites: number; montant: number; part: number | null;
  sites_mois?: number | null; part_5pct?: number | null; part_10pct?: number | null; biais?: number | null; p10?: number | null; p90?: number | null;
}
export interface Fiabilite {
  batch_id: number; label: string; indice: number | null; provision: number; nb_sites: number;
  classes: ClasseFiabilite[];
  calibration: { mois: string[]; total: { sites_mois: number } };
  fourchette: { bas: number; centre: number; haut: number } | null;
  bareme: { FIAB_BASE_ETAPES: Record<string, number>; FIAB_AJUSTEMENTS: Record<string, number>; FIAB_CLASSES: Record<string, number> };
  libelles: Record<string, string>;
  suivi: { mois: string; indice: number | null; statut_provision: StatutProvision; sites_factures: number; part_10pct: number | null; biais: number | null }[];
}
export interface GardeFou {
  code: string; titre: string; etat: "BLOQUANT" | "A_TRAITER" | "VIGILANCE" | "CONFORME" | "LEVE";
  sites: number; montant: number | null; constat: string; derogeable: boolean;
  derogation: { motif: string; auteur: string; date: string } | null;
  filtre: Record<string, string> | null;
}
export interface LigneJournal {
  id: number; action: string; auteur: string; date: string; commentaire: string;
  avant: { kwh?: number | null; montant?: number | null }; apres: { kwh?: number | null; montant?: number | null };
}
export interface EtatValidation {
  batch_id: number; label: string; statut: StatutProvision; statut_libelle: string;
  valide_par: string; valide_le: string | null; transmis_par: string; transmis_le: string | null;
  provision_validee: number | null; peut_valider: boolean;
  totaux: { calculee: number; ajustements: number; validee: number; sites: number; sans_montant: number;
            gardes: number; ajustes: number; revue_terrain: number; sans_decision_cd: number };
  mois_precedent: { label: string; provision: number } | null;
  garde_fous: GardeFou[]; bloquants: number; journal: LigneJournal[];
}
export type ActionLot = "OUVRIR_REVUE" | "VALIDER" | "ROUVRIR" | "TRANSMETTRE";

export const fetchFiabilite = async (id: number): Promise<Fiabilite> => (await api.get(`/estimation/batches/${id}/fiabilite/`)).data;
export const fetchValidation = async (id: number): Promise<EtatValidation> => (await api.get(`/estimation/batches/${id}/validation/`)).data;
export const changerStatutLot = async (id: number, action: ActionLot, commentaire = ""): Promise<EtatValidation> =>
  (await api.post(`/estimation/batches/${id}/statut/`, { action, commentaire })).data;
export const leverGardeFou = async (id: number, code: string, motif: string): Promise<EtatValidation> =>
  (await api.post(`/estimation/batches/${id}/derogation/`, { code, motif })).data;
export const fetchSitesAbsents = async (id: number): Promise<{ sites: { site_id: string; nom: string; attendu_par: string }[] }> =>
  (await api.get(`/estimation/batches/${id}/sites-absents/`)).data;
export const fetchSitesRevue = async (id: number, page: number, filtres: Record<string, string>): Promise<{ results: EstimationResult[]; count: number }> =>
  (await api.get("/estimation/results/", { params: { batch: id, page, page_size: 25, tri: "risque", ...filtres } })).data;
export const deciderSite = async (id: number, corps: { decision: DecisionGM; kwh?: string; montant?: string; commentaire?: string }): Promise<EstimationResult> =>
  (await api.post(`/estimation/results/${id}/decision/`, corps)).data;
export const fetchJournalSite = async (id: number): Promise<{ journal: LigneJournal[] }> => (await api.get(`/estimation/results/${id}/journal/`)).data;
export const telechargerProvision = async (id: number): Promise<Blob> =>
  (await api.get(`/estimation/batches/${id}/export-provision/`, { responseType: "blob" })).data;
