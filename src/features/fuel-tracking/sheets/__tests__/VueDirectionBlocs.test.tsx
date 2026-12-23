import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { VueDirection } from "../SuivisConsoVues";
import type { ConsoResponse } from "@/services/fuelTracking";

const d = {
  kpis_closing: { mois: "2026-11", kpis: { ecart_theorique_l: { valeur: 169884 }, vol_probable_l: { valeur: 28178 } } },
  vue_ensemble: {
    mois: "2026-11", periode: ["2026-11-01", "2026-11-30"], indicateurs: [],
    cloture: [
      { cle: "releves", libelle: "J+1 · Relevés de stock", detail: "632 / 798 sites relevés", etat: "fait" },
      { cle: "validation", libelle: "Validation Energy Desk", detail: "413 certifiés auto · 325 non certifiés", etat: "en_cours" },
      { cle: "envoi", libelle: "J+3 · Envoi Finance", detail: "gel du mois non disponible (lot à venir)", etat: "a_venir" },
      { cle: "erp", libelle: "Export ERP", detail: "prix du litre non disponible", etat: "a_venir" },
    ],
    certification: { sites: 863, certifies: 413, pct_certifies: 48, regle: "", non_certifies: { total: 325, ecart: 221, variation_negative: 104 },
      non_calculables: { total: 125, sans_theorique: 110, sans_variation: 15 }, certifies_manuellement: null },
    bilan: { lignes: [{ cle: "check_l", libelle: "CHECK", signe: "", valeur: 7363, controle: true }] },
  },
} as unknown as ConsoResponse;

describe("Vue Direction : écarts à expliquer et calendrier de clôture", () => {
  it("affiche les 4 écarts, ouvre les listes, et garde les envois inactifs", () => {
    const onDrill = vi.fn(), onAnalyse = vi.fn(), onBilan = vi.fn();
    render(<VueDirection d={d} liens={{ onDrill, onAnalyse, onBilan }} />);
    expect(screen.getByText("Écarts à expliquer")).toBeTruthy();
    const bloc = within(screen.getAllByRole("table").find((t) => t.textContent?.includes("Suite"))!);
    expect(bloc.getByText(/169\s884/)).toBeTruthy();
    expect(bloc.getByText(/28\s178/)).toBeTruthy();
    expect(bloc.getByText(/104\ssites/)).toBeTruthy();
    expect(bloc.getByText(/7\s363/)).toBeTruthy();
    fireEvent.click(screen.getByText("Analyse")); expect(onAnalyse).toHaveBeenCalled();
    fireEvent.click(screen.getAllByText("Liste")[0]); expect(onDrill).toHaveBeenCalledWith("vole");
    fireEvent.click(screen.getAllByText("Liste")[1]); expect(onDrill).toHaveBeenCalledWith("neg");
    fireEvent.click(screen.getByText("Détail")); expect(onBilan).toHaveBeenCalled();
    expect(screen.getByText("632 sites relevés sur 798")).toBeTruthy();
    expect(screen.getByText("325 sites encore à traiter")).toBeTruthy();
    expect((screen.getByText("Envoyer à la Finance") as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByText("Exporter vers l'ERP") as HTMLButtonElement).disabled).toBe(true);
  });
});
