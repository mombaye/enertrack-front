import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({ connecte: true as boolean | undefined, totauxKo: false, appels: [] as Record<string, unknown>[] }));
const ligne = (site: string, x: object = {}) => ({ site_id: site, site_name: `Site ${site}`, zone: "DKR", year: 2026, month: 11, nb_jours: 30, conso_kwh: null, conso_facturee_kwh: "1000",
  fms_grid_kwh: "950", fms_grid_src: "remote", fms_acm_kwh: null, fms_acm_src: null, solar_kwh: null, solar_target: null, unavail_hours: null, conso_estimee_kwh: null, conso_target: "900",
  typology: "T1_INDOOR", load_w: 1200, ...x });
vi.mock("@/services/api", () => ({
  api: { get: (url: string, o?: { params?: Record<string, unknown> }) => {
    if (url.includes("/core/sync-freshness/")) return Promise.resolve({ data: { genere_le: "", tout_a_jour: true, nb_en_alerte: 0, sources: [{ cle: "financial_conso", libelle: "Conso", planification: "",
      etat: "A_JOUR", dernier_succes: "2026-12-30T05:00:00Z", age_minutes: 12, age_max_minutes: 150, derniere_execution: { statut: "SUCCESS", debut: "", fin: "", erreur: null }, connecte: etat.connecte,
      erreur_source: etat.connecte === false ? "250001: [compte Snowflake] injoignable" : null }] } });
    if (url.includes("/financial/suivi-conso/")) {
      etat.appels.push(o?.params ?? {});
      const totaux = o?.params?.avec_sites_sans_donnees === 0;
      if (totaux && etat.totauxKo) return Promise.reject(new Error("délai dépassé"));
      const results = totaux ? [ligne("DKR_0001"), ligne("DKR_0002", { conso_facturee_kwh: "500" }), ligne("DKR_0003", { conso_facturee_kwh: null, fms_grid_kwh: null })] : [ligne("DKR_0001")];
      return Promise.resolve({ data: { count: results.length, page: 1, pages: 1, results } });
    }
    return Promise.resolve({ data: { count: 0, results: [] } });
  } },
}));
vi.mock("@/auth/AuthContext", () => ({ useAuth: () => ({ user: { role: "admin" } }) }));

import SuiviConsoPage from "../SuiviConsoPage";
import { OngletsFusion } from "@/layouts/fusions";

function monter() {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={["/financial/suivi-conso"]}><div data-testid="bandeau"><OngletsFusion /></div><SuiviConsoPage /></MemoryRouter>
  </QueryClientProvider>);
}

beforeEach(() => {
  etat.connecte = true; etat.totauxKo = false; etat.appels = [];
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
});
