import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import EcartRedevanceTab from "./EcartRedevanceTab";
import * as apiFin from "./api";
import type { EcartsRedevance, LigneEcart } from "./api";
import { mentionLoad, phraseLoad } from "./origineLoad";

const net = (t: string | null | undefined) => t?.replace(/\s/g, " ");
const et = { redevance: "250000.000", typologie: "A_Ax_GG", configuration: "OUTDOOR", load_w: 2500, load_origine: "MOIS", load_mois: "2026-11" };
const ak = { typologie: "A_Ax_GG", configuration: "Outdoor", load_w: 2000, prorata: "1.0000", redevance: "200000.000", mois_entier: "200000.000", cible_kwh: "900" };
const l = (site_id: string, x: Partial<LigneEcart>): LigneEcart => ({ site_id, site_name: null, zone: "DKR", cause: "LOAD", ecart: "50000.000", evalue: true, connu: true, enertrack: et, aktivco: ak, ...x });
const d: EcartsRedevance = {
  periode: "2026-11", date_facture: "2026-10-01", fichier: "targets.xlsx", sites_compares: 3, sites_en_ecart: 2, redevance_enertrack: "2650000.000", redevance_facturee: "1390000.000",
  ecart_plus: "1280000.000", ecart_moins: "-20000.000", loads: { MOIS: 2, MESURE: 1 },
  causes: { LOAD: { sites: 1, ecart: "50000.000" }, TYPOLOGIE: { sites: 1, ecart: "-20000.000" }, EGAL: { sites: 1, ecart: "0" }, SANS_REDEVANCE: { sites: 1, ecart: "0" } },
  lignes: [l("DKR_0001", {}), l("DKR_0002", { cause: "TYPOLOGIE", ecart: "-20000.000", enertrack: { ...et, redevance: "180000", load_w: 2000, load_origine: "MESURE" }, aktivco: { ...ak, configuration: "Indoor", prorata: "0.5000", redevance: "100000" } }),
    l("DKR_0003", { cause: "EGAL", ecart: "0.000" }), l("DKR_0099", { cause: "SANS_REDEVANCE", ecart: null, enertrack: null, evalue: false, connu: false })],
};
const rendre = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><EcartRedevanceTab annee={2026} mois={11} /></QueryClientProvider>);
const lignes = async () => (await screen.findAllByRole("row")).slice(1).map((r) => net(r.textContent));

describe("Écart de redevance par site", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("dit la condition qui manque quand un site facturé n'est pas évalué", async () => {
    vi.spyOn(apiFin, "fetchEcartsRedevance").mockResolvedValue({ ...d, causes: { SANS_REDEVANCE: { sites: 1, ecart: "0" } },
      lignes: [l("DKR_0010", { cause: "SANS_REDEVANCE", ecart: null, enertrack: null, evalue: false, connu: true, raison: "« Paiement facture » = Sonatel, pas Aktivco" })] });
    rendre();
    fireEvent.change(await screen.findByRole("combobox"), { target: { value: "SANS_REDEVANCE" } });
    expect((await lignes())[0]).toContain("Pas dans l'évaluation financière du mois : « Paiement facture » = Sonatel, pas Aktivco.");
  });

  it("montre les sites en écart, leur cause et le load provisoire", async () => {
    vi.spyOn(apiFin, "fetchEcartsRedevance").mockResolvedValue(d);
    rendre();
    const t = await lignes();
    expect(t).toHaveLength(2);
    expect(t[0]).toBe("DKR_0001250 000 FCFA200 000 FCFA+50 000 FCFALoad différent2 500 W2 000 WA_Ax_GG · OUTDOOR");
    expect(t[1]).toBe("DKR_0002180 000 FCFA200 000 FCFAmois entier-20 000 FCFATypologie ou configuration différente2 000 Wload mesuré2 000 WA_Ax_GG · OUTDOORfacturé : A_Ax_GG · Indoor");
    expect(net(screen.getByRole("group", { name: "Indicateurs" }).textContent)).toContain("Écart+1,3 M FCFA+1,3 M FCFA et -20 000 FCFA");
    expect(net(screen.getByRole("note").textContent)).toBe("1 sites n'ont pas encore de load importé pour ce mois : leur redevance est provisoire (load mesuré 1).");
  });

  it("explique l'écart d'un site au clic : les deux côtés, le mois entier et la source", async () => {
    vi.spyOn(apiFin, "fetchEcartsRedevance").mockResolvedValue(d);
    rendre();
    fireEvent.click(await screen.findByRole("button", { name: /^-20\s000\sFCFA$/ }));
    const t = net((await screen.findByRole("dialog")).textContent)!;
    for (const x of ["Même puissance, mais la facture utilise une autre typologie", "A_Ax_GG · OUTDOOR · 2 000 W (load mesuré)", "Montant écrit dans la facture", "site facturé 50 % du mois", "targets.xlsx, facture du 01/10/2026", "le load mesuré sur le site pendant le mois"])
      expect(t).toContain(x);
  });

  it("filtre par cause, cherche un site et dit pourquoi une redevance manque", async () => {
    vi.spyOn(apiFin, "fetchEcartsRedevance").mockResolvedValue(d);
    rendre();
    const choix = await screen.findByLabelText("Cause de l'écart");
    expect(within(choix).getAllByRole("option").map((o) => net(o.textContent))).toEqual(["Tous les écarts (2)", "Load différent (1)", "Typologie ou configuration différente (1)", "Même redevance (1)", "Facturé, sans redevance dans EnerTrack (1)", "Tous les sites (4)"]);
    fireEvent.change(choix, { target: { value: "SANS_REDEVANCE" } });
    expect((await lignes())[0]).toContain("DKR_0099n.d.200 000 FCFAn.d.Facturé, sans redevance dans EnerTrackCe site n'existe pas dans la Gestion des sites.n.d.");
    fireEvent.change(choix, { target: { value: "TOUS" } });
    fireEvent.change(screen.getByLabelText("Rechercher un site"), { target: { value: "0003" } });
    expect(await lignes()).toHaveLength(1);
  });

  it("dit qu'il n'y a pas de facture, ou que la lecture a échoué, sans montrer de 0", async () => {
    const lire = vi.spyOn(apiFin, "fetchEcartsRedevance").mockResolvedValue({ ...d, date_facture: null, lignes: [] });
    const { unmount } = rendre();
    expect(await screen.findByText(/Non disponible : aucune facture Aktivco/)).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
    unmount();
    lire.mockRejectedValue(new Error("500"));
    rendre();
    expect(await screen.findByRole("alert")).toHaveTextContent("n'ont pas pu être lus");
  });

  it("dit de renvoyer le fichier déjà dans Configuration quand sa copie a disparu", async () => {
    const lire = vi.spyOn(apiFin, "fetchEcartsRedevance").mockResolvedValue({ ...d, date_facture: null, lignes: [], non_lu: { fichier: "Fuel & Grid Targets.xlsx", date_facture: "2026-10-01", copie: false } });
    const { unmount } = rendre();
    expect((await screen.findByText(/copie du fichier n'est plus sur le serveur/)).closest("[role=status]")).toHaveTextContent("Le fichier « Fuel & Grid Targets.xlsx » (facture du 01/10/2026) est bien dans Configuration");
    expect(screen.getByRole("link", { name: "Configuration" })).toHaveAttribute("href", "/modules/suivi-carburant/configuration");
    expect(screen.queryByText(/aucune facture Aktivco/)).toBeNull();
    unmount();
    lire.mockResolvedValue({ ...d, non_lu: { fichier: "b.xlsx", date_facture: "2026-11-01", copie: true } });
    rendre();
    expect(await screen.findByText(/Elle le sera cette nuit/)).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();                       // la facture précédente reste affichée
  });

  it("montant recalculé avec le catalogue : signalé partout, et hors catalogue sans faux montant", async () => {
    const r = { ...ak, recalcule: true };
    const lire = vi.spyOn(apiFin, "fetchEcartsRedevance").mockResolvedValue({ ...d, montants: "CATALOGUE", causes: { ...d.causes, MONTANT_INCONNU: { sites: 1, ecart: "0" } },
      lignes: [l("DKR_0001", { aktivco: r }), l("DKR_0007", { cause: "MONTANT_INCONNU", ecart: null, aktivco: { ...r, redevance: null, mois_entier: null } })] });
    const { unmount } = rendre();
    expect(net((await screen.findByText("Redevance facturée recalculée.")).parentElement?.textContent)).toContain("mais pas le montant. EnerTrack le reprend dans le catalogue Aktivco");
    expect(net(screen.getByRole("group", { name: "Indicateurs" }).textContent)).toContain("facture du 01/10/2026, recalculée");
    fireEvent.change(screen.getByLabelText("Cause de l'écart"), { target: { value: "MONTANT_INCONNU" } });
    expect((await lignes())[0]).toContain("DKR_0007250 000 FCFAn.d.n.d.Facturé, montant hors catalogue");
    fireEvent.change(screen.getByLabelText("Cause de l'écart"), { target: { value: "ECARTS" } });
    fireEvent.click(screen.getByRole("button", { name: /^\+50\s000\sFCFA$/ }));
    expect(net((await screen.findByRole("dialog")).textContent)).toContain("Redevance facturée, recalculéeA_Ax_GG · Outdoor · 2 000 W200 000 FCFA");
    unmount();
    lire.mockResolvedValue({ ...d, date_facture: null, lignes: [], non_lu: { fichier: "b.xlsx", date_facture: "2026-10-01", copie: true, sans_grid: true } });
    rendre();
    expect(await screen.findByText(/il ne contient pas la redevance Grid/)).toBeInTheDocument();
    expect(screen.queryByText(/cette nuit|Renvoyez/)).toBeNull();
  });

  it("ne signale l'origine que d'un load provisoire", () => {
    expect([mentionLoad("MOIS", "2026-11"), mentionLoad("REFERENTIEL"), mentionLoad(null), phraseLoad("MOIS")]).toEqual([null, null, null, undefined]);
    expect([mentionLoad("MESURE", "2026-11"), mentionLoad("DERNIER_CONNU", "2026-08"), mentionLoad("FACTURE", "2026-10")]).toEqual(["load mesuré", "load : août 2026", "puissance facturée"]);
  });
});
