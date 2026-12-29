import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { EtapesCloture, VueEnsemble } from "../VueEnsemble";
import type { VueEnsembleData } from "@/services/fuelTracking";

const h = (vals: Array<number | null>) => vals.map((valeur, i) => ({ mois: `2026-${String(6 + i).padStart(2, "0")}`, valeur }));
const data: VueEnsembleData = {
  mois: "2026-11", periode: ["2026-11-01", "2026-11-30"],
  cloture: [
    { cle: "releves", libelle: "J+1 · Relevés de stock", detail: "632 / 798 sites relevés", etat: "en_cours" },
    { cle: "validation", libelle: "Validation Energy Desk", detail: "413 certifiés auto · 322 non certifiés", etat: "en_cours" },
    { cle: "envoi", libelle: "J+5 · Envoi Finance", detail: "gel du mois non disponible (lot à venir)", etat: "a_venir" },
    { cle: "erp", libelle: "Export ERP", detail: "stock valorisé : prix du litre non disponible", etat: "a_venir" },
  ],
  indicateurs: [
    { cle: "conso_theorique_l", libelle: "Conso théorique estimée", valeur: 83830, unite: "L", sites: 586, ecart_mois_precedent: -25438, definition: "CPH × temps", historique: h([null, null, null, null, 109268, 83830]) },
    { cle: "mesure_theorique_pct", libelle: "Mesuré / théorique, même périmètre", valeur: 112, unite: "%", sites: 731, ecart_l: -9247, definition: "ratio", historique: h([null, null, null, null, null, 112]) },
    { cle: "vol_probable_l", libelle: "Quantité probablement volée", valeur: null, unite: "L", sites: 0, definition: "vols", historique: h([null, null, null, null, null, null]) },
  ],
  certification: { sites: 863, certifies: 413, pct_certifies: 48, regle: "règle 1", non_certifies: { total: 322, ecart: 218, variation_negative: 104 },
    non_calculables: { total: 128, sans_theorique: 113, sans_variation: 15 }, certifies_manuellement: null },
  bilan: { sites_factures: 3432, sites_ge: 586, conso_moyenne_jour_l: 3.51, note: "note",
    lignes: [{ cle: "stock_initial_l", libelle: "Stock aux relevés de début", signe: "", valeur: 374892 },
             { cle: "sorties_l", libelle: "Sorties de cuve", signe: "=", valeur: 285210, total: true },
             { cle: "check_l", libelle: "Écart résiduel (CHECK)", signe: "", valeur: -7363, controle: true }] },
  qualite: [{ libelle: "Temps de marche disponible", sites: 758, total: 863, pct: 88 },
            { libelle: "Variation négative (livraison absente d'ENOC ?)", sites: 104, total: 863, pct: null, drill: "negatives" }],
  sites_boostes: { sites: 0, note: "x : y" },
};

describe("Vue d'ensemble (refonte Suivis Consommations)", () => {
  it("affiche la clôture, les indicateurs, la certification, le bilan et la qualité", () => {
    const onDrill = vi.fn();
    render(<VueEnsemble data={data} onDrill={onDrill} />);
    expect(screen.getByRole("region", { name: "Avancement de la clôture" }).textContent).toContain("Avancement de la clôture — novembre 2026");
    expect(screen.getByText("J+5 · Envoi Finance")).toBeTruthy();
    expect(screen.getByText(/83\s830 L/)).toBeTruthy();
    expect(screen.getByText(/−25\s438 L vs mois précédent/)).toBeTruthy();
    expect(screen.getByText("112 %")).toBeTruthy();
    expect(screen.getAllByText("n.d.").length).toBeGreaterThan(0);   // vol absent : jamais 0
    expect(screen.getByText("48 %")).toBeTruthy();
    expect(screen.getByText("Non certifiés · écart hors seuil")).toBeTruthy();
    expect(screen.getByText(/285\s210/)).toBeTruthy();
    expect(screen.getByText("88 %")).toBeTruthy();
    fireEvent.click(screen.getByText("Non certifiés · écart hors seuil"));
    expect(onDrill).toHaveBeenCalledWith("ecart");
  });
  it("P1-1, novembre : la clôture reçue par la Finance, et le calcul d'EnerTrack à part, avec son nom", () => {
    const i = (cle: string, o: Partial<VueEnsembleData["indicateurs"][number]>) => ({ cle, libelle: cle, valeur: 123054, unite: "L", definition: "", historique: [], ...o });
    render(<VueEnsemble data={{ ...data, bilan: { ...data.bilan, calcul_test_libelle: "Calcul EnerTrack (test)" },
      indicateurs: [i("conso", { origine: "cloture", calcul_test_l: 150000, calcul_test_libelle: "Calcul EnerTrack (test)" }), i("theo", { valeur: 99, origine: "calcul_test", calcul_test_libelle: "Calcul EnerTrack (test)" })] }} />);
    const conso = screen.getByText("conso").parentElement!.textContent!;
    expect(conso).toMatch(/123\s054 Lclôture reçue par la FinanceCalcul EnerTrack \(test\) : 150\s000 L/);
    expect(screen.getByText("theo").parentElement!.textContent).toMatch(/99 LCalcul EnerTrack \(test\)$/);
    expect(screen.getByRole("region", { name: "Bilan matière de la période" }).textContent).toContain("Calcul EnerTrack (test)");
  });
  it("A1 : une période d'analyse n'écrit jamais « certifié »", () => {
    const { container } = render(<VueEnsemble data={{ ...data, periode: ["2026-12-01", "2026-12-09"],
      cloture: [{ cle: "validation", libelle: "Validation Energy Desk", detail: "période intermédiaire : pas de certification", etat: "en_cours" }],
      certification: { ...data.certification, type: "ANALYSE", certifies: null, pct_certifies: null, motif: "période intermédiaire : bilans d'analyse, sans certification (§ 5.2). Choisir un mois entier pour la certification.",
        analyse: { mesurables: 32, dans_seuil: 20, hors_seuil: 12, non_mesurables: 4, non_calculables: 3, non_certifiables: 2 } } }} />);
    expect(container.textContent).not.toMatch(/certifiée?s?(?![a-z])/i);
    expect(container.textContent).toContain("dans le seuil sur 32 écart(s) mesurable(s)");
  });
  it("étapes de clôture (fenêtre Processus)", () => {
    render(<EtapesCloture data={data} />);
    expect(screen.getByRole("list", { name: "Clôture de nov. 2026" })).toBeTruthy();
    expect(screen.getByText("J+5 · Envoi Finance")).toBeTruthy();
    expect(screen.getAllByText("à venir")).toHaveLength(3);   // 2 étapes + la légende
  });
  it("état de chargement sans données", () => {
    render(<VueEnsemble data={null} />);
    expect(screen.getByRole("status").textContent).toContain("en cours de calcul");
  });
});
