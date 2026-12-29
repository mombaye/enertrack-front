// La vraie page Suivi Carburant : un mois choisi dans un onglet est demandé tel quel par les autres onglets.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as API from "@/services/fuelTracking";
import * as VAL from "@/services/fuelValidation";
import FuelTrackingPage from "@/features/fuel-tracking/FuelTrackingPage";
import { moisEntier } from "@/features/fuel-tracking/periodePartagee";

const NOV = moisEntier("2026-11"), DEC = moisEntier("2026-12");
const ligne = (p: { debut: string; fin: string }, en_cours = false) => ({ ...p, libelle: "", sites: 0, calculables: 0, certifiables: 0, en_cours });
const jamais = () => new Promise<never>(() => {});   // seule la demande compte, pas la réponse
const ONGLETS = ["dashboard", "consommations", "controle-cph", "commandes", "validation-conso"];

beforeEach(() => {
  sessionStorage.clear();
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("scrollTo", vi.fn());
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 29) });
  for (const [k, v] of Object.entries(API)) if (typeof v === "function" && k.startsWith("get")) vi.spyOn(API, k as "getConsommations").mockImplementation(jamais);
  vi.spyOn(VAL, "getValidationRuns").mockImplementation(jamais);
  vi.spyOn(API, "getConsommationsPeriodes").mockResolvedValue({ periodes: [ligne(DEC, true), ligne(NOV)], defaut: DEC });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

const ouvrir = (onglet: string) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[`/modules/suivi-carburant/${onglet}`]}>
      {ONGLETS.map((o) => <Link key={o} to={`/modules/suivi-carburant/${o}`}>{`aller ${o}`}</Link>)}
      <Routes><Route path="/modules/suivi-carburant/:tab" element={<FuelTrackingPage />} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>);
const aller = (o: string) => fireEvent.click(screen.getByText(`aller ${o}`));
const dernier = (f: unknown) => vi.mocked(f as () => unknown).mock.calls.at(-1) as unknown[] | undefined;

it("sans choix : décembre (en cours) partout", async () => {
  ouvrir("controle-cph");
  await waitFor(() => expect(dernier(API.getCphPeriod)?.[0]).toMatchObject({ start: DEC.debut, end: DEC.fin }));
  aller("commandes");
  await waitFor(() => expect(dernier(API.getCommandeCycle)?.[0]).toMatchObject({ mois: "2026-12" }));
  aller("validation-conso");
  await waitFor(() => expect(dernier(VAL.getValidationRuns)?.[0]).toBe("2026-12"));
});

it("novembre choisi dans Contrôle CPH : gardé dans Suivi Conso, Dashboard, Commande et Validation, et inversement", async () => {
  ouvrir("controle-cph");
  await waitFor(() => expect(API.getCphPeriod).toHaveBeenCalled());
  fireEvent.change(screen.getByLabelText("Période"), { target: { value: "Mois précédent" } });
  await waitFor(() => expect(dernier(API.getCphPeriod)?.[0]).toMatchObject({ start: NOV.debut, end: NOV.fin }));
  aller("consommations");
  await waitFor(() => expect(dernier(API.getConsommations)?.[0]).toMatchObject({ date_debut: NOV.debut, date_fin: NOV.fin }));
  vi.mocked(API.getConsommations).mockClear();
  aller("dashboard");
  await waitFor(() => expect(dernier(API.getConsommations)?.[0]).toMatchObject({ date_debut: NOV.debut, date_fin: NOV.fin }));
  aller("commandes");
  await waitFor(() => expect(dernier(API.getCommandeCycle)?.[0]).toMatchObject({ mois: "2026-11" }));
  aller("validation-conso");
  await waitFor(() => expect(dernier(VAL.getValidationRuns)?.[0]).toBe("2026-11"));
  fireEvent.change(screen.getByLabelText("Mois validé"), { target: { value: "2026-12" } });
  aller("controle-cph");
  expect((await screen.findByLabelText<HTMLSelectElement>("Période")).value).toBe("Décembre 2026 (en cours)");
});
