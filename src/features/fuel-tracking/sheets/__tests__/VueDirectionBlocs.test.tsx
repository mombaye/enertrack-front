import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { moisEntier, VueDirection } from "../SuivisConsoVues";
import type { ClotureEtat, ConsoResponse } from "@/services/fuelTracking";
import * as API from "@/services/fuelTracking";

const rendu = (ui: ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
const etat = (o: Partial<ClotureEtat> = {}): ClotureEtat => ({ mois: "2026-11", gele: false, peut_envoyer: true, destinataires_configures: 2, prix_litre: 636,
  envoi: null, export_erp: null, ...o });

const d = {
  periode: { debut: "2026-11-01", fin: "2026-11-30" },
  kpis_closing: { mois: "2026-11", kpis: { ecart_theorique_l: { valeur: 169884 }, vol_probable_l: { valeur: 28178 } } },
  vue_ensemble: {
    mois: "2026-11", periode: ["2026-11-01", "2026-11-30"], indicateurs: [],
    cloture: [
      { cle: "releves", libelle: "J+1 · Relevés de stock", detail: "632 / 798 sites relevés", etat: "fait" },
      { cle: "validation", libelle: "Validation Energy Desk", detail: "413 certifiés auto · 325 non certifiés", etat: "en_cours" },
      { cle: "envoi", libelle: "J+3 · Envoi Finance", detail: "gel du mois non disponible (lot à venir)", etat: "a_venir" },
      { cle: "erp", libelle: "Export ERP", detail: "prix du litre non disponible", etat: "a_venir" },
    ],
    certification: { sites: 863, certifies: 413, pct_certifies: 48, regle: "", non_certifies: { total: 325, ecart: 221, variation_negative: 104 },
      non_calculables: { total: 125, sans_theorique: 110, sans_variation: 15 }, certifies_manuellement: null },
    bilan: { lignes: [{ cle: "check_l", libelle: "CHECK", signe: "", valeur: 7363, controle: true }] },
  },
} as unknown as ConsoResponse;

describe("Vue Direction : écarts à expliquer et calendrier de clôture", () => {
  it("affiche les 4 écarts et ouvre les listes", async () => {
    vi.spyOn(API, "getCloture").mockResolvedValue(etat());
    const onDrill = vi.fn(), onAnalyse = vi.fn(), onBilan = vi.fn();
    rendu(<VueDirection d={d} liens={{ onDrill, onAnalyse, onBilan }} />);
    expect(screen.getByText("Écarts à expliquer")).toBeTruthy();
    const bloc = within(screen.getAllByRole("table").find((t) => t.textContent?.includes("Suite"))!);
    expect(bloc.getByText(/169\s884/)).toBeTruthy();
    expect(bloc.getByText(/28\s178/)).toBeTruthy();
    expect(bloc.getByText(/104\ssites/)).toBeTruthy();
    expect(bloc.getByText(/7\s363/)).toBeTruthy();
    fireEvent.click(screen.getByText("Analyse")); expect(onAnalyse).toHaveBeenCalled();
    fireEvent.click(screen.getAllByText("Liste")[0]); expect(onDrill).toHaveBeenCalledWith("vole");
    fireEvent.click(screen.getAllByText("Liste")[1]); expect(onDrill).toHaveBeenCalledWith("neg");
    fireEvent.click(screen.getByText("Détail")); expect(onBilan).toHaveBeenCalled();
    expect(screen.getByText("632 sites relevés sur 798")).toBeTruthy();
    expect(screen.getByText("325 sites encore à traiter")).toBeTruthy();
    await waitFor(() => expect((screen.getByText("Envoyer à la Finance") as HTMLButtonElement).disabled).toBe(false));
    expect((screen.getByText("Exporter vers l'ERP") as HTMLButtonElement).disabled).toBe(true);   // mois pas encore envoyé
  });

  it("envoie à la Finance après confirmation, avec justification si M-1 a changé", async () => {
    vi.spyOn(API, "getCloture").mockResolvedValue(etat());
    const envoi = vi.spyOn(API, "envoyerCloture")
      .mockRejectedValueOnce({ response: { data: { detail: "justifiez", ecarts_m1: [{ libelle: "Conso du mois précédent", envoye_l: 80000, aujourd_hui_l: 83830, ecart_l: 3830 }] } } })
      .mockResolvedValueOnce(etat({ gele: true, envoi: { par: "FM", le: "2026-12-03T09:00:00Z", sites_non_traites: 325, justification: "relevé tardif", ecarts_m1: [],
        mail_statut: "ENVOYE", mail_libelle: "Mail envoyé", mail_detail: null, nb_destinataires: 2, chiffres: {} } }));
    rendu(<VueDirection d={d} />);
    await waitFor(() => expect((screen.getByText("Envoyer à la Finance") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByText("Envoyer à la Finance"));
    expect(screen.getByText(/325 site\(s\) ne sont pas encore certifiés/)).toBeTruthy();
    fireEvent.click(screen.getByText("Geler et envoyer"));
    await screen.findByText(/ont changé depuis leur envoi/);
    expect((screen.getByText("Geler et envoyer") as HTMLButtonElement).disabled).toBe(true);   // justification obligatoire
    fireEvent.change(screen.getByLabelText(/Justification/), { target: { value: "relevé tardif" } });
    fireEvent.click(screen.getByText("Geler et envoyer"));
    await screen.findByText("Télécharger le fichier Finance");
    expect(envoi).toHaveBeenLastCalledWith("2026-11", "relevé tardif");
    expect(screen.getByText(/mois gelé$/, { selector: "div" })).toBeTruthy();
    expect((screen.getByText("Exporter vers l'ERP") as HTMLButtonElement).disabled).toBe(false);
  });

  it("sans droit ou hors mois entier : boutons inactifs avec la raison", async () => {
    vi.spyOn(API, "getCloture").mockResolvedValue(etat({ peut_envoyer: false }));
    rendu(<VueDirection d={d} />);
    await screen.findByText(/Réservé au Fuel Manager/);
    expect((screen.getByText("Envoyer à la Finance") as HTMLButtonElement).disabled).toBe(true);
    expect(moisEntier("2026-11-01", "2026-11-30")).toBe("2026-11");
    expect(moisEntier("2026-11-03", "2026-11-30")).toBeNull();
    expect(moisEntier("2026-10-01", "2026-11-30")).toBeNull();
  });
});
