// src/features/estimation/LotsEstimation.tsx
// Mois estimés : choix du mois affiché et lancement d'une estimation, chacun dans sa fenêtre (demande du 30/12/2026).
import { useState, type CSSProperties, type ReactNode } from "react";
import { CheckCircle2, Clock, Loader2, Play, Trash2, XCircle } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useQuery } from "@tanstack/react-query";
import { fetchFacturesM1, type EstimationBatch } from "@/features/estimation/api";

export const nomMois = (mois: number) => new Date(2024, mois - 1, 1).toLocaleString("fr-FR", { month: "long" });
/** « de novembre 2026 », « d'octobre 2026 » ; mois écrit AAAA-MM. */
export const deMois = (c: string) => { const m = nomMois(Number(c.slice(5))); return `${/^[aeiouy]/.test(m) ? "d'" : "de "}${m} ${c.slice(0, 4)}`; };
export const libelleLot = (b: Pick<EstimationBatch, "year" | "month">) => `${nomMois(b.month)} ${b.year}`;
export const enCours = (b: EstimationBatch) => b.status === "RUNNING" || b.status === "PENDING";
const jour = (d: string) => new Date(d).toLocaleDateString("fr-FR", { timeZone: "Africa/Dakar" });
export const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Mois affiché à l'ouverture : le plus récent dont l'estimation est terminée, sinon le plus récent tout court. */
export function dernierLot(lots: EstimationBatch[]): EstimationBatch | null {
  const recents = [...lots].sort((a, b) => b.year - a.year || b.month - a.month);
  return recents.find(b => b.status === "DONE") ?? recents[0] ?? null;
}

/** Sites traités (toutes sources) : sert aux barres de progression. */
export function nbTraites(b: EstimationBatch) {
  return b.count_acm + b.count_grid + b.count_histo + b.count_nc
    + (b.count_target ?? 0) + (b.count_theorique ?? 0) + (b.count_senelec ?? 0) + (b.count_hors_scope ?? 0);
}

export function StatusBadge({ status, bloque }: { status: EstimationBatch["status"]; bloque?: boolean }) {
  const map = {
    PENDING: { label: "En attente", color: "#d97706", bg: "#fffbeb", border: "#fde68a", icon: <Clock size={11}/> },
    RUNNING: { label: "En cours",   color: "#2563eb", bg: "#eff6ff", border: "#bfdbfe", icon: <Loader2 size={11} style={{ animation: "spin 1s linear infinite" }}/> },
    DONE:    { label: "Terminé",    color: "#059669", bg: "#f0fdf4", border: "#bbf7d0", icon: <CheckCircle2 size={11}/> },
    FAILED:  { label: "Échoué",     color: "#dc2626", bg: "#fef2f2", border: "#fecaca", icon: <XCircle size={11}/> },
  };
  const cfg = bloque && (status === "RUNNING" || status === "PENDING")
    ? { label: "Bloqué", color: "#b45309", bg: "#fff7ed", border: "#fed7aa", icon: <XCircle size={11}/> }
    : map[status];
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 4, flexShrink: 0,
      fontSize: 11, fontWeight: 700,
      color: cfg.color, background: cfg.bg,
      border: `1px solid ${cfg.border}`,
      borderRadius: 6, padding: "2px 8px",
    }}>
      {cfg.icon} {cfg.label}
    </span>
  );
}

export function ProgressBar({ done, total, color }: { done: number; total: number; color: string }) {
  const pct = total > 0 ? Math.min((done / total) * 100, 100) : 0;
  return (
    <div style={{ height: 4, background: "#f1f5f9", borderRadius: 99, overflow: "hidden", flex: 1 }}>
      <div style={{ height: "100%", width: `${pct}%`, background: color, borderRadius: 99, transition: "width .4s" }}/>
    </div>
  );
}

const btn = (plein: boolean, inactif = false): CSSProperties => ({
  display: "inline-flex", alignItems: "center", gap: 7, padding: "9px 18px", borderRadius: 10, fontSize: 13, fontWeight: 700, fontFamily: "inherit",
  border: plein ? "none" : "1.5px solid rgba(0,0,0,.1)", cursor: inactif ? "not-allowed" : "pointer",
  background: plein ? (inactif ? "#94a3b8" : "#0B1F4D") : "white", color: plein ? "white" : "#475569",
});

function Fenetre({ titre, aide, onClose, children }: { titre: string; aide: string; onClose: () => void; children: ReactNode }) {
  return (
    <Dialog open onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent aria-describedby={undefined} className="p-0 gap-0 border-0"
        style={{ background: "white", borderRadius: 10, padding: 24, maxWidth: 520, width: "calc(100% - 32px)", maxHeight: "85vh", overflowY: "auto", boxShadow: "0 32px 80px rgba(0,0,0,.22)" }}>
        <DialogTitle asChild><h3 style={{ fontSize: 16, fontWeight: 800, color: "#0B1220", margin: "0 24px 4px 0" }}>{titre}</h3></DialogTitle>
        <p style={{ fontSize: 13, color: "#64748b", margin: "0 0 16px" }}>{aide}</p>
        {children}
      </DialogContent>
    </Dialog>
  );
}

/** Fenêtre « Choisir le mois » : tous les mois déjà lancés, du plus récent au plus ancien. */
export function ChoisirMoisDialog({ lots, choisi, suppression, onChoisir, onSupprimer, onClose }: {
  lots: EstimationBatch[]; choisi: number | null; suppression: boolean;
  onChoisir: (b: EstimationBatch) => void; onSupprimer: (b: EstimationBatch) => void; onClose: () => void;
}) {
  return (
    <Fenetre titre="Choisir le mois" aide="Les indicateurs et le tableau s'affichent pour le mois choisi." onClose={onClose}>
      {!lots.length && <p style={{ fontSize: 13, color: "#64748b", margin: 0 }}>Aucun mois estimé pour le moment.</p>}
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
        {lots.map(b => {
          const actif = b.id === choisi;
          return (
            <li key={b.id} style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button type="button" className="lot-mois" aria-current={actif || undefined} onClick={() => onChoisir(b)}
                style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "11px 14px", borderRadius: 10,
                         textAlign: "left", fontFamily: "inherit", cursor: "pointer", background: actif ? "#EBF2FF" : "white", border: `1.5px solid ${actif ? "#1A56C4" : "rgba(15,23,42,.1)"}` }}>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 14, fontWeight: 800, color: "#0f172a" }}>{majuscule(libelleLot(b))}</span>
                  <span style={{ display: "block", fontSize: 12, color: "#64748b", marginTop: 2 }}>
                    {enCours(b) ? `${nbTraites(b)} sites traités sur ${b.total || "?"}`
                      : `${b.total ? `${b.total.toLocaleString("fr-FR")} sites` : "Aucun résultat"}${b.finished_at ? ` · calculé le ${jour(b.finished_at)}` : ""}`}
                  </span>
                </span>
                <StatusBadge status={b.status} bloque={b.bloque} />
              </button>
              {b.status === "FAILED" && (
                <button type="button" title={`Supprimer le lot ${libelleLot(b)}`} aria-label={`Supprimer le lot ${libelleLot(b)}`} disabled={suppression}
                  onClick={() => {
                    if (window.confirm(`Supprimer définitivement le lot ${libelleLot(b)} et ses résultats ? Le mois pourra être relancé.`)) onSupprimer(b);
                  }}
                  style={{ display: "grid", placeItems: "center", width: 34, height: 34, flexShrink: 0, borderRadius: 8, border: "1px solid #fecaca", background: "white", color: "#dc2626", cursor: suppression ? "not-allowed" : "pointer" }}>
                  <Trash2 size={14}/>
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </Fenetre>
  );
}

/** Fenêtre « Lancer une estimation » : même action que l'ancien bouton « Lancer », en disant ce que devient un mois déjà estimé. */
export function LancerEstimationDialog({ lots, enAttente, onLancer, onClose }: {
  lots: EstimationBatch[]; enAttente: boolean; onLancer: (v: { year: number; month: number }) => void; onClose: () => void;
}) {
  const auj = new Date();
  const [year, setYear] = useState(auj.getFullYear());
  const [month, setMonth] = useState(auj.getMonth() + 1);
  const existant = lots.find(b => b.year === year && b.month === month);
  const actif = lots.find(b => enCours(b) && !b.bloque);
  const valide = existant?.statut_provision === "VALIDE" || existant?.statut_provision === "TRANSMIS_COMPTA";
  // Mêmes refus que le serveur (provision validée, estimation déjà en cours) : on les dit avant le clic.
  const refus = valide ? `La provision de ${libelleLot(existant!)} est validée par le Grid Manager : rouvrez-la avant de la recalculer.`
    : actif ? `Une estimation est déjà en cours (${libelleLot(actif)}) : attendez sa fin ou arrêtez-la.` : null;
  // La facture du mois précédent est l'entrée qui pèse le plus sur la justesse : on prévient, sans bloquer.
  const m1 = useQuery({ queryKey: ["estimation-factures-m1", year, month], queryFn: () => fetchFacturesM1(year, month), enabled: !refus, staleTime: 60_000, retry: false }).data;
  const champ: CSSProperties = { width: "100%", background: "#f8faff", border: "1.5px solid #dde5ff", borderRadius: 8, padding: "9px 12px", fontSize: 13.5, color: "#0B1F4D", fontFamily: "inherit" };
  const etiquette: CSSProperties = { display: "grid", gap: 6, fontSize: 12, fontWeight: 700, color: "#475569" };
  const note = refus ? ["#fff7ed", "#fed7aa", "#9a3412"] : ["#eff6ff", "#bfdbfe", "#1e40af"];
  const texte = refus ?? (existant?.status === "DONE" ? `${majuscule(libelleLot(existant))} est déjà estimé : relancer remplace ses résultats et sa revue.` : null);

  return (
    <Fenetre titre="Lancer une estimation" aide="Calcule la consommation et le montant de chaque site pour le mois choisi." onClose={onClose}>
      <form onSubmit={e => { e.preventDefault(); if (!refus && !enAttente) onLancer({ year, month }); }}>
        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12 }}>
          <label style={etiquette}>Mois
            <select value={month} onChange={e => setMonth(Number(e.target.value))} style={champ}>
              {Array.from({ length: 12 }, (_, i) => i + 1).map(m => <option key={m} value={m}>{nomMois(m)}</option>)}
            </select>
          </label>
          <label style={etiquette}>Année
            <select value={year} onChange={e => setYear(Number(e.target.value))} style={champ}>
              {Array.from({ length: auj.getFullYear() - 2023 }, (_, i) => 2024 + i).map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </label>
        </div>
        {texte && <div role="status" style={{ marginTop: 14, padding: "10px 12px", borderRadius: 8, fontSize: 13, background: note[0], border: `1px solid ${note[1]}`, color: note[2] }}>{texte}</div>}
        {!refus && !!m1?.sans && (
          <div role="status" style={{ marginTop: 14, padding: "10px 12px", borderRadius: 8, fontSize: 13, background: "#fffbeb", border: "1px solid #fde68a", color: "#92400e" }}>
            La facture {deMois(m1.mois)} manque pour {m1.sans.toLocaleString("fr-FR")} sites sur {m1.sites.toLocaleString("fr-FR")}. L'estimation est plus juste si vous l'importez avant de lancer.
          </div>
        )}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 20 }}>
          <button type="button" onClick={onClose} style={btn(false)}>Annuler</button>
          <button type="submit" disabled={!!refus || enAttente} style={btn(true, !!refus || enAttente)}>
            {enAttente ? <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }}/> : <Play size={14}/>} Lancer
          </button>
        </div>
      </form>
    </Fenetre>
  );
}
