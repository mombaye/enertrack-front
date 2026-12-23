import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { statutSource, type SourceLigne } from "../SourcesPage";

const base: SourceLigne = { cle: "x", libelle: "X", mode: "Fichier", frequence: "Mensuelle", etat: "A_JOUR", derniere_date: null,
  age_jours: null, periode: null, detail: null, en_echec: false };
const page = {
  nb_a_jour: 1, nb_en_retard: 1, nb_bloquees: 1, nb_jamais: 1,
  sources: [
    { ...base, cle: "fuel_enoc", libelle: "Mouvements ENOC", mode: "Connecteur", derniere_date: "2026-12-23T07:00:00Z", age_jours: 0 },
    { ...base, cle: "closing_carburant", libelle: "Closing carburant", etat: "EN_RETARD", age_jours: 47 },
    { ...base, cle: "estimation", libelle: "Estimation des factures", mode: "Calcul", etat: "EN_RETARD", en_echec: true },
    { ...base, cle: "pilotage_tarifs", libelle: "Pilotage GRID · Changements de tarif", etat: "JAMAIS" },
  ],
  dernier_import_carburant: { date: "2026-12-20T10:00:00Z", source: "Carburant · CLOSING", fichier: "closing.xlsx", statut: "ACCEPTED",
    statut_libelle: "Accepté", lignes_acceptees: 3332, lignes_rejetees: 45, detail: null, par: "Fuel Manager" },
  journal: [] as unknown[],
};
page.journal = [page.dernier_import_carburant];

vi.mock("@/services/api", () => ({ api: { get: () => Promise.resolve({ data: page }) } }));

describe("Sources & synchronisation", () => {
  it("statut : jamais « À jour » sans trace, « Bloquée » si échec", () => {
    expect(statutSource({ ...base, etat: "JAMAIS" }).libelle).toBe("Jamais reçue");
    expect(statutSource({ ...base, etat: "EN_RETARD", en_echec: true }).libelle).toBe("Bloquée");
    expect(statutSource({ ...base, etat: "EN_RETARD" }).libelle).toBe("En retard");
    expect(statutSource(base).libelle).toBe("À jour");
  });

  it("affiche les sources, les indicateurs et le journal", async () => {
    const { default: SourcesPage } = await import("../SourcesPage");
    render(<QueryClientProvider client={new QueryClient()}><SourcesPage /></QueryClientProvider>);
    expect(await screen.findByText("Mouvements ENOC")).toBeTruthy();
    expect(screen.getByText("1 / 4")).toBeTruthy();
    expect(screen.getByText("Bloquée")).toBeTruthy();
    expect(screen.getByText("Jamais reçue")).toBeTruthy();
    expect(screen.getAllByText("45").length).toBeGreaterThan(0);
    expect(screen.getByText("Carburant · CLOSING")).toBeTruthy();
  });
});
