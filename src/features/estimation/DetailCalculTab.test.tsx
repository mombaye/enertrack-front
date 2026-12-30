import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import DetailCalculTab from "./DetailCalculTab";
import type { EstimationBatch, EstimationResult } from "./api";

const base = {
  batch: 1, numero_compte_contrat: "123", source_utilisee: "GRID", acm_disponible: false, acm_conso_kwh: null,
  grid_disponible: true, fiabilite_grid: "NA", fiabilite_ratio: null, histo_disponible: true, histo_conso_30j: null,
  nb_jours_mois: 31, montant_nrj: null, montant_abonnement: null, montant_redevance: null, montant_tco: null,
  error_message: null, computed_at: "", indicateurs: [],
} as unknown as EstimationResult;

const rows: EstimationResult[] = [
  { ...base, id: 1, site_id: "DKR_0001", site_name: "Site A", etape: "1", confiance: "A",
    mesure_brute_kwh: "2410", mesure_jours: 28, grid_conso_kwh: "2668.2", histo_kwh: "2560", histo_nb_mois: 3,
    k_utilise: "0.9780", k_source: "SITE", k_periodes: 2, conso_estimee_kwh: "2609.5",
    montant_estime: "558824", montant_nrj: "470000", montant_abonnement: "88824", montant_redevance: "10000", montant_tco: "5000" },
  { ...base, id: 2, site_id: "DKR_0002", site_name: "Site B", etape: "2a", confiance: "B", indicateurs: ["MEASURE_REJECTED"],
    mesure_brute_kwh: "1000", mesure_jours: 31, grid_conso_kwh: "1000", histo_kwh: "2000", histo_nb_mois: 3, s_utilise: "1.03",
    conso_estimee_kwh: "2000", montant_estime: "400000" },
  { ...base, id: 3, site_id: "DKR_0003", site_name: "Site C", etape: "NC", grid_disponible: false, histo_disponible: false,
    indicateurs: ["NO_LOAD_MANUAL"], conso_estimee_kwh: null, montant_estime: null },
];

vi.mock("./api", async (orig) => ({ ...(await orig<typeof import("./api")>()), fetchAllResults: vi.fn(async () => rows), fetchSourcesLot: vi.fn(async () => { throw new Error("hors test"); }) }));

const batch = { id: 1, year: 2026, month: 7, label: "Juillet 2026", status: "DONE", total: 3, k_reseau: "1.0412",
  k_nb_sites: 812, k_origine: "CALCULE", s_saison: "1.03", s_nb_sites: 640, s_origine: "CALCULE", version_algo: "1.1.0" } as unknown as EstimationBatch;

function rendre() {
  render(<QueryClientProvider client={new QueryClient()}><DetailCalculTab batch={batch} /></QueryClientProvider>);
}

describe("DetailCalculTab", () => {
  it("agrège les étapes, filtre et ouvre la fiche de calcul", async () => {
    rendre();
    expect(await screen.findByText(/Mesure rejetée : écart > 20 % avec l'historique : 1/)).toBeInTheDocument();
    expect(screen.getByText("1,0412")).toBeInTheDocument();
    expect(screen.getByText(/Aucune source : traitement manuel/)).toBeInTheDocument();

    fireEvent.click(screen.getByText(/Historique Senelec \(mesure rejetée/));
    expect(screen.queryByText("DKR_0001")).not.toBeInTheDocument();
    expect(screen.getByText("DKR_0002")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Retirer le filtre"));

    fireEvent.click(screen.getByText("DKR_0001"));
    expect(await screen.findByText(/Fiche de calcul/)).toBeInTheDocument();
    const fiche = (document.body.textContent ?? "").replace(/[\u202f\u00a0]/g, " ");
    expect(fiche).toContain("2 410 kWh × 31 / 28 = 2 668 kWh");
    expect(fiche).toMatch(/\|2 668 kWh \/ 2 560 kWh − 1\| = 4,2 % ≤ 20 % → étape 1/);
    expect(fiche).toContain("K du site (2 période(s) facturée(s)) 0,9780 = 2 610 kWh");
    expect(fiche).toContain("prime fixe 73 824 F");
    expect(fiche).toContain("558 824 F HTVA");
  });

  it("un clic sur un chiffre du lot explique sa source et son calcul", async () => {
    rendre();
    fireEvent.click((await screen.findByText("K réseau (FMS → Senelec)")).closest("button")!);
    const k = await screen.findByRole("dialog", { name: "K réseau" });
    expect(k.textContent).toContain("facture ÷ mesure FMS");
    expect(k.textContent).toContain("Sites utilisés812");
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(screen.getByText("Historique Senelec").closest("button")!);
    const h = await screen.findByRole("dialog", { name: "Historique Senelec" });
    expect(h.textContent).toContain("2 sites sur 3");
    expect(h.textContent).toContain("Sans cette source1");
  });
});
