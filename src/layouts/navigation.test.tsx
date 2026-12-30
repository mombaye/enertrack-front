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

  it("chaque écran (ou section ancrée) n'apparaît qu'une fois dans le menu", () => {
    const vus = tous.map((l) => l.to + (l.ancre ? `#${l.ancre}` : ""));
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
    // Menu FUEL (22/12/2026), avec Contrôle CPH remis le 29/12/2026 ; Validation conso reste masqué.
    expect(DOMAINES.find((d) => d.id === "FUEL")!.rubriques[0].liens.map((l) => l.label))
      .toEqual(["Dashboard", "Suivi Conso Fuel", "Suivi Stock Fuel", "Contrôle CPH", "Commande Fuel"]);
    const cph = "/modules/suivi-carburant/controle-cph";
    expect(liens.filter((l) => lienActif(l, cph)).map((l) => l.label)).toEqual(["Contrôle CPH"]);
    expect(domaineCourant(cph)).toBe("FUEL");
    expect(liens.some((l) => l.label === "Validation conso")).toBe(false);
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

  it("menu GRID de la maquette cible (23/12) : Facturation GRID, Énergie, puis les autres pages repliées", () => {
    const grid = DOMAINES.find((d) => d.id === "GRID")!;
    expect(grid.rubriques.map((r) => [r.titre, r.liens.map((l) => l.label), !!r.replie])).toEqual([
      ["Pilotage", ["Anomalies & tickets", "Fiche site 360"], false],
      ["Facturation GRID", ["Factures & certification", "Paiements", "Non parvenues"], false],
      ["Énergie", ["Conso & estimation", "Tarifs, puissance & pénalités", "Efficacité énergétique"], false],
      ["Autres pages GRID", ["Synthèse", "Sites", "Sites demandés", "Config Nouvelle Baie", "Redevance", "Contrats et contrôles",
        "Évaluation Financière", "Dashboard Marge"], true],
    ]);
    expect(ACCUEIL.map((l) => l.label)).toEqual(["Dashboard", "Pilotage ESCO"]);
  });

  it("« Anomalies & tickets » ne s'allume que sur sa section, et Pilotage ESCO s'éteint alors", () => {
    const pilotage = ACCUEIL[1];
    const tickets = DOMAINES[0].rubriques[0].liens[0];
    expect(lienActif(tickets, "/pilotage-esco", "#tickets")).toBe(true);
    expect(lienActif(pilotage, "/pilotage-esco", "#tickets")).toBe(false);
    expect(lienActif(tickets, "/pilotage-esco", "")).toBe(false);
    expect(lienActif(pilotage, "/pilotage-esco", "")).toBe(true);
  });

  it("Conso & estimation : une entrée allumée sur Suivi Conso et Estimation, sans Prédiction IA", () => {
    const conso = DOMAINES[0].rubriques[2].liens[0];
    expect(FUSIONS.find((f) => f.id === "conso-estimation")?.onglets.map((o) => o.label)).toEqual(["Suivi Conso", "Estimation"]);
    for (const p of ["/financial/suivi-conso", "/modules/estimation"]) {
      expect(lienActif(conso, p)).toBe(true);
      expect(fusionDe(p)?.id).toBe("conso-estimation");
    }
  });
});
