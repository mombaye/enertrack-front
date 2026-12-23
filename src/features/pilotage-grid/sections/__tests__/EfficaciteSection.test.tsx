import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { big, med, prepareEff, sumK, type EffRaw } from "../EfficaciteSection";

// Jeu fabriqué au format du jeu « efficacite » (mêmes positions que l'interface d'origine).
const months = ["2024-01", "2024-02", "2024-03", "2024-04"];
const site = (id: string, cat: number, conf: string, bs: number, ek: number, ef: number, er: number, reg = "DKR") =>
  [id, `Nom ${id}`, "MT", 36, reg, "Agence", "2024-03", 1000, 700, bs, cat, conf, 0, 40, 30, ek, ef, 100, er, 120, 0, 0, 0, 0.7, 20,
    [1000, 1000, 700, 700], [120000, 120000, 84000, 84000], [1, 1, 1, 1]];
const data: EffRaw = {
  months, cats: ["Efficacité énergétique probable", "Arrêt ou quasi-arrêt"], nanalyse: 50,
  sites: [site("DKR_0001", 0, "Forte", 30, 3650, 438000, 72000), site("DKR_0002", 0, "Moyenne", 20, 1000, 120000, 28000),
    site("THS_0003", 1, "Moyenne", 90, 9000, 900000, 5000, "THIES")],
};
vi.mock("@/services/pilotageGrid", () => ({ getPgDataset: () => Promise.resolve(data), pgApiError: () => "erreur" }));

describe("Efficacité énergétique (portage de l'onglet eff)", () => {
  it("totaux et médiane calculés comme l'original", () => {
    const S = prepareEff(data);
    const eff = S.filter((s) => s.cat === 0);
    expect(sumK(eff, "ef")).toBe(558000);
    expect(big(sumK(eff, "ef"))).toBe("558 k");
    expect(med(eff.map((s) => s.bs))).toBe(30);   // b[floor(n/2)] comme l'original
    expect(S[0].pm).toBeCloseTo(-0.25);
  });

  it("par défaut seule la nature « efficacité » est retenue ; le chip ajoute les arrêts", async () => {
    const { EfficaciteSection } = await import("../EfficaciteSection");
    const open = vi.fn();
    render(<QueryClientProvider client={new QueryClient()}><EfficaciteSection onOpenSite={open} /></QueryClientProvider>);
    expect(await screen.findByText("2 sur 2 sites")).toBeTruthy();
    expect(screen.queryByText("THS_0003")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Arrêt ou quasi-arrêt/ }));
    expect(screen.getByText("3 sur 3 sites")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ouvrir la fiche complète du site" }));
    expect(open).toHaveBeenCalledWith("THS_0003");   // site par défaut : plus forte économie kWh
  });
});
