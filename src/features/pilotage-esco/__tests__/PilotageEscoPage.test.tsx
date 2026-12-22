import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Réponses de l'API ESCO par adresse (aucun autre appel attendu).
const ticket = {
  id: 1, reference: "TK-1", source: "MARGE_NOK", source_libelle: "Marge GRID négative", site_code: "DKR_0028", site_nom: "ALMADIES08", periode: "2026-11",
  probleme: "Marge GRID négative depuis 3 mois.", montant_en_jeu: 412000, montant_libelle: "Perte du mois", responsable_role: "GRID_MANAGER",
  responsable_role_libelle: "Grid Manager", responsable: null, echeance: "2026-12-10", en_retard: true, statut: "OUVERT", statut_libelle: "Ouvert",
  cloture: null, cloture_libelle: null, gain_valide: null, gain_valide_le: null, cree_le: "2026-12-01", clos_le: null, donnees: {},
};
const accueil = {
  genere_le: "2026-12-22T05:20:00Z",
  marge: { disponible: true, periode: "2026-11", redevance_grid: 412_600_000, cout_grid_ht: 371_250_000, marge_grid: 41_350_000, nb_sites: 2672, nb_sites_nok: 148,
    perte_sites_nok: -6_830_000, nb_provisoires: 0, nb_nok_critiques: 0, nb_sites_sans_marge_reelle: 0, formule: "", source: "",
    carburant: { disponible: false, raison: "Pas de redevance carburant en FCFA." }, om: { disponible: false, raison: "Aucun coût O&M enregistré." } },
  cout_carburant: { disponible: false, raison: "Aucune mesure de litres." },
  certification: { disponible: false, raison: "Aucune campagne." },
  en_jeu: { montant: 412000, nb: 1, nb_en_retard: 1, par_source: {}, note: "Tickets ouverts." },
  recupere: { disponible: false, raison: "Aucun gain validé." }, nb_clos_annee: 0, leviers: [], actions: [ticket],
  fraicheur: { nb_en_alerte: 1, tout_a_jour: false, sources: [
    { cle: "factures_senelec", libelle: "Factures Sénélec", etat: "A_JOUR", derniere_date: "2026-12-20", age_jours: 2, periode: "2026-11", detail: null, type: "import" },
    { cle: "closing_carburant", libelle: "Closing carburant", etat: "EN_RETARD", derniere_date: "2026-11-05", age_jours: 47, periode: "2026-10", detail: null, type: "import" },
  ] },
};
vi.mock("@/services/api", () => ({
  api: { get: (url: string) => {
    if (url.includes("/esco/accueil/")) return Promise.resolve({ data: accueil });
    if (url.includes("/esco/tickets/")) return Promise.resolve({ data: { count: 1, page: 1, pages: 1, results: [ticket], roles: [], sources: [] } });
    return Promise.reject(new Error(`inattendu : ${url}`));
  } },
}));

import PilotageEscoPage from "../PilotageEscoPage";

const afficher = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter><PilotageEscoPage /></MemoryRouter>
  </QueryClientProvider>,
);

beforeEach(() => localStorage.clear());

describe("Pilotage ESCO", () => {
  it("en-tête avec l'état des sources, indicateurs et « non disponible » avec sa raison", async () => {
    afficher();
    expect(await screen.findByText("1/2 sources à jour")).toBeTruthy();
    expect(screen.getByText("Closing carburant")).toBeTruthy();          // seule la source en retard est listée
    expect(screen.queryByText("Factures Sénélec")).toBeNull();           // les sources à jour sont au survol
    expect(screen.getByText("41,4 M F")).toBeTruthy();
    expect(screen.getByText("148")).toBeTruthy();
    expect(screen.getByText("Aucun gain validé.")).toBeTruthy();
    expect(screen.getAllByText("DKR_0028").length).toBeGreaterThan(0);
  });

  it("la bascule Fuel ne garde que les blocs carburant", async () => {
    afficher();
    await screen.findByText("148");
    fireEvent.click(screen.getByRole("radio", { name: /Fuel/ }));
    await waitFor(() => expect(screen.queryByText("148")).toBeNull());
    expect(screen.getByText("Coût carburant estimé")).toBeTruthy();
    expect(screen.getByText(/Tickets carburant/)).toBeTruthy();
  });
});
