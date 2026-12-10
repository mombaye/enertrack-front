// src/layouts/Sidebar.tsx
import { useEffect, useMemo, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  Home, User, Menu, X, Receipt,
  ChevronLeft, ChevronRight, Settings2, ShieldCheck,
  Calculator, Zap, BarChart2, AlertTriangle, Server,
  Building2,TrendingUp, DollarSign,
  BrainCircuit,
  Fuel,
  ClipboardList,
  TrendingDown,
  LogOut,
  LayoutDashboard, BookOpen, CreditCard, MapPin, FileText, FileX, Leaf, Cpu, Coins, Repeat, FileCheck, FileSearch, ListChecks, Gauge, ClipboardCheck,
} from "lucide-react";
import camusatLogo from "@/assets/images/camusat-logo.png";
import { useAuth } from "@/auth/AuthContext";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";

type Section = "ANALYSE" | "FACTURATION" | "CONSO & ESTIMATION" | "SUIVI CARBURANT" | "PILOTAGE GRID" | "SUIVI GRID V1.1" | "MODULES" | "ADMINISTRATION" | "RÉSEAU";
type LinkItem = {
  to: string; label: string; icon: React.ReactNode;
  adminOnly?: boolean; section?: Section; end?: boolean;
  comingSoon?: boolean;
};

const LINKS: LinkItem[] = [
  // ── ANALYSE ─────────────────────────────────────────────────────────────────
  { to: "/dashboard",              icon: <Home />,         label: "Dashboard",                  section: "ANALYSE",        end: true },

  // ── FACTURATION ──────────────────────────────────────────────────────────────
  { to: "/billing/suivi", icon: <TrendingUp />, label: "Suivi Facturation", section: "FACTURATION", end: true },
  
  { to: "/certification",          icon: <ShieldCheck />,  label: "Certification",              section: "FACTURATION",    end: true },
  // Sidebar.tsx — dans LINKS
  { to: "/modules/evaluation-financiere", icon: <DollarSign />, label: "Évaluation Financière", section: "FACTURATION" },
  { to: "/modules/dashboard-marge", icon: <TrendingDown />, label: "Dashboard Marge", section: "FACTURATION" },
  { to: "/billing/sonatel",        icon: <Receipt />,      label: "Base Factures",            section: "FACTURATION",    end: true },


   // ── CONSO & ESTIMATION ──────────────────────────────────────────────────────────────────
  { to: "/financial/suivi-conso", icon: <BarChart2 />, label: "Suivi Conso", section: "CONSO & ESTIMATION", end: true },
  { to: "/modules/estimation", icon: <Calculator />,   label: "Estimation", section: "CONSO & ESTIMATION", end: true },

  { to: "/modules/prediction", icon: <BrainCircuit />, label: "Prédiction IA", section: "CONSO & ESTIMATION", end: true },
  // ── SUIVI CARBURANT — sous-rubriques (le contenu s'affiche à droite) ─────────────────────────────────
  { to: "/modules/suivi-carburant/dashboard",           icon: <LayoutDashboard />, label: "Dashboard",             section: "SUIVI CARBURANT" },
  { to: "/modules/suivi-carburant/consommations",       icon: <Fuel />,            label: "Suivis Consommations",  section: "SUIVI CARBURANT" },
  { to: "/modules/suivi-carburant/controle-cph",        icon: <Cpu />,             label: "Contrôle CPH",          section: "SUIVI CARBURANT" },
  { to: "/modules/suivi-carburant/validation-conso",    icon: <ShieldCheck />,     label: "Validation conso",      section: "SUIVI CARBURANT" },
  { to: "/modules/suivi-carburant/stock",               icon: <ClipboardList />,   label: "Suivis Stock",          section: "SUIVI CARBURANT" },
  { to: "/modules/suivi-carburant/commandes",           icon: <Receipt />,         label: "Commandes",             section: "SUIVI CARBURANT" },
  { to: "/modules/suivi-carburant/estimation-commande", icon: <Calculator />,      label: "Estimation commande",   section: "SUIVI CARBURANT" },
  { to: "/modules/suivi-carburant/configuration",       icon: <Settings2 />,       label: "Configuration",         section: "SUIVI CARBURANT" },
  { to: "/modules/suivi-carburant/documentation",       icon: <BookOpen />,        label: "Documentations",        section: "SUIVI CARBURANT" },

  // ── PILOTAGE GRID — les 11 parties du fichier, le contenu s'affiche à droite ────────────────────────
  { to: "/pilotage-grid/synthese",               icon: <LayoutDashboard />, label: "Synthèse",                section: "PILOTAGE GRID" },
  { to: "/pilotage-grid/paiements",              icon: <CreditCard />,      label: "Paiements",               section: "PILOTAGE GRID" },
  { to: "/pilotage-grid/sites",                  icon: <MapPin />,          label: "Sites",                   section: "PILOTAGE GRID" },
  { to: "/pilotage-grid/fiche-site",             icon: <FileText />,        label: "Fiche site",              section: "PILOTAGE GRID" },
  { to: "/pilotage-grid/non-parvenues",          icon: <FileX />,           label: "Non parvenues",           section: "PILOTAGE GRID" },
  { to: "/pilotage-grid/sites-demandes",         icon: <FileSearch />,      label: "Sites demandés",          section: "PILOTAGE GRID" },
  { to: "/pilotage-grid/efficacite-energetique", icon: <Leaf />,            label: "Efficacité énergétique",  section: "PILOTAGE GRID" },
  { to: "/pilotage-grid/config-nouvelle-baie",   icon: <Cpu />,             label: "Config Nouvelle Baie",    section: "PILOTAGE GRID" },
  { to: "/pilotage-grid/redevance",              icon: <Coins />,           label: "Redevance",               section: "PILOTAGE GRID" },
  { to: "/pilotage-grid/changements-de-tarif",   icon: <Repeat />,          label: "Changements de tarif",    section: "PILOTAGE GRID" },
  { to: "/pilotage-grid/contrats-et-controles",  icon: <FileCheck />,       label: "Contrats et contrôles",   section: "PILOTAGE GRID" },

  // ── SUIVI GRID V1.1 (dossier Améliorations v1.1, tout au même endroit) ──────
  { to: "/suivi-grid-v11/synthese",                icon: <ListChecks />,     label: "Synthèse v1.1",           section: "SUIVI GRID V1.1" },
  { to: "/suivi-grid-v11/exigences",               icon: <FileCheck />,      label: "Exigences & décisions",   section: "SUIVI GRID V1.1" },
  { to: "/suivi-grid-v11/changements",             icon: <Repeat />,         label: "Changements apportés",    section: "SUIVI GRID V1.1" },
  { to: "/suivi-grid-v11/parametres",              icon: <Settings2 />,      label: "Paramètres SENELEC",      section: "SUIVI GRID V1.1" },
  { to: "/suivi-grid-v11/coefficients",            icon: <TrendingUp />,     label: "Coefficients K · S · F",  section: "SUIVI GRID V1.1" },
  { to: "/suivi-grid-v11/provision",               icon: <Calculator />,     label: "Provision",               section: "SUIVI GRID V1.1" },
  { to: "/suivi-grid-v11/controle-a-posteriori",   icon: <Gauge />,          label: "Contrôle a posteriori",   section: "SUIVI GRID V1.1" },
  { to: "/suivi-grid-v11/controles-certification", icon: <ClipboardCheck />, label: "Contrôles certification", section: "SUIVI GRID V1.1" },
  { to: "/suivi-grid-v11/certification",           icon: <ShieldCheck />,    label: "Certification",           section: "SUIVI GRID V1.1" },

  // ── MODULES ──────────────────────────────────────────────────────────────────
  {
    to: "/modules/optimisation",
    icon: <Zap />,
    label: "Optim. Puissance & Tarif",
    section: "MODULES",
    comingSoon: false,
    end: true,
  },
  { 
    to: "/modules/suivi-penalites",
    icon: <AlertTriangle />,
    label: "Suivi Pénalités",
    section: "MODULES",
    end: true,
    comingSoon: false,
  },


  // ── ADMINISTRATION ───────────────────────────────────────────────────────────
  { to: "/users",                  icon: <User />,         label: "Utilisateurs",               section: "ADMINISTRATION", adminOnly: true },
  { to: "/billing/sonatel/config", icon: <Settings2 />,    label: "Config Sonatel",             section: "ADMINISTRATION", adminOnly: true },
  { to: "/admin/sites", icon: <Building2 />, label: "Gestion des sites", section: "ADMINISTRATION", adminOnly: true },
];

// Menu minimal pour le rôle Back Office — pas d'accès aux modules financiers/certification/etc.
const BO_LINKS: LinkItem[] = [
  { to: "/bo/workspace", icon: <ClipboardList />, label: "Analyses BO", section: "MODULES", end: true },
];

const W  = 272;
const WC = 72;

// ─── Tooltip for collapsed items ──────────────────────────────────────────────
function Tip({ label, show }: { label: string; show: boolean }) {
  return (
    <span style={{
      position: "absolute",
      left: "calc(100% + 10px)",
      top: "50%",
      transform: `translateY(-50%) ${show ? "translateX(0)" : "translateX(-4px)"}`,
      background: "#0f172a",
      color: "#fff",
      fontSize: 12, fontWeight: 600,
      padding: "5px 10px", borderRadius: 8,
      whiteSpace: "nowrap",
      pointerEvents: "none",
      opacity: show ? 1 : 0,
      transition: "opacity .15s ease, transform .15s ease",
      zIndex: 100,
      boxShadow: "0 4px 16px rgba(0,0,0,.35)",
    }}>
      {label}
      <span style={{
        position: "absolute", right: "100%", top: "50%",
        transform: "translateY(-50%)",
        border: "5px solid transparent",
        borderRightColor: "#0f172a",
        borderLeft: "none",
      }}/>
    </span>
  );
}

// ─── Section divider ───────────────────────────────────────────────────────────
function SectionLabel({ title, collapsed }: { title: string; collapsed: boolean }) {
  if (collapsed) return <div style={{ height: 8 }} />;
  return (
    <div style={{
      padding: "14px 4px 5px",
      fontSize: 9, fontWeight: 700,
      letterSpacing: ".15em",
      color: "rgba(255,255,255,.25)",
      textTransform: "uppercase",
      userSelect: "none",
    }}>
      {title}
    </div>
  );
}

// ─── Single nav link ───────────────────────────────────────────────────────────
function NavItem({ to, icon, label, collapsed, adminOnly, end, comingSoon }: {
  to: string; icon: React.ReactNode; label: string;
  collapsed: boolean; adminOnly?: boolean; end?: boolean; comingSoon?: boolean;
}) {
  const [hov, setHov] = useState(false);

  return (
    <li style={{ listStyle: "none", position: "relative" }}>
      <NavLink
        to={to} end={end}
        onMouseEnter={() => setHov(true)}
        onMouseLeave={() => setHov(false)}
        style={({ isActive }) => ({
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: collapsed ? "9px 0" : "8px 10px",
          borderRadius: 12,
          justifyContent: collapsed ? "center" : "flex-start",
          textDecoration: "none",
          position: "relative",
          transition: "background .18s, box-shadow .18s",
          background: isActive
            ? "rgba(255,255,255,.95)"
            : hov ? "rgba(255,255,255,.07)" : "transparent",
          boxShadow: isActive ? "0 4px 20px rgba(0,0,0,.2)" : "none",
          opacity: comingSoon ? 0.7 : 1,
        })}
      >
        {({ isActive }) => (
          <>
            {/* Left bar when active */}
            <span style={{
              position: "absolute",
              left: 0, top: "18%", bottom: "18%", width: 3,
              borderRadius: "0 3px 3px 0",
              background: isActive ? "#ffffff" : "transparent",
              transition: "background .18s",
            }}/>

            {/* Icon box */}
            <span style={{
              width: 34, height: 34, borderRadius: 9,
              display: "grid", placeItems: "center", flexShrink: 0,
              background: isActive
                ? "rgba(0,60,113,.08)"
                : hov ? "rgba(255,255,255,.09)" : "rgba(255,255,255,.06)",
              border: `1px solid ${isActive ? "rgba(0,60,113,.1)" : "rgba(255,255,255,.07)"}`,
              color: isActive ? "#003c71" : "rgba(255,255,255,.72)",
              transition: "all .18s",
            }}>
              <span className="[&_svg]:h-[17px] [&_svg]:w-[17px]">{icon}</span>
            </span>

            {/* Label */}
            {!collapsed && (
              <span style={{
                fontSize: 13.5, fontWeight: 600, flex: 1,
                color: isActive ? "#003c71" : "rgba(255,255,255,.78)",
                letterSpacing: "-.01em",
                transition: "color .18s",
              }}>
                {label}
              </span>
            )}

            {/* Admin pill */}
            {!collapsed && adminOnly && (
              <span style={{
                fontSize: 9, fontWeight: 700,
                padding: "2px 6px", borderRadius: 100,
                background: isActive ? "rgba(0,60,113,.09)" : "rgba(255,255,255,.09)",
                color: isActive ? "#003c71" : "rgba(255,255,255,.45)",
                letterSpacing: ".07em", textTransform: "uppercase",
              }}>Admin</span>
            )}

            {/* Coming Soon pill */}
            {!collapsed && comingSoon && !isActive && (
              <span style={{
                fontSize: 8.5, fontWeight: 700,
                padding: "2px 6px", borderRadius: 100,
                background: "rgba(255,255,255,0.12)",
                border: "1px solid rgba(255,255,255,0.2)",
                color: "rgba(255,255,255,.75)",
                letterSpacing: ".06em", textTransform: "uppercase",
                whiteSpace: "nowrap",
              }}>Soon</span>
            )}

            {collapsed && <Tip label={label} show={hov} />}
          </>
        )}
      </NavLink>
    </li>
  );
}

// ─── Inner content ─────────────────────────────────────────────────────────────
function Inner({
  collapsed, setCollapsed, onClose, mode,
}: {
  collapsed: boolean;
  setCollapsed?: (v: (p: boolean) => boolean) => void;
  onClose?: () => void;
  mode: "desktop" | "mobile";
}) {
  const { user, logout } = useAuth();
  const role = user?.role || "analyst";
  const isCol = mode === "desktop" ? collapsed : false;

  const visible = useMemo(
    () => role === "bo" ? BO_LINKS : LINKS.filter(l => !l.adminOnly || role === "admin"),
    [role]
  );

  const groups = useMemo(() => {
    const m: Record<Section, LinkItem[]> = {
      ANALYSE: [],
      FACTURATION: [],
      "CONSO & ESTIMATION": [],
      "SUIVI CARBURANT": [],
      "PILOTAGE GRID": [],
      "SUIVI GRID V1.1": [],
      MODULES: [],
      ADMINISTRATION: [],
      "RÉSEAU": [],
    };

    for (const l of visible) {
      m[l.section || "ANALYSE"].push(l);
    }

    return m;
  }, [visible]);

  const sections: Section[] = [
    "ANALYSE",
    "FACTURATION",
    "CONSO & ESTIMATION",
    "SUIVI CARBURANT",
    "PILOTAGE GRID",
    "SUIVI GRID V1.1",
    "MODULES",
    "ADMINISTRATION",
    "RÉSEAU",
  ];

  

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column" }}>

      {/* ── Header */}
      <div style={{
        padding: isCol ? "18px 10px 14px" : "18px 14px 14px",
        borderBottom: "1px solid rgba(255,255,255,.07)",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            width: 38, height: 38, borderRadius: 11, flexShrink: 0,
            background: "rgba(255,255,255,.1)",
            border: "1px solid rgba(255,255,255,.12)",
            display: "grid", placeItems: "center",
            boxShadow: "0 4px 14px rgba(0,0,0,.18)",
          }}>
            <img src={camusatLogo} alt="Camusat" style={{ height: 20, width: "auto" }} />
          </div>

          {!isCol && (
            <>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{
                  fontFamily: "'Outfit',sans-serif",
                  fontSize: 14.5, fontWeight: 800,
                  color: "white", letterSpacing: "-.025em", lineHeight: 1.2,
                }}>
                  EnerTrack
                </div>
                <div style={{ fontSize: 10, color: "rgba(255,255,255,.38)", marginTop: 1.5 }}>
                  Énergie & Réseau
                </div>
              </div>
              <div style={{
                width: 7, height: 7, borderRadius: "50%",
                background: "#10b981",
                boxShadow: "0 0 0 3px rgba(16,185,129,.18)",
                flexShrink: 0,
              }}/>
            </>
          )}

          {mode === "mobile" && (
            <button onClick={onClose} style={{
              marginLeft: isCol ? 0 : "auto",
              background: "rgba(255,255,255,.08)", border: "1px solid rgba(255,255,255,.1)",
              borderRadius: 9, padding: 6, color: "rgba(255,255,255,.7)",
              cursor: "pointer", display: "grid", placeItems: "center",
            }}>
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      {/* ── Collapse btn (desktop) */}
      {mode === "desktop" && setCollapsed && (
        <div style={{ padding: "6px 8px 0", display: "flex", justifyContent: isCol ? "center" : "flex-end" }}>
          <button
            onClick={() => setCollapsed(v => !v)}
            title={isCol ? "Déplier" : "Réduire"}
            style={{
              display: "flex", alignItems: "center", gap: 4,
              padding: "4px 7px", borderRadius: 7,
              background: "none", border: "none",
              color: "rgba(255,255,255,.25)", cursor: "pointer",
              fontSize: 10, fontWeight: 600, letterSpacing: ".04em",
              transition: "color .15s",
            }}
            onMouseEnter={e => (e.currentTarget.style.color = "rgba(255,255,255,.6)")}
            onMouseLeave={e => (e.currentTarget.style.color = "rgba(255,255,255,.25)")}
          >
            {!isCol && <span>Réduire</span>}
            {isCol ? <ChevronRight size={12}/> : <ChevronLeft size={12}/>}
          </button>
        </div>
      )}

      {/* ── Nav */}
      <nav style={{
        flex: 1, overflowY: "auto", padding: "4px 8px 8px",
        scrollbarWidth: "none",
      }}>
        {sections.map(sec => {
          const items = groups[sec];
          if (!items.length) return null;
          return (
            <div key={sec}>
              <SectionLabel title={sec} collapsed={isCol} />
              <ul style={{ margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 1 }}>
                {items.map(l => (
                  <NavItem
                    key={l.to} to={l.to} icon={l.icon} label={l.label}
                    collapsed={isCol} adminOnly={l.adminOnly} end={l.end}
                    comingSoon={l.comingSoon}
                  />
                ))}
              </ul>
              <div style={{ height: 1, background: "rgba(255,255,255,.05)", margin: "8px 2px 0" }}/>
            </div>
          );
        })}
      </nav>

      {/* ── User footer (clique = déconnexion, seul accès logout depuis le retrait du Header) */}
      <div style={{ padding: isCol ? "10px 8px" : "10px" }}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              style={{
                width: "100%",
                borderRadius: 13,
                background: "rgba(0,0,0,.2)",
                border: "1px solid rgba(255,255,255,.07)",
                padding: isCol ? "9px 0" : "10px 12px",
                display: "flex", alignItems: "center",
                justifyContent: isCol ? "center" : "flex-start",
                gap: 9, overflow: "hidden", position: "relative",
                cursor: "pointer",
              }}
            >
              <div style={{
                position: "absolute", top: -18, right: -18, width: 55, height: 55,
                borderRadius: "50%", background: "rgba(255,255,255,.04)", pointerEvents: "none",
              }}/>
              <div style={{
                width: 32, height: 32, borderRadius: 9, flexShrink: 0,
                background: "linear-gradient(135deg,#003c71,#0a4f8f)",
                display: "grid", placeItems: "center",
                fontSize: 12.5, fontWeight: 800, color: "white",
                boxShadow: "0 3px 8px rgba(0,60,113,.22)",
              }}>
                {(user?.username || "U").slice(0, 1).toUpperCase()}
              </div>
              {!isCol && (
                <div style={{ minWidth: 0 }}>
                  <div style={{
                    fontSize: 12.5, fontWeight: 600, color: "white",
                    overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                  }}>
                    {user?.username || "Utilisateur"}
                  </div>
                  <div style={{ fontSize: 10, color: "rgba(255,255,255,.35)", marginTop: 1 }}>
                    {role === "admin" ? "Administrateur" : "Analyste"}
                  </div>
                </div>
              )}
            </button>
          </DropdownMenuTrigger>

          <DropdownMenuContent
            side="top"
            align="start"
            sideOffset={8}
            className="p-0 border-0 bg-transparent shadow-none"
            style={{
              background: "white",
              border: "1px solid rgba(0,60,113,.1)",
              borderRadius: 14,
              boxShadow: "0 8px 32px rgba(0,0,0,.24)",
              minWidth: 190,
              overflow: "hidden",
            }}
          >
            <div style={{ padding: "12px 14px 10px", borderBottom: "1px solid #f1f5ff" }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#003c71" }}>
                {user?.username || "Utilisateur"}
              </div>
              <div style={{ fontSize: 11, color: "#94a3b8" }}>
                {role === "admin" ? "Administrateur" : role === "bo" ? "Back Office" : role === "manager" ? "Manager" : "Analyste"}
              </div>
            </div>
            <DropdownMenuItem
              onSelect={() => logout()}
              style={{ padding: "10px 14px", fontSize: 13, fontWeight: 600, color: "#ef4444", cursor: "pointer", borderRadius: 0 }}
            >
              <LogOut size={14} />
              Se déconnecter
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

// ─── Export ────────────────────────────────────────────────────────────────────
export default function Sidebar() {
  const [collapsed,   setCollapsed]   = useState(false);
  const [mobileOpen,  setMobileOpen]  = useState(false);
  const location = useLocation();
  const mobileAsideRef = useRef<HTMLElement>(null);
  const hamburgerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    document.documentElement.style.setProperty("--sbw", collapsed ? `${WC}px` : `${W}px`);
  }, [collapsed]);

  useEffect(() => { setMobileOpen(false); }, [location.pathname]);

  // Focus management + Escape + Tab-trap for the mobile drawer
  useEffect(() => {
    if (!mobileOpen) return;

    const aside = mobileAsideRef.current;
    const focusables = aside?.querySelectorAll<HTMLElement>(
      'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    focusables?.[0]?.focus();

    function handleKeydown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMobileOpen(false);
        return;
      }
      if (e.key !== "Tab" || !focusables?.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeydown);
    return () => {
      document.removeEventListener("keydown", handleKeydown);
      hamburgerRef.current?.focus();
    };
  }, [mobileOpen]);

  const base: React.CSSProperties = {
    position: "fixed", top: 0, left: 0, bottom: 0,
    background: "linear-gradient(175deg,#003c71 0%,#022f57 40%,#011c36 100%)",
    borderRight: "1px solid rgba(255,255,255,.07)",
    boxShadow: "4px 0 24px rgba(0,0,0,.18)",
    zIndex: 40, overflow: "hidden",
  };

  const grid: React.CSSProperties = {
    position: "absolute", inset: 0, pointerEvents: "none",
    backgroundImage:
      "linear-gradient(rgba(255,255,255,.025) 1px,transparent 1px)," +
      "linear-gradient(90deg,rgba(255,255,255,.025) 1px,transparent 1px)",
    backgroundSize: "32px 32px",
  };

  const glow: React.CSSProperties = {
    position: "absolute", top: -50, left: "50%", transform: "translateX(-50%)",
    width: 240, height: 160, pointerEvents: "none",
    background: "radial-gradient(circle,rgba(255,255,255,.07) 0%,transparent 70%)",
  };

  return (
    <>
      {/* Desktop */}
      <aside
        className="hidden md:block"
        style={{
          ...base,
          width: collapsed ? WC : W,
          transition: "width .22s cubic-bezier(.4,0,.2,1)",
        }}
      >
        <div style={grid}/><div style={glow}/>
        <div style={{ position: "relative", height: "100%" }}>
          <Inner collapsed={collapsed} setCollapsed={setCollapsed} mode="desktop" />
        </div>
      </aside>

      {/* Mobile hamburger */}
      <button
        ref={hamburgerRef}
        className="md:hidden"
        onClick={() => setMobileOpen(true)}
        style={{
          position: "fixed", top: 14, left: 14, zIndex: 50,
          background: "#003c71", border: "1px solid rgba(255,255,255,.14)",
          borderRadius: 11, padding: 9, color: "white",
          cursor: "pointer", boxShadow: "0 4px 14px rgba(0,60,113,.3)",
          display: "grid", placeItems: "center",
        }}
        aria-label="Menu"
      >
        <Menu size={19} />
      </button>

      {/* Mobile drawer */}
      <aside
        ref={mobileAsideRef}
        className="md:hidden"
        role="dialog"
        aria-modal={mobileOpen}
        aria-label="Menu de navigation"
        aria-hidden={!mobileOpen}
        style={{
          ...base, width: W, zIndex: 50,
          transform: mobileOpen ? "translateX(0)" : "translateX(-100%)",
          transition: "transform .24s cubic-bezier(.4,0,.2,1)",
          pointerEvents: mobileOpen ? "auto" : "none",
        }}
      >
        <div style={grid}/><div style={glow}/>
        <div style={{ position: "relative", height: "100%" }}>
          <Inner collapsed={false} onClose={() => setMobileOpen(false)} mode="mobile" />
        </div>
      </aside>

      {mobileOpen && (
        <div
          className="md:hidden"
          onClick={() => setMobileOpen(false)}
          style={{
            position: "fixed", inset: 0, zIndex: 45,
            background: "rgba(0,0,0,.38)",
            backdropFilter: "blur(3px)",
          }}
        />
      )}
    </>
  );
}