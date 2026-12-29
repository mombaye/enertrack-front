// Contrôle CPH au modèle des autres écrans Fuel (29/12/2026) : bandeau, cartes, onglets de verdict et tableau groupé,
// sans perdre un filtre, un export, une aide ni une colonne.
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import * as API from "@/services/fuelTracking";
import type { CphPeriodResponse } from "@/services/fuelTracking";
import { ControleCphSheet } from "../ControleCphSheet";

const ev = { availability_pct: 100, days_valid: 31, exploitable: true, rejection: null };
const ligne = {
  site_id: "AAA_0001", site_name: "Site A", kind: "OUTDOOR", zone: "Thiès", ge_label: "J33", start: "2026-12-01", end: "2026-12-28", days: 28,
  rapprochement_statut: "NON_CERTIFIE", rapprochement: { conso_stock_l: 900, ecart_l: -300, ecart_pct: -25, motifs: [], stock_initial_l: 500, stock_final_l: 200, livraisons_l: 600,
    rajouts_l: null, retraits_l: null, vols_l: null, vidanges_l: null, livraisons_statut: null },
  blocage: null, correspondance: null, curve: null, curve_reason: null, data_issue: null, motifs: [], motif_cph: null,
  runtime_total_h: 400, runtime_days: 28, runtime_source_main: "DSE", cph_moy_l_h: 3, charge_moy_pct: 50, conso_theorique_l: 1200, conso_partielle_l: null, conso_days: 28,
  p_ge_moy_kw: 10, power_source_main: null, extrapolated_days: 0, cph_status: "COMPLET", sources: { DSE: ev, REDRESSEUR: ev, DAY_DG_ON: ev, COMPTEUR_TERRAIN: ev },
};
const reponse = {
  start: "2026-12-01", end: "2026-12-28", days: 28,
  synthesis: { sites: 440, sites_total: 542, sites_sans_ge: 102, cph_calcules: 400, conso_theorique_complete: 380, rapprochements_calcules: 300, certifies: 250, non_certifies: 50,
    donnees_incompletes: 100, rapprochement_cph_non_calcule: 40, blocages: [{ code: "CPH_PARTIEL", etape: "cph", label: "CPH incomplet", sites: 40 }] },
  meta: { curves_total: 5, mappings_validated: 3, mappings_total: 4, observations_last_import: null, facts_last_sync: null, facts_last_date: "2026-12-28", facts_stale: false, last_sync_failed: false, can_validate: true },
  filters: { countries: ["SN"], zones: ["Thiès"], runtime_sources: ["DSE"], power_sources: [] },
  comparaison: { source: "STOCK_CPH", libelle: "bilan de stock du Contrôle CPH", motif: "période libre" },
  data: [ligne], pagination: { page: 1, limit: 50, total: 440, totalPages: 9, hasPrev: false, hasNext: true },
} as unknown as CphPeriodResponse;

const src = { connected: true, last_data_date: "2026-12-28", last_run_at: null, error: null };
let periode: MockInstance<typeof API.getCphPeriod>;
const rendu = (onActualiser = vi.fn()) => {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <ControleCphSheet sources={{ snowflake: src, enoc: src } as unknown as API.FuelConsommationSources} onActualiser={onActualiser} />
  </QueryClientProvider>);
  return onActualiser;
};

beforeEach(() => {
  periode = vi.spyOn(API, "getCphPeriod").mockResolvedValue(reponse);
  vi.spyOn(API, "getCphFilePlaques").mockResolvedValue({ lignes: [], a_valider: 0, sites_concernes: 0, can_validate: false } as never);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("Contrôle CPH au design des écrans Fuel", () => {
  it("bandeau : titre, sources, actualisation, deux exports et trois aides", async () => {
    const actualiser = rendu();
    await screen.findByText("AAA_0001");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("ESCO SN · Contrôle CPH");
    expect(screen.getByText("Snowflake")).toBeTruthy();
    expect(screen.getByText("ENOC")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Actualis/ }));
    expect(actualiser).toHaveBeenCalledTimes(1);
    const exporte = vi.spyOn(API, "exportCph").mockRejectedValue(new Error("essai"));
    fireEvent.click(screen.getByRole("button", { name: "Exporter le contrôle" }));
    await waitFor(() => expect(exporte.mock.calls[0][0]).toBe("controle"));
    fireEvent.click(await screen.findByRole("button", { name: "Anomalies Fuel" }));
    await waitFor(() => expect(exporte.mock.calls[1]?.[0]).toBe("anomalies"));
    expect((await screen.findByRole("alert")).textContent).toContain("Export impossible");
    for (const aide of [/Pourquoi des sites sans verdict \? \(140\)/, /Préparation des données \(\d\/5\)/, /Comment c'est calculé \?/]) expect(screen.getByRole("button", { name: aide })).toBeTruthy();
  });

  it("indicateurs, verdicts avec leur nombre et filtres envoyés au serveur", async () => {
    rendu();
    await screen.findByText("AAA_0001");
    const cartes = within(screen.getByRole("group", { name: "Indicateurs du contrôle CPH" }));
    for (const x of ["Sites avec GE", "CPH calculé", "Comparés au stock", "Sans verdict"]) expect(cartes.getByText(x)).toBeTruthy();
    const verdicts = within(screen.getByRole("group", { name: "Verdict du rapprochement" }));
    expect(verdicts.getAllByRole("button").map((b) => b.textContent)).toEqual(["Tous440", "Certifiés250", "Non certifiés50", "Données incomplètes100", "CPH non calculé40"]);
    fireEvent.click(verdicts.getByRole("button", { name: /Non certifiés/ }));
    await waitFor(() => expect(periode.mock.calls.at(-1)?.[0]).toMatchObject({ statut: "NON_CERTIFIE", perimetre: "GE", page: 1 }));
    fireEvent.click(screen.getByRole("button", { name: "Filtres" }));
    for (const f of ["Périmètre", "Point bloquant", "Rechercher un site", "Pays", "Zone", "Source des heures de marche", "Source de la puissance", "Calcul du CPH", "Disponibilité runtime", "Statut mapping", "Statut courbe", "Motif CPH"])
      expect(screen.getByLabelText(f)).toBeTruthy();
  });

  it("période personnalisée : les deux dates apparaissent et la période change", async () => {
    rendu();
    await screen.findByText("AAA_0001");
    expect(screen.queryByLabelText("Date de fin")).toBeNull();
    fireEvent.change(screen.getByLabelText("Période"), { target: { value: "libre" } });
    fireEvent.change(screen.getByLabelText("Date de début"), { target: { value: "2020-01-01" } });
    expect(screen.getByRole("alert").textContent).toContain("92 jours");
    fireEvent.change(screen.getByLabelText("Période"), { target: { value: "Mois précédent" } });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByLabelText("Date de début")).toBeNull();
  });

  it("tableau : mêmes colonnes qu'avant dans les deux vues, chaque ligne alignée sur l'en-tête", async () => {
    rendu();
    await screen.findByText("AAA_0001");
    const titres = () => screen.getAllByRole("columnheader").filter((x) => x.getAttribute("scope") === "col").map((x) => x.textContent);
    const aligne = () => {
      const t = screen.getByRole("table"), [groupes, cols] = [...t.querySelectorAll("thead tr")], ligneCorps = t.querySelector("tbody tr")!;
      expect(cols.children.length).toBe(ligneCorps.children.length);
      expect([...groupes.children].reduce((n, c) => n + (c as HTMLTableCellElement).colSpan, 0)).toBe(cols.children.length);
    };
    expect(titres()).toEqual(["Site", "Résultat", "Correspondance / courbe", "Heures GE", "CPH (L/h)", "Conso théorique (L)", "Conso stock (L)", "Écart", "Détail"]);
    aligne();
    fireEvent.click(screen.getByRole("button", { name: "Toutes les colonnes" }));
    expect(titres()).toEqual(["Site", "Dates", "Runtime (h)", "Source runtime", "Puissance (kW)", "Courbe", "CPH (L/h)", "Conso théorique (L)", "Stock initial (L)", "Livraisons (L)",
      "Rajouts / retraits / vols / vidanges (L)", "Stock final (L)", "Conso stock (L)", "Écart (L / %)", "Statut", "Motifs"]);
    aligne();
  });
});
