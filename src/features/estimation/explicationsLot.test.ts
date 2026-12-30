import { describe, it, expect } from "vitest";
import type { EstimationBatch } from "./api";
import { explicationSourceLot, type SourceLot } from "./explicationsLot";

const lot = { label: "Novembre 2026", total: 200, repartition_etapes: { "1": 90, "2a": 10, "2b": 30, "3": 10 }, rapport: { nc_par_motif: { AUCUNE_SOURCE: 4 } } } as unknown as EstimationBatch;
const lignes = (cle: SourceLot, nb: number, b = lot) => explicationSourceLot(cle, b, nb).lignes!.map((l) => `${l.label} = ${l.valeur}`);

describe("cartes du haut de l'estimation", () => {
  it("la carte Grid montre ses deux étapes et sa part du lot", () => {
    expect(lignes("Grid", 100)).toEqual(["Étape 1 = 90", "Étape 3 = 10", "Sites de cette carte = 100", "Sites du lot = 200", "Part du lot = 50,0 %"]);
    expect(lignes("Historique", 40).slice(0, 2)).toEqual(["Étape 2a = 10", "Étape 2b = 30"]);
  });
  it("les sites non calculables montrent leur motif", () => expect(lignes("NC", 4)[0]).toBe("Aucune source (mesure, historique, load, cible) = 4"));
  it("motifs d'un autre total (sites sans montant compris) : pas de faux détail", () => expect(lignes("NC", 3)[0]).toBe("Sites de cette carte = 3"));
  it("un ancien lot sans répartition n'invente pas de zéro", () => expect(lignes("Grid", 100, { ...lot, repartition_etapes: undefined })[0]).toBe("Sites de cette carte = 100"));
});
