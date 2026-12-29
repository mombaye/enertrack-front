import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ChainesPeriode } from "@/services/fuelTracking";

let rep: ChainesPeriode;
vi.mock("@/services/fuelTracking", () => ({ getChainesPeriode: vi.fn(async () => rep) }));
vi.mock("../SuivisConsoVues", () => ({ card: {}, fr: (v: number | null) => (v == null ? "n.d." : `${v} L`), signe: (v: number | null) => (v == null ? "n.d." : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v)} L`) }));

import { ChainesPeriodePanel } from "../ChainesPeriodePanel";

const monter = (debut: string, fin: string) =>
  render(<QueryClientProvider client={new QueryClient()}><ChainesPeriodePanel debut={debut} fin={fin} /></QueryClientProvider>);

describe("Toute période (addendum v1.2.1 § 5)", () => {
  it("T17 : deux mois pleins agrégés, mois non envoyé PROVISOIRE", async () => {
    rep = { type: "MOIS_MULTIPLES", debut: "2026-12-01", fin: "2027-01-31", mois: ["2026-12", "2027-01"], mois_hors_chaine: [],
      comptable: { totaux: { stock_debut_l: 540, livraisons_l: 1300, pertes_l: 0, pertes_regularisees_l: 0, conso_declaree_l: 1340,
        regularisation_cloture_l: 27.2, stock_fin_l: 500 }, provisoires: ["2027-01"], sites_incomplets: 0 },
      terrain: { compteurs: { certifies: 1, a_qualifier: 1, ouverts: 0, autres: 0 }, variations_certifiees_l: 470, ecarts_non_expliques_l: 90, total: 2 } };
    monter("2026-12-01", "2027-01-31");
    expect(await screen.findByText("1340 L")).toBeTruthy();
    expect(screen.getByText(/PROVISOIRE : 2027-01/)).toBeTruthy();
    expect(screen.getByText(/1 certifié\(s\), 1 à qualifier/)).toBeTruthy();
  });

  it("T15/T16 : période intermédiaire = bilan d'analyse ; sans borne : non calculable avec motif", async () => {
    rep = { type: "ANALYSE", debut: "2026-12-01", fin: "2026-12-20", note: "Bilan d'analyse (§ 5.2) : sans certification, jamais envoyé à la Finance.",
      compteurs: { sites: 2, analyses: 1, non_calculables: 1, sans_cuve: 0 }, total: 2, limite: 50, page: 1, lignes: [
        { site_id: "SIM_01", site_name: "", region: "", statut: "ANALYSE", certifiable: false, exporte: false,
          debut: { jour: "2026-12-01", stock_l: 520, borne: "25/11/2026, 640 L", statut: "CERTIFIE_REPORTE", libelle: "RELEVÉ REPORTÉ (6 j)", phrase: "", confiance: "MOYENNE" },
          fin: { jour: "2026-12-20", stock_l: 530, statut: "RELEVE_REPORTE", libelle: "RELEVÉ REPORTÉ (-2 j)", phrase: "" }, entrees_l: 0, conso_l: -10, conso_theorique_l: 380 },
        { site_id: "SIM_02", site_name: "", region: "", statut: "NON_CALCULABLE", libelle: "NON CALCULABLE", motif: "aucun stock certifié avant le 01/12/2026",
          certifiable: false, exporte: false }] };
    monter("2026-12-01", "2026-12-20");
    expect(await screen.findByText("520 L")).toBeTruthy();
    expect(screen.getByText(/RELEVÉ REPORTÉ \(6 j\) · 25\/11\/2026, 640 L · confiance moyenne/)).toBeTruthy();
    expect(document.body.textContent).not.toContain("CERTIFIÉ REPORTÉ");
    expect(screen.getByText(/aucun stock certifié avant le 01\/12\/2026/)).toBeTruthy();
    expect(screen.getByText(/sans certification, jamais envoyé/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/certifié[^/]*certifié/i);
  });

  it("non calculable avec ses deux bornes : dit en clair, avec le motif ; même périmètre que les autres vues", async () => {
    rep = { type: "ANALYSE", debut: "2026-12-01", fin: "2026-12-20", total: 1, limite: 50, page: 1,
      compteurs: { sites: 792, analyses: 751, non_calculables: 41, sans_cuve: 2606, motifs: {} }, lignes: [
        { site_id: "SIM_03", site_name: "", region: "", statut: "NON_CALCULABLE", motif: "conso négative : une livraison manque dans ENOC", certifiable: false, exporte: false,
          debut: { jour: "2026-12-01", stock_l: 100, borne: "x", statut: "RELEVE", libelle: "RELEVÉ", phrase: "", confiance: "HAUTE" },
          fin: { jour: "2026-12-20", stock_l: 400, statut: "ESTIME", libelle: "ESTIMÉ", phrase: "", confiance: "TRES_FAIBLE" }, entrees_l: 0, conso_l: null, conso_theorique_l: 380 }] };
    const p = { sites: 808, calcules: 751, exclus: [{ motif: "conso négative", sites: 41 }, { motif: "sans cuve (clôture de novembre)", sites: 16 }], hors_tableau: 0, hors_tableau_note: "", sites_boostes: 0, chaine: 792, sans_cuve: 0, type: "ANALYSE" };
    render(<QueryClientProvider client={new QueryClient()}><ChainesPeriodePanel debut="2026-12-01" fin="2026-12-20" perimetre={p} /></QueryClientProvider>);
    const tr = (await screen.findByText("SIM_03")).closest("tr")!;
    expect(tr.textContent).toContain("NON CALCULABLE");
    expect(tr.textContent).toContain("une livraison manque dans ENOC");
    expect(tr.textContent).toContain("ESTIMÉ · confiance très faible");
    expect(tr.textContent).not.toContain("non mesurable");
    expect(screen.getByText("808 sites").parentElement!.textContent).toContain("dont 751 calculés");
    expect(screen.getByText("Non calculés").parentElement!.textContent).toMatch(/57.*41 : conso négative · 16 : sans cuve/);
  });
});
