// Documentation : version et seuils lus dans le calcul (GET /sources/), jamais écrits en dur ; « non disponible » si l'API manque.
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DocumentationSheet } from "../DocumentationSheet";
import * as api from "@/services/fuelTracking";

vi.mock("../DocSources", async (orig) => ({ ...(await orig<typeof import("../DocSources")>()), DocSources: () => null }));
const page = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><DocumentationSheet /></QueryClientProvider>);

describe("DocumentationSheet", () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it("affiche la version, l'ordre des sources et les seuils du moteur", async () => {
    vi.spyOn(api, "getSourcesFuel").mockResolvedValue({ regles: { version: "Addendum v1.2.1, corrections du 28/12/2026", mois_cloture_importe: "2026-11",
      moteur_depuis: "2026-12", ordre_sources: [{ code: "GARDIENNAGE", libelle: "Gardiennage" }, { code: "RELEVE_ENOC", libelle: "Relevé ENOC" }],
      fenetre_avant_j: 15, fenetre_apres_j: 5, seuil_fixe_l: 50, seuil_pct: 5, ticket_valide_age_max_j: 15, ticket_tolerance_l: 10,
      ticket_tolerance_pct: 5, commentaire_regularisation_l: 50, alerte_periode_ouverte_j: 45 } } as unknown as api.SourcesFuel);
    page();
    expect(await screen.findByText(/Règles en vigueur : Addendum v1.2.1/)).toBeTruthy();
    expect(screen.getByText("1. Gardiennage · 2. Relevé ENOC")).toBeTruthy();
    expect(screen.queryByText(/bilan-v3-mvp/)).toBeNull();
  });

  it("dit qui a décidé le seuil, et celui déjà enregistré pour le mois suivant", async () => {
    const regles = { version: "v", mois_cloture_importe: "2026-11", moteur_depuis: "2026-12", ordre_sources: [], fenetre_avant_j: 15, fenetre_apres_j: 5, seuil_fixe_l: 50,
      seuil_pct: 5, seuil_formule: "max(50 L ; 5 %)", regle_version: "R1", regle_du: "2026-10-01", regle_auteur: "Energy Desk", ticket_valide_age_max_j: 15, ticket_tolerance_l: 10,
      ticket_tolerance_pct: 5, commentaire_regularisation_l: 50, alerte_periode_ouverte_j: 45, regle_suivante: { version: "R2", du: "2027-01-01", formule: "50 L + 10 %", auteur: "Fuel Manager" } };
    vi.spyOn(api, "getSourcesFuel").mockResolvedValue({ regles } as unknown as api.SourcesFuel);
    page();
    expect(await screen.findByText("Écart d'au plus max(50 L ; 5 % de la théorique) (règle R1, en vigueur le 01/10/2026, décidée par Energy Desk)")).toBeTruthy();
    expect(screen.getByText("À partir du 01/01/2027 : écart d'au plus 50 L + 10 % de la théorique (règle R2, décidée par Fuel Manager)")).toBeTruthy();
    cleanup();
    vi.spyOn(api, "getSourcesFuel").mockResolvedValue({ regles: { ...regles, regle_suivante: null } } as unknown as api.SourcesFuel);
    page();
    await screen.findByText(/décidée par Energy Desk/);
    expect(screen.queryByText("Certification, à venir")).toBeNull();
  });

  it("dit que les règles ne sont pas disponibles", async () => {
    vi.spyOn(api, "getSourcesFuel").mockRejectedValue(new Error("hors ligne"));
    page();
    expect(await screen.findByText(/non disponibles \(API/)).toBeTruthy();
  });
});
