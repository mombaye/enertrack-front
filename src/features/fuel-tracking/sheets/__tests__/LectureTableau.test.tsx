// Note de l'Energy Desk du 31/12/2026 : filtres, totaux, tri, urgence, formules, incohérences et options du tableau « Sites à traiter ».
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { blocsTableau, lignesTableauDetaille, OutputFormatTable } from "../OutputFormatTable";
import { ColumnFilterMenu } from "../ColumnFilterMenu";
import { estMoyenne, teinte, texteFiltre, titreCourt } from "../lectureTableau";
import type { ConsoRow, LigneTotaux } from "@/services/fuelTracking";

const texte = (e: Element | null | undefined) => (e?.textContent ?? "").replace(/[\u202f\u00a0]/g, " ");
const titre = (e: Element | null | undefined) => (e?.getAttribute("title") ?? "").replace(/[\u202f\u00a0]/g, " ");
const ligne = (id: string, x: Record<string, unknown> = {}) => ({
  site_id: id, site_name: `Site ${id}`, zone: "Kolda", boost: null, stock: { bilan_id: null }, inventaire: { region: "Kolda" }, estimation_theorique: {}, analyse_mensuelle: {}, analyse_target: {}, estimation_stock: {},
  ravitaillement: { eydon_l: 0, carte_total_l: 0, ajout_l: 0, retrait_l: 0, vole_retenu_l: 0, vidange_retenu_l: 0 }, analyse_variation: {}, moteur: { type: "MOIS", conso_l: 1 }, ...x }) as unknown as ConsoRow;
// MBR_1197 de la note : théorique du mois 622,15 L, DELTA −109,0 L calculé du 30/11 au 22/12
const MBR = ligne("MBR_1197", {
  fin_periode: { etat: "Fermée", niveau: "vert", jours: null, depuis: "2026-12-22", motif: "relevé de fin du 22/12/2026" },
  stock_final_terrain: { date: "2026-12-22", retenue_l: 100 }, ravitaillement: { eydon_l: 700, carte_total_l: 0, ajout_l: 0, retrait_l: 0, vole_retenu_l: 0, vidange_retenu_l: 0 },
  estimation_theorique: { tm_retenu_h: 193.6, cph_l_h: 3.2136, conso_theorique_l: 622.15 },
  analyse_variation: { variation_mesuree_l: 600, theorique_mesuree_l: 491, delta_mesure_l: -109, tolerance_l: 50, seuil_certification_l: 50,
    variation_mesuree_base: { debut: "2026-11-30", fin: "2026-12-22", stock_debut_l: 200, entrees_l: 500, pertes_l: 0, stock_fin_l: 100 } },
  moteur: { type: "MOIS", conso_l: 600, mesure: { debut: "2026-11-30", fin: "2026-12-22" }, theorique_detail: { du: "2026-12-01", au: "2026-12-31" } },
});
const DBL = ligne("DBL_0069", {
  fin_periode: { etat: "Ouverte, 46 j et plus", niveau: "rouge", jours: 56, depuis: "2026-11-05", motif: "dernier relevé réel le 05/11/2026" }, stock_final_terrain: { date: null, retenue_l: 50 },
  estimation_theorique: { tm_dg_on_h: 0 }, incoherences: { nb: 1, codes: "D8", liste: [{ code: "D8", colonnes: ["estimation_theorique.tm_dg_on_h"], motif: "0 h de marche, mais 5 h retenues" }] },
});
const T = { stock_final_terrain: { retenue_l: { total: 150, sites: 2 } }, estimation_theorique: { cph_l_h: { total: null, sites: 1, moyenne: 3.2136 }, conso_theorique_l: { total: 622.15, sites: 1 } },
  incoherences: { codes: { total: 1, sites: 1, comptage: true } }, fin_periode: { etat: { total: 1, sites: 2, oui: true, valeur: "fermée(s)" } } };
const TOTAUX: LigneTotaux[] = [{ cle: "tableau", libelle: "Total (2)", sites: 2, totaux: T }];
type P = Partial<Parameters<typeof OutputFormatTable>[0]>;
const afficher = (x: P = {}) => render(<OutputFormatTable rows={[MBR, DBL]} onDetail={vi.fn()} totauxLignes={TOTAUX} seuilsUrgence={{ ambre: 31, rouge: 46 }} {...x} />);
const entetes = () => [...screen.getAllByRole("row").find((r) => within(r).queryByText("ID du site"))!.children] as HTMLElement[];
const rang = (h: string) => { const k = entetes().findIndex((c) => c.dataset.titre === h); expect(k, h).toBeGreaterThan(0); return k; };
const cellule = (id: string, h: string) => screen.getByRole("button", { name: `Voir le détail du site ${id}` }).closest("tr")!.children[rang(h)] as HTMLElement;
const total = (h: string) => screen.getByRole("rowheader", { name: "Total (2)" }).closest("tr")!.children[rang(h)] as HTMLElement;
const THEO = "Consommation théorique (L)", FIN = "Fin de période";
beforeEach(() => localStorage.clear());

describe("F2 : filtres", () => {
  const V = [{ valeur: "Kolda", nb: 3 }, { valeur: "Thiès", nb: 2 }];
  it("Entrée valide la recherche, Échap annule", async () => {
    const onApply = vi.fn(), onClose = vi.fn();
    render(<ColumnFilterMenu title="Région" anchor={new DOMRect()} selected={undefined} load={async () => V as never} onApply={onApply} onClose={onClose} />);
    await screen.findByText("Kolda");
    const champ = screen.getByRole("textbox");
    fireEvent.change(champ, { target: { value: "kol" } });
    fireEvent.keyDown(champ, { key: "Enter" });
    expect(onApply).toHaveBeenCalledWith(["Kolda"]);
    fireEvent.keyDown(champ, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });
  it("chaque filtre actif est écrit au-dessus du tableau et se retire d'un clic", () => {
    const onColFilter = vi.fn();
    afficher({ colFilters: { "inventaire.region": ["Kolda", "Thiès", "Matam"], "fin_periode.etat": ["Fermée"] }, onColFilter, loadValues: vi.fn(async () => []) });
    const g = screen.getByRole("group", { name: "Filtres et tri en cours" });
    expect(texte(g)).toContain("Kolda et 2 autres");
    expect(texte(g)).toContain("Stock final · Fin de période : Fermée");
    fireEvent.click(within(g).getByRole("button", { name: "Retirer le filtre Stock final · Fin de période" }));
    expect(onColFilter).toHaveBeenCalledWith("fin_periode.etat", null);
  });
  it("texte d'un filtre", () => {
    expect([["sauf:"], ["sauf:Site Hors Scope ESCO"], ["plage:<0"], ["A", "B"]].map(texteFiltre)).toEqual(["non vide", "sauf Site Hors Scope ESCO", "négatif", "A, B"]);
  });
});

describe("F3 : ligne Total", () => {
  it("entre le bandeau et les en-têtes, figée comme eux", () => {
    const { container } = afficher();
    const lignes = [...container.querySelectorAll("thead tr")];
    expect(lignes.map((l) => l.getAttribute("aria-label") ?? "")).toEqual(["", "Total (2)", ""]);
    const haut = lignes.map((l) => parseInt((l.children[2] as HTMLElement).style.top, 10));
    expect(haut[0]).toBe(0);
    expect(haut[1]).toBeGreaterThan(0);
    expect(haut[2]).toBeGreaterThan(haut[1]);
  });
  it("somme pour un volume, « moy. » pour un CPH, le nombre de sites au survol", () => {
    afficher();
    expect(texte(total(THEO))).toBe("622,2");
    expect(titre(total(THEO))).toContain("somme de 1 site(s)");
    expect(texte(total("CPH théorique (L/h)"))).toBe("moy. 3,21");
    expect(titre(total("CPH théorique (L/h)"))).toContain("moyenne de 1 site(s)");
    expect(texte(total(FIN))).toBe("1 fermée(s) / 2");
  });
  it("une colonne ne s'additionne et ne se moyenne jamais à la fois", () => {
    expect(["estimation_theorique.cph_l_h", "analyse_variation.tolerance_l", "stock_final_sources.compteur_retenu_h", "analyse_target.target_l_j"].every(estMoyenne)).toBe(true);
    expect(["estimation_theorique.conso_theorique_l", "estimation_theorique.tm_retenu_h", "analyse_target.target_mois_l", undefined].some(estMoyenne)).toBe(false);
  });
  it("l'export écrit la moyenne comme telle", () => {
    const l = lignesTableauDetaille([MBR, DBL], TOTAUX, undefined, true);
    expect(JSON.stringify(l).replace(/[\u202f\u00a0]/g, " ")).toContain("moy. 3,21");
  });
});

describe("F4 : tri", () => {
  it("croissant, puis décroissant, puis sans tri, annoncé aux lecteurs d'écran", () => {
    const onTri = vi.fn();
    const a = afficher({ onTri });
    fireEvent.click(within(entetes()[rang(THEO)]).getByRole("button", { name: THEO }));
    expect(onTri).toHaveBeenLastCalledWith("estimation_theorique.conso_theorique_l:asc");
    expect(entetes()[rang(THEO)].getAttribute("aria-sort")).toBe("none");
    for (const [sens, aria, suite] of [["asc", "ascending", "estimation_theorique.conso_theorique_l:desc"], ["desc", "descending", null]] as const) {
      a.rerender(<OutputFormatTable rows={[MBR, DBL]} onDetail={vi.fn()} totauxLignes={TOTAUX} onTri={onTri} tri={`estimation_theorique.conso_theorique_l:${sens}`} />);
      expect(entetes()[rang(THEO)].getAttribute("aria-sort")).toBe(aria);
      fireEvent.click(within(entetes()[rang(THEO)]).getByRole("button", { name: THEO }));
      expect(onTri).toHaveBeenLastCalledWith(suite);
    }
    fireEvent.click(screen.getByRole("button", { name: "Retirer le tri" }));
    expect(onTri).toHaveBeenLastCalledWith(null);
  });
});

describe("F6 : jours sans relevé réel", () => {
  it("pastille, barre à gauche de l'ID et légende avec les seuils du serveur", () => {
    afficher();
    expect([texte(cellule("MBR_1197", FIN)), texte(cellule("DBL_0069", FIN))]).toEqual(["Fermée · 22/12", "Ouverte · 56 j"]);
    const id = (s: string) => screen.getByRole("button", { name: `Voir le détail du site ${s}` }).closest("td")!;
    expect(id("DBL_0069").style.boxShadow).toMatch(/inset 5px 0/);
    expect(id("DBL_0069").style.boxShadow).not.toBe(id("MBR_1197").style.boxShadow);
    const legende = texte(screen.getByRole("note", { name: "Légende du tableau" }));
    for (const x of ["moins de 31 j", "31 à 45 j", "46 j et plus"]) expect(legende).toContain(x);
  });
  it("sans information du serveur : n.d., jamais une couleur inventée", () => {
    afficher({ rows: [ligne("SANS")] });
    expect(texte(cellule("SANS", FIN))).toBe("n.d.");
    expect(screen.getByRole("button", { name: "Voir le détail du site SANS" }).closest("td")!.style.boxShadow).toBe("");
  });
});

describe("F9 : formule et base du calcul", () => {
  const infobulles = (h: string) => [cellule("MBR_1197", h), ...cellule("MBR_1197", h).querySelectorAll("[title]")].map(titre).join("\n");
  it("le DELTA dit qu'il compare les mêmes jours, pas la colonne du mois", () => {
    afficher();
    const h = entetes().map((e) => e.dataset.titre ?? "").find((x) => x.startsWith("DELTA"))!;
    const t = infobulles(h);
    expect(t).toContain("DELTA = théorique 491,0 − variation 600,0 = -109,0 L");
    expect(t).toContain("entre les relevés réels du 30/11/2026 et du 22/12/2026");
    expect(t).toContain("(622,2 L) couvre tout le mois");
    expect(texte(cellule("MBR_1197", h))).toContain("du 30/11 au 22/12");
  });
  it("la variation nomme les litres du mois hors des deux relevés ; la théorique, tout le mois", () => {
    afficher();
    const h = entetes().map((e) => e.dataset.titre ?? "").find((x) => x.startsWith("Variation de stock mesurée"))!;
    expect(infobulles(h)).toContain("stock de départ 200,0 + entrées nettes 500,0 − pertes qualifiées 0,0 − stock de fin 100,0 = 600,0 L");
    expect(infobulles(h)).toContain("200,0 L d'écart, à des dates hors de ces deux relevés");
    expect(infobulles(THEO)).toContain("193,60 h × CPH 3,21 L/h = 622,2 L");
    expect(infobulles(THEO)).toContain("tout le mois affiché, du 01/12/2026 au 31/12/2026");
  });
});

describe("F10 : incohérences", () => {
  it("case encadrée avec sa raison, compteur qui filtre", () => {
    const onColFilter = vi.fn();
    const a = afficher({ onColFilter, colFilters: {}, loadValues: vi.fn() });
    const c = cellule("DBL_0069", entetes()[[...entetes()].findIndex((e) => /day_dg_on/i.test(e.dataset.titre ?? "") && !/isibilit/.test(e.dataset.titre ?? ""))].dataset.titre!);
    expect(c.style.boxShadow).toContain("inset");
    expect(titre(c)).toBe("Incohérence : 0 h de marche, mais 5 h retenues");
    fireEvent.click(screen.getByRole("button", { name: /Sites avec incohérence : 1/ }));
    expect(onColFilter).toHaveBeenLastCalledWith("incoherences.codes", ["sauf:"]);
    a.unmount();
    afficher({ onColFilter, colFilters: { "incoherences.codes": ["sauf:"] }, loadValues: vi.fn() });
    fireEvent.click(screen.getByRole("button", { name: /Sites avec incohérence : 1/ }));
    expect(onColFilter).toHaveBeenLastCalledWith("incoherences.codes", null);
  });
});

describe("Options d'affichage", () => {
  it("F5 : colonnes vides masquées, comptées, et une colonne filtrée reste visible", () => {
    const a = afficher();
    const n = entetes().length;
    fireEvent.click(screen.getByRole("checkbox", { name: /Masquer les colonnes vides/ }));
    const apres = entetes().length;
    expect(apres).toBeLessThan(n);
    expect(screen.getByRole("checkbox", { name: new RegExp(`\\(${n - apres} masquées\\)`) })).toBeTruthy();
    expect(rang(THEO)).toBeGreaterThan(0);
    a.unmount();
    afficher({ colFilters: { "estimation_theorique.fabricant_ge": ["FG Wilson"] }, onColFilter: vi.fn(), loadValues: vi.fn() });      // réglage retenu
    expect(entetes().length).toBe(apres + 1);
  });
  it("F7 : barres en litres seulement, rouge au-delà du seuil, et elles se coupent", () => {
    afficher();
    const h = entetes().map((e) => e.dataset.titre ?? "").find((x) => x.startsWith("DELTA"))!;
    expect(cellule("MBR_1197", h).style.backgroundImage).toMatch(/224, 133, 133|#e08585/i);
    expect(cellule("MBR_1197", THEO).style.backgroundSize).toContain("100%");
    expect(cellule("MBR_1197", "CPH théorique (L/h)").style.backgroundImage).toBe("");
    fireEvent.click(screen.getByRole("checkbox", { name: "Barres" }));
    expect(cellule("MBR_1197", THEO).style.backgroundImage).toBe("");
  });
  it("F13 et F14 : aller à un bloc replié le déplie ; deux colonnes figées à côté de l'ID", () => {
    afficher();
    fireEvent.click(screen.getByRole("button", { name: "Tout replier" }));
    const nav = screen.getByRole("navigation", { name: "Blocs du tableau" });
    expect(texte(within(nav).getByRole("link", { name: /Stock final/ }))).toContain("150 L");
    fireEvent.click(within(nav).getByRole("link", { name: /Stock final/ }));
    expect(entetes().filter((e) => e.dataset.titre === FIN).length).toBe(1);
    fireEvent.click(screen.getByRole("checkbox", { name: /Figer fin de période/ }));
    expect(entetes().filter((e) => e.dataset.titre === FIN).length).toBe(2);
    expect([entetes()[1].dataset.titre, entetes()[1].style.position, entetes()[1].style.left]).toEqual([FIN, "sticky", "150px"]);
  });
  it("un réglage illisible du navigateur ne casse rien", () => {
    localStorage.setItem("fuel-tableau-options", "{pas du json");
    afficher();
    expect((screen.getByRole("checkbox", { name: "Barres" }) as HTMLInputElement).checked).toBe(true);
  });
});

describe("F1 et F12 : couleurs et titres", () => {
  it("un titre court par colonne, sans doublon trompeur, titre complet au survol", () => {
    for (const mu of [true, false]) for (const b of blocsTableau({ libelle_n: "Décembre 2026", libelle_n1: "Novembre 2026" } as never, mu)) {
      const courts = b.cols.map((c) => titreCourt(c.h, c.f));
      expect(courts.filter((x, i) => courts.indexOf(x) !== i), b.court).toEqual([]);
      expect(courts.every((x) => x.length > 1)).toBe(true);
    }
    afficher({ onTri: vi.fn() });
    expect(titre(within(entetes()[rang(THEO)]).getByRole("button", { name: THEO }))).toContain(THEO);
  });
  it("teintes opaques", () => {
    expect([teinte("#000000", 0), teinte("#000000", 1), teinte("#1F7A4D", 0.09)]).toEqual(["rgb(255, 255, 255)", "rgb(0, 0, 0)", "rgb(235, 243, 239)"]);
  });
});
