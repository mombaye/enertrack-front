// Commande Fuel (audit du 29/12/2026) : une quantité refusée n'est pas enregistrée, l'écran garde la saisie, montre le motif et demande la
// justification ; la source « clôture » et le motif d'une validation Ops à refaire s'affichent.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import * as API from "@/services/fuelTracking";
import type { CommandeCycle, CommandeLigne } from "@/services/fuelTracking";
import { CommandeCycleSection } from "../CommandeCycleSection";

const ligne = {
  id: 7, site_id: "AAA_0001", site_name: "Site A", statut_ge: "GE_FIXE", typologie: "Outdoor", statut_calcul: "CALCULE", statut_calcul_libelle: "Besoin calculé",
  motif_calcul: null, conso_jour_l: 20, mois_certifies: 2, jours_couverts: 91, stock_actuel_l: 500, date_stock: "2026-11-28", controles: [], justification: null,
  bloquant: false, quantite_validee_l: 400, besoin_l: 400, mois_ref: "2026-11", ecart_pct: null, ticket: false, plafonne_cuve: false, voie: "CARTE",
  source_conso: "CLOTURE", source_conso_libelle: "clôture de novembre 2026 reçue par la Finance", source_stock: "CALCUL", source_stock_libelle: "calcul EnerTrack",
} as unknown as CommandeLigne;
const cycle = (mois: string): CommandeCycle => ({
  mois, mois_disponibles: [], existe: true, gelee: false, droits: { calculer: true, valider: true, geler: true, cloturer: true },
  etapes: [{ etape: "VALIDATION_OPS", libelle: "2. Validation Ops", statut: "A_FAIRE", par: "fm", le: "2026-12-29T10:00:00Z", note: "à refaire : besoin recalculé après la validation" }],
  parametres_defaut: {}, a_valider: [], controles_libelles: {}, calcul: null, total: 1, lignes: [ligne], page: 1, limit: 50,
  controles_typologie: [{ typologie: "Outdoor", quantite_l: 400, m1_l: 100, ecart_pct: 300, justification: null }],
  kpis: { sites: 1, par_statut: { CALCULE: 1 }, par_controle: {}, bloquants: 0, besoin_total_l: 400, ref_ops_total_l: 0, quantite_validee_total_l: 400,
    bouclage_l: 0, livre_total_l: null, tickets_rapprochement: 0, bascule: { ecart_pct: null, sites_compares: 0, seuil_pct: 10, mois_requis: 2, conforme: null } },
});
const refus = (data: object) => Object.assign(new Error("400"), { response: { status: 400, data } });
const monter = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter><CommandeCycleSection /></MemoryRouter>
  </QueryClientProvider>);

describe("Commande Fuel : refus et source", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(API, "getCommandeCycle").mockImplementation(async (p) => cycle(p.mois!));
  });

  it("garde la quantité refusée à l'écran et ouvre la justification", async () => {
    const saisir = vi.spyOn(API, "saisirCommandeLigne").mockRejectedValueOnce(refus({
      detail: "Justification obligatoire : Écart de plus de 20 %", controles: [{ code: "ECART_20", libelle: "Écart de plus de 20 %", detail: "" }] })).mockResolvedValue({});
    monter();
    fireEvent.click(await screen.findByRole("button", { name: /Détail par site/ }));
    const q = await screen.findByLabelText("Quantité pour AAA_0001") as HTMLInputElement;
    expect(screen.queryByLabelText("Justification pour AAA_0001")).toBeNull();
    fireEvent.change(q, { target: { value: "5000" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByText(/Non enregistré. Justification obligatoire/)).toBeTruthy();
    expect((screen.getByLabelText("Quantité pour AAA_0001") as HTMLInputElement).value).toBe("5000");
    fireEvent.change(screen.getByLabelText("Justification pour AAA_0001"), { target: { value: "nouveau GE" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(saisir).toHaveBeenLastCalledWith(7, { quantite_l: "5000", justification: "nouveau GE" }));
  });

  it("commande calculée avant la clôture : le dit ; la source n'est citée que si elle sert", async () => {
    vi.spyOn(API, "getCommandeCycle").mockImplementation(async (p) => ({ ...cycle(p.mois!), recalcul_requis: "commande calculée avant la prise en compte de la clôture de novembre 2026", cloture_reference: null }));
    monter();
    expect(await screen.findByText(/Quantités à refaire : commande calculée avant la prise en compte de la clôture/)).toBeTruthy();
    expect(screen.queryByText(/Conso et stock du mois de référence/)).toBeNull();
  });

  it("montre la source clôture de la conso", async () => {
    monter();
    fireEvent.click(await screen.findByRole("button", { name: /Détail par site/ }));
    expect(await screen.findByText(/Nov 2026 · clôture/)).toBeTruthy();
    expect(screen.getByTitle("Source : clôture de novembre 2026 reçue par la Finance")).toBeTruthy();
    expect(screen.queryByText(/28\/11\/2026 · clôture/)).toBeNull();
  });

  it("dit pourquoi la validation Ops est à refaire et garde la justification après un refus", async () => {
    vi.spyOn(API, "validerOpsCommande").mockRejectedValue(refus({ detail: "Validation Ops bloquée : 1 site(s) et 0 typologie(s) sans justification." }));
    monter();
    fireEvent.click(await screen.findByRole("button", { name: /Cycle & actions/ }));
    expect(await screen.findByText(/à refaire : besoin recalculé après la validation/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Justification typologie Outdoor"), { target: { value: "sites ajoutés" } });
    fireEvent.click(screen.getByRole("button", { name: "Valider (Ops)" }));
    expect(await screen.findByText(/Validation Ops bloquée/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Détail par site/ }));
    fireEvent.click(screen.getByRole("button", { name: /Cycle & actions/ }));
    expect((await screen.findByLabelText("Justification typologie Outdoor") as HTMLInputElement).value).toBe("sites ajoutés");
  });
});
