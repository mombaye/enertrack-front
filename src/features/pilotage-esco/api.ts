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
}

export interface FiltresTickets {
  statut: string; source: string; role: string; q: string; mes_tickets: boolean; tri: string;
}

export const fetchAccueil = () => api.get<Accueil>("/esco/accueil/").then((r) => r.data);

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
