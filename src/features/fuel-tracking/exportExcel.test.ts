import { describe, expect, it } from "vitest";
import { lireCsv } from "./exportExcel";

describe("lireCsv", () => {
  it("lit le CSV « ; » du serveur : BOM, guillemets, retours à la ligne, cellules vides", () => {
    const t = '\uFEFFSite;Nom;Conso (L)\r\n00123;"Dakar; Plateau";12.5\r\nB;"Dit ""X""\nsuite";\r\n';
    expect(lireCsv(t)).toEqual([["Site", "Nom", "Conso (L)"], ["00123", "Dakar; Plateau", "12.5"], ["B", 'Dit "X"\nsuite', ""]]);
  });
});
