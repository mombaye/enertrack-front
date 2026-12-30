import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import FiabiliteTab from "./FiabiliteTab";
import * as apiEst from "./api";
import type { EstimationBatch, EstimationResult, EtatValidation, Fiabilite } from "./api";

const fiab = {
  batch_id: 1, label: "Novembre 2026", indice: 71.5, provision: 1119600000, nb_sites: 1850,
  classes: [
    { classe: "A", sites: 986, montant: 616e6, part: 0.55, part_5pct: 0.61, part_10pct: 0.8, biais: 0.01, p10: -0.08, p90: 0.1 },
    { classe: "B", sites: 94, montant: 61.4e6, part: 0.05 }, { classe: "C", sites: 561, montant: 318.8e6, part: 0.29 },
    { classe: "D", sites: 199, montant: 123.4e6, part: 0.11 }, { classe: "NC", sites: 10, montant: 0, part: 0 }],
  calibration: { mois: ["2026-10"], total: { sites_mois: 1200 } }, fourchette: null,
  bareme: { FIAB_BASE_ETAPES: { "1": 90 }, FIAB_AJUSTEMENTS: { SPIKE: -20 }, FIAB_CLASSES: { A: 85, B: 70, C: 50 } },
  libelles: { HORS_NORME: "plus de 3 fois le théorique" },
  suivi: [{ mois: "2026-11", indice: 71.5, statut_provision: "EN_REVUE_GM", sites_factures: 0, part_10pct: null, biais: null }],
} as unknown as Fiabilite;
const etat = {
  batch_id: 1, label: "Novembre 2026", statut: "EN_REVUE_GM", statut_libelle: "En revue", valide_par: "", valide_le: null, transmis_par: "",
  transmis_le: null, provision_validee: null, peut_valider: true, mois_precedent: null, bloquants: 1, journal: [],
  totaux: { calculee: 1.1e9, ajustements: 0, validee: 1.1e9, sites: 1850, sans_montant: 1, gardes: 0, ajustes: 0, revue_terrain: 0, sans_decision_cd: 760 },
  garde_fous: [{ code: "SANS_MONTANT", titre: "Sites sans montant", etat: "BLOQUANT", sites: 1, montant: null, constat: "montant à saisir", derogeable: false, derogation: null, filtre: { sans_montant: "1" } }],
} as EtatValidation;
const base = { batch: 1, indicateurs: [], decision_gm: "", site_name: "Site" } as unknown as EstimationResult;
const sites: EstimationResult[] = [
  { ...base, id: 1, site_id: "DKR_1", etape: "NC", conso_estimee_kwh: null, montant_estime: null, score_fiabilite: 0, classe_fiabilite: "NC", motifs_fiabilite: [] },
  { ...base, id: 2, site_id: "DKR_2", etape: "2b", conso_estimee_kwh: "9000", montant_estime: "900000", score_fiabilite: 30, classe_fiabilite: "D", motifs_fiabilite: [["HORS_NORME", -25]] },
];

const rendre = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
  <FiabiliteTab batch={{ id: 1, label: "Novembre 2026" } as EstimationBatch} /></QueryClientProvider>);

describe("FiabiliteTab", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(apiEst, "fetchFiabilite").mockResolvedValue(fiab);
    vi.spyOn(apiEst, "fetchValidation").mockResolvedValue(etat);
    vi.spyOn(apiEst, "fetchSitesRevue").mockResolvedValue({ results: sites, count: 2 });
    vi.spyOn(apiEst, "fetchJournalSite").mockResolvedValue({ journal: [] });
  });

  it("montre l'indice, une fourchette n.d. et bloque la validation", async () => {
    rendre();
    expect(await screen.findByText("Pas assez de factures certifiées sur les mois précédents")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Valider la provision · 1 blocage/ })).toBeDisabled();
    expect(await screen.findByText("plus de 3 fois le théorique", { selector: "td" })).toBeInTheDocument();
  });

  it("filtre côté serveur depuis un garde-fou", async () => {
    rendre();
    fireEvent.click(await screen.findByText("Voir les sites"));
    await waitFor(() => expect(apiEst.fetchSitesRevue).toHaveBeenLastCalledWith(1, 1, { sans_montant: "1" }));
  });

  it("exige un commentaire et une valeur pour ajuster", async () => {
    const envoi = vi.spyOn(apiEst, "deciderSite").mockResolvedValue(sites[0]);
    rendre();
    fireEvent.click(await screen.findByText("Saisir le montant"));
    const ok = screen.getByText("Enregistrer la décision");
    expect(ok).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Montant \(F HT\)/), { target: { value: "100000" } });
    expect(ok).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Commentaire/), { target: { value: "contrat tiers" } });
    fireEvent.click(ok);
    await waitFor(() => expect(envoi).toHaveBeenCalledWith(1, { decision: "AJUSTE", commentaire: "contrat tiers", kwh: "", montant: "100000" }));
  });

  it("reprend la valeur proposée d'un site sans source, avec son origine en commentaire", async () => {
    vi.spyOn(apiEst, "fetchSitesRevue").mockResolvedValue({ count: 1, results: [{ ...sites[0], nb_jours_mois: 30,
      diagnostic: { sans_source: { statut: "PROPOSE", source: "ACM_PARTIEL", kwh: 1600.4, mesure: 640, jours: 12 } } }] });
    vi.spyOn(apiEst, "fetchJournalSite").mockResolvedValue({ journal: [] });
    const envoi = vi.spyOn(apiEst, "deciderSite").mockResolvedValue(sites[0]);
    rendre();
    fireEvent.click(await screen.findByText("Saisir le montant"));
    fireEvent.click(screen.getByRole("button", { name: "Reprendre" }));
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer la décision" }));
    await waitFor(() => expect(envoi).toHaveBeenCalled());
    const [id, corps] = envoi.mock.calls[0];
    expect([id, corps.decision, corps.kwh]).toEqual([1, "AJUSTE", "1600"]);
    expect(corps.commentaire?.replace(/\s/g, " ")).toBe("Valeur proposée retenue. Compteur AC : 640 kWh sur 12 j seulement, × 30 / 12.");
  });

  it("lecture seule sans le droit, et message d'erreur du serveur", async () => {
    vi.spyOn(apiEst, "fetchValidation").mockResolvedValue({ ...etat, peut_valider: false });
    const { unmount } = rendre();
    expect(await screen.findByText(/réservée au Grid Manager/)).toBeInTheDocument();
    expect(screen.queryByText("Décider")).not.toBeInTheDocument();
    unmount();
    vi.spyOn(apiEst, "fetchValidation").mockRejectedValue({ response: { data: { detail: "Lot introuvable" } } });
    rendre();
    expect(await screen.findByRole("alert")).toHaveTextContent("Lot introuvable");
  });
});
