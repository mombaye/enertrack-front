import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { KpiSynthese } from "../KpiSynthese";
import type { AnalyseGroupe, ClosingKpis } from "@/services/fuelTracking";

const g = (cle: string, libelle: string, sites: number, t: number | null, v: number | null): AnalyseGroupe => ({
  cle, libelle, sites, conso_theorique_l: t, sites_theorique: t == null ? 0 : sites, variation_l: v, sites_variation: v == null ? 0 : sites,
  delta_l: t != null && v != null ? t - v : null, sites_delta: t != null && v != null ? sites : 0,
} as AnalyseGroupe);

const data = {
  mois: "2026-11", source: "TABLEAU_SUIVI_CONSO", fichier: null,
  kpis: { ge_mobiles_l: { libelle: "Consommation GE mobiles — pertes d'exploitation sites solaires défaillants (L) · 57 sites", valeur: 4546, sites: 57, valeur_fcfa: null } },
  analyse: {
    groupes: [g("certifies", "Sites certifiés", 1, 100, 95)],
    par_type: [{ ...g("habituel", "Sites avec GE (suivi habituel)", 1, 100, 95), booste: false },
               { ...g("Pure Solar boosté", "Pure Solar boosté", 57, null, null), booste: true, conso_boost_l: 4546, sites_conso_boost: 57 }],
    total: g("total", "Tous", 1, 100, 95),
    sites_boostes: { libelle: "Consommation GE mobiles — pertes d'exploitation sites solaires défaillants", sites: 57, conso_boost_l: 4546, note: "hors total" },
    conso_estimee: { sites_sans_variation: 378, sites_sans_preuve: 20, conso_l: 21202,
      par_source: { "Conso théorique (CPH × temps de marche GE)": { sites: 350, conso_l: 20000 }, "Conso mesurée Fuel Sensor": { sites: 8, conso_l: 1202 } },
      stock_final_estime: { sites: 120, stock_l: 98000 } },
  },
} as unknown as ClosingKpis;

describe("Analyse variation : lignes par type de site (17/12/2026)", () => {
  it("affiche les types de site par défaut, puis les statuts, avec le Total", () => {
    render(<KpiSynthese data={data} />);
    expect(screen.getByText("Pure Solar boosté")).toBeTruthy();
    expect(screen.getByText(/conso boost 4\s546/)).toBeTruthy();   // addendum v1.1 : pas de variation pour un site boosté
    expect(screen.getByText("Total (hors sites boostés)")).toBeTruthy();
    const notes = screen.getAllByRole("note").map((n) => n.textContent ?? "");
    expect(notes[0]).toMatch(/4\s546 L.*57 sites sans GE fixe — hors total/);
    expect(notes[1]).toMatch(/conso estimée ≈ 21\s202 L/);
    expect(notes[1]).toContain("20 sites sans aucune preuve");
    expect(screen.getByRole("table", { name: "Tableau Finance" }).textContent).toContain("GE mobiles");
    fireEvent.click(screen.getByRole("tab", { name: "Par statut d'alerte" }));
    expect(screen.queryByText("Pure Solar boosté")).toBeNull();
    expect(screen.getByText("Sites certifiés")).toBeTruthy();
  });
});
