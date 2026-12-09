// src/layouts/Header.tsx
import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { LogOut, Bell, CheckCheck, ChevronDown, ClipboardList, ListChecks } from "lucide-react";
import { useAuth } from "@/auth/AuthContext";
import { useNotifications } from "@/hooks/useNotifications";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";

// ─── Page title resolver ──────────────────────────────────────────────────────
const PAGE_META: Record<string, { title: string; sub: string }> = {
  "/dashboard":              { title: "Dashboard",          sub: "Vue d'ensemble" },
  "/billing/sonatel":        { title: "Billing Sonatel",    sub: "Factures & synthèses" },
  "/certification":          { title: "Certification",      sub: "Validation Sénélec × FMS" },
  "/users":                  { title: "Utilisateurs",       sub: "Gestion des accès" },
  "/billing/sonatel/config": { title: "Config Sonatel",     sub: "Paramètres & tarifs" },
  "/suivi-grid-v11":                         { title: "Suivi GRID v1.1", sub: "Dossier Améliorations v1.1" },
  "/suivi-grid-v11/synthese":                { title: "Suivi GRID v1.1", sub: "Synthèse" },
  "/suivi-grid-v11/exigences":               { title: "Suivi GRID v1.1", sub: "Exigences & décisions" },
  "/suivi-grid-v11/changements":             { title: "Suivi GRID v1.1", sub: "Changements apportés" },
  "/suivi-grid-v11/parametres":              { title: "Suivi GRID v1.1", sub: "Paramètres SENELEC" },
  "/suivi-grid-v11/coefficients":            { title: "Suivi GRID v1.1", sub: "Coefficients K · S · F" },
  "/suivi-grid-v11/provision":               { title: "Suivi GRID v1.1", sub: "Provision" },
  "/suivi-grid-v11/controle-a-posteriori":   { title: "Suivi GRID v1.1", sub: "Contrôle a posteriori" },
  "/suivi-grid-v11/controles-certification": { title: "Suivi GRID v1.1", sub: "Contrôles certification" },
  "/suivi-grid-v11/certification":           { title: "Suivi GRID v1.1", sub: "Certification" },
};

function usePageMeta() {
  const { pathname } = useLocation();
  const key = Object.keys(PAGE_META)
    .sort((a, b) => b.length - a.length)
    .find(k => pathname.startsWith(k));
  return key ? PAGE_META[key] : { title: "EnerTrack", sub: "Énergie & Réseau" };
}

// ─── Main header ─────────────────────────────────────────────────────────────
export default function Header() {
  const { user, logout } = useAuth();
  const meta = usePageMeta();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const roleLabel = user?.role === "admin" ? "Administrateur" : user?.role === "bo" ? "Back Office" : user?.role === "manager" ? "Manager" : "Analyste";
  const initial = (user?.username || "U").slice(0, 1).toUpperCase();
  const { notifications, unreadCount, markRead, markAllRead } = useNotifications();

  function timeAgo(iso: string) {
    const diffMs = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return "à l'instant";
    if (mins < 60) return `il y a ${mins} min`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `il y a ${hours} h`;
    return `il y a ${Math.floor(hours / 24)} j`;
  }

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@600;700;800&display=swap');

        .hdr-root {
          position: sticky; top: 0; z-index: 30;
          height: 60px;
          display: flex; align-items: center;
          padding: 0 24px;
          background: rgba(255,255,255,.92);
          backdrop-filter: blur(20px);
          border-bottom: 1px solid rgba(0,60,113,.08);
          box-shadow: 0 1px 0 rgba(0,60,113,.05), 0 4px 16px rgba(0,60,113,.04);
        }

        /* Accent line on top */
        .hdr-root::before {
          content: '';
          position: absolute;
          top: 0; left: 0; right: 0; height: 2px;
          background: linear-gradient(90deg, #003c71 0%, #0a4f8f 40%, transparent 100%);
          opacity: .5;
        }

        .hdr-title {
          font-family: 'Outfit', sans-serif;
          font-size: 16px; font-weight: 800;
          color: #003c71;
          letter-spacing: -.025em;
          line-height: 1.2;
        }
        .hdr-sub {
          font-size: 11px; color: #94a3b8;
          font-weight: 500; margin-top: 1px;
        }

        /* breadcrumb dot separator */
        .hdr-dot {
          width: 3px; height: 3px;
          border-radius: 50%;
          background: #94a3b8;
          margin: 0 8px;
          flex-shrink: 0;
        }

        /* user dropdown */
        .usr-card {
          display: flex; align-items: center; gap: 8px;
          padding: 5px 10px 5px 5px;
          border-radius: 12px;
          border: 1px solid rgba(0,60,113,.1);
          background: white;
          cursor: pointer;
          transition: border-color .15s, box-shadow .15s, background .15s;
          position: relative;
          box-shadow: 0 1px 4px rgba(0,60,113,.06);
        }
        .usr-card:hover {
          border-color: rgba(0,60,113,.22);
          box-shadow: 0 2px 10px rgba(0,60,113,.1);
          background: #f8faff;
        }

        .usr-avatar {
          width: 32px; height: 32px;
          border-radius: 9px;
          background: linear-gradient(135deg,#003c71,#0a4f8f);
          display: grid; place-items: center;
          font-size: 13px; font-weight: 800; color: white;
          box-shadow: 0 2px 6px rgba(0,60,113,.22);
          flex-shrink: 0;
        }

        .usr-name {
          font-size: 13px; font-weight: 600;
          color: #003c71; line-height: 1.2;
          white-space: nowrap;
        }
        .usr-role {
          font-size: 10.5px; color: #94a3b8; font-weight: 500;
        }

        /* notification bell */
        .notif-btn {
          width: 38px; height: 38px;
          border-radius: 11px;
          border: 1px solid rgba(0,60,113,.1);
          background: white;
          display: grid; place-items: center;
          cursor: pointer;
          color: #94a3b8;
          transition: all .15s;
          box-shadow: 0 1px 4px rgba(0,60,113,.05);
          position: relative;
        }
        .notif-btn:hover { border-color: rgba(0,60,113,.2); color: #003c71; background: #f8faff; }

        .notif-badge {
          position: absolute; top: -3px; right: -3px;
          min-width: 16px; height: 16px; padding: 0 3px;
          border-radius: 999px;
          background: #E8401C;
          color: white; font-size: 9.5px; font-weight: 800;
          display: grid; place-items: center;
          box-shadow: 0 0 0 2px white;
        }

        .notif-dropdown {
          position: absolute;
          top: calc(100% + 8px); right: 0;
          width: 340px; max-height: 420px; overflow-y: auto;
          background: white;
          border: 1px solid rgba(30,58,138,.1);
          border-radius: 14px;
          box-shadow: 0 8px 32px rgba(30,58,138,.14), 0 2px 8px rgba(0,0,0,.06);
          z-index: 100;
        }

        .notif-item {
          display: flex; align-items: flex-start; gap: 10px;
          padding: 11px 14px;
          border-bottom: 1px solid #f1f5ff;
          cursor: pointer;
          transition: background .14s;
        }
        .notif-item:hover { background: #f8faff; }
        .notif-item:last-child { border-bottom: none; }

        @keyframes hdr-in {
          from { opacity:0; transform:translateY(4px); }
          to   { opacity:1; transform:translateY(0); }
        }
        .hdr-root { animation: hdr-in .4s ease both; }
      `}</style>

      <header className="hdr-root">

        {/* Mobile spacer (hamburger button takes left space) */}
        <div className="md:hidden" style={{ width: 44, flexShrink: 0 }} />

        {/* ── Left: page identity */}
        <div className="hidden md:flex items-center gap-0" style={{ flex: 1 }}>
          {/* Camusat label */}
          <span style={{
            fontFamily: "'Outfit',sans-serif",
            fontSize: 11, fontWeight: 700,
            letterSpacing: ".1em",
            color: "#003c71",
            textTransform: "uppercase",
            opacity: .8,
          }}>
            Camusat
          </span>
          <span className="hdr-dot"/>
          <div>
            <div className="hdr-title">{meta.title}</div>
            <div className="hdr-sub">{meta.sub}</div>
          </div>
        </div>

        {/* Mobile: page title centered */}
        <div className="md:hidden flex-1 flex justify-center">
          <div style={{ textAlign: "center" }}>
            <div className="hdr-title" style={{ fontSize: 14 }}>{meta.title}</div>
          </div>
        </div>

        {/* ── Right: actions */}
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>

          {/* Accès direct à la rubrique Suivi GRID v1.1 */}
          {(user?.role === "admin" || user?.role === "analyst") && (
            <Link
              to="/suivi-grid-v11/synthese"
              className="hidden sm:flex"
              title="Suivi GRID v1.1 : exigences, changements, paramètres SENELEC, provision et contrôles"
              style={{
                alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 99, textDecoration: "none",
                fontSize: 12, fontWeight: 800,
                background: pathname.startsWith("/suivi-grid-v11") ? "#1e3a8a" : "#eef2ff",
                color: pathname.startsWith("/suivi-grid-v11") ? "#fff" : "#1e3a8a",
              }}
            >
              <ListChecks size={14} aria-hidden /> Suivi GRID v1.1
            </Link>
          )}

          {/* Notification bell */}
          <div style={{ position: "relative" }}>
            <button
              className="notif-btn hidden sm:grid"
              aria-label="Notifications"
              onClick={() => setNotifOpen(v => !v)}
            >
              <Bell size={16} />
              {unreadCount > 0 && <span className="notif-badge">{unreadCount > 9 ? "9+" : unreadCount}</span>}
            </button>

            {notifOpen && (
              <>
                <div style={{ position: "fixed", inset: 0, zIndex: 99 }} onClick={() => setNotifOpen(false)} />
                <div className="notif-dropdown">
                  <div style={{ padding: "12px 14px 10px", borderBottom: "1px solid #f1f5ff", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: "#1e3a8a" }}>Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        onClick={() => markAllRead()}
                        style={{ display: "flex", alignItems: "center", gap: 4, background: "none", border: "none", color: "#3272E0", fontSize: 11, fontWeight: 700, cursor: "pointer", padding: 0 }}
                      >
                        <CheckCheck size={12} /> Tout marquer lu
                      </button>
                    )}
                  </div>

                  {notifications.length === 0 ? (
                    <div style={{ padding: "24px 14px", textAlign: "center", color: "#94a3b8", fontSize: 12.5 }}>
                      Aucune notification pour l'instant.
                    </div>
                  ) : (
                    notifications.map(n => (
                      <div
                        key={n.id}
                        className="notif-item"
                        onClick={() => !n.is_read && markRead(n.id)}
                        style={{ background: n.is_read ? "transparent" : "#f5f8ff" }}
                      >
                        <div style={{ width: 26, height: 26, borderRadius: 9, background: n.is_read ? "#f1f5f9" : "#E4EFFE", color: n.is_read ? "#94a3b8" : "#1A56C4", display: "grid", placeItems: "center", flexShrink: 0, marginTop: 1 }}>
                          <ClipboardList size={13} />
                        </div>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: 12.5, fontWeight: n.is_read ? 500 : 700, color: "#1e293b", lineHeight: 1.35 }}>{n.message}</div>
                          <div style={{ fontSize: 10.5, color: "#94a3b8", marginTop: 3 }}>{timeAgo(n.created_at)}</div>
                        </div>
                        {!n.is_read && <span style={{ width: 7, height: 7, borderRadius: "50%", background: "#E8401C", flexShrink: 0, marginTop: 5 }} />}
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>

          {/* User card + dropdown */}
          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger asChild>
              <div className="usr-card">
                <div className="usr-avatar">{initial}</div>
                <div className="hidden sm:block">
                  <div className="usr-name">{user?.username || "Utilisateur"}</div>
                  <div className="usr-role">{roleLabel}</div>
                </div>
                <ChevronDown
                  size={13}
                  className="hidden sm:block"
                  style={{
                    color: "#94a3b8",
                    marginLeft: 2,
                    transition: "transform .2s",
                    transform: menuOpen ? "rotate(180deg)" : "rotate(0deg)",
                  }}
                />
              </div>
            </DropdownMenuTrigger>

            <DropdownMenuContent
              align="end"
              sideOffset={8}
              className="p-0 border-0 bg-transparent shadow-none"
              style={{
                background: "white",
                border: "1px solid rgba(0,60,113,.1)",
                borderRadius: 14,
                boxShadow: "0 8px 32px rgba(0,60,113,.14), 0 2px 8px rgba(0,0,0,.06)",
                minWidth: 180,
                overflow: "hidden",
              }}
            >
              {/* User info inside dropdown */}
              <div style={{
                padding: "12px 14px 10px",
                borderBottom: "1px solid #f1f5ff",
              }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#003c71" }}>
                  {user?.username || "Utilisateur"}
                </div>
                <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 2 }}>
                  {roleLabel}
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
      </header>
    </>
  );
}