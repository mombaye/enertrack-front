import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

const ligne = { nb_jours: 31, montant_htva: null, conso_target: null, solar_kwh: null, solar_target_kwh: null, unavail_hours: null, fms_available: true, acm_available: false, ratio_fms: null, cible_kwh_j: null };
const data = {
  site: { site_id: "DKR_0001", name: "A", zone: "DKR" }, period: { year: 2026, month_start: 1, month_end: 12 }, contract_id: "C1", current: null, history: [], diagnostics: [],
  summary: { total_marge: null, count_ok: 0, count_nok: 0, count_hors_catalogue: 0, count_periode_courte: 0, billing_total_ht: "0", billing_total_cosphi: "0", billing_total_penalite: "0", cert_count: 0, cert_status_counts: {} },
  billing: { summary: {}, rows: [{ period: "2026-10", year: 2026, month: 10, montant_hors_tva: "70000", energie: "60000", abonnement: "0", montant_cosinus_phi: "0", penalite_abonnement: "0", nb_jours: 31 }] },
  certification: { summary: {}, rows: [] },
  conso_comparison: { rows: [
    { ...ligne, period: "2026-10", month: 10, conso_facturee: "900", conso_fms: "600", conso_acm: null, fms_grid_ramene: true, fms_grid_jours: 25, fms_acm_motif: "Index du compteur revenu en arrière 1 fois", grid_dispo_h_jour: 22.7, grid_coupures: 3, grid_motif: null },
    { ...ligne, period: "2026-11", month: 11, conso_facturee: null, conso_fms: "9000", conso_acm: null, grid_dispo_h_jour: null, grid_coupures: null, grid_motif: "Aucun jour mesuré : compteur muet.",
      solar_target_kwh: "1046", unavail_hours: 700, solar_motif: "Supervision solaire absente 29 jours dans le mois" },
  ] },
};
vi.mock("@/services/api", () => ({ default: { get: () => Promise.resolve({ data }) }, api: { get: () => Promise.resolve({ data }) } }));
vi.mock("@/features/bo-analysis/api", () => ({ fetchBORequests: () => Promise.resolve({ results: [] }), fetchBOUsers: () => Promise.resolve([]), createBORequest: vi.fn() }));

import FinancialSiteDetailModal, { ecartMemesMois } from "./FinancialSiteDetailModal";

describe("Détail d'un site : mesures Snowflake", () => {
  it("l'écart facturé / mesuré ne prend que les mois qui ont les deux", () => {
    expect(ecartMemesMois(data.conso_comparison.rows as never, (r) => Number(r.conso_fms))).toBeCloseTo(50);        // 900 / 600, novembre écarté
    expect(ecartMemesMois([], () => 1)).toBeNull();
  });

  it("réseau, mois ramené et motifs d'absence ; l'énergie facturée est en FCFA", async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <FinancialSiteDetailModal siteId="DKR_0001" siteName="A" year={2026} monthStart={1} monthEnd={12} onClose={() => {}} />
      </QueryClientProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: /Conso/ }));
    const tableau = screen.queryByRole("button", { name: /Tableau/ });
    if (tableau) fireEvent.click(tableau);
    expect(await screen.findByText("22,7 h/jour")).toBeTruthy();
    expect(screen.getByTitle("25 jours mesurés, ramenés au mois entier").textContent).toContain("*");
    expect(screen.getByTitle(/revenu en arrière 1 fois/).textContent).toBe("n.d.");
    expect(screen.getAllByTitle("Aucun jour mesuré : compteur muet.")).toHaveLength(2);
    expect(screen.getByTitle(/Supervision solaire absente 29 jours/).textContent).toBe("n.d.");
    expect(screen.queryByText(/FMS/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Billing|Factur/ }));
    expect((await screen.findAllByText(/60.000 FCFA/)).length).toBeGreaterThan(0);
  });
});
