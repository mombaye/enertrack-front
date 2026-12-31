// Pilotage ESCO (MVP0, 21/12/2026) — API esco/views.py. Chiffres déjà calculés par la plateforme ;
// un bloc { disponible: false, raison } s'affiche « non disponible » avec sa raison, jamais 0.
import { api } from "@/services/api";

export interface NonDispo { disponible: false; raison: string }

export interface BlocMarge {
  disponible: true;
  periode: string;
  redevance_grid: number | null;
  cout_grid_ht: number | null;
  marge_grid: number | null;
  nb_sites: number;
  nb_sites_nok: number;
  perte_sites_nok: number | null;
  nb_provisoires: number;
  /** Redevance calculée avec un load mesuré ou repris, en attendant le load du mois. */
  nb_load_provisoire?: number;
  nb_nok_critiques: number;
  nb_sites_sans_marge_reelle: number;
  formule: string;
  carburant: NonDispo;
  om: NonDispo;
  source: string;
}

export interface BlocCarburant {
  disponible: true; periode: string; litres_mesures: number; nb_sites: number; prix_litre: number;
  montant_estime: number; note: string; source: string;
}

export interface BlocCertification {
  disponible: true; taux_mesure: number; taux_historique: number; nb_factures: number; campagne: number;
  date: string; note: string; source: string;
}

export type Statut = "OUVERT" | "EN_COURS" | "CLOS";
export type Source = "MARGE_NOK" | "CERTIFICATION" | "NON_PARVENUE" | "PENALITE_COSPHI" | "PENALITE_PUISSANCE"
  | "TARIF_OPTIMISABLE" | "FUEL_RUPTURE" | "FUEL_NON_CERTIFIE";

export interface Ticket {
  id: number;
  reference: string;
  source: Source;
  source_libelle: string;
  site_code: string;
  site_nom: string;
  periode: string;
  probleme: string;
  montant_en_jeu: number | null;
  montant_libelle: string;
  responsable_role: string;
  responsable_role_libelle: string;
  responsable: { id: number; nom: string } | null;
  echeance: string | null;
  en_retard: boolean;
  statut: Statut;
  statut_libelle: string;
  cloture: string | null;
  cloture_libelle: string | null;
  gain_valide: number | null;
  gain_valide_le: string | null;
  cree_le: string;
  clos_le: string | null;
  donnees: Record<string, unknown>;
  manuel?: boolean;
  /** Réclamé à Sénélec (dernière trace de l'historique). */
  reclame?: boolean;
  /** Région du site dans le référentiel ; null si le site n'y est pas. */
  region?: string | null;
}

export interface Evenement {
  action: string; libelle: string; detail: string; avant: Record<string, unknown> | null;
  apres: Record<string, unknown> | null; par: string; le: string;
}
export type TicketDetail = Ticket & { evenements: Evenement[] };

export interface Levier {
  cle: string; libelle: string; disponible: boolean; montant?: number | null; nb_sites?: number | null;
  unite?: string; lien?: string; raison?: string;
}

export interface SourceFraicheur {
  cle: string; libelle: string; etat: "A_JOUR" | "EN_RETARD" | "JAMAIS"; derniere_date: string | null;
  age_jours: number | null; periode: string | null; detail: string | null; type: "synchro" | "import";
}

export interface Accueil {
  genere_le: string;
  periodes?: string[];
  /** Nombre de sites du référentiel unique (pays du compte). */
  perimetre_sites?: number;
  marge: BlocMarge | NonDispo;
  cout_carburant: BlocCarburant | NonDispo;
  certification: BlocCertification | NonDispo;
  en_jeu: {
    montant: number | null; nb: number; nb_en_retard: number;
    par_source: Record<Source, { nb: number; montant: number | null }>; note: string;
  };
  recupere: { disponible: true; montant: number | null; nb_tickets: number; annee: number } | NonDispo;
  nb_clos_annee: number;
  leviers: Levier[];
  actions: Ticket[];
  fraicheur: { sources: SourceFraicheur[]; nb_en_alerte: number; tout_a_jour: boolean };
}

export interface PageTickets {
  count: number; page: number; pages: number; results: Ticket[];
  roles: { valeur: string; libelle: string }[];
  sources: { valeur: Source; libelle: string }[];
  familles?: { valeur: string; libelle: string }[];
}

export interface FiltresTickets {
  statut: string; source: string; role: string; q: string; mes_tickets: boolean; tri: string; famille?: string;
}

export const fetchAccueil = (periode?: string) => api.get<Accueil>("/esco/accueil/", { params: { periode } }).then((r) => r.data);

export const fetchTickets = (f: FiltresTickets, page: number, page_size: number) =>
  api.get<PageTickets>("/esco/tickets/", {
    params: { ...f, mes_tickets: f.mes_tickets ? 1 : undefined, page, page_size },
  }).then((r) => r.data);

export const fetchTicket = (id: number) => api.get<TicketDetail>(`/esco/tickets/${id}/`).then((r) => r.data);

export const agirTicket = (id: number, corps: Record<string, unknown>) =>
  api.post<TicketDetail>(`/esco/tickets/${id}/action/`, corps).then((r) => r.data);

export const fetchUtilisateurs = () =>
  api.get<{ id: number; nom: string; role: string }[]>("/esco/utilisateurs/").then((r) => r.data);

// Module de la matrice ESCO dont relève chaque source (même table que esco/droits.py MODULE_SOURCE).
export const MODULE_SOURCE: Record<Source, "FINANCIER" | "FACTURATION" | "ENERGIE" | "CARBURANT"> = {
  MARGE_NOK: "FINANCIER", CERTIFICATION: "FACTURATION", NON_PARVENUE: "FACTURATION", PENALITE_COSPHI: "ENERGIE",
  PENALITE_PUISSANCE: "ENERGIE", TARIF_OPTIMISABLE: "ENERGIE", FUEL_RUPTURE: "CARBURANT", FUEL_NON_CERTIFIE: "CARBURANT",
};

// ── Écrans GRID de la maquette (28/12/2026) — API esco/services/ecrans.py et colonnes.py ─────────────────────────────
export type Colonne = "A_QUALIFIER" | "EN_COURS" | "RECLAME" | "CLOS";
export interface SyntheseTickets {
  nb_ouverts: number; nb_en_retard: number; montant_en_jeu: number | null; nb_non_chiffres: number;
  delai_cloture_j: number | null; nb_clos_90j: number; cible_cloture_j: number; recupere_mois: number | null; nb_gains_mois: number;
  colonnes: { cle: Colonne; libelle: string; nb: number; montant: number | null }[];
}
export interface NouveauTicket {
  source: Source; site_code: string; probleme: string; montant_en_jeu?: string; echeance?: string; responsable_role?: string; periode?: string;
}
export interface QualiteLigne { cle: string; libelle: string; nb: number | null; total: number | null; pct: number | null; detail: string; raison: string | null }
export type EtatControle = "OK" | "ECART" | "ND";
export interface ControlesPaiements {
  controles: { cle: string; libelle: string; nb: number | null; detail: string; etat: EtatControle }[];
  plus_anciennes: { numero: number; contrat: number; site_id: string; site_name: string; date: string; ttc: number; age_jours: number | null; porteur: string; statut: string }[];
}
export interface ExceptionConso {
  site_id: string; site_name: string | null; zone: string | null; facturee_kwh: number | null; efms_kwh: number | null; ecart_efms_pct: number | null;
  solaire_kwh: number | null; solaire_cible_kwh: number | null; target_kwh: number | null; ecart_target_pct: number | null; diagnostic: string;
}
export interface ConsoSynthese {
  periodes: string[]; periode: string | null; tolerance_pct: number;
  lots: { periode: string; statut: "PENDING" | "RUNNING" | "DONE" | "FAILED" | null; libelle: string; total: number | null; non_calculables: number | null; termine_le: string | null }[];
  kpis: null | {
    nb_sites: number; facturee_kwh: number | null; nb_facturee: number; efms_kwh: number | null; nb_efms: number; solaire_kwh: number | null; nb_solaire: number;
    solaire_cible_kwh: number | null; hors_target: number | null; au_dessus: number; evalues_target: number; sans_target: number; sans_target_pct: number | null; target_load_repris?: number;
  };
  exceptions: ExceptionConso[]; nb_exceptions: number;
}
export interface PenaliteLigne { site_id: string; site_name: string; contrat: string; nb_mois: number; dernier_mois: string; total: number; par_mois: number; pct_ht: number | null }
type Opportunites = { opportunites: { nb: number; gain: number | null; date: string } | null };
export type PenalitesSynthese = Opportunites & (NonDispo | {
  disponible: true; de: string; a: string; nb_mois: number; bonus_cosphi: number; malus_cosphi: number; prime_fixe: number;
  nb_sites_malus: number; nb_sites_prime: number; malus: PenaliteLigne[]; prime: PenaliteLigne[];
});
export type CandidatsEfficacite = NonDispo | {
  disponible: true; periode: string; nb: number;
  lignes: { site_id: string; site_name: string | null; zone: string | null; typologie: string | null; conso_kwh: number; reference_kwh: number; ecart_pct: number; gain_an: number | null }[];
};
export interface EcartsReferentiel {
  nb_sites: number; contrats_sans_site: number | null; typologie_renseignee_pct: number | null;
  lignes: { source: string; nb: number | null; inconnus: number | null; absents: number | null; exemples: string[]; etat: EtatControle | "REFERENCE" }[];
  regions: { code: string; region: string; nb_sites: number; autres_zones: { zone: string; nb: number }[] }[];
  a_fusionner: { champ: string; valeurs: { valeur: string; nb: number }[]; proposee: string; nb_sites: number }[];
}

export interface HistoriqueSite {
  site_id: string;
  // efms_kwh : nom d'origine gardé dans l'API ; la mesure vient de Snowflake (Grid, sinon compteur AC)
  lignes: { periode: string; facturee_kwh: number | null; efms_kwh: number | null; mesure_source?: "Grid" | "ACM" | null; mesure_motif?: string | null;
    grid_dispo_h_jour?: number | null; grid_coupures?: number | null; grid_motif?: string | null; ecart_pct: number | null; solaire_kwh: number | null; solaire_motif?: string | null; solaire_cible_kwh: number | null;
    litres_ge: number | null; cout_kwh: number | null; part_solaire_pct: number | null; certification: string | null }[];
}

const ecran = <T,>(bloc: string, params?: Record<string, string | undefined>) => api.get<T>(`/esco/ecrans/${bloc}/`, { params }).then((r) => r.data);
export const fetchQualite = (periode?: string) => ecran<{ periode: string | null; lignes: QualiteLigne[] }>("qualite", { periode });
export const fetchControlesPaiements = () => ecran<ControlesPaiements>("paiements");
export const fetchConsoSynthese = (periode?: string, zone?: string) => ecran<ConsoSynthese>("conso", { periode, zone });
export const fetchHistoriqueSite = (site: string) => ecran<HistoriqueSite>("historique", { site });
export const fetchCandidats = () => ecran<CandidatsEfficacite>("candidats");
export const fetchPenalitesSynthese = () => ecran<PenalitesSynthese>("penalites");
export const fetchEcartsReferentiel = () => ecran<EcartsReferentiel>("referentiel");

const propres = (f: FiltresTickets) => ({ ...f, mes_tickets: f.mes_tickets ? 1 : undefined });
export const fetchSyntheseTickets = (f: FiltresTickets) => api.get<SyntheseTickets>("/esco/tickets/synthese/", { params: propres(f) }).then((r) => r.data);
export const fetchColonne = (f: FiltresTickets, colonne: Colonne, page_size: number) =>
  api.get<PageTickets>("/esco/tickets/", { params: { ...propres(f), statut: "tous", colonne, page: 1, page_size } }).then((r) => r.data);
export const creerTicket = (corps: NouveauTicket) => api.post<Ticket>("/esco/tickets/", corps).then((r) => r.data);
/** Nombre de tickets « facture non parvenue » réclamés à Sénélec, et parmi eux ceux déjà clos (facture reçue ou résolue). */
export const fetchReclamations = async () => {
  const n = (statut: string) => api.get<PageTickets>("/esco/tickets/", { params: { source: "NON_PARVENUE", reclame: 1, statut, page_size: 1 } }).then((r) => r.data.count);
  const [envoyees, closes] = await Promise.all([n("tous"), n("CLOS")]);
  return { envoyees, closes };
};
