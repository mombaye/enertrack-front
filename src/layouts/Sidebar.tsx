// src/layouts/Sidebar.tsx
import { useEffect, useMemo, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { ChevronDown, ChevronLeft, ChevronRight, LogOut, Menu, X } from "lucide-react";
import camusatLogo from "@/assets/images/camusat-logo.png";
import { useAuth } from "@/auth/AuthContext";
import { accesEsco } from "@/auth/droitsEsco";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";

import { ACCUEIL, ADMINISTRATION, ANCRES_MENU, BO_LIENS, DOMAINES, domaineCourant, lienActif, type NavDomaine, type NavLien, type NavRubrique } from "./navigation";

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

// ─── Liste de liens (accueil, administration, Back Office) ─────────────────────
function Liste({ liens, collapsed }: { liens: NavLien[]; collapsed: boolean }) {
  const { user } = useAuth();
  // Rôle ESCO : on masque les liens des modules que la matrice ne couvre pas (même règle que RouteGuard).
  const visibles = liens.filter((l) => accesEsco(user, l.to));
  return (
    <ul style={{ margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 1 }}>
      {visibles.map((l) => (
        <NavItem key={l.to + (l.ancre ?? "")} to={l.to} icon={l.icon} label={l.label} collapsed={collapsed} adminOnly={l.adminOnly} end={l.end} aussi={l.aussi} aussiExact={l.aussiExact} ancre={l.ancre} />
      ))}
    </ul>
  );
}

function Bloc({ titre, liens, collapsed }: { titre?: string; liens: NavLien[]; collapsed: boolean }) {
  return (
    <div>
      {titre && <SectionLabel title={titre} collapsed={collapsed} />}
      <Liste liens={liens} collapsed={collapsed} />
      <div style={{ height: 1, background: "rgba(255,255,255,.05)", margin: "8px 2px 0" }} />
    </div>
  );
}

// ─── Domaine métier (GRID / FUEL) : en-tête repliable, puis ses rubriques ─────
const CLE_DOMAINES = "enertrack:menu-domaines";

/** Domaines ouverts : choix de l'utilisateur gardé d'une visite à l'autre ; le domaine de l'écran ouvert est toujours déplié. */
function useDomainesOuverts() {
  const { pathname } = useLocation();
  const [choix, setChoix] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem(CLE_DOMAINES) || "{}"); } catch { return {}; }
  });
  const courant = domaineCourant(pathname);
  useEffect(() => {
    if (courant && choix[courant] === false) setChoix((c) => ({ ...c, [courant]: true }));
  }, [courant]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { try { localStorage.setItem(CLE_DOMAINES, JSON.stringify(choix)); } catch { /* stockage indisponible */ } }, [choix]);
  return {
    ouvert: (id: NavDomaine["id"]) => choix[id] ?? true,
    basculer: (id: NavDomaine["id"]) => setChoix((c) => ({ ...c, [id]: !(c[id] ?? true) })),
  };
}

function DomaineMenu({ domaine, collapsed, ouvert, basculer }: {
  domaine: NavDomaine; collapsed: boolean; ouvert: boolean; basculer: () => void;
}) {
  const zone = `menu-domaine-${domaine.id}`;
  // Barre réduite : pas de repli, un trait de la couleur du domaine sépare les icônes de GRID et de FUEL.
  if (collapsed) {
    return (
      <div aria-label={domaine.titre} role="group">
        <div title={`${domaine.titre} — ${domaine.sousTitre}`} style={{ height: 3, borderRadius: 3, background: domaine.couleur, opacity: .7, margin: "12px 14px 6px" }} />
        {domaine.rubriques.map((r) => <Liste key={r.titre} liens={r.liens} collapsed />)}
      </div>
    );
  }
  return (
    <div style={{ marginTop: 10 }}>
      <button type="button" onClick={basculer} aria-expanded={ouvert} aria-controls={zone}
        style={{
          all: "unset", boxSizing: "border-box", cursor: "pointer", width: "100%", display: "flex", alignItems: "center", gap: 10,
          padding: "9px 10px", borderRadius: 12, background: "rgba(255,255,255,.06)", border: "1px solid rgba(255,255,255,.08)",
        }}>
        <span aria-hidden style={{ width: 30, height: 30, borderRadius: 9, display: "grid", placeItems: "center", background: `${domaine.couleur}26`, color: domaine.couleur }}
          className="[&_svg]:h-[16px] [&_svg]:w-[16px]">{domaine.icon}</span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: "block", fontSize: 13, fontWeight: 800, letterSpacing: ".12em", color: "#fff" }}>{domaine.titre}</span>
          <span style={{ display: "block", fontSize: 10.5, color: "rgba(255,255,255,.45)" }}>{domaine.sousTitre}</span>
        </span>
        <ChevronDown aria-hidden style={{ width: 16, height: 16, color: "rgba(255,255,255,.55)", transform: ouvert ? "none" : "rotate(-90deg)", transition: "transform .18s" }} />
      </button>
      {ouvert && (
        <div id={zone} style={{ borderLeft: `2px solid ${domaine.couleur}40`, marginLeft: 12, paddingLeft: 6 }}>
          {domaine.rubriques.map((r) => r.replie
            ? <RubriqueRepliee key={r.titre} rubrique={r} />
            : (
              <div key={r.titre}>
                <SectionLabel title={r.titre} collapsed={false} />
                <Liste liens={r.liens} collapsed={false} />
              </div>
            ))}
        </div>
      )}
    </div>
  );
}

/** Rubrique gardée en arrière-plan (retours CG) : fermée par défaut, ouverte d'office si l'écran courant en fait partie. */
function RubriqueRepliee({ rubrique }: { rubrique: NavRubrique }) {
  const { pathname, hash } = useLocation();
  const dedans = rubrique.liens.some((l) => lienActif(l, pathname, hash));
  const [ouvert, setOuvert] = useState(dedans);
  useEffect(() => { if (dedans) setOuvert(true); }, [dedans]);
  const zone = `rubrique-${rubrique.titre.replace(/\W+/g, "-")}`;
  return (
    <div>
      <button type="button" onClick={() => setOuvert(!ouvert)} aria-expanded={ouvert} aria-controls={zone}
        style={{ all: "unset", cursor: "pointer", display: "flex", alignItems: "center", gap: 6, width: "100%", boxSizing: "border-box",
                 padding: "14px 4px 5px", fontSize: 9, fontWeight: 700, letterSpacing: ".15em", color: "rgba(255,255,255,.4)", textTransform: "uppercase" }}>
        <ChevronDown aria-hidden style={{ width: 12, height: 12, transform: ouvert ? "none" : "rotate(-90deg)", transition: "transform .18s" }} />
        {rubrique.titre} <span style={{ fontWeight: 500, letterSpacing: 0 }}>({rubrique.liens.length})</span>
      </button>
      {ouvert && <div id={zone}><Liste liens={rubrique.liens} collapsed={false} /></div>}
    </div>
  );
}

// ─── Single nav link ───────────────────────────────────────────────────────────
function NavItem({ to, icon, label, collapsed, adminOnly, end, comingSoon, aussi, aussiExact, ancre }: {
  to: string; icon: React.ReactNode; label: string;
  collapsed: boolean; adminOnly?: boolean; end?: boolean; comingSoon?: boolean; aussi?: string[]; aussiExact?: string[]; ancre?: string;
}) {
  const [hov, setHov] = useState(false);
  // Page fusionnée : le lien reste allumé sur ses autres onglets (adresses `aussi`).
  const { pathname, hash } = useLocation();
  const surOnglet = !!aussi?.some((a) => pathname === a || pathname.startsWith(`${a}/`)) || !!aussiExact?.includes(pathname);
  // Lien vers une section (ancre) : allumé seulement sur cette section ; la page elle-même s'éteint quand une section du menu est ouverte.
  const surAncre = pathname === to && hash === `#${ancre}`;
  const autreAncre = !ancre && pathname === to && ANCRES_MENU.has(hash.replace(/^#/, ""));
  const actif = (actifRoute: boolean) => (ancre ? surAncre : (actifRoute && !autreAncre) || surOnglet);

  return (
    <li style={{ listStyle: "none", position: "relative" }}>
      <NavLink
        to={ancre ? { pathname: to, hash: `#${ancre}` } : to} end={end}
        onMouseEnter={() => setHov(true)}
        onMouseLeave={() => setHov(false)}
        style={({ isActive: actifRoute }) => { const isActive = actif(actifRoute); return ({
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
        }); }}
      >
        {({ isActive: actifRoute }) => { const isActive = actif(actifRoute); return (
          <>
            {surOnglet && <span className="sr-only">(page en cours, autre onglet)</span>}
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
        ); }}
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

  const isBo = role === "bo";
  const admin = useMemo(() => ADMINISTRATION.filter((l) => !l.adminOnly || role === "admin"), [role]);
  const domaines = useDomainesOuverts();
  // Le lien de l'écran ouvert reste visible dans le menu (ex. une page FUEL sous les 22 liens GRID).
  const navRef = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  useEffect(() => {
    navRef.current?.querySelector<HTMLElement>('a[aria-current="page"]')?.scrollIntoView?.({ block: "nearest" });
  }, [pathname]);

  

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
      <nav ref={navRef} aria-label="Menu principal" style={{
        flex: 1, overflowY: "auto", padding: "4px 8px 8px",
        scrollbarWidth: "none",
      }}>
        {isBo ? (
          <Bloc titre="Back Office" liens={BO_LIENS} collapsed={isCol} />
        ) : (
          <>
            <Bloc liens={ACCUEIL} collapsed={isCol} />
            {DOMAINES.map((d) => (
              <DomaineMenu key={d.id} domaine={d} collapsed={isCol} ouvert={domaines.ouvert(d.id)} basculer={() => domaines.basculer(d.id)} />
            ))}
            {admin.length > 0 && <Bloc titre="Administration" liens={admin} collapsed={isCol} />}
          </>
        )}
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