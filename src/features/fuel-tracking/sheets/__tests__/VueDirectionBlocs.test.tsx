import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { EnteteMaquette, moisEntier, VueDirection } from "../SuivisConsoVues";
import type { ClotureEtat, ConsoResponse } from "@/services/fuelTracking";
import * as API from "@/services/fuelTracking";

const rendu = (ui: ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
const etat = (o: Partial<ClotureEtat> = {}): ClotureEtat => ({ mois: "2026-11", gele: false, peut_envoyer: true, destinataires_configures: 2, prix_litre: 636,
  envoi: null, export_erp: null, ...o });

const d = {
  periode: { debut: "2026-11-01", fin: "2026-11-30" },
  kpis_closing: { mois: "2026-11", kpis: { ecart_theorique_l: { valeur: 169884 }, vol_probable_l: { valeur: 28178 } } },
  vue_ensemble: {
    mois: "2026-11", periode: ["2026-11-01", "2026-11-30"], indicateurs: [],
    cloture: [
      { cle: "releves", libelle: "J+1 · Relevés de stock", detail: "632 / 798 sites relevés", etat: "fait" },
      { cle: "validation", libelle: "Validation Energy Desk", detail: "413 certifiés auto · 325 non certifiés", etat: "en_cours" },
      { cle: "envoi", libelle: "J+5 · Envoi Finance", detail: "gel du mois non disponible (lot à venir)", etat: "a_venir" },
      { cle: "erp", libelle: "Export ERP", detail: "prix du litre non disponible", etat: "a_venir" },
    ],
    certification: { sites: 863, certifies: 413, pct_certifies: 48, regle: "", non_certifies: { total: 325, ecart: 221, variation_negative: 104 },
      non_calculables: { total: 125, sans_theorique: 110, sans_variation: 15 }, certifies_manuellement: null },
    bilan: { lignes: [{ cle: "check_l", libelle: "CHECK", signe: "", valeur: 7363, controle: true }] },
  },
} as unknown as ConsoResponse;

describe("Vue Direction : écarts à expliquer et calendrier de clôture", () => {
  it("affiche les 4 écarts et ouvre les listes", async () => {
    vi.spyOn(API, "getCloture").mockResolvedValue(etat());
    const onDrill = vi.fn(), onAnalyse = vi.fn(), onBilan = vi.fn();
    rendu(<VueDirection d={d} liens={{ onDrill, onAnalyse, onBilan }} />);
    expect(screen.getByText("Écarts à expliquer")).toBeTruthy();
    const bloc = within(screen.getAllByRole("table").find((t) => t.textContent?.includes("Suite"))!);
    expect(bloc.getByText(/169\s884/)).toBeTruthy();
    expect(bloc.getByText(/28\s178/)).toBeTruthy();
    expect(bloc.getByText(/104\ssites/)).toBeTruthy();
    expect(bloc.getByText(/7\s363/)).toBeTruthy();
    fireEvent.click(screen.getByText("Analyse")); expect(onAnalyse).toHaveBeenCalled();
    fireEvent.click(screen.getAllByText("Liste")[0]); expect(onDrill).toHaveBeenCalledWith("vole");
    fireEvent.click(screen.getAllByText("Liste")[1]); expect(onDrill).toHaveBeenCalledWith("neg");
    fireEvent.click(screen.getByText("Détail")); expect(onBilan).toHaveBeenCalled();
    expect(screen.getByText("632 sites relevés sur 798")).toBeTruthy();
    expect(screen.getByText("325 sites encore à traiter")).toBeTruthy();
    await waitFor(() => expect((screen.getByText("Envoyer à la Finance") as HTMLButtonElement).disabled).toBe(false));
    expect((screen.getByText("Exporter vers l'ERP") as HTMLButtonElement).disabled).toBe(true);   // mois pas encore envoyé
  });

  it("envoie à la Finance après confirmation, avec justification si M-1 a changé", async () => {
    vi.spyOn(API, "getCloture").mockResolvedValue(etat());
    const envoi = vi.spyOn(API, "envoyerCloture")
      .mockRejectedValueOnce({ response: { data: { detail: "justifiez", ecarts_m1: [{ libelle: "Conso du mois précédent", envoye_l: 80000, aujourd_hui_l: 83830, ecart_l: 3830 }] } } })
      .mockResolvedValueOnce(etat({ gele: true, envoi: { par: "FM", le: "2026-12-03T09:00:00Z", sites_non_traites: 325, justification: "relevé tardif", ecarts_m1: [],
        mail_statut: "ENVOYE", mail_libelle: "Mail envoyé", mail_detail: null, nb_destinataires: 2, chiffres: {} } }));
    rendu(<VueDirection d={d} />);
    await waitFor(() => expect((screen.getByText("Envoyer à la Finance") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByText("Envoyer à la Finance"));
    expect(screen.getByText(/325 site\(s\) ne sont pas encore certifiés/)).toBeTruthy();
    fireEvent.click(screen.getByText("Geler et envoyer"));
    await screen.findByText(/ont changé depuis leur envoi/);
    expect((screen.getByText("Geler et envoyer") as HTMLButtonElement).disabled).toBe(true);   // justification obligatoire
    fireEvent.change(screen.getByLabelText(/Justification/), { target: { value: "relevé tardif" } });
    fireEvent.click(screen.getByText("Geler et envoyer"));
    await screen.findByText("Télécharger le fichier Finance");
    expect(envoi).toHaveBeenLastCalledWith("2026-11", "relevé tardif");
    expect(screen.getByText(/mail envoyé · mois gelé$/)).toBeTruthy();
    expect((screen.getByText("Exporter vers l'ERP") as HTMLButtonElement).disabled).toBe(false);
  });

  // Décembre, chaîne comptable : 767 sites calculés et 41 non calculables, dits à part
  const dec = (type: string, debut: string, fin: string) => ({ ...d, periode: { debut, fin },
    kpis_closing: { mois: "2026-12", kpis: Object.fromEntries(([["ecart_theorique_l", 260], ["vol_probable_l", 90], ["estimation_conso_mois_l", 10650], ["estimation_conso_prec_l", 12000],
      ["estimation_stock_fin_l", 20000], ["estimation_stock_fin_prec_l", 25077], ["estimation_livraison_l", 5005]] as Array<[string, number]>).map(([c, valeur]) => [c, { valeur, libelle: c, chaine: type === "ANALYSE" ? "analyse" : "comptable" }])) },
    vue_ensemble: { ...d.vue_ensemble, mois: "2026-12", periode: [debut, fin], cloture: [], perimetre: { sites: 808, calcules: 767, exclus: [], hors_tableau: 0, hors_tableau_note: "", sites_boostes: 0, chaine: 792, sans_cuve: 0, type },
      certification: { ...d.vue_ensemble!.certification, type, certifies: type === "ANALYSE" ? null : 190, pct_certifies: null, motif: "période intermédiaire : bilans d'analyse, sans certification (§ 5.2)",
        analyse: { mesurables: 32, dans_seuil: 20, hors_seuil: 12, non_mesurables: 4, non_calculables: 3, non_certifiables: 2 } } } }) as unknown as ConsoResponse;
  const chaine = { mois: "2026-12", sites: 808, sites_calcules: 767, gele: false, calculable: true, motif: null, premier_mois: "2026-12", peut_recalculer: false, bloquant: false, statuts_stock: {}, confiance: {},
    totaux: { stock_debut_l: 25000, livraisons_l: 5000, rajouts_retraits_l: 1600, pertes_l: 700, pertes_regularisees_l: 100, pertes_sites_solaires_l: 0, conso_courante_l: 10600, regularisation_cloture_l: 0, reclassement_l: 0,
      regularisation_livraisons_l: 50, ecart_inventaire_l: 200, conso_declaree_l: 10650, stock_fin_l: 20000 },
    non_calculables: { sites: 41, stock_debut_l: 77, livraisons_l: 5, rajouts_retraits_l: 0, ecart_inventaire_l: 60 }, certification: { bilans: {}, sites: 792, sites_certifies: 190 },
    periodes_ouvertes: { sites: 0, conso_estimee_non_certifiee_l: 0, alertes_45j: 0 }, lignes: [],
    controles: { bouclage_ligne: { ok: true }, continuite: { ok: true }, cumul: { ok: true }, non_calculables: { nb: 41 }, commentaires_manquants: { ok: true } } } as unknown as API.ChaineComptable;

  it("tableau Finance : ses lignes s'additionnent à la main jusqu'à la conso du mois, au litre près", async () => {
    vi.spyOn(API, "getCloture").mockResolvedValue(etat({ mois: "2026-12" }));
    vi.spyOn(API, "getChaineComptable").mockResolvedValue(chaine);
    // 41 sites non calculables : l'API rend un total n.d. et la somme des sites calculés, jamais un total qui semblerait complet
    const x = dec("MOIS", "2026-12-01", "2026-12-31"), kp = x.kpis_closing!.kpis as unknown as Record<string, object>;
    for (const [c, partiel_l] of [["estimation_conso_mois_l", 10650], ["estimation_stock_fin_l", 20000]] as Array<[string, number]>)
      kp[c] = { ...kp[c], valeur: null, partiel_l, motif_nd: "41 site(s) non calculable(s), somme des autres sites" };
    rendu(<VueDirection d={x} />);
    await screen.findByText(/Rajouts − retraits du mois/);
    const t = screen.getAllByRole("table").find((x) => x.textContent?.includes("Contrôle avant envoi"))!;
    const val = (re: RegExp) => { const l = within(t).getAllByRole("row").filter((r) => re.test(r.textContent!)); expect(l, String(re)).toHaveLength(1);
      return Number(l[0].querySelectorAll("td")[1].textContent!.replace(/\s/g, "").replace("−", "-")); };
    const partiel = (re: RegExp) => { const l = within(t).getAllByRole("row").filter((r) => re.test(r.textContent!)); expect(l, String(re)).toHaveLength(1);
      const td = l[0].querySelectorAll("td"); expect(td[1].textContent).toBe("n.d."); return Number(/: ([\d\s]+) L/.exec(td[2].textContent!)![1].replace(/\s/g, "")); };
    const total = val(/^Estimation Stock fin du mois précédent/) - val(/^dont sites non calculables/) + val(/^Estimation Livraison/) - val(/^dont livraisons des sites non calculables/)
      + val(/^Rajouts − retraits/) + val(/^Régularisation de livraisons/) - val(/^Pertes qualifiées/) - val(/^Pertes validées après le gel/) - val(/^ecart_theorique_l/) + val(/^dont écart d'inventaire des sites non calculables/) - partiel(/^Estimation Stock fin DÉCEMBRE/);
    expect(total).toBe(partiel(/^Estimation Conso Fuel DÉCEMBRE/));
    expect(total).toBe(10650);
    expect(screen.getByText(/prendre les sommes partielles écrites dans la colonne/)).toBeTruthy();
    expect(screen.getByText(/Pour refaire l'addition/)).toBeTruthy();
    // un seul total de sites : celui du périmètre commun, avec le nombre de bilans terrain à côté
    expect(await screen.findByText(/190 site\(s\) certifié\(s\) sur 808, dont 792 avec un bilan terrain/)).toBeTruthy();
  });

  it("A1 : sur une période d'analyse, la vue Direction n'écrit jamais « certifié »", async () => {
    vi.spyOn(API, "getChainesPeriode").mockResolvedValue({ type: "ANALYSE", debut: "2026-12-01", fin: "2026-12-09", note: "Bilan d'analyse (§ 5.2) : sans certification", lignes: [], total: 0,
      compteurs: { sites: 792, analyses: 32, non_calculables: 3, sans_cuve: 0 } });
    const { container } = rendu(<VueDirection d={dec("ANALYSE", "2026-12-01", "2026-12-09")} />);
    await screen.findByText("Périmètre de la période");
    expect(container.textContent).not.toMatch(/certifiée?s?(?![a-z])/i);
    expect(container.textContent).toContain("Chiffres de la période, non transmis à la Finance");
  });

  it("sous-titre : une période d'analyse n'est pas annoncée comme deux dates de relevé", () => {
    const entete = (vue: unknown) => <EnteteMaquette d={{ periode: { debut: "2026-12-01", fin: "2026-12-09", personnalisee: { releve_initial: "2026-11-30", releve_final: "2026-12-09" } }, vue_ensemble: vue } as unknown as ConsoResponse}
      vue="analyste" onVue={vi.fn()} onglet="ensemble" onOnglet={vi.fn()} onglets={[]} onActualiser={vi.fn()} onExport={vi.fn()} exportBusy={false} />;
    const a = rendu(entete({ mois: "2026-12", certification: { type: "ANALYSE", sites: 36 } }));
    expect(a.container.textContent).toContain("Du 01/12/2026 au 09/12/2026");
    expect(a.container.textContent).not.toContain("Relevés du");
    a.unmount();
    expect(rendu(entete({ mois: "2026-10", certification: { sites: 36 } })).container.textContent).toContain("Relevés du 30/11/2026 au 09/12/2026");      // avant la chaîne : inchangé
  });

  const gele = (o: Partial<NonNullable<ClotureEtat["envoi"]>> = {}, e: Partial<ClotureEtat> = {}) => etat({ gele: true, ...e, envoi: { par: "FM", le: "2026-12-06T09:00:00Z", sites_non_traites: 0,
    justification: null, ecarts_m1: [], mail_statut: "ECHEC", mail_libelle: "Échec de l'envoi du mail", mail_detail: "Serveur mail non réglé", nb_destinataires: 2, chiffres: {}, ...o } });

  it("mail non parti : le motif est dit, « Renvoyer le mail » le renvoie puis disparaît", async () => {
    vi.spyOn(API, "getCloture").mockResolvedValue(gele());
    const renvoi = vi.spyOn(API, "renvoyerMailCloture").mockResolvedValueOnce(gele())
      .mockResolvedValueOnce(gele({ mail_statut: "ENVOYE", mail_libelle: "Mail envoyé", mail_detail: null }));
    rendu(<VueDirection d={d} />);
    expect(await screen.findByText(/Serveur mail non réglé/)).toBeTruthy();
    fireEvent.click(screen.getByText("Renvoyer le mail"));
    expect(await screen.findByText("Le mail n'est toujours pas parti.")).toBeTruthy();
    fireEvent.click(screen.getByText("Renvoyer le mail"));
    expect(await screen.findByText("Mail envoyé à la Finance.")).toBeTruthy();
    expect(renvoi).toHaveBeenLastCalledWith("2026-11");
    expect(screen.queryByText("Renvoyer le mail")).toBeNull();
    expect(screen.queryByText(/Serveur mail non réglé/)).toBeNull();
  });

  it("« Renvoyer le mail » : inactif sans le droit, absent si le mail est parti", async () => {
    vi.spyOn(API, "getCloture").mockResolvedValue(gele({}, { peut_envoyer: false }));
    const { unmount } = rendu(<VueDirection d={d} />);
    expect((await screen.findByText("Renvoyer le mail") as HTMLButtonElement).disabled).toBe(true);
    unmount();
    vi.spyOn(API, "getCloture").mockResolvedValue(gele({ mail_statut: "ENVOYE", mail_libelle: "Mail envoyé", mail_detail: null }));
    rendu(<VueDirection d={d} />);
    await screen.findByText("Télécharger le fichier Finance");
    expect(screen.queryByText("Renvoyer le mail")).toBeNull();
  });

  it("sans droit ou hors mois entier : boutons inactifs avec la raison", async () => {
    vi.spyOn(API, "getCloture").mockResolvedValue(etat({ peut_envoyer: false }));
    rendu(<VueDirection d={d} />);
    await screen.findByText(/Réservé au Fuel Manager/);
    expect((screen.getByText("Envoyer à la Finance") as HTMLButtonElement).disabled).toBe(true);
    expect(moisEntier("2026-11-01", "2026-11-30")).toBe("2026-11");
    expect(moisEntier("2026-11-03", "2026-11-30")).toBeNull();
    expect(moisEntier("2026-10-01", "2026-11-30")).toBeNull();
  });
});
