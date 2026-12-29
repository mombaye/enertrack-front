// Commande Fuel (29/12/2026) : novembre, décembre ou un mois à venir se calcule depuis l'écran, y compris en tâche de fond.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import * as API from "@/services/fuelTracking";
import type { CommandeCycle } from "@/services/fuelTracking";
import { CommandeCycleSection } from "../CommandeCycleSection";

const base = (mois: string): CommandeCycle => ({
  mois, mois_disponibles: [], existe: false, etapes: [], droits: { calculer: true, valider: true, geler: true, cloturer: true },
  parametres_defaut: {}, a_valider: [], controles_libelles: {}, calcul: null,
});
const calcule = (mois: string): CommandeCycle => ({
  ...base(mois), existe: true, gelee: false, calcule_le: "2026-12-29T10:00:00Z", calcule_par: "fm",
  parametres: { retroactif: true, date_calcul: "2026-11-25" } as unknown as Record<string, number>,
  kpis: { sites: 530, sites_commandes: 242, eydon_total_l: 35000, carte_total_l: 71600, par_statut: { CALCULE: 530 }, par_controle: {}, bloquants: 0,
    besoin_total_l: 106600, ref_ops_total_l: 0, quantite_validee_total_l: 106600, bouclage_l: 0, livre_total_l: null, tickets_rapprochement: 0,
    sans_marge_total_l: 69200, non_livre_total_l: 45470, stock_debut_total_l: 273550, stock_final_total_l: 270000, plafonnes_cuve: 0,
    bascule: { ecart_pct: null, sites_compares: 0, seuil_pct: 10, mois_requis: 2, conforme: null } },
});
const monter = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter><CommandeCycleSection /></MemoryRouter>
  </QueryClientProvider>);

describe("Commande Fuel", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("propose le calcul du mois choisi et l'affiche une fois fait", async () => {
    let fait = false;
    vi.spyOn(API, "getCommandeCycle").mockImplementation(async (p) => (fait ? calcule(p.mois!) : base(p.mois!)));
    const calc = vi.spyOn(API, "calculerCommandeCycle").mockImplementation(async (m) => { fait = true; return { mois: m, lignes: 530 }; });
    monter();
    fireEvent.change(await screen.findByLabelText("Mois de la commande"), { target: { value: "2026-11" } });
    fireEvent.click(await screen.findByRole("button", { name: /Calculer la commande de Nov 2026/ }));
    await waitFor(() => expect(calc).toHaveBeenCalledWith("2026-11"));
    expect(await screen.findByText(/commande arrêtée au 25\/11\/2026/)).toBeTruthy();
    expect(screen.getByText("242 à commander")).toBeTruthy();
    expect(screen.getByText(/carte TOTAL 71\s600 L/)).toBeTruthy();
  });

  it("suit un calcul en tâche de fond et montre son motif d'arrêt", async () => {
    const etat = vi.spyOn(API, "getCommandeCycle").mockImplementation(async (p) => ({ ...base(p.mois!), calcul: { statut: "EN_COURS", detail: "" } }));
    const vue = monter();
    expect(await screen.findByText(/Calcul en cours : les mois de référence sont relus/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Calculer la commande/ })).toBeNull();   // pas de second lancement
    vue.unmount();
    etat.mockImplementation(async (p) => ({ ...base(p.mois!), calcul: { statut: "ERREUR", detail: "bilan de 2026-10 illisible" } }));
    monter();
    expect(await screen.findByText(/Calcul arrêté : bilan de 2026-10 illisible/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Calculer la commande/ })).toBeTruthy();
  });
});
