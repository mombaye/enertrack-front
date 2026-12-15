import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import ComparaisonFactureBloc from "./ComparaisonFactureBloc";

const k = (n: number, p5: number) => ({ nb_sites: n, biais: 0.02, ecart_median: 0.04, part_10pct: 0.8, part_5pct: p5 });
const m = { nb_sites: 900, estime_htva: 1000, certifie_htva: 990, ecart: 0.0101 };
const txt = () => (document.body.textContent ?? "").replace(/[  ]/g, " ");

describe("ComparaisonFactureBloc", () => {
  it("affiche les deux pourcentages sur les sites communs", () => {
    render(<ComparaisonFactureBloc isLoading={false} data={{
      fichier_importe: true, seuil_correspondance: 0.05, sites_fichier: 3359,
      sites_communs: { enertrack: k(950, 0.612), externe: k(950, 0.548), montants: { enertrack: m, externe: m } },
      par_source: { enertrack: k(1200, 0.6), externe: k(1000, 0.5), montants: { enertrack: m, externe: m } },
    }} />);
    expect(txt()).toContain("Sur les 950 sites");
    expect(txt()).toContain("EnerTrack face à la facture61,2 %");
    expect(txt()).toContain("Fichier estimé face à la facture54,8 %");
  });
  it("signale l'absence de fichier", () => {
    render(<ComparaisonFactureBloc isLoading={false} data={{ fichier_importe: false }} />);
    expect(txt()).toContain("aucun fichier estimé importé");
  });
});
