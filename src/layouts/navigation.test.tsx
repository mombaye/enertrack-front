import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ACCUEIL, ADMINISTRATION, BO_LIENS, DOMAINES, domaineCourant, lienActif } from "./navigation";
import { FUSIONS, fusionDe } from "./fusions";

const tous = [...ACCUEIL, ...ADMINISTRATION, ...BO_LIENS, ...DOMAINES.flatMap((d) => d.rubriques.flatMap((r) => r.liens))];

describe("menu GRID / FUEL", () => {
  it("deux domaines, dans l'ordre GRID puis FUEL", () => {
    expect(DOMAINES.map((d) => d.id)).toEqual(["GRID", "FUEL"]);
  });

  it("chaque écran n'apparaît qu'une fois dans le menu", () => {
    const vus = tous.map((l) => l.to);
    expect(new Set(vus).size).toBe(vus.length);
  });

  it("chaque lien du menu mène à une route déclarée (aucun lien mort)", () => {
    const app = readFileSync(resolve(__dirname, "../App.tsx"), "utf8");
    const routes = [...app.matchAll(/path="([^"]+)"/g)].map((m) => m[1]);
    const existe = (to: string) => routes.some((r) => r === to || (r.startsWith("/") && to.startsWith(`${r}/`)) || r === to.split("/").pop());
    expect(tous.filter((l) => !existe(l.to)).map((l) => l.to)).toEqual([]);
  });

  it("le carburant est dans FUEL, la facturation Senelec dans GRID", () => {
    expect(domaineCourant("/modules/suivi-carburant/stock")).toBe("FUEL");
    expect(domaineCourant("/certification")).toBe("GRID");
    expect(domaineCourant("/financial/suivi-conso")).toBe("GRID");
    expect(domaineCourant("/pilotage-grid/paiements")).toBe("GRID");
    expect(domaineCourant("/dossier-grid-v11/synthese")).toBe("GRID");
    expect(domaineCourant("/dashboard")).toBeNull();
    expect(domaineCourant("/billing/sonatel/config")).toBeNull();   // administration, pas « Base Factures »
  });

  it("pages fusionnées (retours CG) : une entrée de menu, allumée sur chacun de ses onglets", () => {
    const liens = DOMAINES.flatMap((d) => d.rubriques.flatMap((r) => r.liens));
    for (const f of FUSIONS) {
      for (const o of f.onglets) {
        expect(fusionDe(o.to)?.id).toBe(f.id);
        expect(liens.filter((l) => lienActif(l, o.to)).length).toBe(1);   // un seul lien allumé, jamais deux
      }
    }
    expect(domaineCourant("/pilotage-grid/changements-de-tarif")).toBe("GRID");
    expect(domaineCourant("/modules/suivi-carburant/estimation-commande")).toBe("FUEL");
    expect(liens.some((l) => l.label === "Estimation commande" || l.label === "Suivi Pénalités")).toBe(false);
    // Suivis Consommations et Suivis Stock restent inchangés : deux entrées, sans barre d'onglets.
    expect(liens.filter((l) => l.label === "Suivis Consommations" || l.label === "Suivis Stock").length).toBe(2);
    expect(fusionDe("/modules/suivi-carburant/consommations")).toBeUndefined();
    expect(fusionDe("/modules/suivi-carburant/stock")).toBeUndefined();
  });
});
