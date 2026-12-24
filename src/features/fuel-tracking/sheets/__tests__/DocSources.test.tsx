import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const s = (cle: string, mode: "Automatique" | "Fichier", statut: string) =>
  ({ cle, libelle: cle, mode, frequence: mode === "Automatique" ? "toutes les 5 min" : "mensuel", derniere_mise_a_jour: statut === "JAMAIS" ? null : "2026-12-24T10:00:00Z",
     age_jours: 0, statut, alerte: statut !== "A_JOUR", detail: null });
vi.mock("@/services/fuelTracking", () => ({
  getSourcesFuel: vi.fn(async () => ({
    genere_le: "2026-12-24T10:00:00Z", alerte_jours: 7, nb_alertes: 1, journal: [],
    sources: [s("fuel_enoc", "Automatique", "A_JOUR"), s("fuel_conso", "Automatique", "A_JOUR"), s("fuel_stock", "Automatique", "A_JOUR"),
      s("fuel_daily_facts", "Automatique", "EN_RETARD"), s("TARGET_FUEL", "Fichier", "JAMAIS"), s("CLOSING", "Fichier", "A_JOUR")],
    closing: { mois: {}, manquants: [], couverture_enoc: { sites_avec_ge: 10, sites_releve_enoc_recent: 10, pct: 100, seuil_pct: 95, releve_max_j: 30, closing_reference: false, regle: "" } },
  })),
}));

import { DocSources } from "../DocSources";

describe("Documentation — chaîne des données", () => {
  it("dérive les états des sources réelles, sans déclarer à jour ce qui ne l'est pas", async () => {
    render(<QueryClientProvider client={new QueryClient()}><DocSources /></QueryClientProvider>);
    expect(await screen.findByText("QUI ALIMENTE QUOI")).toBeTruthy();
    expect(screen.getByText(/3 \/ 4 synchros à jour/)).toBeTruthy();
    expect(screen.getByText("Targets fuel").parentElement?.textContent).toContain("INACTIF");     // jamais reçu
    expect(screen.getByText("Conso théorique (heures GE × CPH)").parentElement?.textContent).toContain("EN ERREUR");  // daily facts en retard
    expect(screen.getByText("Livraisons, ponctions, vols").parentElement?.textContent).toContain("OK");
    expect(screen.getByRole("button", { name: /ENOC \(MongoDB\)/ }).textContent).toContain("À jour");
  });
});
