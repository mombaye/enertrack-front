import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

// Réponses d'API par adresse : base complète, évaluation financière, stock projeté, CPH, tickets.
const base = {
  site_id: "DKR_0028", name: "ALMADIES08", zone: "DAKAR", statut_ge: "GE_FIXE", raccordement_grid: "On grid", contract_number: "3000004471",
  tarif_senelec: "DPP", tension: "BT", puissance_souscrite_kw: 18, porteur_facture: "Aktivco", meter_number: null, nb_cuves: 1, capacite_cuves_l: 1200,
  fuel_sensor: "Oui", fuel_sensor_fiable: null, ge_type: "P22", ge_fabricant: "Perkins", ge_puissance_kva: 22, batterie_ah: null,
  pg_ttc_dernier_mois: null, pg_ttc_moyen_12m: null, pg_mois_complet: null, pg_derniere_facture: null, solarization_date: null, not_yet_solarized: null, pilotage: null,
};
const hist = [
  { period: "2026-10", redevance: "360000", montant_htva: "331000", marge: "29000", marge_statut: "OK" },
  { period: "2026-11", redevance: "360000", montant_htva: "402300", marge: "-42300", marge_statut: "NOK" },
];
vi.mock("@/services/api", () => ({
  api: { get: (url: string) => {
    if (url.includes("/core/base-complete/sites/DKR_0028/")) return Promise.resolve({ data: base });
    if (url.includes("/financial/evaluations/DKR_0028/detail/")) return Promise.resolve({ data: { period: { year: 2026 }, current: null, history: hist } });
    if (url.includes("/stock/projection/site/DKR_0028/")) return Promise.resolve({ data: { historique: [{ date: "2026-12-20", conso_l: 15, total_l: 0, stock_l: 460 }, { date: "2026-12-21", conso_l: 16, total_l: 600, stock_l: 1044 }], projection: [] } });
    if (url.includes("/cph/sites/DKR_0028/")) return Promise.reject(new Error("pas de CPH"));
    if (url.includes("/esco/tickets/")) return Promise.resolve({ data: { count: 1, page: 1, pages: 1, roles: [], sources: [], results: [
      { id: 1, reference: "TK-1", site_code: "DKR_0028", probleme: "Marge GRID négative.", montant_en_jeu: 42300, statut: "OUVERT", statut_libelle: "Ouvert", en_retard: false, echeance: null }] } });
    return Promise.reject(new Error(`inattendu : ${url}`));
  } },
}));

import FicheSite360 from "../FicheSite360";

const afficher = (siteId: string | null) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter><FicheSite360 siteId={siteId} onChoisir={() => {}} /></MemoryRouter>
  </QueryClientProvider>,
);

describe("Fiche site 360", () => {
  it("sans site : invite à en choisir un", () => {
    afficher(null);
    expect(screen.getByText(/Saisissez un Site_ID/)).toBeTruthy();
  });

  it("marge GRID = redevance − Sénélec HT, carburant à part, O&M non disponible, CPH absent non converti en 0", async () => {
    afficher("DKR_0028");
    expect(await screen.findByText("-13 300 F")).toBeTruthy();                // 720 000 − 733 300
    expect(screen.getByText("1 / 2")).toBeTruthy();                           // mois en marge négative
    expect(await screen.findByText("31 L")).toBeTruthy();                     // conso 30 j
    expect(screen.getByText(/Pas de redevance carburant en FCFA/)).toBeTruthy();
    await waitFor(() => expect(screen.getByText("CPH non calculé sur la période.")).toBeTruthy());
    expect(await screen.findByText("Marge GRID négative.")).toBeTruthy();
  });

  it("le focus Fuel retire le GRID et les tickets GRID", async () => {
    afficher("DKR_0028");
    await screen.findByText("-13 300 F");
    fireEvent.click(screen.getByRole("radio", { name: /Fuel/ }));
    await waitFor(() => expect(screen.queryByText("-13 300 F")).toBeNull());
    expect(screen.getByText(/Pas encore de tickets carburant/)).toBeTruthy();
    expect(screen.getByText("Fuel · Groupe électrogène et carburant")).toBeTruthy();
  });
});
