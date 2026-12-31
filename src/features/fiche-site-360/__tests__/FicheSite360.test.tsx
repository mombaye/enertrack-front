import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

// Réponses d'API par adresse : base complète, évaluation financière, stock projeté, CPH, tickets.
const base = {
  site_id: "DKR_0028", name: "ALMADIES08", zone: "DAKAR", statut_ge: "GE_FIXE", raccordement_grid: "On grid", contract_number: "3000004471",
  tarif_senelec: "DPP", tension: "BT", puissance_souscrite_kw: 18, porteur_facture: "Aktivco", meter_number: null, nb_cuves: 1, capacite_cuves_l: 1200,
  fuel_sensor: "Oui", fuel_sensor_fiable: null, ge_type: "P22", ge_fabricant: "Perkins", ge_puissance_kva: 22, batterie_ah: null,
  pg_ttc_dernier_mois: null, pg_ttc_moyen_12m: null, pg_mois_complet: null, pg_derniere_facture: null, solarization_date: null, not_yet_solarized: null, pilotage: null,
};
const hist = [
  { period: "2026-10", redevance: "360000", montant_htva: "331000", marge: "29000", marge_statut: "OK" },
  { period: "2026-11", redevance: "360000", montant_htva: "402300", marge: "-42300", marge_statut: "NOK" },
];
vi.mock("@/services/api", () => ({
  api: { get: (url: string, o?: { params?: Record<string, unknown> }) => {
    if (url.includes("/core/base-complete/synthese/")) return Promise.resolve({ data: { total: 2, avec_contrat: 1, avec_cuves: 1, par_statut_ge: { GE_FIXE: 1, SANS_GE: 1 }, zones: ["DAKAR", "THIES"] } });
    if (url.endsWith("/core/base-complete/sites/")) {
      const q = String(o?.params?.search ?? "").toUpperCase();
      const r = [{ ...base, pg_ttc_dernier_mois: 395000, pg_mois_complet: "2026-11" }, { ...base, site_id: "THI_0100", name: "MBOUR02", zone: "THIES", statut_ge: "SANS_GE" }]
        .filter((s) => `${s.site_id} ${s.name}`.includes(q));
      return Promise.resolve({ data: { count: r.length, next: null, previous: null, results: r } });
    }
    if (url.includes("/core/base-complete/sites/DKR_0028/")) return Promise.resolve({ data: base });
    if (url.includes("/financial/evaluations/DKR_0028/detail/")) return Promise.resolve({ data: { period: { year: 2026 }, current: null, history: hist } });
    if (url.includes("/stock/projection/site/DKR_0028/")) return Promise.resolve({ data: { historique: [{ date: "2026-12-20", conso_l: 15, total_l: 0, stock_l: 460 }, { date: "2026-12-21", conso_l: 16, total_l: 600, stock_l: 1044 }], projection: [] } });
    if (url.includes("/esco/ecrans/historique/")) return Promise.resolve({ data: { site_id: "DKR_0028", lignes: [
      { periode: "2026-11", facturee_kwh: 1000, efms_kwh: 950, mesure_source: "ACM", ecart_pct: -5, solaire_kwh: null, solaire_cible_kwh: null, litres_ge: null, cout_kwh: 120, part_solaire_pct: null, certification: null,
        grid_dispo_h_jour: 22.7, grid_coupures: 3, grid_motif: null },
      { periode: "2026-10", facturee_kwh: 900, efms_kwh: null, mesure_source: null, mesure_motif: "Index revenu en arrière", ecart_pct: null, solaire_kwh: null, solaire_cible_kwh: null, litres_ge: null, cout_kwh: 120,
        part_solaire_pct: null, certification: null, grid_dispo_h_jour: null, grid_coupures: null, grid_motif: "Aucun jour mesuré : compteur muet.",
        solaire_motif: "Supervision solaire absente 29 jours dans le mois" }] } });
    if (url.includes("/cph/sites/DKR_0028/")) return Promise.reject(new Error("pas de CPH"));
    if (url.includes("/esco/tickets/")) return Promise.resolve({ data: { count: 1, page: 1, pages: 1, roles: [], sources: [], results: [
      { id: 1, reference: "TK-1", site_code: "DKR_0028", probleme: "Marge GRID négative.", montant_en_jeu: 42300, statut: "OUVERT", statut_libelle: "Ouvert", en_retard: false, echeance: null }] } });
    return Promise.reject(new Error(`inattendu : ${url}`));
  } },
}));

import FicheSite360 from "../FicheSite360";

const afficher = (siteId: string | null, onChoisir: (id: string) => void = () => {}, onListe?: () => void) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter><FicheSite360 siteId={siteId} onChoisir={onChoisir} onListe={onListe} /></MemoryRouter>
  </QueryClientProvider>,
);

const proposes = () => within(screen.getByRole("listbox", { name: "Sites proposés" })).queryAllByRole("option").length;

describe("Fiche site 360", () => {
  it("sans site : la base des sites est déjà affichée et une ligne ouvre la fiche", async () => {
    const choisir = vi.fn();
    afficher(null, choisir);
    expect(await screen.findByText("MBOUR02")).toBeTruthy();
    expect(screen.getByText(/395.000 F/)).toBeTruthy();
    expect(screen.getAllByText("n.d.").length).toBeGreaterThan(0);            // facture absente : n.d., jamais 0
    expect(screen.queryByText("0 F")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "THI_0100" }));
    expect(choisir).toHaveBeenCalledWith("THI_0100");
  });

  it("la recherche propose les sites, par nom comme par identifiant", async () => {
    const choisir = vi.fn();
    afficher(null, choisir);
    fireEvent.change(screen.getByRole("combobox", { name: "Site à afficher" }), { target: { value: "mbour" } });
    const option = await screen.findByRole("option", { name: /THI_0100/ });
    expect(proposes()).toBe(1);
    fireEvent.mouseDown(option);
    expect(choisir).toHaveBeenCalledWith("THI_0100");
  });

  it("clavier : flèche puis Entrée ; un nom tapé puis Entrée ouvre le site trouvé", async () => {
    const choisir = vi.fn();
    afficher(null, choisir);
    const champ = screen.getByRole("combobox", { name: "Site à afficher" });
    fireEvent.change(champ, { target: { value: "_0" } });
    await waitFor(() => expect(proposes()).toBe(2));
    fireEvent.keyDown(champ, { key: "ArrowDown" }); fireEvent.keyDown(champ, { key: "ArrowDown" });
    fireEvent.submit(champ.closest("form")!);
    expect(choisir).toHaveBeenLastCalledWith("THI_0100");
    fireEvent.change(champ, { target: { value: "almadies" } });
    fireEvent.submit(champ.closest("form")!);
    await waitFor(() => expect(choisir).toHaveBeenLastCalledWith("DKR_0028"));
  });

  it("recherche sans résultat : un message, aucune fiche ouverte", async () => {
    const choisir = vi.fn();
    afficher(null, choisir);
    const champ = screen.getByRole("combobox", { name: "Site à afficher" });
    fireEvent.change(champ, { target: { value: "ZZZ" } });
    fireEvent.submit(champ.closest("form")!);
    expect(await screen.findByText(/Aucun site ne correspond à « ZZZ »/)).toBeTruthy();
    expect(choisir).not.toHaveBeenCalled();
  });

  it("depuis une fiche, « Tous les sites » ramène à la liste", async () => {
    const liste = vi.fn();
    afficher("DKR_0028", () => {}, liste);
    fireEvent.click(screen.getByRole("button", { name: /Tous les sites/ }));
    expect(liste).toHaveBeenCalled();
  });

  it("marge GRID = redevance − Sénélec HT, carburant à part, O&M non disponible, CPH absent non converti en 0", async () => {
    afficher("DKR_0028");
    expect(await screen.findByText("-13 300 F")).toBeTruthy();                // 720 000 − 733 300
    expect(screen.getByText("1 / 2")).toBeTruthy();                           // mois en marge négative
    expect(await screen.findByText("31 L")).toBeTruthy();                     // conso 30 j
    expect(screen.getByText(/Pas de redevance carburant en FCFA/)).toBeTruthy();
    await waitFor(() => expect(screen.getByText("CPH non calculé sur la période.")).toBeTruthy());
    expect(await screen.findByText("Marge GRID négative.")).toBeTruthy();
  });

  it("historique : mesure et réseau lus sur Snowflake, absence dite avec son motif", async () => {
    afficher("DKR_0028");
    expect(await screen.findByText("Mesuré Snowflake (kWh)")).toBeTruthy();
    expect(screen.queryByText(/eFMS/)).toBeNull();
    expect(screen.getByText("950 · ACM")).toBeTruthy();
    expect(screen.getByText("22,7 h/jour")).toBeTruthy();
    expect(screen.getByText(/3 coupures/)).toBeTruthy();
    expect(screen.getAllByTitle("Aucun jour mesuré : compteur muet.").map((x) => x.textContent)).toEqual(["n.d.", "n.d."]);
    expect(screen.getByTitle("Index revenu en arrière").textContent).toBe("n.d.");
    expect(screen.getByTitle(/Supervision solaire absente 29 jours/).textContent).toBe("n.d. / n.d.");
  });

  it("le focus Fuel retire le GRID et les tickets GRID", async () => {
    afficher("DKR_0028");
    await screen.findByText("-13 300 F");
    fireEvent.click(screen.getByRole("radio", { name: /Fuel/ }));
    await waitFor(() => expect(screen.queryByText("-13 300 F")).toBeNull());
    expect(screen.getByText(/Aucun ticket carburant/)).toBeTruthy();
    expect(screen.getByText("Fuel · Groupe électrogène et carburant")).toBeTruthy();
  });
});
