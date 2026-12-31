import { api } from "@/services/api";

const BASE = "/fuel-tracking";

function cleanParams(params: Record<string, any>) {
  return Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== null && value !== ""
    )
  );
}

export type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
};

export type FuelConsommationSite = {
  site_id: string;
  site_name: string | null;
  typology: string | null;
  typologie_simple: string | null;
  site_type: string | null;
  type_ge: string | null;
  dg_count: string | null;
  power_supply: string | null;
  has_genset: boolean;
  has_genset_snowflake: boolean;
  has_genset_enoc: boolean;
  nb_ge_enoc: number | null;
  conso_snowflake_l: number | null;
  nb_jours_data: number;
  conso_estimee_snowflake_l: number | null;
  conso_estimee_snowflake_nb_releves: number | null;
  conso_estimee_enoc_l: number | null;
  conso_estimee_nb_releves: number | null;
  conso_specifique_moy_l_kwh: number | null;
  ge_prod_kwh: number | null;
  sensor_status: string | null;
  // Colonnes qualité VW_FUEL_REPORT — audit (spec 2026-08).
  quality_status: string | null;
  raw_point_count: number | null;
  valid_point_count: number | null;
  isolated_spike_count: number | null;
  over_capacity_point_count: number | null;
  refill_detected: boolean;
  estimated_refill_volume_l: number | null;
  enoc_qte_demandee_l: number;
  enoc_qte_validee_l: number;
  enoc_qte_ajoutee_l: number;
  enoc_nb_demandes: number;
  ecart_conso_vs_enoc_l: number | null;
  conso_fichier_l: number | null;
  fichier_source: string | null;
  // Valeurs brutes Base GE.xlsx (audit) — n'entrent dans aucun calcul CPH.
  pge_kva_fichier: number | null;
  ge_load_pct_fichier: number | null;
  cph_lph_fichier: number | null;
  // Conso mesurée vue : Snowflake (capteur) en priorité, relevé de
  // gardiennage (jauge manuelle) en repli quand Snowflake n'a rien.
  conso_mesuree_fichier_l: number | null;
  conso_mesuree_source: "snowflake" | "gardiennage" | null;
  gardien_statut: string | null;
  // Explique pourquoi la conso mesurée est absente. null si renseignée.
  commentaire: string | null;
  // Facturation (ESCO SN — Facturation par site, mensuel) — null si le
  // site n'apparaît pas dans le dernier fichier importé.
  facturation_active_fichier: boolean | null;
  facturation_avec_ge_fichier: boolean | null;
  configuration_fichier: string | null;
};

export type FuelConsommationKpis = {
  total_sites: number;
  sites_avec_ge: number;
  sites_sans_ge: number;
  sites_ge_enoc_only: number;
  sites_avec_ge_incomplet: number;
  sites_avec_conso: number;
  sites_avec_donnees_brutes: number;
  sites_avec_estimation: number;
  /** null = aucune mesure sur le périmètre (absent ≠ 0). */
  total_conso_snowflake_l: number | null;
  total_enoc_qte_ajoutee_l: number | null;
  total_enoc_nb_demandes: number;
  configuration_counts: {
    indoor: number;
    outdoor: number;
    none: number;
  };
  factures_payees: number;
  factures_impayees: number;
  factures_total: number;
  // KPIs Stan — dénominateur = "ESCO SN Facturation par site",
  // colonne "Facturation avec GE oui|Non = Oui" (463 en sept. 2026).
  // stan_importe=false → import_facturation_par_site non lancé pour ce mois.
  sites_ge_valides_stan: number;
  stan_importe: boolean;
};

export type FuelConfigurationFilter = "indoor" | "outdoor" | "none";

export type FuelSourceStatus = {
  connected: boolean;
  last_status: "RUNNING" | "SUCCESS" | "FAILED" | null;
  last_run_at: string | null;
  /** Date de la donnée la plus récente réellement disponible côté source
   * (pas l'heure d'exécution de la synchro) — révèle une source en retard
   * même quand la synchro elle-même tourne et "réussit" normalement. */
  last_data_date: string | null;
  error: string | null;
};

export type FuelConsommationSources = {
  snowflake: FuelSourceStatus;
  enoc: FuelSourceStatus;
};

// Recoupement Snowflake/ENOC/fichiers de référence — explique d'où viennent
// les effectifs Avec GE/Sans GE et où se situent les sites des fichiers
// (Base GE.xlsx / Base août 26 validée) par rapport aux sites GE réseau.
export type FuelGeDetection = {
  total_sites: number;
  avec_ge: number;
  sans_ge: number;
  avec_ge_snowflake: number;
  avec_ge_enoc: number;
  vus_seulement_enoc: number;
  vus_seulement_snowflake: number;
  vus_par_les_deux: number;
  sites_dans_fichier: number;
  dans_fichier_et_ge: number;
  dans_fichier_sans_ge: number;
  ge_hors_fichier: number;
};

export type FuelConsommationResponse = {
  month_year: string | null;
  data: FuelConsommationSite[];
  pagination: Pagination | null;
  available_months: string[];
  kpis: FuelConsommationKpis | null;
  /** Sites affichés mais absents de Gestion des sites (connus de Snowflake / ENOC / fichiers Ops). */
  sites_hors_referentiel?: number;
  sources?: FuelConsommationSources;
  ge_detection?: FuelGeDetection | null;
};

/**
 * Consommation carburant mensuelle par site — automatisée (Snowflake +
 * ENOC), voir sync_fuel_consommation côté backend. Pas d'upload : alimentée
 * par une synchronisation planifiée.
 */
export type FuelGeDetectionFilter =
  | "avec_ge"
  | "sans_ge"
  | "avec_ge_snowflake"
  | "avec_ge_enoc"
  | "vus_seulement_enoc"
  | "vus_seulement_snowflake"
  | "vus_par_les_deux"
  | "sites_dans_fichier"
  | "dans_fichier_et_ge"
  | "dans_fichier_sans_ge"
  | "ge_hors_fichier";

export async function getFuelConsommation(params?: { month?: string; search?: string; country?: string; has_genset?: "true" | "false" | "incomplete"; detection?: FuelGeDetectionFilter; configuration?: FuelConfigurationFilter; page?: number; limit?: number }) {
  const { data } = await api.get<FuelConsommationResponse>(`${BASE}/consommation/`, {
    params: cleanParams(params ?? {}),
  });
  return data;
}

export type FuelConsommationMonthlyPoint = {
  month_year: string;
  nb_sites_ge: number;
  nb_sites_avec_conso: number;
  nb_sites_monitored: number;
  /** null = aucune mesure sur le périmètre (absent ≠ 0). */
  total_conso_snowflake_l: number | null;
  total_enoc_qte_ajoutee_l: number | null;
  total_enoc_nb_demandes: number;
  nb_sites_enoc_ajoutee: number;
  conso_specifique_moy_l_kwh: number | null;
  nb_sites_incomplet: number;
};

export type FuelConsommationTopSite = {
  site_id: string;
  site_name: string | null;
  total_conso_l: number;
  nb_mois_avec_conso: number;
};

export type FuelConsommationDashboardStanKpis = {
  month_year: string;
  sites_ge_valides_stan: number;
  stan_importe: boolean;
};

/** Lot R2 (17/12/2026) : périmètre unique « sites avec GE » (statut GE fixe du référentiel, fichiers de Configuration),
 * le même pour les 7 écrans Fuel. `disponible: false` = référentiel jamais calculé, l'écran garde sa règle propre. */
export type PerimetreGe = {
  disponible: boolean;
  sites_avec_ge: number | null;
  calcules: number;
  hors_perimetre?: number;
  source: string;
  libelle: string;
};

export type FuelConsommationDashboard = {
  perimetre_ge?: PerimetreGe;
  months: string[];
  monthly: FuelConsommationMonthlyPoint[];
  top_sites: FuelConsommationTopSite[];
  total_ge_sites: number;
  available_months: string[];
  ge_detection: FuelGeDetection | null;
  stan_kpis: FuelConsommationDashboardStanKpis | null;
};

/**
 * Vue d'ensemble pour l'onglet Dashboard. Portée de months/monthly/top_sites,
 * par ordre de priorité : from_month+to_month (plage explicite) > month seul
 * (mois choisi dans le header) > par défaut, les 3 derniers mois disponibles
 * (jamais tout l'historique).
 */
export async function getFuelConsommationDashboard(params?: { month?: string; from_month?: string; to_month?: string }) {
  const { data } = await api.get<FuelConsommationDashboard>(`${BASE}/consommation/dashboard/`, {
    params: cleanParams(params ?? {}),
  });
  return data;
}

export type FuelStockSite = {
  site_id: string;
  site_name: string | null;
  typology: string | null;
  site_type: string | null;
  dg_count: string | null;
  power_supply: string | null;
  has_genset: boolean;
  has_genset_snowflake: boolean;
  has_genset_enoc: boolean;
  nb_ge_enoc: number | null;
  stock_snowflake_l: number | null;
  capacity_snowflake_l: number | null;
  stock_snowflake_pct: number | null;
  stock_snowflake_date: string | null;
  quality_status: string | null;
  stock_enoc_l: number | null;
  stock_enoc_date: string | null;
  commentaire: string | null;
};

export type FuelStockKpis = {
  total_sites: number;
  sites_avec_ge: number;
  sites_sans_ge: number;
  sites_avec_stock_snowflake: number;
  sites_avec_stock_enoc: number;
  sites_stock_critique: number;
  sites_stock_alerte: number;
  sites_sans_aucun_stock: number;
};

export type FuelStockResponse = {
  perimetre_ge?: PerimetreGe;
  data: FuelStockSite[];
  pagination: Pagination;
  kpis: FuelStockKpis;
  sources: FuelConsommationSources;
};

/**
 * Stock carburant ACTUEL par site — pas de notion de mois (contrairement à
 * getFuelConsommation), une seule ligne par site remplacée à chaque sync
 * (sync_fuel_stock). Jointure Snowflake (VW_FUEL_REPORT) + ENOC
 * (fuel_level_readings), 2 sources distinctes jamais fusionnées.
 */
export async function getFuelStock(params?: { search?: string; has_genset?: "true" | "false"; page?: number; limit?: number }) {
  const { data } = await api.get<FuelStockResponse>(`${BASE}/stock/`, {
    params: cleanParams(params ?? {}),
  });
  return data;
}

export type FuelCommandeSyntheseRow = {
  label: string;
  is_total_row: boolean;
  nb_sites: number;
  commande_normale_l: number;
  commande_hivernale_l: number;
  total_l: number;
  nb_sites_prev: number;
  commande_normale_prev_l: number;
  commande_hivernale_prev_l: number;
  total_prev_l: number;
  ecart_sites: number;
  ecart_qte_l: number;
  commentaires: string | null;
};

export type FuelCommandeSite = {
  site_id: string;
  site_name: string | null;
  typologie_contractuelle: string | null;
  load_commande: number;
  indoor_outdoor: string | null;
  batch: string | null;
  typologie_facturee: string | null;
  typo_operations: string | null;
  conso_moy_jour_l: number;
  commande_sans_marge_l: number;
  commande_avec_marge_l: number;
  estimation_stock_final_l: number;
};

export type FuelCommandeKpis = {
  total_sites: number;
  total_commande_avec_marge_l: number;
  total_commande_sans_marge_l: number;
  nb_sites_commande_positive: number;
  nb_sites_stock_negatif: number;
};

/** Lot R4 § 4.3 : total du fichier = sites + lignes sans site (plafond cartes, rattrapage) ; CHECK = 0. */
export type FuelCommandeTotaux = {
  total_fichier_l: number | null;
  total_fichier_label: string | null;
  sites_l: number;
  nb_sites: number;
  sans_site: { label: string; total_l: number; motif: string }[];
  sans_site_l: number;
  check_l: number | null;
  statut: "BOUCLE" | "NON_BOUCLE" | "NON_CALCULABLE";
  motif: string | null;
  total_sites_fichier_l: number | null;
  ecart_total_sites_l: number | null;
};

export type FuelCommandeResponse = {
  totaux?: FuelCommandeTotaux | null;
  perimetre_ge?: PerimetreGe;
  month_year: string | null;
  prev_month_year: string | null;
  available_months: string[];
  synthese: {
    categorie: FuelCommandeSyntheseRow[];
    typologie: FuelCommandeSyntheseRow[];
  };
  sites: {
    data: FuelCommandeSite[];
    pagination: Pagination | null;
    kpis: FuelCommandeKpis | null;
  };
};

/**
 * Commande carburant mensuelle — import mensuel brut (pas de synchro
 * automatisée : commande décidée par l'équipe Ops dans un fichier Excel,
 * voir import_commande_fuel côté backend), lecture seule, aucun upload sur
 * cette page.
 */
export async function getFuelCommandes(params?: { month?: string; search?: string; page?: number; limit?: number }) {
  const { data } = await api.get<FuelCommandeResponse>(`${BASE}/commandes/`, {
    params: cleanParams(params ?? {}),
  });
  return data;
}

export type FuelCommandeConfiance = "Élevée" | "Moyenne" | "Faible";

export type FuelCommandeEstimationSite = {
  site_id: string;
  site_name: string | null;
  nb_mois_historique: number;
  sources_historique: string[];
  conso_jour_ponderee_l: number;
  conso_projetee_l: number;
  stock_actuel_l: number | null;
  stock_connu: boolean;
  capacite_cuve_l: number | null;
  commande_sans_marge_l: number;
  commande_avec_marge_l: number;
  plafonnee_par_capacite: boolean;
  stock_final_estime_l: number;
  confiance: FuelCommandeConfiance;
  commande_ops_reference_l: number | null;
};

export type FuelCommandeEstimationKpis = {
  nb_sites: number;
  total_commande_estimee_l: number;
  nb_sites_rupture_prevue: number;
  nb_sites_confiance_faible: number;
  nb_sites_confiance_elevee: number;
  total_commande_ops_reference_l: number | null;
  ops_reference_month: string | null;
};

export type FuelCommandeEstimationResponse = {
  perimetre_ge?: PerimetreGe;
  target_month: string | null;
  source_months: string[];
  marge_pct: number;
  kpis: FuelCommandeEstimationKpis | null;
  sites: FuelCommandeEstimationSite[];
};

/**
 * Estimation carburant du mois suivant — calculée à partir des données
 * automatisées (Consommation + Stock), indépendante de l'import manuel Ops.
 * Voir FuelCommandeEstimationView côté backend pour la méthodologie.
 */
export async function getFuelCommandeEstimation(params?: { marge?: number; search?: string }) {
  const { data } = await api.get<FuelCommandeEstimationResponse>(`${BASE}/commandes/estimation/`, {
    params: cleanParams(params ?? {}),
  });
  return data;
}

// ─── Contrôle CPH (instruction Suivi Carburant / CPH, abaque PRP 50 Hz) ─────
// Calcul au grain site/jour sur la plage EXACTE demandée, côté backend
// (fuel_tracking/services/cph_engine.py). Toute valeur absente reste null.

export type CphRuntimeSource = "DSE" | "REDRESSEUR" | "DAY_DG_ON" | "COMPTEUR_TERRAIN";
export type CphPowerSource = "PRODUCTION_GE" | "DC_REDRESSEUR" | "ESTIMATION_HISTORIQUE_LOAD_AC";
/** Méthodes de la chaîne de repli puissance, dans l'ordre de tentative. */
export type CphPowerMethod = "DIRECT_DSE_PRODUCTION" | "PDC_REDRESSEUR" | "INDOOR_PDC_LOAD_AC";
export type CphStatutCph = "CPH_CALCULE" | "CPH_PARTIEL" | "CPH_NON_CALCULE" | "NON_CONCERNE_SANS_GE";
export type CphStatutRapprochement =
  | "RAPPROCHEMENT_CALCULE" | "RAPPROCHEMENT_NON_CALCULE_STOCK_ABSENT"
  | "RAPPROCHEMENT_NON_CALCULE_MOUVEMENTS_ABSENTS" | "RAPPROCHEMENT_NON_CALCULE_CPH_INCOMPLET";
export type CphAcStatus =
  | "LOAD_AC_QUALIFIE" | "LOAD_AC_MESURE_ZERO" | "LOAD_AC_INDISPONIBLE" | "LOAD_AC_INCOHERENT" | "LOAD_AC_UNITE_SUSPECTE";
export type CphMethodAttempt = {
  tentee: boolean;
  statut: "RETENUE" | "REJETEE" | "ABSENTE" | "NON_APPLICABLE" | "NON_TENTEE";
  valeur_kw: number | null;
  code: string | null;
  motif: string | null;
  detail: string | null;
};
export type CphAcReference = {
  statut: CphAcStatus;
  p_ac_aux_kw: number | null;
  reason: string | null;
  jours_reference: number;
  mesures: number | null;
  reference_dates: string[];
  mediane_ac_brut: number | null;
  mediane_ac_kw: number | null;
  mediane_p_dc_entree_kw: number | null;
  mediane_ecart_brut_kw: number | null;
  jours_ecart_negatif: number;
  unite_brute: string;
  unite_convertie: string;
  diviseur: number;
  candidats: Array<{ date: string; ac_brut: number | null; ac_kw: number | null; p_dc_entree_kw: number | null; points: number | null }>;
};
export type CphPeriodStatus = "COMPLET" | "PARTIEL" | "NON_CALCULE";
// Lot R1 (17/12/2026) : règle UNIQUE du module Fuel → Certifié / Non certifié ; l'ancien verdict (OK / À justifier / À investiguer)
// est publié à côté pendant un mois (statut_ancien).
export type CphReconciliationStatus = "CERTIFIE" | "NON_CERTIFIE" | "DONNEES_INCOMPLETES" | "CPH_NON_CALCULE" | "NON_CONCERNE";
export type CphAncienStatus = "OK" | "A_JUSTIFIER" | "A_INVESTIGUER";
export interface Certification {
  statut: "CERTIFIE" | "NON_CERTIFIE" | "NON_CALCULABLE";
  libelle: string;
  motif: string | null;
  ecart_l: number | null;
  seuil_l: number | null;
  ratio: number | null;
  garde_fou: boolean;
  regle_version: string;
  regle: string;
  drapeaux?: string[];
  /** Mois calculé par le moteur unique : statut du bilan terrain (CERTIFIE, A_QUALIFIER, PERIODE_OUVERTE…). */
  statut_terrain?: string | null;
}
/** Compteur unique d'un mois entier (§ 15.3) : bilans terrain, le même chiffre sur tous les écrans. null hors mois entier. */
export type CompteurUnique = { mois: string; bilans: Record<string, number>; sites: number; sites_certifies: number; statuts?: Record<string, number>; libelles?: Record<string, string> };
/** Résultat du moteur unique pour la ligne (périodes qui finissent après novembre 2026) ; absent avant. */
export type MoteurLigne = {
  type: "MOIS" | "MOIS_MULTIPLES" | "ANALYSE"; statut?: string | null; motif?: string | null;
  conso_l: number | null; conso_theorique_l: number | null; conso_estimee?: boolean | null; mesurable?: boolean | null;
  /** conso comparée − théorique, sur les seuls écarts mesurables (les écrans affichent théorique − conso). */
  ecart_l?: number | null;
  /** Conso du mois hors régularisations d'un mois déjà envoyé : la base de l'écart. `conso_l` reste la conso déclarée. */
  conso_comparee_l?: number | null;
  regularisation_cloture_l?: number | null; regularisation_livraisons_l?: number | null; pertes_regularisees_l?: number | null;
  certification?: string | null; certification_libelle?: string | null; certifie?: boolean | null; non_certifiable?: string | null;
  /** Conso limitée au stock disponible : la cuve est probablement vide, relevé à faire. */
  cuve_vide?: boolean | null;
  /** Bilan terrain qui porte le statut (mois entier) : il peut commencer avant le mois. Écart = conso − théorique. */
  bilan_terrain?: BilanTerrainCourt | null;
  /** Conso calculée négative (livraison manquante ou relevé faux) : la conso est n.d., cette valeur dit de combien. */
  conso_negative_l?: number | null;
  /** Vols et vidanges déclarés dans ENOC sur la période, pas encore validés. */
  vols_a_instruire_l?: number | null;
  /** C8 : une borne au moins n'est pas un relevé réel → ni écart, ni verdict. */
  borne_estimee?: boolean | null; borne_estimee_motif?: string | null;
  /** C10 : conso mesurée entre deux relevés réels (sinon les analyses 2 et 3 n'ont pas de verdict). */
  conso_mesuree?: boolean | null;
  /** A1 : site du tableau que la chaîne de stock ne suit pas (sans cuve, ou absent de la clôture de novembre). */
  hors_chaine?: string | boolean | null;
  releve_a_faire?: boolean | null; livraison_non_confirmee?: boolean | null;
  /** Bilan(s) terrain fermé(s) entre deux relevés réels, à leurs dates : base de la variation mesurée et du DELTA. */
  mesure?: { debut: string; fin: string; bilans?: number; variation_l?: number | null; conso_theorique_l?: number | null } | null;
  /** C8 : le calcul complet de la conso théorique, heures retenues × CPH, sur la fenêtre de la période. */
  theorique_detail?: TheoriqueDetail | null; theorique_comparee_l?: number | null;
};
export type TheoriqueDetail = { litres?: number | null; heures?: number | null; source?: string | null; cph_l_h?: number | null; du?: string | null; au?: string | null;
  motif?: string | null; reserve?: string | null; non_fiable?: boolean };
/** C7 : borne de la chaîne terrain, à sa date et avec sa source réelles ; aucune quantité projetée. */
export type BlocTerrain = { date: string | null; retenue_l: number | null; source: string | null; ref?: string | null; mention?: string | null;
  terrain_l: number | null; gardiennage_l: number | null; fms_l: number | null; jours_ouverts?: number | null; motif?: string | null };
/** § 3.4 : dernier relevé réel connu, même quand il ne ferme pas le mois, et dernier niveau Fuel Sensor. Pour information : aucun calcul ne les lit. */
export type DernierReleve = { date: string | null; quantite_l: number | null; source: string | null; ref?: string | null; mention?: string | null; remarque?: string | null;
  ferme_le_mois?: boolean; motif?: string | null; fms_date?: string | null; fms_l?: number | null };
/** C7 : tickets de refueling refusés comme borne, avec leur motif. */
export type TicketsRefuses = { nb?: number; liste?: Array<{ ref: string | null; jour: string; motif: string }>; libelle?: string | null; motifs?: string | null; motif_nd?: string | null };
/** C11 : une ligne de totaux du tableau détaillé. */
export type LigneTotaux = { cle: "tableau" | "boostes" | "hors_tableau" | "ensemble"; libelle: string; sites: number; note?: string | null;
  totaux: Record<string, Record<string, { total: number | null; sites: number; moyenne?: number | null; comptage?: boolean; oui?: boolean; valeur?: string; autres?: Record<string, number> }>> };
export type BilanTerrainCourt = { debut: string; fin: string; ecart_l: number; seuil_l: number };
/** GE = calculé (DG_COUNT Snowflake > 0) ; SANS_GE = affiché hors calcul carburant, avec motif. */
export type CphPerimetre = "GE" | "SANS_GE";
export type CphDayStatus =
  | "CPH_CALCULE" | "GE_A_L_ARRET" | "RUNTIME_ABSENT" | "PUISSANCE_ABSENTE"
  | "COURBE_ABSENTE" | "PUISSANCE_HORS_PLAFOND" | "CPH_HORS_DOMAINE";

export type CphCurveInfo = {
  curve_id: string;
  label: string;
  status: string;
  prp_kva: number;
  prp_kw: number;
  power_factor: number | null;
  a: number;
  b: number;
  c: number;
  source: string;
};

export type CphSourceEval = {
  availability_pct: number;
  days_valid: number;
  exploitable: boolean;
  rejection: string | null;
};

export type CphReconciliation = {
  observation_start: string;
  observation_end: string;
  stock_initial_l: number | null;
  stock_final_l: number | null;
  livraisons_l: number | null;
  rajouts_l: number | null;
  retraits_l: number | null;
  vols_l: number | null;
  vidanges_l: number | null;
  /** null : site absent de Suivi Conso Fuel, rien à contrôler. */
  livraisons_statut: "LIVRAISONS_ENOC_A_CONTROLER" | "LIVRAISONS_ENOC_RACCORDEES" | null;
  observation_status: string | null;
  import_file: string | null;
  conso_theorique_l: number | null;
  /** null : couverture des heures inconnue. */
  jours_conso_calculee: number | null;
  jours_observation: number;
  conso_stock_l: number | null;
  ecart_l: number | null;
  ecart_pct: number | null;
  statut: CphReconciliationStatus;
  motifs: string[];
  certification?: Certification | null;
  statut_ancien?: CphAncienStatus | null;
  /** Heures de marche de la fenêtre comparée (null si un jour manque). */
  heures_h?: number | null;
  /** CONSO_RETENUE : conso réelle, théorique, heures et CPH de Suivi Conso Fuel (29/12/2026) ; STOCK_CPH : bilan de stock du moteur CPH. */
  source_comparaison?: "CONSO_RETENUE" | "STOCK_CPH";
  heures_source?: string | null;
  heures_comparees_h?: number | null;
  cph_l_h?: number | null;
  /** Les deux termes de l'écart : conso hors régularisation, théorique ramenée à tous les jours de la période. */
  conso_comparee_l?: number | null;
  theorique_comparee_l?: number | null;
  /** Conso ou borne estimée : le chiffre est montré, sans écart ni verdict. */
  conso_estimee?: boolean;
  borne_estimee?: boolean;
  conso_motif?: string | null;
  theorique_motif?: string | null;
  stock_initial_statut?: string | null;
  stock_final_statut?: string | null;
  /** Régularisation d'un mois déjà envoyé, comptée dans la conso de Suivi Conso Fuel mais hors de l'écart. */
  regularisation_l?: number | null;
};

export type CphSiteRow = {
  /** Groupe du site ; null = hors calcul (sans GE). */
  controle?: CphGroupe | null;
  cph_reel_l_h?: number | null;
  cph_reel_motif?: string | null;
  site_id: string;
  site_name: string | null;
  country: string | null;
  zone: string | null;
  kind: "INDOOR" | "OUTDOOR" | null;
  kind_source: string | null;
  grid_supply: string | null;
  off_grid: boolean | null;
  dg_count: number | null;
  ge_label: string | null;
  data_issue: string | null;
  start: string;
  end: string;
  days: number;
  runtime_days: number;
  runtime_total_h: number | null;
  runtime_source_main: CphRuntimeSource | null;
  runtime_source_days: Record<string, number>;
  sources: Record<CphRuntimeSource, CphSourceEval>;
  power_source_main: CphPowerSource | null;
  power_source_days: Record<string, number>;
  p_ge_moy_kw: number | null;
  curve: CphCurveInfo | null;
  curve_reason: string | null;
  cph_days: number;
  cph_moy_l_h: number | null;
  conso_days: number;
  conso_theorique_l: number | null;
  conso_partielle_l: number | null;
  cph_status: CphPeriodStatus;
  extrapolated_days: number;
  day_status_counts: Record<string, number>;
  motifs: string[];
  rapprochement_statut: CphReconciliationStatus;
  rapprochement: CphReconciliation | null;
  observations: number;
  /** Premier point bloquant (null = site entièrement rapproché). */
  blocage?: CphBlocage | null;
  runtime_source_availability_pct?: number | null;
  charge_moy_pct?: number | null;
  /** Correspondance plaque → courbe (statut distinct de la qualité de la courbe). */
  correspondance?: CphCorrespondance | null;
  /** Conso estimée (CPH) vs conso mesurée (capteur) sur les jours communs. */
  comparaison?: CphComparaison;
  mapping_status?: CphMatchStatus | null;
  curve_source_status?: CphCurveSourceStatus | null;
  /** Puissance nominale du GE dans l'inventaire (Base GE, kVA). */
  ge_kva?: number | null;
  /** Motif précis quand la conso estimée n'est pas complète (null = complète). */
  motif_cph?: { code: CphMotifCode; detail: string | null; jours: number } | null;
  /** Statuts séparés : un CPH calculé sans relevé de stock reste CPH_CALCULE. */
  statut_cph?: CphStatutCph;
  perimetre?: CphPerimetre;
  /** Site affiché mais absent de Gestion des sites (connu de Snowflake / ENOC / fichiers Ops). */
  hors_referentiel?: boolean;
  statut_rapprochement_calcul?: CphStatutRapprochement;
  facture_avec_ge?: boolean | null;
  /** On-Grid / Off-Grid (Base GE, sinon Snowflake). */
  site_type?: string | null;
  configuration?: "INDOOR" | "OUTDOOR" | null;
  configuration_fichier?: string | null;
  running_days?: number;
  power_method_main?: CphPowerMethod | null;
  power_method_days?: Partial<Record<CphPowerMethod, number>>;
  blocked_days?: Record<string, { jours: number; runtime_h: number | null; mesuree_l: number | null }>;
  diag_codes?: string[];
  ac_statut?: CphAcStatus | null;
  p_ac_aux_kw?: number | null;
  /** Consommation spécifique (L/kWh) : contrôle de plausibilité, jamais bloquant. */
  conso_specifique?: {
    energie_ge_kwh: number | null; estimee_l_kwh: number | null; mesuree_l_kwh: number | null;
    alerte_estimee: boolean | null; alerte_mesuree: boolean | null; plage_l_kwh: [number, number]; alertes: string[];
  };
};

export type CphMatchStatus =
  | "AUTO_VALIDE_COMPATIBLE" | "VALIDE_MANUELLEMENT" | "A_VALIDER" | "MODELE_AMBIGU" | "COURBE_CPH_MANQUANTE"
  | "TYPE_GE_ABSENT" | "SITE_MULTI_GE" | "REJETE";

export type CphCurveSourceStatus = "VALIDE_CONSTRUCTEUR" | "HISTORIQUE_A_VALIDER" | "ARCHIVE" | "DISTRIBUTEUR";

export type CphMotifCode =
  | "RUNTIME_INDISPONIBLE" | "RUNTIME_NON_QUALIFIE" | "PUISSANCE_INDISPONIBLE" | "PUISSANCE_HORS_LIMITE"
  | "PUISSANCE_NOMINALE_ABSENTE" | "RENDEMENT_REDRESSEUR_INVALIDE" | "COURBE_CPH_MANQUANTE" | "MAPPING_GE_A_VALIDER"
  | "MODELE_GE_AMBIGU" | "SITE_MULTI_GE" | "TYPE_GE_ABSENT" | "PERIODE_INCOMPLETE" | "CONFIGURATION_INCONNUE"
  | "SITE_SANS_GE" | "GE_NON_CONFIRME_SNOWFLAKE";

export type CphCorrespondance = {
  statut: CphMatchStatus;
  mapping_status?: CphMatchStatus;
  curve_source_status?: CphCurveSourceStatus | null;
  score: number | null;
  methode: string | null;
  date: string | null;
  valide_par: string | null;
  courbe_id: string | null;
  courbe_statut: string | null;
  mapping_id: number | null;
  motif: string | null;
};

export type CphConsoStatus = "CONSO_ESTIMEE_NON_CALCULEE" | "MESURE_ABSENTE" | "CERTIFIE" | "NON_CERTIFIE" | "NON_CONCERNE_SANS_GE";

export type CphComparaison = {
  conso_mesuree_l: number | null;
  jours_mesure: number;
  jours_communs: number;
  conso_estimee_communs_l: number | null;
  conso_mesuree_communs_l: number | null;
  ecart_l: number | null;
  ecart_pct: number | null;
  statut: CphConsoStatus;
  motif: string | null;
};

export type CphBlocage = { code: string; etape: "cph" | "rapprochement"; label: string; detail: string | null };

export type CphDay = {
  date: string;
  runtime_h: number | null;
  runtime_source: CphRuntimeSource | null;
  runtime_motifs: string[];
  raw: Record<CphRuntimeSource, number | null>;
  p_ge_kw: number | null;
  power_source: CphPowerSource | null;
  power_detail: string | null;
  p_dc_input_kw: number | null;
  p_ac_aux_kw: number | null;
  curve_id: string | null;
  charge_pct: number | null;
  cph_l_h: number | null;
  conso_l: number | null;
  measured_l?: number | null;
  motif_code?: CphMotifCode | null;
  extrapolated: boolean;
  status: CphDayStatus;
  motifs: string[];
  /** Chaîne de repli puissance du jour : chaque méthode tentée, retenue ou rejetée. */
  power_method?: CphPowerMethod | null;
  power_trace?: Record<CphPowerMethod, CphMethodAttempt> | null;
  power_raw?: { production_kwh: number | null; p_dse_kw: number | null; p_dc_kw: number | null; rendement: number | null; ac_avg_brut: number | null } | null;
  power_rejection_codes?: string[];
  power_cap_kw?: number | null;
  selected_power_kw?: number | null;
  rejection_reasons?: string[];
};

export type CphSiteDetail = CphSiteRow & {
  ac_reference: CphAcReference | null;
  batterie?: string;
  periode?: CphPeriodeInfo;
  reconciliations: CphReconciliation[];
  daily: CphDay[];
};

/** Lecture simple du Contrôle CPH (29/12/2026) : chaque site avec GE est dans un seul groupe. */
export type CphGroupe = "SURCONSO" | "SOUS_CONSO" | "BILAN_A_QUALIFIER" | "DANS_SEUIL" | "NON_CONTROLE";
/** Totaux des seuls sites comparés au stock ; null si aucun ne l'est (jamais 0). */
export type CphControle = {
  sites_compares: number;
  sites_non_controles: number;
  conso_stock_l: number | null;
  conso_theorique_l: number | null;
  ecart_l: number | null;
  ecart_pct: number | null;
  heures_h: number | null;
  sites_cph?: number;
  /** Part des sites affichés (mêmes filtres) qui ont un verdict. */
  part_controlee_pct?: number | null;
  /** Conso réelle ÷ heures de marche. */
  cph_reel_l_h: number | null;
  cph_theorique_l_h: number | null;
  cph_ecart_pct: number | null;
  groupes: Record<CphGroupe, { sites: number; ecart_l: number | null }>;
};

export type CphSynthesis = {
  controle?: CphControle;
  /** Sites avec GE confirmé (base de tous les indicateurs CPH). */
  sites: number;
  sites_total?: number;
  sites_sans_ge?: number;
  sites_ge_a_confirmer?: number;
  cph_calcules: number;
  conso_theorique_complete: number;
  cph_non_calcule: number;
  rapprochements_calcules: number;
  certification_unique?: CompteurUnique | null;
  /** Période libre à partir de décembre 2026 : dans / hors seuil, jamais « certifié ». */
  analyse?: boolean;
  /** Écart calculé mais non certifiable (borne ou livraison estimée) : compté dans les données incomplètes. */
  non_certifiables?: number;
  certifies: number;
  non_certifies: number;
  ancien_statut?: Record<CphAncienStatus, number>;
  changent_de_statut?: number;
  donnees_incompletes: number;
  rapprochement_cph_non_calcule: number;
  blocages?: Array<{ code: string; etape: "cph" | "rapprochement"; label: string; sites: number }>;
  conso?: {
    sites_estimee_complete: number;
    sites_estimee_partielle: number;
    sites_estimee_non_calculee: number;
    total_estimee_complete_l: number | null;
    sites_mesure: number;
    total_mesuree_l: number | null;
    sites_compares: number;
    statuts: Partial<Record<CphConsoStatus, number>>;
  };
  correspondances?: Partial<Record<CphMatchStatus, number>>;
  courbes_appliquees?: Partial<Record<CphCurveSourceStatus, number>>;
  motifs_cph?: Partial<Record<CphMotifCode, number>>;
  alertes_sfc?: { estimee: number; mesuree: number };
  couvertures?: CphCouverture[];
  diagnostic_blocages?: CphDiagnosticBlocage[];
  statuts_cph?: Partial<Record<CphStatutCph, number>>;
  statuts_rapprochement_calcul?: Partial<Record<CphStatutRapprochement, number>>;
  methodes_puissance?: Partial<Record<CphPowerMethod, number>>;
  load_ac_statuts?: Partial<Record<CphAcStatus, number>>;
};

/** KPI de couverture : jamais un « taux de couverture » unique et ambigu. */
export type CphCouverture = {
  code: "conso_mesuree" | "runtime" | "mapping" | "puissance" | "cph" | "rapprochement";
  label: string;
  numerateur: number;
  denominateur: number;
  pct: number | null;
  definition: string;
};

export type CphDiagnosticBlocage = {
  code: string;
  label: string;
  type: "jour" | "site";
  bloquant: boolean;
  sites: number;
  jours: number;
  runtime_h: number | null;
  conso_mesuree_l: number | null;
  volume_potentiel_l: number | null;
  sites_volume_potentiel: number;
  filtre: { diag: string };
};

export type CphPeriodeInfo = { incomplete: boolean; donnees_jusqu_au: string | null; jours_sans_donnees: number };

export type CphMeta = {
  abaque_file: string | null;
  abaque_imported_at: string | null;
  rule_version: string;
  enoc_deliveries_connected: boolean;
  facts_last_date: string | null;
  facts_last_sync: { status: string; at: string | null; error: string | null } | null;
  curves_total: number;
  curves_usable: number;
  mappings_total: number;
  mappings_validated: number;
  max_period_days: number;
  observations_last_import?: { file_name: string; at: string; rows_imported: number; rows_rejected: number } | null;
  mappings_by_status?: Partial<Record<CphMatchStatus, number>>;
  facts_age_days?: number | null;
  facts_stale?: boolean;
  stale_after_days?: number;
  last_sync_failed?: boolean;
  last_sync_error?: string | null;
  can_validate?: boolean;
};

export type CphPeriodResponse = {
  cible_verdict?: CphCibleVerdict;
  /** Lot R3 § 3.3 : base de comparaison — conso retenue de Suivis Consommations (mois entier) ou bilan de stock CPH (période libre). */
  comparaison?: { source: "CONSO_RETENUE" | "STOCK_CPH"; libelle: string; motif: string | null; bilans_terrain?: boolean; /** Sites dont un relevé ENOC est encore lu en tâche de fond. */ sources_en_attente?: number } | null;
  perimetre_ge?: PerimetreGe;
  start: string;
  end: string;
  days: number;
  synthesis: CphSynthesis;
  data: CphSiteRow[];
  pagination: Pagination;
  filters: { perimetres?: Partial<Record<CphPerimetre, number>>; runtime_sources: string[]; power_sources: string[]; power_methods?: string[]; zones: string[]; countries: string[] };
  meta: CphMeta;
  periode?: CphPeriodeInfo;
  /** Sites affichés mais absents de Gestion des sites (à importer). */
  sites_hors_referentiel?: number;
};

export type CphFilters = {
  start: string;
  end: string;
  country?: string;
  zone?: string;
  site?: string;
  runtime_source?: string;
  power_source?: string;
  statut?: string;
  cph_status?: string;
  blocage?: string;
  statut_conso?: string;
  correspondance?: string;
  curve_source_status?: string;
  motif_cph?: string;
  dispo_runtime?: string;
  alerte_sfc?: string;
  statut_cph?: string;
  statut_rapprochement_calcul?: string;
  power_method?: string;
  configuration?: string;
  diag?: string;
  perimetre?: string;
  hors_referentiel?: string;
  controle?: CphGroupe;
  tri?: "priorite";
};

export async function getCphPeriod(params: CphFilters & { page?: number; limit?: number }) {
  const { data } = await api.get<CphPeriodResponse>(`${BASE}/cph/`, { params: cleanParams(params) });
  return data;
}

export async function getCphSiteDetail(siteId: string, params: { start: string; end: string }) {
  const { data } = await api.get<CphSiteDetail>(`${BASE}/cph/sites/${encodeURIComponent(siteId)}/`, { params });
  return data;
}

export async function exportCph(kind: "controle" | "anomalies", params: CphFilters) {
  const { data } = await api.get(`${BASE}/cph/export/${kind}/`, { params: cleanParams(params), responseType: "blob" });
  return data as Blob;
}

export type CphObservationImportResult = {
  id: number;
  file_name: string;
  rule_version: string;
  rows_total: number;
  rows_imported: number;
  rows_rejected: number;
  errors: Array<{ line: number; site_id: string | null; error: string }>;
};

export async function importCphObservations(file: File) {
  const fd = new FormData();
  fd.append("file", file);
  const { data } = await api.post<CphObservationImportResult>(`${BASE}/cph/observations/import/`, fd, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

export type CphReferentielCurve = {
  curve_id: string;
  manufacturer: string;
  model: string;
  variant: string;
  prp_kva: number;
  prp_kw: number;
  power_factor: number | null;
  conso_50_l_h: number;
  conso_75_l_h: number;
  conso_100_l_h: number;
  a: number;
  b: number;
  c: number;
  status: string;
  curve_source_status?: CphCurveSourceStatus;
  is_usable: boolean;
  business_approved: boolean;
  business_approved_by: string | null;
  business_approved_at: string | null;
  source: string;
  source_url: string;
  note: string;
};

export type CphReferentielMapping = {
  id: number;
  inventory_label: string;
  inventory_kva: number | null;
  site_count: number | null;
  abaque_status: string;
  action_required: string;
  candidates: CphReferentielCurve[];
  validated_curve_id: string | null;
  validated_by: string | null;
  validated_at: string | null;
  validation_comment: string;
  match_status?: CphMatchStatus;
  match_score?: number | null;
  match_method?: string;
  match_reasons?: string[];
  matched_at?: string | null;
  history?: Array<{
    old_status: string; new_status: string; old_curve_id: string; new_curve_id: string; score: number | null;
    rule: string; changed_by: string | null; changed_at: string; comment: string;
  }>;
};

export type CphReferentiel = {
  can_validate: boolean;
  curves: CphReferentielCurve[];
  mappings: CphReferentielMapping[];
};

export type CphAbaqueImportResult = {
  file_name: string;
  curves: number;
  status_counts: Record<string, number>;
  mappings: number;
  warnings: string[];
  validations_reset: string[];
};

export async function importCphAbaque(file: File) {
  const fd = new FormData();
  fd.append("file", file);
  const { data } = await api.post<CphAbaqueImportResult>(`${BASE}/cph/abaque/import/`, fd, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

export async function getCphReferentiel() {
  const { data } = await api.get<CphReferentiel>(`${BASE}/cph/referentiel/`);
  return data;
}

// Lot R3 (addendum PO-1 § 3) : cible des verdicts.
export type CphCibleVerdict = { sites_avec_verdict: number; sites_avec_ge: number; pct: number | null; cible_pct: number; cible_statut: string; atteinte: boolean | null; denominateur: string };

export async function validateCphMapping(id: number, curveId: string, comment: string) {
  const { data } = await api.post(`${BASE}/cph/mappings/${id}/validate/`, { curve_id: curveId, comment });
  return data;
}

export async function autoMatchCphMappings(resetRemovals = false) {
  const { data } = await api.post<{ counts: Record<string, number> }>(`${BASE}/cph/mappings/auto-match/`, { reset_removals: resetRemovals });
  return data;
}

export async function unvalidateCphMapping(id: number, comment = "") {
  const { data } = await api.post(`${BASE}/cph/mappings/${id}/unvalidate/`, { comment });
  return data;
}

export async function approveCphCurve(curveId: string, comment: string) {
  const { data } = await api.post(`${BASE}/cph/curves/${encodeURIComponent(curveId)}/approve/`, { comment });
  return data;
}

export async function revokeCphCurve(curveId: string) {
  const { data } = await api.post(`${BASE}/cph/curves/${encodeURIComponent(curveId)}/revoke/`);
  return data;
}

// ─────────────────────────────────────────────────────────────────────────────
// Registre unifié de stock carburant (Phase 1) — /fuel-tracking/stock/registre/…
// Stock retenu = relevé VALIDÉ, converti en litres (cuve validée), contrôlé contre
// la capacité. Une valeur absente reste null (jamais 0). Snowflake = information
// technique, jamais retenu.
// ─────────────────────────────────────────────────────────────────────────────

export type StockSource = "ENOC" | "LOLIFORCE" | "SCSS" | "SNOWFLAKE" | "CLOSING";
export type ConversionMethod = "DIRECT_LITERS" | "TANK_CURVE" | "GEOMETRIC_CALCULATION" | "CALIBRATED" | "NONE";
export type ConversionStatus = "VALID" | "GEOMETRIC_ONLY" | "PENDING_TANK_MAPPING" | "INVALID";
export type ObsValidationStatus = "PENDING" | "VALIDATED" | "REJECTED" | "NON_EXPLOITABLE";
export type RegistryStatut = "RETENU" | "INDISPONIBLE" | "AUCUNE_DONNEE";
export type RegistryMessage = { code: string; message: string };

export type RegistryMovementSummary = {
  id: number;
  movement_type: string | null;
  movement_datetime: string | null;
  quantity_l: number | null;
  requested_quantity_l: number | null;
  status: string;
  proof_reference: string | null;
  ticket_reference: string | null;
  source_type: string;
};

export type DisplayStatus = "AUTO_VALIDE" | "VALIDE_MANUELLEMENT" | "A_TRAITER" | "REJETE" | "NON_EXPLOITABLE";
export type TankAssignmentStatus = "VALIDEE" | "PROPOSEE" | "A_CONFIRMER" | "INCOMPLETE" | "PLUSIEURS_CUVES_A_IDENTIFIER" | "REJETEE";
export type IssueDetail = { code: string; anomalie: string; regle: string; action: string; action_type: string };

export type StockRegistryRow = {
  site_id: string;
  site_name: string | null;
  pays: string | null;
  typologie: string | null;
  zone: string | null;
  environnement: string;
  raccordement: string;
  ge: string;
  solaire: string;
  profil_energetique: string;
  conversion_rule: string | null;
  volume_geometric_l: number | null;
  volume_calibrated_l: number | null;
  statut_releve: DisplayStatus | null;
  issue_codes: string[];
  modele_cuve: string | null;
  modele_statut: string | null;
  tank_statuses: TankAssignmentStatus[];
  gardiennage_attendu: string | null;
  stock_l: number | null;
  source: StockSource | null;
  observation_id: number | null;
  observation_datetime: string | null;
  age_hours: number | null;
  level_raw: string | null;
  level_unit: "L" | "CM" | null;
  conversion_method: ConversionMethod | null;
  conversion_status: ConversionStatus | null;
  validation_status: ObsValidationStatus | null;
  capacity_l: number | null;
  fill_pct: number | null;
  statut: RegistryStatut;
  unavailable_reason: string | null;
  alerts: string[];
  pending_count: number;
  tanks_total: number;
  tanks_validated: number;
  last_validated_movement: RegistryMovementSummary | null;
  last_movement: RegistryMovementSummary | null;
  /** Vue compacte : anomalie principale et prochaine action en clair (null = rien à faire / aucun relevé). */
  anomalie?: string | null;
  prochaine_action?: string | null;
  prochaine_action_type?: "OPEN_TANK" | "OPEN_HISTORY" | "VALIDATE_OBS" | "SET_GUARD" | "MAP_ENOC" | null;
};

export type StockRegistryKpis = {
  sites_total: number;
  denominateur: string;
  sites_cuve_validee: number;
  cuves_par_statut: Record<string, number>;
  sites_stock_retenu: number;
  sites_indisponible: number;
  sites_sans_donnee: number;
  releves_a_valider: number;
  sites_conflit: number;
  cuves_validees: number;
  cuves_a_valider: number;
  imports_a_valider: number;
  /** Absent sur un backend antérieur (repli : sites_indisponible). */
  sites_action_requise?: number;
};

export type StockRegistryResponse = {
  perimetre_ge?: PerimetreGe;
  data: StockRegistryRow[];
  pagination: Pagination;
  kpis: StockRegistryKpis;
  alert_labels: Record<string, string>;
  statut_labels: Record<string, string>;
  can_validate: boolean;
  regles: { tolerance_capacite_pct: number; comparaison: string; snowflake: string; stock_retenu: string; profil_energetique: string };
};

export type StockRegistryParams = {
  search?: string;
  statut?: RegistryStatut | "";
  alerte?: string;
  source?: string;
  gardiennage?: string;
  action_requise?: boolean;
  tri?: "priorite";
  page?: number;
  limit?: number;
};

export async function getStockRegistry(params: StockRegistryParams) {
  const { data } = await api.get<StockRegistryResponse>(`${BASE}/stock/registre/`, { params: cleanParams(params) });
  return data;
}

export type StockObservation = {
  id: number;
  source_type: StockSource;
  source_event_id: string;
  tank_id: string | null;
  observation_datetime: string;
  level_raw: string | null;
  level_value: number | null;
  level_unit: "L" | "CM" | null;
  level_liters: number | null;
  conversion_method: ConversionMethod;
  conversion_status: ConversionStatus;
  conversion_message: string | null;
  capacity_l: number | null;
  hour_meter: number | null;
  source_user: string | null;
  source_reference: string | null;
  guard_scope_status: string | null;
  comment: string | null;
  proof_reference: string | null;
  validation_status: ObsValidationStatus;
  validation_reason: string | null;
  review_flags: RegistryMessage[];
  validated_by: string | null;
  validated_at: string | null;
  batch_id: number | null;
  statut_releve: DisplayStatus;
  issues: IssueDetail[];
  volume_geometric_l: number | null;
  volume_calibrated_l: number | null;
  declared_liters: number | null;
  level_cm: number | null;
  cm_liters_gap_l: number | null;
  fill_pct: number | null;
  conversion_rule: string | null;
  tank_model_ref: string | null;
};

export type StockMovement = {
  id: number;
  source_type: string;
  source_event_id: string;
  movement_type: string | null;
  movement_datetime: string | null;
  requested_quantity_l: number | null;
  quantity_l: number | null;
  counterpart_site_id: string | null;
  tank_id: string | null;
  level_before_raw: string | null;
  level_after_raw: string | null;
  hour_meter_before: number | null;
  hour_meter_after: number | null;
  supplier: string | null;
  ticket_reference: string | null;
  delivery_note: string | null;
  proof_reference: string | null;
  source_user: string | null;
  source_status: string | null;
  status: "DECLARED" | "CLOSED" | "VALIDATED" | "REJECTED";
  alerts: RegistryMessage[];
  comment: string | null;
  validation_reason: string | null;
  validated_by: string | null;
  validated_at: string | null;
  batch_id: number | null;
  raw_operation_type: string | null;
  source_category: string | null;
  mapping_rule: string | null;
  retained_in_stock: boolean;
  movement_direction?: "IN" | "OUT" | null;
  impact_stock_l?: number | null;
  transfer_id?: string | null;
  integration_status?: EnocIntegrationStatus | null;
  quality_status?: string | null;
  quality_missing?: string[];
  date_source_used?: EnocDateSource | null;
};

export type TankShape = "HORIZONTAL_CYLINDER" | "VERTICAL_CYLINDER" | "RECTANGULAR" | "HORIZONTAL_ELLIPTICAL" | "CUSTOM_CURVE";

export type TankFamily = "h-circ" | "h-elli" | "h-oblo" | "v-cyl" | "v-tronc" | "rect";

export type StockTank = {
  id: number;
  site_id: string;
  tank_id: string;
  shape: TankShape | null;
  shape_family: TankFamily | null;
  dimension_1_cm: number | null;
  dimension_2_cm: number | null;
  dimension_3_cm: number | null;
  bottom_profile: string | null;
  bottom_z_cm: number | null;
  top_profile: string | null;
  top_z_cm: number | null;
  length_m: number | null;
  width_m: number | null;
  height_m: number | null;
  diameter_m: number | null;
  capacity_l: number | null;
  capacity_plate_l: number | null;
  capacity_plate_source: string | null;
  geometric_capacity_l: number | null;
  calibration_k: number | null;
  plate_gap_pct: number | null;
  plate_coherent: boolean | null;
  physical_height_cm: number | null;
  calibration_curve: Array<[number, number]> | null;
  calibration_validated: boolean;
  source_type: string;
  source_batch_id: number | null;
  source_file: string | null;
  source_sheet: string | null;
  source_row: number | null;
  proof_reference: string | null;
  serial_number: string | null;
  number_of_tanks_on_site: number | null;
  observed_at: string | null;
  tank_model_id: string | null;
  tank_model_label: string | null;
  model_match_status: "NONE" | "PROPOSED" | "CONFIRMED" | "REJECTED";
  validation_status: TankAssignmentStatus;
  validation_reason: string | null;
  validated_by: string | null;
  validated_at: string | null;
  active: boolean;
  comment: string | null;
};

export type GuardComparison = {
  status: "COHERENT" | "STOCK_CONFLICT" | "NOT_COMPARABLE";
  reason: string | null;
  ecart_l?: number;
  tolerance_l?: number;
  tank_id: string | null;
  loliforce: { id: number; datetime: string; level_l: number | null; raw: string | null };
  scss: { id: number; datetime: string; level_l: number | null; raw: string | null };
};

export type RetainedStock = {
  stock_l: number | null;
  source_type: StockSource | null;
  observation_datetime: string | null;
  age_hours: number | null;
  level_raw: string | null;
  level_unit: string | null;
  conversion_method: ConversionMethod | null;
  validation_status: ObsValidationStatus | null;
  capacity_l: number | null;
  fill_pct: number | null;
  unavailable_reason: string | null;
};

export type StockSiteHistory = {
  site: { site_id: string; name: string | null; installed_typology?: string | null; zone?: string | null };
  retenu: RetainedStock | null;
  observations: StockObservation[];
  mouvements: StockMovement[];
  comparaisons: GuardComparison[];
  cuves: StockTank[];
  gardiennage: Array<{ id: number; provider: string; active_from: string; active_to: string | null; comment: string | null }>;
  snowflake_technique: { stock_l: number | null; capacity_l: number | null; date: string | null; quality_status: string | null; note: string } | null;
  corrections: Array<{
    id: number; entity: string; entity_id: number; action: string; field: string | null;
    old_value: string | null; new_value: string | null; reason: string; author: string | null; created_at: string;
  }>;
  can_validate: boolean;
};

export async function getStockSiteHistory(siteId: string) {
  const { data } = await api.get<StockSiteHistory>(`${BASE}/stock/registre/${encodeURIComponent(siteId)}/`);
  return data;
}

export async function decideStockObservation(id: number, decision: "valider" | "rejeter", reason: string) {
  const { data } = await api.post<StockObservation>(`${BASE}/stock/observations/${id}/${decision}/`, { reason });
  return data;
}

export async function decideStockMovement(id: number, decision: "valider" | "rejeter", reason: string) {
  const { data } = await api.post<StockMovement>(`${BASE}/stock/mouvements/${id}/${decision}/`, { reason });
  return data;
}

export type TankPatch = Partial<Pick<StockTank, "shape_family" | "dimension_1_cm" | "dimension_2_cm" | "dimension_3_cm" | "bottom_profile"
  | "bottom_z_cm" | "top_profile" | "top_z_cm" | "capacity_plate_l" | "capacity_plate_source" | "serial_number" | "number_of_tanks_on_site"
  | "proof_reference" | "comment" | "model_match_status">> & {
  tank_model?: string | null;
  validate?: boolean;
  reason: string;
};

export async function patchStockTank(id: number, patch: TankPatch) {
  const { data } = await api.patch<StockTank & { releves_reconvertis: number }>(`${BASE}/stock/cuves/${id}/`, patch);
  return data;
}

export async function createStockTank(body: TankPatch & { site_id: string; tank_id: string }) {
  const { data } = await api.post<StockTank>(`${BASE}/stock/cuves/`, body);
  return data;
}

export async function createGuardScope(body: { site_id: string; provider: "LOLIFORCE" | "SCSS"; active_from: string; active_to?: string; reason: string }) {
  const { data } = await api.post(`${BASE}/stock/gardiennage/`, body);
  return data;
}

export type ImportSourceType = "ENOC" | "LOLIFORCE" | "SCSS" | "CLOSING" | "HISTORICAL_REFUELING" | "TANK_MODELS" | "TARGET_FUEL" | "TERRAIN_MENSUEL" | "BASE_GE" | "BASE_CUVES" | "FIABILITE_CAPTEURS";
export type ImportBatchStatus = "RECEIVED" | "PROCESSING" | "VALIDATION_REQUIRED" | "ACCEPTED" | "REJECTED" | "FAILED";

export type StockImportBatch = {
  id: number;
  source_type: ImportSourceType;
  file_name: string;
  file_hash: string;
  file_size: number | null;
  origin: string;
  status: ImportBatchStatus;
  status_message: string | null;
  duplicate_of: number | null;
  relaunch_of: number | null;
  relaunch_reason: string | null;
  rows_total: number;
  rows_accepted: number;
  rows_warning: number;
  rows_rejected: number;
  rows_pending: number;
  rows_duplicate: number;
  summary: Record<string, unknown>;
  received_at: string;
  processed_at: string | null;
  received_by: string | null;
  declared_period_start?: string | null;
  declared_period_end?: string | null;
  mapping_version?: string | null;
};

export type StockImportListResponse = {
  data: StockImportBatch[];
  pagination: Pagination;
  repertoire: { monte: boolean; sous_dossiers: string[] };
};

export async function getStockImports(params: { page?: number; limit?: number; source_type?: string; statut?: string }) {
  const { data } = await api.get<StockImportListResponse>(`${BASE}/stock/imports/`, { params: cleanParams(params) });
  return data;
}

export type TargetCalcStatut = "target" | "non_facturee" | "non_calculable";
export type TargetCalcSite = {
  site_id: string;
  site_id_fichier: string;
  site_connu: boolean;
  typologie_facturee: string | null;
  puissance_facturee: number | null;
  redevance_fuel: string | null;
  statut: TargetCalcStatut;
  methode: string | null;
  target_annuel_l: number | null;
  target_mensuel_l: number | null;
  motif: string | null;
  alertes: string[];
};
export type TargetsCalcResponse = {
  fichier: {
    id: number;
    file_name: string;
    received_at: string;
    date_facture: string | null;
    sites: number | null;
    redevance_oui: number | null;
    redevance_non_facturee: number | null;
    targets_new?: number | null;
    targets_new_sans_redevance?: number | null;
    targets_kpis_sans_redevance?: number | null;
    onglet_new_target?: boolean | null;
    targets_kpis: number | null;
    targets_abaque: number | null;
    non_calculables: number | null;
    sites_inconnus: number | null;
  } | null;
  regle: string;
  data: TargetCalcSite[];
  pagination: Pagination;
};

/** Fichier « Fuel & Grid Targets » en vigueur et, par site, typologie / puissance facturées et target fuel calculé. */
export async function getTargetsCalc(params: { q?: string; filtre?: "tous" | TargetCalcStatut; page?: number; limit?: number }) {
  const { data } = await api.get<TargetsCalcResponse>(`${BASE}/stock/targets-calcules/`, { params: cleanParams(params) });
  return data;
}

export async function uploadStockImport(file: File, sourceType: Exclude<ImportSourceType, "ENOC">) {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("source_type", sourceType);
  const { data } = await api.post<StockImportBatch>(`${BASE}/stock/imports/`, fd, { headers: { "Content-Type": "multipart/form-data" } });
  return data;
}

export type StockImportRow = {
  id: number;
  sheet_name: string | null;
  row_number: number;
  site_id_raw: string | null;
  site_id_resolved: string | null;
  event_datetime: string | null;
  validation_status: "ACCEPTED" | "WARNING" | "REJECTED" | "PENDING";
  messages: RegistryMessage[];
  raw_payload: Record<string, unknown>;
};

export async function getStockImportRows(id: number, params: { page?: number; limit?: number; statut?: string }) {
  const { data } = await api.get<{ batch: StockImportBatch; data: StockImportRow[]; pagination: Pagination }>(
    `${BASE}/stock/imports/${id}/lignes/`, { params: cleanParams(params) },
  );
  return data;
}

export async function relaunchStockImport(id: number, reason: string) {
  const { data } = await api.post<StockImportBatch>(`${BASE}/stock/imports/${id}/relancer/`, { reason });
  return data;
}

// « À traiter — actions requises »
export type WorkQueueCounter = { key: string; label: string; description: string; count: number };
export type WorkQueueItem = {
  site_id: string;
  date: string | null;
  source: string;
  anomalie: string;
  valeur_brute: string;
  attendu: string;
  regle: string;
  action: string;
  action_type: "OPEN_TANK" | "OPEN_HISTORY" | "VALIDATE_OBS" | "SET_GUARD" | "MAP_ENOC" | "RECONCILE_ENOC";
  ref: { observation_id?: number; tank_id?: number; tank?: string; movement_id?: number; raw_value?: string; enoc_id?: number };
  count: number;
  message: string;
};

export async function getStockWorkQueueCounters() {
  const { data } = await api.get<{ counters: WorkQueueCounter[]; can_validate: boolean }>(`${BASE}/stock/a-traiter/`);
  return data;
}

export async function getStockWorkQueue(categorie: string, params: { page?: number; limit?: number; search?: string }) {
  const { data } = await api.get<{ categorie: string; label: string; data: WorkQueueItem[]; pagination: Pagination; can_validate: boolean }>(
    `${BASE}/stock/a-traiter/`, { params: cleanParams({ categorie, ...params }) },
  );
  return data;
}

// Classification versionnée des types d'opération ENOC
export type EnocTypeRow = {
  raw_value: string;
  count: number;
  statuts: Record<string, number>;
  avec_operation: number;
  suggestion: string | null;
  exemples: string[];
  categorie: string;
  version: number | null;
  configure: boolean;
  versions: number;
  commentaire: string | null;
};

export async function getEnocTypes() {
  const { data } = await api.get<{ data: EnocTypeRow[]; categories: Array<{ key: string; label: string }>; can_validate: boolean; regles: string[] }>(
    `${BASE}/stock/enoc/types/`,
  );
  return data;
}

export async function setEnocType(raw_value: string, category: string, reason: string) {
  const { data } = await api.post(`${BASE}/stock/enoc/types/`, { raw_value, category, reason });
  return data;
}

// Bibliothèque des modèles de cuves (calculateur de Steve)
export type TankModelRow = {
  tank_model_id: string;
  country: string | null;
  source_file: string | null;
  source_sheet: string | null;
  source_row: number | null;
  source_label: string | null;
  shape_code: TankFamily | null;
  shape_label: string | null;
  nominal_capacity_l: number | null;
  dimension_1_cm: number | null;
  dimension_2_cm: number | null;
  dimension_3_cm: number | null;
  bottom_profile: string | null;
  bottom_z_cm: number | null;
  top_profile: string | null;
  geometric_full_l: number | null;
  calibration_k: number | null;
  plate_gap_pct: number | null;
  model_status: "COMPLET" | "A_CONFIRMER" | "INCOMPLET";
  status_reason: string | null;
  geometric_formula_version: string | null;
  sites: number;
};

export async function getTankModels() {
  const { data } = await api.get<{ data: TankModelRow[]; familles: Record<string, string>; profils: Record<string, string>; version_moteur: string }>(
    `${BASE}/stock/modeles-cuves/`,
  );
  return data;
}


// ── ENOC : mouvements qualifiés (contrat canonique, qualification, rapprochement) ──────────────────

export type EnocExecutionState =
  | "DEMANDE" | "APPROUVEE" | "TERMINEE" | "QUANTITE_REELLE_MANQUANTE" | "PREUVE_MANQUANTE"
  | "A_RAPPROCHER" | "ELIGIBLE_STOCK_REEL" | "REJETEE" | "NATURE_A_QUALIFIER" | "TRANSFERT_A_COMPLETER";

export type EnocAlert = { code: string; message: string; blocking?: boolean };

export type EnocIntegrationStatus = "INTEGRE" | "NON_INTEGRABLE" | "HISTORIQUE_NON_VERIFIABLE";
export type EnocDateSource = "DATE_REELLE" | "DATE_VALIDATION" | "AUCUNE_DATE";

export type EnocMovementRow = {
  id: number;
  enoc_reference: string | null;
  enoc_request_id: string | null;
  lien_enoc: string | null;
  site_id: string | null;
  site_id_brut: string | null;
  site_connu: boolean;
  site_name: string | null;
  country: string | null;
  zone: string | null;
  type_brut: string | null;
  type_famille: "TOTAL_CARD" | "PONCTION" | "TRUCK" | "AUTRE";
  statut_brut: string | null;
  qualification: string;
  etat: EnocExecutionState;
  rapprochement: "NON_REQUIS" | "A_RAPPROCHER" | "RAPPROCHE" | "CERTIFIE" | "REJETE";
  impact_stock: boolean;
  impact_conso: boolean;
  motif: string;
  conditions_manquantes: string[];
  alertes: EnocAlert[];
  bloquant: boolean;
  date_reelle: string | null;
  date_prevue: string | null;
  date_demande: string | null;
  date_approbation: string | null;
  date_cloture: string | null;
  quantite_demandee_l: number | null;
  quantite_approuvee_l: number | null;
  quantite_reelle_l: number | null;
  unite: string | null;
  niveau_avant_l: number | null;
  niveau_apres_l: number | null;
  niveau_avant_cm: number | null;
  niveau_apres_cm: number | null;
  compteur_avant_h: number | null;
  compteur_apres_h: number | null;
  technicien: string | null;
  valideur: string | null;
  cloture_par: string | null;
  commentaire: string | null;
  nb_preuves: number;
  preuves: string[];
  fournisseur: string | null;
  bon_livraison: string | null;
  camion: string | null;
  nb_operations: number;
  rapproche_par: string | null;
  rapproche_le: string | null;
  motif_rapprochement: string | null;
  element_rapprochement: string | null;
  synchronise_le: string | null;
  // Ponction : site_id principal = destinataire, « Site source » = source ; volume comptable = quantité approuvée
  transfer_id: string | null;
  statut_transfert: "NON_APPLICABLE" | "TRANSFERT_A_COMPLETER" | "COMPTABILISE" | "REJETE";
  site_source: string | null;
  site_source_connu: boolean;
  site_destinataire: string | null;
  niveau_source_avant_l: number | null;
  niveau_source_apres_l: number | null;
  niveau_source_avant_cm: number | null;
  niveau_source_apres_cm: number | null;
  variation_source_l: number | null;
  ecart_controle_l: number | null;
  impact_source_l: number | null;
  impact_destinataire_l: number | null;
  bon_transfert: string | null;
  alerte_fuel_manager: "AUCUNE" | "EN_ATTENTE" | "TRAITEE";
  fm_traite_par: string | null;
  fm_traite_le: string | null;
  fm_commentaire: string | null;
  // Intégration eGrid sur données minimales ; qualité non bloquante
  statut_integration?: EnocIntegrationStatus;
  cause_non_integration?: string | null;
  cause_non_integration_libelle?: string | null;
  qualite?: string | null;
  qualite_manquant?: string[];
  date_comptable?: string | null;
  date_source?: EnocDateSource;
  quantite_integree_l?: number | null;
  // Corrections de suivi (vue Suivi refueling, affichage seulement) : seuls les champs corrigés sont présents.
  corrections?: Partial<Record<EnocChampCorrigeable, number | string>>;
  corrige_par?: string | null;
  corrige_le?: string | null;
};

/** Champs d'un ticket ENOC que l'Energy Desk peut corriger dans « Suivi refueling » (affichage seulement, aucun calcul). */
export type EnocChampCorrigeable =
  | "niveau_avant_l" | "niveau_apres_l" | "niveau_avant_cm" | "niveau_apres_cm" | "quantite_reelle_l" | "compteur_avant_h" | "compteur_apres_h"
  | "niveau_source_avant_l" | "niveau_source_apres_l" | "niveau_source_avant_cm" | "niveau_source_apres_cm" | "site_source" | "ticket_fms" | "explication";

export type EnocTotal = { label: string; count: number; quantite_reelle_l: number | null; sans_quantite: number; base?: string };

export type EnocMovementListResponse = {
  data: EnocMovementRow[];
  pagination: Pagination;
  totaux: Partial<Record<"integres" | "demandes" | "declares" | "historiques" | "eligibles" | "certifies" | "transferts" | "transferts_a_completer" | "a_qualifier" | "rejetes", EnocTotal>>;
  facettes: {
    types_bruts: string[];
    statuts_enoc: string[];
    qualifications: Array<{ key: EnocExecutionState; label: string }>;
    classifications: string[];
    anomalies: string[];
    zones: string[];
    pays: string[];
    integrations?: Array<{ key: EnocIntegrationStatus; label: string }>;
    qualites?: string[];
    causes?: Array<{ key: string; label: string }>;
  };
  can_validate: boolean;
  regles: string[];
};

export type EnocMovementParams = {
  type_brut?: string;
  statut_enoc?: string;
  qualification?: string;
  impact?: "" | "OUI" | "NON";
  preuve?: "" | "AVEC" | "SANS";
  a_rapprocher?: boolean;
  ponction?: "" | "avec_ecart" | "a_completer" | "comptabilisees" | "attente_fm";
  integration?: "" | EnocIntegrationStatus;
  qualite?: string;
  cause?: string;
  anomalie?: string;
  date_debut?: string;
  date_fin?: string;
  pays?: string;
  zone?: string;
  site?: string;
  page?: number;
  limit?: number;
};

export type EnocMovementDetail = EnocMovementRow & {
  sources_champs: Record<string, string>;
  contexte_rapprochement: {
    releves_terrain: Array<{ id: number; source: string; date: string; brut: string | null; litres: number | null; statut: string; position: string }>;
    niveau_enoc_avant_l: number | null;
    niveau_enoc_apres_l: number | null;
    quantite_reelle_l: number | null;
    preuves: string[];
    preuve_fournisseur: boolean;
  };
  brut: { demande: Record<string, unknown> | null; operation: Record<string, unknown> | null; operations: Array<Record<string, unknown>> | null };
  historique: Array<{ date: string; action: string; champ: string | null; ancien: string | null; nouveau: string | null; motif: string; auteur: string | null }>;
  can_validate: boolean;
};

export async function getEnocMovements(params: EnocMovementParams) {
  const { a_rapprocher, ...rest } = params;
  const { data } = await api.get<EnocMovementListResponse>(`${BASE}/stock/enoc/mouvements/`, {
    params: cleanParams({ ...rest, a_rapprocher: a_rapprocher ? "1" : undefined }),
  });
  return data;
}

export async function getEnocMovement(id: number) {
  const { data } = await api.get<EnocMovementDetail>(`${BASE}/stock/enoc/mouvements/${id}/`);
  return data;
}

export async function reconcileEnocMovement(id: number, decision: "rapprocher" | "rejeter" | "acquitter", reason: string, evidence: string) {
  const { data } = await api.post<EnocMovementRow>(`${BASE}/stock/enoc/mouvements/${id}/rapprocher/`, { decision, reason, evidence });
  return data;
}

/** Correction de suivi d'un champ (valeur vide = retour à la valeur ENOC). Motif obligatoire, tracé côté serveur. */
export async function corrigerEnocMovement(id: number, champ: EnocChampCorrigeable, valeur: string | null, motif: string) {
  const { data } = await api.post<EnocMovementRow>(`${BASE}/stock/enoc/mouvements/${id}/corriger/`, { champ, valeur, motif });
  return data;
}

export type StockBalance = {
  site_id: string;
  periode: { debut: string; fin: string };
  periode_effective: { debut: string | null; fin: string | null };
  stock_initial: { litres: number | null; date: string; source: string; methode: string; releve_id: number } | null;
  stock_final: { litres: number | null; date: string; source: string; methode: string; releve_id: number } | null;
  composantes_l: { livraisons: number; transferts_entree: number; transferts_sortie: number; vols: number; vidanges: number };
  mouvements_comptes: Array<{ source: string; ref: string; date: string; type: string; quantite_l: number | null; composante: string; certification: string }>;
  mouvements_inconnus: Array<{ source: string; ref: string; date: string; type: string | null; etat: string; motif: string }>;
  conso_reelle_l: number | null;
  certification: "NON_CALCULABLE" | "INCOHERENT" | "CALCULE_NON_CERTIFIE" | "CERTIFIE";
  motifs: string[];
  alertes: string[];
  formule: string;
  references?: { conso_theorique_cph_l: number | null; conso_instrumentee_snowflake_l: number | null; statut_cph: string | null; motif: string | null };
};

export async function getStockBalance(siteId: string, debut: string, fin: string) {
  const { data } = await api.get<StockBalance>(`${BASE}/stock/registre/${encodeURIComponent(siteId)}/bilan/`, { params: { debut, fin } });
  return data;
}

// ── Bilan de stock par site et période exacte (pré-certification Fuel Manager) ─────────────────────

export type StockBalanceStatus = "PRET_A_CERTIFIER" | "ESTIMATION_AVEC_RESERVE" | "NON_CALCULABLE";
export type StockBalanceCertLevel = "NON_CERTIFIE" | "CERTIFIE" | "CERTIFIE_AVEC_RESERVE" | "A_RECERTIFIER";

export type CertificationSite = { statut: string | null; libelle: string; certifie: boolean; bilans?: number; mois?: string };
export type PeriodBalanceRow = {
  id: number;
  country: string | null;
  site_id: string;
  site_name: string | null;
  zone: string | null;
  typologie: string | null;
  profil_energetique: string | null;
  observation_start: string;
  observation_end: string;
  stock_initial_l: number | null;
  source_stock_initial: string | null;
  date_stock_initial: string | null;
  stock_final_l: number | null;
  source_stock_final: string | null;
  date_stock_final: string | null;
  truck_l: number | null;
  carte_total_l: number | null;
  transferts_entrants_l: number | null;
  transferts_sortants_l: number | null;
  vols_l: number | null;
  vidanges_l: number | null;
  retraits_l: number | null;
  rajouts_l: number | null;
  livraisons_externes_l: number | null;
  consommation_reelle_l: number | null;
  conso_journaliere_l: number | null;
  statut_bilan: StockBalanceStatus;
  niveau_certification: StockBalanceCertLevel;
  motifs: string[];
  alertes: string[];
  nb_mouvements: number;
  nb_a_controler: number;
  fraicheur_stock_final_h: number | null;
  calculated_at: string;
  rule_version: string;
  cause_principale: string | null;
  score_confiance: number | null;
  reserves: string[];
  estimation: boolean;
  age_stock_initial_j: number | null;
  age_stock_final_j: number | null;
  entrees_externes_nettes_l: number | null;
  volume_transfere_l: number | null;
  impact_ponctions_l: number | null;
  volume_brut_integre_l: number | null;
  avertissement: string | null;
  /** T21 (addendum v1.2.1) : à partir du premier mois de la chaîne, statut de certification des bilans terrain (règle unique). */
  certification_unique?: CertificationSite | null;
};

export type BalanceScoreItem = { critere: string; points_max: number; points: number; motif: string };
export type BalanceProposal = {
  indicatif: boolean;
  commande_automatique: boolean;
  stock_final_l: number | null;
  fraicheur_stock_final_j: number | null;
  conso_reference_jour_l: number | null;
  score_confiance: number | null;
  alertes: string[];
  horizon_jours: number;
  quantite_indicative_l: number | null;
  capacite_l?: number;
  avertissement: string | null;
};
export type BalanceVolumes = {
  livraisons_truck_eydon_l: number;
  ravitaillements_carte_total_l: number;
  entrees_externes_nettes_l: number;
  ponctions_entrantes_l: number;
  ponctions_sortantes_l: number;
  volume_transfere_entre_sites_l: number;
  impact_global_ponctions_l: number;
  volume_brut_integre_l: number;
  note: string;
};

export type StockCandidate = {
  observation_id: number;
  source: string;
  source_libelle: string;
  rang_priorite: number;
  date: string;
  valeur_brute: string | null;
  unite_origine: string | null;
  niveau_cm: number | null;
  litres: number | null;
  methode_conversion: string;
  modele_cuve: string | null;
  regle_conversion: string | null;
  cuve: string | null;
  confiance: "HAUTE" | "MOYENNE" | "FAIBLE";
  dans_periode: boolean;
  ecart_borne_h: number;
  utilisable: boolean;
  motif_rejet: string | null;
  motif_selection?: string;
};

export type BalanceMovement = {
  source: string;
  reference: string | null;
  date: string | null;
  type: string | null;
  composante?: string;
  quantite_l?: number | null;
  qualite?: string | null;
  statut_brut?: string | null;
  statut_metier?: string | null;
  date_source?: string | null;
  contrepartie?: string | null;
  lien_enoc?: string | null;
  motif?: string;
  lot?: number | null;
  fichier?: string | null;
};

/** Confrontation Closing / ENOC d'un bilan (les deux valeurs sont conservées). */
export type ClosingReference = {
  lot: number | null;
  fichier: string | null;
  decision: "CONCORDANT" | "COMPLEMENT_CLOSING" | "CONFLIT" | "CLOSING_FAIT_FOI";
  livre_closing_l: number | null;
  rajout_retrait_closing_l: number | null;
  vole_closing_l: number | null;
  vidange_closing_l: number | null;
  conso_closing_l: number | null;
  entrees_closing_l: number;
  entrees_egrid_l: number;
  sorties_closing_l: number;
  sorties_egrid_l: number;
  ecart_entrees_l: number;
  ecart_sorties_l: number;
};

export type PeriodBalanceDetail = PeriodBalanceRow & {
  stock_initial_detail: Partial<StockCandidate>;
  stock_final_detail: Partial<StockCandidate>;
  candidats: { initial: StockCandidate[]; final: StockCandidate[] };
  mouvements: BalanceMovement[];
  mouvements_exclus: BalanceMovement[];
  periode_effective: { debut: string | null; fin: string | null };
  certifications: Array<{ action: string; commentaire: string; utilisateur: string | null; date: string; toujours_valide: boolean }>;
  priorite_sources: string[];
  priorite_valeurs?: string[];
  score_detail: BalanceScoreItem[];
  proposition: BalanceProposal | null;
  can_validate: boolean;
};

export type BalanceParameters = {
  ALLOW_GEOMETRIC_TANK_ESTIMATION_WITH_RESERVE: boolean;
  FUEL_PROPOSED_TANK_MIN_SCORE: number;
  FUEL_CLOSING_AUTHORITATIVE_PERIODS: string[];
  FUEL_CLOSING_CONFLICT_REVIEW_L: number;
  FUEL_BALANCE_FRESH_STOCK_DAYS: number;
  FUEL_BALANCE_RESERVE_STOCK_DAYS: number;
  [k: string]: unknown;
};

export type PeriodBalanceListResponse = {
  data: PeriodBalanceRow[];
  pagination: Pagination;
  periode: { debut: string | null; fin: string | null };
  volumes?: BalanceVolumes;
  seuils?: { fresh_days: number; reserve_days: number; score_ready: number; score_reserve: number };
  parametres?: BalanceParameters;
  par_alerte?: Record<string, number>;
  /** T21 : compteur unique (bilans terrain), le même que Suivi Conso Fuel ; null avant le démarrage de la chaîne. */
  certification_unique?: { mois: string; sites: number; sites_certifies: number; bilans: Record<string, number>;
    libelles: Record<string, string>; regle: string } | null;
  totaux: {
    par_statut: Partial<Record<StockBalanceStatus, number>>;
    calculables: number;
    incomplets: number;
    sources_stock: Record<string, { initial: number; final: number }>;
    par_certification: Partial<Record<StockBalanceCertLevel, number>>;
  };
  facettes: {
    statuts: Array<{ key: StockBalanceStatus; label: string }>;
    certifications: Array<{ key: StockBalanceCertLevel; label: string }>;
    zones: string[];
    pays: string[];
    typologies: string[];
    sources: string[];
    causes?: string[];
  };
  can_validate: boolean;
  formule: string;
};

export type PeriodBalanceParams = {
  debut?: string;
  fin?: string;
  pays?: string;
  zone?: string;
  site?: string;
  typologie?: string;
  statut?: string;
  certification?: string;
  stock_initial?: "" | "present" | "absent";
  stock_final?: "" | "present" | "absent";
  source?: string;
  a_controler?: boolean;
  cause?: string;
  alerte?: string;
  estimation?: boolean;
  page?: number;
  limit?: number;
};

export async function getPeriodBalances(params: PeriodBalanceParams) {
  const { data } = await api.get<PeriodBalanceListResponse>(`${BASE}/stock/bilans/`, {
    params: { ...params, a_controler: params.a_controler ? "1" : undefined, estimation: params.estimation ? "1" : undefined },
  });
  return data;
}

export async function getBalancePeriods() {
  const { data } = await api.get<{ data: Array<{ observation_start: string; observation_end: string; sites: number; calculables: number }> }>(
    `${BASE}/stock/bilans/periodes/`);
  return data.data;
}

export async function computePeriodBalances(debut: string, fin: string, site?: string) {
  const { data } = await api.post<{ sites: number; calculables: number; incomplets: number }>(`${BASE}/stock/bilans/calculer/`, { debut, fin, site });
  return data;
}

export async function getPeriodBalance(id: number) {
  const { data } = await api.get<PeriodBalanceDetail>(`${BASE}/stock/bilans/${id}/`);
  return data;
}

export async function certifyPeriodBalance(id: number, decision: "certifier" | "certifier_avec_reserve", comment: string) {
  const { data } = await api.post<PeriodBalanceRow>(`${BASE}/stock/bilans/${id}/certifier/`, { decision, comment });
  return data;
}

export type BalanceReconciliationRow = {
  bilan_id: number;
  site_id: string;
  site_name: string | null;
  zone: string | null;
  country: string | null;
  conso_reelle_l: number | null;
  conso_instrumentee_l: number | null;
  conso_theorique_l: number | null;
  ecart_reel_instrumentee_l: number | null;
  ecart_reel_instrumentee_pct: number | null;
  ecart_reel_theorique_l: number | null;
  ecart_reel_theorique_pct: number | null;
  statut_bilan: StockBalanceStatus;
  niveau_certification: StockBalanceCertLevel;
  motif: string | null;
  score_confiance?: number | null;
  est_estimation?: boolean;
};

export async function getBalanceReconciliation(params: { debut: string; fin: string; site?: string; calculables?: boolean; page?: number; limit?: number }) {
  const { data } = await api.get<{ data: BalanceReconciliationRow[]; pagination: Pagination; calcule: boolean; message?: string;
    totaux?: { sites: number; avec_conso_reelle: number } }>(`${BASE}/stock/bilans/rapprochement/`, {
    params: { ...params, calculables: params.calculables ? "1" : undefined },
  });
  return data;
}

// ── MVP Suivi carburant : imports (analyse / rapport), relevés, cuves à traiter, priorités ──────────

export type FileAnalysisSheet = {
  feuille: string;
  ignoree?: boolean;
  motif_ignoree?: string | null;
  ligne_entete?: number | null;
  lignes_de_donnees?: number;
  colonnes_mappees?: Record<string, string>;
  colonnes_non_reconnues?: string[];
  plage_dates?: [string, string] | null;
  [k: string]: unknown;
};
export type FileAnalysisControl = {
  lignes_lues: number;
  lignes_acceptees: number;
  lignes_rejetees: number;
  releves_en_litres: number;
  releves_en_cm: number;
  lignes_avec_deux_unites: number;
  unite_detectee: string | null;
  motifs_rejet: Record<string, number>;
  exemples_rejets: Array<{ feuille: string; ligne: number; site: string; motifs: string[] }>;
  sites_non_reconnus_detail: Record<string, number>;
};
export type FileAnalysis = {
  lecture_seule: boolean;
  fichier: string;
  libelle_source?: string | null;
  source_detectee: string | null;
  version_mapping: string | null;
  feuilles_retenues?: string[];
  periode_detectee?: [string, string] | null;
  lignes_total?: number;
  controle_lignes?: FileAnalysisControl | null;
  feuilles: FileAnalysisSheet[];
  couverture_sites?: { distincts?: number; reconnus: number; inconnus: number; exemples_inconnus?: string[] };
  [k: string]: unknown;
};

export async function analyzeStockFile(file: File, sourceType?: string) {
  const fd = new FormData();
  fd.append("file", file);
  if (sourceType) fd.append("source_type", sourceType);
  const { data } = await api.post<FileAnalysis>(`${BASE}/stock/imports/analyser/`, fd, { headers: { "Content-Type": "multipart/form-data" } });
  return data;
}

export async function downloadImportReport(id: number) {
  const { data } = await api.get<Blob>(`${BASE}/stock/imports/${id}/rapport/`, { responseType: "blob" });
  const url = URL.createObjectURL(data);
  const a = document.createElement("a");
  a.href = url;
  a.download = `rapport_lot_${id}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export type StockReadingRow = {
  id: number;
  source: string;
  site_id: string;
  site_name: string | null;
  zone: string | null;
  country: string | null;
  site_brut: string | null;
  date: string;
  niveau_brut: string | null;
  unite: "L" | "CM" | null;
  niveau_cm: number | null;
  litres_directs: number | null;
  litres_calcules: number | null;
  litres_estimes: number | null;
  mode_estimation: string | null;
  detail_estimation: Record<string, unknown> | null;
  cuve: string | null;
  modele_cuve: string | null;
  methode_conversion: string | null;
  regle: string | null;
  confiance: "HAUTE" | "MOYENNE" | "FAIBLE" | null;
  qualite: string | null;
  qualite_releve: string | null;
  doublon_de: number | null;
  statut_validation: string;
  anomalies: string[] | null;
  motif: string | null;
  lot: number | null;
};
export type RejectedReadingRow = { id: number; lot: number; feuille: string | null; ligne: number; site_brut: string | null; qualite: string; codes: string[]; motif: string; date: string | null };
export type StockReadingsResponse = {
  data: Array<StockReadingRow & RejectedReadingRow>;
  pagination: Pagination;
  totaux_qualite?: Record<string, number>;
  totaux_source?: Record<string, number>;
  libelles: Record<string, string>;
};
export type StockReadingsParams = {
  vue?: "rejetes"; source?: string; site?: string; qualite?: string; confiance?: string; unite?: string; estimes?: boolean; debut?: string; fin?: string; lot?: number; page?: number; limit?: number;
};
export async function getStockReadings(params: StockReadingsParams) {
  const { data } = await api.get<StockReadingsResponse>(`${BASE}/stock/releves/`, { params: { ...cleanParams(params as Record<string, unknown>), estimes: params.estimes ? "1" : undefined } });
  return data;
}

export type TankToProcessRow = {
  id: number;
  site_id: string;
  cuve: string;
  statut: string;
  forme: string | null;
  cotes_cm: Array<number | null>;
  plaque_l: number | null;
  capacite_source_l: number | null;
  modele: string | null;
  score_compatibilite: number | null;
  score_min_estimation: number;
  categories: string[];
  usage: "ESTIMATION_GEOMETRIQUE" | "ESTIMATION_GEOMETRIQUE_DESACTIVEE" | "CONVERSION_CERTIFIABLE" | "ESTIMATION_CUVE_PROPOSEE" | "AUCUN_LITRE";
  prioritaire_demande: boolean;
  geometrie_l: number | null;
  ecart_plaque_pct: number | null;
  releves_bloques: number;
  releves_estimes: number;
  bilans_impactes: number;
  action: string;
};
export type TanksToProcessResponse = {
  data: TankToProcessRow[];
  pagination: Pagination;
  totaux_categories: Record<string, number>;
  totaux_usage: Record<string, number>;
  seuil_score_proposee: number;
  note: string;
};
export async function getTanksToProcess(params: { categorie?: string; usage?: string; site?: string; page?: number; limit?: number }) {
  const { data } = await api.get<TanksToProcessResponse>(`${BASE}/stock/cuves-a-traiter/`, { params: cleanParams(params) });
  return data;
}

export type PriorityRow = {
  rang: number;
  categorie: string;
  libelle_categorie: string;
  site_id: string;
  site_name?: string | null;
  cuve?: string;
  reference?: string;
  impact_l: number | null;
  impact_unite?: string;
  motif: string;
  action: string;
  bilan_id?: number;
};
export type PrioritiesResponse = {
  data: PriorityRow[];
  pagination: Pagination;
  periode: { debut: string | null; fin: string | null };
  totaux: Record<string, number>;
  libelles: Record<string, string>;
};
export async function getPriorities(params: { debut?: string; fin?: string; categorie?: string; page?: number; limit?: number }) {
  const { data } = await api.get<PrioritiesResponse>(`${BASE}/stock/priorites/`, { params: cleanParams(params) });
  return data;
}

// ── Rapports téléchargeables (CSV) ────────────────────────────────────────────────────────────────────────────
export type StockReportInfo = { kind: string; label: string; description: string; periode: boolean; lot: boolean };

export async function getStockReports() {
  const { data } = await api.get<{ data: StockReportInfo[] }>(`${BASE}/stock/rapports/`);
  return data.data;
}

/** Télécharge un rapport CSV depuis eGrid (jamais un fichier du serveur). Lève un message lisible si le rapport est impossible. */
export async function downloadStockReport(kind: string, params: { debut?: string; fin?: string; lot?: string }) {
  try {
    const res = await api.get<Blob>(`${BASE}/stock/rapports/${kind}/`, { params: cleanParams(params), responseType: "blob" });
    const cd = String(res.headers["content-disposition"] ?? "");
    const name = /filename="?([^";]+)"?/.exec(cd)?.[1] ?? `${kind}.csv`;
    const url = URL.createObjectURL(res.data);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
    return { name, rows: Number(res.headers["x-report-rows"] ?? NaN) };
  } catch (e: unknown) {
    const blob = (e as { response?: { data?: Blob } })?.response?.data;
    let detail: string | undefined;
    if (blob instanceof Blob) {
      try {
        detail = (JSON.parse(await blob.text()) as { detail?: string }).detail;
      } catch {
        detail = undefined;
      }
    }
    throw new Error(detail ?? "Téléchargement impossible.");
  }
}

// ── Suivis Consommations : tableau unique, période unique, cinq mesures distinctes ──
export type ConsoStatutBilan = "NON_CALCULABLE" | "VARIATION_CALCULEE" | "ESTIMATION_AVEC_RESERVE" | "PRET_A_CERTIFIER" | "REFERENCE_CLOSING" | "CONSOMMATION_REELLE_CERTIFIEE";
export type ConsoTargetStatut = "SOUS_TARGET" | "DANS_TARGET" | "AU_DESSUS_TARGET" | "TARGET_HISTORIQUE_A_CONFIRMER" | "TARGET_INDISPONIBLE";

export type ConsoGapExplication = {
  ecart_l: number | null; explique_l: number | null; residuel_l: number | null; quantifiable: boolean;
  items: Array<{ code: string; label: string; montant_l: number | null; detail: string }>;
};

export type ConsoGap = { ecart_l: number | null; ecart_pct: number | null; pct_na: string | null };

export type ConsoRow = {
  /** Période personnalisée (aucun bilan) : dates de relevé utilisées par tout le tableau (veille du début → fin). */
  periode_personnalisee?: { releve_initial: string; releve_final: string };
  inventaire?: ConsoInventaire; stock_initial_sources?: ConsoStockInitialSources;
  /** Bloc « DONNÉES DE STOCK FINAL » : mêmes champs, à la Date de Relevé Finale du fichier. */
  stock_final_sources?: ConsoStockInitialSources;
  /** C7 (décembre 2026 et après) : relevés réels de la chaîne terrain et tickets refusés comme borne. */
  stock_initial_terrain?: BlocTerrain | null; stock_final_terrain?: BlocTerrain | null; tickets_refuses?: TicketsRefuses | null;
  dernier_releve?: DernierReleve | null;
  /** F6 (31/12/2026) : période fermée, ou jours sans relevé réel jusqu'au dernier jour du mois. `etat` null : rien à dire, voir `motif`. */
  fin_periode?: { etat: string | null; niveau: "vert" | "gris" | "ambre" | "rouge" | "hors" | null; jours: number | null; depuis: string | null; motif: string | null } | null;
  /** F10 : chiffres affichés du même site qui se contredisent ; `colonnes` = « bloc.champ » en cause. */
  incoherences?: { nb: number; codes: string | null; liste: Array<{ code: string; colonnes: string[]; motif: string }> } | null;
  /** Bloc « ESTIMATION CONSOMMATION FUEL THÉORIQUE » : fabricant (Snowflake puis ENOC) / type de GE (ENOC puis Snowflake). */
  estimation_theorique?: { fabricant_ge: string | null; type_ge: string | null; source_ge: string | null;
    /** Puissance PRP par GE (GENSET DB du fichier de clôture) ; kW = kVA × 0,8 ; null + motif si introuvable / ambiguë. */
    prp_kva?: number[] | null; prp_kw?: number[] | null; prp_motif?: string | null; prp_source?: string | null;
    /** Temps de marche GE (h) sur la plage du fichier (lendemain de la date initiale → date finale) ; null = non disponible. */
    tm_dg_on_h?: number | null; tm_dg_on_jours?: number | null; tm_rectifier_h?: number | null; tm_rectifier_jours?: number | null;
    tm_rectifier_motif?: string | null; tm_rectifier_dispo_pct?: number | null; tm_rectifier_off_grid?: boolean | null; tm_jours_periode?: number | null; tm_terrain_h?: number | null; tm_terrain_motif?: string | null; tm_terrain_source?: string | null; p5_ge_kw?: number | null; p5_ge_min_kw?: number | null; p5_ge_max_kw?: number | null; p5_ge_pct_bas?: number | null; p5_ge_pct_milieu?: number | null; p5_ge_pct_haut?: number | null; p5_ge_heures_actives?: number | null; p5_ge_jours?: number | null; p5_ge_motif?: string | null; tm_ge_status1_h?: number | null; tm_ge_status_jours?: number | null; tm_ge_status_motif?: string | null;
    tm_index_fms_h?: number | null; tm_index_fms_motif?: string | null;
    /** Temps de marche retenu et sa source (ordre Ops : FMS → relevé de terrain → day_dg_on → day_rectifier_on). */
    tm_retenu_h?: number | null; tm_source?: string | null;
    /** Puissances médianes mesurées (kW) sur la plage du fichier : redresseur (P_DC), générateur (algorithme CPH), Grid (AC_METER). */
    /** Puissance redresseur (règle équipe data) : P_DC ÷ rendement par mesure, médiane ; jour qualifié ≥ 50 % de 288 pas. */
    p_rect_kw?: number | null; p_rect_jours?: number | null; p_rect_median_day_kw?: number | null;
    p_rect_median_period_kw?: number | null; p_rect_dispo_pct?: number | null;
    p_rect_source?: "RECTIFIER_MEDIAN_DAY" | "RECTIFIER_MEDIAN_PERIOD" | "PUISSANCE_REDRESSEUR_INDISPONIBLE" | null;
    p_rect_motif?: string | null; p_ge_kw?: number | null; p_ge_jours?: number | null; p_ge_motif?: string | null;
    p_grid_kw?: number | null; p_grid_jours?: number | null;
    /** Load DC telco : médiane des LOAD_W journaliers (AVERAGE_LOAD, Snowflake) sur la plage du fichier, kW. */
    p_load_dc_kw?: number | null; p_load_dc_jours?: number | null; p_load_dc_motif?: string | null;
    /** Recharge batterie (règle équipe data) : médiane du jour (GOLD.BATTERY_REPORT, courant × tension ÷ 1000 en charge),
     *  médiane des pas en charge ; null + source si pas de télémétrie ou pas de charge. Réserve si peu de pas en charge. */
    /** Min / max (kW) : plus petite et plus grande des valeurs journalières qui servent à la médiane (même filtre, même période). */
    p_rect_min_kw?: number | null; p_rect_max_kw?: number | null; p_ge_min_kw?: number | null; p_ge_max_kw?: number | null;
    p_grid_min_kw?: number | null; p_grid_max_kw?: number | null;
    /** Redresseur (décision du 03/12/2026) : p_rect_min_kw / p_rect_max_kw = moyenne des min / max journaliers sur la période ;
     *  nombre de jours pris en compte et raison si n.d. (jours synchronisés avant cette version). */
    p_rect_min_max_jours?: number | null; p_rect_min_max_motif?: string | null;
    p_grid_min_max_jours?: number | null; p_grid_min_max_motif?: string | null;
    /** % du temps mesuré à chaque niveau (crête ≥ médiane × 1,2 ; minimale ≤ médiane × 0,8 ; médiane = le reste) et puissance
     *  moyenne des crêtes / des minimales (kW), pour p_rect, p_ge (pondéré par les heures de marche), p_grid, p_load_dc. */
    p_rect_pct_crete?: number | null; p_rect_pct_mediane?: number | null; p_rect_pct_min?: number | null; p_rect_crete_moy_kw?: number | null; p_rect_min_moy_kw?: number | null;
    p_ge_pct_crete?: number | null; p_ge_pct_mediane?: number | null; p_ge_pct_min?: number | null; p_ge_crete_moy_kw?: number | null; p_ge_min_moy_kw?: number | null;
    p_grid_pct_crete?: number | null; p_grid_pct_mediane?: number | null; p_grid_pct_min?: number | null; p_grid_crete_moy_kw?: number | null; p_grid_min_moy_kw?: number | null;
    p_load_dc_pct_crete?: number | null; p_load_dc_pct_mediane?: number | null; p_load_dc_pct_min?: number | null; p_load_dc_crete_moy_kw?: number | null; p_load_dc_min_moy_kw?: number | null;
    /** Conso théorique pondérée : Σ CPH(P niveau) × temps de marche retenu × % du niveau ; null + raison si non calculable. */
    conso_ponderee_l?: number | null; conso_ponderee_motif?: string | null; conso_ponderee_extrapolation?: boolean | null;
    conso_ponderee_detail?: { niveau: string; p_kw: number | null; pct: number | null; heures: number; cph_l_h: number | null; litres: number }[] | null;
    /** Visibilité (%) de chaque source de temps de marche GE ; source à 50 % ou moins écartée du temps de marche retenu. */
    tm_dg_on_visibilite_pct?: number | null; tm_rectifier_visibilite_pct?: number | null; tm_terrain_visibilite_pct?: number | null;
    tm_index_fms_visibilite_pct?: number | null; tm_dg_on_ecart_motif?: string | null; tm_rectifier_ecart_motif?: string | null;
    tm_terrain_ecart_motif?: string | null; tm_index_fms_ecart_motif?: string | null; tm_sources_ecartees?: string[] | null;
    tm_controleur_h?: number | null; tm_controleur_jours?: number | null; tm_controleur_motif?: string | null;
    tm_controleur_index_initial_h?: number | null; tm_controleur_index_final_h?: number | null;
    tm_controleur_visibilite_pct?: number | null; tm_controleur_ecart_motif?: string | null; tm_rectifier_source?: string | null;
    /** C9 : fenêtre (h) et plafond du temps de marche, valeur avec réserve, 0 h non fiable, contrôle par le redresseur. */
    tm_fenetre_h?: number | null; tm_retenu_reserve?: boolean; tm_retenu_reserve_motif?: string | null; tm_plafonne?: boolean; tm_alerte_plafond?: string | null;
    tm_non_fiable?: boolean; tm_non_fiable_motif?: string | null; tm_rectifier_controle?: string | null; p5_ge_arret?: boolean;
    tm_compteur_a_verifier?: boolean | null; tm_compteur_motif?: string | null; tm_kwh_ge?: number | null;
    /** Contrôle du relevé de terrain contre FMS / contrôleur / day_dg_on / day_rectifier_on (hors réseau) : écart toléré
     *  max(10 h, 20 %) ; affichage seulement. null si relevé de terrain absent (raison dans tm_terrain_controle_motif). */
    tm_terrain_controle?: "Cohérent" | "En écart" | "Non comparable" | null; tm_terrain_controle_motif?: string | null;
    tm_terrain_controle_detail?: Array<{ source: string; h: number; ecart_h: number; tolerance_h: number; ecart_pct: number | null; coherent: boolean }> | null;
    p_batt_kw?: number | null; p_batt_jours?: number | null; p_batt_median_day_kw?: number | null;
    batterie_ah?: number | null; batterie_ah_source?: string | null;
    p_batt_median_period_kw?: number | null; p_batt_current_a?: number | null; p_batt_voltage_v?: number | null;
    p_batt_dispo_pct?: number | null; p_batt_pos?: number | null; p_batt_reserve?: string | null; p_batt_motif?: string | null;
    p_batt_source?: "BATTERY_CHARGE_MEDIAN_DAY" | "BATTERY_CHARGE_MEDIAN_PERIOD" | "BATTERY_CHARGE_TELEMETRY_UNAVAILABLE"
      | "NO_BATTERY_CHARGING_MEASURED" | "BATTERY_CHARGE_POWER_UNAVAILABLE" | null;
    /** Puissance retenue = max(GE, redresseur), sinon Load DC + Recharge batterie ; taux de charge = retenue ÷ PRP kW ;
     *  CPH = a·x² + b·x + c (GENSET DB) ; conso théorique = CPH × temps de marche retenu ; conso fuel sensor = niveau FMS initial − niveau final + remplissages ≥ 50 L (VW_FUEL_REPORT). */
    p_retenue_kw?: number | null; p_retenue_source?: string | null; p_retenue_motif?: string | null; p_retenue_reserve?: boolean;
    taux_charge?: number | null; taux_charge_motif?: string | null; cph_l_h?: number | null; cph_a?: number | null;
    cph_b?: number | null; cph_c?: number | null; cph_extrapolation?: boolean; conso_theorique_l?: number | null;
    /** CPH (L/h) aux puissances min / médiane / max de la source de la puissance retenue (décision du 05/12/2026). */
    cph_min_l_h?: number | null; cph_median_l_h?: number | null; cph_max_l_h?: number | null;
    cph_min_p_kw?: number | null; cph_median_p_kw?: number | null; cph_max_p_kw?: number | null;
    cph_min_taux_charge?: number | null; cph_median_taux_charge?: number | null; cph_max_taux_charge?: number | null;
    cph_min_motif?: string | null; cph_median_motif?: string | null; cph_max_motif?: string | null;
    cph_min_extrapolation?: boolean; cph_median_extrapolation?: boolean; cph_max_extrapolation?: boolean;
    conso_theorique_motif?: string | null; conso_fuel_sensor_l?: number | null; conso_fuel_sensor_jours?: number | null;
    conso_fuel_sensor_jours_periode?: number | null; conso_fuel_sensor_motif?: string | null; conso_fuel_sensor_reserve?: boolean;
    conso_fuel_sensor_niveau_debut_l?: number | null; conso_fuel_sensor_niveau_fin_l?: number | null;
    conso_fuel_sensor_remplissages?: number | null; conso_fuel_sensor_remplissages_l?: number | null;
    /** ANCIEN calcul (comparaison seulement) : somme des baisses signalées par Snowflake (DROP_DETECTED). */
    conso_fuel_sensor_avant_l?: number | null; conso_fuel_sensor_avant_jours?: number | null; conso_fuel_sensor_avant_baisses?: number | null;
    conso_fuel_sensor_avant_motif?: string | null; conso_fuel_sensor_avant_reserve?: boolean;
    /** Estimation Conso Fuel Théorique retenue (règle Ops) = conso théorique CPH seule ; source « calcul cph et temps de marche GE ». */
    conso_retenue_l?: number | null; conso_retenue_source?: string | null; conso_retenue_motif?: string | null };
  /** Bloc « ANALYSE VARIATION DE STOCK Vs ESTIMATION THÉORIQUE » (règles du fichier Output App Fuel d'Ops) :
   *  variation = stock initial retenu + EYDON + CARTE TOTAL + Ajout − Retrait − Volé − Vidangé − stock final retenu ;
   *  DELTA = conso théorique retenue − variation ; grande différence « Oui » si |DELTA| > seuil (100 L). null = n.d., jamais 0. */
  /** Moteur unique (P1-11) : présent sur toute période qui finit après novembre 2026. */
  moteur?: MoteurLigne | null;
  analyse_variation?: {
    conso_theorique_retenue_l: number | null; conso_theorique_motif: string | null; variation_l: number | null; variation_motif: string | null;
    delta_l: number | null; grande_difference: "Oui" | "Non" | null; motif: string | null; seuil_l: number | null;
    /** Moteur unique : verdict avec la règle du process (`seuil_certification_l`), et ce que donnerait le seuil choisi à l'écran, sans toucher la certification. */
    dans_seuil?: boolean | null; seuil_certification_l?: number | null; seuil_simule?: boolean; certifiable_avec_seuil?: "Oui" | "Non" | null; certifiable_motif?: string | null;
    /** Alerte App Fuel : « Conforme » si |DELTA| ≤ tolérance = max(50 L ; 5 % × conso théorique), « En écart » sinon ; null = n.d. */
    tolerance_l: number | null; tolerance_formule?: string | null; seuil_code?: string; alerte: "Conforme" | "En écart" | "Variation négative" | null; alerte_motif: string | null;
    /** Détail lisible de l'alerte : valeurs comparées, sens et taille de l'écart, seuil appliqué, action ; « Non calculable : … » sinon. */
    alerte_detail: string | null;
    /** Lot R1 : statut de la règle UNIQUE du module Fuel (même statut que Contrôle CPH et Validation conso). */
    certification?: Certification | null;
    /** Site sans GE et sans cuve (Pure Solar boosté…) : variation = carburant reçu, conso théorique n.d. (17/12/2026). */
    site_booste?: boolean; variation_source?: string | null; variation_formule?: string | null;
    /** Addendum v1.1 (lot M) : site sans GE fixe boosté → aucune variation ; conso boost = carburant entré − laissé. */
    conso_boost_l?: number | null;
    /** C8 : chaque grandeur sous son nom. Déclarée = chaîne comptable ; mesurée = entre deux relevés réels ; delta mesuré = théorique − mesurée. */
    conso_declaree_l?: number | null; variation_mesuree_l?: number | null; variation_mesuree_motif?: string | null; variation_mesuree_note?: string | null;
    /** F9 : départ + entrées nettes − pertes − fin = variation mesurée, entre les deux relevés réels (null si les bilans ne se suivent pas). */
    variation_mesuree_base?: { debut: string; fin: string; stock_debut_l: number; entrees_l: number; pertes_l: number; stock_fin_l: number } | null;
    theorique_mesuree_l?: number | null; delta_mesure_l?: number | null; theorique_comparee_l?: number | null; conso_comparee_l?: number | null;
    taux_projection_l_j?: number | null; taux_projection_source?: string | null };
  /** Site facturé SANS GE qui a reçu du carburant sur la période (Pure Solar boosté, Good Grid en manque secteur…), 17/12/2026. */
  boost?: SiteBooste | null;
  /** Point 3 (17/12/2026) : variation de stock n.d. mais preuve de conso → conso et stock ESTIMÉS (jamais un relevé). */
  conso_estimee?: ConsoEstimee | null;
  /** Bloc « ANALYSE ESTIMATION CONSOMMATION FUEL MENSUELLE Vs CONSOMMATION FUEL MOIS PRÉCÉDENT » (Output App Fuel d'Ops, BX → CB) :
   *  conso moyenne = variation ÷ nb jours ; estimation = moyenne × jours du mois N ;
   *  équivalent N-1 = Qtité cons considérée du closing N-1 ÷ ses jours × jours du mois N ; delta = estimation − équivalent. null = n.d. */
  analyse_mensuelle?: {
    nb_jours: number | null; conso_moyenne_l_j: number | null; conso_moyenne_motif: string | null;
    mois_n: string | null; mois_n_libelle: string | null; jours_mois_n: number | null; estimation_mois_l: number | null; estimation_mois_motif?: string | null;
    mois_n1: string | null; mois_n1_libelle: string | null; conso_n1_l: number | null; jours_n1: number | null;
    periode_n1: [string | null, string | null] | null; fichier_n1?: string | null; formule_n1_coherente?: boolean | null;
    equivalent_n1_l: number | null; equivalent_n1_motif: string | null; delta_l: number | null; delta_motif: string | null;
    /** Alerte App Fuel du bloc mensuel : « Conforme » si |Delta| < seuil (choisi à l'écran, base = équivalent N-1 ; défaut 200 L,
     *  consigne du fichier Output App Fuel), « En écart » sinon, « Variation négative » prioritaire ; null si Delta n.d. (raison dans alerte_motif). */
    seuil_alerte_l?: number | null; seuil_code?: string; tolerance_l?: number | null; tolerance_formule?: string | null; tolerance_motif?: string | null; alerte?: "Conforme" | "En écart" | "Variation négative" | null; alerte_nd?: string | null; alerte_motif?: string | null; alerte_detail?: string | null };
  /** Bloc « ANALYSE ESTIMATION CONSOMMATION FUEL MENSUELLE Vs TARGET » : target Snowflake (MTH_FUEL_TARGET du mois) sinon fichier de
   *  clôture ; Delta = Target − Estimation (négatif = au-dessus du target) ; alerte à ±200 L ; null avec sa raison si n.d. */
  analyse_target?: {
    typologie_facturee?: string | null; puissance_facturee?: number | null; facturation_source?: string | null;
    typologie_facturee_motif?: string | null; puissance_facturee_motif?: string | null;
    target_l_j: number | null; target_mois_l: number | null; target_source: string | null; target_motif: string | null;
    jours_mois_n: number | null; mois_n_libelle: string | null; estimation_mois_l: number | null; delta_l: number | null; delta_motif: string | null;
    seuil_alerte_l: number | null; seuil_code?: string; tolerance_l?: number | null; tolerance_formule?: string | null; tolerance_motif?: string | null;
    alerte: "Conforme" | "En écart" | "Variation négative" | null; alerte_nd?: string | null; alerte_motif: string | null; alerte_detail: string | null };
  /** Bloc « ESTIMATION STOCK FUEL » (colonnes CJ / CK du fichier Output App Fuel) : stock retenu ramené au premier / dernier jour
   *  du mois (stock − taux journalier × jours, plancher 0 L) ; null avec sa raison si n.d. */
  estimation_stock?: {
    mois_n_libelle?: string | null; date_debut_mois?: string; date_fin_mois?: string;
    stock_debut_mois_l: number | null; stock_debut_motif: string | null; stock_debut_calcul?: string | null;
    stock_debut_jours?: number | null; stock_debut_taux_l_j?: number | null; stock_debut_plancher?: boolean;
    stock_fin_mois_l: number | null; stock_fin_motif: string | null; stock_fin_calcul?: string | null;
    stock_fin_jours?: number | null; stock_fin_taux_l_j?: number | null; stock_fin_plancher?: boolean;
    stock_debut_releve_l?: number | null; stock_debut_date_releve?: string | null; stock_debut_date_estimee?: string; stock_debut_taux_lib?: string;
    stock_fin_releve_l?: number | null; stock_fin_date_releve?: string | null; stock_fin_date_estimee?: string; stock_fin_taux_lib?: string;
    /** Moteur unique : état du stock (« STOCK FIGÉ AU 1ER », « RELEVÉ », « ESTIMÉ PROJETÉ … ») et confiance. */
    stock_debut_statut?: string | null; stock_fin_statut?: string | null; stock_debut_confiance?: string | null; stock_fin_confiance?: string | null };
  ravitaillement?: ConsoRavitaillement;
  site_id: string;
  site_name: string | null;
  country: string | null;
  zone: string | null;
  typologie: string | null;
  typologie_energie: string | null;
  modele_ge: string | null;
  puissance_nominale_kva: number | null;
  source_puissance: string | null;
  periode: { debut: string; fin: string; jours: number };
  stock: {
    initial_l: number | null; source_initial: string | null; entrees_l: number | null; carte_total_l: number | null; truck_l: number | null; livraisons_externes_l: number | null;
    ponctions_entrantes_l: number | null; ponctions_sortantes_l: number | null; rajouts_l: number | null; retraits_l: number | null; vols_l: number | null; vidanges_l: number | null;
    final_l: number | null; source_final: string | null; date_initial?: string | null; date_final?: string | null; jours?: number | null; conso_moyenne_jour_l?: number | null; variation_l: number | null; statut: ConsoStatutBilan; statut_moteur: string | null; cause: string | null;
    score: number | null; reserves: string[]; alertes: string[]; alertes_comparaison: string[]; bilan_id: number | null; motif: string | null; action: string; raison_non_calcul?: string | null;
  };
  closing: { conso_l: number | null; controle_independant: boolean | null; explication?: ConsoGapExplication } & ConsoGap;
  correspondance?: { base_closing: boolean; utilise: boolean; motif: string | null };
  target: { periode_l: number | null; mensuel_l: number | null; source: string | null; statut: ConsoTargetStatut; position: string | null; annee_reference: number | null } & ConsoGap;
  instrumentee: { conso_l: number | null; jours_mesure: number; jours: number; couverture_pct: number | null; disponible: boolean } & ConsoGap;
  cph: {
    complete_l: number | null; partielle_l: number | null; statut: string | null; jours_cph: number | null; couverture_pct: number | null; motif_code: string | null;
    runtime_h: number | null; runtime_source: string | null; runtime_disponibilite: number | null; power_source: string | null; charge_pct: number | null; cph_l_h: number | null;
    niveau_mediane: string | null; nb_mesures: number | null;
  } & ConsoGap;
  certification: { valeur_l: number | null; par: string | null; date: string | null; commentaire: string | null; niveau: string | null };
  hors_referentiel: boolean;
};

export type ConsoKpis = {
  sites: number;
  variation: { total_l: number | null; sites: number; negatives: number };
  certifiee: { total_l: number | null; sites: number };
  closing: { total_l: number | null; sites: number };
  instrumentee: { total_l: number | null; sites: number };
  cph_complete: { total_l: number | null; sites: number };
  cph_partielle: { total_l: number | null; sites: number };
  target: {
    total_periode_l: number | null; sites_avec_target: number; sites_sans_target: number; target_moyen_site_l: number | null; variation_moyenne_site_l: number | null;
    sites_comparables: number; ecart_global_l: number | null; ecart_global_pct: number | null; couverture_pct: number | null; a_confirmer: number;
    /** Moteur unique (décembre 2026 et après) : sites comparés sans conso mesurée (C10 : aucun verdict), et motif quand rien n'est comparable. */
    sites_non_mesures?: number; motif_nd?: string | null;
  };
  bilans: { prets: number; avec_reserve: number; non_calculables: number; certifies: number; variation_calculee: number };
  ponctions: { entrantes_l: number | null; sortantes_l: number | null; ecart_perimetre_l: number | null; note: string };
  alertes: { stock_identique_suspect: number; instrumentee_ecart_extreme: number; cph_ecart_extreme: number; cph_nulle_variation_positive: number; closing_non_independant: number };
  couverture_cph_pct: number | null;
  sans_correspondance?: { sites: number; base_closing_sites: number; note: string };
  sans_ge_exclus?: number;
  suivi?: {
    couverture: { sites_calcules: number; sites: number; pct: number | null };
    conso_moyenne_site_jour_l: number | null;
    a_controler: { sites: number; litres_manquants: number };
    ecart_ops: { sites: number; conso_enertrack_l: number; conso_ops_l: number; ecart_l: number | null; ecart_pct: number | null };
    completude_enoc: { sites: number; livraisons_enoc_l: number; livraisons_attendues_l: number; pct: number | null };
  };
};

export type ConsoFraicheur = {
  snowflake_derniere_date: string | null; age_jours: number | null; seuil_jours: number; perime: boolean;
  synchro_en_echec: boolean; erreur_synchro: string | null; jours_non_couverts: number; periode_incomplete: boolean;
};

export type ClosingKpiDetail = { source: string; operation: string; perimetre: string; periode: [string, string]; composantes: Array<{ libelle: string; valeur: number | null }> };
export type ClosingKpiValue = { libelle: string; valeur: number | null; detail?: ClosingKpiDetail; sites?: number; valeur_fcfa?: number | null;
  /** A7 : litres déjà comptés dans les livraisons (sites avec un stock figé). */
  avec_stock?: number; deja_comptees_l?: number | null;
  /** addendum v1.2.1 § 15.5 : chaîne d'où vient le chiffre (comptable = même chiffre que l'export Finance). */
  chaine?: "terrain" | "comptable" | "ecran" | "analyse";
  /** Total n.d. : son motif, le nombre de sites concernés et la somme partielle, à titre indicatif (28/12/2026, P1-11). */
  motif_nd?: string | null; sites_nd?: number | null; partiel_l?: number | null;
  /** Mois clôturé (P1-1) : recalcul d'EnerTrack sans le fichier, montré à part ; ne remplace jamais la clôture. */
  note?: string; lignes?: Array<{ cle: string; libelle: string | null; calcul_l: number | null; cloture_l: number | null }> };
export type ClosingKpis = {
  mois: string; debut?: string; fin?: string; source: "FICHIER_CLOSING" | "CALCUL_ENERTRACK" | "TABLEAU_SUIVI_CONSO"; fichier: string | null; note?: string;
  kpis: Record<string, ClosingKpiValue>;
  /** Synthèse « Analyse variation de stock Vs estimation théorique » : groupes exclusifs (certifiés, en alerte, sans conso
   *  théorique, non calculables) ; sommes sur les sites qui ont la valeur (null = aucune, jamais 0). */
  analyse?: { groupes: AnalyseGroupe[]; total: AnalyseGroupe;
             /** 17/12/2026 : mêmes colonnes par type de site (suivi habituel, sans GE boostés par sous-palier). */
             par_type?: Array<AnalyseGroupe & { booste?: boolean; conso_boost_l?: number | null; sites_conso_boost?: number }>;
             /** Addendum v1.1 : sites sans GE fixe boostés par GE mobile, hors des groupes et du total. */
             sites_boostes?: { libelle: string; sites: number; conso_boost_l: number | null; note: string };
             conso_estimee?: ConsoEstimeeSynthese;
             /** 16/12/2026 : sites qui ont conso théorique ET variation (le Total mélange deux périmètres différents). */
             meme_perimetre?: AnalyseGroupe & { variation_pct_theorique?: number | null };
             /** Moteur unique : conso des sites sans écart mesurable, estimée (sans relevé de fin) ou mesurée (écart non calculable). */
             hors_ecart?: { estimee_l: number; sites_estimes: number; mesuree_l: number; sites_mesures: number } | null;
             comparaison?: AnalyseComparaison } | null;
};
/** Variation Vs théorique sur les sites cohérents (variation ≥ 0) ; variations négatives comptées à part (14/12/2026). */
export type AnalyseComparaison = {
  sites: number; conso_theorique_l: number | null; variation_l: number | null; variation_pct_theorique: number | null;
  ratio_median: number | null; negatives: { sites: number; variation_l: number | null };
};

export type AnalyseGroupe = {
  cle?: string; libelle: string; sites: number; conso_theorique_l: number | null; sites_theorique: number; variation_l: number | null;
  sites_variation: number; delta_l: number | null; sites_delta: number; dont?: Record<string, number>;
  /** Régularisations d'un mois déjà envoyé : dans la variation (sauf « même périmètre »), jamais dans l'écart. */
  regularisation_l?: number;
};

export type ConsoInventaire = { region: string | null; latitude: number | null; longitude: number | null; sla: string | null;
  indoor_outdoor: string | null; on_grid: string | null; typologie_cible: string | null; typologie_facturee: string | null;
  /** Statut de fiabilité du Fuel Sensor déclaré par le Fuel Manager (fichier « Fiabilité capteurs », Configuration) :
   *  « OUI » (Fuel Sensor retenu pour les stocks), « NON », « NON INSTALLÉ » ; null + motif si absent. */
  fuel_sensor_fiable?: string | null;
  fuel_sensor_fiable_detail?: { motif?: string | null; fichier?: string | null; niveau_l_fichier?: number | string | null;
    derniere_donnee_fs?: string | number | null; debitmetre?: string | null } | null;
  /** Colonnes du fichier Base GE (VF7, 16/12/2026) ; null = case vide ou site absent du fichier (jamais inventé). */
  statut_facturation?: string | null; batch_operationnel?: string | null; ville?: string | null; zone_urbain_rural?: string | null;
  type_site?: string | null; typologie_reelle?: string | null; typo_simple?: string | null; typologie_facturee_standard?: string | null;
  details_typologie_facturee_standard?: string | null; statut_facture_ge?: string | null; puissance_contractuelle?: number | string | null;
  /** A9 : « À vérifier » quand le site est facturé sans GE alors que la Base GE lui donne un GE ou qu'il a du carburant. */
  coherence_inventaire?: string | null; coherence_motif?: string | null;
  priorite?: string | null; categorie?: string | null; site_class?: string | null;
  /** Champs déjà présents (région, indoor/outdoor, on-grid, typologies) remplacés par le fichier Base GE → nom de la source. */
  sources?: Record<string, string> | null;
  /** Fichier Base GE d'où viennent ces valeurs (null si le site n'y est pas). */
  base_ge_fichier?: string | null };
/** Bloc « DONNÉES DE RAVITAILLEMENT » : les 6 totaux viennent d'ENOC, sur la plage « Date de Relevé Initiale » → « Date de Relevé
 *  Finale » de la ligne du fichier du site (debut / fin). null = pas de dates de fichier pour ce site (jamais 0 par défaut). */
/** Vol, perte ou écart de stock déclaré dans ENOC (codes VOL-… / PER-…). compte = false : doublon ou mois à préciser (motif). */
export type DeclarationPerteEnoc = { code: string; nature: string; litres: number; cle: "vole_l" | "fuite_l"; compte: boolean; motif: string | null;
  mois: string | null; auteur: string | null; saisie_le: string | null; commentaire: string | null; fichier: string | null };
export type ConsoRavitaillement = { eydon_l: number | null; carte_total_l: number | null; ajout_l: number | null; retrait_l: number | null;
  vole_l: number | null; fuite_l: number | null; vole_closing_l?: number | null; vidange_closing_l?: number | null; vole_retenu_l?: number | null; vidange_retenu_l?: number | null;
  /** Déclarations ENOC de la période. active : règle de déduction activée ; comptees : déduites de la variation de stock du site. */
  declarations_enoc?: { active: boolean; comptees: boolean; litres_comptes: number; lignes: DeclarationPerteEnoc[] };
  pertes_source?: string | null; nb_mouvements_enoc: number | null; source: string | null; debut: string | null; fin: string | null;
  /** « Date de Relevé Finale » lue telle quelle dans la ligne du fichier de clôture (contrôle) ; null si absente du fichier. */
  date_finale_fichier?: string | null;
  date_finale_source?: "FICHIER" | "RELEVE" | "CALCULEE" | "DECALEE" | null;
  /** DECALEE (novembre et après, R-08 de la spec v1.2) : dernier jour du mois visé et écart en jours du relevé retenu. */
  date_finale_decalee?: { date_cible: string; jours: number } | null;
  /** Refueling aligné sur le relevé ENOC retenu (niveau après refueling) : entrée retirée (relevé initial) ou ajoutée (relevé final). */
  corrections_refueling?: Array<{ colonne: string; ref: string | null; delta_l: number; releve: "initial" | "final"; motif: string }> | null };

/** Relevé ENOC retenu (le plus récent du jour entre gardien et refueling) : détail affiché au survol. */
export type ReleveEnocPoint = { type: "gardien" | "gardien_fichier" | "gardien_fichier_estime" | "avant" | "apres" | "apres_estime"; heure: string | null; ref?: string | null; quantite_l?: number | null };
export type ReleveEnoc = { source: string | null; releve: ReleveEnocPoint | null; source_compteur: string | null; releve_compteur: ReleveEnocPoint | null;
  nb_releves: number; ecartes: string[] | null };

export type ConsoStockInitialSources = { date: string | null; terrain_l: number | null; gardiennage_l: number | null; fms_l: number | null;
  retenue_l: number | null; source: string | null; compteur_terrain_h?: number | null; compteur_gardiennage_h: number | null; compteur_fms_h: number | null; compteur_fms_fige?: boolean | null; compteur_fms_motif?: string | null; compteur_fms_dernier_ts?: string | null;
  /** C9 : jour de l'index FMS lu quand il n'est pas celui du relevé, et nombre de jours d'écart. */
  compteur_fms_date?: string | null; compteur_fms_report_j?: number | null;
  compteur_retenu_h: number | null; source_compteur: string | null;
  /** Fiabilité Fuel Sensor (%) : jours fiables ÷ 30 jours finissant à la date du relevé, données FMS seules. Le Fuel Sensor n'est
   *  retenu que si elle est ≥ seuil (80 %, règle du 02/12/2026). */
  fms_fiabilite_pct?: number | null; fms_fiabilite?: FiabiliteFuelSensor; fms_certification?: string | null; releve_enoc?: ReleveEnoc | null;
  /** Raison pour laquelle une valeur Fuel Sensor existante n'a pas été retenue (null sinon). */
  fms_ecarte_motif?: string | null;
  /** Ticket ENOC sans niveau après livraison : estimation (niveau avant L + quantité approuvée) écartée au profit du relevé de terrain. */
  enoc_ecarte_motif?: string | null;
  /** Stock final n.d. (règle automatique, novembre et après) : aucun relevé ENOC ni Fuel Sensor fiable dans la fenêtre. */
  retenue_motif?: string | null; date_decalee?: { date_cible: string; jours: number } | null };

export type FiabiliteFuelSensor = { fiabilite_pct?: number | null; fiabilite_motif?: string | null; fiabilite_jours_fiables?: number;
  fiabilite_jours?: number; fiabilite_debut?: string; fiabilite_fin?: string; fiabilite_criteres?: string[];
  fiabilite_ecarts?: Record<string, number>; certification?: CertificationFuelSensor };
// Statut de fiabilité Fuel Sensor (16/12/2026) : 3 contrôles avec les données de cuve (capacité, livraisons ENOC, jauge manuelle)
export type CertificationFuelSensor = { code: "CERTIFIE" | "PROBABLE" | "DECALE" | "NON_CERTIFIE" | "SANS_PREUVE"; libelle: string;
  pourquoi: string; decalage_l?: number | null; periode?: string; regle?: string;
  controles?: { controle: string; resultat: string; detail: string }[] };

export type SeuilAlerte = { code: string; defaut: string; options: Array<{ code: string; libelle: string }>;
  /** Décembre 2026 et après : la liste simule une alerte, elle ne change jamais la certification (phrase écrite sous la liste). */
  simulation?: string };
/** Mois N (période affichée) et N-1 des en-têtes du bloc d'analyse mensuelle : jamais figés. */
export type MoisAnalyse = { mois_n: string | null; mois_n_libelle: string | null; jours_mois_n: number | null;
  mois_n1: string | null; mois_n1_libelle: string | null; jours_mois_n1: number | null };

export type ConsoResponse = {
  /** Période de plus de 92 jours en cours de calcul en tâche de fond (réponse 202, sans indicateurs). */
  calcul_en_cours?: boolean;
  perimetre_ge?: PerimetreGe;
  avertissement_sources?: string | null;
  /** Ligne de totaux du tableau : {bloc: {champ: {total, sites}}} sur tous les sites du filtre (null si indisponible). */
  totaux?: Record<string, Record<string, { total: number | null; sites: number; moyenne?: number | null }>> | null;
  /** F6 : jours sans relevé réel à partir desquels la barre passe à l'ambre, puis au rouge (réglages du serveur). */
  seuils_urgence_j?: { ambre: number; rouge: number };
  /** C11 : Total des lignes affichées, puis sites boostés, sites hors tableau et ensemble du parc, chacun sur sa ligne. */
  totaux_lignes?: LigneTotaux[] | null;
  /** Sites de la page dont les valeurs Snowflake FMS / ENOC gardien sont en cours de lecture (tâche de fond) : 0 = tout est là. */
  sources_en_attente?: number;
  analyse_mensuelle?: MoisAnalyse;   // libellés des mois N / N-1 du bloc d'analyse mensuelle
  seuil_alerte?: SeuilAlerte;   // seuil de tolérance de l'Alerte App Fuel appliqué à tous les sites + choix possibles
  seuil_alerte_target?: SeuilAlerte;    // seuil de tolérance du bloc Vs TARGET appliqué à tous les sites + choix possibles
  seuil_alerte_mensuel?: SeuilAlerte;   // seuil de tolérance du bloc Vs mois précédent appliqué à tous les sites + choix possibles
  kpis_closing?: ClosingKpis | null;
  /** Vue Analyste « Vue d'ensemble » de la refonte Suivis Consommations (17/12/2026). */
  vue_ensemble?: VueEnsembleData | null;
  detail?: string;
  fraicheur?: ConsoFraicheur;
  periode: {
    debut: string; fin: string; libelle: string; jours: number; bilan_disponible: boolean; sites_avec_bilan: number; sites_calculables: number; par_defaut?: boolean;
    personnalisee?: { releve_initial: string; releve_final: string };   // période sans bilan : calcul sur ces deux dates de relevé
  } | null;
  kpis: ConsoKpis;
  rows: ConsoRow[];
  total: number;
  page: number;
  page_size: number;
  labels: Record<string, string>;
  aide: Record<string, string>;
  qualite_cph: CphCouverture[];
  facettes: {
    pays: string[]; zones: string[]; typologies: string[]; typologies_energie: string[]; statuts_bilan: string[]; statuts_compte?: Record<string, number>;
    /** Moteur unique : libellé de chaque statut proposé, le même que la colonne Statut ; absent avant décembre 2026. */
    statuts_libelles?: Record<string, string>;
    /** Sites comptés dans un statut mais sans ligne dans le tableau (GE mobiles, sortis du parc). */
    statuts_hors_tableau?: Record<string, { sites: number; ids: string[] }>; sites?: Array<{ id: string; nom: string }>; sources_stock: string[];
    sources_runtime: string[]; sources_puissance: string[]; sources_target: string[];
    fabricants_ge?: string[]; types_ge?: string[]; sources_ge?: string[];
    /** Nombre de sites par type de site (17/12/2026) : suivi habituel, sans GE boostés, détail par sous-palier. */
    types_site?: { habituel: number; booste: number; sous_paliers: Record<string, number> };
  };
  seuils: { couverture_instrumentee_min_pct: number; tolerance_target_pct: number; reference_minimale_l: number };
};

export type ConsoFilters = {
  date_debut?: string; date_fin?: string; pays?: string; zone?: string; site?: string; typologie?: string; typologie_energie?: string;
  statut_bilan?: string; statut_certification?: string; source_stock?: string; source_runtime?: string; source_puissance?: string; source_target?: string;
  qualite?: string; correspondance?: string; tri?: string; page?: number; page_size?: number;
  fabricant_ge?: string; type_ge?: string; source_ge?: string; avec_ge?: string; type_site?: string;
  filtres_colonnes?: string;   // JSON {colonne: [valeurs cochées]} (filtres « comme Excel » des en-têtes)
  tri_colonne?: string;        // « bloc.champ:asc » ou « :desc » : tri d'une colonne du tableau détaillé, sur tous les sites
  seuil?: string;              // seuil de tolérance de l'Alerte App Fuel (code « minimum L_pourcentage »), tous les sites
  seuil_target?: string;       // seuil de tolérance du bloc Vs TARGET (code « minimum L_pourcentage » du target), tous les sites
  seuil_mensuel?: string;      // seuil de tolérance du bloc Vs mois précédent (code « minimum L_pourcentage » de l'équivalent N-1)
};

/** F11 : réglages d'une vue du tableau « Sites à traiter ». Un réglage absent vaut « aucun ». */
export type EtatVueTableau = Pick<ConsoFilters, "tri_colonne" | "statut_bilan" | "zone" | "type_site" | "site" | "type_ge" | "fabricant_ge" | "typologie" | "typologie_energie"> & {
  filtres_colonnes?: Record<string, string[]>; blocs_replies?: string[]; final_detaille?: boolean };
export type VuesTableauFuel = { pretes: Array<{ cle: string; nom: string; aide: string; etat: EtatVueTableau }>; personnelles: Array<{ id: number; nom: string; etat: EtatVueTableau; modifie_le: string }> };
export async function getVuesTableau() {
  const { data } = await api.get<VuesTableauFuel>(`${BASE}/consommations/vues/`);
  return data;
}
export async function enregistrerVueTableau(nom: string, etat: EtatVueTableau) {
  const { data } = await api.post<VuesTableauFuel["personnelles"][number]>(`${BASE}/consommations/vues/`, { nom, etat });
  return data;
}
export async function supprimerVueTableau(id: number) {
  await api.delete(`${BASE}/consommations/vues/${id}/`);
}

/** Valeurs d'une colonne du tableau Suivi Conso (bouton ▼ de l'en-tête), parmi les sites retenus par les autres filtres. */
export async function getConsoValeurs(params: ConsoFilters, colonne: string) {
  const { data } = await api.get<{ colonne: string; valeurs: Array<{ valeur: string; nb: number }> }>(`${BASE}/consommations/valeurs/`,
    { params: cleanParams({ ...params, page: undefined, page_size: undefined, colonne } as ConsoFilters & { colonne: string }) });
  return data.valeurs;
}

export async function getConsommations(params: ConsoFilters) {
  const { data } = await api.get<ConsoResponse>(`${BASE}/consommations/`, { params: cleanParams(params) });
  return data;
}

export type ConsoPeriods = { periodes: Array<{ debut: string; fin: string; libelle: string; sites: number; calculables: number; certifiables: number; en_cours?: boolean }>; defaut: { debut: string; fin: string } | null };

export async function getConsommationsPeriodes() {
  const { data } = await api.get<ConsoPeriods>(`${BASE}/consommations/periodes/`);
  return data;
}

export async function downloadConsoExport(kind: "controle_complet" | "anomalies_fuel" | "priorites_donnees" | "rapport_imports", params: ConsoFilters) {
  const res = await api.get<Blob>(`${BASE}/consommations/export/${kind}/`, { params: cleanParams(params), responseType: "blob" });
  const cd = String(res.headers["content-disposition"] ?? "");
  const csvName = /filename="?([^";]+)"?/.exec(cd)?.[1] ?? `${kind}.csv`;
  // Le serveur renvoie du CSV ; l'utilisateur reçoit un fichier Excel (.xlsx), même contenu.
  const { csvVersExcel } = await import("../features/fuel-tracking/exportExcel");
  const name = await csvVersExcel(res.data, csvName, kind);
  return { name, rows: Number(res.headers["x-row-count"] ?? NaN) };
}


export type DataHealth = {
  generated_at: string;
  sources: {
    closing: { fichier: string; recu_le: string; lignes: number; acceptees: number; rejetees: number; statut: string } | null;
    gardiennage: { dernier_releve: string | null; sites_avec_releve: number };
    enoc: { derniere_synchro: string | null; statut: string | null; dernier_mouvement: string | null };
    snowflake: { derniere_journee: string | null; age_jours: number | null };
    target_fuel: { fichier: string; recu_le: string } | null;
  };
  /** Couverture du stock final du dernier mois complet dans la source convenue (fichier de clôture, puis ENOC). */
  stock_final?: { mois: string; source: string; fenetre: [string, string]; sites_base: number; sites_exploitables: number;
    sites_avec_reserve: number; sites_sans_releve: number; sans_releve: string[]; sites_sans_ge_exclus?: number; lignes_sans_carburant_exclues?: number } | null;
  couverture: { sites_base_closing: number; sites_releve_gardien_recent: number; seuil_jours: number; sites_releve_en_retard: number; sites_sans_releve_gardien: number; sites_enoc_hors_base_closing: number | null };
  releves_en_retard: Array<{ site_id: string; dernier_releve: string; jours: number }>;
  sites_sans_releve: string[];
};

export async function getDataHealth(mois?: string) {
  const { data } = await api.get<DataHealth>(`${BASE}/consommations/sante/`, { params: mois ? { mois } : undefined });
  return data;
}

export type ConsoEvolution = {
  periodes: Array<{ debut: string; fin: string; jours: number; sites: number; variation_l: number | null; sites_variation: number; closing_l: number | null; sites_closing: number }>;
};

export async function getConsoEvolution() {
  const { data } = await api.get<ConsoEvolution>(`${BASE}/consommations/evolution/`);
  return data;
}

// ── Rubrique Configuration : fichier de clôture (Closing) ─────────────────────────────────────────────
// Envoi du Closing mensuel (même fichier que celui déposé dans le partage) ; traitement en arrière-plan côté serveur
// (import + recalcul des bilans des mois couverts). GET = derniers lots Closing + fichiers en attente.

/** Étape d'un import (API) : IMPORT → RECALCUL → TERMINE ; ECHEC ; DOUBLON ; IMPORTE (dépôt direct, recalcul de nuit). */
export type ClosingUploadStep = "IMPORT" | "RECALCUL" | "TERMINE" | "ECHEC" | "DOUBLON" | "IMPORTE" | "RETRAIT_RECALCUL" | "RETIRE";

export type ClosingRecalcMonth = { debut: string; fin: string; sites: number; calculables: number };

export type ClosingRecalc = {
  statut: "EN_COURS" | "TERMINE" | "ECHEC" | "NON_LANCE";
  debut?: string;
  fin?: string;
  mois_total?: number;
  mois_faits?: number;
  mois?: ClosingRecalcMonth[];
  motif?: string;
};

export type ClosingUploadBatch = StockImportBatch & {
  source_libelle?: string;
  format?: string;
  /** Mois couvert par le fichier, déclaré à l'import (AAAA-MM). */
  mois?: string | null;
  controle_mois?: { mois: string; stocks_finaux: number; mois_majoritaire_des_dates: string | null; avertissement?: string } | null;
  annulation?: { par: string; le: string; motif: string; stocks_supprimes: number; mois_a_recalculer: string[] } | null;
  etape?: ClosingUploadStep;
  recalcul_bilans?: ClosingRecalc | null;
  stocks_importes: number | null;
  sites_inconnus: number | null;
  formule_incoherente: number | null;
};

export type ClosingUploadStatus = {
  lots: ClosingUploadBatch[];
  en_attente: Array<{ file_name: string; file_size: number; deposited_at: string }>;
  peut_envoyer: boolean;
  /** A6 : import de la clôture de démarrage (S5), fait en ligne de commande : montré avec les autres fichiers reçus. */
  cloture_demarrage?: null | { mois: string; fichier: string; recu_le: string | null; par: string | null; sites: number; sites_conso: number; complet: boolean };
};

export async function getClosingUploads() {
  const { data } = await api.get<ClosingUploadStatus>(`${BASE}/configuration/closing/`);
  return data;
}

export async function uploadClosingFile(file: File, mois: string, onProgress?: (pct: number) => void) {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("mois", mois);
  const { data } = await api.post<{ fichier: string; message: string }>(`${BASE}/configuration/closing/`, fd, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress: (e) => {
      if (onProgress && e.total) onProgress(Math.min(100, Math.round((e.loaded / e.total) * 100)));
    },
    timeout: 10 * 60 * 1000, // fichier d'environ 30 Mo : l'envoi seul peut prendre plusieurs minutes
  });
  return data;
}

/** Retire un fichier de clôture importé : ses stocks sont supprimés, le lot reste tracé, les bilans sont recalculés. */
export async function withdrawClosingFile(id: number, motif: string) {
  const { data } = await api.delete<{ stocks_supprimes: number; mois: string[]; avertissement?: string }>(
    `${BASE}/configuration/closing/${id}/`, { data: { motif } },
  );
  return data;
}

/** Site facturé sans GE (Base GE) qui a reçu du carburant sur la période : livré clôturé + validé non clôturé + ponctions reçues. */
export interface SiteBooste {
  palier: string; sous_palier: string; details: string | null; typo: string | null; nom: string | null; base_ge: string | null;
  cuve_l: number | null; livre_clos_l: number; livre_clos_n: number; valide_l: number; valide_n: number;
  ponction_l: number; ponction_n: number; recu_l: number; tickets: string[];
  region?: string | null; declare_sans_ge_cloture?: boolean; anomalies?: string[]; classement?: string; conso?: ConsoBoost;
}

/** Conso boost d'un site sans GE fixe (addendum v1.1 § 2.2). fuel_laisse_l null = non renseigné (pas de suivi des boosts). */
export interface ConsoBoost {
  livre_l: number; ajout_l: number; retrait_l: number; fuel_entre_l: number; fuel_laisse_l: number | null; fuel_laisse_motif: string;
  conso_boost_l: number; source: string; classement: string; controle: string; anomalies: string[];
}

export interface SiteBoosteLigne {
  site_id: string; site_name: string | null; region: string | null; sous_palier: string; palier: string; details: string | null;
  declare_sans_ge_cloture: boolean; cuve_l: number | null; nb_apports: number; nb_boosts: number | null; ge_mobiles: string | null;
  heures: number | null; kwh: number | null; l_par_kwh: number | null; theorique_l: number | null;
  fuel_entre_l: number; fuel_laisse_l: number | null; conso_boost_l: number; livre_l: number; ajout_l: number; retrait_l: number;
  statut: string; anomalies: string[]; classement: string; tickets: string[];
}
export interface SitesBoostesVue {
  periode: { debut: string; fin: string };
  kpis: { sites: number; nb_boosts: number | null; conso_boost_l: number | null; conso_boost_fcfa: number | null; part_conformes_pct: number | null;
          controle: string; classement: string };
  regions: Array<{ region: string; sites: number; conso_boost_l: number }>;
  top10: SiteBoosteLigne[]; rows: SiteBoosteLigne[];
  anomalies: Array<{ type: string; sites: string[] }>;
  tendance: Array<{ mois: string; sites: number | null; carburant_recu_l: number | null }>;
  notes: string[];
}

/** Vue d'ensemble (refonte Suivis Consommations, spec v1.0 § 7.1 a) : null = n.d., jamais 0. */
export interface VueIndicateur {
  cle: string; libelle: string; valeur: number | null; unite: string; sites?: number | null; ecart_mois_precedent?: number | null;
  ecart_l?: number | null; precedent?: number | null; drill?: string; definition: string; chaine?: "terrain" | "comptable" | "ecran" | "analyse";
  motif_nd?: string | null; sites_nd?: number | null;
  /** Mois de démarrage (novembre) : chiffre de la clôture reçue par la Finance, et à part le « Calcul EnerTrack (test) ». */
  origine?: "cloture" | "calcul_test"; calcul_test_l?: number | null; calcul_test_libelle?: string | null;
  historique: Array<{ mois: string; valeur: number | null; origine?: "calcul_test"; libelle?: string }>;
}
/** A7 : sites sans GE ni cuve livrés dans le mois. `avec_stock` : ceux qui ont un stock figé, donc déjà comptés dans les livraisons. */
export type SitesHorsGe = { sites: number; litres: number; avec_stock?: number; litres_avec_stock?: number };
/** Sites sans conso, par motif. `titre` et `a_faire` : absents si l'API n'est pas à jour. */
export type MotifSansConso = { motif: string; sites: number; ids?: string[]; titre?: string; a_faire?: string | null };
export interface VueEnsembleData {
  mois: string; periode: [string, string];
  cloture: Array<{ cle: string; libelle: string; detail: string; etat: "fait" | "en_cours" | "a_venir" }>;
  indicateurs: VueIndicateur[];
  /** certifies = null sur une période d'analyse : jamais certifiée (P1-10). Un seul périmètre par période, avec ses exclusions. */
  perimetre?: null | { sites: number; calcules: number; exclus: MotifSansConso[]; hors_tableau: number; hors_tableau_note: string;
    sites_boostes: number; chaine: number; sans_cuve: number; type: string;
    /** A1 : sites de l'écran que la chaîne de stock ne suit pas ; dits à part, jamais dans le dénominateur. */
    hors_chaine?: { sites: number; motifs: Array<{ motif: string; sites: number; ids?: string[] }> } | null;
    /** A7 : le même chiffre partout. */
    hors_ge?: SitesHorsGe | null };
  certification: { sites: number; certifies: number | null; pct_certifies: number | null; regle: string;
    type?: string | null; motif?: string; motifs_nd?: Array<{ motif: string; sites: number }>; par_statut?: Record<string, number>;
    analyse?: { mesurables: number; dans_seuil: number; hors_seuil: number; non_mesurables: number; non_calculables: number; non_certifiables?: number };
    non_certifies: { total: number; ecart: number; variation_negative: number };
    non_calculables: { total: number; sans_theorique: number; sans_variation: number }; certifies_manuellement: number | null };
  bilan: { sites_factures: number | null; sites_ge: number | null; conso_moyenne_jour_l: number | null; note: string; calcul_test_libelle?: string | null; chaine?: "terrain" | "comptable" | "analyse";
    lignes: Array<{ cle: string; libelle: string; signe: string; valeur: number | null; total?: boolean; controle?: boolean }>;
    sites_calcules?: number | null; a_part?: { sites: number; stock_initial_l: number; livree_l: number; autre_l: number; libelle: string } };
  qualite: Array<{ libelle: string; sites: number; total: number; pct: number | null; drill?: string }>;
  sites_boostes: { sites: number; note: string };
}

/** Onglet « Sites boostés (GE mobiles) » — addendum v1.1 lot M. */
export async function getSitesBoostes(params: { date_debut?: string; date_fin?: string }): Promise<SitesBoostesVue> {
  const { data } = await api.get<SitesBoostesVue>(`${BASE}/consommations/sites-boostes/`, { params: cleanParams(params) });
  return data;
}

/** Conso / stock estimés d'un site dont la variation de stock est n.d. (théorique, sinon Fuel Sensor ; jamais additionnés). */
export interface ConsoEstimee {
  applicable: boolean; conso_l: number | null; source: string | null; motif: string | null; variation_motif?: string | null;
  stock_final_l: number | null; stock_final_motif: string | null; stock_final_calcul: string | null;
  stock_initial_l: number | null; stock_initial_motif: string | null; stock_initial_calcul: string | null;
}
export interface ConsoEstimeeSynthese {
  sites_sans_variation: number; sites_sans_preuve: number; conso_l: number | null;
  par_source: Record<string, { sites: number; conso_l: number | null }>;
  stock_final_estime: { sites: number; stock_l: number | null };
}


// ─── Lot R5 (addendum PO-1 § 5) : bilan du mois qui boucle, cuves critiques triées par autonomie ─────────────────────────
export type BilanMoisLigne = {
  site_id: string; stock_debut_l: number | null; stock_fin_l: number | null; livre_l: number | null; transferts_l: number | null;
  pertes_qualifiees_l: number | null; conso_retenue_l: number | null; conso_theorique_l: number | null; dans_bilan: boolean;
  sorties_cuve_l: number | null; ecart_non_explique_l: number | null; statut?: string | null; seuil_l?: number | null;
  motif: string | null; ticket?: boolean;
  /** Écart du mois sous le seuil, mais le bilan terrain (plus long que le mois) dépasse le sien : c'est lui qu'il faut lire. */
  bilan_terrain?: BilanTerrainCourt | null;
};
export type BilanMois = {
  calcule: boolean; detail?: string;
  /** Période d'analyse : écarts hors seuil, sans certification. */
  analyse?: boolean;
  periode?: { debut: string; fin: string; par_defaut: boolean };
  perimetre?: { sites: number; dans_bilan: number; hors_bilan: number; avec_conso_theorique: number; regle: string; motifs_hors_bilan: Record<string, number> };
  totaux?: Record<"stock_debut_l" | "livre_l" | "transferts_l" | "stock_fin_l" | "sorties_cuve_l" | "conso_retenue_l" | "pertes_qualifiees_l" | "conso_theorique_l" | "ecart_non_explique_l", number>
    & Partial<Record<"regularisations_l", number>>;
  check?: { valeur_l: number; boucle: boolean; sorties_l: number; ventilation_l: number; ecart_l: number };
  tickets?: { total: number; lignes: BilanMoisLigne[] };
};
export async function getBilanMois(params: { date_debut?: string; date_fin?: string } = {}) {
  const { data } = await api.get<BilanMois>(`${BASE}/consommations/bilan-mois/`, { params });
  return data;
}
export type CuveCritique = {
  site_id: string; site_name: string | null; stock_l: number | null; capacite_l: number | null; stock_pct: number | null;
  date_releve: string | null; conso_jour_l: number | null; conso_jour_source: string | null; autonomie_j: number | null;
  autonomie_motif: string | null; age_releve_j?: number;
};
export type CuvesCritiques = { total: number; seuil_pct: number; releve_max_j: number; autonomie_inconnue: number; lignes: CuveCritique[]; perimetre_ge?: PerimetreGe };
export async function getCuvesCritiques() {
  const { data } = await api.get<CuvesCritiques>(`${BASE}/stock/cuves-critiques/`);
  return data;
}

// ─── Lot R4 (addendum PO-1 § 4) : cycle de commande en 5 étapes ──────────────────────────────────────────────────────────
export type CommandeControle = { code: string; libelle: string; detail: string };
export type CommandeEtape = { etape: string; libelle: string; statut: "A_FAIRE" | "EN_COURS" | "FAIT"; par?: string; le?: string; note?: string };
export type CommandeLigne = {
  id: number; site_id: string; site_name: string; statut_ge: string | null; typologie: string | null;
  statut_calcul: "CALCULE" | "RELEVE_REQUIS" | "ABERRANT" | "SANS_HISTORIQUE"; statut_calcul_libelle: string; motif_calcul: string | null;
  conso_jour_l: number | null; mois_certifies: number; jours_couverts: number | null; stock_actuel_l: number | null; date_stock: string | null;
  capacite_l: number | null; marge_l: number | null; besoin_l: number | null; stock_final_estime_l: number | null; ref_ops_l: number | null;
  commande_m1_l: number | null; quantite_validee_l: number | null; controles: CommandeControle[]; justification: string | null;
  justifie_par: string | null; justifie_le: string | null; bloquant: boolean; livre_l: number | null;
  ecart_l: number | null; ecart_pct: number | null; ticket: boolean;
  // colonnes du fichier du Fuel Manager (Suivis commande)
  batch: string | null; typologie_resumee: string | null; zone: string | null; mois_ref: string | null; conso_mois_ref_l: number | null; conso_fin_mois_l: number | null; non_livre_l: number | null;
  stock_debut_l: number | null; besoin_rationnel_l: number | null; commande_sans_marge_l: number | null; marge_prevue_l: number | null;
  capacite_exploitable_l: number | null; plafonne_cuve: boolean;
  /** Voie du fichier : milliers entiers par camion EYDON, le reste par carte TOTAL ; null = rien à livrer. */
  voie?: "EYDON" | "CARTE" | null;
  /** D'où viennent la conso et le stock : clôture reçue par la Finance (mois de démarrage) ou calcul EnerTrack ; null = non noté. */
  source_conso?: "CLOTURE" | "CALCUL" | null; source_conso_libelle?: string | null;
  source_stock?: "CLOTURE" | "CALCUL" | null; source_stock_libelle?: string | null;
};
/** Ligne de la Synthèse Commande du Fuel Manager (saison hivernale : null = non calculée). */
export type CommandeSyntheseFM = CommandeSyntheseLigne & {
  commande_normale_l: number; commande_hivernale_l: number | null; commande_normale_prev_l: number; commande_hivernale_prev_l: number | null;
};
export async function saisirAjustementsCommande(mois: string, body: Record<string, string>) {
  const { data } = await api.post(`${BASE}/commandes/cycle/ajustements/`, { mois, ...body });
  return data;
}
/** Ligne de synthèse (par catégorie / typologie) : mois vs M-1, même forme que la synthèse du fichier importé. */
export type CommandeSyntheseLigne = Pick<FuelCommandeSyntheseRow, "label" | "is_total_row" | "nb_sites" | "total_l" | "nb_sites_prev" | "total_prev_l" | "ecart_sites" | "ecart_qte_l">;
export type CommandeCycle = {
  mois: string; mois_disponibles: string[]; existe: boolean; gelee?: boolean; etapes: CommandeEtape[];
  droits: { calculer: boolean; valider: boolean; geler: boolean; cloturer: boolean };
  parametres?: Record<string, number>; parametres_defaut: Record<string, number>; a_valider: string[]; controles_libelles: Record<string, string>;
  calcule_le?: string | null; calcule_par?: string | null;
  /** Calcul lancé en tâche de fond (mois de référence pas encore calculés) : en cours, ou arrêté avec son motif. */
  calcul?: { statut: "EN_COURS" | "ERREUR"; detail: string } | null;
  /** Commande calculée avant la prise en compte de la clôture : motif, validation et gel refusés. */
  recalcul_requis?: string | null;
  /** Clôture reçue par la Finance dont viennent conso et stock, quand la commande l'utilise. */
  cloture_reference?: string | null;
  kpis?: {
    sites_commandes?: number; eydon_total_l?: number; carte_total_l?: number;
    sites: number; par_statut: Record<string, number>; par_controle: Record<string, number>; bloquants: number; besoin_total_l: number;
    ref_ops_total_l: number; quantite_validee_total_l: number; bouclage_l: number; livre_total_l: number | null; tickets_rapprochement: number;
    sans_marge_total_l?: number; non_livre_total_l?: number; stock_debut_total_l?: number; stock_final_total_l?: number; plafonnes_cuve?: number;
    bascule: { ecart_pct: number | null; sites_compares: number; seuil_pct: number; mois_requis: number; conforme: boolean | null };
  };
  controles_typologie?: Array<{ typologie: string; quantite_l: number; m1_l: number; ecart_pct: number; justification: string | null }>;
  synthese?: {
    mois_prev: string; source_prev: string; categorie: CommandeSyntheseFM[]; typologie: CommandeSyntheseFM[];
    ajustements: Array<{ cle: string; label: string; total_l: number | null; total_prev_l: number | null }>;
    total_commande: { label: string; nb_sites: number; nb_sites_prev: number; total_l: number; total_prev_l: number; ecart_sites: number; ecart_qte_l: number };
    check_l: number; check_prev_l: number;
  };
  suivi_livraisons?: {
    mois: string; source_commande: string | null; sites_commandes: number; commande_l: number; livre_total_l: number; livre_sur_commande_l: number;
    nb_livraisons: number; sites_livres: number; sites_non_livres: number; taux_realisation_pct: number | null; livre_hors_commande_l: number;
  };
  zones?: {
    seuil_l: number; nb_sites_exces: number; exces_total_l: number;
    zones: Array<{ zone: string; sites: number; sites_a_commander: number; commande_l: number; sites_exces: number; exces_l: number }>;
    sites_exces: Array<{ site_id: string; site_name: string; zone: string | null; typologie: string | null; stock_debut_l: number | null;
      besoin_rationnel_l: number | null; stock_final_estime_l: number; utilisable_l: number }>;
  };
  ajustements_libelles?: Record<string, string>;
  total?: number; lignes?: CommandeLigne[]; page?: number; limit?: number;
};
export async function getCommandeCycle(params: { mois?: string; statut?: string; controle?: string; ticket?: boolean; search?: string; page?: number; limit?: number }) {
  const { data } = await api.get<CommandeCycle>(`${BASE}/commandes/cycle/`, { params: cleanParams({ ...params, ticket: params.ticket ? 1 : undefined }) });
  return data;
}
export async function calculerCommandeCycle(mois: string) {
  const { data } = await api.post<{ mois: string; lignes?: number; en_cours?: boolean }>(`${BASE}/commandes/cycle/calculer/`, { mois });
  return data;
}
export async function saisirCommandeLigne(id: number, body: { quantite_l?: string; justification?: string }) {
  const { data } = await api.post(`${BASE}/commandes/cycle/lignes/${id}/`, body);
  return data;
}
export async function validerOpsCommande(mois: string, justifications_typologie: Record<string, string>) {
  const { data } = await api.post(`${BASE}/commandes/cycle/valider-ops/`, { mois, justifications_typologie });
  return data;
}
export async function gelerCommande(mois: string) {
  const { data } = await api.post(`${BASE}/commandes/cycle/geler/`, { mois });
  return data;
}
export async function cloturerCommande(mois: string, note: string) {
  const { data } = await api.post(`${BASE}/commandes/cycle/cloturer/`, { mois, note });
  return data;
}
export async function telechargerBonCommande(mois: string) {
  const { data } = await api.get<Blob>(`${BASE}/commandes/cycle/bon/`, { params: { mois }, responseType: "blob" });
  const url = URL.createObjectURL(data);
  const a = document.createElement("a");
  a.href = url;
  a.download = `bon_commande_fuel_${mois}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// ─── Lot R6 (addendum PO-1 § 6) : sources et synchronisation ─────────────────────────────────────────────────────────────
export type SourceFuel = { cle: string; libelle: string; mode: "Automatique" | "Fichier"; frequence: string; derniere_mise_a_jour: string | null;
  age_jours: number | null; statut: "A_JOUR" | "EN_RETARD" | "JAMAIS"; alerte: boolean; detail: string | null };
/** Règles réellement appliquées par le calcul (lues dans le moteur) ; absent si l'API n'est pas à jour. */
export type ReglesFuel = {
  version: string; mois_cloture_importe: string | null; moteur_depuis: string | null; ordre_sources: Array<{ code: string; libelle: string }>;
  fenetre_avant_j: number; fenetre_apres_j: number; seuil_fixe_l: number; seuil_pct: number; seuil_formule?: string; regle_version?: string; regle_du?: string | null; regle_auteur?: string | null;
  /** Règle déjà enregistrée pour un mois à venir : elle ne change pas le mois en cours. */
  regle_suivante?: { version: string; du: string; formule: string; auteur: string } | null; ticket_valide_age_max_j: number;
  ticket_tolerance_l: number; ticket_tolerance_pct: number; commentaire_regularisation_l: number; alerte_periode_ouverte_j: number };
export type SourcesFuel = {
  regles?: ReglesFuel;
  genere_le: string; alerte_jours: number; sources: SourceFuel[]; nb_alertes: number;
  journal: Array<{ id: number | null; type: string; type_libelle: string; fichier: string; recu_le: string; par: string | null; statut: string;
    statut_libelle: string; lignes: number; acceptees: number; rejetees: number; en_attente: number; sites_inconnus: number; message: string | null }>;
  closing: { mois: Record<string, { fichier: string; recu_le: string; id: number | null } | null>; manquants: string[];
    /** Mois clôturés dans EnerTrack : aucun fichier attendu ; absent si l'API n'est pas à jour. */
    enertrack?: Record<string, { statut: "A_CALCULER" | "CALCULE" | "ENVOYE"; libelle: string; envoye_le: string | null }>;
    couverture_enoc: { sites_avec_ge: number; sites_releve_enoc_recent: number; pct: number | null; seuil_pct: number; releve_max_j: number; closing_reference: boolean; regle: string } };
};
export async function getSourcesFuel() {
  const { data } = await api.get<SourcesFuel>(`${BASE}/sources/`);
  return data;
}

// ─── Lot 2 de l'audit du 29/12/2026 : état du Fuel et contrôle quotidien ───
export type ResponsableFuel = "IT" | "ENERGY_DESK" | "FUEL_MANAGER";
export type ProblemeFuel = { cle: string; groupe: ResponsableFuel; titre: string; detail: string | null; action: string | null; nb: number | null; sites: string[];
  depuis: string; signale_le: string | null; /** contrôle impossible ce matin : le point reste ouvert */ non_verifie: boolean };
export type EtatFuel = {
  genere_le: string; mois: string | null; mois_libelle: string;
  calcul: { statut: "OK" | "EN_COURS" | "INCOMPLET" | "ECHEC" | "EN_RETARD" | "JAMAIS" | "ATTENDU" | "SANS_DEMARRAGE"; le: string | null; motif: string | null; reprise_le: string | null };
  sources: Array<{ cle: string; libelle: string; a_jour: boolean; dernier_succes: string | null; planification: string }>;
  envoi: { autorise: boolean; blocages: string[]; possible_le: string | null };
  mail: { pret: boolean; motif: string | null; actif: boolean;
    groupes: Array<{ code: ResponsableFuel; libelle: string; destinataires: number; statut: string | null; motif: string | null }> };
  controle: { le: string | null; prochain_le: string; en_retard: boolean; problemes: ProblemeFuel[]; regles: Array<{ cle: string; titre: string }>; avertissements: string[] } };
export async function getEtatFuel() {
  const { data } = await api.get<EtatFuel>(`${BASE}/etat/`);
  return data;
}

// ─── Suivis Stock — projection et sites à risque (process du classeur « Projection Stock & Sites a risque v5 ») ───
export type ProjectionParametres = {
  seuil_jours: number; seuil_min_l: number; delai_j: number; commande_max_j: number; fraicheur_j: number;
  tolerance_target: number; jours_fms_min: number; jours_derive: number;
};
export type ProjectionKpis = {
  sites_suivis: number; sites_ge: number; sites_sans_ge: number; stocks_a_confirmer: number; stocks_inconnus: number;
  stock_parc_l: number; valeur_parc_fcfa: number | null; immediat: number; immediat_qte_l: number; immediat_stock_nul: number;
  sous_7j: number; sous_7j_qte_l: number; sous_3j: number; a_sec_7j: number; a_sec_14j: number;
  a_confirmer_prioritaires: number; prioritaires: number; stock_j30_l: number; evolution_j30: number | null; conso_parc_l_j: number;
};
export type ProjectionTopRow = {
  rang: number; site_id: string; site_name: string | null; region: string | null; stock_l: number | null; seuil_l: number | null;
  autonomie_j: number | null; date_limite_commande: string | null; date_rupture: string | null; quantite_a_commander_l: number | null;
  priorite: string | null; mesure: string | null; capacite_l: number | null;
};
export type StockProjectionDashboard = {
  date_donnees: string; parametres: ProjectionParametres; prix_litre: number | null; kpis: ProjectionKpis;
  jours_projection: string[]; heatmap: { region: string; jours: number[]; max: number }[];
  regions: { region: string; immediat: number; sous_3j: number; sous_7j: number; total_7j: number }[];
  top: ProjectionTopRow[]; projection_parc_l: number[];
  historique: { date: string; rh_moyen: number | null; conso_parc_l: number; livraisons_l: number }[];
  retenir: string[];
  filtres?: { region: string | null; perimetre: string | null; mesure: string | null; regions: string[]; perimetres: Record<string, string>; mesures: string[]; sites_parc: number };
};
export type ProjectionVue = "runtime" | "stock" | "livraisons";
export type ProjectionDetailRow = Record<string, any> & { site_id: string; site_name: string | null; region: string | null };
export type StockProjectionDetail = {
  vue: ProjectionVue; date_donnees: string; jours: string[]; jours_projection: string[]; parametres: ProjectionParametres;
  regions: string[]; count: number; page: number; limit: number; results: ProjectionDetailRow[];
};

export type ProjectionFiltres = { region?: string; perimetre?: "" | "ge" | "sans_ge"; mesure?: string };
export async function getStockProjection(filtres: ProjectionFiltres = {}) {
  const { data } = await api.get<StockProjectionDashboard>(`${BASE}/stock/projection/`, { params: cleanParams(filtres) });
  return data;
}

export async function getStockProjectionDetail(params: { vue: ProjectionVue; page?: number; limit?: number; search?: string; region?: string; statut?: string; priorite?: string; mesure?: string }) {
  const { data } = await api.get<StockProjectionDetail>(`${BASE}/stock/projection/detail/`, { params: cleanParams(params) });
  return data;
}

export type ProjectionZoomType = "seuil" | "region" | "jour";
export type ProjectionZoom = {
  type: ProjectionZoomType; jour?: string; region: string; titre: string; resume: Record<string, number | null>;
  count: number; page: number; limit: number; results: Record<string, any>[];
  evolution?: ProjectionEvolution;
};
export type ProjectionEvolution = {
  historique: { date: string; stock_l: number | null; sites_stock: number; conso_l: number; eydon_l: number; total_l: number; ponctions_l: number; rh_moyen: number | null }[];
  projection: { date: string; stock_l: number; sous_seuil: number; a_sec: number }[];
  sites: number; sites_projetes: number;
};
export type ProjectionFicheSite = Record<string, any> & {
  site_id: string; date_donnees: string; parametres: ProjectionParametres;
  historique: { date: string; rh: number | null; rh_source: string | null; conso_l: number | null; eydon_l: number; total_l: number; ponction_l: number; stock_l: number | null; ecart_l: number | null }[];
  projection: { date: string; stock_l: number | null }[];
};
export async function getStockProjectionSite(siteId: string) {
  const { data } = await api.get<ProjectionFicheSite>(`${BASE}/stock/projection/site/${encodeURIComponent(siteId)}/`);
  return data;
}
/** Détail derrière un point des graphes du tableau de bord « Stocks projetés » (clic). */
export async function getStockProjectionZoom(params: { type: ProjectionZoomType; jour?: string; region?: string; tous?: boolean; page?: number; limit?: number; perimetre?: string; mesure?: string }) {
  const { tous, ...rest } = params;
  const { data } = await api.get<ProjectionZoom>(`${BASE}/stock/projection/zoom/`, { params: cleanParams({ ...rest, tous: tous ? "1" : undefined }) });
  return data;
}

/** Lot R7 : rôle Fuel et actions permises à l'utilisateur connecté (GET /fuel-tracking/droits/). Le front n'affiche actifs
 *  que les boutons que le serveur accepte ; le serveur reste seul juge à chaque écriture. */
export type DroitsFuel = {
  role_fuel: "FUEL_MANAGER" | "ENERGY_DESK_LOCAL" | "SUPPORT_REGIONAL" | "OM" | "DIRECTION" | null;
  mode: "strict" | "transition";
  actions: Partial<Record<"valider_quantite" | "valider_cph" | "corriger_referentiel" | "envoyer_demande" | "importer" | "certifier", boolean>>;
};
export async function getDroitsFuel() {
  const { data } = await api.get<DroitsFuel>(`${BASE}/droits/`);
  return data;
}

// ─── Clôture carburant (vue Direction, 23/12/2026) : gel + envoi Finance, export ERP ─────────────
export type EcartM1 = { libelle: string; envoye_l: number; aujourd_hui_l: number; ecart_l: number };
export type ClotureEtat = {
  mois: string; gele: boolean; peut_envoyer: boolean; destinataires_configures: number; prix_litre: number | null;
  /** Gel de l'envoi Finance (addendum v1.2.1 E1) : J + jours_gel ; envoi possible à partir de envoi_possible_le. */
  jours_gel?: number; date_gel_finance?: string; envoi_possible_le?: string;
  /** P1-7 : envoi possible seulement sur un mois terminé, après J+5, contrôles passés ; sinon la liste des blocages. */
  envoi_autorise?: boolean; blocages_envoi?: string[];
  envoi: null | { par: string | null; le: string; sites_non_traites: number | null; justification: string | null; ecarts_m1: EcartM1[];
    mail_statut: "ENVOYE" | "NON_CONFIGURE" | "ECHEC"; mail_libelle: string; mail_detail: string | null; nb_destinataires: number;
    chiffres: Record<string, { libelle: string; valeur: number | null }> };
  export_erp: null | { par: string | null; le: string; nb: number };
};

export async function getCloture(mois: string) {
  const { data } = await api.get<ClotureEtat>(`${BASE}/cloture/`, { params: { mois } });
  return data;
}

/** Gel du mois + mail Finance. Erreur 409 avec `ecarts_m1` : les chiffres de M-1 ont changé, une justification est demandée. */
export async function envoyerCloture(mois: string, justification?: string) {
  const { data } = await api.post<ClotureEtat>(`${BASE}/cloture/envoyer/`, { mois, justification: justification || "" });
  return data;
}

/** Mois déjà gelé dont le mail Finance n'est pas parti : renvoi avec les chiffres figés, sans recalcul. */
export async function renvoyerMailCloture(mois: string) {
  const { data } = await api.post<ClotureEtat>(`${BASE}/cloture/renvoyer-mail/`, { mois });
  return data;
}

async function telechargerBlob(url: string, params: Record<string, string>, defaut: string) {
  try {
    const res = await api.get<Blob>(url, { params, responseType: "blob" });
    const nom = /filename="?([^";]+)"?/.exec(String(res.headers["content-disposition"] ?? ""))?.[1] ?? defaut;
    const lien = URL.createObjectURL(res.data);
    const a = document.createElement("a");
    a.href = lien;
    a.download = nom;
    a.click();
    URL.revokeObjectURL(lien);
    return nom;
  } catch (e: unknown) {
    const blob = (e as { response?: { data?: Blob } })?.response?.data;
    let detail: string | undefined;
    try { detail = blob ? (JSON.parse(await blob.text()) as { detail?: string }).detail : undefined; } catch { /* réponse non JSON */ }
    throw new Error(detail ?? "Téléchargement impossible.");
  }
}

/** Période qui n'est pas un mois entier : mêmes bilans que l'écran, pour information, jamais envoyés à la Finance (C5). */
export const telechargerAnalyseFinance = (debut: string, fin: string) => telechargerBlob(`${BASE}/cloture/export-finance/`, { debut, fin }, `analyse_carburant_${debut}_${fin}.xlsx`);
/** Export Finance du mois (§ 8.1) : provisoire tant que le mois n'est pas envoyé. */
export const telechargerClotureFinance = (mois: string) => telechargerBlob(`${BASE}/cloture/export-finance/`, { mois }, `cloture_carburant_${mois}_finance.xlsx`);
export const exporterClotureErp = (mois: string) => telechargerBlob(`${BASE}/cloture/export-erp/`, { mois }, `export_erp_stock_${mois}.xlsx`);

// ─── Chaîne comptable et certification unique (addendum v1.2.1, 24/12/2026) ─────────────
export type ChaineTotaux = Record<"stock_debut_l" | "livraisons_l" | "rajouts_retraits_l" | "pertes_l" | "pertes_regularisees_l"
  | "pertes_sites_solaires_l" | "conso_courante_l" | "regularisation_cloture_l" | "reclassement_l" | "conso_declaree_l" | "stock_fin_l", number>
  & Partial<Record<"regularisation_livraisons_l" | "ecart_inventaire_l", number>>;
/** P1-13 : mouvement rattaché à sa demande ENOC (numéro, date réelle, signe, statut). */
export type ChaineMouvement = { ref: string | null; jour: string; nature: string; litres: number; statut: string };
export type ChaineLigne = {
  site_id: string; site_name: string; region: string; stock_debut_l: number | null; livraisons_l: number | null; pertes_l: number | null;
  conso_courante_l: number | null; regularisation_cloture_l: number | null; conso_declaree_l: number | null; stock_fin_l: number | null;
  libelle_statut: string; confiance: string | null; motif_regularisation?: string | null; commentaire_obligatoire?: boolean;
  commentaire_regularisation?: string; fige?: boolean; rajouts_retraits_l?: number | null; pertes_regularisees_l?: number | null;
  regularisation_livraisons_l?: number | null; ecart_inventaire_l?: number | null; mouvements?: ChaineMouvement[]; alertes?: string[];
  livraison_non_confirmee?: boolean; phrase?: string; nature_regularisation?: "TRANSITION" | "R6" | null; cuve_vide?: boolean;
  releve_a_faire?: boolean; hors_ge?: boolean; conso_negative_l?: number | null; statut_stock?: string | null;
  /** Bilans fermés par un relevé réel pendant le mois. */
  passage?: { bilans?: unknown[] } | null;
  /** P1-12 : départ de la chaîne, CE/CK (terrain) et CM (comptable). */
  demarrage?: { ce: string; ck_l: number; cm_l: number; stock_terrain_l: number | null; ecart_chaines_l: number | null; age_ck_j: number;
    confiance: string; ck_estimee: boolean; alerte: string | null };
  /** § 3.4 : période ouverte, estimation affichée pour information (même calcul que l'export Finance), non certifiable. */
  certification?: { statut: string | null; libelle?: string; jours?: number; dernier_releve?: string; stock_estime_l?: number | null;
    conso_estimee_l?: number | null; statut_estimation?: string; confiance?: string | null; phrase?: string; certifiable?: boolean;
    alerte?: boolean; date_alerte?: string };
};
export type ChaineControle = { ok?: boolean; nb?: number; sites?: string[]; ecart_l?: number; declare_l?: number; attendu_l?: number; mesure_l?: number; estime_l?: number };
export type ChaineComptable = {
  /** Sources muettes au dernier calcul : l'envoi est bloqué et les derniers chiffres complets sont gardés. */
  sources_non_lues?: string[];
  mois: string; sites: number; totaux: ChaineTotaux; statuts_stock: Record<string, number>; confiance: Record<string, number>;
  /** `statuts` : nombre de SITES par statut, les mêmes nombres et libellés que le filtre et l'export ; `bilans` : nombre de bilans. */
  certification: { bilans: Record<string, number>; sites: number; sites_certifies: number; statuts?: Record<string, number>; libelles?: Record<string, string> };
  /** Tout le parc, sites non calculables compris (`totaux` : sites calculés). */
  totaux_parc?: { rajouts_retraits_l?: number | null };
  periodes_ouvertes: { sites: number; conso_estimee_non_certifiee_l: number; alertes_45j: number };
  controles: { bouclage_ligne: ChaineControle; continuite: ChaineControle; cumul: ChaineControle; non_calculables: ChaineControle; commentaires_manquants: ChaineControle;
    /** C2, C3, C6 (28/12/2026) : bloquants avant l'envoi. */
    negatifs?: ChaineControle; conso_nulle?: ChaineControle; bilan?: ChaineControle };
  /** C3 : `totaux` et `bilan` portent sur les sites calculés ; les autres sont hors des deux bornes, dits à part. */
  sites_calcules?: number; bilan?: { lignes: Array<{ cle: string; libelle: string; signe: string; valeur: number }>; somme_l: number; conso_declaree_l: number; check_l: number };
  non_calculables?: { sites: number; stock_debut_l: number; livraisons_l: number; rajouts_retraits_l: number; ecart_inventaire_l?: number };
  /** C4 : régularisation de la clôture précédente, par nature. */
  regularisations?: Record<"TRANSITION" | "R6", { sites: number; litres: number }>;
  releves_a_faire?: number; cuves_vides?: number; sites_hors_ge?: SitesHorsGe;
  /** A1 : ce que contient la conso estimée, pour que deux chiffres différents disent leur différence. */
  conso_estimee?: { litres: number; sites: number; dont_periode_ouverte_l: number; mesuree_l: number; regularisations_l: number };
  bloquant: boolean; calculable: boolean; motif: string | null; gele: boolean; premier_mois: string | null; peut_recalculer: boolean;
  lignes?: ChaineLigne[];
  livraisons_non_confirmees?: { sites: number; litres: number; demandes?: number; retraits_l?: number; livraisons_l?: number; rajouts_l?: number; net_l?: number;
    /** Clôturées dans ENOC sans quantité réalisée : pas « non confirmées », dites à part. */
    sans_quantite?: { demandes: number; sites: number; litres: number } };
  demarrage?: null | { sites: number; ecart_chaines_l: number; sites_avec_ecart: number; ck_anciennes: number; ck_estimees: number };
};
export type FiltreSites = "" | "mouvements" | "hors_ge" | "depart" | "alertes" | "non_confirmees" | "non_calculables";
export type ChaineSites = ChaineComptable & { total: number; page: number; limite: number; filtres: Record<string, number> };
export async function getChaineSites(mois: string, p: { filtre?: FiltreSites; q?: string; page?: number }) {
  const { data } = await api.get<ChaineSites>(`${BASE}/chaine-comptable/`, { params: cleanParams({ mois, lignes: "sites", limite: 25, ...p }) });
  return data;
}

// ─── Corrections de la clôture de décembre (28/12/2026) ─────────────
/** P1-8 : vols et écarts d'inventaire déclarés dans ENOC, rattachés au mois de leur clôture. */
export type DeclarationCloture = { id: number; code: string; site_id: string; site_name: string | null; famille: "VOL" | "ECART"; nature: string;
  litres: number; statut: string; statut_libelle: string; compte: boolean; doublon: boolean; detecte_le: string | null; saisi_par: string | null;
  fichier: string | null; valide_par: string | null; decide_le: string | null; motif: string | null; commentaire: string | null; decidable: boolean;
  cle_nature?: NatureDeclaration };
export type NatureDeclaration = "VOL" | "VIDANGE" | "ECART";
export type DeclarationsCloture = { mois: string; total: number; peut_valider: boolean; gele: boolean; note: string; lignes: DeclarationCloture[];
  familles: Array<{ famille: "VOL" | "ECART"; libelle: string; declarations: number; sites: number; litres: number; cloture_excel_l: number | null;
    ecart_l: number | null; valides_l: number }>;
  /** A3 : trois natures distinctes ; vols + vidanges = la famille « à instruire ». */
  natures?: Array<{ nature: NatureDeclaration; libelle: string; declarations: number; sites: number; litres: number; valides_l: number }>;
  mode?: "strict" | "transition"; valideur?: string | null };
export async function getDeclarationsCloture(mois: string) {
  const { data } = await api.get<DeclarationsCloture>(`${BASE}/chaine-comptable/declarations/`, { params: { mois } });
  return data;
}
/** P1-1, 1 bis : novembre clôturé et « Calcul EnerTrack (test) », site par site. */
export type CalculTest = { mois: string | null; total: number; page: number; limite: number; note?: string; detail?: string;
  resume?: Record<"conso" | "stock", { sites: number; cloture_l: number; calcul_l: number; dans_seuil: number }> & { sites: number };
  lignes: Array<{ site_id: string; site_name: string; region: string; stock_cloture_l: number | null; stock_calcul_l: number | null; ecart_stock_l: number | null;
    conso_cloture_l: number | null; conso_calcul_l: number | null; ecart_conso_l: number | null; motif: string | null }> };
export async function getCalculTest(page = 1) {
  const { data } = await api.get<CalculTest>(`${BASE}/chaine-comptable/calcul-test/`, { params: { page, limite: 25 } });
  return data;
}
/** P1-9 : anomalies de données ENOC à corriger avant la clôture. */
export type AnomalieEnoc = { type: string; type_libelle?: string; site_id: string; site_name: string | null; region: string | null; technicien: string | null;
  ref: string | null; jour: string | null; quantite_l: number | null; motif: string; nature?: string | null; avant_l?: number | null; apres_l?: number | null;
  valeur?: string | number | null };
export type ControleEnoc = { mois: string; du: string; au: string; total: number; page: number; limite: number;
  par_type: Array<{ type: string; libelle: string; nombre: number; sites: number; litres: number }>; regions: string[]; techniciens: string[];
  ponctions: { ajoutes_l: number; retires_l: number }; avertissements: string[]; notes?: string[]; lignes: AnomalieEnoc[] };
export type FiltresControle = { mois: string; type?: string; region?: string; technicien?: string; q?: string; page?: number };
export async function getControleEnoc(p: FiltresControle) {
  const { data } = await api.get<ControleEnoc>(`${BASE}/chaine-comptable/controle-enoc/`, { params: cleanParams({ ...p, limite: 50 }) });
  return data;
}
export const telechargerControleEnoc = ({ page: _page, ...p }: FiltresControle) =>
  telechargerBlob(`${BASE}/chaine-comptable/controle-enoc/`, { ...(cleanParams(p) as Record<string, string>), fichier: "xlsx" }, `controle_enoc_${p.mois}.xlsx`);

export async function getChaineComptable(mois: string, lignes: "0" | "a_commenter" | "periode_ouverte" = "a_commenter") {
  const { data } = await api.get<ChaineComptable>(`${BASE}/chaine-comptable/`, { params: { mois, lignes } });
  return data;
}
export async function recalculerChaineComptable(mois: string) {
  const { data } = await api.post(`${BASE}/chaine-comptable/recalculer/`, { mois });
  return data;
}
export async function commenterRegularisation(mois: string, site_id: string, texte: string) {
  const { data } = await api.post(`${BASE}/chaine-comptable/commentaire/`, { mois, site_id, texte });
  return data;
}
export type BilanTerrain = {
  id: number; site_id: string; mois: string; debut: { jour: string; stock_l: number | null; source: string };
  fin: { jour: string; stock_l: number | null; source: string } | null; entrees_l: number | null; pertes_qualifiees_l: number | null;
  variation_retenue_l: number | null; conso_theorique_l: number | null; ecart_l: number | null; seuil_l: number | null;
  statut: string; libelle: string; certifie: boolean; reserve_conversion: boolean; decision: string | null; decision_motif: string | null;
  /** Pourquoi le bilan n'est pas certifiable, ou combien de jours de sa conso théorique ont été complétés. */
  motif?: string | null; decision_par: string | null; actions: Array<"CERTIFIER_RESERVE" | "REFUSER" | "CONTESTER" | "ANNULER" | "QUALIFIER">;
  qualification?: { nature: string; libelle: string; litres: number | null } | null;
};
export type BilansTerrain = { mois: string; compteurs: ChaineComptable["certification"]; peut_valider: boolean; libelles: Record<string, string>;
  total: number; bilans: BilanTerrain[] };
export async function getBilansTerrain(mois: string, statut: string) {
  const { data } = await api.get<BilansTerrain>(`${BASE}/bilans-terrain/`, { params: { mois, statut, limite: 200 } });
  return data;
}
export async function deciderBilanTerrain(id: number, action: string, motif: string, qualification?: { nature: string; litres?: number | null }) {
  const { data } = await api.post<BilanTerrain>(`${BASE}/bilans-terrain/${id}/decision/`, { action, motif, ...(qualification ?? {}) });
  return data;
}

// § 3.4 : relances (J−3, J+5, > 45 jours) — Excel pour le Fuel Manager
export type EtapeRelance = "j-3" | "j+5" | "45j";
export const telechargerRelance = (mois: string, etape: EtapeRelance) =>
  telechargerBlob(`${BASE}/chaine-comptable/relances/`, { mois, etape, fichier: "xlsx" }, `enertrack_relance_${mois}.xlsx`);
export async function getRelance(mois: string, etape: EtapeRelance) {
  const { data } = await api.get<{ mois: string; etape: EtapeRelance; titre: string; sites: number; destinataires: number;
    dates: { j_moins_3: string | null; j: string | null; j_plus_5: string | null }; lignes: Array<Record<string, unknown>> }>(
    `${BASE}/chaine-comptable/relances/`, { params: { mois, etape } });
  return data;
}

export type EtatRelance = { etape: EtapeRelance; titre: string; due_du: string; due_au: string; partie: boolean; le: string | null; sites: number | null; destinataires: number | null;
  statut: "a_venir" | "en_attente" | "non_partie" | "manquee" | "envoye" | "rien_a_envoyer"; motif: string | null; essais: number };
export async function getEtatRelances(mois: string) {
  const { data } = await api.get<{ mois: string; etapes: EtatRelance[] }>(`${BASE}/chaine-comptable/relances/`, { params: { mois, etat: 1 } });
  return data;
}

// § 13 : clôture en double — export Finance EnerTrack comparé site par site au fichier de clôture Excel
export type ComparaisonCloture = {
  mois: string; fichier: string; feuille: string; colonnes: Record<string, string | null>; sites: number;
  resultats: Record<"CONCORDANT" | "ECART" | "ABSENT_ENERTRACK" | "ABSENT_EXCEL" | "ND_ENERTRACK" | "ND_EXCEL", number>;
  pct_concordants: number | null; concordance_totale: boolean; seuil: string; totaux: Record<string, number>;
  lignes: Array<{ site_id: string; site_name: string; resultat: string; libelle: string; ecarts: Record<string, number>; piste: string }>;
};
function formulaireComparaison(mois: string, fichier: File, format?: "xlsx") {
  const f = new FormData();
  f.append("mois", mois);
  f.append("fichier", fichier);
  if (format) f.append("format", format);
  return f;
}
export async function comparerClotureExcel(mois: string, fichier: File) {
  const { data } = await api.post<ComparaisonCloture>(`${BASE}/chaine-comptable/comparaison/`, formulaireComparaison(mois, fichier));
  return data;
}
export async function telechargerComparaison(mois: string, fichier: File) {
  const res = await api.post<Blob>(`${BASE}/chaine-comptable/comparaison/`, formulaireComparaison(mois, fichier, "xlsx"), { responseType: "blob" });
  const lien = URL.createObjectURL(res.data);
  const a = document.createElement("a");
  a.href = lien;
  a.download = `comparaison_cloture_${mois}.xlsx`;
  a.click();
  URL.revokeObjectURL(lien);
}

// § 5 (S6) : toute période — mois plein, plusieurs mois pleins (agrégés, PROVISOIRE), autre période (analyse)
export type AnalyseSite = {
  site_id: string; site_name: string; region: string; statut: string; libelle?: string; motif?: string; certifiable: false; exporte: false;
  debut?: { jour: string; stock_l: number | null; borne: string; statut: string; libelle: string; phrase: string; confiance?: string | null };
  fin?: { jour: string; stock_l: number | null; statut: string; libelle: string; phrase: string; confiance?: string | null };
  entrees_l?: number | null; pertes_l?: number | null; conso_l?: number | null; conso_theorique_l?: number | null;
  /** P1-14 : fin estimée → conso = théorique, écart non mesurable (jamais 0). */
  conso_estimee?: boolean; mesurable?: boolean; ecart_l?: number | null; ecart_libelle?: string; mouvements?: ChaineMouvement[]; cuve_vide?: boolean;
  reserves?: string[]; alertes?: string[];
};
export type ChainesPeriode = {
  type: "MOIS" | "MOIS_MULTIPLES" | "ANALYSE"; debut: string; fin: string; mois?: string[]; mois_hors_chaine?: string[]; note?: string;
  compteurs?: { sites: number; analyses: number; non_calculables: number; sans_cuve: number; estimes?: number; motifs?: Record<string, number> };
  totaux?: Record<string, number | null>;
  lignes?: AnalyseSite[]; page?: number; limite?: number; total?: number;
  terrain?: { compteurs: { certifies: number; a_qualifier: number; ouverts: number; autres: number }; variations_certifiees_l: number;
    ecarts_non_expliques_l: number; total: number };
  comptable?: { totaux: Partial<ChaineTotaux> & Record<string, number | null>; provisoires?: string[]; sites?: number; sites_incomplets?: number;
    mois?: string[] };
};
export async function getChainesPeriode(debut: string, fin: string, page = 1, site?: string) {
  const { data } = await api.get<ChainesPeriode>(`${BASE}/chaine-comptable/periode/`, { params: cleanParams({ debut, fin, page, limite: 50, site }) });
  return data;
}
