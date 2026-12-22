// Pages fusionnées (retours CG, lot 1 MVP0, 21/12/2026) : plusieurs écrans existants regroupés sous une seule entrée du menu,
// avec une barre d'onglets commune. Aucun écran n'est supprimé : chaque onglet garde son adresse (les liens existants
// continuent de fonctionner). Le retrait des anciennes entrées se décidera au lot 5, après validation des utilisateurs.
// Suivis Consommations et Suivis Stock restent deux écrans séparés, sans changement (demande du 21/12/2026).
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/auth/AuthContext";

export type OngletFusion = { to: string; label: string; roles?: string[] };
export type Fusion = { id: string; titre: string; sousTitre: string; onglets: OngletFusion[]; sansBarreSur?: string[] };

export const FUSIONS: Fusion[] = [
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

export function fusionDe(pathname: string): Fusion | undefined {
  return FUSIONS.find((f) => f.onglets.some((o) => o.to === pathname));
}

/** Barre d'onglets de la page fusionnée qui contient l'adresse courante (rien sinon). */
export function OngletsFusion() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const f = fusionDe(pathname);
  if (!f || f.sansBarreSur?.includes(pathname)) return null;
  const role = user?.role ?? "";
  const visibles = f.onglets.filter((o) => !o.roles || o.roles.includes(role));
  return (
    <div className="mb-3 rounded-2xl border border-slate-200 bg-white px-4 pt-3 shadow-sm">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h1 className="text-lg font-bold text-slate-900" style={{ fontFamily: "Outfit, sans-serif" }}>{f.titre}</h1>
        <span className="text-xs text-slate-500">{f.sousTitre}</span>
      </div>
      <nav aria-label={f.titre} className="mt-2 flex flex-wrap gap-1">
        {visibles.map((o) => {
          const actif = o.to === pathname;
          return (
            <Link key={o.to} to={o.to} aria-current={actif ? "page" : undefined}
              className={`-mb-px border-b-2 px-3 py-2 text-sm font-semibold transition-colors ${actif ? "border-[#003c71] text-[#003c71]" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
              {o.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
