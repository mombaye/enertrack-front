// Écrans du dossier GRID v1.1 : chaque fonction est à sa place, les anciens liens y renvoient.
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

vi.mock("@/services/certification", () => ({
  listCertBatches: vi.fn(async () => ({ count: 0, results: [] })),
  getCertBatchControles: vi.fn(async () => ({
    batch_id: 7, echeance_year: 2026, echeance_month: 11, nb_resultats: 10, nb_controles: 8,
    nb_non_controles: 2, nb_avec_anomalie: 1, taux_couverture: 0.75, taux_conformite: null,
    par_code: [{ code: "C22", libelle: "PS facturée = PS du contrat", ok: 3, ko: 1, non_evaluable: 4, taux_couverture: 0.5, taux_conformite: 0.75 }],
    anomalies: [{ result_id: 1, site_id: "DKR_0001", numero_facture: "F1", numero_compte_contrat: "C1", status: "CERTIFIED_FMS", code: "C22", message: "PS 34 ≠ 44" }],
    anomalies_tronquees: false,
  })),
}));
vi.mock("@/features/estimation/api", () => ({
  fetchBatches: vi.fn(async () => []),
  fetchControle: vi.fn(async () => null),
}));

import { AncienneRubriqueV11 } from "@/routes/AncienneRubriqueV11";
import DossierV11Page from "./DossierV11Page";
import CoefficientsPanel from "./CoefficientsPanel";
import ControlesCertificationPanel from "./ControlesCertificationPanel";

function wrap(ui: ReactNode, url: string, path = "*") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path={path} element={ui} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
function Where() {
  const l = useLocation();
  return <div data-testid="where">{l.pathname + l.search + l.hash}</div>;
}

describe("anciens liens Suivi GRID v1.1", () => {
  it.each([
    ["coefficients", "/modules/estimation?onglet=coefficients"],
    ["controle-a-posteriori", "/modules/estimation?onglet=controle"],
    ["controles-certification", "/certification#controles"],
    ["parametres", "/billing/sonatel/config/grid-parameters"],
    ["exigences", "/dossier-grid-v11/exigences"],
    ["inconnu", "/dossier-grid-v11/synthese"],
  ])("%s → %s", async (section: string, cible: string) => {
    wrap(<AncienneRubriqueV11 />, `/suivi-grid-v11/${section}`, "/suivi-grid-v11/:section");
    expect((await screen.findByTestId("where")).textContent).toBe(cible);
  });
});

describe("Dossier GRID v1.1", () => {
  it("renvoie vers les écrans qui portent les fonctions, jamais vers l'ancienne rubrique", () => {
    const { container } = wrap(<DossierV11Page />, "/dossier-grid-v11/exigences", "/dossier-grid-v11/:section");
    expect(screen.getByRole("heading", { name: /Exigences & décisions/ })).toBeTruthy();
    const hrefs = Array.from(container.querySelectorAll("a")).map((a) => a.getAttribute("href") ?? "");
    expect(hrefs.some((h) => h.startsWith("/suivi-grid-v11"))).toBe(false);
    expect(hrefs).toContain("/certification#controles");
    expect(hrefs).toContain("/modules/estimation?onglet=coefficients");
  });

  it("ne propose plus que synthèse, exigences et changements", () => {
    wrap(<DossierV11Page />, "/dossier-grid-v11/synthese", "/dossier-grid-v11/:section");
    const nav = screen.getByRole("navigation", { name: "Sections du dossier" });
    expect(Array.from(nav.querySelectorAll("a")).map((a) => a.textContent)).toEqual(["Synthèse", "Exigences & décisions", "Changements apportés"]);
  });
});

describe("panneaux", () => {
  it("coefficients : absent affiché « — », jamais 0", () => {
    wrap(<CoefficientsPanel batch={{ id: 1, k_reseau: "1.0108", s_saison: null } as never} />, "/");
    expect(screen.getByText("1.0108")).toBeTruthy();
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });

  it("contrôles : ouverts par #controles, couverture à côté de la conformité, non calculable = —", async () => {
    wrap(<ControlesCertificationPanel batchId={7} />, "/certification#controles");
    expect(await screen.findByText("75.0 %")).toBeTruthy();          // couverture de la campagne
    expect(screen.getByText("Conformité").nextElementSibling?.textContent).toBe("—");
    expect(screen.getByText("PS 34 ≠ 44")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Contrôles de certification/ }));
    expect(screen.queryByText("PS 34 ≠ 44")).toBeNull();               // refermable
  });
});
