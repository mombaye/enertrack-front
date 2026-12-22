import { fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

// Réponses de l'API par adresse : bilans (Suivi Conso), cycle de commande, santé des données.
const reponses: Record<string, unknown> = {};
vi.mock("@/services/api", () => ({
  api: { get: (url: string) => {
    const cle = Object.keys(reponses).find((k) => url.includes(k));
    return cle ? Promise.resolve({ data: reponses[cle] }) : Promise.reject(new Error(`inattendu : ${url}`));
  } },
}));

import { DashboardSheet } from "../DashboardSheet";
import type { FuelStockResponse } from "@/services/fuelTracking";

reponses["consommations/sante"] = { couverture: { sites_releve_en_retard: 0, seuil_jours: 7 }, releves_en_retard: [] };
reponses["commandes/cycle"] = { mois: "2026-12", existe: true, etapes: [{ etape: "v", libelle: "Validation régionale", statut: "EN_COURS" }],
  kpis: { sites: 10, besoin_total_l: 1000, quantite_validee_total_l: 600, livre_total_l: 200, bloquants: 2 },
  synthese: { total_commande: { total_l: 1000, total_prev_l: 900, nb_sites: 10 } } };
reponses["consommations/"] = {
  periode: { libelle: "Novembre 2026" }, kpis: { target: null },
  kpis_closing: { kpis: { estimation_conso_mois_l: { valeur: 800 }, estimation_conso_prec_l: { valeur: 1000 }, vol_probable_l: { valeur: null } } },
  vue_ensemble: { mois: "2026-11", cloture: [], indicateurs: [], certification: { sites: 10, certifies: 5, pct_certifies: 50,
    non_certifies: { total: 3, ecart: 2, variation_negative: 1 }, non_calculables: { total: 2, sans_theorique: 1, sans_variation: 1 } } },
};
const stock = { kpis: { sites_avec_ge: 10, sites_stock_critique: 1, sites_stock_alerte: 2, sites_sans_aucun_stock: 1, sites_avec_stock_snowflake: 9 } } as unknown as FuelStockResponse;

const afficher = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <DashboardSheet data={undefined} stockData={stock} onNavigateTab={vi.fn()} onActualiser={vi.fn()} />
  </QueryClientProvider>,
);

describe("Dashboard Fuel", () => {
  it("indicateurs du mois, anneaux et à faire, valeurs absentes en n.d.", async () => {
    afficher();
    expect(await screen.findByText("ESCO SN · Dashboard Fuel — Novembre 2026")).toBeTruthy();
    expect(screen.getByText(/800 L/)).toBeTruthy();
    expect(screen.getByText(/Savings : 200 L vs mois précédent/)).toBeTruthy();
    const pertes = screen.getByText("Pertes à instruire").parentElement!;
    expect(within(pertes).getByText("n.d.")).toBeTruthy();            // vol absent : jamais 0
    expect((await screen.findAllByText("60 %")).length).toBeGreaterThan(0);              // commande validée 600 / 1 000
    expect(screen.getByText("Autres cuves suivies")).toBeTruthy();     // 10 − 1 − 2 − 1 = 6
    expect(screen.getByText("Corriger les variations négatives : livraison manquante dans ENOC ou relevé faux")).toBeTruthy();
    expect(screen.queryByText(/relevé de jauge/)).toBeNull();          // 0 relevé en retard : action masquée
    expect(screen.getByRole("button", { name: /Exporter PDF/ })).toBeTruthy();
  });

  it("clic sur une part : explication affichée, second clic : refermée", async () => {
    afficher();
    const part = (await screen.findByText("En écart")).closest("button")!;
    fireEvent.click(part);
    expect(screen.getByRole("note").textContent).toContain("à qualifier par le Fuel Manager");
    fireEvent.click(part);
    expect(screen.queryByRole("note")).toBeNull();
  });
});
