import { describe, it, expect } from "vitest";
import type { EstimationBatch, EstimationResult, SourcesLot } from "./api";
import { cibleSite } from "./calculTexte";
import { disponibiliteSource, explicationSourceLot, type SourceLot } from "./explicationsLot";

const lot = { label: "Novembre 2026", total: 200, repartition_etapes: { "1": 90, "2a": 10, "2b": 30, "3": 10 }, rapport: { nc_par_motif: { AUCUNE_SOURCE: 4 } } } as unknown as EstimationBatch;
const lignes = (cle: SourceLot, nb: number, b = lot) => explicationSourceLot(cle, b, nb).lignes!.map((l) => `${l.label} = ${l.valeur}`);

describe("cartes du haut de l'estimation", () => {
  it("la carte Grid montre ses deux étapes et sa part du périmètre, sans les sites hors périmètre", () => {
    expect(lignes("Grid", 100)).toEqual(["Étape 1 = 90", "Étape 3 = 10", "Sites estimés avec cette source = 100", "Sites du périmètre = 200", "Part du périmètre = 50,0 %"]);
    expect(lignes("Grid", 100, { ...lot, count_hors_scope: 40 } as EstimationBatch).slice(3)).toEqual(["Sites du périmètre = 160", "Part du périmètre = 62,5 %"]);
    expect(lignes("Historique", 40).slice(0, 2)).toEqual(["Étape 2a = 10", "Étape 2b = 30"]);
  });
  it("les sites non calculables montrent leur motif", () => expect(lignes("NC", 4)[0]).toBe("Aucune source (mesure, historique, load, cible) = 4"));
  it("motifs d'un autre total (sites sans montant compris) : pas de faux détail", () => expect(lignes("NC", 3)[0]).toBe("Sites à estimer à la main = 3"));
  it("le chiffre d'une carte est le nombre de sites estimés, pas les sites qui ont la donnée", () => {
    const d = { sites: 200, nc: 4, acm: { donnees: 150, utilises: 0, confirme: 7, theorique: 1 }, grid: { donnees: 1, utilises: 1 }, cible: { donnees: 160, utilises: 0, origines: { MOIS: 100, DERNIER_CONNU: 60 }, motifs: { SANS_LOAD: 20 } } } as unknown as SourcesLot;
    const avec = (cle: SourceLot) => explicationSourceLot(cle, lot, 0, d);
    expect(avec("ACM").valeur).toBe("0 site");
    expect(avec("ACM").lignes!.map((l) => `${l.label} = ${l.valeur}`)).toEqual(["Sites estimés avec cette source = 0", "Sites du périmètre = 200", "Part du périmètre = 0,0 %", "Sites qui ont la donnée = 150", "Mesure Grid confirmée par l'ACM = 7", "Calcul théorique fait avec l'ACM = 1"]);
    expect(avec("Cible").lignes!.slice(3).map((l) => `${l.label} = ${l.valeur}`)).toEqual(["Sites qui ont la donnée = 160", "Avec le load du mois = 100", "Avec le dernier load connu = 60", "Sans cible : aucun load sur 12 mois = 20"]);
    expect([disponibiliteSource("ACM", 0, d), disponibiliteSource("ACM", 3, d), disponibiliteSource("Grid", 1, d)]).toEqual(["Donnée disponible : 150 sites, sert de contrôle", "Donnée disponible : 150 sites", "Donnée disponible : 1 site"]);
  });
  it("donnée jamais enregistrée (ancien calcul) : n.d., pas 0", () => {
    const d = { sites: 200, nc: 4, theorique: { donnees: null, utilises: 0 } } as unknown as SourcesLot, e = explicationSourceLot("Théorique", lot, 0, d);
    expect(e.lignes!.at(-1)).toMatchObject({ label: "Sites qui ont la donnée", valeur: "n.d." });
    expect(disponibiliteSource("Théorique", 0, d)).toBe("Donnée disponible : n.d.");
  });
  it("cible d'un site : enregistrée, sinon relue dans le catalogue, sinon n.d.", () => {
    expect([{ target_conso_kwh: "930", diagnostic: { cible: { kwh: 1 } } }, { diagnostic: { cible: { kwh: 800 } } }, {}].map((r) => cibleSite(r as unknown as EstimationResult))).toEqual([930, 800, null]);
  });
  it("un ancien lot sans répartition n'invente pas de zéro", () => expect(lignes("Grid", 100, { ...lot, repartition_etapes: undefined })[0]).toBe("Sites estimés avec cette source = 100"));
});
