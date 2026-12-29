// A6 : l'import de la clôture de novembre (S5, fait en ligne de commande) est montré dans Configuration comme les autres fichiers reçus :
// carte « Fichiers reçus » et journal des imports, avec sa date et son nombre de sites.
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ClosingUploadBatch, ClosingUploadStatus, SourcesFuel } from "@/services/fuelTracking";

const FICHIER = "Import_S5_cloture_novembre_2026.xlsx";
const RECU = "2026-12-28T12:00:00Z";                         // midi UTC : même jour à Dakar et à Paris
type S5 = NonNullable<ClosingUploadStatus["cloture_demarrage"]>;
const s5: S5 = { mois: "2026-11", fichier: FICHIER, recu_le: RECU, par: "awa", sites: 3432, sites_conso: 3432, complet: true };
const lot = { id: 5, file_name: "20261103_080000_Closing_octobre.xlsb", format: "Closing", mois: "2026-10", received_at: "2026-11-03T12:00:00Z",
  status: "ACCEPTED", status_message: null, etape: "TERMINE", stocks_importes: 700, sites_inconnus: 0, formule_incoherente: null } as unknown as ClosingUploadBatch;
const closing = (cloture_demarrage: S5 | null, lots = [lot]): ClosingUploadStatus => ({ lots, en_attente: [], peut_envoyer: true, cloture_demarrage });
const sources: SourcesFuel = {
  genere_le: RECU, alerte_jours: 7, nb_alertes: 0, sources: [],
  journal: [{ id: null as unknown as number, type: "CLOTURE_S5", type_libelle: "Clôture de démarrage (S5)", fichier: FICHIER, recu_le: RECU,
    par: "awa", statut: "ACCEPTED", statut_libelle: "Accepté", lignes: 3432, acceptees: 3432, rejetees: 0, en_attente: 0,
    sites_inconnus: 0, message: "3432 sites, conso par site (colonne K) sur 3432" }],
  closing: { mois: { "2026-11": { fichier: FICHIER, recu_le: RECU, id: null as unknown as number } }, manquants: [],
    couverture_enoc: { sites_avec_ge: 10, sites_releve_enoc_recent: 5, pct: 50, seuil_pct: 95, releve_max_j: 30, closing_reference: true, regle: "" } },
};

let rep: ClosingUploadStatus;
vi.mock("@/services/api", () => ({
  api: { get: async (url: string) => {
    if (url.endsWith("/configuration/closing/")) return { data: rep };
    if (url === "/fuel-tracking/sources/") return { data: sources };
    throw new Error(`non simulé : ${url}`);                  // les autres cartes de l'écran restent « indisponibles »
  } },
}));

import { ConfigurationSheet } from "../ConfigurationSheet";

const ouvrir = (r: ClosingUploadStatus) => {
  rep = r;
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ConfigurationSheet /></QueryClientProvider>);
};
const texte = (el: HTMLElement) => (el.textContent ?? "").replace(/\s/g, " ");      // espaces insécables des nombres et des dates
const carte = async () => texte((await screen.findByText(/^Clôture de nov\. 2026 \(import S5\)$/)).parentElement!);

describe("A6 : import de la clôture de novembre dans Configuration", () => {
  it("carte « Fichiers reçus » : mois, fichier, date, auteur et nombre de sites", async () => {
    ouvrir(closing(s5));
    const t = await carte();
    expect(t).toContain(`${FICHIER}, reçu le 28/12/2026`);
    expect(t).toContain("par awa · 3 432 sites");
    expect(t).toContain("conso (colonne K) renseignée.");
    expect(t).not.toContain("importer la version complète");
    expect(screen.getByText("Closing_octobre.xlsb")).toBeTruthy();                   // les autres fichiers restent listés
  });

  it("import sans toute la colonne K : le nombre de sites renseignés et la suite à donner", async () => {
    ouvrir(closing({ ...s5, sites: 551, sites_conso: 548, complet: false, par: null }));
    const t = await carte();
    expect(t).toContain("551 sites");
    expect(t).toContain("renseignée sur 548 sites seulement : importer la version complète");
    expect(t).not.toContain("par ");
  });

  it("journal des imports : la clôture est une ligne comme les autres, et novembre n'est plus « à importer »", async () => {
    ouvrir(closing(s5));
    const ligne = (await screen.findByText("Clôture de démarrage (S5)")).closest("tr")!;
    const cases = within(ligne).getAllByRole("cell", { hidden: true }).map(texte);
    expect(cases[0]).toMatch(/^28\/12\/2026.*awa$/);
    expect(cases.slice(2)).toEqual([FICHIER, "Accepté", "3 432", "0", "0"]);
    expect(texte(screen.getByText("Clôtures attendues :").parentElement!)).toMatch(/novembre 2026 ✓/);
  });

  it("aucun import de démarrage : pas de carte, seulement les fichiers reçus", async () => {
    ouvrir(closing(null));
    expect(await screen.findByText("Closing_octobre.xlsb")).toBeTruthy();
    expect(screen.queryByText(/import S5/)).toBeNull();
  });

  it("clôture importée sans autre fichier : l'écran ne dit pas « Aucun fichier importé »", async () => {
    ouvrir(closing(s5, []));
    await carte();
    expect(screen.queryByText("Aucun fichier importé")).toBeNull();
  });
});
