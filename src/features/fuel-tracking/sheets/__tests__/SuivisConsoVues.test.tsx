import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { OngletAQualifier, SyntheseAnalyses, SyntheseInventaire } from "../SuivisConsoVues";
import type { ConsoRow } from "@/services/fuelTracking";

type A = "Conforme" | "En écart" | "Variation négative" | null;
const site = (id: string, a1: A, a2: A, a3: A, o: { theo?: number; varia?: number; cert?: string; vol?: number; topo?: string; h?: number } = {}) => ({
  site_id: id, zone: "Z", typologie: "T", typologie_energie: o.topo ?? "GE", cph: { runtime_h: o.h ?? null },
  target: { periode_l: null },
  analyse_variation: { alerte: a1, conso_theorique_retenue_l: o.theo ?? null, variation_l: o.varia ?? null,
    certification: o.cert ? { statut: o.cert, motif: "écart hors seuil" } : null },
  analyse_mensuelle: { alerte: a2 }, analyse_target: { alerte: a3 },
  ravitaillement: o.vol != null ? { vole_retenu_l: o.vol, vidange_retenu_l: 0 } : undefined,
}) as unknown as ConsoRow;

describe("Synthèse des analyses", () => {
  const rows = [site("A", "En écart", "En écart", "Variation négative"), site("B", "En écart", "Conforme", "En écart"),
    site("C", "Conforme", "Conforme", "En écart"), site("D", "Conforme", "Conforme", null)];
  it("compte les verdicts et donne la priorité par site", () => {
    render(<SyntheseAnalyses rows={rows} seuils={["max(50 L ; 5 %)", "200 L", "200 L"]} onSite={vi.fn()} />);
    expect(screen.getByRole("button", { name: /P1 · visite terrain \(1\)/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /P2 · relevé à refaire \(1\)/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /P3 · contrôle bureau \(1\)/ })).toBeTruthy();
    expect(screen.getByText("A")).toBeTruthy();                          // filtre P1 par défaut
    expect(screen.queryByText("B")).toBeNull();
    expect(screen.getByText("50 %")).toBeTruthy();                       // analyse 1 : 2 conformes sur 4
    fireEvent.click(screen.getByRole("button", { name: /Tous les sites/ }));
    expect(screen.getByText("D")).toBeTruthy();
  });
});

describe("À qualifier", () => {
  it("garde les non certifiés au-dessus du théorique, triés par dépassement", () => {
    const rows = [site("X", null, null, null, { theo: 100, varia: 400, cert: "NON_CERTIFIE", vol: 120 }),
      site("Y", null, null, null, { theo: 100, varia: 200, cert: "NON_CERTIFIE" }),
      site("Z", null, null, null, { theo: 300, varia: 100, cert: "NON_CERTIFIE" }),
      site("W", null, null, null, { theo: 100, varia: 102, cert: "CERTIFIE" })];
    render(<OngletAQualifier rows={rows} onSite={vi.fn()} />);
    const ids = screen.getAllByRole("button").map((b) => b.textContent);
    expect(ids).toEqual(["X", "Y"]);
    expect(screen.getByText("Dépassement total").parentElement!.textContent).toContain("400 L");   // 300 + 100
    expect(screen.getAllByText("120 L").length).toBeGreaterThan(0);     // pertes ENOC proposées
  });
});

describe("Synthèse inventaire", () => {
  it("somme par groupe sans compter l'absence comme 0", () => {
    render(<SyntheseInventaire rows={[site("A", null, null, null, { topo: "GE", h: 10 }), site("B", null, null, null, { topo: "GE", h: 5 }),
      site("C", null, null, null, { topo: "Solar" })]} />);
    const solar = screen.getByText("Solar").closest("tr")!;
    expect(solar.textContent).toContain("n.d.");
    expect(screen.getByText("GE").closest("tr")!.textContent).toContain("15");
  });
});
