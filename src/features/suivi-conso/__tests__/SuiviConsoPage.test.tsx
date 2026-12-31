import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({ connecte: true as boolean | undefined, totauxKo: false, synchro: "2026-12-30T05:00:00Z", grid: "950", reseau: {} as object, appels: [] as Record<string, unknown>[] }));
const ligne = (site: string, x: object = {}) => ({ site_id: site, site_name: `Site ${site}`, zone: "DKR", year: 2026, month: 11, nb_jours: 30, conso_kwh: null, conso_facturee_kwh: "1000",
  fms_grid_kwh: "950", fms_grid_src: "remote", fms_acm_kwh: null, fms_acm_src: null, solar_kwh: null, solar_target: null, unavail_hours: null, conso_estimee_kwh: null, conso_target: "900",
  typology: "T1_INDOOR", load_w: 1200, ...x });
vi.mock("@/services/api", () => ({
  api: { get: (url: string, o?: { params?: Record<string, unknown> }) => {
    if (url.includes("/core/sync-freshness/")) return Promise.resolve({ data: { genere_le: "", tout_a_jour: true, nb_en_alerte: 0, sources: [{ cle: "financial_conso", libelle: "Conso", planification: "",
      etat: "A_JOUR", dernier_succes: etat.synchro, age_minutes: 12, age_max_minutes: 150, derniere_execution: { statut: "SUCCESS", debut: "", fin: "", erreur: null }, connecte: etat.connecte,
      erreur_source: etat.connecte === false ? "250001: [compte Snowflake] injoignable" : null }] } });
    if (url.includes("/financial/suivi-conso/")) {
      etat.appels.push(o?.params ?? {});
      const totaux = o?.params?.avec_sites_sans_donnees === 0;
      if (totaux && etat.totauxKo) return Promise.reject(new Error("délai dépassé"));
      const results = totaux ? [ligne("DKR_0001"), ligne("DKR_0002", { conso_facturee_kwh: "500" }), ligne("DKR_0003", { conso_facturee_kwh: null, fms_grid_kwh: null })] : [ligne("DKR_0001", { fms_grid_kwh: etat.grid, ...etat.reseau })];
      return Promise.resolve({ data: { count: results.length, page: 1, pages: 1, results } });
    }
    if (url.includes("/esco/") && url.includes("conso")) return Promise.resolve({ data: { periodes: ["2026-11"], periode: "2026-11", tolerance_pct: 10, lots: [], exceptions: [], nb_exceptions: 0,
      kpis: { nb_sites: 40, facturee_kwh: 50000, nb_facturee: 30, efms_kwh: 42000, nb_efms: 25, solaire_kwh: 900, nb_solaire: 3, solaire_cible_kwh: 1200, hors_target: 12, au_dessus: 9, evalues_target: 28, sans_target: 5, sans_target_pct: 12.5 } } });
    if (url.includes("/sonatel-billing/monthly/")) return Promise.resolve({ data: { count: 2, results: [
      { id: 1, numero_facture: "F-77", period_start: "2026-10-16", period_end: "2026-12-14", period_total_days: 60, days_covered: 30, conso: "1000", conso_facture: "2000", payment_status: "PAID" },
      { id: 2, numero_facture: "F-78", period_start: "2026-11-01", period_end: "2026-11-30", period_total_days: 30, days_covered: 30, conso: "400", conso_facture: "400", payment_status: "CANCELLED" }] } });
    if (url.includes("/estimation/results/")) return Promise.resolve({ data: { count: 1, results: [{ id: 5, batch: 9, etape: "1", confiance: "A", indicateurs: [], nb_jours_mois: 30, mesure_brute_kwh: "900", mesure_jours: 27,
      grid_conso_kwh: "1000", histo_kwh: "1050", histo_nb_mois: 3, k_utilise: "1.02", k_source: "RESEAU", conso_estimee_kwh: "1020", montant_estime: "200000" }] } });
    if (url.includes("/estimation/batches/")) return Promise.resolve({ data: { count: 1, results: [{ id: 9, s_saison: "1.03" }] } });
    return Promise.resolve({ data: { count: 0, results: [] } });
  } },
}));
vi.mock("@/auth/AuthContext", () => ({ useAuth: () => ({ user: { role: "admin" } }) }));

import SuiviConsoPage from "../SuiviConsoPage";
import { OngletsFusion } from "@/layouts/fusions";

function monter(client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  return render(<QueryClientProvider client={client}>
    <MemoryRouter initialEntries={["/financial/suivi-conso"]}><div data-testid="bandeau"><OngletsFusion /></div><SuiviConsoPage /></MemoryRouter>
  </QueryClientProvider>);
}

beforeEach(() => {
  etat.connecte = true; etat.totauxKo = false; etat.appels = [];
  etat.synchro = "2026-12-30T05:00:00Z"; etat.grid = "950"; etat.reseau = {};
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});

describe("Conso & estimation", () => {
  it("le bandeau porte les deux parties, l'état de Snowflake et la période", async () => {
    monter();
    const bandeau = within(screen.getByTestId("bandeau"));
    expect(within(bandeau.getByRole("navigation", { name: "Conso & estimation" })).getAllByRole("link").map((l) => l.textContent)).toEqual(["Suivi Conso", "Estimation"]);
    expect(await bandeau.findByText("Snowflake connecté")).toBeTruthy();
    fireEvent.click(bandeau.getByRole("button", { name: /2026/ }));
    fireEvent.click(await bandeau.findByRole("button", { name: "Année 2025" }));
    await waitFor(() => expect(etat.appels.some((p) => p.year_start === 2025 && p.month_end === 12)).toBe(true));
  });

  it("dit quand Snowflake n'est pas connecté, sans le texte brut de l'erreur", async () => {
    etat.connecte = false;
    const { container } = monter();
    const p = await screen.findByText("Snowflake non connecté");
    expect(p.getAttribute("title")).toContain("il y a 12 min");
    expect(container.innerHTML).not.toContain("250001");
  });

  it("six KPIs sur les totaux de la période, puis la recherche et le tableau", async () => {
    monter();
    const kpis = within(screen.getByRole("group", { name: "Consommation de la période" }));
    expect(await kpis.findByText(/^1\s500\skWh$/)).toBeTruthy();
    for (const l of ["Facturée", "Snowflake", "Solaire", "Estimée", "Target NOK", "Écart target"]) expect(kpis.getByText(l)).toBeTruthy();
    expect(screen.queryByText("eFMS")).toBeNull();
    expect(kpis.getAllByText("—").length).toBe(2);                         // solaire et estimée sans donnée : jamais 0
    expect(screen.getByPlaceholderText("Rechercher site, nom…")).toBeTruthy();
    expect(within(screen.getByRole("table")).getByText("DKR_0001")).toBeTruthy();
  });

  it("filtre par zone avec le code enregistré sur les sites", async () => {
    monter();
    fireEvent.change(screen.getByDisplayValue("Toutes zones"), { target: { value: "THS" } });
    await waitFor(() => expect(etat.appels.filter((p) => p.zone === "THS").length).toBe(2));      // tableau et totaux
    expect(screen.getByRole("option", { name: "THS · Thiès" })).toBeTruthy();
  });

  it("totaux en échec : « n.d. », jamais le total de la seule page affichée", async () => {
    etat.totauxKo = true;
    monter();
    const kpis = within(screen.getByRole("group", { name: "Consommation de la période" }));
    expect((await kpis.findAllByText("n.d.")).length).toBeGreaterThan(5);
    expect(screen.getByText("Totaux non disponibles : actualiser")).toBeTruthy();
  });

  it("solaire à 0 kWh sans supervision : « n.d. » avec le motif, et aucun écart ; un vrai 0 reste 0", async () => {
    const motif = "Supervision solaire absente 29 jours dans le mois : production non mesurée (Snowflake affiche 0).";
    etat.reseau = { solar_kwh: null, solar_motif: motif, solar_target: "1046", unavail_hours: 700 };
    const { unmount } = monter();
    const nd = await screen.findByTitle(motif);
    expect(nd.textContent).toBe("n.d.");
    expect(screen.queryByText(/-\s?100/)).toBeNull();
    fireEvent.click(nd);
    const f = await screen.findByRole("dialog", { name: "Production solaire" });
    expect(f.textContent).toContain(motif);
    expect(f.textContent).toContain("700,0 h");
    unmount();
    etat.reseau = { solar_kwh: "0.000", solar_motif: null, solar_target: null, unavail_hours: 0 };
    monter();
    expect((await screen.findAllByText(/^0\skWh$/)).length).toBeGreaterThan(0);
    expect(screen.queryByTitle(motif)).toBeNull();
  });

  it("montre la disponibilité et les coupures du réseau, « n.d. » avec le motif sans mesure", async () => {
    etat.reseau = { grid_etat: "MESURE", grid_motif: null, grid_dispo_h_jour: 22.68, grid_coupures: 3, grid_coupures_min: 250, grid_jours_mesures: 28 };
    const { unmount } = monter();
    const tableau = within(await screen.findByRole("table"));
    expect(tableau.getByText("22,7 h/j")).toBeTruthy();
    expect(tableau.getByText("28 j mesurés")).toBeTruthy();
    expect(tableau.getByText("4 h 10")).toBeTruthy();
    unmount();
    etat.reseau = { grid_etat: "ND", grid_motif: "Aucun jour mesuré : compteur muet.", grid_dispo_h_jour: null, grid_coupures: null, grid_jours_mesures: 0 };
    const b = monter();
    expect((await screen.findAllByTitle("Aucun jour mesuré : compteur muet.")).map((x) => x.textContent)).toEqual(["n.d.", "n.d."]);
    b.unmount();
    etat.reseau = { grid_etat: "HORS_RESEAU", grid_motif: "Site non raccordé au réseau." };
    monter();
    expect(await screen.findByText("Hors réseau")).toBeTruthy();
  });

  it("reprend seul les chiffres modifiés quand une nouvelle synchro Snowflake est passée", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    monter(client);
    const tableau = within(await screen.findByRole("table"));
    expect(tableau.getByText(/^950/)).toBeTruthy();
    const avant = etat.appels.length;
    await act(() => client.refetchQueries({ queryKey: ["sync-freshness"] }));                    // même synchro : rien à relire
    expect(etat.appels.length).toBe(avant);
    etat.synchro = "2026-12-30T05:30:00Z"; etat.grid = "1010";
    await act(() => client.refetchQueries({ queryKey: ["sync-freshness"] }));
    await waitFor(() => expect(within(screen.getByRole("table")).getByText(/^1\s010/)).toBeTruthy());
    expect(etat.appels.length).toBe(avant + 2);                                                  // tableau et totaux
  });

  const txt = (e: Element) => (e.textContent ?? "").replace(/[\u202f\u00a0]/g, " ");
  const cellule = async (col: number) => within((await within(await screen.findByRole("table")).findByText("DKR_0001")).closest("tr")!).getAllByRole("cell")[col];
  const ouvrir = async (col: number) => { fireEvent.click(within(await cellule(col)).getByRole("button")); return screen.findByRole("dialog"); };

  it("un clic sur un KPI explique sa source et son calcul", async () => {
    monter();
    const kpis = within(screen.getByRole("group", { name: "Consommation de la période" }));
    await kpis.findByText(/^1\s500\skWh$/);
    fireEvent.click(kpis.getByRole("button", { name: /^Facturée/ }));
    const f = await screen.findByRole("dialog", { name: "Facturée" });
    expect(txt(f)).toContain("VALEUR AFFICHÉE1 500 kWh");
    expect(txt(f)).toContain("Nov 2026 · 2 sites1 500 kWh");
    expect(txt(f)).toContain("jours de la facture dans le mois ÷ jours de la facture");
    expect(txt(f)).toContain("Factures Senelec importées dans EnerTrack");
    fireEvent.click(within(f).getByRole("button", { name: "Fermer" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(kpis.getByRole("button", { name: /^Écart target/ }));                       // +11,1 % et −44,4 % : moyenne sur 2 lignes
    const e = await screen.findByRole("dialog", { name: "Écart target" });
    expect(txt(e)).toContain("somme des écarts ÷ 2 lignes-16,7%");
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(kpis.getByRole("button", { name: /^Solaire/ }));
    expect(txt(await screen.findByRole("dialog", { name: "Solaire" }))).toContain("Aucune production solaire lue");
  });

  it("totaux en échec : la fenêtre du KPI le dit et ne montre aucun calcul", async () => {
    etat.totauxKo = true;
    monter();
    const kpis = within(screen.getByRole("group", { name: "Consommation de la période" }));
    await kpis.findAllByText("n.d.");
    fireEvent.click(kpis.getByRole("button", { name: /^Facturée/ }));
    const f = await screen.findByRole("dialog", { name: "Facturée" });
    expect(txt(f)).toContain("VALEUR AFFICHÉEn.d.Les totaux n'ont pas pu être lus");
    expect(txt(f)).not.toContain("Total affiché");
  });

  it("chaque valeur du tableau s'ouvre, absente comprise", async () => {
    monter();
    const nb = within((await cellule(0)).closest("tr")!).getAllByRole("button").length;
    expect(nb).toBe(19);                                                                         // toutes les colonnes, sauf site, zone et période
    for (let c = 3; c < 22; c++) {
      const f = await ouvrir(c);
      expect(txt(f)).toContain("D'où viennent les données");
      expect(txt(f)).not.toMatch(/undefined|NaN|null/);
      fireEvent.keyDown(window, { key: "Escape" });
    }
    expect(txt(await ouvrir(8))).toContain("950 ÷ 1 000 − 1-5,0%");                              // écart mesuré / facturé
  });

  it("signale le mois Grid ramené, l'index ACM revenu en arrière et le load repris d'un ancien mois", async () => {
    etat.grid = "930";
    etat.reseau = { nb_jours: 31, fms_grid_ramene: true, fms_grid_jours: 25, fms_acm_motif: "Index du compteur revenu en arrière 2 fois dans le mois.", load_repris_de: "2026-10", load_origine: "DERNIER_CONNU" };
    monter();
    const cellule = async (texte: RegExp | string) => { fireEvent.click((await screen.findAllByText(texte))[0]); return screen.findByRole("dialog"); };
    const fermer = () => fireEvent.keyDown(document, { key: "Escape" });
    let f = await cellule(/25 j ramenés au mois/);
    expect(f.textContent).toMatch(/25 sur 31/);
    expect(f.textContent).toMatch(/750 kWh/);                                    // 930 × 25 ÷ 31
    expect(f.textContent).toMatch(/750 ÷ 25 j × 31 j/);
    fermer();
    const nd = screen.getByTitle("Index du compteur revenu en arrière 2 fois dans le mois.");
    expect(nd.textContent).toBe("n.d.");
    fireEvent.click(nd);
    f = await screen.findByRole("dialog");
    expect(f.textContent).toContain("Index du compteur revenu en arrière 2 fois dans le mois.");
    fermer();
    f = await cellule("load : octobre 2026");
    expect(f.textContent).toContain("Le load de ce mois n'est pas encore importé");
    expect(f.textContent).toContain("1 200 W, load : octobre 2026".replace("1 200", (1200).toLocaleString("fr-FR")));
  });

  it("la conso facturée montre la part de chaque facture, sans les annulées", async () => {
    monter();
    const f = await ouvrir(4);
    await within(f).findByText(/F-77/);
    expect(txt(f)).toContain("Facture F-77 (payée)Du 16/10/2026 au 14/12/2026 : 2 000 kWh × 30 j ÷ 60 j1 000 kWh");
    expect(txt(f)).not.toContain("F-78");
    expect(txt(f)).not.toContain("diffère de la valeur affichée");
  });

  it("la conso estimée montre les étapes du site, sans montant", async () => {
    etat.reseau = { conso_estimee_kwh: "1020", source_estimation: "GRID" };
    monter();
    const f = await ouvrir(15);
    await within(f).findByText(/Étape 1, confiance A/);
    expect(txt(f)).toContain("mesure du mois = 900 kWh × 30 / 27 = 1 000 kWh");
    expect(txt(f)).toContain("Conso = 1 000 kWh × K réseau 1,0200 = 1 020 kWh");
    expect(txt(f)).not.toContain("HTVA");
  });

  it("les chiffres de la synthèse du mois s'expliquent aussi", async () => {
    monter();
    fireEvent.click(screen.getByRole("button", { name: /Synthèse/ }));
    fireEvent.click(await screen.findByRole("button", { name: /^Sites hors target/ }));
    const f = await screen.findByRole("dialog", { name: "Sites hors target" });
    expect(txt(f)).toContain("Au-dessus de la target9En dessous de la target3Hors target12");
    expect(txt(f)).toContain("plus de 10 %");
  });
});
