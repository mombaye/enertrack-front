import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { calculsTarif, ChangementsTarifSection, type TarRow } from "../ChangementsTarifSection";

// Ligne au format de l'interface d'origine (32 colonnes) ; seules les colonnes utiles sont renseignées.
function ligne(p: Record<number, unknown>): TarRow {
  const r: TarRow = Array(32).fill(null);
  Object.entries(p).forEach(([k, v]) => { r[Number(k)] = v; });
  return r;
}
const rows = [
  // PMP → PGP mesurable : avant 1 000 000 F / 10 000 kWh = 100 ; après 800 000 F / 10 000 kWh = 80
  ligne({ 0: "DKR_0001", 1: "UN", 2: "C1", 3: "C2", 4: "PMP", 5: "PGP", 6: "2025-07-01", 13: 100, 14: 80, 15: -20, 16: 50000,
    18: 3000, 19: 1000, 26: true, 27: 1000000, 28: 10000, 29: 800000, 30: 10000, 21: [60, 0, 10, 5, 0, 25, 0], 22: [50, 20, 5, 5, -5, 5, 0] }),
  // PMP → PGP sans prix après : exclu des moyennes, compte dans les sites
  ligne({ 0: "DKR_0002", 1: "DEUX", 2: "C3", 3: "C4", 4: "PMP", 5: "PGP", 6: "2026-05-01", 13: 110, 14: null, 16: null, 18: 2000, 26: true }),
  // même tarif
  ligne({ 0: "DKR_0003", 1: "TROIS", 2: "C5", 3: "C6", 4: "PGP", 5: "PGP", 6: "2026-01-01", 17: 1, 18: 7000, 19: 0, 26: false }),
];
const data = {
  rows,
  comp: { PMP: { nd: 60, ps: 6000, kwhm: 1200, en: 95, pf: 0, rd: 3, tco: 2, cos: 0, pu: 100, n: 50, sites: 10 },
          PGP: { nd: 30, ps: 12, kwhm: 1500, p1: 70, p2: 110, k2p: 0.2, pfm: 15000, en: 60, pf: 15, rd: 3, tco: 2, cos: -1, pu: 79, n: 80, sites: 12 } },
  bands: [["0-500", 10, 101, 8, 120], ["500-1000", 12, 100, 9, 95]],
  inv: { "DKR_0001|C2": [["a", "2025-05-01", "2025-07-31", 92, 3000, 300000, 0, 0, 0, 0, 0, 0, "C1", "Payée", true]] },
};
vi.mock("@/services/pilotageGrid", () => ({ getPgDataset: () => Promise.resolve(data), pgApiError: () => "erreur" }));

describe("Changements de tarif", () => {
  it("calcule comme l'interface d'origine", () => {
    const c = calculsTarif(rows);
    expect(c.P).toHaveLength(2);
    expect(c.O).toHaveLength(1);
    expect(c.ok).toHaveLength(1);
    expect(c.pb).toBe(100);
    expect(c.pa).toBe(80);
    expect(c.gain).toBe(50000);
    expect(c.ov + c.ov2).toBe(12000);   // 3 000 + 2 000 (PMP → PGP) + 7 000 (même tarif)
    expect(c.nbSites).toBe(3);
  });

  it("affiche les indicateurs, le détail du meilleur site et ouvre la fiche", async () => {
    const open = vi.fn();
    render(<QueryClientProvider client={new QueryClient()}><ChangementsTarifSection onOpenSite={open} /></QueryClientProvider>);
    expect((await screen.findAllByText("100 FCFA/kWh")).length).toBeGreaterThan(0);   // indicateur + détail
    expect(screen.getAllByText("80 FCFA/kWh").length).toBeGreaterThan(0);
    expect(screen.getByText("-20 % vs PMP")).toBeTruthy();
    expect(screen.getByText("pas de référence")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ouvrir la fiche complète du site" }));
    expect(open).toHaveBeenCalledWith("DKR_0001");
    fireEvent.click(screen.getByText("DKR_0003"));
    expect(open).toHaveBeenCalledWith("DKR_0003");
  });
});
