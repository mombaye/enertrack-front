// src/layouts/navigation.tsx
// Structure du menu latéral : deux domaines métier, GRID (électricité Senelec) et FUEL (carburant des groupes),
// chacun découpé en rubriques. Le Sidebar ne fait qu'afficher cette structure.
import type { ReactNode } from "react";
import {
  AlertTriangle, BarChart2, Database, BookOpen, BrainCircuit, Building2, Calculator, ClipboardList, Coins, CreditCard, Cpu,
  DollarSign, FileCheck, Gauge, FileSearch, FileText, FileX, Fuel, Home, LayoutDashboard, Leaf, ListChecks, MapPin, Receipt,
  Repeat, Settings2, ShieldCheck, TrendingDown, TrendingUp, User, Zap,
} from "lucide-react";

/** `aussi` : autres adresses de la même page fusionnée (onglets), qui allument aussi ce lien. */
export type NavLien = { to: string; label: string; icon: ReactNode; end?: boolean; adminOnly?: boolean; aussi?: string[] };
export type NavRubrique = { titre: string; liens: NavLien[] };
export type NavDomaine = { id: "GRID" | "FUEL"; titre: string; sousTitre: string; icon: ReactNode; couleur: string; rubriques: NavRubrique[] };

export const ACCUEIL: NavLien[] = [
  { to: "/dashboard", icon: <Home />, label: "Dashboard", end: true },
  { to: "/pilotage-esco", icon: <Gauge />, label: "Pilotage ESCO" },
];

export const DOMAINES: NavDomaine[] = [
  {
    id: "GRID", titre: "GRID", sousTitre: "Électricité Senelec", icon: <Zap />, couleur: "#38bdf8",
    rubriques: [
      { titre: "Facturation", liens: [
        { to: "/billing/suivi", icon: <TrendingUp />, label: "Suivi Facturation", end: true },
        { to: "/billing/sonatel", icon: <Receipt />, label: "Base Factures", end: true },
        { to: "/certification", icon: <ShieldCheck />, label: "Certification", end: true },
        { to: "/dossier-grid-v11", icon: <ListChecks />, label: "Dossier GRID v1.1" },
      ] },
      { titre: "Consommation & estimation", liens: [
        { to: "/financial/suivi-conso", icon: <BarChart2 />, label: "Suivi Conso", end: true },
        { to: "/modules/estimation", icon: <Calculator />, label: "Estimation", end: true },
        { to: "/modules/prediction", icon: <BrainCircuit />, label: "Prédiction IA", end: true },
      ] },
      { titre: "Coûts & optimisation", liens: [
        { to: "/modules/evaluation-financiere", icon: <DollarSign />, label: "Évaluation Financière" },
        { to: "/modules/dashboard-marge", icon: <TrendingDown />, label: "Dashboard Marge" },
        // Page fusionnée (retours CG, lot 1) : optimisation + pénalités + changements de tarif, en onglets.
        { to: "/modules/optimisation", icon: <Zap />, label: "Tarifs, puissance & pénalités", end: true,
          aussi: ["/modules/suivi-penalites", "/pilotage-grid/changements-de-tarif"] },
      ] },
      { titre: "Pilotage GRID", liens: [
        { to: "/pilotage-grid/synthese", icon: <LayoutDashboard />, label: "Synthèse" },
        { to: "/pilotage-grid/paiements", icon: <CreditCard />, label: "Paiements" },
        { to: "/pilotage-grid/sites", icon: <MapPin />, label: "Sites" },
        { to: "/pilotage-grid/fiche-site", icon: <FileText />, label: "Fiche site" },
        { to: "/pilotage-grid/non-parvenues", icon: <FileX />, label: "Non parvenues" },
        { to: "/pilotage-grid/sites-demandes", icon: <FileSearch />, label: "Sites demandés" },
        { to: "/pilotage-grid/efficacite-energetique", icon: <Leaf />, label: "Efficacité énergétique" },
        { to: "/pilotage-grid/config-nouvelle-baie", icon: <Cpu />, label: "Config Nouvelle Baie" },
        { to: "/pilotage-grid/redevance", icon: <Coins />, label: "Redevance" },
        { to: "/pilotage-grid/contrats-et-controles", icon: <FileCheck />, label: "Contrats et contrôles" },
      ] },
    ],
  },
  {
    id: "FUEL", titre: "FUEL", sousTitre: "Carburant des groupes", icon: <Fuel />, couleur: "#fbbf24",
    rubriques: [
      { titre: "Suivi", liens: [
        { to: "/modules/suivi-carburant/dashboard", icon: <LayoutDashboard />, label: "Dashboard" },
        // Page fusionnée (retours CG, lot 1) : consommations + stock, en onglets.
        { to: "/modules/suivi-carburant/consommations", icon: <Fuel />, label: "Stock & bilan carburant",
          aussi: ["/modules/suivi-carburant/stock"] },
      ] },
      { titre: "Contrôles", liens: [
        { to: "/modules/suivi-carburant/controle-cph", icon: <Cpu />, label: "Contrôle CPH" },
        { to: "/modules/suivi-carburant/validation-conso", icon: <ShieldCheck />, label: "Validation conso" },
      ] },
      { titre: "Approvisionnement", liens: [
        // Page fusionnée (retours CG, lot 1) : cycle de commande en 5 étapes + estimation des besoins (étape 1).
        { to: "/modules/suivi-carburant/commandes", icon: <Receipt />, label: "Commandes carburant",
          aussi: ["/modules/suivi-carburant/estimation-commande"] },
      ] },
      { titre: "Référentiel", liens: [
        { to: "/modules/suivi-carburant/configuration", icon: <Settings2 />, label: "Configuration" },
        { to: "/modules/suivi-carburant/documentation", icon: <BookOpen />, label: "Documentations" },
      ] },
    ],
  },
];

export const ADMINISTRATION: NavLien[] = [
  { to: "/users", icon: <User />, label: "Utilisateurs", adminOnly: true },
  { to: "/billing/sonatel/config", icon: <Settings2 />, label: "Config Sonatel", adminOnly: true },
  { to: "/admin/sites", icon: <Building2 />, label: "Gestion des sites", adminOnly: true },
  { to: "/admin/base-complete", icon: <Database />, label: "Base complète", adminOnly: true },
];

/** Menu réduit du rôle Back Office : pas d'accès aux modules financiers ni à la certification. */
export const BO_LIENS: NavLien[] = [
  { to: "/bo/workspace", icon: <ClipboardList />, label: "Analyses BO", end: true },
];

/** Le lien correspond-il à l'adresse courante (même règle que NavLink) ? */
export function lienActif(lien: NavLien, pathname: string): boolean {
  if (lien.aussi?.some((a) => pathname === a || pathname.startsWith(`${a}/`))) return true;
  return lien.end ? pathname === lien.to : pathname === lien.to || pathname.startsWith(`${lien.to}/`);
}

/** Domaine qui porte l'écran ouvert (null : écran commun, comme le Dashboard ou l'administration). */
export function domaineCourant(pathname: string): NavDomaine["id"] | null {
  return DOMAINES.find((d) => d.rubriques.some((r) => r.liens.some((l) => lienActif(l, pathname))))?.id ?? null;
}
