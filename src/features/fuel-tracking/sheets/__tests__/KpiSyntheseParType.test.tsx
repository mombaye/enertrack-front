import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { KpiSynthese } from "../KpiSynthese";
import type { AnalyseGroupe, ClosingKpis } from "@/services/fuelTracking";

const g = (cle: string, libelle: string, sites: number, t: number | null, v: number | null): AnalyseGroupe => ({
  cle, libelle, sites, conso_theorique_l: t, sites_theorique: t == null ? 0 : sites, variation_l: v, sites_variation: v == null ? 0 : sites,
  delta_l: t != null && v != null ? t - v : null, sites_delta: t != null && v != null ? sites : 0,
} as AnalyseGroupe);

const data = {
  mois: "2026-11", source: "TABLEAU_SUIVI_CONSO", fichier: null, kpis: {},
  analyse: {
    groupes: [g("certifies", "Sites certifiés", 1, 100, 95)],
    par_type: [{ ...g("habituel", "Sites avec GE (suivi habituel)", 1, 100, 95), booste: false },
               { ...g("Pure Solar boosté", "Pure Solar boosté", 57, null, 4546), booste: true }],
    total: g("total", "Tous", 58, 100, 4641),
    conso_estimee: { sites_sans_variation: 378, sites_sans_preuve: 20, conso_l: 21202,
      par_source: { "Conso théorique (CPH × temps de marche GE)": { sites: 350, conso_l: 20000 }, "Conso mesurée Fuel Sensor": { sites: 8, conso_l: 1202 } },
      stock_final_estime: { sites: 120, stock_l: 98000 } },
  },
} as unknown as ClosingKpis;

describe("Analyse variation : lignes par type de site (17/12/2026)", () => {
  it("affiche les types de site par défaut, puis les statuts, avec le Total", () => {
    render(<KpiSynthese data={data} />);
    expect(screen.getByText("Pure Solar boosté")).toBeTruthy();
    expect(screen.getByText("4 546")).toBeTruthy();
    expect(screen.getByText("Total")).toBeTruthy();
    expect(screen.getByRole("note").textContent).toMatch(/conso estimée ≈ 21\s202 L/);
    expect(screen.getByRole("note").textContent).toContain("20 sites sans aucune preuve");
    fireEvent.click(screen.getByRole("tab", { name: "Par statut d'alerte" }));
    expect(screen.queryByText("Pure Solar boosté")).toBeNull();
    expect(screen.getByText("Sites certifiés")).toBeTruthy();
  });
});
