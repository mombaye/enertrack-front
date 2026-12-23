// Matrice des droits ESCO (maquette « Utilisateurs & rôles », validée le 23/12/2026) — même table que esco/droits.py.
// Transition : un compte SANS rôle ESCO, ou un admin plateforme, garde exactement ses accès actuels. Un compte AVEC
// rôle ESCO ne voit que les modules où la matrice lui donne au moins « Lecture ». Le rôle ESCO ne fait que restreindre
// à l'écran : les droits du rôle plateforme (RouteGuard allowedRoles) s'appliquent toujours en plus.
export type ModuleEsco = "PILOTAGE" | "FACTURATION" | "FINANCIER" | "ENERGIE" | "CARBURANT" | "ADMIN";
export type NiveauEsco = "LECTURE" | "EDITION" | "VALIDATION";

const L = "LECTURE", E = "EDITION", V = "VALIDATION";
const MODULES: ModuleEsco[] = ["PILOTAGE", "FACTURATION", "FINANCIER", "ENERGIE", "CARBURANT", "ADMIN"];
const ligne = (...n: (NiveauEsco | null)[]) => Object.fromEntries(MODULES.map((m, i) => [m, n[i]])) as Record<ModuleEsco, NiveauEsco | null>;

export const MATRICE_ESCO: Record<string, Record<ModuleEsco, NiveauEsco | null>> = {
  DIRECTION: ligne(L, L, L, L, L, null),
  CERTIFICATION: ligne(L, V, null, L, null, null),
  NRJ_DESK: ligne(L, E, null, E, L, null),
  GRID_MANAGER: ligne(L, L, L, V, null, null),
  OM: ligne(L, null, null, L, E, null),
  CARBURANT: ligne(L, null, null, null, V, null),
  ADMIN: ligne(L, L, L, L, L, E),
};

// Adresse → module (le plus long préfixe gagne). Adresse absente = non concernée par la matrice (jamais bloquée).
const CHEMINS: [string, ModuleEsco][] = [
  ["/dashboard", "PILOTAGE"], ["/pilotage-esco", "PILOTAGE"], ["/pilotage-grid/fiche-site", "PILOTAGE"],
  ["/certification", "FACTURATION"], ["/invoices", "FACTURATION"], ["/billing", "FACTURATION"],
  ["/pilotage-grid/paiements", "FACTURATION"], ["/pilotage-grid/non-parvenues", "FACTURATION"],
  ["/pilotage-grid/synthese", "FACTURATION"], ["/pilotage-grid/sites", "FACTURATION"],
  ["/pilotage-grid/sites-demandes", "FACTURATION"], ["/pilotage-grid/contrats-et-controles", "FACTURATION"],
  ["/pilotage-grid/config-nouvelle-baie", "FACTURATION"], ["/sites", "FACTURATION"],
  ["/dossier-grid-v11", "FACTURATION"], ["/suivi-grid-v11", "FACTURATION"],
  ["/modules/evaluation-financiere", "FINANCIER"], ["/modules/dashboard-marge", "FINANCIER"], ["/pilotage-grid/redevance", "FINANCIER"],
  ["/financial/suivi-conso", "ENERGIE"], ["/modules/estimation", "ENERGIE"], ["/modules/prediction", "ENERGIE"],
  ["/modules/optimisation", "ENERGIE"], ["/modules/suivi-penalites", "ENERGIE"], ["/modules/suivi-conso", "ENERGIE"],
  ["/modules/suivi-fms", "ENERGIE"], ["/pilotage-grid/efficacite-energetique", "ENERGIE"], ["/pilotage-grid/changements-de-tarif", "ENERGIE"],
  ["/modules/suivi-carburant", "CARBURANT"],
  ["/users", "ADMIN"], ["/admin", "ADMIN"],
];
CHEMINS.sort((a, b) => b[0].length - a[0].length);

export function moduleDe(pathname: string): ModuleEsco | null {
  const c = CHEMINS.find(([p]) => pathname === p || pathname.startsWith(p + "/"));
  return c ? c[1] : null;
}

export function niveauEsco(roleEsco: string | undefined | null, module: ModuleEsco): NiveauEsco | null {
  return roleEsco ? MATRICE_ESCO[roleEsco]?.[module] ?? null : null;
}

/** Le compte peut-il ouvrir cette adresse selon son rôle ESCO ? (vrai si pas de rôle ESCO, admin, ou adresse non concernée) */
export function accesEsco(user: { role?: string; role_esco?: string } | null | undefined, pathname: string): boolean {
  if (!user?.role_esco || user.role === "admin" || !MATRICE_ESCO[user.role_esco]) return true;
  const m = moduleDe(pathname);
  return m === null || niveauEsco(user.role_esco, m) !== null;
}
