import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import EstimationPage from "./EstimationPage";
import * as apiEst from "./api";
import type { EstimationBatch, EstimationResult } from "./api";
import { dernierLot } from "./LotsEstimation";
import { OngletsFusion } from "@/layouts/fusions";

vi.mock("@/auth/AuthContext", () => ({ useAuth: () => ({ user: { role: "admin" } }) }));
vi.mock("@/components/EtatSnowflake", () => ({ default: () => null }));

const lot = (id: number, month: number, x: Partial<EstimationBatch> = {}) => ({
  id, year: 2026, month, label: `lot ${month}`, status: "DONE", created_at: "2026-12-01T08:00:00Z", finished_at: "2026-12-01T09:00:00Z", total: 1910,
  count_acm: 1200, count_grid: 300, count_histo: 200, count_target: 100, count_theorique: 90, count_nc: 20, count_hors_scope: 0, count_senelec: 0, ...x,
}) as EstimationBatch;
const dec = lot(12, 12, { status: "RUNNING", total: 1934, count_acm: 500, count_grid: 0, count_histo: 0, count_target: 0, count_theorique: 0, count_nc: 0, finished_at: null });
const nov = lot(11, 11), oct = lot(10, 10, { statut_provision: "VALIDE" }), sept = lot(9, 9, { status: "FAILED", total: 0 });
const ligne = (batch: number) => ({ id: batch, batch, site_id: `DKR_${batch}`, site_name: "Site", source_utilisee: "ACM", conso_estimee_kwh: "100", montant_estime: "5000", etape: "1", indicateurs: [] }) as unknown as EstimationResult;

// Chiffres d'octobre 2026 en production : 1 650 sites ont un ACM, aucun n'est estimé avec.
const reel = { total: 2090, count_acm: 0, count_grid: 1127, count_histo: 886, count_target: 0, count_theorique: 5, count_nc: 58, count_hors_scope: 14 };
const sources = { sites: 2076, nc: 58, acm: { donnees: 1650, utilises: 0, confirme: 12, theorique: 1 }, grid: { donnees: 1726, utilises: 1127 }, historique: { donnees: 1936, utilises: 886 },
  theorique: { donnees: 1573, utilises: 5 }, cible: { donnees: 2019, utilises: 0, origines: { MOIS: 1969, DERNIER_CONNU: 50 }, motifs: { SANS_LOAD: 57 } } } as apiEst.SourcesLot;
const liste = (...l: EstimationBatch[]) => vi.spyOn(apiEst, "fetchBatches").mockResolvedValue({ results: l, count: l.length });
const rendre = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={["/modules/estimation"]}><div data-testid="bandeau"><OngletsFusion /></div><EstimationPage /></MemoryRouter></QueryClientProvider>);
const choisir = (mois: number, annee = 2026) => {
  fireEvent.change(screen.getByLabelText("Mois"), { target: { value: String(mois) } });
  fireEvent.change(screen.getByLabelText("Année"), { target: { value: String(annee) } });
};

describe("EstimationPage", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.useFakeTimers({ now: new Date("2026-12-30T10:00:00Z"), toFake: ["Date"] });
    vi.spyOn(apiEst, "fetchResults").mockImplementation(async id => ({ results: [ligne(id)], count: 1910 }));
    vi.spyOn(apiEst, "fetchBatchStatus").mockResolvedValue(dec);
    vi.spyOn(apiEst, "fetchSourcesLot").mockResolvedValue(sources);
    vi.spyOn(apiEst, "fetchFacturesM1").mockResolvedValue({ mois: "2026-11", sites: 1934, avec: 1934, sans: 0 });
  });

  it("comptage des données en panne : les cartes gardent les sites estimés, sans inventer de zéro", async () => {
    vi.spyOn(apiEst, "fetchSourcesLot").mockRejectedValue(new Error("panne"));
    liste(nov);
    rendre();
    await screen.findByText("DKR_11");
    const acm = within(screen.getByRole("group", { name: "Sites estimés avec chaque source, novembre 2026" })).getAllByRole("button")[0];
    await waitFor(() => expect(acm.textContent?.replace(/\s/g, " ")).toBe("ACM1 200sites estimés63 %Donnée disponible : n.d."));
  });

  it("s'ouvre sur le dernier mois terminé : indicateurs et tableau, sans clic", async () => {
    liste(dec, lot(11, 11, reel), oct);
    rendre();
    expect(await screen.findByText("DKR_11")).toBeInTheDocument();
    const kpis = within(screen.getByRole("group", { name: "Sites estimés avec chaque source, novembre 2026" })).getAllByRole("button");
    // Le grand chiffre est le nombre de sites estimés avec la source, jamais le nombre de sites qui ont la donnée.
    await waitFor(() => expect(kpis.map(k => k.textContent?.replace(/\s/g, " "))).toEqual(["ACM0site estimé0 %Donnée disponible : 1 650 sites, sert de contrôle", "Grid1 127sites estimés54 %Donnée disponible : 1 726 sites",
      "Historique886sites estimés43 %Donnée disponible : 1 936 sites", "Cible0site estimé0 %Donnée disponible : 2 019 sites, sert en dernier recours", "Théorique5sites estimés< 1 %Donnée disponible : 1 573 sites", "NC58à estimer à la main3 %Aucune source utilisable"]));
    expect(screen.getByText("Sites estimés avec chaque source").parentElement?.textContent?.replace(/\s/g, " ")).toBe("Sites estimés avec chaque source : 2 076 sites au total");
    // Mois, lancement et imports sont dans le bandeau bleu, pas dans la page.
    const bandeau = within(screen.getByTestId("bandeau"));
    for (const nom of ["Novembre 2026", "Lancer estimation", "Importer"]) expect(bandeau.getByRole("button", { name: nom })).toBeInTheDocument();
    // Les parties aussi : la page n'a plus que les indicateurs et le tableau.
    const parties = within(bandeau.getByRole("navigation", { name: "Parties de l'estimation" })).getAllByRole("button");
    expect(parties.map(b => b.textContent)).toEqual(["Résultats EnerTrack", "Fiabilité et validation", "Détail du calcul", "Comparaison", "Contrôle a posteriori", "Coefficients K · S · F", "Nouveau calcul", "Méthode calcul conso"]);
    expect(parties[0]).toHaveAttribute("aria-current", "page");
    // 31/12/2026 : Suivi Conso et Estimation sur la même ligne que les parties ; noms abrégés sur petit écran, complets au survol.
    const pages = bandeau.getByRole("navigation", { name: "Conso & estimation" });
    expect(within(pages).getAllByRole("link").map(a => a.textContent)).toEqual(["Suivi Conso", "Estimation"]);
    expect(pages.parentElement).toContainElement(parties[0]);
    expect(pages.parentElement).not.toContainElement(bandeau.getByRole("button", { name: "Lancer estimation" }));
    expect(parties[1]).toHaveAttribute("title", "Fiabilité et validation");
    expect(screen.getAllByRole("button", { name: "Fiabilité et validation" })).toHaveLength(1);
    // Le mois en cours de calcul est signalé, et s'ouvre d'un clic.
    fireEvent.click(screen.getByRole("button", { name: "Voir" }));
    expect(screen.getByText("Estimation en cours…")).toBeInTheDocument();
    expect(parties[1]).toBeDisabled();
  });

  it("site sans source : valeur proposée visible, à confirmer, et bouton pour les calculer", async () => {
    vi.spyOn(apiEst, "fetchResults").mockResolvedValue({ count: 1, results: [{ ...ligne(11), source_utilisee: "NC", etape: "NC", conso_estimee_kwh: null, montant_estime: null, nb_jours_mois: 30,
      error_message: "Aucune source disponible", diagnostic: { sans_source: { statut: "PROPOSE", source: "ACM_PARTIEL", kwh: 1680, mesure: 640, jours: 12 } } } as unknown as EstimationResult] });
    vi.spyOn(apiEst, "fetchSansSource").mockResolvedValue({ sites: 20, empechement: null, etat: null, message: null, par: null, fini_le: null, bilan: null, lignes: [] });
    liste(nov);
    rendre();
    expect((await screen.findByText("proposé, à confirmer")).parentElement?.textContent?.replace(/\s/g, " ")).toBe("1 680 kWhproposé, à confirmer");
    expect(screen.getByText("Proposé d'après : compteur AC, mois incomplet")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Calculer les sites sans source (20)" }));
    expect(await screen.findByRole("button", { name: "Calculer 20 sites" })).toBeEnabled();
  });

  it("change de partie depuis le bandeau : le tableau laisse la place", async () => {
    liste(nov);
    vi.spyOn(apiEst, "fetchControle").mockRejectedValue(new Error("aucun contrôle"));
    rendre();
    await screen.findByText("DKR_11");
    fireEvent.click(screen.getByRole("button", { name: "Contrôle a posteriori" }));
    expect(screen.getByRole("button", { name: "Contrôle a posteriori" })).toHaveAttribute("aria-current", "page");
    expect(screen.queryByText("DKR_11")).toBeNull();
    expect(screen.getByRole("group", { name: "Sites estimés avec chaque source, novembre 2026" })).toBeInTheDocument();
  });

  it("change de mois depuis la fenêtre", async () => {
    liste(nov, oct, sept);
    rendre();
    fireEvent.click(await screen.findByRole("button", { name: "Novembre 2026" }));
    expect(screen.getByRole("button", { name: /Novembre 2026.*calculé le/ })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: "Supprimer le lot septembre 2026" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Octobre 2026/ }));
    expect(await screen.findByText("DKR_10")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("garde les imports et la comparaison dans le menu Importer", async () => {
    liste(nov);
    vi.spyOn(apiEst, "fetchComparison").mockRejectedValue(new Error("aucun fichier"));
    vi.spyOn(apiEst, "fetchControle").mockRejectedValue(new Error("aucun contrôle"));
    rendre();
    await screen.findByText("DKR_11");
    const ouvrir = () => fireEvent.keyDown(screen.getByRole("button", { name: "Importer" }), { key: "Enter" });
    ouvrir();
    expect((await screen.findAllByRole("menuitem")).map(m => m.textContent?.trim())).toEqual(["Importer historique", "Import fichier estimé", "Voir la comparaison"]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Importer historique" }));
    expect(await screen.findByText("Importer l'historique des provisions")).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    ouvrir();
    fireEvent.click(await screen.findByRole("menuitem", { name: "Voir la comparaison" }));
    await waitFor(() => expect(apiEst.fetchComparison).toHaveBeenCalledWith(2026, 11));
  });

  it("lance un mois depuis la fenêtre puis l'affiche", async () => {
    const lancer = vi.spyOn(apiEst, "launchBatch").mockResolvedValue({ batch_id: 12, label: "Décembre 2026" });
    const lots = liste(nov, oct);
    rendre();
    await screen.findByText("DKR_11");
    fireEvent.click(screen.getByRole("button", { name: "Lancer estimation" }));
    expect(screen.queryByText(/déjà estimé/)).toBeNull();
    lots.mockResolvedValue({ results: [dec, nov, oct], count: 3 });
    fireEvent.click(screen.getByRole("button", { name: "Lancer" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(lancer.mock.calls[0][0]).toEqual({ year: 2026, month: 12 });
    expect(await screen.findByText("Estimation en cours…")).toBeInTheDocument();
  });

  it("prévient avant de remplacer un mois, et refuse un mois validé ou un calcul en cours", async () => {
    liste(nov, oct);
    rendre();
    await screen.findByText("DKR_11");
    fireEvent.click(screen.getByRole("button", { name: "Lancer estimation" }));
    choisir(11);
    expect(screen.getByText(/Novembre 2026 est déjà estimé : relancer remplace ses résultats/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lancer" })).toBeEnabled();
    choisir(10);
    expect(screen.getByText(/validée par le Grid Manager/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lancer" })).toBeDisabled();
  });

  it("prévient quand la facture du mois précédent manque, sans bloquer", async () => {
    liste(nov);
    vi.spyOn(apiEst, "fetchFacturesM1").mockResolvedValue({ mois: "2026-11", sites: 1934, avec: 1522, sans: 412 });
    rendre();
    await screen.findByText("DKR_11");
    fireEvent.click(screen.getByRole("button", { name: "Lancer estimation" }));
    expect(await screen.findByText(/La facture de novembre 2026 manque pour 412 sites/)).toBeInTheDocument();
    expect(apiEst.fetchFacturesM1).toHaveBeenCalledWith(2026, 12);
    expect(screen.getByRole("button", { name: "Lancer" })).toBeEnabled();
  });

  it("refuse un second calcul tant qu'un autre tourne, sauf s'il est bloqué", async () => {
    const lots = liste(dec, nov);
    const { unmount } = rendre();
    await screen.findByText("DKR_11");
    fireEvent.click(screen.getByRole("button", { name: "Lancer estimation" }));
    expect(screen.getByText(/Une estimation est déjà en cours \(décembre 2026\)/)).toBeInTheDocument();
    unmount();
    lots.mockResolvedValue({ results: [{ ...dec, bloque: true }, nov], count: 2 });
    rendre();
    await screen.findByText("DKR_11");
    fireEvent.click(screen.getByRole("button", { name: "Lancer estimation" }));
    expect(screen.getByRole("button", { name: "Lancer" })).toBeEnabled();
  });

  it("ne confond pas une panne avec l'absence d'estimation", async () => {
    vi.spyOn(apiEst, "fetchBatches").mockRejectedValue(new Error("500"));
    const { unmount } = rendre();
    expect(await screen.findByText(/Données indisponibles/)).toBeInTheDocument();
    unmount();
    liste();
    rendre();
    expect(await screen.findByText("Aucune estimation pour le moment")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Choisir le mois" })).toBeDisabled();
  });

  it("dernierLot : le plus récent terminé, sinon le plus récent", () => {
    expect(dernierLot([oct, dec, nov])).toBe(nov);
    expect(dernierLot([sept, dec])).toBe(dec);
    expect(dernierLot([])).toBeNull();
  });
});
