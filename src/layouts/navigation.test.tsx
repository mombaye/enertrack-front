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
    // Menu FUEL (22/12/2026) : Dashboard, Suivi Conso Fuel, Suivi Stock Fuel, Commande Fuel ; Contrôle CPH et Validation conso masqués.
    expect(liens.filter((l) => l.label === "Suivi Conso Fuel" || l.label === "Suivi Stock Fuel" || l.label === "Commande Fuel").length).toBe(3);
    expect(liens.some((l) => l.label === "Contrôle CPH" || l.label === "Validation conso")).toBe(false);
    expect(fusionDe("/modules/suivi-carburant/consommations")).toBeUndefined();
    expect(fusionDe("/modules/suivi-carburant/stock")).toBeUndefined();
  });

  it("Factures & certification : une entrée pour 4 écrans, administration Base Factures à part", () => {
    const liens = DOMAINES.flatMap((d) => d.rubriques.flatMap((r) => r.liens));
    const lien = liens.find((l) => l.label === "Factures & certification")!;
    for (const p of ["/certification", "/billing/suivi", "/billing/sonatel", "/dossier-grid-v11/synthese"]) {
      expect(lienActif(lien, p)).toBe(true);
      expect(fusionDe(p)?.id).toBe("factures");
    }
    expect(lienActif(lien, "/billing/sonatel/config")).toBe(false);
    expect(fusionDe("/billing/sonatel/config")).toBeUndefined();
    expect(liens.some((l) => ["Suivi Facturation", "Base Factures", "Certification", "Dossier GRID v1.1"].includes(l.label))).toBe(false);
  });
});
