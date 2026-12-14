import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ACCUEIL, ADMINISTRATION, BO_LIENS, DOMAINES, domaineCourant } from "./navigation";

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
});
