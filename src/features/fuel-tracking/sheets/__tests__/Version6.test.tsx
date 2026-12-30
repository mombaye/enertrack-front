// Version 6 du 30/12/2026 (Energy Desk) : D1 à D5, D7, D8 et D11 à l'écran.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { attention, OutputFormatTable } from "../OutputFormatTable";
import { aQualifier, drillSites, valeursSite } from "../SuivisConsoVues";
import type { ConsoRow, LigneTotaux, SeuilAlerte } from "@/services/fuelTracking";

const site = (id: string, av: Record<string, unknown>, mu: Record<string, unknown> = {}, x: Record<string, unknown> = {}) => ({
  site_id: id, site_name: id, zone: "Kolda", boost: null, stock: { bilan_id: null }, ravitaillement: {}, inventaire: {}, stock_initial_sources: {}, stock_final_sources: {}, estimation_theorique: {},
  analyse_mensuelle: {}, analyse_target: {}, estimation_stock: {}, analyse_variation: av,
  moteur: { type: "MOIS", conso_l: 600, conso_comparee_l: 600, conso_theorique_l: 1199.7, mesurable: true, ecart_l: 20, certifie: false, ...mu }, ...x }) as unknown as ConsoRow;
const cert = (statut: string, libelle: string, statut_terrain: string) => ({ statut, libelle, statut_terrain, motif: null, ecart_l: null, seuil_l: null });
const CERT = site("TMB_0578", { grande_difference: "Non", alerte: "Conforme", delta_mesure_l: 6.9, tolerance_l: 59.985, tolerance_formule: "max(50 L ; 5 % × 1 199,7 L) = 60,0 L", seuil_certification_l: 59.985,
  certifiable_avec_seuil: "Oui", dans_seuil: true, certification: cert("CERTIFIE", "Certifié", "CERTIFIE") }, { certifie: true, ecart_l: -6.9 });
const ECART = site("STL_0982", { conso_theorique_retenue_l: 521, variation_l: 600, grande_difference: "Non", alerte: "Conforme", delta_mesure_l: -79, tolerance_l: 100, tolerance_formule: "100 L fixe = 100,0 L",
  seuil_certification_l: 50, seuil_simule: true, certifiable_avec_seuil: "Oui", dans_seuil: false, certification: cert("NON_CERTIFIE", "À qualifier", "A_QUALIFIER") }, { ecart_l: 79 });
const NEG = site("STL_1682", { conso_theorique_retenue_l: 100, variation_l: null, variation_mesuree_l: -1456, alerte: "Variation négative", certifiable_avec_seuil: "Non", dans_seuil: false,
  certification: cert("NON_CERTIFIE", "Non certifié · variation négative", "VARIATION_NEGATIVE") }, { conso_l: null, conso_negative_l: -1456, ecart_l: null });
const ROWS = [CERT, ECART, NEG];
const MENTION = "Simulation d'alerte : ne change pas la certification (règle du process : max(50 L ; 5 %))";
const seuil: SeuilAlerte = { code: "100_0", defaut: "50_5", options: [{ code: "50_5", libelle: "max(50 L ; 5 %)" }, { code: "100_0", libelle: "100 L fixe" }], simulation: MENTION };
const tot = { analyse_variation: { alerte: { total: 1, sites: 3, valeur: "En écart", oui: true } } };
const TOTAUX = [["tableau", "Total (3)"], ["boostes", "Sites boostés (223)"], ["hors_tableau", "Sites hors tableau (263)"], ["parc", "Ensemble du parc (799)"]].map(([cle, libelle]) => ({ cle, libelle, sites: 3, totaux: tot })) as unknown as LigneTotaux[];
const afficher = (x: Partial<Parameters<typeof OutputFormatTable>[0]> = {}) => render(<OutputFormatTable rows={ROWS} onDetail={vi.fn()} totauxLignes={TOTAUX} seuil={seuil} onSeuil={vi.fn()} {...x} />);
const cellule = (id: string, titre: string) => {
  const k = [...screen.getAllByRole("row").find((r) => within(r).queryByText("ID du site"))!.children].findIndex((c) => c.textContent!.startsWith(titre));
  return screen.getByRole("button", { name: `Voir le détail du site ${id}` }).closest("tr")!.children[k];
};
beforeEach(() => localStorage.clear());

describe("D1, D2, D4 : un verdict, un seuil, un libellé", () => {
  it("la base du seuil est écrite dans la cellule et la colonne Certification dit le vrai statut", () => {
    afficher();
    expect(cellule("TMB_0578", "Seuil de tolérance Alerte").textContent).toBe("59,99max(50 L ; 5 % × 1 199,7 L)");
    expect(["TMB_0578", "STL_0982", "STL_1682"].map((s) => cellule(s, "Certification (règle unique)").textContent)).toEqual(["✓ Certifié", "✕ À qualifier", "✕ Non certifié · variation négative"]);
  });
  it("le seuil lu par les vues est celui de la certification, jamais le seuil simulé", () => {
    expect(valeursSite(ECART).seuil).toBe(50);
  });
});

describe("D3 : une variation négative n'a qu'un compte", () => {
  it("dans sa liste, et ni dans les écarts ni dans les pertes à qualifier", () => {
    expect(drillSites(ROWS, "neg").map((x) => [x.r.site_id, x.dernier])).toEqual([["STL_1682", -1456]]);
    expect(drillSites(ROWS, "ecart").map((x) => x.r.site_id)).toEqual(["STL_0982"]);
    expect(aQualifier(ROWS).map((x) => x.r.site_id)).toEqual(["STL_0982"]);
  });
});

describe("D7 : écran de portable", () => {
  it("seule la ligne Total reste en haut, les trois autres sont au bas du tableau", () => {
    const { container } = afficher();
    const lib = (s: string) => [...container.querySelectorAll(`${s} tr[aria-label]`)].map((t) => t.getAttribute("aria-label"));
    expect(lib("thead")).toEqual(["Total (3)"]);
    expect(lib("tfoot")).toEqual(["Sites boostés (223)", "Sites hors tableau (263)", "Ensemble du parc (799)"]);
  });
  it("un bloc replié est une colonne étroite, qui dit son nom et se déplie d'un clic", () => {
    afficher();
    fireEvent.click(screen.getByRole("button", { name: "Tout replier" }));
    const t = screen.getByRole("columnheader", { name: /^Analyse variation \(\d+\)$/ });
    expect(t.style.maxWidth).toBe("34px");
    fireEvent.click(t);
    expect(screen.getByRole("columnheader", { name: /Certifiable avec ce seuil/ })).toBeTruthy();
  });
});

describe("D8 et D11", () => {
  it("la liste des seuils dit qu'elle simule, et la colonne dit ce que le seuil donnerait", () => {
    afficher();
    expect(screen.getByText(MENTION)).toBeTruthy();
    expect(["TMB_0578", "STL_0982", "STL_1682"].map((s) => cellule(s, "Certifiable avec ce seuil").textContent)).toEqual(["Oui", "Oui", "Non"]);
    expect(cellule("STL_0982", "Certification (règle unique)").textContent).toBe("✕ À qualifier");
  });
  it("les points d'attention suivent la règle du process, même avec un seuil simulé plus large", () => {
    expect(attention(ECART)).toEqual([{ niveau: "rouge", texte: "Écart au-delà du seuil" }]);
    expect(attention(CERT)).toEqual([]);
    expect(attention(site("KLD_2035", {}, { mesurable: false }, { estimation_theorique: { tm_non_fiable: true } }))).toEqual([{ niveau: "orange", texte: "Temps de marche non fiable" }]);
  });
  it("avant décembre 2026, aucune mention ni colonne nouvelle", () => {
    afficher({ rows: [{ ...CERT, moteur: null } as ConsoRow], moteurUnique: false, seuil: { ...seuil, simulation: undefined } });
    expect(screen.queryByText(MENTION)).toBeNull();
    expect(screen.queryByText("Certifiable avec ce seuil")).toBeNull();
  });
});
