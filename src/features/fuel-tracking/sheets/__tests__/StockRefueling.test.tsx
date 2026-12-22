import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Tickets ENOC servis par l'API des mouvements ENOC (aucune autre adresse attendue).
const appels: Array<Record<string, unknown>> = [];
let tickets: Array<Record<string, unknown>> = [];
let peutValider = false;
const posts: Array<{ url: string; body: Record<string, unknown> }> = [];
vi.mock("@/services/api", () => ({
  api: { post: (url: string, body: Record<string, unknown>) => { posts.push({ url, body }); return Promise.resolve({ data: {} }); },
         get: (url: string, cfg?: { params?: Record<string, unknown> }) => {
    if (!url.includes("stock/enoc/mouvements")) return Promise.reject(new Error(`inattendu : ${url}`));
    const p = cfg?.params ?? {};
    appels.push(p);
    const limit = Number(p.limit ?? 25), page = Number(p.page ?? 1), total = tickets.length, totalPages = Math.max(1, Math.ceil(total / limit));
    return Promise.resolve({ data: {
      data: tickets.slice((page - 1) * limit, page * limit), pagination: { page, limit, total, totalPages, hasNext: page < totalPages, hasPrev: page > 1 },
      totaux: {}, facettes: { zones: ["THIES"] }, can_validate: peutValider, regles: [],
    } });
  } },
}));
const telecharger = vi.fn();
vi.mock("../../exportExcel", () => ({ telechargerExcel: (...a: unknown[]) => telecharger(...a) }));

import { lignesRefueling, StockRefueling } from "../StockRefueling";
import type { EnocMovementRow } from "@/services/fuelTracking";

const carte = {
  id: 1, enoc_reference: "FUEL-1", lien_enoc: null, site_id: "THS_0051", site_name: "KIRENE", zone: "THIES", type_famille: "TOTAL_CARD",
  type_brut: "Carte Total", statut_brut: "Terminée", date_comptable: "2026-12-02T10:00:00Z", date_reelle: null, date_demande: "2026-12-01T10:00:00Z",
  quantite_reelle_l: 120, quantite_approuvee_l: 150, niveau_avant_l: 80, niveau_avant_cm: null, niveau_apres_l: 200, niveau_apres_cm: 14,
  compteur_avant_h: 1000, compteur_apres_h: null, technicien: "Tech", valideur: "ED", commentaire: null, nb_preuves: 1,
};
const ponction = {
  ...carte, id: 2, enoc_reference: "FUEL-2", site_id: "MBR_0010", site_name: "AGA", type_famille: "PONCTION", type_brut: "Ponction",
  quantite_reelle_l: null, quantite_approuvee_l: 30, site_source: "NDM_0101", site_destinataire: "MBR_0010",
  niveau_source_avant_l: 500, niveau_source_avant_cm: null, niveau_source_apres_l: 470, niveau_source_apres_cm: null,
};

const afficher = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <StockRefueling />
  </QueryClientProvider>,
);

beforeEach(() => { appels.length = 0; posts.length = 0; peutValider = false; telecharger.mockClear(); tickets = [carte, ponction]; });

describe("Suivi refueling", () => {
  it("un ticket = une ligne ; une Ponction = retrait au site source + ajout au site destinataire (quantité approuvée)", () => {
    expect(lignesRefueling(carte as unknown as EnocMovementRow)).toMatchObject([{ action: "Ajout", source: "Carte Total", v: { quantite: 120, siteId: "THS_0051" } }]);
    const [r, a] = lignesRefueling(ponction as unknown as EnocMovementRow);
    expect(r).toMatchObject({ action: "Retrait", v: { siteId: "NDM_0101", autreSite: "MBR_0010", quantite: -30, avantL: 500, apresL: 470 } });
    expect(a).toMatchObject({ action: "Ajout", v: { siteId: "MBR_0010", autreSite: "NDM_0101", quantite: 30 } });
    // La quantité d'une Ponction (approuvée dans ENOC) n'est pas corrigeable ; le site source l'est.
    expect(r.champs.quantite).toBeUndefined();
    expect(r.champs.siteId).toBe("site_source");
  });

  it("une correction remplace la valeur affichée, la valeur ENOC reste connue", () => {
    const [l] = lignesRefueling({ ...carte, corrections: { niveau_apres_cm: 75.5, ticket_fms: "6271131" }, corrige_par: "ed" } as unknown as EnocMovementRow);
    expect(l.v.apresCm).toBe(75.5);
    expect(l.enoc.apresCm).toBe(14);
    expect(l.v.ticketFms).toBe("6271131");
    expect(l.corriges).toEqual(["apresCm", "ticketFms"]);
  });

  it("affiche le journal du mois, les valeurs absentes en « — » et filtre par source", async () => {
    afficher();
    expect(await screen.findByText("THS_0051")).toBeTruthy();
    expect(screen.getAllByText("NDM_0101")).toHaveLength(2);
    expect(screen.getByText("-30")).toBeTruthy();
    expect(screen.getAllByTitle("Non renseigné dans ENOC").length).toBeGreaterThan(0);
    expect(appels[0]).toMatchObject({ page: 1, limit: 50 });
    expect(String(appels[0].date_debut)).toMatch(/^\d{4}-\d{2}-01$/);
    fireEvent.click(screen.getByRole("button", { name: "Ponction" }));
    await waitFor(() => expect(appels.at(-1)).toMatchObject({ type_brut: "PONCTION", page: 1 }));
  });

  it("l'export Excel lit toutes les pages du mois", async () => {
    tickets = Array.from({ length: 150 }, (_, i) => ({ ...carte, id: i + 1, enoc_reference: `FUEL-${i + 1}` }));
    afficher();
    await screen.findByText("150");
    fireEvent.click(screen.getByRole("button", { name: /Exporter Excel/ }));
    await waitFor(() => expect(telecharger).toHaveBeenCalledTimes(1));
    const [nom, entetes, lignes] = telecharger.mock.calls[0] as [string, string[], unknown[][]];
    expect(nom).toMatch(/^Suivi refueling \d{4}-\d{2}\.xlsx$/);
    expect(entetes[0]).toBe("Réf. ENOC");
    expect(lignes).toHaveLength(150);
    expect(appels.filter((p) => p.limit === 100).map((p) => p.page)).toEqual([1, 2]);
  });
});

describe("Suivi refueling — corrections", () => {
  it("le crayon n’apparaît que pour les valideurs", async () => {
    afficher();
    await screen.findByText("THS_0051");
    expect(screen.queryByRole("button", { name: /Corriger THS_0051/ })).toBeNull();
  });

  it("enregistre la correction d'un champ avec son motif", async () => {
    peutValider = true;
    afficher();
    fireEvent.click(await screen.findByRole("button", { name: /Corriger THS_0051/ }));
    fireEvent.change(screen.getByLabelText("Jauge après (cm)"), { target: { value: "75,5" } });
    fireEvent.click(screen.getByRole("button", { name: /Enregistrer/ }));
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Le motif est obligatoire.");
    expect(posts).toHaveLength(0);
    fireEvent.change(screen.getByPlaceholderText(/jauge relue/), { target: { value: "Jauge relue sur la photo" } });
    fireEvent.click(screen.getByRole("button", { name: /Enregistrer/ }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toEqual({ url: "/fuel-tracking/stock/enoc/mouvements/1/corriger/", body: { champ: "niveau_apres_cm", valeur: "75,5", motif: "Jauge relue sur la photo" } });
  });
});
