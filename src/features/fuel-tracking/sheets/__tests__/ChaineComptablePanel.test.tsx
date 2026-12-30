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
const relances = [
  { etape: "j-3", titre: "", due_du: "2026-12-28", due_au: "2026-12-31", statut: "non_partie", partie: false, le: null, sites: 104, destinataires: 0, motif: "Serveur mail non réglé.", essais: 1 },
  { etape: "j+5", titre: "", due_du: "2027-01-05", due_au: "2027-01-10", statut: "a_venir", partie: false, le: null, sites: null, destinataires: null, motif: null, essais: 0 },
];
vi.mock("@/services/fuelTracking", () => ({
  getChaineComptable: vi.fn(async () => chaine), getBilansTerrain: vi.fn(async () => bilans),
  getEtatRelances: vi.fn(async () => ({ mois: "2026-12", etapes: relances })), recalculerChaineComptable: vi.fn(), commenterRegularisation: vi.fn(), deciderBilanTerrain: vi.fn(async () => ({})), telechargerRelance: vi.fn(), comparerClotureExcel: vi.fn(async () => comparaison), telechargerComparaison: vi.fn(),
}));
vi.mock("../SuivisConsoVues", () => ({ card: {}, fr: (v: number | null) => (v == null ? "n.d." : `${v} L`), signe: (v: number | null) => (v == null ? "n.d." : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v)} L`) }));

import { ChaineComptablePanel } from "../ChaineComptablePanel";
import * as svc from "@/services/fuelTracking";

describe("D4, D10 (version 6) : mêmes nombres et mêmes libellés que le filtre et l'export", () => {
  it("statuts en sites, avec leur libellé ; tickets clôturés sans quantité dits à part", async () => {
    const certification = { bilans: { A_QUALIFIER: 3 }, sites: 2, sites_certifies: 0, statuts: { A_QUALIFIER: 1, VARIATION_NEGATIVE: 1 }, libelles: { A_QUALIFIER: "À qualifier", VARIATION_NEGATIVE: "Non certifié · variation négative" } };
    vi.mocked(svc.getChaineComptable).mockResolvedValueOnce({ ...chaine, certification, livraisons_non_confirmees: { sites: 1, litres: 100, demandes: 1, sans_quantite: { demandes: 2, sites: 2, litres: 320 } } } as never);
    vi.mocked(svc.getBilansTerrain).mockResolvedValueOnce({ ...bilans, compteurs: certification } as never);
    const { container } = render(<QueryClientProvider client={new QueryClient()}><ChaineComptablePanel mois="2026-12" /></QueryClientProvider>);
    await screen.findByText(/nombre de sites : à qualifier : 1 · non certifié · variation négative : 1/);
    expect(container.textContent).toContain("clôturées sans quantité réalisée : 2 demande(s), 320 L");
    expect(container.textContent).not.toContain("a qualifier : 3");
    expect(vi.mocked(svc.getBilansTerrain).mock.calls.at(-1)![1]).toContain("VARIATION_NEGATIVE");
  });
});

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

  it("relances : une relance non partie dit pourquoi, une relance à venir dit sa date ; source muette signalée", async () => {
    vi.mocked(svc.getChaineComptable).mockResolvedValueOnce({ ...chaine, sources_non_lues: ["Relevés de gardien ENOC non lus"] } as never);
    render(<QueryClientProvider client={new QueryClient()}><ChaineComptablePanel mois="2026-12" /></QueryClientProvider>);
    expect(await screen.findByText(/Source non lue au dernier calcul : Relevés de gardien ENOC non lus/)).toBeTruthy();
    expect(await screen.findByText("Relance J−3 : non envoyée, nouvel essai chaque matin jusqu'au 31/12/2026. Serveur mail non réglé.")).toBeTruthy();
    expect(screen.getByText("Relance J+5 : prévue le 05/01/2027.")).toBeTruthy();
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
  it("commentaire obligatoire : chaque montant de plus de 50 L avec sa raison, jamais « 0 L, n.d. »", async () => {
    const l = chaine.lignes![0];
    vi.mocked(svc.getChaineComptable).mockResolvedValueOnce({ ...chaine, lignes: [
      { ...l, site_id: "VOL_NOV", regularisation_cloture_l: 0, motif_regularisation: null, pertes_regularisees_l: 320, regularisation_livraisons_l: 0 },
      { ...l, site_id: "LIV_NOV", regularisation_cloture_l: -80, motif_regularisation: "transition", pertes_regularisees_l: 0, regularisation_livraisons_l: 400 }] });
    render(<QueryClientProvider client={new QueryClient()}><ChaineComptablePanel mois="2026-12" /></QueryClientProvider>);
    const tr = (s: string) => screen.getByText(s).closest("tr")!.textContent!;
    await screen.findByText("VOL_NOV");
    expect(tr("VOL_NOV")).toMatch(/320 LPerte régularisée : vol, vidange ou fuite d'un mois déjà envoyé, validé depuis/);
    expect(tr("VOL_NOV")).not.toMatch(/n\.d\.|0 L0 L/);
    expect(tr("LIV_NOV")).toMatch(/-80 L400 LClôture précédente : transitionLivraison régularisée : livraison d'un mois déjà envoyé, corrigée depuis/);
  });
  it("un bilan dont la conso théorique est complétée le dit", async () => {
    vi.mocked(svc.getBilansTerrain).mockResolvedValueOnce({ ...bilans, bilans: [{ ...bilans.bilans[0], motif: "conso théorique : 2 jour(s) sans heures ou sans CPH, complété(s) d'après les jours connus du bilan" }] });
    render(<QueryClientProvider client={new QueryClient()}><ChaineComptablePanel mois="2026-12" /></QueryClientProvider>);
    expect(await screen.findByText(/2 jour\(s\) sans heures ou sans CPH, complété\(s\) d'après les jours connus du bilan/)).toBeTruthy();
  });
  it("C3, C4, C2 : postes du bilan dans l'ordre, CHECK, sites à part, régularisation par nature, liste des sites bloquants", async () => {
    vi.mocked(svc.getChaineComptable).mockResolvedValueOnce({ ...chaine, sites_calcules: 767,
      bilan: { lignes: [{ cle: "stock_debut_l", libelle: "Stock au 1er", signe: "", valeur: 1000 }, { cle: "livraisons_l", libelle: "Livraisons", signe: "+", valeur: 300 }, { cle: "stock_fin_l", libelle: "Stock au dernier jour", signe: "−", valeur: 500 }],
        somme_l: 800, conso_declaree_l: 790, check_l: 10 },
      non_calculables: { sites: 41, stock_debut_l: 77, livraisons_l: 5, rajouts_retraits_l: 0 }, regularisations: { TRANSITION: { sites: 32, litres: -4000 }, R6: { sites: 3, litres: -382 } },
      controles: { ...chaine.controles, negatifs: { ok: false, nb: 1, sites: ["FATICK01"] }, conso_nulle: { ok: true, nb: 0, sites: [] }, bilan: { ok: false, ecart_l: 10 } } });
    const { container } = render(<QueryClientProvider client={new QueryClient()}><ChaineComptablePanel mois="2026-12" /></QueryClientProvider>);
    expect(await screen.findByText(/767 site\(s\) calculé\(s\)/)).toBeTruthy();
    const txt = container.textContent!;
    const ordre = ["Stock au 1er", "+ Livraisons", "− Stock au dernier jour", "= Conso déclarée", "Écart résiduel (CHECK)"].map((x) => txt.indexOf(x));
    expect(ordre.every((x, k) => x >= 0 && (k === 0 || x > ordre[k - 1]))).toBe(true);
    expect(txt).toMatch(/À part, sites non calculables : 77 L de stock au 1er/);
    expect(txt).toMatch(/transition \(relevé après le 1er\) -4000 L sur 32 site\(s\).*\(R6\) -382 L sur 3 site/);
    expect(txt).toContain("1 site(s) : FATICK01");
  });
});
