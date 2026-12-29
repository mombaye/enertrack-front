// Lot 1 (29/12/2026) : après l'import d'un fichier de gardiennage, la carte dit où en est la chaîne comptable du mois ouvert ;
// « Clôtures attendues » ne redemande plus de fichier pour un mois clôturé dans EnerTrack.
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const H = vi.hoisted(() => ({ chaine: {} as Record<string, unknown>, enertrack: undefined as unknown, manquants: [] as string[] }));
vi.mock("@/services/api", () => ({
  api: { get: async (url: string, cfg?: { params?: { source_type?: string } }) => {
    if (url === "/fuel-tracking/sources/") return { data: { genere_le: "2027-01-02T08:00:00Z", alerte_jours: 7, nb_alertes: 0, sources: [], journal: [],
      closing: { mois: { "2026-11": { fichier: "S5.xlsx", recu_le: "2026-12-28T12:00:00Z", id: null }, "2026-12": null }, manquants: H.manquants, enertrack: H.enertrack,
        couverture_enoc: { sites_avec_ge: 10, sites_releve_enoc_recent: 5, pct: 50, seuil_pct: 95, releve_max_j: 30, closing_reference: true, regle: "" } } } };
    return { data: { data: cfg?.params?.source_type === "SCSS" ? [] : [{ id: 1, source_type: "LOLIFORCE", file_name: "Loliforce.xlsx", received_at: "2027-01-05T09:00:00Z",
      status: "ACCEPTED", rows_total: 3, rows_rejected: 0, rows_warning: 0, summary: { chaine_comptable: H.chaine } }] } };
  } },
}));

import { GardiennageCard, chaineText } from "../GardiennageCard";
import { SourcesFuelPanel } from "../SourcesFuelPanel";

const ouvrir = (x: ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{x}</QueryClientProvider>);
const il_y_a = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();

describe("Import de gardiennage : chaîne comptable", () => {
  it("en cours, calculée, non calculée avec son motif, interrompue", () => {
    expect(chaineText({ statut: "EN_COURS", mois: "2026-12", debut: il_y_a(0) })).toBe("Chaîne comptable de décembre : calcul en cours");
    expect(chaineText({ statut: "TERMINE", mois: "2026-12", fin: "2027-01-05T12:42:00Z" })).toMatch(/^Chaîne comptable de décembre : calculée le 05\/01\/2027 à \d{2}:42$/);
    expect(chaineText({ statut: "ECHEC", mois: "2026-12", motif: "relevés de gardien ENOC non lus" })).toBe("Chaîne comptable de décembre : pas recalculée (relevés de gardien ENOC non lus)");
    expect(chaineText({ statut: "INCOMPLET", mois: "2026-12", motif: "x" })).toBe("Chaîne comptable de décembre : calcul incomplet (x)");
    expect(chaineText({ statut: "EN_COURS", mois: "2026-12", debut: il_y_a(3) })).toContain("calcul interrompu");
    expect(chaineText({ statut: "EN_COURS", mois: "2027-04", debut: il_y_a(0) })).toContain("d'avril");
    expect(chaineText(undefined)).toBeNull();
  });

  it("la ligne du fichier importé montre l'avancement", async () => {
    H.chaine = { statut: "EN_ATTENTE", mois: "2026-12", demande_le: il_y_a(0), motif: "un calcul est déjà en cours, nouvel essai dans 5 min" };
    ouvrir(<GardiennageCard />);
    expect(await screen.findByText("Chaîne comptable de décembre : calcul en attente (un calcul est déjà en cours, nouvel essai dans 5 min)")).toBeTruthy();
  });
});

describe("Clôtures attendues", () => {
  it("décembre : calculé dans EnerTrack, jamais « à importer »", async () => {
    H.enertrack = { "2026-12": { statut: "CALCULE", libelle: "calculé dans EnerTrack", envoye_le: null } };
    ouvrir(<SourcesFuelPanel />);
    const t = ((await screen.findByText("Clôtures attendues :")).parentElement!.textContent ?? "");
    expect(t).toContain("novembre 2026 ✓");
    expect(t).toContain("décembre 2026 — calculé dans EnerTrack");
    expect(t).not.toContain("à importer");
  });
});
