// Corrections du 28/12/2026 : vols et écarts de novembre, contrôle ENOC, mouvements avec leur n° de demande.
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const decl = { id: 7, code: "VOL-1", site_id: "SIM_01", site_name: "Sim", famille: "VOL", nature: "Vol", litres: 130, statut: "DECLARED", statut_libelle: "à instruire",
  compte: true, doublon: false, detecte_le: "2026-12-06", saisi_par: "Energy Desk", fichier: null, valide_par: null, decide_le: null, motif: null, commentaire: null, decidable: true };
const controle = { mois: "2026-12", du: "2026-12-01", au: "2026-12-28", total: 1, page: 1, limite: 50, regions: ["KAOLACK"], techniciens: ["Awa"],
  par_type: [{ type: "TICKET_REFUSE", libelle: "Tickets refusés", nombre: 1, sites: 1, litres: 3020 }], ponctions: { ajoutes_l: 20130, retires_l: 3921 }, avertissements: [],
  lignes: [{ type: "TICKET_REFUSE", type_libelle: "Ticket refusé", site_id: "SIM_01", site_name: "Sim", region: "KAOLACK", technicien: "Awa", ref: "FUEL-1", jour: "2026-12-10",
    quantite_l: 3020, motif: "niveau après incohérent (écart −3 000 L)" }] };
vi.mock("@/services/fuelTracking", () => ({
  getDeclarationsCloture: vi.fn(async () => ({ mois: "2026-11", total: 1, peut_valider: true, gele: true, note: "Un vol n'est une perte qu'une fois validé.", lignes: [decl],
    familles: [{ famille: "VOL", libelle: "Vols et vidanges", declarations: 1, sites: 1, litres: 130, cloture_excel_l: 150, ecart_l: 20, valides_l: 0 },
      { famille: "ECART", libelle: "Écarts d'inventaire", declarations: 0, sites: 0, litres: 0, cloture_excel_l: null, ecart_l: null, valides_l: 0 }] })),
  decideStockMovement: vi.fn(async () => ({})), getCalculTest: vi.fn(), getChaineSites: vi.fn(),
  getControleEnoc: vi.fn(async () => controle), telechargerControleEnoc: vi.fn(async () => "x"),
}));
vi.mock("../SuivisConsoVues", () => ({ card: {}, moisLib: (m: string) => m, fr: (v: number | null) => (v == null ? "n.d." : `${v} L`) }));

import { DeclarationsCloturePanel, DetailSitesPanel, Mouvements } from "../CloturePanneaux";
import { ControleEnocSection } from "../ControleEnocSection";
import * as svc from "@/services/fuelTracking";

const avec = (x: React.ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{x}</QueryClientProvider>);

describe("Corrections de la clôture de décembre", () => {
  it("sépare « saisi par » et « validé par », affiche l'écart avec la clôture, exige un motif", async () => {
    avec(<DeclarationsCloturePanel mois="2026-11" />);
    expect(await screen.findByText("Energy Desk")).toBeTruthy();
    expect(screen.getByText(/écart \+20 L absent d'ENOC/)).toBeTruthy();
    expect(screen.getByText("aucune déclaration")).toBeTruthy();
    const b = screen.getByRole("button", { name: "Valider" }) as HTMLButtonElement;
    expect(b.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Motif VOL-1"), { target: { value: "constaté" } });
    fireEvent.click(b);
    await waitFor(() => expect(svc.decideStockMovement).toHaveBeenCalledWith(7, "valider", "constaté"));
  });
  it("liste les anomalies ENOC, filtre par région et exporte avec les mêmes filtres", async () => {
    avec(<ControleEnocSection mois="2026-12" />);
    expect(await screen.findByText(/niveau après incohérent/)).toBeTruthy();
    expect(screen.getByText(/20130 L ajoutés pour 3921 L retirés/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Région"), { target: { value: "KAOLACK" } });
    await waitFor(() => expect(svc.getControleEnoc).toHaveBeenLastCalledWith(expect.objectContaining({ region: "KAOLACK", page: 1 })));
    fireEvent.click(screen.getByRole("button", { name: "Exporter vers Excel" }));
    await waitFor(() => expect(svc.telechargerControleEnoc).toHaveBeenCalledWith(expect.objectContaining({ region: "KAOLACK" })));
  });
  it("détail par site du mois : la conso d'un site sans relevé de fin est dite estimée", async () => {
    const l = (site_id: string, statut_stock: string, bilans: unknown[]) => ({ site_id, site_name: "", region: "", stock_debut_l: 1, livraisons_l: 0, pertes_l: 0, conso_courante_l: 9, regularisation_cloture_l: 0,
      conso_declaree_l: 9, stock_fin_l: 1, libelle_statut: "x", confiance: null, statut_stock, passage: { bilans } });
    vi.mocked(svc.getChaineSites).mockResolvedValue({ total: 3, page: 1, limite: 25, filtres: {}, lignes: [l("RELEVE", "RELEVE", [{}]), l("PROJETE", "ESTIME_PROJETE", []), l("PARTIEL", "ESTIME_PROJETE", [{}])] } as never);
    avec(<DetailSitesPanel mois="2026-12" />);
    if (!screen.queryByText("PROJETE")) for (const b of screen.queryAllByRole("button")) if (b.getAttribute("aria-expanded") === "false") fireEvent.click(b);
    const tr = (s: string) => screen.getByText(s).closest("tr")!.textContent!;
    await screen.findByText("PROJETE");
    expect(tr("PROJETE")).toMatch(/9 Lestimée1 L/);
    expect(tr("PARTIEL")).toContain("estimée en partie");
    expect(tr("RELEVE")).not.toContain("estimée");
  });
  it("montre chaque mouvement avec son numéro ou « sans numéro »", () => {
    render(<Mouvements lignes={[{ ref: "FUEL-9", jour: "2026-12-09", nature: "RETRAIT", litres: -200, statut: "confirmé" }, { ref: null, jour: "2026-12-10", nature: "LIVRAISON", litres: 5, statut: "confirmé" }]} />);
    expect(screen.getByText("FUEL-9")).toBeTruthy();
    expect(screen.getByText("sans numéro")).toBeTruthy();
  });
});
