import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import SansSourceDialog from "./SansSourceDialog";
import * as apiEst from "./api";
import type { EstimationBatch, EstimationResult, EtatSansSource, LigneSansSource } from "./api";
import { detailProposition, lignesCalcul } from "./calculTexte";

const lot = { id: 11, year: 2026, month: 11, status: "DONE", count_nc: 4 } as EstimationBatch;
const l = (id: number, x: Partial<LigneSansSource>) => ({ id, site_id: `DKR_${id}`, site_name: "Site", decision_gm: "", valeur_validee_kwh: null, ...x }) as LigneSansSource;
const vide: EtatSansSource = { sites: 4, empechement: null, etat: null, message: null, par: null, fini_le: null, bilan: null, lignes: [] };
const fini: EtatSansSource = { ...vide, sites: 3, etat: "TERMINE", bilan: { traites: 4, calcules: 1, proposes: 2, sans_donnee: 1 }, lignes: [
  l(1, { statut: "CALCULE", etape: "4", load_source: "LOAD_DC", kwh: 1830, montant: null, motif_montant: "FACTURE_ABSENTE" }),
  l(2, { statut: "PROPOSE", source: "GRID_PARTIEL", mesure: 640, jours: 12, k: 1.05, kwh: 1680, montant: 250000 }),
  l(3, { statut: "PROPOSE", source: "MOIS_PRECEDENT", mois: "2026-10", compteur: "ACM", kwh: 1490, montant: null, motif_montant: "CONTRAT_ABSENT", decision_gm: "AJUSTE", valeur_validee_kwh: 1500 }),
  l(4, { statut: "SANS_DONNEE", manque: ["FACTURE", "SANS_CONFIGURATION"] })] };
const rendre = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const relire = vi.spyOn(qc, "invalidateQueries");
  render(<QueryClientProvider client={qc}><SansSourceDialog batch={lot} onClose={() => {}} /></QueryClientProvider>);
  return relire;
};
const net = (t: string | null | undefined) => t?.replace(/\s/g, " ");

describe("Calculer les sites sans source", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("lance le calcul, attend la fin, puis montre chaque site et relit le tableau", async () => {
    const lire = vi.spyOn(apiEst, "fetchSansSource").mockResolvedValueOnce(vide).mockResolvedValue(fini);
    const lancer = vi.spyOn(apiEst, "lancerSansSource").mockResolvedValue({ ...vide, etat: "EN_COURS" });
    const relire = rendre();
    fireEvent.click(await screen.findByRole("button", { name: "Calculer 4 sites" }));
    expect(await screen.findByText(/Calcul en cours/)).toBeInTheDocument();
    expect(lancer).toHaveBeenCalledWith(11);
    const tableau = await screen.findByRole("table", { name: "Sites sans source" }, { timeout: 4000 });
    const lignes = within(tableau).getAllByRole("row").slice(1).map(r => net(r.textContent));
    expect(lignes[0]).toContain("Calculé1 830 kWhn.d.pas de facture pour connaître le tarifThéorique : load du mois (Snowflake)");
    expect(lignes[1]).toContain("Proposé1 680 kWh250 000 FCompteur Grid : 640 kWh sur 12 j seulement, × 30 / 12 × K 1,0500.");
    expect(lignes[2]).toContain("Conso mesurée d'octobre 2026 (compteur AC), par jour × 30 j. Tranché par le Grid Manager : 1 500 kWh.");
    expect(lignes[3]).toContain("Sans donnéen.d.n.d.Il manque : une facture Senelec, la configuration (Indoor / Outdoor).");
    expect(net(screen.getByText(/au dernier calcul/).textContent)).toBe("4 sites au dernier calcul : 1 calculé, 2 proposés, 1 sans donnée.");
    expect(lire).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(relire).toHaveBeenCalledWith({ queryKey: ["estimation-results"] }));
  });

  it("provision validée ou calcul en échec : le motif est dit", async () => {
    vi.spyOn(apiEst, "fetchSansSource").mockResolvedValue({ ...vide, empechement: "La provision est validée par le Grid Manager." });
    rendre();
    expect(await screen.findByText("La provision est validée par le Grid Manager.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Calculer 4 sites" })).toBeDisabled();
  });

  it("calcul en échec : message affiché et relance possible", async () => {
    vi.spyOn(apiEst, "fetchSansSource").mockResolvedValue({ ...vide, etat: "ECHEC", message: "Snowflake n'a pas répondu : rien n'a été changé." });
    rendre();
    expect(await screen.findByText(/rien n'a été changé/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Calculer 4 sites" })).toBeEnabled();
  });

  it("la fiche du site et son export disent que la valeur est proposée, hors provision", () => {
    const p = fini.lignes[1];
    const r = { etape: "NC", indicateurs: [], nb_jours_mois: 30, diagnostic: { sans_source: p } } as unknown as EstimationResult;
    expect(net(lignesCalcul(r, lot).map(x => x.texte).join(" "))).toContain("Valeur proposée, hors provision tant que le Grid Manager ne l'a pas retenue : **1 680 kWh**. Compteur Grid : 640 kWh");
    expect(net(detailProposition({ statut: "PROPOSE", source: "CIBLE_DERNIER_LOAD", load_w: 2500, mois: "2026-10" }, 30))).toBe("Cible Aktivco avec le dernier load connu : 2 500 W, d'octobre 2026.");
  });
});
