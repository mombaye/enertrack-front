// Validation mensuelle des consommations fuel (spécification Fuel Manager v1.2) — nouvelles routes /fuel-tracking/validation/.
import { api } from "@/services/api";

const BASE = "/fuel-tracking/validation";

export type VStatut = "CONFORME" | "A_SURVEILLER" | "A_INSTRUIRE" | "NON_VALIDABLE" | "HORS_PERIMETRE";

export type ValidationRun = {
  id: number;
  mois: string;
  pays: string;
  lance_par: string;
  ts: string;
  statut: "BROUILLON" | "VERROUILLE";
  verrouille_le: string | null;
  param_version: string;
  data_snapshot_id: string;
  duree_s: number | null;
  /** Compteur unique du mois (bilans terrain, § 15.3) ; absent avant décembre 2026. */
  certification_unique?: import("./fuelTracking").CompteurUnique | null;
  resume: {
    nb_sites?: number;
    /** Lot R2 : « N calculés sur M sites avec GE », figé dans le run. */
    perimetre_ge?: import("./fuelTracking").PerimetreGe;
    couverture?: { sites_debut_et_fin: number; pct: number | null };
    statuts?: Partial<Record<VStatut, number>>;
    /** Lot R1 : règle unique du module Fuel, à côté du statut v1.2 pendant la migration. */
    certification?: { CERTIFIE: number; NON_CERTIFIE: number; NON_CALCULABLE: number; regle_version: string | null; changent_de_statut: number };
    confiances?: Record<string, number>;
    volume_par_confiance_l?: Record<string, number>;
    sites_valides_stock_calcule?: number;
    bouclage_finance_ok?: number;
    reseau_ponctions?: { ajouts_l: number; retraits_l: number; solde_l: number; nb_ajouts: number; nb_retraits: number };
    erreurs?: string[];
    points_ouverts?: string[];
    fenetre?: [string, string];
  };
};

export type ValidationSiteRow = {
  site_id: string;
  zone: string;
  statut: VStatut;
  statut_brut: string;
  methode_reference: "THEORIQUE" | "REPLI_M1" | "AUCUNE";
  sens_ecart: "SUR" | "SOUS" | "NUL" | null;
  confiance: "A" | "B" | "C" | null;
  nb_jours_intervalle: number | null;
  stock_start_l: number | null;
  stock_end_l: number | null;
  vs_l: number | null;
  theo_basse_l: number | null;
  theo_centrale_l: number | null;
  theo_haute_l: number | null;
  tolerance_l: number | null;
  ecart_hors_bande_l: number | null;
  heures_min: number | null;
  heures_max: number | null;
  tau: number | null;
  cph_central: number | null;
  cph_methode: string | null;
  conso_mois_l: number | null;
  stock_debut_mois_l: number | null;
  stock_fin_mois_l: number | null;
  ecart_bouclage_l: number | null;
  finance_statut: string;
  force: boolean;
  drapeaux: { BLOQUANT: number; MAJEUR: number; INFO: number; codes: string[] };
};

export type ValidationFlag = { code: string; gravite: "BLOQUANT" | "MAJEUR" | "INFO"; message: string; objet_ref: string; action_attendue: string; role_cible: string };

export type ValidationSiteDetail = {
  run: ValidationRun;
  resultat: Omit<ValidationSiteRow, "drapeaux"> & {
    reading_start_id: string[];
    reading_end_id: string[];
    ts_start: string | null;
    ts_end: string | null;
    livraisons_l: number | null;
    ajouts_l: number | null;
    retraits_l: number | null;
    vols_l: number | null;
    pertes_l: number | null;
    conso_jour_l: number | null;
    conso_mois_prorata_l: number | null;
    heures_sources: Array<{ sources?: Record<string, number | null>; retenues?: string[]; regle?: number } | null>;
    force_par: string;
    force_motif: string;
    force_piece: string;
    statut_avant_forcage: string;
    detail: Record<string, unknown>;
  };
  drapeaux: ValidationFlag[];
  entrees: {
    cuves?: Array<{ releves?: Array<{ reading_id: string; ts: string; methode: string; litres_declares: number | null; source_system: string; role?: string; sonde_fiable?: boolean; sonde_motif?: string | null }> }>;
    mouvements?: Array<{ movement_id: string; ticket?: string; type: string; ts: string; statut: string; qte_reelle_l: number | null; qte_approuvee_l?: number | null }>;
  };
  historique: Array<{ run_id: number; mois: string; statut: string; vs_l: number | null; conso_mois_l: number | null }>;
  sens_txt: Record<string, string>;
};

export async function getValidationRuns(mois?: string) {
  const { data } = await api.get<{ runs: ValidationRun[]; peut_valider: boolean }>(`${BASE}/runs/`, { params: mois ? { mois } : {} });
  return data;
}

export async function launchValidationRun(mois: string) {
  const { data } = await api.post<{ task_id: string; mois: string }>(`${BASE}/runs/`, { mois });
  return data;
}

export async function getValidationRun(
  id: number,
  params: { statut?: string; confiance?: string; q?: string; drapeau?: string; tri?: string; page?: number; limit?: number },
) {
  const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v));
  const { data } = await api.get<{ run: ValidationRun; sites: ValidationSiteRow[]; total: number; page: number; limit: number; peut_valider: boolean }>(`${BASE}/runs/${id}/`, { params: clean });
  return data;
}

export async function getValidationSite(id: number, siteId: string) {
  const { data } = await api.get<ValidationSiteDetail>(`${BASE}/runs/${id}/sites/${encodeURIComponent(siteId)}/`);
  return data;
}

export async function forceValidationSite(id: number, siteId: string, motif: string, piece: string) {
  const { data } = await api.post(`${BASE}/runs/${id}/sites/${encodeURIComponent(siteId)}/forcer/`, { motif, piece });
  return data;
}

export async function lockValidationRun(id: number) {
  const { data } = await api.post<ValidationRun>(`${BASE}/runs/${id}/verrouiller/`);
  return data;
}

export async function replayValidationRun(id: number) {
  const { data } = await api.post<{ run_id: number; sites: number; differents: string[] }>(`${BASE}/runs/${id}/rejouer/`);
  return data;
}

export async function exportValidationRun(id: number, fichier: "csv" | "xlsx") {
  const { data } = await api.get(`${BASE}/runs/${id}/export/`, { params: { fichier }, responseType: "blob" });
  return data as Blob;
}
