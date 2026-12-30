import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import NouveauCalculTab from "./NouveauCalculTab";
import * as apiEst from "./api";
import type { ControleIndicateurs, EstimationBatch, NouveauCalcul, NouveauCalculSite, SiteNouveauCalcul } from "./api";

const lot = { id: 10, year: 2026, month: 10, finished_at: "x" } as EstimationBatch;
const k = (nb: number, part: number | null): ControleIndicateurs => ({ nb_sites: nb, biais: part && 0.01, ecart_median: part && 0.02, part_10pct: part });
const vide = { mesure: null, k: null, n: 0, ecart: null, corrigee: null };
const facture = { kwh: 3000, numero: "F9", fin: "2026-09-30", nb: 3, ecart: 0.01, recente: true };
const m1: NouveauCalculSite = { version: "1.2", kwh: 3300, etape: "M1", score: 90, motif: null, montant: 500000, acm_reculs: null, facture,
  compteurs: { grid: { mesure: 2200, k: 1.5, n: 3, ecart: 0.01, corrigee: 3300 }, acm: vide } };
const nc: NouveauCalculSite = { ...m1, kwh: null, etape: null, score: null, motif: "SANS_FACTURE", montant: null, facture: null, acm_reculs: 2, compteurs: { grid: vide, acm: vide } };
const site = (id: string, detail: NouveauCalculSite, x: Partial<SiteNouveauCalcul> = {}): SiteNouveauCalcul => ({ site_id: id, site_name: `Site ${id}`, etape_actuelle: "2a", actuel_kwh: 3000,
  nouveau_kwh: detail.kwh, etape: detail.etape, score: detail.score, ecart: detail.kwh ? 0.1001 : null, facture_kwh: 3350, ecart_actuel: -0.1045, ecart_nouveau: -0.015, a_revoir: null, detail, ...x });
const data = (x: Partial<NouveauCalcul> = {}): NouveauCalcul => ({
  disponible: true, version: "1.2", nb_sites: 2, factures_m1: { mois: "2026-09", sites: 2, avec: 2, sans: 0 }, score_attendu: 83.4,
  totaux: { actuel_kwh: 3000, nouveau_kwh: 3300, actuel_montant: 450000, nouveau_montant: 500000, sites_kwh: 1, sites_montant: 1 },
  factures: { actuel: k(1, 0.786), nouveau: k(1, 0.871) },
  par_etape: [{ etape: "M1", sites: 1, montant: 500000, score_moyen: 90, actuel: k(1, 0), nouveau: k(1, 1) }, { etape: "NC", sites: 1, montant: 0, score_moyen: null, actuel: k(0, null), nouveau: k(0, null) }],
  a_revoir: { SANS_FACTURE: 1 }, sites: [site("DKR_1", m1), site("DKR_2", nc, { a_revoir: "SANS_FACTURE" })], ...x });
const rendre = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><NouveauCalculTab batch={lot} /></QueryClientProvider>);
const montrer = (d: NouveauCalcul) => vi.spyOn(apiEst, "fetchNouveauCalcul").mockResolvedValue(d);
const net = (t: string | null | undefined) => (t ?? "").replace(/[\u202f\u00a0]/g, " ");

describe("NouveauCalculTab", () => {
  beforeEach(() => { vi.restoreAllMocks(); });

  it("compare les deux calculs sur les mêmes sites et dit que la provision ne change pas", async () => {
    montrer(data());
    rendre();
    expect(await screen.findByText("La provision du mois ne change pas.")).toBeInTheDocument();
    const cartes = within(screen.getByRole("group", { name: "Nouveau calcul" })).getAllByRole("button").map(b => net(b.textContent));
    expect(cartes[0]).toContain("78,6 %");
    expect(cartes[1]).toContain("87,1 %");
    expect(cartes[2]).toContain("83 %");
    expect(cartes[3]).toContain("3 300 kWh+10,0 % face à l'actuel");
    expect(screen.queryByText(/manque pour/)).toBeNull();
  });

  it("explique la valeur d'un site avec ses chiffres", async () => {
    montrer(data());
    rendre();
    fireEvent.click(within(await screen.findByRole("table", { name: "Sites" })).getByRole("button", { name: /3.300 kWh/ }));
    const f = net(screen.getByRole("dialog").textContent);
    expect(f).toContain("Mesure 2 200 kWh × 1,5000 (facture ÷ mesure sur 3 périodes, écart maximal 1,0 %)");
    expect(f).toContain("N° F9 au 30/09/2026");
    expect(f).toContain("Justesse attendue 90 %");
  });

  it("trop facturé puis rattrapé : la fiche montre la moyenne des 3 factures", async () => {
    const f1: NouveauCalculSite = { ...m1, version: "1.2.1", kwh: 2920, etape: "F", score: 46, facture: { ...facture, kwh: 2250, ecart: 0.23, rattrapage: true, moyenne: 2920 }, compteurs: { grid: vide, acm: vide } };
    montrer(data({ sites: [site("DKR_1", f1)] }));
    rendre();
    fireEvent.click(within(await screen.findByRole("table", { name: "Sites" })).getByRole("button", { name: /2.920 kWh/ }));
    const f = net(screen.getByRole("dialog").textContent);
    expect(f).toContain("Moyenne des 3 dernières factures");
    expect(f).toContain("trop facturé puis rattrapé");
    expect(f).toContain("2 250 kWh");
  });

  it("filtre les sites à revoir ; sans facture, la valeur est absente et non nulle", async () => {
    montrer(data());
    rendre();
    fireEvent.click(await screen.findByRole("button", { name: /Sites à revoir/i }));
    const t = within(screen.getByRole("table", { name: "Sites" }));
    expect(t.queryByText("DKR_1")).toBeNull();
    expect(t.getByRole("button", { name: "n.d." })).toBeInTheDocument();
    expect(t.getByText("Aucune facture passée")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Rechercher un site"), { target: { value: "zzz" } });
    expect(t.getByText("Aucun site ne correspond.")).toBeInTheDocument();
  });

  it("sans facture certifiée : n.d., pas de colonnes de jugement, et alerte sur la facture manquante", async () => {
    montrer(data({ factures: { actuel: k(0, null), nouveau: k(0, null) }, factures_m1: { mois: "2026-09", sites: 1934, avec: 1000, sans: 934 } }));
    rendre();
    expect(net((await screen.findByRole("status")).textContent)).toContain("La facture de septembre 2026 manque pour 934 sites sur 1 934");
    expect(screen.getAllByText("aucune facture certifiée")).toHaveLength(2);
    expect(screen.queryByText("Écart : nouveau")).toBeNull();
  });

  it("mois estimé avant le nouveau calcul, puis panne", async () => {
    montrer(data({ disponible: false, sites: [] }));
    const { unmount } = rendre();
    expect(await screen.findByText(/estimé avant le nouveau calcul/)).toBeInTheDocument();
    unmount();
    vi.spyOn(apiEst, "fetchNouveauCalcul").mockRejectedValue(new Error("500"));
    rendre();
    expect(await screen.findByText(/Données indisponibles/)).toBeInTheDocument();
  });
});
