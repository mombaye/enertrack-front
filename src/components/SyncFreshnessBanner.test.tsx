import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

const get = vi.fn();
vi.mock("@/services/api", () => ({ api: { get: (...a: unknown[]) => get(...a) } }));

import SyncFreshnessBanner, { ageLabel, type SyncSource } from "./SyncFreshnessBanner";

const src = (o: Partial<SyncSource>): SyncSource => ({
  cle: "fuel_enoc", libelle: "Mouvements ENOC", planification: "toutes les 5 min", etat: "A_JOUR",
  dernier_succes: "2026-12-14T10:00:00Z", age_minutes: 4, age_max_minutes: 60, derniere_execution: null, ...o,
});
const show = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><SyncFreshnessBanner /></QueryClientProvider>,
);

describe("SyncFreshnessBanner", () => {
  it("tout à jour : une ligne, détail replié", async () => {
    get.mockResolvedValueOnce({ data: { genere_le: "", tout_a_jour: true, nb_en_alerte: 0, sources: [src({})] } });
    show();
    expect(await screen.findByText(/Données à jour/)).toBeTruthy();
    expect(screen.queryByText("Mouvements ENOC")).toBeNull();
  });

  it("retard : détail ouvert, erreur affichée, jamais synchronisé = —", async () => {
    get.mockResolvedValueOnce({ data: { genere_le: "", tout_a_jour: false, nb_en_alerte: 2, sources: [
      src({ etat: "EN_RETARD", age_minutes: 600, derniere_execution: { statut: "FAILED", debut: "", fin: null, erreur: "Snowflake injoignable" } }),
      src({ cle: "fuel_stock", libelle: "Stock carburant", etat: "JAMAIS", age_minutes: null, dernier_succes: null }),
    ] } });
    show();
    expect(await screen.findByText(/2 synchronisations sur 2 hors délai/)).toBeTruthy();
    expect(screen.getByText(/Snowflake injoignable/)).toBeTruthy();
    expect(screen.getByText("Jamais synchronisé")).toBeTruthy();
    expect(screen.getByText("il y a 10 h 00")).toBeTruthy();
  });

  it("serveur muet : état indisponible, pas de faux « à jour »", async () => {
    get.mockRejectedValueOnce(new Error("réseau"));
    show();
    expect((await screen.findByRole("alert")).textContent).toMatch(/indisponible/);
  });

  it("âge lisible", () => {
    expect(ageLabel(null)).toBe("—");
    expect(ageLabel(0)).toBe("il y a 0 min");
    expect(ageLabel(4000)).toBe("il y a 2 j");
  });
});
