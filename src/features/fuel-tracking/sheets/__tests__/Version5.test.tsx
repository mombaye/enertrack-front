// Version 5 du 29/12/2026 (Energy Desk) : tableau détaillé (C7, C8, C10, C11, A9, A11), fiche site (A10) et compteurs (A1, A7).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { attention, blocsTableau, lignesTableauDetaille, OutputFormatTable } from "../OutputFormatTable";
import { ColumnFilterMenu } from "../ColumnFilterMenu";
import { FicheSite, perimetreLib, SitesCompact } from "../SuivisConsoVues";
import { Perimetre, VueEnsemble } from "../VueEnsemble";
import type { ConsoRow, DroitsFuel, LigneTotaux, VueEnsembleData } from "@/services/fuelTracking";

const VIDE = { date: null, retenue_l: null, source: null, terrain_l: null, gardiennage_l: null, fms_l: null, motif: null };
const ligne = (id: string, x: Record<string, unknown> = {}) => ({
  site_id: id, site_name: `Site ${id}`, zone: "Kolda", boost: null, stock: { bilan_id: null }, ravitaillement: { eydon_l: 0, carte_total_l: 0, ajout_l: 0, retrait_l: 0, vole_retenu_l: 0, vidange_retenu_l: 0 },
  inventaire: { statut_facture_ge: "Site facturé avec GE", coherence_inventaire: "Cohérent" }, stock_initial_sources: { retenue_l: 100.26 }, stock_final_sources: { retenue_l: 100.26 },
  estimation_theorique: {}, analyse_mensuelle: {}, analyse_target: {}, estimation_stock: { stock_debut_mois_l: 100.26, stock_debut_statut: "STOCK FIGÉ AU 1ER", stock_fin_mois_l: 84.76, stock_fin_statut: "ESTIMÉ PROJETÉ depuis la clôture (−31 j)" }, tickets_refuses: { nb: 0, liste: [], libelle: "0", motifs: null },
  ...x }) as unknown as ConsoRow;
const theorique_detail = { litres: 15.5, heures: 5.9, cph_l_h: 2.62, source: "FMS", du: "2026-12-01", au: "2026-12-31" };
// Période ouverte : aucun relevé de fin, conso projetée
const BALOU = ligne("BKL_0098", {
  stock_initial_terrain: { ...VIDE, date: "2026-11-19", retenue_l: 106.1, source: "Clôture de novembre (CK)", ref: "colonne CK" },
  stock_final_terrain: { ...VIDE, source: "PÉRIODE OUVERTE (42 j depuis le dernier relevé)", jours_ouverts: 42, motif: "aucun relevé valable entre le 16/12/2026 et le 05/01/2027" },
  dernier_releve: { date: "2026-12-10", quantite_l: 205, source: "Ticket refueling (niveau après)", ref: "FUEL-1", mention: null, ferme_le_mois: false,
    remarque: "trop tôt pour fermer le mois : relevé attendu entre le 16/12/2026 et le 05/01/2027", fms_date: "2026-12-28", fms_l: 188 },
  analyse_variation: { conso_theorique_retenue_l: 15.5, variation_l: 15.5, conso_declaree_l: 15.5, variation_mesuree_l: null, variation_mesuree_motif: "n.d. — borne estimée : aucun relevé réel de fin", delta_mesure_l: null,
    taux_projection_l_j: 0.5, taux_projection_source: "conso du mois précédent ÷ jours", alerte: null, certification: { statut: "NON_CALCULABLE", libelle: "Période ouverte" } },
  analyse_mensuelle: { alerte: null, alerte_nd: "conso non mesurée", alerte_detail: "Conso non mesurée." }, analyse_target: { alerte: null, alerte_nd: "conso non mesurée" },
  moteur: { type: "MOIS", conso_l: 15.5, conso_comparee_l: 15.5, conso_theorique_l: 15.5, conso_estimee: true, mesurable: false, borne_estimee: true, borne_estimee_motif: "aucun relevé réel ne ferme la période", conso_mesuree: false, theorique_detail },
});
const MESURE = ligne("MES_0001", {
  inventaire: { statut_facture_ge: "Site facturé sans GE", coherence_inventaire: "À vérifier", coherence_motif: "stock au 1er de 505 L, alors que le statut est « Site facturé sans GE »" },
  stock_initial_terrain: { ...VIDE, date: "2026-12-04", retenue_l: 200, source: "Clôture de novembre (CK)" },
  stock_final_terrain: { ...VIDE, date: "2026-12-28", retenue_l: 205, gardiennage_l: 205, source: "Ticket refueling (niveau après)", mention: "livraison non confirmée" },
  tickets_refuses: { nb: 1, liste: [{ ref: "FUEL-261214-AJ", jour: "2026-12-17", motif: "niveau après incohérent (écart −190 L)" }], libelle: "1 : FUEL-261214-AJ (17/12)", motifs: "niveau après incohérent (écart −190 L)" },
  analyse_variation: { conso_theorique_retenue_l: 600, variation_l: 640, conso_declaree_l: 640, variation_mesuree_l: 595, theorique_mesuree_l: 500, delta_mesure_l: -95, delta_l: -40, alerte: "En écart",
    certification: { statut: "NON_CERTIFIE", libelle: "À qualifier" } },
  estimation_theorique: { p5_ge_arret: true, p5_ge_motif: "GE à l'arrêt : 0 h de marche", tm_retenu_h: 48, tm_plafonne: true, tm_retenu_reserve: true, tm_retenu_reserve_motif: "plafonné à la durée de la période" },
  moteur: { type: "MOIS", conso_l: 640, conso_comparee_l: 640, conso_theorique_l: 600, mesurable: true, ecart_l: 40, conso_mesuree: true, borne_estimee: false },
});
const tot = (n: number) => ({ estimation_stock: { stock_debut_mois_l: { total: n, sites: 2 } }, ravitaillement: { eydon_l: { total: n / 2, sites: 2 } } });
const TOTAUX: LigneTotaux[] = [{ cle: "tableau", libelle: "Total (2)", sites: 2, totaux: tot(200) }, { cle: "hors_tableau", libelle: "Sites hors tableau (263)", sites: 263, note: "GE mobiles", totaux: tot(5000) }];
const afficher = (x: Partial<Parameters<typeof OutputFormatTable>[0]> = {}) => render(<OutputFormatTable rows={[BALOU, MESURE]} onDetail={vi.fn()} totauxLignes={TOTAUX} {...x} />);
/** Cellule d'un site sous un en-tête donné (`rang` : 2e colonne du même nom, comme « Quantité laissée retenue »). */
const cellule = (id: string, titre: RegExp | string, rang = 0) => {
  const colonnes = [...screen.getAllByRole("row").find((r) => within(r).queryByText("ID du site"))!.children].map((c) => (c as HTMLElement).dataset.titre ?? "");      // titre complet, l'écran en montre une forme courte
  const k = colonnes.map((c, i) => [c, i] as const).filter(([c]) => (typeof titre === "string" ? c === titre : titre.test(c)))[rang][1];
  return screen.getByRole("button", { name: `Voir le détail du site ${id}` }).closest("tr")!.children[k].textContent!.trim();
};
beforeEach(() => localStorage.clear());

describe("C7 : relevés réels dans le tableau détaillé", () => {
  beforeEach(() => localStorage.setItem("fuel-tableau-options", JSON.stringify({ finalDetaille: true })));      // colonnes du stock final une par une (F8 les regroupe d'office)
  it("BALOU : relevé du 19/11 au départ, période ouverte à la fin, sans quantité projetée ; le stock projeté reste dans le dernier bloc", () => {
    afficher();
    expect([cellule("BKL_0098", "Date de relevé initiale"), cellule("BKL_0098", "Quantité laissée retenue"), cellule("BKL_0098", "Source de donnée de stock")]).toEqual(["19/11/2026", "106,1", "Clôture de novembre (CK)"]);
    expect([cellule("BKL_0098", "Date de relevé finale"), cellule("BKL_0098", "Quantité laissée retenue", 1), cellule("BKL_0098", "Source de donnée de stock", 1)])
      .toEqual(["", "", "PÉRIODE OUVERTE (42 j depuis le dernier relevé)"]);
    expect([cellule("BKL_0098", /au premier jour du mois/), cellule("BKL_0098", /au dernier jour du mois/)]).toEqual(["100,26STOCK FIGÉ AU 1ER", "84,76ESTIMÉ PROJETÉ depuis la clôture (−31 j)"]);
  });
  it("§ 3.4 : dernier relevé réel connu et Fuel Sensor à part, la date finale reste vide", () => {
    afficher();
    expect(["Dernier relevé réel connu : date", "Dernier relevé réel connu : quantité (L)", "Dernier relevé réel connu : source", "Pourquoi il ne ferme pas le mois",
      "Fuel Sensor, dernier niveau : date (information)", "Fuel Sensor, dernier niveau : quantité (L) (information)"].map((h) => cellule("BKL_0098", h)))
      .toEqual(["10/12/2026", "205", "Ticket refueling (niveau après)", "trop tôt pour fermer le mois : relevé attendu entre le 16/12/2026 et le 05/01/2027", "28/12/2026", "188"]);
    expect(cellule("BKL_0098", "Date de relevé finale")).toBe("");
    expect(cellule("MES_0001", "Dernier relevé réel connu : date")).toBe("n.d.");             // mois pas encore recalculé : n.d., jamais une date inventée
  });
  it("vue simple et fiche site : dates des relevés, « pas encore de relevé » et dernier connu", () => {
    render(<SitesCompact rows={[BALOU, MESURE, ligne("OLD_1", { stock_initial_sources: { date: "2026-10-31", retenue_l: 77 }, stock_final_sources: { date: "2026-11-29", retenue_l: 50 } })]} total={3} onSite={vi.fn()} />);
    const texte = (id: string) => screen.getByRole("button", { name: id }).closest("tr")!.textContent!.replace(/[\u202f\u00a0]/g, " ");
    expect(texte("BKL_0098")).toMatch(/19\/11\/2026106 L.*Pas encore de relevédernier connu : 10\/12\/2026, 205 L/);
    expect(texte("MES_0001")).toMatch(/04\/12\/2026200 L.*28\/12\/2026205 L/);
    expect(texte("OLD_1")).toMatch(/31\/10\/202677 L.*29\/11\/202650 L/);                       // novembre et avant : relevés du fichier, comme avant
    const [groupes, titres] = screen.getAllByRole("row");
    const large = (tr: HTMLElement) => [...tr.children].reduce((n, c) => n + (c as HTMLTableCellElement).colSpan, 0);
    expect([large(groupes), large(titres)]).toEqual([15, 15]);
    expect(screen.getByRole("button", { name: "BKL_0098" }).closest("tr")!.children.length).toBe(15);
  });
  it("fiche site : relevés réels de la cuve", () => {
    render(<FicheSite row={BALOU} droits={undefined} onClose={vi.fn()} onFicheComplete={vi.fn()} onCertifier={vi.fn()} />);
    const bloc = screen.getByText(/Départ · 19/).parentElement!.parentElement!.textContent!;
    for (const x of ["Départ · 19/11/2026", "Finpas encore de relevé", "Dernier connu · 10/12/2026 (Ticket refueling (niveau après))", "Fuel Sensor · 28/12/2026, pour information", "trop tôt pour fermer le mois"]) expect(bloc).toContain(x);
  });
  it("relevé de fin non confirmé, ticket refusé et son motif", () => {
    afficher();
    expect(cellule("MES_0001", "Source de donnée de stock", 1)).toBe("Ticket refueling (niveau après)livraison non confirmée");
    expect([cellule("MES_0001", "Tickets refusés comme borne"), cellule("MES_0001", "Motif du refus")]).toEqual(["1 : FUEL-261214-AJ (17/12)", "niveau après incohérent (écart −190 L)"]);
    expect([cellule("BKL_0098", "Tickets refusés comme borne"), cellule("BKL_0098", "Motif du refus")]).toEqual(["0", "—"]);
  });
  it("avant décembre 2026 : les blocs du fichier, sans les colonnes de la chaîne terrain", () => {
    afficher({ rows: [ligne("OLD_1", { stock_initial_sources: { date: "2026-10-31", retenue_l: 77 } })], moteurUnique: false });
    expect([cellule("OLD_1", "Date de Relevé Initiale"), cellule("OLD_1", "Quantité laissée retenue")]).toEqual(["31/10/2026", "77"]);
    expect(screen.queryByText("Tickets refusés comme borne")).toBeNull();
    expect(screen.getByText("Variation de stock considérée (L)")).toBeTruthy();
  });
});

describe("C8 et C10 : chaque grandeur sous son nom, pas de verdict sans mesure", () => {
  it("borne estimée : variation mesurée vide, DELTA n.d., taux et source affichés, aucun « théorique » hors de h × CPH", () => {
    afficher();
    expect(cellule("BKL_0098", /^Conso déclarée/)).toBe("15,50");
    expect(cellule("BKL_0098", /^Taux de projection/)).toBe("0,5conso du mois précédent ÷ jours");
    expect(cellule("BKL_0098", /^Variation de stock mesurée/)).toBe("");
    expect(cellule("BKL_0098", /^DELTA/)).toBe("n.d. — borne estimée");
    expect(screen.queryByText(/considéréé|Théorique retenue/)).toBeNull();
    expect([cellule("BKL_0098", "Alerte App Fuel", 1), cellule("BKL_0098", "Alerte App Fuel", 2)]).toEqual(["n.d. — conso non mesurée", "n.d. — conso non mesurée"]);
  });
  it("deux relevés réels : la variation mesurée et son écart", () => {
    afficher();
    expect([cellule("MES_0001", /^Variation de stock mesurée/), cellule("MES_0001", /^DELTA/), cellule("MES_0001", /^Taux de projection/)]).toEqual(["595,00", "-95,00 *", "sans projection"]);
  });
  it("C9 : temps de marche plafonné signalé, puissance 5 min « GE à l'arrêt »", () => {
    afficher();
    expect(cellule("MES_0001", "Temps de marche GE retenu")).toBe("48,00 *");
    expect(cellule("MES_0001", /Puissance médiane générateur — méthode 5 min/)).toBe("n.d. — GE à l'arrêt");
  });
});

describe("C11, A9, A11 : totaux, cohérence, présentation", () => {
  it("une ligne par total : lignes affichées, puis sites hors tableau", () => {
    afficher();
    const total = (n: string) => [...screen.getByRole("rowheader", { name: n }).closest("tr")!.children].map((c) => c.textContent).filter(Boolean);
    expect(total("Total (2)")).toEqual(expect.arrayContaining(["100", "200"]));
    expect(total("Sites hors tableau (263)").join(" ")).toMatch(/2.500.*5.000/);
  });
  it("A9 : cohérence de l'inventaire avec son motif", () => {
    afficher();
    expect(cellule("MES_0001", "Cohérence inventaire")).toContain("À vérifier");
    expect(cellule("MES_0001", "Cohérence inventaire")).toContain("stock au 1er de 505 L");
    expect(cellule("BKL_0098", "Cohérence inventaire")).toBe("Cohérent");
  });
  it("replier un bloc le garde à portée de clic et le retient ; les vues par profil ne retirent aucune colonne", () => {
    const a = afficher();
    const n = screen.getAllByRole("columnheader").length;
    fireEvent.click(screen.getByRole("button", { name: /INVENTAIRE/ }));
    expect(screen.queryByText("Cohérence inventaire")).toBeNull();
    expect(screen.getByRole("button", { name: /Inventaire/ }).getAttribute("aria-expanded")).toBe("false");
    a.unmount(); afficher();                                                      // retenu à la visite suivante
    expect(screen.queryByText("Cohérence inventaire")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Fuel Manager" }));
    expect(screen.getByText("Tickets refusés comme borne")).toBeTruthy();
    expect(screen.queryByText("CPH théorique (L/h)")).toBeNull();
    expect(screen.getByRole("button", { name: /GE et théorique/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Toutes les colonnes" }));
    expect(screen.getAllByRole("columnheader").length).toBe(n);
  });
  it("un filtre actif dans un bloc replié reste annoncé ; un réglage illisible du navigateur ne casse rien", () => {
    localStorage.setItem("fuel-tableau-blocs", "{pas du json");
    afficher({ colFilters: { "inventaire.region": ["Kolda"] }, onColFilter: vi.fn(), loadValues: vi.fn() });
    fireEvent.click(screen.getByRole("button", { name: /INVENTAIRE/ }));
    expect(screen.getByRole("button", { name: /Inventaire · filtre actif \(1\)/ })).toBeTruthy();
  });
  it("points d'attention : rouge pour la clôture, orange pour le Fuel Manager, bleu pour l'automatique, toujours avec un texte", () => {
    expect(attention(BALOU)).toEqual([{ niveau: "orange", texte: "Relevé de fin à faire" }]);
    expect(attention(MESURE).map((a) => [a.niveau, a.texte])).toEqual([["rouge", "Écart au-delà du seuil"], ["orange", "1 ticket refusé"], ["bleu", "Temps de marche plafonné à la période"]]);
    expect(attention(ligne("X", { moteur: { type: "MOIS", conso_l: null, hors_chaine: "site sans cuve" } }))).toEqual([]);
    expect(attention(ligne("X", { moteur: { type: "MOIS", conso_l: null } }))).toEqual([{ niveau: "rouge", texte: "Conso non calculable" }]);
    // D8 : 0 h lue alors que la cuve a baissé
    expect(attention(ligne("DBL_0069", { moteur: { type: "MOIS", conso_l: 595 }, estimation_theorique: { tm_non_fiable: true } as never }))).toEqual([{ niveau: "orange", texte: "Temps de marche non fiable" }]);
    expect(attention(ligne("ANCIEN"))).toEqual([]);
    afficher();
    expect(screen.getByRole("note", { name: "Légende du tableau" }).textContent).toContain("bloque la clôture");
    expect(screen.getByText("Écart au-delà du seuil +2")).toBeTruthy();
  });
  it("libellés corrigés, et chaque colonne a un nom unique dans son bloc", () => {
    const { container } = afficher();
    expect(container.textContent).not.toMatch(/Qtité|Nbre|L\/jr|Analysis|considéréé|genset|Fabriquant/);
    for (const mu of [true, false]) for (const b of blocsTableau(undefined, mu)) expect(new Set(b.cols.map((c) => c.h)).size).toBe(b.cols.length);
  });
  it("aucune colonne retirée : 132 avant (142 avec l'ID et les 9 séparations), plus les nouvelles", () => {
    const n = (mu: boolean) => blocsTableau(undefined, mu).reduce((s, b) => s + b.cols.length, 0);
    expect(n(false)).toBe(133);                                       // les 132 + cohérence inventaire
    expect(n(true)).toBe(n(false) + 11);                              // + 2 colonnes de refus + taux de projection + 6 du dernier relevé connu + « Certifiable avec ce seuil » + « Fin de période »
  });
});

describe("Export du tableau détaillé", () => {
  it("mêmes valeurs qu'à l'écran, toutes les colonnes même repliées, « n.d. » jamais 0, lignes de totaux comprises", () => {
    localStorage.setItem("fuel-tableau-blocs", JSON.stringify(["inventaire", "variation"]));
    const x = lignesTableauDetaille([BALOU, MESURE], TOTAUX, undefined, true);
    expect(new Set(x.entetes).size).toBe(x.entetes.length);
    x.lignes.forEach((l) => expect(l.length).toBe(x.entetes.length));
    const v = (k: number, h: string) => x.lignes[k][x.entetes.indexOf(h)];
    expect([v(0, "Stock initial · Date de relevé initiale"), v(0, "Stock initial · Quantité laissée retenue"), v(0, "Stock final · Date de relevé finale"), v(0, "Stock final · Quantité laissée retenue"),
      v(0, "Stock final · Source de donnée de stock")]).toEqual(["19/11/2026", 106.1, "", "", "PÉRIODE OUVERTE (42 j depuis le dernier relevé)"]);
    expect(v(0, "Analyse variation · DELTA (conso théorique − variation mesurée) (L)")).toBe("n.d. — borne estimée");
    expect(v(0, "Analyse variation · Taux de projection (L/jour) et source")).toBe("0,5 L/jour : conso du mois précédent ÷ jours");
    expect(v(0, "Analyse mois précédent · Alerte App Fuel")).toBe("n.d. — conso non mesurée");
    expect(v(0, "GE et théorique · CPH théorique (L/h)")).toBe("n.d.");
    expect([v(1, "Stock final · Motif du refus"), v(1, "Points d'attention")]).toEqual(["niveau après incohérent (écart −190 L)", "Écart au-delà du seuil ; 1 ticket refusé ; Temps de marche plafonné à la période"]);
    expect([x.lignes[2][0], v(2, "Estimation stock · Estimation de la quantité laissée au premier jour du mois")]).toEqual(["Total (2)", 200]);
    expect(x.lignes[3].slice(0, 2)).toEqual(["Sites hors tableau (263)", "GE mobiles"]);
  });
});

describe("Filtre par plage", () => {
  const ouvrir = (valeurs: Array<{ valeur: string; nb: number }>) => {
    const onApply = vi.fn();
    render(<ColumnFilterMenu title="Ajouts" anchor={new DOMRect(10, 10, 100, 20)} selected={undefined} load={async () => valeurs} onApply={onApply} onClose={vi.fn()} />);
    return onApply;
  };
  it("colonne de chiffres : 0, 1 à 100, plus de 100, négatif, avec le nombre de sites", async () => {
    const onApply = ouvrir([{ valeur: "", nb: 4 }, { valeur: "0", nb: 7 }, { valeur: "40.5", nb: 2 }, { valeur: "100", nb: 1 }, { valeur: "250", nb: 3 }]);
    await waitFor(() => expect(screen.getByRole("button", { name: "1 à 100 (3)" })).toBeTruthy());
    expect((screen.getByRole("button", { name: "Négatif (0)" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Plus de 100 (3)" }));
    expect(onApply).toHaveBeenCalledWith(["plage:>100"]);
  });
  it("colonne de texte : pas de plage", async () => {
    ouvrir([{ valeur: "Kolda", nb: 2 }, { valeur: "12", nb: 1 }]);
    await waitFor(() => expect(screen.getByText("Kolda")).toBeTruthy());
    expect(screen.queryByRole("group", { name: "Filtrer par plage" })).toBeNull();
  });
});

describe("A10 : fiche site", () => {
  const fiche = (r: ConsoRow) => render(<FicheSite row={r} droits={{ role: "FUEL_MANAGER", actions: {} } as unknown as DroitsFuel} onClose={vi.fn()} onFicheComplete={vi.fn()} onCertifier={vi.fn()} />).container.textContent!;
  it("borne estimée : le calcul complet de la théorique, « Écart non mesurable — borne estimée », jamais « Pas à qualifier »", () => {
    const t = fiche(BALOU);
    expect(t).toMatch(/Conso théorique \(h × CPH\)15,5.L/);
    expect(t).toMatch(/5,90.h × 2,62.L\/h = 15,5.L \(FMS, du 01\/12\/2026 0 h au 31\/12\/2026 24 h\)/);
    expect(t).toContain("Écart non mesurable — borne estimée : aucun relevé réel ne ferme la période");
    expect(t).not.toMatch(/à qualifier/i);
  });
  it("sans heures ni CPH : le motif, pas de calcul inventé", () => {
    const r = ligne("SANS", { analyse_variation: { conso_theorique_retenue_l: null, variation_l: 40 }, moteur: { type: "ANALYSE", conso_l: 40, theorique_detail: { litres: null, motif: "aucune source de temps de marche" } } });
    expect(fiche(r)).toContain("n.d. : aucune source de temps de marche.");
  });
  it("vue compacte : même mot que le tableau", () => {
    render(<SitesCompact rows={[BALOU]} total={1} onSite={vi.fn()} />);
    expect(screen.getByText("n.d. — borne estimée")).toBeTruthy();
  });
});

describe("Vue d'ensemble Analyste : sites sans conso", () => {
  const exclus = [
    { motif: "conso non estimable : 0 L/j sur un site ravitaillé, relevé à faire", sites: 44, titre: "0 L/j calculé, mais le site a été ravitaillé", a_faire: "Relever la cuve", ids: ["SIM_01", "SIM_02"] },
    { motif: "conso négative : livraison manquante ou relevé faux à corriger", sites: 1 }];
  const pe = { sites: 799, calcules: 754, exclus, hors_tableau: 0, hors_tableau_note: "", sites_boostes: 0, chaine: 799, sans_cuve: 0, type: "MOIS" } as unknown as NonNullable<VueEnsembleData["perimetre"]>;
  it("un motif par ligne, quoi faire et les sites ; la somme est le total", () => {
    const { container } = render(<Perimetre p={pe} />);
    const t = container.textContent ?? "";
    for (const x of ["Sites sans conso : 45", "440 L/j calculé, mais le site a été ravitaillé", "À faire : Relever la cuve", "SIM_01, SIM_02 et 42 autre(s)", "conso négative : livraison manquante"]) expect(t).toContain(x);
    expect(t).not.toContain("Non calculés :");
  });
  it("carte de la conso : une phrase courte, plus de liste de motifs", () => {
    const i = { cle: "conso_variation_l", libelle: "Conso déclarée", valeur: 100203, unite: "L", sites: 754, sites_nd: 45, motif_nd: "44 site(s) : conso non estimable", definition: "", historique: [] };
    const data = { mois: "2026-12", periode: ["2026-12-01", "2026-12-31"], cloture: [], indicateurs: [i], perimetre: pe, qualite: [], bilan: { lignes: [], note: "" },
      certification: { sites: 799, certifies: 0, pct_certifies: 0, certifies_manuellement: 0, regle: "", non_certifies: { total: 0, ecart: 0, variation_negative: 0, garde_fou: 0 }, non_calculables: { total: 45 } } } as unknown as VueEnsembleData;
    const { container } = render(<VueEnsemble data={data} />);
    expect(container.textContent).toContain("754 sites calculés sur 799");
    expect(screen.getByRole("button", { name: "45 sans conso : voir pourquoi" })).toBeTruthy();
    expect(container.textContent).not.toContain("44 site(s) : conso non estimable");
  });
});

describe("A1, A7 : compteurs", () => {
  const p = { sites: 799, calcules: 636, exclus: [{ motif: "non calculables", sites: 163 }], hors_tableau: 263, hors_tableau_note: "sites ajoutés depuis la clôture", sites_boostes: 0, chaine: 799, sans_cuve: 12, type: "MOIS",
    hors_chaine: { sites: 15, motifs: [{ motif: "sans cuve", sites: 12 }, { motif: "absents de la clôture de novembre", sites: 3, ids: ["KDG_2747", "KDG_2752", "KDG_2753"] }] },
    hors_ge: { sites: 118, litres: 10218, avec_stock: 15, litres_avec_stock: 1640 } } as unknown as NonNullable<VueEnsembleData["perimetre"]>;
  it("les sites sans suivi de stock sont dits à part, hors du dénominateur ; un seul chiffre pour les livraisons sans GE ni cuve", () => {
    const { container } = render(<Perimetre p={p} />);
    expect(container.textContent).toContain("Périmètre : 799 sites, dont 636 calculés");
    expect(container.textContent).toContain("15 site(s) du tableau que la chaîne de stock ne suit pas (12 sans cuve · 3 absents de la clôture de novembre : KDG_2747, KDG_2752, KDG_2753)");
    expect(container.textContent).toMatch(/hors conso ESCO : 10.218 L sur 118 site/);
    expect(perimetreLib(551, p)).toContain("à part, 15 site(s) du tableau sans suivi de stock (12 sans cuve, 3 absents de la clôture de novembre)");
  });
});
