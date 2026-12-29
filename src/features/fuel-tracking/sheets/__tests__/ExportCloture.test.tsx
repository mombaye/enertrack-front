// C5 : l'export du bandeau de Suivis Consommations. Mois entier de la chaîne : fichier Finance du mois ; période intermédiaire : bilans
// d'analyse ; l'ancien export « contrôle complet » ne sert plus qu'aux périodes d'avant la chaîne.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

type Type = "MOIS" | "ANALYSE" | null;
const reponse = (debut: string, fin: string, type: Type) => ({
  periode: { debut, fin, libelle: fin.slice(0, 7), jours: 31, bilan_disponible: true, sites_avec_bilan: 2, sites_calculables: 2 },
  kpis: { variation: {} }, kpis_closing: { mois: fin.slice(0, 7), kpis: {} }, rows: [], total: 0, page: 1, page_size: 50, facettes: {},
  vue_ensemble: { mois: fin.slice(0, 7), periode: [debut, fin], cloture: [], indicateurs: [], qualite: [], sites_boostes: { sites: 0, note: "" },
    bilan: { sites_factures: 2, sites_ge: 2, conso_moyenne_jour_l: null, note: "", lignes: [] },
    certification: { type, sites: 2, certifies: type === "ANALYSE" ? null : 1, pct_certifies: type === "ANALYSE" ? null : 50, regle: "",
      non_certifies: { total: 1, ecart: 1, variation_negative: 0 }, certifies_manuellement: null,
      non_calculables: { total: 0, sans_theorique: 0, sans_variation: 0 },
      analyse: { mesurables: 2, dans_seuil: 1, hors_seuil: 1, non_mesurables: 0, non_calculables: 0, non_certifiables: 0 } } },
});

let conso: ReturnType<typeof reponse>;
let refus: string | null;                                    // motif d'un refus 409 du serveur
let demandes: Array<[string, Record<string, string>]>;       // appels d'export reçus par l'API : [adresse, paramètres]
vi.mock("@/services/api", () => ({
  api: { get: async (url: string, o?: { params?: Record<string, string> }) => {
    const p = o?.params ?? {};
    if (url.includes("export")) {
      demandes.push([url, p]);
      if (refus) return Promise.reject({ response: { status: 409, data: { text: async () => JSON.stringify({ detail: refus }) } } });
      const nom = p.mois ? `cloture_carburant_${p.mois}_provisoire.xlsx` : `analyse_carburant_${p.debut}_${p.fin}.xlsx`;
      return { data: new Blob(["x"]), headers: { "content-disposition": `attachment; filename="${nom}"` } };
    }
    if (url.endsWith("/consommations/")) return { data: conso };
    throw new Error(`non simulé : ${url}`);
  } },
}));

import { ConsoComparaisonSection } from "../ConsoComparaisonSection";
import * as API from "@/services/fuelTracking";

const espionner = () => ({ finance: vi.spyOn(API, "telechargerClotureFinance"), analyse: vi.spyOn(API, "telechargerAnalyseFinance"),
  ancien: vi.spyOn(API, "downloadConsoExport").mockResolvedValue({ name: "controle_complet.xlsx", rows: 2 }) });
let vu: ReturnType<typeof espionner>;
let fichiers: string[];                                      // noms des fichiers remis à l'utilisateur

beforeEach(() => {
  refus = null; demandes = []; fichiers = [];
  vu = espionner();
  URL.createObjectURL = () => "blob:test";                   // absents de jsdom
  URL.revokeObjectURL = () => undefined;
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { fichiers.push(this.download); });
});
afterEach(() => { vi.restoreAllMocks(); });

const ouvrir = (debut: string, fin: string, type: Type) => {
  conso = reponse(debut, fin, type);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><ConsoComparaisonSection period={{ debut, fin }} /></QueryClientProvider>);
};
const vue = async (nom: "Analyste" | "Direction") => fireEvent.click(await screen.findByRole("button", { name: nom }));
const exporter = async (bouton: "Exporter la clôture" | "Exporter l'analyse" | "Exporter le rapport") => {
  fireEvent.click(await screen.findByRole("button", { name: bouton }));
  await screen.findByRole("button", { name: bouton });        // « Export en cours… » pendant l'export, puis le bouton revient
};

describe("C5 : export du bandeau", () => {
  it("décembre 2026 entier : « Exporter la clôture » puis « Exporter le rapport » donnent le fichier Finance du mois", async () => {
    ouvrir("2026-12-01", "2026-12-31", "MOIS");
    await vue("Analyste");
    await exporter("Exporter la clôture");
    expect(screen.getByText("cloture_carburant_2026-12_provisoire.xlsx téléchargé.")).toBeTruthy();
    expect(vu.finance.mock.calls).toEqual([["2026-12"]]);
    await vue("Direction");
    await exporter("Exporter le rapport");
    expect(fichiers).toEqual(["cloture_carburant_2026-12_provisoire.xlsx", "cloture_carburant_2026-12_provisoire.xlsx"]);
    expect(vu.finance.mock.calls).toEqual([["2026-12"], ["2026-12"]]);
    expect(demandes).toEqual([["/fuel-tracking/cloture/export-finance/", { mois: "2026-12" }], ["/fuel-tracking/cloture/export-finance/", { mois: "2026-12" }]]);
    expect(vu.ancien).not.toHaveBeenCalled();
    expect(vu.analyse).not.toHaveBeenCalled();
  });

  it("période d'analyse : bilans d'analyse aux dates choisies, ni export Finance du mois ni ancien export", async () => {
    ouvrir("2026-12-01", "2026-12-15", "ANALYSE");
    await vue("Analyste");
    await exporter("Exporter l'analyse");
    expect(screen.getByText("analyse_carburant_2026-12-01_2026-12-15.xlsx téléchargé.")).toBeTruthy();
    await vue("Direction");
    await exporter("Exporter le rapport");
    expect(fichiers).toHaveLength(2);
    expect(vu.analyse.mock.calls).toEqual([["2026-12-01", "2026-12-15"], ["2026-12-01", "2026-12-15"]]);
    expect(demandes[0]).toEqual(["/fuel-tracking/cloture/export-finance/", { debut: "2026-12-01", fin: "2026-12-15" }]);
    expect(vu.finance).not.toHaveBeenCalled();
    expect(vu.ancien).not.toHaveBeenCalled();
  });

  it("refus du serveur : son motif est affiché, sans repli sur l'ancien export", async () => {
    refus = "Le mois 2026-12 n'est pas encore calculé.";
    ouvrir("2026-12-01", "2026-12-31", "MOIS");
    await exporter("Exporter le rapport");
    expect(screen.getByText(refus)).toBeTruthy();
    expect(fichiers).toEqual([]);
    expect(vu.ancien).not.toHaveBeenCalled();
    expect((screen.getByRole("button", { name: "Exporter le rapport" }) as HTMLButtonElement).disabled).toBe(false);   // on peut réessayer
  });

  it("avant la chaîne (octobre 2026) : l'ancien export reste le seul", async () => {
    ouvrir("2026-10-01", "2026-10-31", null);
    await exporter("Exporter le rapport");
    expect(screen.getByText("controle_complet.xlsx téléchargé (2 lignes).")).toBeTruthy();
    expect(vu.ancien).toHaveBeenCalledWith("controle_complet", expect.objectContaining({ date_debut: "2026-10-01", date_fin: "2026-10-31" }));
    expect(vu.finance).not.toHaveBeenCalled();
  });
});
