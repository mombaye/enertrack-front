import { describe, it, expect } from "vitest";
import type { EstimationBatch, EstimationResult, SourcesLot } from "./api";
import { cibleSite } from "./calculTexte";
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
  it("avec les données du serveur : sites qui ont la donnée, puis sites estimés avec", () => {
    const d = { sites: 180, nc: 4, acm: { donnees: 150, utilises: 0, confirme: 7, theorique: 1 }, cible: { donnees: 160, utilises: 0, origines: { MOIS: 100, DERNIER_CONNU: 60 }, motifs: { SANS_LOAD: 20 } } } as unknown as SourcesLot;
    const avec = (cle: SourceLot) => explicationSourceLot(cle, lot, 0, d);
    expect(avec("ACM").valeur).toBe("150 sites");
    expect(avec("ACM").lignes!.map((l) => `${l.label} = ${l.valeur}`)).toEqual(["Sites qui ont la donnée = 150", "Dont estimés avec cette donnée = 0", "Mesure Grid confirmée par l'ACM = 7", "Calcul théorique fait avec l'ACM = 1", "Sites du périmètre = 180", "Part du périmètre = 83,3 %"]);
    expect(avec("Cible").lignes!.slice(2, 5).map((l) => `${l.label} = ${l.valeur}`)).toEqual(["Avec le load du mois = 100", "Avec le dernier load connu = 60", "Sans cible : aucun load sur 12 mois = 20"]);
  });
  it("donnée jamais enregistrée (ancien calcul) : n.d., pas 0", () => {
    const e = explicationSourceLot("Théorique", lot, 0, { sites: 180, nc: 4, theorique: { donnees: null, utilises: 0 } } as unknown as SourcesLot);
    expect([e.valeur, ...e.lignes!.map((l) => `${l.label} = ${l.valeur}`)]).toEqual(["n.d.", "Sites qui ont la donnée = n.d.", "Dont estimés avec cette donnée = 0", "Sites du périmètre = 180"]);
  });
  it("cible d'un site : enregistrée, sinon relue dans le catalogue, sinon n.d.", () => {
    expect([{ target_conso_kwh: "930", diagnostic: { cible: { kwh: 1 } } }, { diagnostic: { cible: { kwh: 800 } } }, {}].map((r) => cibleSite(r as unknown as EstimationResult))).toEqual([930, 800, null]);
  });
  it("un ancien lot sans répartition n'invente pas de zéro", () => expect(lignes("Grid", 100, { ...lot, repartition_etapes: undefined })[0]).toBe("Sites de cette carte = 100"));
});
