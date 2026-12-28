import { composantesMontant } from "@/features/estimation/calculTexte";
import { describe, it, expect } from "vitest";
import * as XLSX from "xlsx";
import { classeurDetailCalcul, choixSite } from "./exportDetailCalcul";
import type { EstimationBatch, EstimationResult } from "./api";

const base = { batch: 1, numero_compte_contrat: "123", source_utilisee: "GRID", indicateurs: [], nb_jours_mois: 31 } as unknown as EstimationResult;
const rows: EstimationResult[] = [
  { ...base, id: 1, site_id: "DKR_0001", site_name: "Site A", etape: "1", confiance: "A", mesure_brute_kwh: "2410", mesure_jours: 28,
    grid_conso_kwh: "2668.2", histo_kwh: "2560", histo_nb_mois: 3, k_utilise: "0.9780", k_source: "SITE", k_periodes: 2,
    conso_estimee_kwh: "2609.5", montant_estime: "558824", montant_nrj: "470000", montant_abonnement: "88824",
    montant_redevance: "10000", montant_tco: "5000" },
  { ...base, id: 2, site_id: "DKR_0002", site_name: "Site B", etape: "2a", confiance: "B", indicateurs: ["MEASURE_REJECTED"],
    mesure_brute_kwh: "1000", mesure_jours: 31, grid_conso_kwh: "1000", histo_kwh: "2000", histo_nb_mois: 3, conso_estimee_kwh: "2000" },
  { ...base, id: 3, site_id: "DKR_0003", site_name: "Site C", etape: null, conso_estimee_kwh: null },
];
const batch = { id: 1, label: "Juillet 2026", k_reseau: "1.0412", k_origine: "CALCULE", k_nb_sites: 812, s_saison: "1.03",
  s_origine: "CALCULE", version_algo: "1.1.0" } as unknown as EstimationBatch;

const lire = (wb: XLSX.WorkBook, f: string) => XLSX.utils.sheet_to_json<(string | number)[]>(wb.Sheets[f], { header: 1 });

describe("export Détail du calcul", () => {
  const wb = classeurDetailCalcul(batch, rows);

  it("contient les feuilles attendues", () => {
    expect(wb.SheetNames).toEqual(["Lisez-moi", "Synthèse du mois", "Étapes", "Contrôles", "Sites", "Calcul pas à pas"]);
  });

  it("explique le choix de chaque site", () => {
    const s = lire(wb, "Sites");
    expect(s).toHaveLength(4);
    expect(String(s[2][5])).toMatch(/^Étape 2a \(confiance B\) : .*trop loin.*Contrôles : Mesure rejetée/);
    expect(s[1][20]).toBe(2609.5);                     // nombre, triable
    expect(choixSite(rows[2])).toMatch(/avant l'algorithme v1/);
  });

  it("reprend le calcul pas à pas de la fiche, sans marqueur de gras", () => {
    const p = lire(wb, "Calcul pas à pas").filter(l => l[0] === "DKR_0001").map(l => String(l[5]).replace(/[\u202f\u00a0]/g, " "));
    expect(p.join("\n")).toContain("2 410 kWh × 31 / 28 = 2 668 kWh");
    expect(p.join("\n")).toContain("K du site (2 période(s) facturée(s)) 0,9780 = 2 610 kWh");
    expect(p.join("\n")).not.toContain("**");
  });

  it("compte les étapes et les contrôles", () => {
    const e = lire(wb, "Étapes");
    expect(e.find(l => l[0] === "2a")?.[4]).toBe(1);
    expect(lire(wb, "Contrôles").find(l => l[0] === "MEASURE_REJECTED")?.[3]).toBe(1);
  });
});

describe("composantesMontant (A6.4)", () => {
  it("batch 1.2.0 : postes tels quels, cos φ compris", () => {
    expect(composantesMontant({ montant_nrj: "470000", montant_abonnement: "73824", montant_cosphi: "-16300", montant_redevance: "10000", montant_tco: "5000" }))
      .toEqual({ energie: 470000, abonnement: 73824, cosphi: -16300, redevance: 10000, tco: 5000 });
  });
  it("batch antérieur : la prime fixe n'est plus comptée deux fois, cos φ n.d.", () => {
    // ancien : nrj = énergie 396 176 + prime 73 824 ; abonnement = prime + redevance + TCO
    expect(composantesMontant({ montant_nrj: "470000", montant_abonnement: "88824", montant_redevance: "10000", montant_tco: "5000" }))
      .toEqual({ energie: 396176, abonnement: 73824, cosphi: null, redevance: 10000, tco: 5000 });
  });
});
