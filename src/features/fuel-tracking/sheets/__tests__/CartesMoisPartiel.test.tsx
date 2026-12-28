// Mois en cours avec des sites non calculables : les cartes donnent la somme partielle, dite partielle ; jamais un total faux.
import { render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { totalOuPartiel } from "../../helpers";
import type { ConsoResponse } from "@/services/fuelTracking";

const nd = (partiel_l: number) => ({ libelle: "", valeur: null, partiel_l, sites_nd: 41, motif_nd: "41 site(s) sans stock au dernier jour" });
const bilan = {
  periode: { debut: "2026-12-01", fin: "2026-12-31", libelle: "Décembre 2026" }, kpis: { target: null },
  kpis_closing: { mois: "2026-12", kpis: { estimation_conso_mois_l: nd(87621), estimation_stock_fin_l: nd(197468), estimation_conso_prec_l: { valeur: 123054 },
    estimation_livraison_l: { valeur: 65593 }, vol_probable_l: { valeur: 0 } } },
  vue_ensemble: { mois: "2026-12", cloture: [], indicateurs: [{ cle: "stock_fin_l", libelle: "", valeur: 5, unite: "L" }],
    certification: { sites: 10, certifies: 0, pct_certifies: 0, non_certifies: { total: 0, ecart: 0, variation_negative: 0 }, non_calculables: { total: 41, sans_theorique: 41, sans_variation: 0 } } },
};
vi.mock("@/services/api", () => ({
  api: { get: (url: string) => (/consommations\/$/.test(url) ? Promise.resolve({ data: bilan }) : Promise.reject(new Error(url))) },
}));
import { DashboardSheet } from "../DashboardSheet";
import { VueDirection } from "../SuivisConsoVues";

const rendu = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
const carte = (titre: string) => within(screen.getAllByText(titre)[0].parentElement!);

describe("Cartes du mois avec des sites non calculables", () => {
  it("total complet, partiel, ou n.d.", () => {
    expect(totalOuPartiel({ valeur: 0, partiel_l: 5 })).toEqual({ valeur: 0, note: null });
    expect(totalOuPartiel({ valeur: null })).toEqual({ valeur: null, note: null });
    expect(totalOuPartiel(nd(10)).note).toBe("Total partiel : 41 sites non calculables, non comptés");
  });

  it("Suivi Conso, vue Direction", () => {
    rendu(<VueDirection d={bilan as unknown as ConsoResponse} />);
    expect(carte("Consommation du mois").getByText(/87\s621/)).toBeTruthy();
    expect(carte("Consommation du mois").getByText(/Total partiel : 41 sites/)).toBeTruthy();
    expect(carte("Stock fin de mois (estimé)").getByText(/197\s468/)).toBeTruthy();
    expect(carte("Livraisons du mois").getByText(/65\s593/)).toBeTruthy();
    expect(screen.queryByText(/Savings : /)).toBeNull();      // pas d'économie calculée sur un total partiel
  });

  it("Dashboard Fuel", async () => {
    rendu(<DashboardSheet data={undefined} stockData={undefined} onNavigateTab={vi.fn()} onActualiser={vi.fn()} />);
    expect(await screen.findByText(/87\s621 L/)).toBeTruthy();
    expect(carte("Stock fin de mois").getByText(/197\s468 L/)).toBeTruthy();
    expect(screen.getAllByText(/Total partiel : 41 sites/).length).toBe(2);
  });
});
