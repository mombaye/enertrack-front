import { describe, expect, it } from "vitest";
import { accesEsco, moduleDe, niveauEsco } from "../droitsEsco";

describe("droits ESCO (matrice de la maquette)", () => {
  it("rattache les adresses aux modules, le plus long préfixe gagne", () => {
    expect(moduleDe("/pilotage-grid/fiche-site")).toBe("PILOTAGE");
    expect(moduleDe("/pilotage-grid/efficacite-energetique")).toBe("ENERGIE");
    expect(moduleDe("/modules/suivi-carburant/stock")).toBe("CARBURANT");
    expect(moduleDe("/bo/workspace")).toBeNull();
  });
  it("sans rôle ESCO ou admin plateforme : aucun changement", () => {
    expect(accesEsco({ role: "analyst" }, "/modules/suivi-carburant")).toBe(true);
    expect(accesEsco({ role: "admin", role_esco: "CARBURANT" }, "/certification")).toBe(true);
  });
  it("avec rôle ESCO : seuls les modules de la matrice", () => {
    const carb = { role: "analyst", role_esco: "CARBURANT" };
    expect(accesEsco(carb, "/modules/suivi-carburant")).toBe(true);
    expect(accesEsco(carb, "/certification")).toBe(false);
    expect(accesEsco(carb, "/pilotage-esco")).toBe(true);
    expect(accesEsco({ role: "manager", role_esco: "GRID_MANAGER" }, "/modules/suivi-carburant")).toBe(false);
    expect(niveauEsco("CERTIFICATION", "FACTURATION")).toBe("VALIDATION");
  });
});
