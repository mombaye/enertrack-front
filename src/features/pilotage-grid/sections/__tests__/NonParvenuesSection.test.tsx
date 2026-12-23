import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { buildGapSites, gapInfo, NonParvenuesSection, type SitesDataset } from "../NonParvenuesSection";

// 3 mois ; aujourd'hui 2026-12-20.
const site = (id: string, reg: string) => [id, `Nom ${id}`, reg, "PGP", "BT", 0, 0, 0, 0, 0, "AKTIVCO", "C" + id, 0, 0, 0, 0, "2026-01-31", 0];
const Q: SitesDataset = {
  months: ["2026-08", "2026-09", "2026-10"],
  pm: ["2026-08", "2026-09", "2026-10"],
  srcs: ["Aktivco", "Sonatel"],
  corr: { today: "2026-12-20", compil: 3 },
  sites: [site("DKR_0001", "DAKAR"), site("THS_0002", "THIES"), site("KLK_0003", "KAOLACK")],
  con: [[["111"]], [["222"]], [["333"]]],
  gp: [
    // dernière facture 2026-08-01 (141 j), estimé après → « plus de 4 mois »
    ["2026-08-01", "001", [100, 0, 0], [0, 50000, 70000], [-1, 0, 1], [0, 50000, 70000], 1200, 1],
    // facture récente, rien d'estimé → « À jour »
    ["2026-12-01", "333", [100, 100, 100], [0, 0, 0], [0, 0, 0], [1, 1, 1], 0, 1],
    // aucune facture, rien estimé → « Non attendu »
    [null, "222", [0, 0, 0], [0, 0, 0], [-1, -1, -1], [0, 0, 0], 0, 1],
  ],
};
vi.mock("@/services/pilotageGrid", () => ({ getPgDataset: () => Promise.resolve(Q), pgApiError: () => "erreur" }));

describe("Non parvenues (portage de l'onglet gap)", () => {
  it("calcule statut et totaux comme gInfo d'origine", () => {
    const g = gapInfo(Q.gp[0]!, Q.pm, Q.corr.today);
    expect(g).toMatchObject({ tot: 120000, aug: 70000, nMiss: 2, tail: 141, st: 1, kwh: 1200 });
    expect(gapInfo(Q.gp[1]!, Q.pm, Q.corr.today).st).toBe(4);
    expect(gapInfo(Q.gp[2]!, Q.pm, Q.corr.today).st).toBe(5);
    expect(buildGapSites(Q)).toHaveLength(3);
  });

  it("affiche les totaux, masque « Non attendu » par défaut et ouvre la fiche", async () => {
    const open = vi.fn();
    render(<QueryClientProvider client={new QueryClient()}><NonParvenuesSection filters={{}} onOpenSite={open} /></QueryClientProvider>);
    expect(await screen.findByText("120 k FCFA")).toBeTruthy();         // Non parvenu estimé
    expect(screen.getByText("2 sur 2 sites, 120 000 FCFA HTVA estimés")).toBeTruthy();
    expect(screen.queryByText("KLK_0003")).toBeNull();
    fireEvent.click(screen.getByText("DKR_0001"));
    expect(open).toHaveBeenCalledWith("DKR_0001");
  });

  it("applique le filtre région", async () => {
    render(<QueryClientProvider client={new QueryClient()}><NonParvenuesSection filters={{ region: "THIES" }} onOpenSite={() => {}} /></QueryClientProvider>);
    expect(await screen.findByText("1 sur 1 sites, 0 FCFA HTVA estimés")).toBeTruthy();
  });
});
