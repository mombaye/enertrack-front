// Lot 2 (29/12/2026) : bloc « État du Fuel ».
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const H = vi.hoisted(() => ({ etat: null as unknown }));
vi.mock("@/services/api", () => ({ api: { get: async (url: string) => {
  if (url !== "/fuel-tracking/etat/" || !H.etat) throw new Error("404");
  return { data: H.etat };
} } }));

import { EtatFuelBloc } from "../EtatFuelBloc";

const p = (x: object) => ({ detail: null, action: null, nb: null, sites: [], depuis: "2026-12-29", signale_le: null, non_verifie: false, ...x });
const base = (x: object = {}) => ({
  genere_le: "2026-12-30T08:00:00Z", mois: "2026-12", mois_libelle: "décembre 2026",
  calcul: { statut: "OK", le: "2026-12-30T04:31:00Z", motif: null, reprise_le: null },
  sources: [{ cle: "fuel_enoc", libelle: "Mouvements ENOC", a_jour: true, dernier_succes: null, planification: "" }, { cle: "fuel_stock", libelle: "Stocks", a_jour: false, dernier_succes: null, planification: "" }],
  envoi: { autorise: false, blocages: ["4 site(s) avec un stock négatif"], possible_le: "2027-01-06" },
  mail: { pret: true, motif: null, actif: true, groupes: [
    { code: "IT", libelle: "IT", destinataires: 0, statut: "SANS_DESTINATAIRE", motif: "aucune adresse mail pour ce responsable" },
    { code: "ENERGY_DESK", libelle: "Energy Desk", destinataires: 2, statut: "RIEN", motif: null },
    { code: "FUEL_MANAGER", libelle: "Fuel Manager", destinataires: 1, statut: "ENVOYE", motif: null }] },
  controle: { le: "2026-12-30T07:43:00Z", prochain_le: "2026-12-31T07:43:00Z", en_retard: false, avertissements: [], regles: [{ cle: "r", titre: "Serveur mail non réglé" }], problemes: [
    p({ cle: "a", groupe: "IT", titre: "Synchronisation en retard : Stocks" }),
    p({ cle: "b", groupe: "FUEL_MANAGER", titre: "Stock négatif", detail: "12 site(s)", action: "Corriger dans ENOC", nb: 12, sites: ["SIM_01", "SIM_02"], signale_le: "2026-12-29", non_verifie: true })] },
  ...x });
const ouvrir = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><EtatFuelBloc /></QueryClientProvider>).container;

describe("État du Fuel", () => {
  beforeEach(() => { H.etat = base(); });

  it("calcul, sources, envoi et points par responsable", async () => {
    const c = ouvrir();
    await screen.findByText("Fait");
    const t = c.textContent ?? "";
    for (const x of ["1 / 2", "En retard : Stocks", "Bloqué", "1 point à régler · envoi à partir du 06/01", "4 site(s) avec un stock négatif", "IT : 1 point", "Fuel Manager : 1 point",
      "SIM_01, SIM_02 et 10 autres", "À faire : Corriger dans ENOC", "signalé par mail le 29/12 · non revérifié ce matin", "pas de mail : aucune adresse pour ce responsable",
      "Réglé au dernier contrôle : Serveur mail non réglé"]) expect(t).toContain(x);
    expect(t).not.toContain("Energy Desk :");
  });

  it("calcul en échec : motif et prochain essai ; pas encore de contrôle : n.d., jamais 0", async () => {
    H.etat = base({ calcul: { statut: "ECHEC", le: null, motif: "calcul interrompu", reprise_le: "2026-12-30T05:23:00Z" },
      controle: { le: null, prochain_le: "2026-12-31T07:43:00Z", en_retard: false, avertissements: [], regles: [], problemes: [] } });
    const c = ouvrir();
    await screen.findByText("En échec");
    expect(c.textContent).toContain("calcul interrompu · nouvel essai le 30/12 à ");
    expect(c.textContent).toMatch(/À traitern\.d\.premier contrôle le 31\/12 à /);
    expect(c.textContent).not.toContain("Aucun point à traiter");
  });

  it("rien ne bloque, date pas encore atteinte : prêt, pas « bloqué »", async () => {
    H.etat = base({ envoi: { autorise: false, blocages: [], possible_le: "2027-01-06" } });
    const c = ouvrir();
    await screen.findByText("Prêt");
    expect(c.textContent).toContain("décembre 2026 · envoi à partir du 06/01");
    expect(screen.queryByText("Ce qui bloque l'envoi à la Finance")).toBeNull();
  });

  it("tout est réglé", async () => {
    H.etat = base({ envoi: { autorise: true, blocages: [], possible_le: "2027-01-06" }, controle: { le: "2026-12-30T07:43:00Z", prochain_le: "2026-12-31T07:43:00Z", en_retard: false,
      avertissements: [], regles: [], problemes: [] } });
    ouvrir();
    expect(await screen.findByText("Aucun point à traiter.")).toBeTruthy();
    expect(screen.getByText("Possible")).toBeTruthy();
    expect(screen.queryByText("Ce qui bloque l'envoi à la Finance")).toBeNull();
  });

  it("serveur pas encore à jour : n.d., la page reste utilisable", async () => {
    H.etat = null;
    ouvrir();
    expect((await screen.findByRole("alert")).textContent).toContain("État n.d.");
  });
});
