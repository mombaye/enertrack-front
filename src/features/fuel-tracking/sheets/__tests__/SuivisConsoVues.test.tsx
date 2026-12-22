import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { drillSites, FicheSite, OngletAQualifier, OngletCertification, OngletRepartition, simuler, SyntheseAnalyses, SyntheseInventaire } from "../SuivisConsoVues";
import type { ConsoRow, DroitsFuel } from "@/services/fuelTracking";

type A = "Conforme" | "En écart" | "Variation négative" | null;
type O = { theo?: number; varia?: number; cert?: string; volRetenu?: number; vol?: number; topo?: string; h?: number; zone?: string; bilan?: number | null };
const site = (id: string, a1: A, a2: A, a3: A, o: O = {}) => ({
  site_id: id, site_name: `Nom ${id}`, zone: o.zone ?? "Z", typologie: "T", typologie_energie: o.topo ?? "GE", cph: { runtime_h: o.h ?? null },
  target: { periode_l: null }, stock: { bilan_id: o.bilan ?? null, action: "" }, certification: { date: null },
  analyse_variation: { alerte: a1, conso_theorique_retenue_l: o.theo ?? null, variation_l: o.varia ?? null,
    certification: o.cert ? { statut: o.cert, motif: "écart hors seuil", seuil_l: 50 } : null },
  analyse_mensuelle: { alerte: a2 }, analyse_target: { alerte: a3 },
  ravitaillement: o.volRetenu != null || o.vol != null ? { vole_retenu_l: o.volRetenu ?? 0, vidange_retenu_l: 0, vole_l: o.vol ?? 0, fuite_l: 0 } : undefined,
}) as unknown as ConsoRow;
const droits = (role: DroitsFuel["role_fuel"], tout = false): DroitsFuel => ({ role_fuel: role, mode: "strict",
  actions: { valider_quantite: tout, valider_cph: tout, corriger_referentiel: tout, envoyer_demande: tout || role === "FUEL_MANAGER", importer: tout, certifier: tout || role === "ENERGY_DESK_LOCAL" } });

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
  it("analyse 1 : théorique, variation et delta sur le périmètre commun", () => {
    const r = [site("A", "Conforme", null, null, { theo: 100, varia: 110 }), site("B", "En écart", null, null, { theo: 200, varia: 400 }), site("C", null, null, null, { theo: 50 })];
    render(<SyntheseAnalyses rows={r} seuils={[]} onSite={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /1 · Stock vs théorique/ }));
    const dlg = screen.getByRole("dialog");
    expect(dlg.textContent).toContain("350 L");             // théorique retenue : 100 + 200 + 50
    expect(dlg.textContent).toContain("510 L");             // variation : 110 + 400
    expect(dlg.textContent).toContain("−210 L");            // delta sur A et B : 300 − 510
    expect(dlg.textContent).toContain("2 sites où les deux valeurs existent");
    expect(dlg.textContent).toContain("+70 %");
  });
  it("analyse 2 : totaux, delta et contrôle de cohérence du périmètre", () => {
    const m = (id: string, a: A, est: number | null, eq: number | null, moy: number | null) => {
      const r = site(id, null, a, null) as unknown as Record<string, unknown>;
      return { ...r, analyse_mensuelle: { alerte: a, mois_n_libelle: "octobre 2026", mois_n1_libelle: "septembre 2026", jours_mois_n: 31,
        estimation_mois_l: est, equivalent_n1_l: eq, delta_l: est != null && eq != null ? est - eq : null, conso_moyenne_l_j: moy } } as unknown as ConsoRow;
    };
    const r = [m("A", "Conforme", 300, 200, 10), m("B", "En écart", 100, null, 3), m("C", "Variation négative", 50, 150, 2)];
    render(<SyntheseAnalyses rows={r} seuils={[]} onSite={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /2 · Mois vs mois précédent/ }));
    const dlg = screen.getByRole("dialog");
    expect(dlg.textContent).toContain("Estimation octobre 2026");
    expect(dlg.textContent).toContain("Équivalent septembre 2026 sur 31 j");
    expect(dlg.textContent).toContain("450 L");                     // 300 + 100 + 50
    expect(dlg.textContent).toContain("350 L");                     // 200 + 150
    expect(dlg.textContent).toContain("15 L/j");
    expect(dlg.textContent).toContain("Incohérence450 L − 350 L = +100 L, mais le total affiché est 0 L");   // delta sur A et C seulement
    expect(dlg.textContent).toContain("Afficher les totaux et le delta sur le même périmètre de sites.");
  });
  it("analyse 3 : target, estimation, delta et sites sans target", () => {
    const m = (id: string, a: A, target: number | null, est: number | null) => {
      const r = site(id, null, null, a) as unknown as Record<string, unknown>;
      return { ...r, analyse_target: { alerte: a, mois_n_libelle: "octobre 2026", target_mois_l: target, target_l_j: target == null ? null : target / 31,
        estimation_mois_l: est, delta_l: target != null && est != null ? target - est : null } } as unknown as ConsoRow;
    };
    const r = [m("A", "Conforme", 310, 300), m("B", "En écart", 620, 200), m("C", null, null, 100)];
    render(<SyntheseAnalyses rows={r} seuils={[]} onSite={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /3 · Estimation vs target/ }));
    const dlg = screen.getByRole("dialog");
    expect(dlg.textContent).toContain("930 L");                     // target : 310 + 620
    expect(dlg.textContent).toContain("600 L");                     // estimation : 300 + 200 + 100
    expect(dlg.textContent).toContain("+430 L");                    // delta sur A et B
    expect(dlg.textContent).toContain("30 L/j");
    expect(dlg.textContent).toContain("Seuls 2 sites sur 3 ont un target.");
    expect(dlg.textContent).toContain("Restreindre le total (B) aux 2 sites qui ont un target.");
    expect(dlg.textContent).toContain("1 sites sans target (n.d.) : 33 % du parc");
  });
  it("détail par site d'une analyse, filtré par verdict", () => {
    render(<SyntheseAnalyses rows={rows} seuils={[]} onSite={vi.fn()} />);
    expect(screen.queryByRole("dialog")).toBeNull();                       // l'analyse s'ouvre dans une fenêtre au clic sur son indicateur
    fireEvent.click(screen.getByRole("button", { name: /1 · Stock vs théorique/ }));
    expect(screen.getByRole("dialog", { name: "Analyse 1 · Stock vs théorique" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Détail par site" }));
    fireEvent.click(screen.getByRole("button", { name: /^En écart · 2$/ }));
    expect(screen.getByText("Théorique retenue (L)")).toBeTruthy();
    expect(screen.getAllByText("Non certifié · écart hors seuil")).toHaveLength(2);
  });
});

describe("À qualifier", () => {
  const rows = [site("X", null, null, null, { theo: 100, varia: 400, cert: "NON_CERTIFIE", volRetenu: 120, vol: 150 }),
    site("Y", null, null, null, { theo: 100, varia: 200, cert: "NON_CERTIFIE" }),
    site("Z", null, null, null, { theo: 300, varia: 100, cert: "NON_CERTIFIE" }),
    site("W", null, null, null, { theo: 100, varia: 102, cert: "CERTIFIE" })];
  it("variation brute − théorique > seuil, triés par plafond", () => {
    render(<OngletAQualifier rows={rows} droits={droits("SUPPORT_REGIONAL")} onSite={vi.fn()} />);
    expect(screen.getAllByRole("row").slice(2).map((r) => r.querySelector("td")!.textContent)).toEqual(["X", "Y"]);   // 2 lignes d'en-tête (groupes + colonnes)
    expect(screen.getByText("Plafond qualifiable").parentElement!.textContent).toContain("520 L");   // (520 − 100) + (200 − 100)
    expect(screen.getByText("Pertes ENOC proposées").parentElement!.textContent).toContain("150 L");
    expect(screen.getAllByText("Support régional Energy Desk").length).toBeGreaterThan(0);
  });
  it("seul l'Energy Desk Manager local peut décider ; le Fuel Manager ne valide pas", () => {
    const { unmount } = render(<OngletAQualifier rows={rows} droits={droits("FUEL_MANAGER")} onSite={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "X" }));
    expect(screen.getByRole("button", { name: "Valider la perte" }).getAttribute("title")).toContain("Réservé");
    expect((screen.getByRole("button", { name: "Demander la qualification…" }) as HTMLButtonElement).disabled).toBe(false);
    unmount();
    render(<OngletAQualifier rows={rows} droits={droits("ENERGY_DESK_LOCAL")} onSite={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "X" }));
    expect(screen.getByRole("button", { name: "Valider la perte" }).getAttribute("title")).toContain("lot P");
    expect(screen.getByText(/Votre profil peut valider ou refuser/)).toBeTruthy();
  });
});

describe("Certification", () => {
  it("simulateur : même résultat avec la règle en vigueur, garde-fou petits sites", () => {
    expect(simuler([[1000, 960], [1000, 900], [20, 70], [100, -5]], { sF: 50, sP: 5, gOn: true, gMin: 100, rMin: 0.5, rMax: 1.5 })).toEqual({ c: 1, e: 2, n: 1 });
    expect(simuler([[20, 70]], { sF: 50, sP: 5, gOn: false, gMin: 100, rMin: 0.5, rMax: 1.5 })).toEqual({ c: 1, e: 0, n: 0 });
    render(<OngletCertification d={undefined} rows={[site("A", null, null, null, { theo: 1000, varia: 960 }), site("B", null, null, null, {})]} peutProposer={false} />);
    expect(screen.getByText(/même résultat que la règle en vigueur : 1 sites certifiés sur 2/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Proposer cette règle (validation Energy Desk)" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("Détail des chiffres", () => {
  it("sépare écart hors seuil et variation négative", () => {
    const rows = [site("A", null, null, null, { theo: 100, varia: 300, cert: "NON_CERTIFIE" }), site("B", null, null, null, { theo: 100, varia: -20, cert: "NON_CERTIFIE" }),
      site("C", null, null, null, { theo: 100, varia: 100, cert: "CERTIFIE" }), site("D", null, null, null, {})];
    expect(drillSites(rows, "ecart").map((x) => x.r.site_id)).toEqual(["A"]);
    expect(drillSites(rows, "neg").map((x) => x.r.site_id)).toEqual(["B"]);
    expect(drillSites(rows, "cert").map((x) => x.r.site_id)).toEqual(["C"]);
    expect(drillSites(rows, "ncalc").map((x) => x.r.site_id)).toEqual(["D"]);
  });
});

describe("Répartition", () => {
  it("exclut les variations négatives des sommes et filtre au clic", () => {
    const onFiltre = vi.fn();
    render(<OngletRepartition rows={[site("A", null, null, null, { theo: 100, varia: 90, zone: "DAKAR" }), site("B", null, null, null, { theo: 50, varia: -10, zone: "DAKAR" })]} onFiltre={onFiltre} />);
    const l = screen.getByText("DAKAR").closest("tr")!;
    expect(l.textContent).toContain("90 %");
    fireEvent.click(l);
    expect(onFiltre).toHaveBeenCalledWith("zone", "DAKAR");
  });
});

describe("Fiche site", () => {
  it("certification manuelle : motif + justification ≥ 15 caractères, réservée aux droits", async () => {
    const onCertifier = vi.fn().mockResolvedValue(undefined);
    const r = site("S1", null, null, null, { theo: 100, varia: 300, cert: "NON_CERTIFIE", bilan: 42 });
    const { unmount } = render(<FicheSite row={r} droits={droits("SUPPORT_REGIONAL")} onClose={vi.fn()} onFicheComplete={vi.fn()} onCertifier={onCertifier} />);
    expect((screen.getByRole("button", { name: "Certifier manuellement…" }) as HTMLButtonElement).disabled).toBe(true);
    unmount();
    render(<FicheSite row={r} droits={droits("ENERGY_DESK_LOCAL")} onClose={vi.fn()} onFicheComplete={vi.fn()} onCertifier={onCertifier} />);
    fireEvent.click(screen.getByRole("button", { name: "Certifier manuellement…" }));
    const ok = screen.getByRole("button", { name: "Certifier avec justification" }) as HTMLButtonElement;
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "Compteur horaire figé ou faux" } });
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "trop court" } });
    expect(ok.disabled).toBe(true);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Compteur bloqué depuis le 3/11, vu sur site" } });
    fireEvent.click(ok);
    await waitFor(() => expect(onCertifier).toHaveBeenCalledWith(42, "Compteur horaire figé ou faux — Compteur bloqué depuis le 3/11, vu sur site"));
    expect((screen.getByRole("button", { name: "Demander un relevé" }) as HTMLButtonElement).disabled).toBe(true);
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
