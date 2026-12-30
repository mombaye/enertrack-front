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
  genere_le: "2026-12-22T05:20:00Z", periodes: ["2026-11", "2026-10"],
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
    if (url.includes("/esco/tickets/synthese/")) return Promise.resolve({ data: { nb_ouverts: 1, nb_en_retard: 1, montant_en_jeu: 412000, nb_non_chiffres: 0, delai_cloture_j: null,
      nb_clos_90j: 0, cible_cloture_j: 7, recupere_mois: null, nb_gains_mois: 0, colonnes: [
        { cle: "A_QUALIFIER", libelle: "À qualifier", nb: 1, montant: 412000 }, { cle: "EN_COURS", libelle: "En cours", nb: 0, montant: null },
        { cle: "RECLAME", libelle: "Réclamé à Sénélec", nb: 0, montant: null }, { cle: "CLOS", libelle: "Clos — gain validé", nb: 0, montant: null }] } });
    if (url.includes("/esco/ecrans/qualite/")) return Promise.resolve({ data: { periode: "2026-11", lignes: [
      { cle: "target", libelle: "Target de consommation définie", nb: 3, total: 4, pct: 75, detail: "sites évalués", raison: null },
      { cle: "stock", libelle: "Stock carburant connu", nb: null, total: null, pct: null, detail: "", raison: "Stocks projetés indisponibles." }] } });
    if (url.includes("/esco/tickets/")) return Promise.resolve({ data: { count: 1, page: 1, pages: 1, results: [ticket], roles: [], sources: [] } });
    return Promise.reject(new Error(`inattendu : ${url}`));
  } },
}));

import PilotageEscoPage from "../PilotageEscoPage";

const afficher = (adresse = "/pilotage-esco") => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[adresse]}><PilotageEscoPage /></MemoryRouter>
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

  it("choix du mois, qualité des données sans 0 inventé, et un lien vers les tickets au lieu de la liste", async () => {
    afficher();
    expect(await screen.findByText("75 %")).toBeTruthy();
    expect(screen.getByText("Stocks projetés indisponibles.")).toBeTruthy();
    expect((screen.getByLabelText("Mois de la marge") as HTMLSelectElement).options.length).toBe(2);
    expect(screen.queryByRole("region", { name: "À qualifier" })).toBeNull();
    expect(screen.getByRole("link", { name: /Voir tous les tickets/ }).getAttribute("href")).toBe("/pilotage-esco#tickets");
  });

  it("« Anomalies & tickets » : seulement les tickets, sans le pilotage au-dessus", async () => {
    afficher("/pilotage-esco#tickets");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("ESCO SN · Anomalies & tickets");
    for (const c of ["À qualifier", "En cours", "Réclamé à Sénélec", "Clos — gain validé"]) expect(await screen.findByRole("region", { name: c })).toBeTruthy();
    expect(screen.getByText(/aucun ticket clos en 90 jours/)).toBeTruthy();
    expect(screen.queryByText("Qualité des données")).toBeNull();
    expect(screen.queryByText("Leviers identifiés")).toBeNull();
    expect(screen.queryByLabelText("Mois de la marge")).toBeNull();
    expect(screen.queryByText("148")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Liste" }));
    expect(await screen.findByLabelText("Rechercher")).toBeTruthy();
  });

  it("la bascule Fuel ne garde que les blocs carburant", async () => {
    afficher();
    await screen.findByText("148");
    fireEvent.click(screen.getByRole("radio", { name: /Fuel/ }));
    await waitFor(() => expect(screen.queryByText("148")).toBeNull());
    expect(screen.getByText("Coût carburant estimé")).toBeTruthy();
    expect(screen.getByText(/Tickets carburant/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Voir tous les tickets/ }).getAttribute("href")).toBe("/pilotage-esco?type=CARBURANT#tickets");
  });
});
