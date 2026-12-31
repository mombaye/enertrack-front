// Pages fusionnées (retours CG, lot 1 MVP0, 21/12/2026) : plusieurs écrans existants regroupés sous une seule entrée du menu,
// avec une barre d'onglets commune. Aucun écran n'est supprimé : chaque onglet garde son adresse (les liens existants
// continuent de fonctionner). Le retrait des anciennes entrées se décidera au lot 5, après validation des utilisateurs.
// Suivis Consommations et Suivis Stock restent deux écrans séparés, sans changement (demande du 21/12/2026).
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/auth/AuthContext";
import { FT } from "@/features/fuel-tracking/theme";
import { EmplacementActions, EmplacementOnglets } from "@/components/ActionsBandeau";
import EtatSnowflake from "@/components/EtatSnowflake";

/** `sousAdresses` : l'onglet couvre aussi ses sous-pages (ex. /dossier-grid-v11/synthese, /dossier-grid-v11/exigences). */
export type OngletFusion = { to: string; label: string; roles?: string[]; sousAdresses?: boolean };
/** `surUneLigne` : titre, état de Snowflake et actions de la page (`ActionsBandeau`) ; dessous, sur une même ligne, les onglets puis les parties de la page (`OngletsBandeau`). */
export type Fusion = { id: string; titre: string; sousTitre: string; onglets: OngletFusion[]; sansBarreSur?: string[]; surUneLigne?: boolean };

export const FUSIONS: Fusion[] = [
  {
    id: "factures", titre: "Factures & certification", sousTitre: "Campagnes de certification, suivi et base des factures Sénélec, dossier GRID v1.1",
    onglets: [
      { to: "/certification", label: "Certification" },
      { to: "/billing/suivi", label: "Suivi Facturation" },
      { to: "/billing/sonatel", label: "Base Factures" },
      { to: "/dossier-grid-v11", label: "Dossier GRID v1.1", sousAdresses: true },
    ],
  },
  {
    // 23/12/2026 : rubrique « Conso & estimation » de la maquette cible ESCO (bloc Énergie du GRID).
    // 30/12/2026 (demande utilisateur) : onglets dans le bandeau, Prédiction IA retirée pour le moment (l'adresse /modules/prediction reste).
    id: "conso-estimation", titre: "Conso & estimation", sousTitre: "Facturée, mesurée et estimée, par site", surUneLigne: true,
    onglets: [
      { to: "/financial/suivi-conso", label: "Suivi Conso" },
      { to: "/modules/estimation", label: "Estimation", roles: ["admin", "analyst"] },
    ],
  },
  {
    id: "tarifs", titre: "Tarifs, puissance & pénalités", sousTitre: "Optimisation de la puissance et du tarif, pénalités, changements de tarif",
    onglets: [
      { to: "/modules/optimisation", label: "Optimisation puissance & tarif", roles: ["admin", "analyst"] },
      { to: "/modules/suivi-penalites", label: "Pénalités", roles: ["admin", "analyst"] },
      { to: "/pilotage-grid/changements-de-tarif", label: "Changements de tarif", roles: ["admin", "analyst", "manager"] },
    ],
  },
  {
    id: "commandes-carburant", titre: "Commande Fuel", sousTitre: "Cycle en 5 étapes : besoin calculé, validation Ops, bon fournisseur, livraison, rapprochement",
    onglets: [
      { to: "/modules/suivi-carburant/commandes", label: "Cycle de commande (5 étapes)" },
      { to: "/modules/suivi-carburant/estimation-commande", label: "Étape 1 · Estimation des besoins" },
    ],
    // 22/12/2026 (demande utilisateur) : sur l'écran du cycle, les deux onglets sont dans le bandeau « ESCO SN · Commande Fuel ».
    sansBarreSur: ["/modules/suivi-carburant/commandes"],
  },
];

export function ongletCouvre(o: OngletFusion, pathname: string): boolean {
  return o.to === pathname || (!!o.sousAdresses && pathname.startsWith(`${o.to}/`));
}

export function fusionDe(pathname: string): Fusion | undefined {
  return FUSIONS.find((f) => f.onglets.some((o) => ongletCouvre(o, pathname)));
}

/** Barre d'onglets de la page fusionnée qui contient l'adresse courante (rien sinon). */
export function OngletsFusion() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const f = fusionDe(pathname);
  if (!f || f.sansBarreSur?.includes(pathname)) return null;
  const role = user?.role ?? "";
  const visibles = f.onglets.filter((o) => !o.roles || o.roles.includes(role));
  if (f.surUneLigne) return (
    <div style={{ background: FT.headerGrad, color: FT.textOnDark, borderRadius: FT.radius, padding: "12px 12px 12px 18px", marginBottom: 12, position: "relative", zIndex: 40 }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        <div style={{ flex: "1 1 275px", minWidth: 0 }}>
          <h1 style={{ margin: 0, fontSize: 19, fontWeight: 800, letterSpacing: "-.01em", color: "#fff" }}>ESCO SN · {f.titre}</h1>
          <div style={{ fontSize: 12.5, color: FT.textOnDarkSub, marginTop: 2 }}>{f.sousTitre}</div>
        </div>
        <EtatSnowflake />
        <EmplacementActions />
      </div>
      {/* 31/12/2026 (demande utilisateur) : les deux pages au même niveau que les parties de l'Estimation (Résultats EnerTrack, Fiabilité…) */}
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: 8, borderTop: "1px solid rgba(255,255,255,.16)", margin: "12px -6px -12px -6px" }}>
        <nav aria-label={f.titre} style={{ display: "flex", gap: 3, padding: 3, margin: "7px 0", borderRadius: 10, background: "rgba(255,255,255,.14)" }}>
          {visibles.map((o) => {
            const actif = ongletCouvre(o, pathname);
            return (
              <Link key={o.to} to={o.to} aria-current={actif ? "page" : undefined}
                style={{ padding: "7px 10px", borderRadius: 8, fontSize: 12.5, fontWeight: 700, textDecoration: "none", whiteSpace: "nowrap",
                         color: actif ? FT.navy : "#fff", background: actif ? "#fff" : "transparent" }}>
                {o.label}
              </Link>
            );
          })}
        </nav>
        <EmplacementOnglets />
      </div>
    </div>
  );
  // Même bandeau que les écrans Fuel et Pilotage ESCO (dégradé bleu, titre « ESCO SN · … », onglets blancs).
  return (
    <div style={{ background: FT.headerGrad, color: FT.textOnDark, borderRadius: FT.radius, padding: "16px 20px 0", marginBottom: 14 }}>
      <h1 style={{ margin: 0, fontSize: 19, fontWeight: 800, letterSpacing: "-.01em", color: "#fff" }}>ESCO SN · {f.titre}</h1>
      <div style={{ fontSize: 12.5, color: FT.textOnDarkSub, marginTop: 4 }}>{f.sousTitre}</div>
      <nav aria-label={f.titre} style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 10, borderTop: "1px solid rgba(255,255,255,.18)" }}>
        {visibles.map((o) => {
          const actif = ongletCouvre(o, pathname);
          return (
            <Link key={o.to} to={o.to} aria-current={actif ? "page" : undefined}
              style={{ padding: "9px 12px", fontSize: 13, fontWeight: 700, textDecoration: "none",
                       color: actif ? "#fff" : FT.textOnDarkSub, borderBottom: `3px solid ${actif ? "#fff" : "transparent"}` }}>
              {o.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
