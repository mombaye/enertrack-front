import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import MethodeCalculTab from "@/features/estimation/MethodeCalculTab";
import * as apiEst from "@/features/estimation/api";
import type { ControleIndicateurs, EstimationBatch, JustesseMois, NouveauCalcul } from "@/features/estimation/api";
import { SEUILS } from "@/features/estimation/nouveauCalcul";

const lot = { id: 10, year: 2026, month: 10, finished_at: "x", version_algo: "1.1.1" } as EstimationBatch;
const k = (nb: number, part: number | null): ControleIndicateurs => ({ nb_sites: nb, biais: null, ecart_median: null, part_10pct: part });
const mois = (month: number, version: string, nb: number, a: number | null, b: number | null): JustesseMois => ({ year: 2026, month, version_actuelle: version, version_nouvelle: "1.2.1", actuel: k(nb, a), nouveau: k(nb, b) });
const MOIS = [mois(2, "", 1500, .76, .58), mois(9, "1.1.1", 100, .8, .9), mois(10, "1.1.1", 300, .84, .86), mois(11, "1.1.1", 0, null, null)];
const s = (etape_actuelle: string, etape: string | null) => ({ etape_actuelle, etape });
const data = { disponible: true, version: "1.2.1", seuils: { ...SEUILS, histo_ecart: .25 }, sites: [s("2a", "M1"), s("2a", "M2"), s("2b", "F"), s("1", "M1"), s("4", null)] } as unknown as NouveauCalcul;
const rendre = (batch = lot) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MethodeCalculTab batch={batch} /></QueryClientProvider>);
const servir = (d: NouveauCalcul, j: JustesseMois[]) => { vi.spyOn(apiEst, "fetchNouveauCalcul").mockResolvedValue(d); vi.spyOn(apiEst, "fetchJustesse").mockResolvedValue(j); };
const net = (e: HTMLElement) => (e.textContent ?? "").replace(/[\u202f\u00a0]/g, " ");
const region = (name: string) => net(screen.getByRole("region", { name }));

describe("MethodeCalculTab", () => {
  beforeEach(() => { vi.restoreAllMocks(); });

  it("explique les deux calculs avec les seuils du serveur et les sites du mois, puis ce qui change", async () => {
    servir(data, MOIS);
    rendre();
    expect(await screen.findByText(/Version 1.2.1/)).toBeInTheDocument();
    expect(region("Calcul en vigueur")).toContain("écart de plus de 25 %.On prend la moyenne des 3 dernières factures × S, l'effet de la saison.3 sites");
    expect(region("Nouveau calcul")).toContain("On prend la mesure corrigée du compteur le plus régulier.2 sites");
    expect(region("Nouveau calcul")).toContain("Pas de valeur : le site est à revoir.1 site");
    expect(net(screen.getByRole("table", { name: "Ce qui change" }))).toContain("Écarté dès que l'écart dépasse 25 %");
  });

  it("propose le nouveau calcul, chiffré sur les seuls mois calculés avec la version en vigueur", async () => {
    servir(data, MOIS);
    rendre();
    const t = within(await screen.findByRole("table", { name: "Résultats par mois" }));
    const bloc = region("Calcul proposé");
    expect(bloc).toContain("Calcul proposé : le nouveau");
    expect(bloc).toContain("garder le calcul en vigueur pour les sites sans facture");
    expect(bloc).toContain("De septembre 2026 à octobre 2026, 87,0 % des sites tombent à ±10 % de leur facture, contre 83,0 %");      // (90 × 100 + 86 × 300) / 400
    expect(bloc).toContain("En octobre 2026, 2 sites sont dans ce cas.");
    expect(t.getAllByRole("row").slice(1).map(net)).toEqual(["février 2026 *1 50076,0 %58,0 %", "septembre 202610080,0 %90,0 %", "octobre 202630084,0 %86,0 %", "novembre 2026aucunn.d.n.d."]);
  });

  it("ne propose plus le nouveau calcul s'il n'est pas plus juste", async () => {
    servir(data, [mois(10, "1.1.1", 300, .9, .85)]);
    rendre();
    expect(await screen.findByText("Calcul proposé : à revoir")).toBeInTheDocument();
    expect(screen.queryByText("Pourquoi ce choix")).toBeNull();
  });

  it("serveur en panne ou ancien mois : l'explication reste, sans aucun nombre inventé", async () => {
    vi.spyOn(apiEst, "fetchNouveauCalcul").mockRejectedValue(new Error("500"));
    vi.spyOn(apiEst, "fetchJustesse").mockRejectedValue(new Error("500"));
    rendre({ ...lot, version_algo: "" });
    expect(await screen.findByText(/Résultats par mois indisponibles/)).toBeInTheDocument();
    expect(region("Calcul en vigueur")).toContain("à 20 % au plus de la moyenne");
    expect(region("Calcul en vigueur")).not.toMatch(/\d sites?/);
    expect(region("Calcul proposé")).toContain("ne sont pas disponibles pour le chiffrer ici");
  });
});
