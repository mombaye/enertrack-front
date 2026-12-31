import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { rep, post, compte } = vi.hoisted(() => ({ rep: {} as Record<string, unknown>, post: vi.fn(), compte: { user: null as null | Record<string, string> } }));
vi.mock("@/services/api", () => ({ api: {
  get: (url: string) => { const k = Object.keys(rep).find((x) => url.includes(x)); return k ? Promise.resolve({ data: rep[k] }) : Promise.reject(new Error(url)); },
  post: (...a: unknown[]) => post(...a),
} }));
vi.mock("@/auth/AuthContext", () => ({ useAuth: () => compte }));

import { ControlesPaiements, SyntheseConso, SynthesePenalites } from "../PanneauxGrid";
import { OuvrirTicket } from "../OuvrirTicket";

const afficher = (x: ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter>{x}</MemoryRouter></QueryClientProvider>);

beforeEach(() => { compte.user = { role: "admin", role_esco: "" }; post.mockReset(); Object.keys(rep).forEach((k) => delete rep[k]); });

describe("Panneaux GRID de la maquette", () => {
  it("paiements : un contrôle sans donnée reste « n.d. »", async () => {
    rep["/ecrans/paiements/"] = { plus_anciennes: [], controles: [{ cle: "payees", libelle: "Payées", nb: null, detail: "", etat: "ND" }, { cle: "x", libelle: "Annulées", nb: 0, detail: "", etat: "OK" }] };
    afficher(<ControlesPaiements onOpenSite={() => {}} />);
    expect(await screen.findByText("n.d.")).toBeTruthy();
    expect(screen.getByText("Conforme")).toBeTruthy();
    expect(screen.getByText("Aucune facture impayée ou sans statut.")).toBeTruthy();
  });

  it("conso : mesure absente affichée n.d., lot non lancé, exception avec sa piste", async () => {
    rep["/ecrans/conso/"] = { periodes: ["2026-11"], periode: "2026-11", tolerance_pct: 10, nb_exceptions: 1,
      lots: [{ periode: "2026-11", statut: null, libelle: "Non lancé", total: null, non_calculables: null, termine_le: null }],
      kpis: { nb_sites: 1, facturee_kwh: 1000, nb_facturee: 1, efms_kwh: null, nb_efms: 0, solaire_kwh: null, nb_solaire: 0, solaire_cible_kwh: null, hors_target: 1, au_dessus: 1, evalues_target: 1, sans_target: 0, sans_target_pct: 0 },
      exceptions: [{ site_id: "DKR_0001", site_name: "A", zone: "DKR", facturee_kwh: 1000, efms_kwh: null, ecart_efms_pct: null, solaire_kwh: null, solaire_cible_kwh: null, target_kwh: 620, ecart_target_pct: 61.3, diagnostic: "Pas de mesure Snowflake" }] };
    afficher(<SyntheseConso />);
    expect(await screen.findByText("Pas de mesure Snowflake")).toBeTruthy();
    expect(screen.getByText("Non lancé")).toBeTruthy();
    expect(screen.getAllByText("n.d.").length).toBeGreaterThan(1);
  });

  it("pénalités indisponibles : la raison est dite", async () => {
    rep["/ecrans/penalites/"] = { disponible: false, raison: "Aucune facture répartie par mois.", opportunites: null };
    afficher(<SynthesePenalites />);
    expect(await screen.findByText(/Aucune facture répartie par mois/)).toBeTruthy();
  });

  it("ouvrir un ticket : prérempli, envoyé à l'API, refus affiché", async () => {
    post.mockRejectedValueOnce({ response: { data: { detail: "Site inconnu dans Gestion des sites." } } });
    post.mockResolvedValueOnce({ data: { reference: "TK-9", site_code: "DKR_0001", responsable_role_libelle: "NRJ Desk" } });
    afficher(<OuvrirTicket pre={{ source: "NON_PARVENUE", site_code: "DKR_0001", probleme: "Facture absente", montant: 1200.4 }} />);
    fireEvent.click(screen.getByRole("button", { name: "Ouvrir un ticket" }));
    fireEvent.click(screen.getByRole("button", { name: "Ouvrir le ticket" }));
    expect(await screen.findByText("Site inconnu dans Gestion des sites.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ouvrir le ticket" }));
    expect(await screen.findByText("TK-9")).toBeTruthy();
    await waitFor(() => expect(post.mock.calls[1][1]).toMatchObject({ source: "NON_PARVENUE", site_code: "DKR_0001", montant_en_jeu: "1200" }));
  });

  it("un compte en lecture seule n'a pas le bouton", () => {
    compte.user = { role: "analyst", role_esco: "DIRECTION" };
    afficher(<OuvrirTicket />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
