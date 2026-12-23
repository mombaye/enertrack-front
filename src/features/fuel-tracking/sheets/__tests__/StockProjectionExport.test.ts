import { describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";

const svc = vi.hoisted(() => ({ getStockProjection: vi.fn(), getStockProjectionDetail: vi.fn() }));
vi.mock("@/services/fuelTracking", () => svc);
const ecrit = vi.hoisted(() => ({ wb: null as unknown, nom: "" }));
vi.mock("xlsx", async (orig) => {
  const m = await orig<typeof import("xlsx")>();
  return { ...m, writeFile: (wb: unknown, nom: string) => { ecrit.wb = wb; ecrit.nom = nom; } };
});

import { exporterStockProjection } from "../StockProjectionExport";

const JOURS = ["2026-12-15", "2026-12-16"];
const base = { date_donnees: "2026-12-16", jours: JOURS, jours_projection: ["2026-12-17"], parametres: {}, regions: [] };
const sites = (n: number, f: (i: number) => object) => Array.from({ length: n }, (_, i) => ({ site_id: `S_${i}`, site_name: `Nom ${i}`, region: "THIES", ...f(i) }));

function repondre(total: number) {
  const parVue: Record<string, object[]> = {
    runtime: sites(total, (i) => ({ type_ge: "P33-3", target_l_mois: 900, statut_ge: "OK", rh: [2, null], rh_sources: [] })),
    livraisons: sites(total, () => ({ conso: [10, null], grille_eydon: [0, 500], grille_total: [0, 0], grille_ponction: [0, 0], grille_stock: [100, 590], grille_ecart: [0, 0] })),
    stock: sites(total, (i) => ({ rang: total - i, type_ge: "P33-3", stock_l: i === 0 ? null : 50, alerte: i % 2 ? "À RAVITAILLER" : "OK",
      quantite_a_commander_l: 100, priorite: "1 · IMMÉDIAT", projection: [40], cph_l_h: 4.5, conso_retenue_l_j: 9 })),
  };
  svc.getStockProjectionDetail.mockImplementation(async ({ vue, page, limit }: { vue: string; page: number; limit: number }) =>
    ({ ...base, vue, count: total, page, limit, results: parVue[vue].slice((page - 1) * limit, page * limit) }));
  svc.getStockProjection.mockResolvedValue({
    date_donnees: "2026-12-16", prix_litre: 636, parametres: { seuil_jours: 7, seuil_min_l: 200, delai_j: 5, commande_max_j: 30, fraicheur_j: 15 },
    kpis: { sites_suivis: total, sites_ge: total, sites_sans_ge: 0, stock_parc_l: 1000, valeur_parc_fcfa: null, immediat: 1, evolution_j30: null },
    regions: [{ region: "THIES", immediat: 1, sous_3j: 0, sous_7j: 0, total_7j: 1 }], jours_projection: ["2026-12-17"], projection_parc_l: [900],
    historique: [{ date: "2026-12-16", rh_moyen: null, conso_parc_l: 10, livraisons_l: 500 }], retenir: ["Phrase à retenir"],
  });
}

const lignes = (nom: string) => XLSX.utils.sheet_to_json<unknown[]>((ecrit.wb as XLSX.WorkBook).Sheets[nom], { header: 1, defval: null });

describe("Export Suivi Stock", () => {
  it("produit les 6 parties du fichier Projection Stock, avec tous les sites de toutes les pages", async () => {
    repondre(250); // 2 pages de 200
    const etapes: string[] = [];
    const nom = await exporterStockProjection((t) => etapes.push(t));
    expect(nom).toBe("ESCO SN - Projection Stock & Sites a risque - 2026-12-16.xlsx");
    expect((ecrit.wb as XLSX.WorkBook).SheetNames).toEqual(["Dashboard", "1.DG RunTime Tracker", "2.Fuel Consumption Tracker",
      "3.Fuel Deliveries Tracker", "4.Fuel Stock Tracker", "5.Site Critiques"]);
    expect(etapes).toContain("Stock · page 2/2");
    // titre + ligne vide + en-tête + 250 sites
    expect(lignes("4.Fuel Stock Tracker")).toHaveLength(253);
    expect(lignes("1.DG RunTime Tracker")[2]).toContain("16/12/2026");
  });

  it("garde une donnée absente vide (jamais 0) et ne met que les sites à ravitailler dans les critiques, par rang", async () => {
    repondre(4);
    await exporterStockProjection();
    const st = lignes("4.Fuel Stock Tracker");
    const col = (st[2] as string[]).indexOf("Stock retenu [L]");
    expect(st[3][col]).toBeNull();
    expect(st[4][col]).toBe(50);
    const cr = lignes("5.Site Critiques");
    expect(cr[1][0]).toContain("Sites à ravitailler : 2");
    expect(cr.slice(4).map((l) => l[1])).toEqual(["S_3", "S_1"]);
    const conso = lignes("2.Fuel Consumption Tracker");
    const hc = conso[2] as string[];
    expect(conso[3][hc.indexOf("Conso de la fenêtre [L]")]).toBe(10);
    expect(conso[3][hc.indexOf("16/12/2026")]).toBeNull();
    expect(lignes("Dashboard").find((l) => l[0] === "Valeur du stock [FCFA]")?.[1]).toBeNull();
  });
});
