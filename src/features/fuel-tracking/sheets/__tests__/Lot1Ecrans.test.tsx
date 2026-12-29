// Lot 1 du 29/12/2026 : depuis décembre 2026, le Dashboard, la fiche complète et le menu « Statut du bilan » lisent le moteur unique, comme le tableau.
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement } from "react";
// Aucun appel réseau : ce qui n'est pas simulé plus bas est refusé
vi.mock("@/services/api", () => ({ api: { get: () => Promise.reject(new Error("non simulé")) } }));
import { ConsoComparaisonSection } from "../ConsoComparaisonSection";
import { DashboardSheet } from "../DashboardSheet";
import type { ConsoFilters, ConsoKpis, ConsoResponse, ConsoRow, FuelStockResponse } from "@/services/fuelTracking";
import * as API from "@/services/fuelTracking";

const rendu = (ui: ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
afterEach(() => { vi.restoreAllMocks(); });
const texte = (e: Element | null | undefined) => (e?.textContent ?? "").replace(/[\u202f\u00a0]/g, " ");

const CERT = { type: "MOIS", sites: 2, certifies: 1, pct_certifies: 50, regle: "", par_statut: {}, non_certifies: { total: 1, ecart: 1, variation_negative: 0 }, certifies_manuellement: null, non_calculables: { total: 0, sans_theorique: 0, sans_variation: 0 } };
const VUE = { mois: "2026-12", periode: ["2026-12-01", "2026-12-31"], cloture: [], indicateurs: [], qualite: [], sites_boostes: { sites: 0, note: "" }, certification: CERT,
  bilan: { sites_factures: 2, sites_ge: 2, conso_moyenne_jour_l: null, note: "", lignes: [] },
  perimetre: { sites: 2, calcules: 2, exclus: [], hors_tableau: 0, hors_tableau_note: "", sites_boostes: 0, chaine: 2, sans_cuve: 0, type: "MOIS" } };

describe("Dashboard : consommation face au target", () => {
  const TARGET = { total_periode_l: 2000, sites_avec_target: 4, sites_sans_target: 1, target_moyen_site_l: 500, variation_moyenne_site_l: 690, sites_comparables: 4, ecart_global_l: 760, ecart_global_pct: 38,
    couverture_pct: 80, a_confirmer: 0, sites_non_mesures: 0, motif_nd: null };
  const carte = async (target: Partial<ConsoKpis["target"]>) => {
    vi.spyOn(API, "getConsommations").mockResolvedValue({ periode: { debut: "2026-12-01", fin: "2026-12-31", libelle: "Décembre 2026" }, kpis: { target: { ...TARGET, ...target } }, kpis_closing: { kpis: {} }, vue_ensemble: VUE } as unknown as ConsoResponse);
    vi.spyOn(API, "getCommandeCycle").mockRejectedValue(new Error("x"));
    vi.spyOn(API, "getDataHealth").mockRejectedValue(new Error("x"));
    rendu(<DashboardSheet data={undefined} stockData={{ kpis: {} } as unknown as FuelStockResponse} onNavigateTab={vi.fn()} onActualiser={vi.fn()} />);
    return (await screen.findByText("Consommation face au target")).parentElement!.parentElement!;
  };
  const couleur = (c: HTMLElement, t: string) => within(c).getByText(t).style.color;
  it("nombre de sites comparés, écart et couleur quand tout est mesuré", async () => {
    const c = await carte({});
    expect(texte(c)).toContain("+760 L sur 4 sites comparables · 1 sans target");
    expect(couleur(c, "+38 %")).toBe("rgb(220, 38, 38)");
  });
  it("C10 : un site non mesuré compté est dit, sans rouge ni vert", async () => {
    const c = await carte({ sites_non_mesures: 2 });
    expect(texte(c)).toContain("4 sites comparables, dont 2 à conso non mesurée");
    expect(couleur(c, "+38 %")).not.toBe("rgb(220, 38, 38)");
  });
  it("aucun site comparable : n.d. avec le motif du serveur", async () => {
    const c = await carte({ sites_comparables: 0, ecart_global_l: null, ecart_global_pct: null, motif_nd: "la période n'est pas un mois entier" });
    expect(texte(c)).toContain("aucun site comparable : la période n'est pas un mois entier");
    expect(within(c).getByText("n.d.")).toBeTruthy();
  });
});

/** Ligne de l'API en décembre : l'ancien bilan (999 L, « prêt à certifier ») est encore dans la réponse, l'écran ne doit plus le montrer. */
const ligne = (o: object = {}, moteur: object = {}): ConsoRow => ({
  site_id: "ECART", site_name: "Site écart", zone: "Thiès", country: "SN", boost: null, periode: { debut: "2026-12-01", fin: "2026-12-31" },
  stock: { bilan_id: 7, variation_l: 999, statut: "PRET_A_CERTIFIER", raison_non_calcul: null, reserves: [], alertes: [], alertes_comparaison: [], motif: "ancien motif", action: "Écart à qualifier : 280 L consommés de plus que la conso théorique" },
  certification: { valeur_l: null }, closing: { conso_l: 888, ecart_l: null, ecart_pct: null, pct_na: null, explication: null }, target: { periode_l: 777, statut: "DANS_TARGET", ecart_l: null, ecart_pct: null, pct_na: null },
  instrumentee: { conso_l: null }, cph: { complete_l: null, partielle_l: null }, correspondance: { utilise: true },
  ravitaillement: { eydon_l: 300, carte_total_l: 120, ajout_l: 15, retrait_l: 5, vole_l: 0, fuite_l: 0, vole_retenu_l: 0, vidange_retenu_l: 0 }, estimation_theorique: { conso_retenue_l: 620 },
  stock_initial_sources: { date: "2026-12-01", retenue_l: 1000, source: "STOCK FIGÉ AU 1ER" }, stock_final_sources: { date: "2026-12-31", retenue_l: 530, source: "RELEVÉ" },
  analyse_mensuelle: {}, analyse_target: { target_mois_l: 500, delta_l: -400, alerte_nd: null },
  moteur: { type: "MOIS", conso_l: 900, conso_comparee_l: 900, conso_theorique_l: 620, conso_estimee: false, conso_mesuree: true, mesurable: true, ecart_l: 280, certifie: false, certification: "A_QUALIFIER", certification_libelle: "À qualifier",
    theorique_detail: { heures: 310, cph_l_h: 2, source: "Alarme day_dg_on", du: "2026-12-01", au: "2026-12-31" }, ...moteur },
  analyse_variation: { alerte: null, conso_theorique_retenue_l: 620, variation_l: 900, variation_mesuree_l: 905, delta_l: -280, tolerance_l: 50,
    certification: { statut: "NON_CERTIFIE", libelle: "À qualifier", motif: "écart hors seuil, à qualifier", ecart_l: null, seuil_l: null, regle_version: "v1.2.1", regle: "§ 15.3" } }, ...o }) as unknown as ConsoRow;

const reponse = (rows: ConsoRow[], facettes: object, debut = "2026-12-01"): ConsoResponse => ({ periode: { debut, fin: "2026-12-31", libelle: "Période", bilan_disponible: true }, kpis: { variation: {} }, kpis_closing: { mois: "2026-12", kpis: {} },
  rows, total: rows.length, page: 1, page_size: 50, facettes, vue_ensemble: VUE }) as unknown as ConsoResponse;
const UNIQUE = { statuts_bilan: ["CERTIFIE", "A_QUALIFIER", "PERIODE_OUVERTE"], statuts_compte: { CERTIFIE: 1, A_QUALIFIER: 1 }, statuts_libelles: { CERTIFIE: "Certifié", A_QUALIFIER: "À qualifier", PERIODE_OUVERTE: "Période ouverte" } };
const ANCIEN = { statuts_bilan: ["PRET_A_CERTIFIER", "NON_CALCULABLE"], statuts_compte: { PRET_A_CERTIFIER: 2 } };

const versSites = async () => {
  fireEvent.click(await screen.findByRole("button", { name: "Analyste" }));
  fireEvent.click(await screen.findByRole("tab", { name: /Sites à traiter/ }));
};

describe("Fiche complète d'un site calculé par le moteur unique", () => {
  const ouvrir = async (r: ConsoRow) => {
    vi.spyOn(API, "getConsommations").mockResolvedValue(reponse([r], UNIQUE));
    rendu(<ConsoComparaisonSection period={{ debut: "2026-12-01", fin: "2026-12-31" }} />);
    await versSites();
    fireEvent.click((await screen.findAllByRole("button", { name: "ECART" }))[0]);
    fireEvent.click(await screen.findByRole("button", { name: "Fiche complète" }));
    return (await screen.findByText("Stock initial retenu au 01/12/2026 (STOCK FIGÉ AU 1ER)")).closest('[role="dialog"]') as HTMLElement;
  };
  it("mêmes chiffres et même statut que le tableau, plus rien de l'ancien bilan", async () => {
    const f = await ouvrir(ligne()), t = texte(f);
    for (const x of ["Statut du bilanÀ qualifier", "1 000,0 L", "Livraisons EYDON300,0 L", "Livraisons Carte Total120,0 L", "Rajouts15,0 L", "Retraits5,0 L", "Stock final retenu au 31/12/2026 (RELEVÉ)530,0 L",
      "Conso déclarée (mesurée)900,0 L", "Variation mesurée entre deux relevés réels905,0 L", "Conso théorique (heures × CPH)620,0 L", "Écart (théorique − conso)−280,0 L", "Écart target − conso−400 L",
      "écart hors seuil, à qualifier", "Écart à qualifier : 280 L consommés de plus"]) expect(t).toContain(x);
    for (const x of ["999", "888", "777", "Bilan OK", "Prêt à certifier", "ancien motif", "Closing"]) expect(t).not.toContain(x);
  });
  it("pas de certification proposée : le serveur la refuse pour ces périodes", async () => {
    const f = await ouvrir(ligne());
    expect(within(f).queryByRole("button", { name: /certification/i })).toBeNull();
    expect(texte(f)).toContain("Bilans terrain à traiter");
  });
  it("site boosté : hors bilan, ni ancien statut ni certification", async () => {
    vi.spyOn(API, "getConsommations").mockResolvedValue(reponse([ligne({ moteur: undefined, boost: { palier: "P1", sous_palier: "P1", tickets: [] }, stock: { ...ligne().stock, action: "Aucune action" } })], UNIQUE));
    rendu(<ConsoComparaisonSection period={{ debut: "2026-12-01", fin: "2026-12-31" }} />);
    await versSites();
    fireEvent.click((await screen.findAllByRole("button", { name: "ECART" }))[0]);
    fireEvent.click(await screen.findByRole("button", { name: "Fiche complète" }));
    const f = (await screen.findByText(/site sans GE fixe, alimenté par un GE mobile/)).closest('[role="dialog"]') as HTMLElement;
    expect(texte(f)).toContain("Statut du bilanNon calculable");
    for (const x of ["999", "Bilan OK", "Prêt à certifier", "ancien motif"]) expect(texte(f)).not.toContain(x);
    expect(within(f).queryByRole("button", { name: /certification/i })).toBeNull();
  });
  it("conso estimée : écart non mesurable, avec son motif, jamais 0", async () => {
    const r = ligne({}, { conso_estimee: true, conso_mesuree: false, mesurable: false, borne_estimee: true, ecart_l: null });
    r.analyse_variation = { ...r.analyse_variation!, variation_l: 620, variation_mesuree_l: null, variation_mesuree_motif: "aucun relevé réel de fin" } as ConsoRow["analyse_variation"];
    r.moteur!.conso_l = r.moteur!.conso_comparee_l = 620;
    const t = texte(await ouvrir(r));
    expect(t).toContain("Conso déclarée (estimée = théorique)620,0 L");
    expect(t).toContain("Variation mesurée entre deux relevés réelsn.d.aucun relevé réel de fin");
    expect(t).toContain("Écart (théorique − conso)non mesurable, borne estimée");
  });
});

describe("Menu « Statut du bilan »", () => {
  const menu = () => screen.findByRole("combobox", { name: "Statut du bilan" });
  it("statuts et compteurs de la règle unique, avec le libellé de la colonne Statut", async () => {
    vi.spyOn(API, "getConsommations").mockResolvedValue(reponse([ligne()], UNIQUE));
    rendu(<ConsoComparaisonSection period={{ debut: "2026-12-01", fin: "2026-12-31" }} />);
    await versSites();
    expect([...(await menu()).querySelectorAll("option")].map(texte)).toEqual(["Tous les statuts (2)", "Certifié (1)", "À qualifier (1)"]);
  });
  it("avant décembre : anciens libellés ; un statut choisi qui n'existe plus est effacé en changeant de période", async () => {
    const lu = vi.spyOn(API, "getConsommations").mockImplementation(async (p?: ConsoFilters) => (p?.date_debut === "2026-11-01" ? reponse([ligne({ moteur: undefined })], ANCIEN, "2026-11-01") : reponse([ligne()], UNIQUE)));
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const vue = (debut: string, fin: string) => <QueryClientProvider client={qc}><ConsoComparaisonSection period={{ debut, fin }} /></QueryClientProvider>;
    const { rerender } = render(vue("2026-11-01", "2026-11-30"));
    await versSites();
    expect([...(await menu()).querySelectorAll("option")].map(texte)).toEqual(["Tous les statuts (2)", "Bilan OK (2)"]);
    fireEvent.change(await menu(), { target: { value: "PRET_A_CERTIFIER" } });
    await waitFor(() => expect(lu.mock.calls.some(([p]) => p?.statut_bilan === "PRET_A_CERTIFIER")).toBe(true));
    rerender(vue("2026-12-01", "2026-12-31"));
    await waitFor(() => expect(lu.mock.calls.some(([p]) => p?.date_debut === "2026-12-01" && !p?.statut_bilan)).toBe(true));
    expect(((await menu()) as HTMLSelectElement).value).toBe("");
  });
});
