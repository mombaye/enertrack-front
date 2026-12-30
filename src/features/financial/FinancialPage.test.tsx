import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";

const ev = (id: number, x: object) => ({ id, site_id: `DKR_000${id}`, site_name: "Site", zone: "DKR", year: 2026, month: 11, load_w: 2500, load_origine: "MOIS", load_mois: "2026-11", typology: "A_Ax_GG",
  configuration: "OUTDOOR", redevance: "250000", montant_htva: "200000", marge: "50000", marge_statut: "OK", calculation_source: "PAID_INVOICE", is_provisional: false, recurrence_mois_nok: 0, recurrence_type: null, ...x });
vi.mock("./FinancialAccessGate", () => ({ default: () => null, isFinancialUnlocked: () => true, financialLock: vi.fn(), financialUnlock: vi.fn() }));
vi.mock("./EcartRedevanceTab", () => ({ default: (p: object) => <div>onglet {JSON.stringify(p)}</div> }));
vi.mock("@/services/api", () => ({ api: { get: vi.fn((u: string) => u === "/financial/evaluations/"
  ? Promise.resolve({ data: { count: 3, page: 1, page_size: 50, results: [ev(1, { load_origine: "MESURE", redevance_facturee: "200000", ecart_redevance: "50000" }), ev(2, { redevance_facturee: "250000", ecart_redevance: "0" }), ev(3, {})] } })
  : new Promise(() => {})), post: vi.fn() } }));

import FinancialPage from "./FinancialPage";

const net = (t: string | null) => t?.replace(/\s/g, " ");

describe("Évaluation financière", () => {
  it("montre l'origine du load provisoire, la redevance facturée et l'écart, puis ouvre l'onglet", async () => {
    render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><FinancialPage /></MemoryRouter></QueryClientProvider>);
    const lignes = (await screen.findAllByText(/^DKR_000/)).map((x) => net(x.closest("tr")!.textContent)!);
    expect(lignes[0]).toContain("2 500 Wload mesuré");
    expect(lignes[0]).toContain("250 000 FCFAFacturée : 200 000 FCFAÉcart : +50 000 FCFA");
    expect(lignes[1]).toContain("Facturée : 250 000 FCFA");
    expect(lignes[1]).not.toMatch(/Écart|load mesuré/);
    expect(lignes[2]).not.toContain("Facturée :");
    fireEvent.click(screen.getByRole("button", { name: /Écart de redevance/ }));
    expect(await screen.findByText(/^onglet \{"annee":\d{4},"mois":\d+\}$/)).toBeInTheDocument();
  });
});
