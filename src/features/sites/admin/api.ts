import { api } from "@/services/api";

export interface Site {
  id: number;
  site_id: string;
  name: string;

  modernized: boolean | null;
  ordered_typology: string | null;
  installed_typology: string | null;
  billing_typology: string | null;

  contract_number: string | null;
  meter_number: string | null;

  analysis_load: number | null;
  load_band: string | null;

  site_type: string | null;
  ordered_site_type: string | null;
  installed_site_type: string | null;

  configuration: string | null;
  target_mapping_key: string | null;

  transformer_capacity: number | null;

  indoor_billed_outdoor: boolean | null;
  not_yet_solarized: boolean | null;
  solarization_date: string | null;

  energy_desk_comment: string | null;
  load_comment_category: string | null;

  invoice_payment: string | null;
  grid_fee: boolean | null;
  batch_operational: string | null;

  scope_status: "IN_SCOPE" | "OUT_OF_SCOPE" | "UNKNOWN" | null;
  meter_status: string | null;

  zone: string | null;
  country: string;

  /** Lot R2 : référentiel unique GE (lecture seule ici ; correction par l'API referentiel-ge). null = non renseigné. */
  statut_ge?: StatutGe | null;
  nb_ge?: number | null;
  statut_ge_source?: string;
  statut_ge_manuel?: boolean;

  created_at?: string;
  updated_at?: string;
}

export interface GridTargetRule {
  id: number;
  configuration: string;
  site_type: string | null;
  load_band: string | null;

  target_kwh: number | null;
  target_kwh_per_day: number | null;
  grid_fee_amount: number | null;

  active: boolean;
  source_sheet: string | null;
  source_row: number | null;

  created_at?: string;
  updated_at?: string;
}

export const fetchSites = async (params?: Record<string, any>): Promise<Site[]> => {
  const all: Site[] = [];
  let path: string | null = "/core/sites/";
  let reqParams: Record<string, any> | undefined = { page_size: 1000, ...params };

  while (path) {
    const res: { data: Site[] | { results: Site[]; next?: string | null } } = await api.get(path, {
      params: reqParams,
    });
    const data = res.data;
    if (Array.isArray(data)) {
      all.push(...data);
      break;
    }
    all.push(...(data.results ?? []));
    const next: string | null = (data as { next?: string | null }).next ?? null;
    if (!next) break;
    try {
      const u = new URL(next);
      const rawPath = u.pathname + u.search;
      // Strip the baseURL's path prefix to avoid double-prefix (e.g. /api/api/...)
      const basePath = new URL(api.defaults.baseURL || "http://localhost").pathname.replace(/\/$/, "");
      path = basePath && rawPath.startsWith(basePath) ? rawPath.slice(basePath.length) : rawPath;
    } catch {
      path = next;
    }
    reqParams = undefined;
  }
  return all;
};

export type SitesPageParams = {
  page: number;
  page_size: number;
  search?: string;
  zone?: string;
  site_type?: string;
  invoice_payment?: string;
  scope_status?: string;
};

export type SitesPage = { count: number; results: Site[] };

/** Une page de sites, filtrée côté serveur (Gestion des sites). */
export const fetchSitesPage = async (params: SitesPageParams): Promise<SitesPage> => {
  const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== "" && v !== "all"));
  const { data } = await api.get<SitesPage | Site[]>("/core/sites/", { params: clean });
  return Array.isArray(data) ? { count: data.length, results: data } : data;
};

export type SitesStats = {
  total: number;
  modernized: number;
  solar_pending: number;
  indoor: number;
  in_scope: number;
  zones: string[];
};

/** Compteurs de la page, calculés en base. */
export const fetchSitesStats = () => api.get<SitesStats>("/core/sites/stats/").then((res) => res.data);

export const fetchSiteById = (id: number) =>
  api.get<Site>(`/core/sites/${id}/`).then((res) => res.data);

export const createSite = (data: Partial<Site>) =>
  api.post<Site>("/core/sites/", data).then((res) => res.data);

export const updateSite = (id: number, data: Partial<Site>) =>
  api.put<Site>(`/core/sites/${id}/`, data).then((res) => res.data);

export const patchSite = (id: number, data: Partial<Site>) =>
  api.patch<Site>(`/core/sites/${id}/`, data).then((res) => res.data);

export const deleteSite = (id: number) =>
  api.delete(`/core/sites/${id}/`).then((res) => res.data);

export const importSitesExcel = (file: File) => {
  const formData = new FormData();
  formData.append("file", file);

  return api
    .post("/core/import/", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    .then((res) => res.data);
};

export const fetchGridTargetRules = (params?: Record<string, any>) =>
  api
    .get<GridTargetRule[] | { results: GridTargetRule[] }>("/core/grid-target-rules/", {
      params,
    })
    .then((res) => {
      const data = res.data;
      return Array.isArray(data) ? data : data.results || [];
    });

export const fetchGridTargetRuleById = (id: number) =>
  api.get<GridTargetRule>(`/core/grid-target-rules/${id}/`).then((res) => res.data);

export const createGridTargetRule = (data: Partial<GridTargetRule>) =>
  api.post<GridTargetRule>("/core/grid-target-rules/", data).then((res) => res.data);

export const updateGridTargetRule = (id: number, data: Partial<GridTargetRule>) =>
  api.put<GridTargetRule>(`/core/grid-target-rules/${id}/`, data).then((res) => res.data);

export const patchGridTargetRule = (id: number, data: Partial<GridTargetRule>) =>
  api.patch<GridTargetRule>(`/core/grid-target-rules/${id}/`, data).then((res) => res.data);

export const deleteGridTargetRule = (id: number) =>
  api.delete(`/core/grid-target-rules/${id}/`).then((res) => res.data);

export const importGridTargetRulesExcel = (file: File) => {
  const formData = new FormData();
  formData.append("file", file);

  return api
    .post("/core/grid-target-rules/import/", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    .then((res) => res.data);
};
// ─── Référentiel unique des sites et des GE (addendum PO-1, lot R2) ─────────
export type StatutGe = "GE_FIXE" | "SANS_GE" | "GE_MOBILE";
export const STATUT_GE_LABELS: Record<StatutGe, string> = { GE_FIXE: "GE fixe", SANS_GE: "Sans GE", GE_MOBILE: "GE mobile ponctuel" };

export interface ReferentielIssue { code: string; libelle: string; site_id: string | null; detail: string }
export interface ReferentielGe {
  calcule: boolean;
  peut_corriger: boolean;
  peut_saisir_puissance?: boolean;
  detail?: string;
  mois?: string;
  sites?: number;
  statuts?: Record<StatutGe, number>;
  non_renseignes?: number;
  ge?: number;
  ge_par_statut?: Record<"AUTO" | "A_VALIDER" | "VALIDE" | "REJETE", number>;
  a_corriger?: number;
  sources_absentes?: string[];
  base_ge?: string | null;
  calcule_le?: string;
  calcule_par?: string;
  par_code?: Record<string, number>;
  controles: Record<string, string>;
  issues: ReferentielIssue[];
  issues_total?: number;
}
export interface ReferentielGenset {
  ge_id: string; numero: number; fabricant: string | null; plaque_lue: string | null; plaque_source: string | null;
  modele_valide: string | null; courbe_cph_id: string | null; kva: number | null; prp_kw: number | null;
  statut_validation: "AUTO" | "A_VALIDER" | "VALIDE" | "REJETE"; statut_motif: string | null; valide_par: string | null;
  valide_le: string | null; actif: boolean;
  /** Lot R3 § 4 : puissance saisie (dernier recours du Contrôle CPH, jours sans puissance mesurée). */
  puissance_saisie_kw?: number | null; puissance_saisie_motif?: string | null; puissance_saisie_par?: string | null;
  puissance_saisie_le?: string | null;
}
export interface ReferentielSite {
  site_id: string; name: string; statut_ge: StatutGe | null; nb_ge: number | null; source: string | null; motif: string | null;
  manuel: boolean; mois: string | null; maj_le: string | null; maj_par: string | null;
  ge: ReferentielGenset[];
  cuves: Array<{ tank_id: string; capacite_l: number | null; modele: string | null; validation: string; fuel_sensor: string | null; fuel_sensor_fiable: boolean | null }>;
  a_corriger: ReferentielIssue[];
}

export async function fetchReferentielGe(params: { code?: string; site?: string } = {}): Promise<ReferentielGe> {
  const { data } = await api.get("/fuel-tracking/referentiel-ge/", { params });
  return data;
}
export async function recalculerReferentielGe(mois?: string) {
  const { data } = await api.post("/fuel-tracking/referentiel-ge/recalculer/", mois ? { mois } : {});
  return data;
}
export async function fetchReferentielSite(siteId: string): Promise<ReferentielSite> {
  const { data } = await api.get(`/fuel-tracking/referentiel-ge/sites/${encodeURIComponent(siteId)}/`);
  return data;
}
export async function saisirPuissanceGe(geId: string, body: { puissance_kw?: string; motif: string; annuler?: boolean }) {
  const { data } = await api.post(`/fuel-tracking/referentiel-ge/ge/${encodeURIComponent(geId)}/puissance/`, body);
  return data;
}
export async function corrigerStatutGe(siteId: string, body: { statut_ge?: StatutGe | null; motif?: string; annuler?: boolean }) {
  const { data } = await api.post(`/fuel-tracking/referentiel-ge/sites/${encodeURIComponent(siteId)}/statut/`, body);
  return data;
}
