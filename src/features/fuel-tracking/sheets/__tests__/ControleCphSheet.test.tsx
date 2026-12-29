// Contrôle CPH, lecture simple (29/12/2026) : cinq chiffres utiles, une liste triée par écart, le technique rangé en bas,
// sans perdre un filtre, un export, une aide ni une colonne.
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import * as API from "@/services/fuelTracking";
import type { CphPeriodResponse } from "@/services/fuelTracking";
import { ControleCphSheet } from "../ControleCphSheet";

const ev = { availability_pct: 100, days_valid: 31, exploitable: true, rejection: null };
const ligne = {
  site_id: "AAA_0001", site_name: "Site A", controle: "SOUS_CONSO", cph_reel_l_h: 2.25, cph_reel_motif: null, kind: "OUTDOOR", zone: "Thiès", ge_label: "J33", start: "2026-12-01", end: "2026-12-28", days: 28,
  rapprochement_statut: "NON_CERTIFIE", rapprochement: { source_comparaison: "CONSO_RETENUE", conso_stock_l: 900, conso_theorique_l: 1240, heures_h: 410.5, heures_source: "TM DG ON (J)", cph_l_h: 3.02, jours_conso_calculee: 29, jours_observation: 31,
    ecart_l: -340, ecart_pct: -27.4, motifs: [], stock_initial_l: 500, stock_final_l: 200, livraisons_l: 600,
    rajouts_l: null, retraits_l: null, vols_l: null, vidanges_l: null, livraisons_statut: null },
  blocage: null, correspondance: null, curve: null, curve_reason: null, data_issue: null, motifs: [], motif_cph: null,
  runtime_total_h: 400, runtime_days: 28, runtime_source_main: "DSE", cph_moy_l_h: 3, charge_moy_pct: 50, conso_theorique_l: 1200, conso_partielle_l: null, conso_days: 28,
  p_ge_moy_kw: 10, power_source_main: null, extrapolated_days: 0, cph_status: "COMPLET", sources: { DSE: ev, REDRESSEUR: ev, DAY_DG_ON: ev, COMPTEUR_TERRAIN: ev },
};
const reponse = {
  start: "2026-12-01", end: "2026-12-28", days: 28,
  synthesis: { sites: 440, sites_total: 542, sites_sans_ge: 102, cph_calcules: 400, conso_theorique_complete: 380, rapprochements_calcules: 300, certifies: 250, non_certifies: 50,
    donnees_incompletes: 100, rapprochement_cph_non_calcule: 40,
    blocages: [{ code: "CPH_PARTIEL", etape: "cph", label: "CPH incomplet", sites: 40 }, { code: "OBSERVATION_ABSENTE", etape: "rapprochement", label: "Relevé de stock absent", sites: 100 }],
    controle: { part_controlee_pct: 68.2, sites_compares: 300, sites_non_controles: 140, conso_stock_l: 118400, conso_theorique_l: 104200, ecart_l: 14200, ecart_pct: 13.6, heures_h: 32000, cph_reel_l_h: 3.7, cph_theorique_l_h: 3.256,
      cph_ecart_pct: 13.6, groupes: { SURCONSO: { sites: 38, ecart_l: 17400 }, SOUS_CONSO: { sites: 12, ecart_l: -3200 }, BILAN_A_QUALIFIER: { sites: 0, ecart_l: null },
        DANS_SEUIL: { sites: 250, ecart_l: 0 }, NON_CONTROLE: { sites: 140, ecart_l: null } } } },
  meta: { curves_total: 5, mappings_validated: 3, mappings_total: 4, observations_last_import: null, facts_last_sync: null, facts_last_date: "2026-12-28", facts_stale: false, last_sync_failed: false, can_validate: true },
  filters: { countries: ["SN"], zones: ["Thiès"], runtime_sources: ["DSE"], power_sources: [] },
  comparaison: { source: "CONSO_RETENUE", libelle: "conso réelle, conso théorique, heures et CPH de Suivi Conso Fuel", motif: null },
  cible_verdict: { sites_avec_verdict: 300, sites_avec_ge: 440, pct: 68.2, cible_pct: 90, cible_statut: "À valider par le PO", atteinte: false, denominateur: "x" },
  data: [ligne, { ...ligne, site_id: "BBB_0002", controle: "NON_CONTROLE", cph_reel_l_h: null, cph_reel_motif: "conso réelle n.d. dans Suivi Conso Fuel : stock final absent", rapprochement_statut: "DONNEES_INCOMPLETES",
    rapprochement: { ...ligne.rapprochement, conso_stock_l: null, ecart_l: null, ecart_pct: null, motifs: ["conso réelle n.d. dans Suivi Conso Fuel : stock final absent"] },
    blocage: { code: "OBSERVATION_INCOMPLETE", etape: "rapprochement", label: "Relevé de stock incomplet ou non validé", detail: "conso réelle n.d. dans Suivi Conso Fuel : stock final absent" } }], pagination: { page: 1, limit: 50, total: 440, totalPages: 9, hasPrev: false, hasNext: true },
} as unknown as CphPeriodResponse;

const src = { connected: true, last_data_date: "2026-12-28", last_run_at: null, error: null };
let periode: MockInstance<typeof API.getCphPeriod>;
const secours = { ...reponse, comparaison: { source: "STOCK_CPH", libelle: "bilan de stock du Contrôle CPH", motif: "Suivi Conso Fuel indisponible : comparaison au bilan de stock du Contrôle CPH" },
  data: [ligne, { ...ligne, site_id: "BBB_0002", controle: "NON_CONTROLE", cph_reel_l_h: null, cph_reel_motif: "aucune conso réelle à comparer sur cette période", rapprochement: null, rapprochement_statut: "DONNEES_INCOMPLETES",
    blocage: { code: "OBSERVATION_ABSENTE", etape: "rapprochement", label: "Relevé de stock absent", detail: null } }] } as unknown as CphPeriodResponse;
const voirConso = vi.fn();
const rendu = (onActualiser = vi.fn()) => {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <ControleCphSheet sources={{ snowflake: src, enoc: src } as unknown as API.FuelConsommationSources} onActualiser={onActualiser} onSuiviConso={voirConso} />
  </QueryClientProvider>);
  return onActualiser;
};

/** Mois entier d'il y a n mois (0 = en cours), comme le renvoie le serveur. */
const moisN = (n: number) => {
  const d = new Date(), iso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  return { debut: iso(new Date(d.getFullYear(), d.getMonth() - n, 1)), fin: iso(new Date(d.getFullYear(), d.getMonth() - n + 1, 0)) };
};

beforeEach(() => {
  sessionStorage.clear();
  vi.spyOn(API, "getConsommationsPeriodes").mockResolvedValue({ periodes: [], defaut: moisN(0) } as never);
  periode = vi.spyOn(API, "getCphPeriod").mockResolvedValue(reponse);
  vi.spyOn(API, "getCphFilePlaques").mockResolvedValue({ lignes: [], a_valider: 0, sites_concernes: 0, can_validate: false } as never);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("Contrôle CPH au design des écrans Fuel", () => {
  it("bandeau : titre, sources, actualisation, deux exports et trois aides", async () => {
    const actualiser = rendu();
    await screen.findByText("AAA_0001");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("ESCO SN · Contrôle CPH");
    expect(screen.getByText("Snowflake")).toBeTruthy();
    expect(screen.getByText("ENOC")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Actualis/ }));
    expect(actualiser).toHaveBeenCalledTimes(1);
    const exporte = vi.spyOn(API, "exportCph").mockRejectedValue(new Error("essai"));
    fireEvent.click(screen.getByRole("button", { name: "Exporter le contrôle" }));
    await waitFor(() => expect(exporte.mock.calls[0][0]).toBe("controle"));
    fireEvent.click(await screen.findByRole("button", { name: "Anomalies Fuel" }));
    await waitFor(() => expect(exporte.mock.calls[1]?.[0]).toBe("anomalies"));
    expect((await screen.findByRole("alert")).textContent).toContain("Export impossible");
    for (const aide of [/Pourquoi des sites sans contrôle \? \(140\)/, /Préparation des données \(\d\/5\)/, /Comment c'est calculé \?/]) expect(screen.getByRole("button", { name: aide })).toBeTruthy();
  });

  const espaces = (x: string | null | undefined) => (x ?? "").replace(/\s/g, " ");
  it("cinq chiffres utiles ; une carte ouvre ses sites, un second clic les rend tous", async () => {
    rendu();
    await screen.findByText("AAA_0001");
    const cartes = screen.getByRole("group", { name: "Indicateurs du contrôle CPH" });
    const txt = espaces(cartes.textContent);
    for (const x of ["Consommation réelle", "118 400 L", "attendu 104 200 L", "+14 200 L", "+13,6 %", "CPH réel du parc", "3,70 L/h", "attendu 3,26 L/h", "38 sites", "+17 400 L", "12 sites", "-3 200 L",
      "140 sites", "surtout : relevé de stock absent", "68,2 % des sites avec GE ont un verdict"]) expect(txt).toContain(x);
    fireEvent.click(within(cartes).getByRole("button", { name: /Consomment trop/ }));
    await waitFor(() => expect(periode.mock.calls.at(-1)?.[0]).toMatchObject({ controle: "SURCONSO", perimetre: "GE", tri: "priorite", page: 1 }));
    fireEvent.click(within(cartes).getByRole("button", { name: /Consomment trop/ }));
    await waitFor(() => expect(within(screen.getByRole("group", { name: "Sites à afficher" })).getByRole("button", { name: /Tous/ }).getAttribute("aria-pressed")).toBe("true"));
  });

  it("liste : groupes avec leur nombre, filtres d'avant toujours là, tous effaçables", async () => {
    rendu();
    await screen.findByText("AAA_0001");
    const groupes = within(screen.getByRole("group", { name: "Sites à afficher" }));
    expect(groupes.getAllByRole("button").map((b) => b.textContent)).toEqual(["Tous440", "Consomment trop38", "Moins que prévu12", "Conformes250", "Sans contrôle140"]);
    fireEvent.click(groupes.getByRole("button", { name: /Sans contrôle/ }));
    await waitFor(() => expect(periode.mock.calls.at(-1)?.[0]).toMatchObject({ controle: "NON_CONTROLE" }));
    fireEvent.click(screen.getByRole("button", { name: "Filtres" }));
    for (const f of ["Périmètre", "Verdict du rapprochement", "Point bloquant", "Rechercher un site", "Tri du tableau", "Pays", "Zone", "Source des heures de marche", "Source de la puissance", "Calcul du CPH",
      "Disponibilité runtime", "Statut mapping", "Statut courbe", "Motif CPH"]) expect(screen.getByLabelText(f)).toBeTruthy();
    const verdict = screen.getByLabelText("Verdict du rapprochement");
    expect([...verdict.querySelectorAll("option")].map((o) => o.textContent)).toEqual(["Verdict : tous", "Certifiés (250)", "Non certifiés (50)", "Données incomplètes (100)", "CPH non calculé (40)"]);
    fireEvent.change(verdict, { target: { value: "NON_CERTIFIE" } });
    await waitFor(() => expect(periode.mock.calls.at(-1)?.[0]).toMatchObject({ statut: "NON_CERTIFIE" }));
    fireEvent.change(screen.getByLabelText("Tri du tableau"), { target: { value: "site" } });
    await waitFor(() => expect(periode.mock.calls.at(-1)?.[0].tri).toBeUndefined());
    fireEvent.click(screen.getByRole("button", { name: "Effacer les filtres" }));
    await waitFor(() => { const p = periode.mock.calls.at(-1)?.[0]; expect([p?.statut, p?.controle, p?.perimetre]).toEqual([undefined, undefined, "GE"]); });
  });

  it("mêmes chiffres que Suivi Conso Fuel sur la ligne ; ce qui manque se voit dans cet écran, sur la même période", async () => {
    rendu();
    const a = (await screen.findByText("AAA_0001")).closest("tr")!, b = screen.getByText("BBB_0002").closest("tr")!;
    const ta = espaces(a.textContent);
    for (const x of ["Consomme moins que prévu", "Non certifié", "Vérifier : livraison non saisie", "900", "1 240", "-340 L", "-27,4 %", "410,5", "TM DG ON (J) · 29/31 j", "2,25", "3,02", "abaque 3,00"]) expect(ta).toContain(x);
    expect(ta).not.toContain("1 200");                                   // la théorique de l'abaque n'est pas mêlée à l'écart
    expect(espaces(b.textContent)).toContain("Relevé de stock incomplet");
    expect(espaces(b.textContent)).toContain("stock final absent");
    expect(within(b).queryByRole("button", { name: /Importer|Corriger/ })).toBeNull();
    fireEvent.click(within(b).getByRole("button", { name: /Voir Suivi Conso Fuel/ }));
    const p = periode.mock.calls[0][0];
    expect(voirConso).toHaveBeenLastCalledWith({ debut: p.start, fin: p.end });
    expect(screen.queryByText(/indisponible/)).toBeNull();
  });

  it("conso attendue comme Suivi Conso, avec la base de l'écart dessous ; régularisation et estimation dites ; relevés encore lus annoncés", async () => {
    const rec = { ...ligne.rapprochement, conso_stock_l: 700, conso_theorique_l: 580, conso_comparee_l: 610, theorique_comparee_l: 620, regularisation_l: 90, ecart_l: -10, ecart_pct: -1.6, jours_conso_calculee: 29, jours_observation: 31 };
    const li = (site_id: string, controle: string, x: object) => ({ ...ligne, site_id, controle, rapprochement: { ...rec, ...x } });
    periode.mockResolvedValue({ ...reponse, comparaison: { ...reponse.comparaison, sources_en_attente: 12 }, data: [
      li("REGUL", "DANS_SEUIL", {}),
      li("SANS_THEO", "DANS_SEUIL", { conso_theorique_l: null, theorique_motif: "courbe absente" }),
      li("ESTIME", "NON_CONTROLE", { regularisation_l: null, conso_estimee: true, borne_estimee: true, ecart_l: null, ecart_pct: null }),
    ] } as unknown as CphPeriodResponse);
    rendu();
    const texte = (x: string) => espaces(screen.getByText(x).closest("tr")!.textContent);
    await screen.findByText("REGUL");
    for (const x of ["700", "dont régularisation +90 L, hors de l'écart", "580", "ramenée à 31 j : 620 L", "-10 L"]) expect(texte("REGUL")).toContain(x);
    expect(texte("SANS_THEO")).toContain("base de l'écart : 620 L");                        // théorique affichée n.d., écart et statut gardés
    expect(texte("SANS_THEO")).toContain("Conforme");
    expect(texte("ESTIME")).toContain("borne estimée");
    expect(texte("ESTIME")).not.toContain("ramenée à");
    expect(espaces(screen.getByText(/Lecture des relevés ENOC/).textContent)).toContain("12 sites");
  });

  it("Suivi Conso Fuel indisponible : l'écran le dit et garde l'import des relevés", async () => {
    periode.mockResolvedValue(secours);
    rendu();
    const b = (await screen.findByText("BBB_0002")).closest("tr")!;
    expect(screen.getAllByRole("note").some((n) => n.textContent?.startsWith("Suivi Conso Fuel indisponible"))).toBe(true);
    expect(within(b).getByLabelText("non disponible : aucune conso réelle à comparer sur cette période")).toBeTruthy();
    fireEvent.click(within(b).getByRole("button", { name: /Importer les relevés/ }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
  });

  it("ouverture sur le mois en cours complet, comme Suivi Conso Fuel ; le mois choisi est gardé ; le technique est en bas", async () => {
    rendu();
    await screen.findByText("AAA_0001");
    const qualite = screen.getByText(/Qualité du calcul, préparation des données et plaques à valider/).closest("details")!;
    expect(qualite.open).toBe(false);
    for (const x of ["Sites avec GE", "CPH calculé", "Comparés au stock", "Sites avec GE ayant un verdict", "Base de comparaison", "Préparation", "Relevés : Suivi Conso Fuel"]) expect(qualite.textContent).toContain(x);
    const demandee = (p?: API.CphFilters) => ({ debut: p?.start, fin: p?.end });
    expect(periode.mock.calls.map(([p]) => demandee(p))).toEqual([moisN(0)]);          // mois complet, et rien demandé pour un autre mois
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("(en cours)");
    const select = screen.getByLabelText("Période") as HTMLSelectElement;
    expect(select.value.endsWith("(en cours)")).toBe(true);
    fireEvent.change(select, { target: { value: "Mois précédent" } });
    await waitFor(() => expect(demandee(periode.mock.calls.at(-1)?.[0])).toEqual(moisN(1)));
    cleanup();
    rendu();                                                                            // page quittée puis rouverte
    await screen.findByText("AAA_0001");
    expect((screen.getByLabelText("Période") as HTMLSelectElement).value).toBe("Mois précédent");
  });

  it("aucun verdict ou serveur pas encore à jour : « n.d. », jamais 0", async () => {
    periode.mockResolvedValue({ ...reponse, synthesis: { ...reponse.synthesis, controle: undefined } });
    rendu();
    await screen.findByText("AAA_0001");
    let cartes = screen.getByRole("group", { name: "Indicateurs du contrôle CPH" });
    expect(within(cartes).getAllByText("n.d.").length).toBe(5);
    expect(cartes.textContent).toContain("pas encore fourni par le serveur");
    expect(within(cartes).queryByRole("button", { name: /Consomment trop/ })).toBeNull();        // rien à filtrer
    cleanup();
    const c = reponse.synthesis.controle!;
    periode.mockResolvedValue({ ...reponse, synthesis: { ...reponse.synthesis, controle: { ...c, sites_compares: 0, conso_stock_l: null, conso_theorique_l: null, ecart_l: null, cph_reel_l_h: null } } });
    rendu();
    await screen.findByText("AAA_0001");
    cartes = screen.getByRole("group", { name: "Indicateurs du contrôle CPH" });
    expect(within(cartes).getAllByText("n.d.").length).toBe(4);
    expect(espaces(cartes.textContent)).toContain("140 sites");
  });

  it("un groupe choisi efface un verdict incompatible, et l'inverse", async () => {
    rendu();
    await screen.findByText("AAA_0001");
    fireEvent.click(screen.getByRole("button", { name: "Filtres" }));
    fireEvent.change(screen.getByLabelText("Verdict du rapprochement"), { target: { value: "CERTIFIE" } });
    await waitFor(() => expect(periode.mock.calls.at(-1)?.[0]).toMatchObject({ statut: "CERTIFIE" }));
    fireEvent.click(within(screen.getByRole("group", { name: "Sites à afficher" })).getByRole("button", { name: /Consomment trop/ }));
    await waitFor(() => { const p = periode.mock.calls.at(-1)?.[0]; expect([p?.controle, p?.statut]).toEqual(["SURCONSO", undefined]); });
    fireEvent.change(screen.getByLabelText("Point bloquant"), { target: { value: "CPH_PARTIEL" } });
    await waitFor(() => { const p = periode.mock.calls.at(-1)?.[0]; expect([p?.controle, p?.blocage]).toEqual([undefined, "CPH_PARTIEL"]); });
  });

  it("période personnalisée : les deux dates apparaissent et la période change", async () => {
    rendu();
    await screen.findByText("AAA_0001");
    expect(screen.queryByLabelText("Date de fin")).toBeNull();
    fireEvent.change(screen.getByLabelText("Période"), { target: { value: "libre" } });
    fireEvent.change(screen.getByLabelText("Date de début"), { target: { value: "2020-01-01" } });
    expect(screen.getByRole("alert").textContent).toContain("92 jours");
    fireEvent.change(screen.getByLabelText("Période"), { target: { value: "Mois précédent" } });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByLabelText("Date de début")).toBeNull();
  });

  it("tableau : vue simple et toutes les colonnes d'avant, chaque ligne alignée sur l'en-tête", async () => {
    rendu();
    await screen.findByText("AAA_0001");
    const titres = () => screen.getAllByRole("columnheader").filter((x) => x.getAttribute("scope") === "col").map((x) => x.textContent);
    const aligne = () => {
      const t = screen.getByRole("table"), [groupes, cols] = [...t.querySelectorAll("thead tr")], ligneCorps = t.querySelector("tbody tr")!;
      expect(cols.children.length).toBe(ligneCorps.children.length);
      expect([...groupes.children].reduce((n, c) => n + (c as HTMLTableCellElement).colSpan, 0)).toBe(cols.children.length);
    };
    expect(titres()).toEqual(["Site", "Résultat", "Conso réelle (L)", "Conso attendue (L)", "Écart", "Heures GE", "CPH réel (L/h)", "CPH attendu (L/h)", "À vérifier"]);
    aligne();
    fireEvent.click(screen.getByRole("button", { name: "Toutes les colonnes" }));
    expect(titres()).toEqual(["Site", "Dates", "Runtime (h)", "Source runtime", "Puissance (kW)", "Courbe", "CPH (L/h)", "Conso théorique abaque (L)", "Stock initial (L)", "Livraisons (L)",
      "Rajouts / retraits / vols / vidanges (L)", "Stock final (L)", "Conso stock (L)", "Conso attendue (L)", "Écart (L / %)", "Heures GE", "CPH réel / attendu (L/h)", "Statut", "Motifs"]);
    aligne();
  });
});
