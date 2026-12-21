// Rubrique « Base complète » : base de sites unique GRID + Carburant (lecture seule).
// API : core/views_base_complete.py — liste paginée côté serveur, synthèse, fiche d'un site, export Excel et import
// en mise à jour seule (core/base_complete_excel.py). Valeur absente = null.
import { api } from "@/services/api";
import type { StatutGe } from "../admin/api";

export interface SiteBase {
  site_id: string;
  name: string | null;
  zone: string | null;
  statut_ge: StatutGe | null;
  nb_ge: number | null;
  raccordement_grid: string;
  billing_typology: string | null;
  installed_typology: string | null;
  ordered_typology: string | null;
  load_band: string | null;
  site_type: string | null;
  configuration: string | null;
  contract_number: string | null;
  meter_number: string | null;
  tarif_senelec: string;
  tension: string;
  puissance_souscrite_kw: number | null;
  porteur_facture: string;
  invoice_payment: string | null;
  grid_fee: boolean | null;
  scope_status: "IN_SCOPE" | "OUT_OF_SCOPE" | "UNKNOWN" | null;
  nb_cuves: number | null;
  capacite_cuves_l: number | null;
  fuel_sensor: string;
  gardiennage: string;
  referentiel_origine: string;
  referentiel_a_valider: boolean;
  referentiel_maj_le: string | null;
  updated_at: string | null;
  /** Pilotage GRID (jeu importé) : dernière facture, contrat, TTC du dernier mois complet du site (≥ 28 jours facturés)
   *  et moyenne de ses mois complets sur 12 mois. */
  pg_derniere_facture: string | null;
  pg_contrat: number | null;
  pg_ttc_dernier_mois: number | null;
  pg_ttc_moyen_12m: number | null;
  pg_mois: string | null;
  pg_mois_complet: string | null;
}

export interface Page<T> { count: number; next: string | null; previous: string | null; results: T[] }

export interface Synthese {
  total: number;
  a_valider: number;
  avec_cuves: number;
  capacite_totale_l: number | null;
  avec_pilotage: number;
  avec_contrat: number;
  avec_gardiennage: number;
  par_zone: Record<string, number>;
  par_statut_ge: Record<string, number>;
  par_raccordement: Record<string, number>;
  par_tarif: Record<string, number>;
  par_porteur: Record<string, number>;
  par_tension: Record<string, number>;
  par_fuel_sensor: Record<string, number>;
  par_gardiennage: Record<string, number>;
  par_scope: Record<string, number>;
  par_origine: Record<string, number>;
  zones: string[];
  tarifs: string[];
  porteurs: string[];
  derniere_synchro: { lot: string; cree_le: string } | null;
}

export interface FicheSite extends SiteBase {
  sources: Record<string, { source: string; date: string }>;
  champs_manuels: string[];
  analysis_load: number | null;
  energy_desk_comment: string | null;
  statut_ge_source: string;
  statut_ge_motif: string;
  contrats: { numero_compte_contrat: string; first_seen_at: string; last_seen_at: string; source_filename: string | null }[];
  pilotage: null | {
    nom: string; region: string; tarif: string; tension: string; puissance_kw: number | null; porteur: string;
    contrat: number | null; derniere_facture: string | null; changement_contrat: boolean;
    mois: { month: string; ht: number; ttc: number; k1: number; k2: number; jours: number }[];
  };
  journal: { lot: string; champ: string; ancien: string; nouveau: string; source: string; cree_le: string }[];
}

export type Filtres = Record<string, string>;

const propres = (f: Filtres) => Object.fromEntries(Object.entries(f).filter(([, v]) => v !== "" && v !== "all"));

export const fetchBaseSites = async (params: Filtres & { page: number; page_size: number; ordering: string }): Promise<Page<SiteBase>> =>
  (await api.get("/core/base-complete/sites/", { params: propres(params as Filtres) })).data;

export const fetchBaseSynthese = async (f: Filtres): Promise<Synthese> =>
  (await api.get("/core/base-complete/synthese/", { params: propres(f) })).data;

export const fetchFicheSite = async (siteId: string): Promise<FicheSite> =>
  (await api.get(`/core/base-complete/sites/${encodeURIComponent(siteId)}/`)).data;

/** Le tableau filtré en Excel (toutes les colonnes, par partie). */
export async function exporterBase(f: Filtres & { ordering: string }): Promise<void> {
  const r = await api.get("/core/base-complete/export/", { params: propres(f as Filtres), responseType: "blob" });
  const nom = /filename="([^"]+)"/.exec(r.headers["content-disposition"] ?? "")?.[1] ?? "base_complete.xlsx";
  const url = URL.createObjectURL(r.data as Blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nom;
  a.click();
  URL.revokeObjectURL(url);
}

export interface ResultatImport {
  applique: boolean;
  lot: string | null;
  lignes: number;
  sites_modifies: number;
  valeurs_modifiees: number;
  par_champ: Record<string, number>;
  colonnes_lecture_seule_ignorees: Record<string, number>;
  inconnus: string[];
  nb_inconnus: number;
  invalides: { ligne: number; site: string; message: string }[];
  nb_invalides: number;
  exemples: { site: string; champ: string; ancien: string; nouveau: string }[];
}

/** Import du fichier modifié : mise à jour seule. appliquer=false → aperçu, rien n'est écrit. */
export async function importerBase(fichier: File, appliquer: boolean): Promise<ResultatImport> {
  const fd = new FormData();
  fd.append("fichier", fichier);
  if (appliquer) fd.append("appliquer", "1");
  return (await api.post("/core/base-complete/import/", fd, { headers: { "Content-Type": "multipart/form-data" } })).data;
}
