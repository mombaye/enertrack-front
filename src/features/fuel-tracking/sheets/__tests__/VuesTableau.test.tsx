// Note de l'Energy Desk du 31/12/2026 : bloc Stock final regroupé (F8), vues enregistrées (F11), cartes du téléphone (F15), export de la vue (F16).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { blocsTableau, lignesTableauDetaille, lignesVue, OutputFormatTable } from "../OutputFormatTable";
import { memeVue, VuesTableau } from "../VuesTableau";
import { pourquoiEtAction } from "../stockFinal";
import type { ConsoRow, EtatVueTableau, LigneTotaux } from "@/services/fuelTracking";

const api = vi.hoisted(() => ({ getVuesTableau: vi.fn(), enregistrerVueTableau: vi.fn(), supprimerVueTableau: vi.fn() }));
vi.mock("@/services/fuelTracking", async (o) => ({ ...(await o<object>()), ...api }));

const texte = (e: Element | null | undefined) => (e?.textContent ?? "").replace(/[\u202f\u00a0]/g, " ").replace(/\s+/g, " ").trim();
const ligne = (id: string, x: Record<string, unknown> = {}) => ({
  site_id: id, site_name: `Site ${id}`, boost: null, stock: { bilan_id: null, action: "Aucune action" }, inventaire: { region: "Kolda" }, estimation_theorique: {}, analyse_mensuelle: {}, analyse_target: {}, estimation_stock: {},
  ravitaillement: {}, analyse_variation: {}, moteur: { type: "MOIS", conso_l: 1 }, ...x }) as unknown as ConsoRow;
const OUVERT = ligne("BKL_0098", {
  stock: { bilan_id: null, action: "Relevé de fin à faire entre le 31/12/2026 et le 05/01/2027" },
  fin_periode: { etat: "Ouverte, 46 j et plus", niveau: "rouge", jours: 56, depuis: "2026-11-05", motif: "56 j entre le dernier relevé réel et le 31/12/2026" },
  stock_final_terrain: { date: null, retenue_l: null, source: "PÉRIODE OUVERTE (56 j depuis le dernier relevé)", jours_ouverts: 56, terrain_l: null, gardiennage_l: null, fms_l: null },
  dernier_releve: { date: "2026-11-05", quantite_l: 205, source: "Ticket refueling (niveau après)", remarque: "relevé de départ : aucun relevé valable depuis", fms_date: "2026-12-28", fms_l: 188 },
  stock_final_sources: { fms_fiabilite_pct: 42.5, fms_certification: "Non certifié", fms_fiabilite: { certification: { code: "NON_CERTIFIE", libelle: "Non certifié", pourquoi: "fiabilité sous le seuil" } } },
  incoherences: { nb: 1, codes: "D8", liste: [{ code: "D8", colonnes: ["estimation_theorique.tm_dg_on_h"], motif: "0 h de marche, mais 5 h retenues" }] },
});
const FERME = ligne("MBR_1197", {
  stock: { bilan_id: 1, action: "Écart de 109 L à qualifier" }, fin_periode: { etat: "Fermée", niveau: "vert", jours: null, depuis: "2026-12-22", motif: "relevé réel du 22/12/2026" },
  stock_final_terrain: { date: "2026-12-22", retenue_l: 100, source: "Relevé ENOC", terrain_l: 100, gardiennage_l: 140, fms_l: null },
  dernier_releve: { date: "2026-12-22", quantite_l: 100, source: "Relevé ENOC", remarque: null, ferme_le_mois: true }, stock_final_sources: { compteur_retenu_h: 1200 },
  analyse_variation: { certification: { statut: "NON_CERTIFIE", libelle: "À qualifier", regle: "règle", regle_version: "v" } },
});
const TOTAUX = [{ cle: "tableau", libelle: "Total (2)", sites: 2, totaux: { stock_final_terrain: { retenue_l: { total: 100, sites: 1 } } } }] as unknown as LigneTotaux[];
const afficher = (x: Partial<Parameters<typeof OutputFormatTable>[0]> = {}) => render(<OutputFormatTable rows={[OUVERT, FERME]} onDetail={vi.fn()} totauxLignes={TOTAUX} {...x} />);
const titres = () => ([...screen.getAllByRole("row").find((r) => within(r).queryByText("ID du site"))!.children] as HTMLElement[]).map((c) => c.dataset.titre ?? "");
const cellule = (id: string, h: string) => texte(screen.getByRole("button", { name: `Voir le détail du site ${id}` }).closest("tr")!.children[titres().indexOf(h)]);
const GROUPE = ["Fin de période", "Stock final retenu (L)", "Source retenue", "Dernier relevé réel", "Pourquoi et action", "Autres sources"];
const DETAIL = blocsTableau(undefined, true).find((b) => b.cle === "final")!.cols.map((c) => c.h);
const options = () => ({ barres: true, masquerVides: false, figer: false, finalDetaille: false });
beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); });

describe("F8 : bloc Stock final regroupé", () => {
  it("6 colonnes au lieu de 15, les 7 suivantes inchangées, et « détail » les rend toutes", () => {
    const a = afficher();
    const i = titres().indexOf("Stock final retenu (L)") - 1;
    expect(titres().slice(i, i + 14)).toEqual([...GROUPE, ...DETAIL.slice(15), ""]);
    expect(DETAIL.length).toBe(22);
    fireEvent.click(screen.getByRole("button", { name: "▸ détail" }));
    expect(DETAIL.every((h) => titres().includes(h))).toBe(true);
    expect(titres()).not.toContain("Autres sources");
    a.unmount(); afficher();                                                      // retenu à la visite suivante
    expect(titres()).toContain("Pourquoi il ne ferme pas le mois");
    fireEvent.click(screen.getByRole("checkbox", { name: "Stock final détaillé" }));
    expect(titres()).toContain("Autres sources");
  });
  it("mêmes valeurs que le détail, « non fiable » en gris, une source égale au stock retenu n'est pas répétée", () => {
    afficher();
    expect(GROUPE.slice(1).map((h) => cellule("BKL_0098", h))).toEqual(["", "n.d.", "05/11/2026 · 205 LTicket refueling (niveau après)",
      "Relevé de départ : aucun relevé valable depuisRelevé de fin à faire entre le 31/12/2026 et le 05/01/2027", "Fuel Sensor · 28/12/2026 · 188 L42,5 % · non fiable"]);
    expect(GROUPE.slice(1).map((h) => cellule("MBR_1197", h))).toEqual(["100", "Relevé ENOC", "22/12/2026 · 100 LRelevé ENOC", "Période fermée", "Gardiennage / ENOC · 140 L"]);
    fireEvent.click(screen.getByRole("button", { name: "▸ détail" }));
    const badge = screen.getByText(/Non fiable/);
    expect(badge.style.color).toBe("rgb(91, 107, 130)");
    expect(screen.queryByText(/✗ Non certifié/)).toBeNull();
  });
  it("sans relevé connu : n.d. ou le motif, jamais 0 ; un site boosté n'attend rien", () => {
    expect(pourquoiEtAction(ligne("X", { fin_periode: { etat: "Pas de stock de départ", niveau: "rouge", jours: null, motif: "import S5 absent" }, dernier_releve: { date: null, motif: "import S5 absent" }, stock: { action: "Donnée manquante : import S5 absent" } })))
      .toEqual({ pourquoi: "Pas de stock de départ", action: "Donnée manquante : import S5 absent", urgent: true, motif: "import S5 absent" });
    expect(pourquoiEtAction(ligne("X", { fin_periode: { etat: "Hors bilan (site boosté)", niveau: "hors" } })).action).toBeNull();
    afficher({ rows: [ligne("VIDE")] });
    expect(["Dernier relevé réel", "Pourquoi et action", "Autres sources"].map((h) => cellule("VIDE", h))).toEqual(["n.d.", "n.d.", "aucune"]);
  });
  it("un filtre posé sur une colonne du détail garde son nom ; avant décembre 2026, rien ne change", () => {
    const { unmount } = afficher({ colFilters: { "dernier_releve.source": ["X"], "analyse_variation.certification.libelle": ["À qualifier"] }, onColFilter: vi.fn(), loadValues: vi.fn(async () => []) });
    expect(texte(screen.getByRole("group", { name: "Filtres et tri en cours" }))).toContain("Stock final · Source du dernier relevé : X");
    expect(texte(screen.getByRole("group", { name: "Filtres et tri en cours" }))).toContain("Analyse variation · Certification : À qualifier");
    unmount();
    afficher({ moteurUnique: false });
    expect(screen.queryByRole("button", { name: "▸ détail" })).toBeNull();
    expect(titres()).toContain("Date de Relevé Finale");
  });
});

describe("F16 : export de la vue", () => {
  const vue = (x: Partial<ReturnType<typeof options>> = {}, replis: string[] = [], gardees: string[] = []) => lignesVue([OUVERT, FERME], TOTAUX, undefined, true, { replis: replis as never, opts: { ...options(), ...x } }, gardees);
  it("les blocs repliés n'y sont pas ; une colonne regroupée est écrite en cases séparées", () => {
    const x = vue({}, ["inventaire", "initial", "ravitaillement", "theorique", "variation", "mensuelle", "target", "estimation"]);
    expect(x.entetes.slice(0, 9)).toEqual(["ID du site", "Points d'attention", "Stock final · Fin de période", "Stock final · Stock final retenu (L)", "Stock final · Source retenue",
      "Stock final · Dernier relevé réel connu : date", "Stock final · Dernier relevé réel connu : quantité (L)", "Stock final · Dernier relevé réel connu : source", "Stock final · Pourquoi"]);
    expect(new Set(x.entetes).size).toBe(x.entetes.length);
    x.lignes.forEach((l) => expect(l.length).toBe(x.entetes.length));
    const v = (k: number, h: string) => x.lignes[k][x.entetes.indexOf(`Stock final · ${h}`)];
    expect([v(0, "Dernier relevé réel connu : quantité (L)"), v(1, "Stock final retenu (L)"), v(2, "Stock final retenu (L)"), v(1, "Action")]).toEqual([205, 100, 100, ""]);
    expect(x.lignes[2][0]).toBe("Total (2)");
  });
  it("colonnes vides masquées comme à l'écran, sauf celle qui porte un filtre ; l'export du tableau garde tout", () => {
    const tout = vue().entetes.length, sans = vue({ masquerVides: true }).entetes;
    expect(sans.length).toBeLessThan(tout);
    expect(sans).not.toContain("Inventaire · Ville");
    expect(vue({ masquerVides: true }, [], ["inventaire.ville"]).entetes).toContain("Inventaire · Ville");
    expect(lignesTableauDetaille([OUVERT], null, undefined, true).entetes.length).toBe(2 + blocsTableau(undefined, true).reduce((s, b) => s + b.cols.length, 0));
  });
});

describe("F15 : cartes du téléphone", () => {
  it("une carte par site : pastille, certification, motif, dernier relevé, stock retenu, première incohérence", () => {
    const onDetail = vi.fn();
    afficher({ cartes: true, onDetail, colFilters: { "inventaire.region": ["Kolda"] }, onColFilter: vi.fn(), loadValues: vi.fn(async () => []) });
    expect(screen.queryByRole("table")).toBeNull();
    const c = within(screen.getByRole("list", { name: "Sites à traiter" })).getAllByRole("button");
    expect(c.map(texte)).toEqual([
      "BKL_0098 Site BKL_0098Ouverte · 56 jn.d.Relevé de départ : aucun relevé valable depuisRelevé de fin à faire entre le 31/12/2026 et le 05/01/2027Dernier relevé : 05/11/2026 · 205 LTicket refueling (niveau après)≠ 0 h de marche, mais 5 h retenues",
      "MBR_1197 Site MBR_1197Fermée · 22/12✕ À qualifierPériode ferméeDernier relevé : 22/12/2026 · 100 LRelevé ENOCStock final retenu : 100 L"]);
    expect(c[0].style.borderLeft).toContain("5px solid");
    expect(screen.getByRole("group", { name: "Filtres et tri en cours" })).toBeTruthy();                // les filtres restent visibles et retirables
    fireEvent.click(c[1]);
    expect(onDetail).toHaveBeenCalledWith(FERME);
  });
  it("aucun site : dit pourquoi la liste est vide", () => {
    afficher({ cartes: true, rows: [] });
    expect(screen.getByText(/Aucun site ne correspond aux filtres/)).toBeTruthy();
  });
});

describe("F11 : vues enregistrées", () => {
  const PRETE = { cle: "incoherences", nom: "Incohérences à vérifier", aide: "Deux chiffres se contredisent", etat: { filtres_colonnes: { "incoherences.codes": ["sauf:"] }, blocs_replies: [] } };
  const SIENNE = { id: 7, nom: "Ma zone", etat: { zone: "Kolda", blocs_replies: ["inventaire"], final_detaille: true }, modifie_le: "2026-12-31T10:00:00" };
  const ECRAN: EtatVueTableau = { filtres_colonnes: {}, zone: "Thiès", blocs_replies: [], final_detaille: false };
  const monter = (ecran = ECRAN) => { const onOuvrir = vi.fn(); render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><VuesTableau ecran={ecran} onOuvrir={onOuvrir} /></QueryClientProvider>); return onOuvrir; };
  beforeEach(() => { api.getVuesTableau.mockResolvedValue({ pretes: [PRETE], personnelles: [SIENNE] }); api.enregistrerVueTableau.mockResolvedValue({}); api.supprimerVueTableau.mockResolvedValue(undefined); });
  const ouvrir = async () => { fireEvent.click(screen.getByRole("button", { name: /^Vue/ })); return within(await screen.findByRole("dialog", { name: "Vues du tableau" })); };

  it("ouvre une vue prête ou la sienne, et dit laquelle est affichée", async () => {
    const onOuvrir = monter();
    fireEvent.click(await (await ouvrir()).findByRole("button", { name: "Incohérences à vérifier" }));
    expect(onOuvrir).toHaveBeenCalledWith(PRETE.etat);
    expect(screen.queryByRole("dialog")).toBeNull();
    monter({ ...SIENNE.etat, filtres_colonnes: {}, tri_colonne: undefined });
    expect(await screen.findByRole("button", { name: "Vue : Ma zone" })).toBeTruthy();
  });
  it("enregistre la vue affichée, prévient avant de remplacer et montre le refus du serveur", async () => {
    monter();
    fireEvent.click(await (await ouvrir()).findByRole("button", { name: "Enregistrer la vue affichée" }));
    const champ = screen.getByRole("textbox", { name: "Nom de la vue" });
    expect((screen.getByRole("button", { name: "Enregistrer" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(champ, { target: { value: "ma zone" } });
    expect(screen.getByText(/elle sera remplacée/)).toBeTruthy();
    api.enregistrerVueTableau.mockRejectedValueOnce({ response: { data: { detail: "30 vues au plus" } } });
    fireEvent.click(screen.getByRole("button", { name: "Remplacer" }));
    expect((await screen.findByRole("alert")).textContent).toBe("30 vues au plus");
    fireEvent.click(screen.getByRole("button", { name: "Remplacer" }));
    await waitFor(() => expect(screen.queryByRole("textbox")).toBeNull());
    expect(api.enregistrerVueTableau).toHaveBeenLastCalledWith("ma zone", ECRAN);
  });
  it("supprime après confirmation ; une panne du serveur se dit et se retente", async () => {
    monter();
    const m = await ouvrir();
    fireEvent.click(await m.findByRole("button", { name: "Supprimer la vue Ma zone" }));
    expect(api.supprimerVueTableau).not.toHaveBeenCalled();
    fireEvent.click(m.getByRole("button", { name: "Supprimer" }));
    await waitFor(() => expect(api.supprimerVueTableau.mock.calls[0]?.[0]).toBe(7));
  });
  it("deux vues sont les mêmes quels que soient l'ordre des filtres et les réglages absents", () => {
    expect(memeVue({ filtres_colonnes: { a: ["1", "2"], b: ["3"] } }, { filtres_colonnes: { b: ["3"], a: ["2", "1"] }, blocs_replies: [], zone: undefined, final_detaille: true })).toBe(true);
    expect(memeVue({ zone: "Kolda" }, { zone: "Thiès" })).toBe(false);
    expect(memeVue({ final_detaille: true }, { final_detaille: false })).toBe(false);
  });
});
