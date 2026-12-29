// Corrections du 29/12/2026 (audit des remarques du Fuel Manager) : ce que les écrans disent des sites certifiés, estimés, non mesurables.
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { aQualifier, FicheSite, lignesExportMoteur, OngletAQualifier, drillSites, OngletCertification, OngletRepartition, simuler, SitesCompact, SyntheseAnalyses, valeursSite, VueDirection } from "../SuivisConsoVues";
import { BilanMoisCard } from "../StockBilanMois";
import { DashboardSheet } from "../DashboardSheet";
import { ConsoComparaisonSection } from "../ConsoComparaisonSection";
import { Evolution } from "../VueEnsemble";
import type { ConsoResponse, ConsoRow, DroitsFuel, FuelStockResponse, VueEnsembleData } from "@/services/fuelTracking";
import * as API from "@/services/fuelTracking";
import * as XL from "../../exportExcel";

const rendu = (ui: ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
const DROITS = { role: "FUEL_MANAGER", actions: {} } as unknown as DroitsFuel;

type Mu = Partial<NonNullable<ConsoRow["moteur"]>>;
/** Ligne du moteur unique, telle que l'API la renvoie : écart du moteur = conso comparée − théorique. */
const site = (id: string, theo: number | null, conso: number | null, statut: "CERTIFIE" | "NON_CERTIFIE" | "NON_CALCULABLE", libelle: string, m: Mu = {}, motif: string | null = null) => {
  const comparee = m.conso_comparee_l ?? conso;
  const mesurable = m.mesurable ?? (theo != null && conso != null);
  return { site_id: id, site_name: `Site ${id}`, zone: "Thiès", boost: null, stock: { bilan_id: null }, ravitaillement: { vole_retenu_l: 0, vidange_retenu_l: 0 }, periode: { debut: "2026-12-01", fin: "2026-12-31" },
    estimation_theorique: { conso_retenue_l: theo }, stock_initial_sources: {}, stock_final_sources: {}, analyse_mensuelle: {}, analyse_target: {},
    moteur: { type: "MOIS", conso_l: conso, conso_comparee_l: comparee, conso_theorique_l: theo, conso_estimee: false, mesurable, ecart_l: mesurable && theo != null && comparee != null ? comparee - theo : null,
      non_certifiable: null, certifie: statut === "CERTIFIE", motif, ...m },
    analyse_variation: { alerte: null, conso_theorique_retenue_l: theo, variation_l: conso, delta_l: null, tolerance_l: 50,
      certification: { statut, libelle, motif, ecart_l: null, seuil_l: null, regle_version: "v1.2.1", regle: "§ 15.3" } } } as unknown as ConsoRow;
};
// Certifié, avec 300 L d'une livraison de novembre dans la conso déclarée : hors de l'écart du mois
const REGUL = site("REGUL", 1000, 1320, "CERTIFIE", "Certifié", { conso_comparee_l: 1020, regularisation_livraisons_l: 300 });
const ECART = site("ECART", 1000, 1400, "NON_CERTIFIE", "À qualifier");
const EGALE = site("EGALE", 800, 800, "NON_CALCULABLE", "Période ouverte", { conso_estimee: true, mesurable: false }, "période ouverte : conso estimée");
const PLUS = site("PLUS", 800, 860, "NON_CALCULABLE", "Période ouverte", { conso_estimee: true, mesurable: false, conso_comparee_l: 800 }, "période ouverte : conso estimée");
const SANSTH = site("SANSTH", null, 500, "NON_CALCULABLE", "Non calculable", { mesurable: false }, "conso théorique absente sur tout ou partie de la période : écart non calculable");
const NCAL = site("NCAL", null, null, "NON_CALCULABLE", "Non calculable", {}, "aucun relevé réel");
const NCERT = site("NCERT", 500, 900, "NON_CALCULABLE", "Non certifiable", { non_certifiable: "borne ou livraison estimée" });
const TOUS = [REGUL, ECART, EGALE, PLUS, SANSTH, NCAL, NCERT];
const perimetre = { sites: 12, calcules: 6, exclus: [], hors_tableau: 5, hors_tableau_note: "sites ajoutés", sites_boostes: 0, chaine: 12, sans_cuve: 0, type: "MOIS" };

describe("Régularisation d'un mois déjà envoyé", () => {
  it("elle est dans la conso déclarée, pas dans l'écart, ni dans « à qualifier »", () => {
    const v = valeursSite(REGUL);
    expect([v.retenue, v.regul, v.ecart, v.motif]).toEqual([1320, 300, -20, null]);
    expect(aQualifier(TOUS).map((x) => [x.r.site_id, x.plafond])).toEqual([["ECART", 400]]);
  });
  it("le tableau et la fiche la disent en clair", () => {
    const a = render(<SitesCompact rows={TOUS} total={7} onSite={vi.fn()} />);
    expect(screen.getByRole("button", { name: "REGUL" }).closest("tr")!.textContent).toContain("dont régularisation +300 L, hors de l'écart");
    a.unmount();
    const b = render(<FicheSite row={REGUL} droits={DROITS} onClose={vi.fn()} onFicheComplete={vi.fn()} onCertifier={vi.fn()} />);
    expect(b.container.textContent).toContain("dont régularisation d'un mois déjà envoyé, hors de l'écart");
    expect(b.container.textContent).toContain("Pas « à qualifier »");
  });
});

describe("Chaque écran explique ses nombres quand il y a une régularisation", () => {
  // 403 L de régularisation : 1 220 L déclarés, 817 L comparés à 620 L de théorique
  const KO = { ...site("KO", 620, 1220, "NON_CERTIFIE", "À qualifier", { conso_comparee_l: 817 }) } as ConsoRow;
  const fiche = (r: ConsoRow) => render(<FicheSite row={r} droits={DROITS} onClose={vi.fn()} onFicheComplete={vi.fn()} onCertifier={vi.fn()} />).container.textContent!;
  it("répartition : écart et ratio sur la même base, n.d. sans site mesurable", () => {
    render(<OngletRepartition rows={[KO, { ...EGALE, zone: "Dakar" } as ConsoRow]} onFiltre={vi.fn()} />);
    const lu = (n: string) => [...screen.getByText(n).closest("tr")!.querySelectorAll("td")].map((c) => c.textContent!.trim());
    expect(lu("Thiès").slice(2, 6)).toEqual(["620", expect.stringMatching(/1.220/), "−197", "132 %"]);
    expect(lu("Dakar").slice(4, 6)).toEqual(["n.d.", "n.d."]);
    expect(lu("Total").slice(4, 6)).toEqual(["−197", "132 %"]);
    expect(screen.getByText(/Écart et ratio : sur les 1 sites dont l'écart est mesurable, hors régularisations/)).toBeTruthy();
  });
  it("à qualifier : la liste et la fenêtre donnent la régularisation, les définitions aussi", () => {
    const { container } = rendu(<OngletAQualifier rows={[KO]} droits={DROITS} onSite={vi.fn()} />);
    expect(container.textContent).toContain("Σ (variation − pertes validées − régularisation − théorique)");
    expect(screen.getByRole("button", { name: "KO" }).closest("tr")!.textContent).toContain("dont régularisation +403 L");
    fireEvent.click(screen.getByRole("button", { name: "KO" }));
    const f = screen.getByRole("dialog").textContent!;
    expect(f).toContain("dont régularisation d'un mois déjà envoyé, hors de l'écart403 L");
    expect(f).toContain("Plafond qualifiable restant197 L");
  });
  it("certification : la régularisation est écrite sous la variation du groupe", () => {
    const g = (cle: string, o: object) => ({ cle, libelle: cle, sites: 1, sites_theorique: 1, sites_variation: 1, sites_delta: 1, ...o });
    const d = { vue_ensemble: { certification: { type: "MOIS", sites: 1, certifies: 0, pct_certifies: 0, regle: "r", par_statut: {}, non_certifies: { total: 1, ecart: 1, variation_negative: 0 }, non_calculables: { total: 0, sans_theorique: 0, sans_variation: 0 } } },
      kpis_closing: { kpis: {}, analyse: { groupes: [g("alerte", { conso_theorique_l: 620, variation_l: 1220, delta_l: -197, regularisation_l: 403 })], total: {}, meme_perimetre: g("x", { conso_theorique_l: 620, variation_l: 817, delta_l: -197, regularisation_l: 403 }) } } } as unknown as ConsoResponse;
    const { container } = rendu(<OngletCertification d={d} rows={[KO]} peutProposer={false} />);
    expect(container.textContent).toContain("dont régularisation +403 L");
    expect(container.textContent).toContain("la ligne « Même périmètre » les retire aussi de la variation");
  });
  it("synthèse : la phrase de l'analyse 1 la donne", () => {
    const r = { ...KO, analyse_variation: { ...KO.analyse_variation!, delta_l: -197 } } as ConsoRow;
    rendu(<SyntheseAnalyses rows={[r]} seuils={[null, null, null]} onSite={vi.fn()} />);
    fireEvent.click(screen.getAllByRole("button", { name: /Stock vs théorique/ })[0]);
    expect(document.body.textContent).toContain("La variation contient en plus +403 L de régularisations d'un mois déjà envoyé, hors du delta.");
  });
  it("simulateur : une conso comparée négative reste comptée avec le moteur", () => {
    const p = { sF: 50, sP: 5, gOn: false, gMin: 100, rMin: 0.5, rMax: 1.5 } as Parameters<typeof simuler>[1];
    expect(simuler([[620, -100], [40, -5]], p, false)).toEqual({ c: 1, e: 1, n: 0 });
    expect(simuler([[620, -100]], p)).toEqual({ c: 0, e: 0, n: 1 });                       // avant décembre 2026 : inchangé
    expect(simuler([[0, 30], [0, 60]], p, false)).toEqual({ c: 1, e: 1, n: 0 });           // théorique 0 L : 30 L tiennent dans les 50 L de la règle
    expect(simuler([[0, 30]], p)).toEqual({ c: 0, e: 1, n: 0 });
  });
  it("à qualifier : une perte déjà validée n'est pas demandée une seconde fois", () => {
    // 300 L de vol validé, déduits de la conso (620 L = théorique) : la variation brute vaut 920 L, il ne reste rien à qualifier
    const valide = (id: string, conso: number, statut: "NON_CERTIFIE") => { const r = site(id, 620, conso, statut, "À qualifier");
      r.ravitaillement = { ...r.ravitaillement!, vole_retenu_l: 300, vidange_retenu_l: 0 } as ConsoRow["ravitaillement"]; return r; };
    expect(aQualifier([valide("FAIT", 620, "NON_CERTIFIE")])).toEqual([]);
    expect(aQualifier([valide("RESTE", 820, "NON_CERTIFIE")]).map((x) => x.plafond)).toEqual([200]);
  });
  it("à qualifier : en période d'analyse la fenêtre dit « Écart hors seuil », pas « Non certifié »", () => {
    const r = site("AN", 620, 900, "NON_CALCULABLE", "Sans objet", { type: "ANALYSE" });
    rendu(<OngletAQualifier rows={[r]} droits={DROITS} onSite={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "AN" }));
    expect(screen.getByRole("dialog").textContent).toContain("Écart hors seuil : la cuve a perdu 280 L");
    expect(screen.getByRole("dialog").textContent).not.toMatch(/non certifié/i);
  });
  it("listes : les vols à instruire et les consos négatives sont ceux que la ligne compte", () => {
    const vols = [site("VALIDE", 620, 620, "CERTIFIE", "Certifié"), site("DECLARE", 620, 700, "NON_CERTIFIE", "À qualifier", { vols_a_instruire_l: 90 })];
    vols[0].ravitaillement = { ...vols[0].ravitaillement!, vole_l: 200 } as ConsoRow["ravitaillement"];
    expect(drillSites(vols, "vole").map((x) => [x.r.site_id, x.dernier])).toEqual([["DECLARE", 90]]);
    const neg = { ...NCAL, moteur: { ...NCAL.moteur!, conso_negative_l: -700 } } as ConsoRow;
    expect(drillSites([neg, ...vols], "neg").map((x) => x.dernier)).toEqual([-700]);
  });
  it("fiche : le statut du bilan terrain, jamais l'alerte du seuil choisi dans le tableau détaillé", () => {
    const r = site("SEUIL", 620, 700, "NON_CERTIFIE", "À qualifier", {}, "écart hors seuil, à qualifier");
    r.analyse_variation!.alerte_detail = "Écart de 80 L : dans la tolérance 100 L. Rien à faire.";
    const f = fiche(r);
    expect(f).not.toContain("Rien à faire");
    expect(f).toContain("écart hors seuil, à qualifier");
  });
  it("fiche : un écart déjà qualifié n'est pas dit « sous le seuil »", () => {
    const f = fiche(site("QUALIF", 620, 1600, "CERTIFIE", "Certifié, écart qualifié"));
    expect(f).toContain("Écart du mois au-delà du seuil, mais le bilan terrain est certifié : rien à qualifier.");
    expect(f).not.toContain("la cuve ne s'est pas vidée plus");
  });
  it("bilan terrain commencé avant le mois : il décide, même si l'écart du mois est sous le seuil", () => {
    const bt = { debut: "2026-11-05", fin: "2026-12-31", ecart_l: 80, seuil_l: 56 };
    const r = site("LONG", 620, 664, "NON_CERTIFIE", "À qualifier", { bilan_terrain: bt });
    expect(aQualifier([r]).map((x) => x.plafond)).toEqual([80]);
    expect(fiche(r)).toContain("Bilan terrain du 05/11 au 31/12 hors de son seuil (écart −80 L, seuil 56 L) : à traiter");
    expect(aQualifier([site("MOINS", 620, 600, "NON_CERTIFIE", "À qualifier", { bilan_terrain: { ...bt, ecart_l: -80 } })])).toEqual([]);      // consommé moins : pas une perte
  });
});

describe("Conso estimée, écart absent", () => {
  it("« estimée = théorique » seulement si les deux nombres sont égaux", () => {
    expect([valeursSite(EGALE).estimeeLib, valeursSite(PLUS).estimeeLib, valeursSite(ECART).estimeeLib]).toEqual(["estimée = théorique", "estimée, régularisation comprise", null]);
  });
  it("cuve vide : la conso est limitée au stock, sans parler d'une régularisation qui n'existe pas", () => {
    const vide = site("VIDE", 1860, 400, "NON_CALCULABLE", "Période ouverte", { conso_estimee: true, mesurable: false, cuve_vide: true });
    expect(valeursSite(vide).estimeeLib).toBe("estimée, limitée au stock disponible (cuve vide probable)");
  });
  it("théorique absente : écart « n.d. » avec le motif, pas « aucun relevé réel »", () => {
    const { container } = render(<FicheSite row={SANSTH} droits={DROITS} onClose={vi.fn()} onFicheComplete={vi.fn()} onCertifier={vi.fn()} />);
    expect(container.textContent).toContain("Écart n.d. : conso théorique absente sur tout ou partie de la période");
    expect(container.textContent).not.toContain("aucun relevé réel ne ferme la période");
  });
});

describe("Le nombre de sites hors du tableau est dit", () => {
  it("onglets Certification et À qualifier", () => {
    const d = { vue_ensemble: { certification: { type: "MOIS", sites: 12, certifies: 6, pct_certifies: 50, regle: "r", par_statut: {}, non_certifies: { total: 1, ecart: 1, variation_negative: 0 }, non_calculables: { total: 5, sans_theorique: 1, sans_variation: 4 } } } } as unknown as ConsoResponse;
    const a = rendu(<OngletCertification d={d} rows={TOUS} peutProposer={false} perimetre={perimetre} />);
    expect(a.container.textContent).toContain("les 5 autres sites du périmètre sont comptés dans les cartes ci-dessus");
    expect(screen.getByText(/1 écarts dans le seuil sur 2 mesurables/)).toBeTruthy();        // REGUL et ECART seulement
    a.unmount();
    const b = rendu(<OngletAQualifier rows={TOUS} droits={DROITS} perimetre={perimetre} onSite={vi.fn()} />);
    expect(b.container.textContent).toContain("les 5 autres sites du périmètre sont suivis par leurs bilans terrain");
  });
});

describe("Exports « Anomalies Fuel » et « Priorités données » depuis décembre 2026", () => {
  it("les valeurs de l'écran : ni site certifié ni site boosté, écart signé, motif", () => {
    const x = lignesExportMoteur("anomalies_fuel", [...TOUS, { ...ECART, site_id: "BOOST", boost: {} } as unknown as ConsoRow]);
    expect(x.lignes.map((l) => l[0])).toEqual(["ECART", "NCERT", "EGALE", "PLUS", "SANSTH", "NCAL"]);
    const l = Object.fromEntries(x.entetes.map((e, i) => [e, x.lignes[0][i]]));
    expect([l["Écart théorique − conso (L)"], l["Seuil (L)"], l.Statut]).toEqual([-400, 50, "À qualifier"]);
    expect(x.lignes[5].slice(3, 7)).toEqual([null, null, null, null]);                         // n.d. reste vide, jamais 0
  });
  it("priorités : une donnée à compléter par site, avec son motif", () => {
    const x = lignesExportMoteur("priorites_donnees", TOUS);
    expect(x.lignes.map((l) => [l[0], l[3]])).toEqual([["EGALE", "Relevé de stock réel de fin absent"], ["PLUS", "Relevé de stock réel de fin absent"],
      ["SANSTH", "Conso théorique absente (heures de marche ou CPH)"], ["NCAL", "Conso non calculable"], ["NCERT", "Relevé ou livraison à confirmer"]]);
    expect(x.lignes[3][4]).toBe("aucun relevé réel");
  });
  it("période d'analyse : jamais « certifié »", () => {
    const rows = TOUS.map((r) => ({ ...r, moteur: { ...r.moteur!, type: "ANALYSE" } }) as unknown as ConsoRow);
    expect(JSON.stringify(lignesExportMoteur("anomalies_fuel", rows))).not.toMatch(/certifié/i);
    expect(lignesExportMoteur("anomalies_fuel", rows).lignes.map((l) => l[0])).not.toContain("REGUL");                // écart de 20 L : dans le seuil
  });
  it("le menu Exporter télécharge ces lignes, sans l'ancien fichier du serveur", async () => {
    const ancien = vi.spyOn(API, "downloadConsoExport"), ecrit = vi.spyOn(XL, "telechargerExcel").mockImplementation(() => undefined);
    vi.spyOn(API, "getConsommations").mockResolvedValue({ periode: { debut: "2026-12-01", fin: "2026-12-31", libelle: "Décembre 2026", bilan_disponible: false }, kpis: { variation: {} }, kpis_closing: { mois: "2026-12", kpis: {} },
      rows: TOUS, total: 7, page: 1, page_size: 50, facettes: {},
      vue_ensemble: { mois: "2026-12", periode: ["2026-12-01", "2026-12-31"], cloture: [], indicateurs: [], qualite: [], sites_boostes: { sites: 0, note: "" }, perimetre, bilan: { sites_factures: 2, sites_ge: 2, conso_moyenne_jour_l: null, note: "", lignes: [] },
        certification: { type: "MOIS", sites: 12, certifies: 1, pct_certifies: 8, regle: "", non_certifies: { total: 1, ecart: 1, variation_negative: 0 }, certifies_manuellement: null, non_calculables: { total: 5, sans_theorique: 1, sans_variation: 4 } } } } as unknown as ConsoResponse);
    rendu(<ConsoComparaisonSection period={{ debut: "2026-12-01", fin: "2026-12-31" }} />);
    fireEvent.click(await screen.findByRole("button", { name: "Analyste" }));
    fireEvent.click(await screen.findByRole("tab", { name: /Sites à traiter/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Exporter" }));
    expect(screen.getByRole("menuitem", { name: "Fichier Finance (Excel)" })).toBeTruthy();
    fireEvent.click(screen.getByRole("menuitem", { name: "Anomalies Fuel" }));
    await waitFor(() => expect(ecrit).toHaveBeenCalledTimes(1));
    expect(ecrit.mock.calls[0][0]).toBe("anomalies_fuel_2026-12-01_2026-12-31");
    expect(ecrit.mock.calls[0][2]).toHaveLength(6);
    expect((await screen.findAllByText(/Anomalies Fuel : 6 ligne\(s\) téléchargée\(s\), sites du tableau \(les 5 autres sites du périmètre/)).length).toBeGreaterThan(0);
    expect(ancien).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
  it("plus de 1 000 sites : toutes les pages ; période d'analyse : nom et renvoi justes, fiche CPH sans « certifié »", async () => {
    const ecrit = vi.spyOn(XL, "telechargerExcel").mockImplementation(() => undefined);
    const an = TOUS.map((r) => ({ ...r, moteur: { ...r.moteur!, type: "ANALYSE" } }) as unknown as ConsoRow);
    vi.spyOn(API, "getConsommations").mockImplementation(async (p) => ({ periode: { debut: "2026-12-01", fin: "2026-12-15", libelle: "Du 1 au 15", bilan_disponible: false }, kpis: { variation: {} }, kpis_closing: { mois: "2026-12", kpis: {} },
      rows: (p?.page ?? 1) === 1 ? an : [{ ...an[1], site_id: "PAGE2" }], total: an.length + 1, page: p?.page ?? 1, page_size: 1000, facettes: {},
      vue_ensemble: { mois: "2026-12", periode: ["2026-12-01", "2026-12-15"], cloture: [], indicateurs: [], qualite: [], sites_boostes: { sites: 0, note: "" }, perimetre: { ...perimetre, type: "ANALYSE" }, bilan: { sites_factures: 2, sites_ge: 2, conso_moyenne_jour_l: 1, lignes: [] },
        certification: { type: "ANALYSE", sites: 12, certifies: null, pct_certifies: null, regle: "", non_certifies: { total: 0, ecart: 0, variation_negative: 0 }, certifies_manuellement: null, non_calculables: { total: 5, sans_theorique: 1, sans_variation: 4 },
          analyse: { mesurables: 3, dans_seuil: 1, hors_seuil: 1, non_mesurables: 2, non_calculables: 2, non_certifiables: 1 } } } }) as unknown as ConsoResponse);
    rendu(<ConsoComparaisonSection period={{ debut: "2026-12-01", fin: "2026-12-15" }} />);
    fireEvent.click(await screen.findByRole("button", { name: "Analyste" }));
    fireEvent.click(await screen.findByRole("tab", { name: /Sites à traiter/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Exporter" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Anomalies Fuel" }));
    await waitFor(() => expect(ecrit).toHaveBeenCalled());
    expect(ecrit.mock.calls[0][0]).toBe("anomalies_fuel_2026-12-01_2026-12-15");
    expect((ecrit.mock.calls[0][2] as unknown[][]).map((l) => l[0])).toContain("PAGE2");
    expect((await screen.findAllByText(/sont dans l'export « Analyse de la période »/)).length).toBeGreaterThan(0);
    // fenêtre CPH ouverte depuis Suivi Conso : même lecture que l'écran Contrôle CPH
    const ev = { availability_pct: 100, days_valid: 15, exploitable: true, rejection: null };
    const rec = { observation_start: "2026-12-01", observation_end: "2026-12-15", statut: "CERTIFIE", statut_ancien: null, certification: null, livraisons_statut: null, import_file: null, observation_status: null, motifs: [], jours_conso_calculee: 15, jours_observation: 15, ecart_pct: 3, ecart_l: 10, conso_stock_l: 300 };
    vi.spyOn(API, "getCphSiteDetail").mockResolvedValue({ site_id: "OK", runtime_total_h: 1, runtime_days: 15, days: 15, cph_days: 15, conso_days: 15, p_ge_moy_kw: 1, cph_moy_l_h: 2, conso_theorique_l: 290, conso_partielle_l: null, cph_status: "COMPLET",
    rapprochement: rec, rapprochement_statut: "CERTIFIE", statut_cph: "CPH_CALCULE", statut_rapprochement_calcul: "CALCULE", correspondance: null, curve: null, curve_reason: null, blocage: null, sources: { DSE: ev, REDRESSEUR: ev, DAY_DG_ON: ev, COMPTEUR_TERRAIN: ev }, periode: { complete: true }, reconciliations: [rec], daily: [] } as unknown as Awaited<ReturnType<typeof API.getCphSiteDetail>>);
    fireEvent.click(screen.getAllByRole("button", { name: "REGUL" })[0]);
    fireEvent.click(await screen.findByRole("button", { name: "Fiche complète" }));
    fireEvent.click(await screen.findByRole("button", { name: /Détail technique CPH/ }));
    const fen = within((await screen.findByText("Verdict :")).closest('[role="dialog"]') as HTMLElement);
    expect(fen.queryAllByText("Certifié")).toHaveLength(0);
    expect(fen.queryAllByText("Écart dans le seuil").length).toBeGreaterThan(0);
    vi.restoreAllMocks();
  });
});

describe("Vue Direction : filtre et sommes partielles", () => {
  const kpis = Object.fromEntries(["ecart_theorique_l", "estimation_conso_mois_l", "estimation_stock_fin_l", "estimation_stock_fin_prec_l", "estimation_livraison_l"].map((c) => [c, { valeur: 10, libelle: c, chaine: "comptable" }]));
  const d = { periode: { debut: "2026-12-01", fin: "2026-12-31" }, kpis_closing: { mois: "2026-12", kpis },
    vue_ensemble: { mois: "2026-12", periode: ["2026-12-01", "2026-12-31"], cloture: [], indicateurs: [], perimetre, bilan: { lignes: [] },
      certification: { type: "MOIS", sites: 12, certifies: 1, pct_certifies: 8, regle: "", non_certifies: { total: 1, ecart: 1, variation_negative: 0 }, non_calculables: { total: 5, sans_theorique: 1, sans_variation: 4 } } } } as unknown as ConsoResponse;
  const chaine = { mois: "2026-12", sites: 12, sites_calcules: 7, gele: false, calculable: true, motif: null, premier_mois: "2026-12", peut_recalculer: false, bloquant: false, statuts_stock: {}, confiance: {},
    totaux: { stock_debut_l: 10, livraisons_l: 10, rajouts_retraits_l: 1600, pertes_l: 700, pertes_regularisees_l: 0, conso_declaree_l: 10, regularisation_livraisons_l: 0, regularisation_cloture_l: 0, ecart_inventaire_l: 0, stock_fin_l: 10 },
    non_calculables: { sites: 5, stock_debut_l: 0, livraisons_l: 0, rajouts_retraits_l: 0, ecart_inventaire_l: 0 }, certification: { bilans: {}, sites: 12, sites_certifies: 1 }, periodes_ouvertes: { sites: 0, conso_estimee_non_certifiee_l: 0, alertes_45j: 0 },
    lignes: [], controles: { bouclage_ligne: { ok: true }, continuite: { ok: true }, cumul: { ok: true }, non_calculables: { nb: 5 }, commentaires_manquants: { ok: true } } } as unknown as API.ChaineComptable;
  it("avec un filtre, les lignes connues pour tout le parc sont cachées et c'est écrit", async () => {
    vi.spyOn(API, "getCloture").mockRejectedValue(new Error("x"));
    vi.spyOn(API, "getChaineComptable").mockResolvedValue(chaine);
    const a = rendu(<VueDirection d={d} />);
    await screen.findByText(/Rajouts − retraits du mois/);
    a.unmount();
    const b = rendu(<VueDirection d={d} filtre />);
    expect(await screen.findByText(/Filtre actif : ces lignes portent sur les seuls sites filtrés/)).toBeTruthy();
    expect(b.container.textContent).not.toContain("Rajouts − retraits du mois");
    vi.restoreAllMocks();
  });
  it("cascade : la régularisation a sa ligne, elle n'est pas de la conso estimée ; volé n.d. avec son motif", async () => {
    vi.spyOn(API, "getCloture").mockRejectedValue(new Error("x"));
    vi.spyOn(API, "getChaineComptable").mockResolvedValue({ ...chaine, non_calculables: { ...chaine.non_calculables!, ecart_inventaire_l: 600 } });
    const g = (cle: string, o: object) => ({ cle, libelle: cle, sites: 1, sites_theorique: 1, sites_variation: 1, sites_delta: 1, conso_theorique_l: null, variation_l: null, delta_l: null, ...o });
    const analyse = (estime: number) => ({ groupes: [g("certifies", { libelle: "Sites certifiés", delta_l: -9 }), g("alerte", { libelle: "alerte", delta_l: 0 })], total: g("t", { conso_theorique_l: 620 + estime, variation_l: 1020 + estime }),
      meme_perimetre: g("m", { conso_theorique_l: 620, variation_l: 629, delta_l: -9, regularisation_l: 391 }) });
    const vol = { valeur: null, libelle: "vol", chaine: "comptable", motif_nd: "chiffre envoyé à la Finance, connu seulement pour tout le parc (retirer le filtre)" };
    const avec = (estime: number) => ({ ...d, kpis_closing: { mois: "2026-12", kpis: { ...kpis, vol_probable_l: vol }, analyse: analyse(estime) } }) as unknown as ConsoResponse;
    const ligneDe = (re: RegExp) => screen.getByText(re).parentElement!.textContent!;
    const a = rendu(<VueDirection d={avec(0)} />);
    await screen.findByText(/dont écart d'inventaire des sites non calculables/);
    expect(ligneDe(/^\+ Régularisations d'un mois déjà envoyé/)).toContain("+391");
    expect(ligneDe(/^\+ Conso déclarée des sites sans relevé de fin/)).toMatch(/0$/);
    expect(a.container.textContent).not.toMatch(/de conso estimée : sans relevé/);                        // aucun site estimé : pas de note
    expect(a.container.textContent!.match(/connu seulement pour tout le parc/g)!.length).toBeGreaterThanOrEqual(2);      // carte et tableau Finance
    // « dont écart d'inventaire » reste sous l'écart d'inventaire, avant les vols
    const noms = [...a.container.querySelectorAll("tr")].map((x) => x.textContent!);
    const rang = (re: RegExp) => noms.findIndex((x) => re.test(x));
    expect(rang(/^dont écart d'inventaire/)).toBeLessThan(rang(/^Probable Quantité volée/));
    a.unmount();
    const b = rendu(<VueDirection d={avec(620)} />);
    await screen.findByText(/dont écart d'inventaire des sites non calculables/);
    expect(b.container.textContent).toContain("620 L de conso estimée");
    vi.restoreAllMocks();
  });
  const lignesCascade = (c: HTMLElement) => { const t = [...c.querySelectorAll("div")].find((x) => x.style.gridTemplateColumns.startsWith("minmax(180px"))!.parentElement!;
    return [...t.children].filter((x) => (x as HTMLElement).style.gridTemplateColumns.startsWith("minmax(180px")).map((x) => { const s = x.querySelectorAll("span");
      return [s[0].textContent!, Number(s[s.length - 1].textContent!.replace(/[^\d−-]/g, "").replace("−", "-"))] as [string, number]; }); };
  const retombe = (l: Array<[string, number]>) => { let run = 0; for (const [nom, n] of l) { if (/^[+−]/.test(nom)) run += n; else { if (nom.startsWith("=")) expect(Math.abs(run - n), nom).toBeLessThanOrEqual(1); run = n; } } };
  const cas = (type: string | undefined, analyse: object) => ({ ...d, vue_ensemble: { ...d.vue_ensemble!, certification: { ...d.vue_ensemble!.certification, type } }, kpis_closing: { mois: "2026-12", kpis, analyse } }) as unknown as ConsoResponse;
  const grp = (cle: string, libelle: string, delta: number | null, variation: number | null = null) => ({ cle, libelle, sites: 1, sites_theorique: 1, sites_variation: 1, sites_delta: 1, conso_theorique_l: null, variation_l: variation, delta_l: delta });
  it("cascade d'avant décembre 2026 : chaque groupe a son propre écart et l'addition tombe juste", () => {
    vi.spyOn(API, "getCloture").mockRejectedValue(new Error("x")); vi.spyOn(API, "getChaineComptable").mockRejectedValue(new Error("x"));
    const { container } = rendu(<VueDirection d={cas(undefined, { groupes: [grp("certifies", "Sites certifiés (Alerte App Fuel = Conforme)", -20), grp("alerte", "Sites en alerte", 50), grp("sans_theorique", "Sites sans conso théorique", null, 100)],
      total: { ...grp("t", "t", null, 2570), conso_theorique_l: 2500 }, meme_perimetre: { ...grp("m", "m", 30, 2470), sites: 3, conso_theorique_l: 2500 } })} />);
    const l = lignesCascade(container);
    expect(l.find(([n]) => n.startsWith("+ Écart des sites non certifiés"))![1]).toBe(-50);          // avant : 20, l'écart des sites certifiés
    retombe(l);
    vi.restoreAllMocks();
  });
  it("cascade : une conso mesurée sans écart calculable n'est pas dite estimée ; tout estimé, l'addition reste lisible", () => {
    vi.spyOn(API, "getCloture").mockRejectedValue(new Error("x")); vi.spyOn(API, "getChaineComptable").mockRejectedValue(new Error("x"));
    const a = rendu(<VueDirection d={cas("MOIS_MULTIPLES", { groupes: [grp("certifies", "c", -10)], total: { ...grp("t", "t", null, 3000), conso_theorique_l: 2900 },
      meme_perimetre: { ...grp("m", "m", -10, 1010), conso_theorique_l: 1000 }, hors_ecart: { estimee_l: 600, sites_estimes: 1, mesuree_l: 1390, sites_mesures: 1 } })} />);
    let l = lignesCascade(a.container);
    expect(l.find(([n]) => n.startsWith("+ Conso déclarée des sites sans relevé"))![1]).toBe(600);
    expect(l.find(([n]) => n.startsWith("+ Conso mesurée des sites dont l'écart"))![1]).toBe(1390);
    expect(a.container.textContent).toContain("600 L de conso estimée");
    expect(a.container.textContent).toContain("Consommation de la période");
    retombe(l);
    a.unmount();
    const b = rendu(<VueDirection d={cas("MOIS", { groupes: [], total: { ...grp("t", "t", null, 1240), conso_theorique_l: 1240 },
      meme_perimetre: { ...grp("m", "m", null, null), sites: 0, conso_theorique_l: null }, hors_ecart: { estimee_l: 1240, sites_estimes: 2, mesuree_l: 0, sites_mesures: 0 } })} />);
    l = lignesCascade(b.container);
    expect(l.map(([, n]) => n).filter((n) => Number.isNaN(n))).toEqual([]);
    expect(l.find(([n]) => n.startsWith("− Théorique"))![1]).toBe(-1240);
    retombe(l);
    vi.restoreAllMocks();
  });
  it("période d'analyse : le calendrier ne dit pas « 0 sites encore à traiter »", () => {
    vi.spyOn(API, "getCloture").mockRejectedValue(new Error("x")); vi.spyOn(API, "getChaineComptable").mockRejectedValue(new Error("x"));
    const x = cas("ANALYSE", null as unknown as object);
    x.vue_ensemble!.cloture = [{ cle: "validation", libelle: "Validation Energy Desk", detail: "période intermédiaire : pas de certification", etat: "en_cours" }] as never;
    const { container } = rendu(<VueDirection d={x} />);
    expect(container.textContent).toContain("période intermédiaire : pas de certification");
    expect(container.textContent).not.toContain("sites encore à traiter");
    vi.restoreAllMocks();
  });
});

describe("Dashboard, évolution et bilan du mois", () => {
  it("anneau d'une période d'analyse : dans / hors seuil, jamais « certifié »", async () => {
    vi.spyOn(API, "getConsommations").mockResolvedValue({ periode: { libelle: "Du 1 au 15 décembre 2026" }, kpis: { target: null }, kpis_closing: { kpis: {} },
      vue_ensemble: { mois: "2026-12", cloture: [], indicateurs: [], certification: { type: "ANALYSE", sites: 10, certifies: null, pct_certifies: null, non_certifies: { total: 0, ecart: 0, variation_negative: 0 },
        non_calculables: { total: 0, sans_theorique: 0, sans_variation: 0 }, analyse: { mesurables: 4, dans_seuil: 3, hors_seuil: 1, non_mesurables: 5, non_calculables: 1, non_certifiables: 0 } } } } as unknown as ConsoResponse);
    rendu(<DashboardSheet data={undefined} stockData={{ kpis: {} } as unknown as FuelStockResponse} onNavigateTab={vi.fn()} onActualiser={vi.fn()} />);
    const part = (await screen.findByText("Écart dans le seuil")).closest("section, div")!;
    expect(part).toBeTruthy();
    expect(screen.getByText("75 %")).toBeTruthy();
    expect(screen.queryByText("Certifiés")).toBeNull();
    expect(screen.getByText(/Période d'analyse, pour information/)).toBeTruthy();
    vi.restoreAllMocks();
  });
  it("évolution : un mois issu du calcul de test est nommé", () => {
    const h = [{ mois: "2026-10", valeur: 10 }, { mois: "2026-11", valeur: 12, origine: "calcul_test" }];
    const data = { indicateurs: ["conso_theorique_l", "variation_stock_l", "livraisons_l"].map((cle) => ({ cle, libelle: cle, valeur: 1, unite: "L", definition: "", historique: h })) } as unknown as VueEnsembleData;
    render(<Evolution data={data} />);
    expect(screen.getByRole("note").textContent).toMatch(/nov.*: calcul EnerTrack \(test\)/i);
    expect(screen.getByRole("note").textContent).not.toMatch(/oct/i);
  });
  it("évolution : seule la série recalculée est nommée, les barres de la clôture ne sont pas mises en doute", () => {
    const h = (origine?: string) => [{ mois: "2026-11", valeur: 12, origine }];
    const data = { indicateurs: ([["conso_theorique_l", "calcul_test"], ["conso_variation_l"], ["livraisons_l"]] as Array<[string, string?]>).map(([cle, o]) => ({ cle, libelle: cle, valeur: 1, unite: "L", definition: "", historique: h(o) })) } as unknown as VueEnsembleData;
    render(<Evolution data={data} />);
    expect(screen.getByRole("note").textContent).toMatch(/^nov.*2026, .*théorique.* : calcul EnerTrack \(test\), pas un chiffre de la clôture/i);
    expect(screen.getByRole("note").textContent).not.toMatch(/livraison|variation/i);
  });
  it("bilan du mois : le bilan terrain plus long que le mois donne son écart et son seuil", async () => {
    vi.spyOn(API, "getBilanMois").mockResolvedValue({ calcule: true, check: { boucle: true, valeur_l: 0 }, perimetre: { sites: 1, dans_bilan: 1, hors_bilan: 0, avec_conso_theorique: 1, regle: "r", motifs_hors_bilan: {} }, totaux: {},
      tickets: { total: 1, lignes: [{ site_id: "LONG", sorties_cuve_l: 700, conso_retenue_l: 700, conso_theorique_l: 620, ecart_non_explique_l: 44, seuil_l: 50, bilan_terrain: { debut: "2026-11-05", fin: "2026-12-31", ecart_l: 80, seuil_l: 56 } }] } } as unknown as Awaited<ReturnType<typeof API.getBilanMois>>);
    rendu(<BilanMoisCard />);
    const tr = (await screen.findByText("LONG")).closest("tr")!;
    expect(tr.textContent).toMatch(/80 L\s*bilan terrain du 05\/11 au 31\/12 ; part du mois : 44 L56 L/);
    vi.restoreAllMocks();
  });
  it("bilan du mois : la régularisation est une ligne à part, hors de l'écart", async () => {
    const bilan = (o: object) => ({ calcule: true, check: { boucle: true, valeur_l: 0 }, perimetre: { sites: 2, dans_bilan: 2, hors_bilan: 0, avec_conso_theorique: 2, regle: "r", motifs_hors_bilan: {} }, tickets: { total: 1, lignes: [] },
      totaux: { stock_debut_l: 1, livre_l: 1, transferts_l: 0, stock_fin_l: 1, sorties_cuve_l: 1, conso_retenue_l: 1320, pertes_qualifiees_l: 0, conso_theorique_l: 1000, ecart_non_explique_l: 20, regularisations_l: 300 }, ...o }) as unknown as Awaited<ReturnType<typeof API.getBilanMois>>;
    vi.spyOn(API, "getBilanMois").mockResolvedValue(bilan({}));
    const a = rendu(<BilanMoisCard />);
    const tr = (await screen.findByText("dont régularisations d'un mois déjà envoyé, hors de l'écart")).closest("tr")!;
    expect(within(tr).getByText("300 L")).toBeTruthy();
    expect(screen.getByText("Écart non expliqué (conso retenue − régularisations − théorique)")).toBeTruthy();
    a.unmount();
    vi.spyOn(API, "getBilanMois").mockResolvedValue(bilan({ analyse: true }));
    const b = rendu(<BilanMoisCard />);
    await screen.findByText(/période d'analyse, sans certification/);
    expect(b.container.textContent).not.toContain("non certifié");
    vi.restoreAllMocks();
  });
});
