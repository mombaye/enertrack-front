import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { BilansTerrain, ChaineComptable } from "@/services/fuelTracking";

const chaine: ChaineComptable = {
  mois: "2026-12", sites: 2, gele: false, calculable: true, motif: null, premier_mois: "2026-12", peut_recalculer: true, bloquant: true,
  totaux: { stock_debut_l: 600, livraisons_l: 400, rajouts_retraits_l: 0, pertes_l: 0, pertes_regularisees_l: 0, pertes_sites_solaires_l: 0,
    conso_courante_l: 700, regularisation_cloture_l: -80, reclassement_l: 0, conso_declaree_l: 620, stock_fin_l: 380 },
  statuts_stock: {}, confiance: {}, certification: { bilans: { CERTIFIE: 1, A_QUALIFIER: 1 }, sites: 2, sites_certifies: 1 },
  periodes_ouvertes: { sites: 1, conso_estimee_non_certifiee_l: 310, alertes_45j: 0 },
  controles: { bouclage_ligne: { ok: true, nb: 0 }, continuite: { ok: true, nb: 0 }, cumul: { ok: true, declare_l: 620, mesure_l: 310, estime_l: 310 },
    non_calculables: { nb: 0 }, commentaires_manquants: { ok: false, nb: 1 } },
  lignes: [{ site_id: "SIM_01", site_name: "Sim", region: "", stock_debut_l: 600, livraisons_l: 400, pertes_l: 0, conso_courante_l: 700,
    regularisation_cloture_l: -80, conso_declaree_l: 620, stock_fin_l: 380, libelle_statut: "RELEVÉ", confiance: "HAUTE",
    motif_regularisation: "transition", commentaire_obligatoire: true, commentaire_regularisation: "" }],
};
const bilans: BilansTerrain = { mois: "2026-12", compteurs: chaine.certification, peut_valider: true, libelles: {}, total: 1, bilans: [{
  id: 1, site_id: "SIM_02", mois: "2026-12", debut: { jour: "2026-11-30", stock_l: 600, source: "X" }, fin: { jour: "2026-12-31", stock_l: 300, source: "X" },
  entrees_l: 400, pertes_qualifiees_l: 0, variation_retenue_l: 700, conso_theorique_l: 620, ecart_l: 80, seuil_l: 50,
  statut: "A_QUALIFIER", libelle: "À qualifier", certifie: false, reserve_conversion: false, decision: null, decision_motif: null, decision_par: null, actions: ["QUALIFIER", "REFUSER"] }] };

const comparaison = { mois: "2026-12", fichier: "c.xlsx", feuille: "Synthese conso fuel", colonnes: { site: "id du site", conso: null }, sites: 2,
  resultats: { CONCORDANT: 1, ECART: 1, ABSENT_ENERTRACK: 0, ABSENT_EXCEL: 0, ND_ENERTRACK: 0, ND_EXCEL: 0 }, pct_concordants: 50,
  concordance_totale: false, seuil: "", totaux: { conso_l_enertrack: 620, conso_l_excel: 980 },
  lignes: [{ site_id: "SIM_02", site_name: "", resultat: "ECART", libelle: "Écart significatif", ecarts: { livraisons_l: -200 }, piste: "livraisons absentes d'EnerTrack (EYDON, cartes TOTAL hors ENOC ?)" }] };
vi.mock("@/services/fuelTracking", () => ({
  getChaineComptable: vi.fn(async () => chaine), getBilansTerrain: vi.fn(async () => bilans),
  recalculerChaineComptable: vi.fn(), commenterRegularisation: vi.fn(), deciderBilanTerrain: vi.fn(async () => ({})), telechargerRelance: vi.fn(), comparerClotureExcel: vi.fn(async () => comparaison), telechargerComparaison: vi.fn(),
}));
vi.mock("../SuivisConsoVues", () => ({ card: {}, fr: (v: number | null) => (v == null ? "n.d." : `${v} L`) }));

import { ChaineComptablePanel } from "../ChaineComptablePanel";
import * as svc from "@/services/fuelTracking";

describe("Chaîne comptable (addendum v1.2.1)", () => {
  it("affiche les totaux, les contrôles, l'estimé non certifié et pas de bouton Certifier sur un bilan à qualifier", async () => {
    render(<QueryClientProvider client={new QueryClient()}><ChaineComptablePanel mois="2026-12" /></QueryClientProvider>);
    expect(await screen.findByText("Chaîne comptable — ce qui part à la Finance")).toBeTruthy();
    expect(screen.getByText("620 L")).toBeTruthy();
    expect(screen.getByText("Commentaires de régularisation (> 50 L)")).toBeTruthy();
    expect(screen.getAllByLabelText("contrôle non respecté").length).toBe(1);
    expect(screen.getByText(/Estimé, non certifié/)).toBeTruthy();
    expect(await screen.findByText("SIM_02")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Refuser" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Certifier$/ })).toBeNull();
  });

  it("T23 : qualifier un vol de 80 L (nature + litres + motif) ; relances proposées", async () => {
    render(<QueryClientProvider client={new QueryClient()}><ChaineComptablePanel mois="2026-12" /></QueryClientProvider>);
    const bouton = await screen.findByRole("button", { name: "Qualifier l'écart" });
    expect((bouton as HTMLButtonElement).disabled).toBe(true);               // motif obligatoire
    expect((screen.getByLabelText("Litres qualifiés SIM_02") as HTMLInputElement).value).toBe("80");
    fireEvent.change(screen.getByLabelText("Motif SIM_02"), { target: { value: "vol constaté" } });
    fireEvent.click(screen.getByRole("button", { name: "Qualifier l'écart" }));
    await waitFor(() => expect(svc.deciderBilanTerrain).toHaveBeenCalledWith(1, "QUALIFIER", "vol constaté", { nature: "VOL", litres: 80 }));
    expect(screen.getByRole("button", { name: /Relance J−3/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Voir les sites en période ouverte/ })).toBeTruthy();
  });

  it("§ 13 : dépôt du fichier de clôture et résumé de la comparaison", async () => {
    render(<QueryClientProvider client={new QueryClient()}><ChaineComptablePanel mois="2026-12" /></QueryClientProvider>);
    const input = await screen.findByLabelText("Fichier de clôture Excel");
    fireEvent.change(input, { target: { files: [new File(["x"], "c.xlsx")] } });
    fireEvent.click(screen.getByRole("button", { name: "Comparer" }));
    expect(await screen.findByText(/1 site\(s\) concordant\(s\) sur 2 \(50 %\)/)).toBeTruthy();
    expect(screen.getByText(/hors ENOC/)).toBeTruthy();
    expect(screen.getByText(/Colonnes non trouvées dans le fichier : conso/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Télécharger le détail (Excel)" })).toBeTruthy();
  });
});
