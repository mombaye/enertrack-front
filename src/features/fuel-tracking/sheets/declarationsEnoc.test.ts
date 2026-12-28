import { describe, expect, it } from "vitest";
import type { ConsoRow } from "@/services/fuelTracking";
import { declarationsEnoc } from "./OutputFormatTable";

const ligne = (k: object = {}) => ({ code: "PER-20261224-0001", nature: "Écart de stock", litres: 120, cle: "fuite_l", compte: true, motif: null,
  mois: "2026-11", auteur: "Fuel Manager", saisie_le: "2026-12-24", commentaire: "Qté non-existante", fichier: null, ...k });
const row = (d?: object) => ({ ravitaillement: { declarations_enoc: d } }) as unknown as ConsoRow;

describe("declarationsEnoc", () => {
  it("ne montre rien sans déclaration dans la colonne", () => {
    expect(declarationsEnoc(row(), "fuite_l")).toBeNull();
    expect(declarationsEnoc(row({ active: false, comptees: false, lignes: [ligne()] }), "vole_l")).toBeNull();
  });
  it("règle désactivée : litres signalés comme non déduits, avec la raison", () => {
    const d = declarationsEnoc(row({ active: false, comptees: false, lignes: [ligne()] }), "fuite_l")!;
    expect([d.litresHors, d.nbHors]).toEqual([120, 1]);
    expect(d.detail).toContain("PER-20261224-0001");
    expect(d.detail).toContain("attente de l'accord du Fuel Manager");
  });
  it("règle active : seules les déclarations non comptées restent signalées", () => {
    const d = declarationsEnoc(row({ active: true, comptees: true, lignes: [ligne(), ligne({ code: "PER-2", litres: 30, compte: false, mois: null, motif: "Mois non indiqué" })] }), "fuite_l")!;
    expect([d.litresHors, d.nbHors]).toEqual([30, 1]);
    expect(d.detail).toContain("mois à préciser");
    expect(d.detail).toContain("déduite de la variation");
  });
});
