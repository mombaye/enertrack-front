// Accueil « Pilotage ESCO » (MVP0, retours CG du 21/12/2026) : agrège les chiffres déjà calculés par la plateforme,
// sans nouveau calcul. Un bloc sans source s'affiche « non disponible » avec sa raison. La bascule GRID / Fuel de
// l'en-tête filtre les blocs.
// 22/12/2026 : même design que le module Fuel (en-tête dégradé, KPI, tableaux à en-tête bleu marine, bande de filtres).
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fuel, Layers, Search, Zap } from "lucide-react";
import { definirFocus, useFocus, type Focus } from "@/layouts/focus";
import { FT } from "@/features/fuel-tracking/theme";
import { GLOBAL_STYLES, Pager, Skeleton } from "@/features/fuel-tracking/ui";
import { tdCompact, thCompact } from "@/features/fuel-tracking/sheets/SuivisConsoVues";
import { fetchAccueil, fetchTickets, type Accueil, type FiltresTickets, type Levier, type NonDispo, type SourceFraicheur, type Ticket } from "./api";
import TicketDialog from "./TicketDialog";
import { useActualisation } from "@/components/ActualisationModal";

const nf0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

export function fcfa(v: number | null | undefined): string {
  if (v == null) return "n.d.";
  const a = Math.abs(v);
  if (a >= 1e9) return `${nf1.format(v / 1e9)} Md`;
  if (a >= 1e6) return `${nf1.format(v / 1e6)} M`;
  if (a >= 1e3) return `${nf0.format(v / 1e3)} k`;
  return nf0.format(v);
}
export const fcfaPlein = (v: number | null | undefined) => (v == null ? "n.d." : `${nf0.format(v)} F`);
const dateFr = (d: string | null | undefined) => (d ? new Date(d).toLocaleDateString("fr-FR") : "—");
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const moisFr = (p: string | null | undefined) => (p ? `${MOIS[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}` : "");

function estNd<T extends object>(b: T | NonDispo): b is NonDispo {
  return (b as NonDispo).disponible === false;
}

const carte: CSSProperties = { background: FT.card, border: FT.borderCrisp, borderRadius: FT.radius, boxShadow: FT.shadow, padding: "18px 20px" };

function Titre({ children, sous, action }: { children: ReactNode; sous?: string; action?: ReactNode }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, marginBottom: 12 }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: FT.text }}>{children}</h2>
        {sous && <div style={{ fontSize: 12, color: FT.textSub, marginTop: 2 }}>{sous}</div>}
      </div>
      {action}
    </div>
  );
}

// ── En-tête ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const FOCUS: { v: Focus; label: string; icon: ReactNode }[] = [
  { v: "TOUT", label: "Tout", icon: <Layers size={14} /> },
  { v: "GRID", label: "GRID", icon: <Zap size={14} /> },
  { v: "FUEL", label: "Fuel", icon: <Fuel size={14} /> },
];

function Entete({ focus, maj, sources, onActualiser, actualisation }: {
  focus: Focus; maj?: string; sources: SourceFraicheur[]; onActualiser: () => void; actualisation: boolean;
}) {
  const actu = useActualisation();
  return (
    <header style={{ background: FT.headerGrad, color: FT.textOnDark, borderRadius: FT.radius, padding: "16px 20px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
      <div style={{ flex: "1 1 320px" }}>
        <h1 style={{ margin: 0, fontSize: 19, fontWeight: 800, letterSpacing: "-.01em", color: "#fff" }}>ESCO SN · Pilotage ESCO</h1>
        <div style={{ fontSize: 12.5, color: FT.textOnDarkSub, marginTop: 4 }}>
          Marge, argent en jeu et actions · chiffres déjà calculés par la plateforme · mise à jour toutes les 5 min{maj ? ` · ${maj}` : ""}
        </div>
      </div>
      <div role="radiogroup" aria-label="Focus du pilotage" style={{ display: "inline-flex", gap: 2, padding: 3, borderRadius: 10, background: "rgba(255,255,255,.12)", border: "1px solid rgba(255,255,255,.25)" }}>
        {FOCUS.map((o) => {
          const actif = focus === o.v;
          return (
            <button key={o.v} type="button" role="radio" aria-checked={actif} onClick={() => definirFocus(o.v)}
              style={{ height: 30, padding: "0 12px", borderRadius: 8, border: "none", cursor: "pointer", fontSize: 12.5, fontWeight: 800, display: "inline-flex", alignItems: "center", gap: 6,
                       background: actif ? "#fff" : "transparent", color: actif ? FT.navy : "#fff" }}>
              {o.icon}{o.label}
            </button>
          );
        })}
      </div>
      {actu.modal}
      <button type="button" onClick={() => actu.lancer(onActualiser)}
        style={{ height: 36, padding: "0 15px", borderRadius: 10, fontSize: 13, fontWeight: 800, cursor: "pointer", border: "1px solid rgba(255,255,255,.45)", background: "transparent", color: "#fff" }}>
        {actualisation ? "Actualisation…" : "Actualiser"}
      </button>
      {sources.length > 0 && <Sources sources={sources} />}
    </header>
  );
}

// ── Fraîcheur des sources (dans l'en-tête) ──────────────────────────────────────────────────────────────────────────────
const ETAT: Record<SourceFraicheur["etat"], string> = { A_JOUR: "à jour", EN_RETARD: "en retard", JAMAIS: "aucune donnée" };

function quand(s: SourceFraicheur) {
  return s.periode ? moisFr(s.periode) : s.derniere_date ? dateFr(s.derniere_date) : null;
}

/** Une ligne : combien de sources sont à jour, puis seulement celles qui posent problème. Le détail de chaque source
 * (dernière donnée, planification) est au survol. */
function Sources({ sources }: { sources: SourceFraicheur[] }) {
  const ok = sources.filter((s) => s.etat === "A_JOUR");
  const ko = sources.filter((s) => s.etat !== "A_JOUR");
  const detail = sources.map((s) => `${s.etat === "A_JOUR" ? "✓" : "!"} ${s.libelle} — ${ETAT[s.etat]}${quand(s) ? ` · ${quand(s)}` : ""}${s.detail ? ` · ${s.detail}` : ""}`).join("\n");
  const pastille: CSSProperties = { display: "inline-flex", alignItems: "center", gap: 6, padding: "3px 10px", borderRadius: 999, fontSize: 12, whiteSpace: "nowrap" };
  return (
    <div aria-label="Fraîcheur des sources" style={{ flexBasis: "100%", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, paddingTop: 10, borderTop: "1px solid rgba(255,255,255,.18)" }}>
      <span title={detail} style={{ ...pastille, background: "rgba(255,255,255,.14)", color: "#fff", cursor: "help" }}>
        <span aria-hidden style={{ width: 7, height: 7, borderRadius: 999, background: ko.length ? "#FBBF24" : "#34D399" }} />
        <b>{ok.length}/{sources.length} sources à jour</b>
      </span>
      {ko.map((s) => (
        <span key={s.cle} title={`${s.libelle} — ${ETAT[s.etat]}${s.derniere_date ? ` · dernière donnée le ${dateFr(s.derniere_date)}` : ""}${s.detail ? ` · ${s.detail}` : ""}`}
          style={{ ...pastille, background: "rgba(251,191,36,.18)", color: "#FDE68A" }}>
          <b style={{ color: "#fff" }}>{s.libelle}</b>{ETAT[s.etat]}{quand(s) ? ` · ${quand(s)}` : ""}
        </span>
      ))}
      {ko.length === 0 && <span style={{ fontSize: 12, color: FT.textOnDarkSub }}>Toutes les données sont à jour.</span>}
    </div>
  );
}

// ── Indicateurs ─────────────────────────────────────────────────────────────────────────────────────────────────────────
function Kpi({ titre, valeur, sous, ton, nd, lien }: { titre: string; valeur?: string; sous?: ReactNode; ton?: string; nd?: string; lien?: string }) {
  const corps = (
    <div style={{ ...carte, padding: "20px 22px", height: "100%", boxSizing: "border-box" }}>
      <div style={{ fontSize: 12, fontWeight: 800, color: FT.textSub, letterSpacing: ".04em", textTransform: "uppercase" }}>{titre}</div>
      {nd ? (
        <>
          <div style={{ fontSize: 22, fontWeight: 800, color: FT.textSub, margin: "10px 0 4px" }}>non disponible</div>
          <div style={{ fontSize: 12.5, color: FT.textMid, lineHeight: 1.45 }}>{nd}</div>
        </>
      ) : (
        <>
          <div style={{ fontSize: 34, fontWeight: 800, color: valeur?.startsWith("n.d.") ? FT.textSub : ton ?? FT.text, margin: "8px 0 4px", fontVariantNumeric: "tabular-nums" }}>{valeur}</div>
          {sous && <div style={{ fontSize: 13, color: FT.textMid, lineHeight: 1.45 }}>{sous}</div>}
          {lien && <div style={{ marginTop: 10, fontSize: 12.5, fontWeight: 800, color: FT.navy }}>Ouvrir →</div>}
        </>
      )}
    </div>
  );
  return lien && !nd ? <Link to={lien} style={{ display: "block", height: "100%", textDecoration: "none", color: "inherit" }}>{corps}</Link> : corps;
}

function Indicateurs({ d, focus }: { d: Accueil; focus: Focus }) {
  const grid = focus !== "FUEL", fuel = focus !== "GRID";
  const m = d.marge, c = d.certification, cf = d.cout_carburant, r = d.recupere;
  // Colonnes régulières : 8 cartes (Tout) = 2 lignes de 4 ; 5 (GRID) = 1 ligne ; 3 (Fuel) = 1 ligne. 2 colonnes sur écran moyen.
  const n = (grid ? (estNd(m) ? 4 : 5) : 0) + (fuel ? 3 : 0);
  const cols = n <= 5 ? n : 4;
  return (
    <div className="esco-kpis" style={{ display: "grid", gap: 14, gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, alignItems: "stretch" }}>
      {grid && (estNd(m)
        ? <Kpi titre="Marge ESCO nette (GRID)" nd={m.raison} />
        : <Kpi titre={`Marge ESCO nette · ${moisFr(m.periode)}`} valeur={`${fcfa(m.marge_grid)} F`} ton={(m.marge_grid ?? 0) < 0 ? FT.red : FT.green}
            lien="/modules/dashboard-marge"
            sous={<>Redevance {fcfa(m.redevance_grid)} − Sénélec HT {fcfa(m.cout_grid_ht)}<br />GRID seul : carburant et O&amp;M non disponibles</>} />)}
      {grid && !estNd(m) && (
        <Kpi titre="Sites en marge négative" valeur={nf0.format(m.nb_sites_nok)} ton={m.nb_sites_nok ? FT.red : undefined} lien="/modules/dashboard-marge"
          sous={<>sur {nf0.format(m.nb_sites)} sites évalués · perte {fcfa(m.perte_sites_nok == null ? null : Math.abs(m.perte_sites_nok))} F{m.nb_nok_critiques ? ` · ${m.nb_nok_critiques} critiques (≥ 6 mois)` : ""}</>} />
      )}
      {grid && (
        <Kpi titre="FCFA en jeu" valeur={`${fcfa(d.en_jeu.montant)} F`} ton={d.en_jeu.montant ? FT.orange : undefined}
          sous={<>{nf0.format(d.en_jeu.nb)} ticket{d.en_jeu.nb > 1 ? "s" : ""} ouvert{d.en_jeu.nb > 1 ? "s" : ""}{d.en_jeu.nb_en_retard ? <> · <b style={{ color: FT.red }}>{d.en_jeu.nb_en_retard} en retard</b></> : ""}</>} />
      )}
      {grid && (estNd(r)
        ? <Kpi titre="Récupéré / économisé" nd={r.raison} />
        : <Kpi titre={`Récupéré / économisé ${r.annee}`} valeur={`${fcfa(r.montant)} F`} ton={FT.green} sous={`${r.nb_tickets} ticket${r.nb_tickets > 1 ? "s" : ""} clos avec gain validé`} />)}
      {grid && (estNd(c)
        ? <Kpi titre="Certifié par mesure" nd={c.raison} />
        : <Kpi titre="Certifié par mesure" valeur={`${nf1.format(c.taux_mesure)} %`} lien="/certification"
            sous={<>{nf0.format(c.nb_factures)} factures, campagne du {dateFr(c.date)} · FMS ou ACM ; historique : {nf1.format(c.taux_historique)} %</>} />)}
      {fuel && (estNd(cf)
        ? <Kpi titre="Coût carburant estimé" nd={cf.raison} />
        : <Kpi titre={`Coût carburant estimé · ${moisFr(cf.periode)}`} valeur={`${fcfa(cf.montant_estime)} F`} lien="/modules/suivi-carburant/consommations"
            sous={<>{nf0.format(cf.litres_mesures)} L mesurés sur {nf0.format(cf.nb_sites)} sites × {nf0.format(cf.prix_litre)} F/L · indicatif, non soustrait de la marge</>} />)}
      {fuel && <Kpi titre="Marge carburant" nd={estNd(m) ? "Pas de redevance carburant en FCFA dans la plateforme." : m.carburant.raison} />}
      {fuel && <Kpi titre="Coût O&M" nd={estNd(m) ? "Aucun coût O&M enregistré." : m.om.raison} />}
    </div>
  );
}

// ── Tableau des tickets ─────────────────────────────────────────────────────────────────────────────────────────────────
const STATUT_TON: Record<string, { fond: string; texte: string }> = {
  OUVERT: { fond: FT.blueL, texte: FT.blue }, EN_COURS: { fond: FT.violetL, texte: FT.violet }, CLOS: { fond: FT.slateL, texte: FT.textMid },
};

function TableTickets({ lignes, onOuvrir, vide }: { lignes: Ticket[]; onOuvrir: (id: number) => void; vide: string }) {
  return (
    <div style={{ overflowX: "auto", border: `1px solid ${FT.border}`, borderRadius: 10 }}>
      <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 820 }}>
        <thead>
          <tr>
            <th style={{ ...thCompact, textAlign: "left" }}>Site</th>
            <th style={{ ...thCompact, textAlign: "left" }}>Problème détecté</th>
            <th style={thCompact}>FCFA en jeu</th>
            <th style={thCompact}>Responsable</th>
            <th style={thCompact}>Échéance</th>
            <th style={thCompact}>Statut</th>
          </tr>
        </thead>
        <tbody>
          {lignes.length === 0 && <tr><td colSpan={6} style={{ ...tdCompact, padding: "22px 10px", color: FT.textMid }}>{vide}</td></tr>}
          {lignes.map((t, i) => {
            const s = STATUT_TON[t.statut] ?? STATUT_TON.CLOS;
            return (
              <tr key={t.id} tabIndex={0} onClick={() => onOuvrir(t.id)} onKeyDown={(e) => e.key === "Enter" && onOuvrir(t.id)}
                style={{ cursor: "pointer", background: i % 2 ? FT.cardAlt : "#fff" }}
                onMouseEnter={(e) => { e.currentTarget.style.background = FT.blueL; }} onMouseLeave={(e) => { e.currentTarget.style.background = i % 2 ? FT.cardAlt : "#fff"; }}>
                <td style={{ ...tdCompact, textAlign: "left", whiteSpace: "nowrap" }}>
                  <b style={{ color: FT.navy }}>{t.site_code}</b><div style={{ fontSize: 11, color: FT.textSub }}>{t.site_nom}</div>
                </td>
                <td style={{ ...tdCompact, textAlign: "left" }}>
                  <div style={{ maxWidth: 560 }}>{t.probleme}</div>
                  <div style={{ fontSize: 11, color: FT.textSub }}>{t.reference} · {t.source_libelle}</div>
                </td>
                <td style={{ ...tdCompact, fontWeight: 800, whiteSpace: "nowrap" }} title={t.montant_libelle}>{fcfaPlein(t.montant_en_jeu)}</td>
                <td style={tdCompact}>{t.responsable_role_libelle}<div style={{ fontSize: 11, color: FT.textSub }}>{t.responsable?.nom ?? "non affecté"}</div></td>
                <td style={{ ...tdCompact, whiteSpace: "nowrap", color: t.en_retard ? FT.red : FT.text, fontWeight: t.en_retard ? 800 : 400 }}>
                  {dateFr(t.echeance)}{t.en_retard && <div style={{ fontSize: 11 }}>dépassée</div>}
                </td>
                <td style={tdCompact}>
                  <span style={{ display: "inline-block", padding: "3px 10px", borderRadius: 999, fontSize: 11, fontWeight: 800, background: s.fond, color: s.texte, whiteSpace: "nowrap" }}>{t.statut_libelle}</span>
                  {t.cloture_libelle && <div style={{ fontSize: 11, color: FT.textSub, marginTop: 2 }}>{t.cloture_libelle}</div>}
                  {t.gain_valide != null && <div style={{ fontSize: 11, color: FT.green, fontWeight: 700 }}>gain {fcfaPlein(t.gain_valide)}</div>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ── Leviers ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
function Leviers({ leviers }: { leviers: Levier[] }) {
  return (
    <section style={carte}>
      <Titre sous="Montants déjà calculés par les modules ; cliquer pour ouvrir l'écran.">Leviers identifiés</Titre>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
        {leviers.map((l) => (
          <li key={l.cle}>
            <Link to={l.lien ?? "#"} style={{ display: "block", textDecoration: "none", color: "inherit", padding: "11px 12px", borderRadius: 12, background: FT.cardAlt, border: `1px solid ${FT.border}` }}>
              <div style={{ fontSize: 13, fontWeight: 800, color: FT.text }}>{l.libelle}</div>
              {l.disponible ? (
                <div style={{ fontSize: 12.5, color: FT.textMid, marginTop: 2 }}>
                  <b style={{ fontSize: 18, color: FT.navy }}>{fcfa(l.montant)} F</b>{l.nb_sites != null && <> · {nf0.format(l.nb_sites)} sites</>}
                  {l.unite && <div style={{ fontSize: 11.5, color: FT.textSub }}>{l.unite}</div>}
                </div>
              ) : (
                <div style={{ fontSize: 12.5, color: FT.textSub, marginTop: 2 }}>non disponible<div style={{ fontSize: 11.5 }}>{l.raison}</div></div>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ── Tous les tickets ────────────────────────────────────────────────────────────────────────────────────────────────────
const FILTRES0: FiltresTickets = { statut: "ouverts", source: "", role: "", q: "", mes_tickets: false, tri: "montant" };
const STATUTS = [["ouverts", "Ouverts et en cours"], ["OUVERT", "Ouverts"], ["EN_COURS", "En cours"], ["CLOS", "Clos"], ["tous", "Tous"]] as const;
const champ: CSSProperties = { height: 32, borderRadius: 8, border: `1px solid ${FT.border}`, background: "#fff", padding: "0 9px", fontSize: 12.5, color: FT.text };
const etiquette: CSSProperties = { display: "flex", flexDirection: "column", gap: 4, fontSize: 11.5, fontWeight: 700, color: FT.textMid };

function TousLesTickets({ onOuvrir }: { onOuvrir: (id: number) => void }) {
  const [f, setF] = useState(FILTRES0);
  const [page, setPage] = useState(1);
  const [taille, setTaille] = useState(25);
  const q = useQuery({ queryKey: ["esco", "tickets", f, page, taille], queryFn: () => fetchTickets(f, page, taille), placeholderData: keepPreviousData });
  const maj = (p: Partial<FiltresTickets>) => { setF((x) => ({ ...x, ...p })); setPage(1); };
  return (
    <section style={carte}>
      <Titre sous={q.data ? `${nf0.format(q.data.count)} tickets${q.isFetching ? " · mise à jour…" : ""}` : undefined}>Tous les tickets</Titre>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 12, flexWrap: "wrap", padding: "10px 12px", borderRadius: 10, background: FT.slateL, marginBottom: 12 }}>
        <div style={etiquette}>Statut
          <div role="group" aria-label="Statut" style={{ display: "inline-flex", border: `1px solid ${FT.border}`, borderRadius: 8, overflow: "hidden", background: "#fff" }}>
            {STATUTS.map(([v, l]) => (
              <button key={v} type="button" aria-pressed={f.statut === v} onClick={() => maj({ statut: v })}
                style={{ height: 32, padding: "0 11px", border: "none", cursor: "pointer", fontSize: 12, fontWeight: 700,
                         background: f.statut === v ? FT.navy : "transparent", color: f.statut === v ? "#fff" : FT.textMid }}>{l}</button>
            ))}
          </div>
        </div>
        <label style={etiquette}>Source
          <select aria-label="Source" value={f.source} onChange={(e) => maj({ source: e.target.value })} style={champ}>
            <option value="">Toutes</option>
            {q.data?.sources.map((s) => <option key={s.valeur} value={s.valeur}>{s.libelle}</option>)}
          </select>
        </label>
        <label style={etiquette}>Rôle responsable
          <select aria-label="Rôle responsable" value={f.role} onChange={(e) => maj({ role: e.target.value })} style={champ}>
            <option value="">Tous</option>
            {q.data?.roles.map((r) => <option key={r.valeur} value={r.valeur}>{r.libelle}</option>)}
          </select>
        </label>
        <label style={etiquette}>Trier par
          <select aria-label="Tri" value={f.tri} onChange={(e) => maj({ tri: e.target.value })} style={champ}>
            <option value="montant">FCFA en jeu</option><option value="echeance">Échéance</option><option value="recent">Plus récents</option>
          </select>
        </label>
        <label style={{ ...etiquette, flex: "1 1 200px" }}>Rechercher
          <span style={{ position: "relative", display: "flex" }}>
            <Search size={14} style={{ position: "absolute", left: 9, top: 9, color: FT.textSub }} />
            <input aria-label="Rechercher" value={f.q} onChange={(e) => maj({ q: e.target.value })} placeholder="Site, référence, problème…" style={{ ...champ, paddingLeft: 28, width: "100%" }} />
          </span>
        </label>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 6, height: 32, fontSize: 12.5, fontWeight: 700, color: FT.textMid }}>
          <input type="checkbox" checked={f.mes_tickets} onChange={(e) => maj({ mes_tickets: e.target.checked })} />Mes tickets
        </label>
      </div>
      {q.isError ? (
        <div role="alert" style={{ padding: "10px 14px", borderRadius: 10, background: FT.redL, color: FT.red, fontSize: 12.5 }}>Impossible de charger les tickets.</div>
      ) : !q.data ? <Skeleton h={240} /> : (
        <>
          <div style={{ opacity: q.isFetching ? 0.6 : 1 }}>
            <TableTickets lignes={q.data.results} onOuvrir={onOuvrir} vide="Aucun ticket ne correspond à ces filtres." />
          </div>
          {q.data.count > 0 && (
            <Pager page={q.data.page} totalPages={q.data.pages} hasPrev={q.data.page > 1} hasNext={q.data.page < q.data.pages}
              onPrev={() => setPage((p) => p - 1)} onNext={() => setPage((p) => p + 1)}
              pageSize={taille} onPageSizeChange={(n) => { setTaille(n); setPage(1); }} pageSizeOptions={[25, 50, 100]} />
          )}
        </>
      )}
    </section>
  );
}

// ── Page ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export default function PilotageEscoPage() {
  const focus = useFocus();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["esco", "accueil"], queryFn: fetchAccueil, refetchInterval: 5 * 60_000 });
  const [ouvert, setOuvert] = useState<number | null>(null);
  const d = q.data;
  // Entrée de menu « Anomalies & tickets » (/pilotage-esco#tickets) : on descend jusqu'à la liste des tickets.
  const { hash } = useLocation();
  const refTickets = useRef<HTMLDivElement>(null);
  useEffect(() => { if (hash === "#tickets" && d) refTickets.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }, [hash, d]);
  const sources = d?.fraicheur.sources.filter((s) => focus === "TOUT"
    || (focus === "FUEL" ? s.cle.startsWith("fuel_") || s.cle === "closing_carburant" : !s.cle.startsWith("fuel_") && s.cle !== "closing_carburant")) ?? [];

  return (
    <div className="fuelbook" style={{ maxWidth: 1600, margin: "0 auto", display: "flex", flexDirection: "column", gap: 16 }}>
      <style>{GLOBAL_STYLES}</style>
      <Entete focus={focus} maj={d ? `données du ${new Date(d.genere_le).toLocaleString("fr-FR")}` : undefined}
        sources={sources} onActualiser={() => qc.invalidateQueries({ queryKey: ["esco"] })} actualisation={q.isFetching} />

      {q.isError && (
        <div role="alert" style={{ padding: "12px 16px", borderRadius: 10, background: FT.redL, color: FT.red, fontSize: 13, border: "1px solid rgba(220,38,38,.22)" }}>
          Impossible de charger le pilotage. Réessayez dans un instant.
        </div>
      )}
      {q.isLoading && (
        <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
          {[0, 1, 2, 3, 4].map((k) => <Skeleton key={k} h={130} />)}
        </div>
      )}

      {d && (
        <div className="ft-fade" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Indicateurs d={d} focus={focus} />

          {focus === "FUEL" ? (
            <section style={{ ...carte, borderStyle: "dashed", fontSize: 13, color: FT.textMid, lineHeight: 1.5 }}>
              <b style={{ color: FT.text }}>Tickets carburant :</b> le moteur de tickets démarre en MVP0 sur deux sources GRID
              (marge négative et certification). Les anomalies carburant (bilan, commandes, validation conso) le rejoindront en MVP1.
            </section>
          ) : (
            <div style={{ display: "grid", gap: 16, gridTemplateColumns: "minmax(0, 1fr) minmax(280px, 340px)", alignItems: "start" }} className="esco-deux-colonnes">
              <section style={carte}>
                <Titre sous={d.en_jeu.note}>Argent en jeu — actions prioritaires</Titre>
                <TableTickets lignes={d.actions} onOuvrir={setOuvert} vide="Aucun ticket ouvert. Les tickets sont créés chaque nuit après le recalcul de la marge." />
              </section>
              <Leviers leviers={d.leviers} />
            </div>
          )}
          {(focus !== "FUEL" || hash === "#tickets") && <div id="tickets" ref={refTickets} style={{ scrollMarginTop: 12 }}><TousLesTickets onOuvrir={setOuvert} /></div>}
        </div>
      )}
      <style>{"@media (max-width: 1100px) { .esco-deux-colonnes { grid-template-columns: 1fr !important; } .esco-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; } }"
        + "@media (max-width: 640px) { .esco-kpis { grid-template-columns: 1fr !important; } }"}</style>
      <TicketDialog id={ouvert} onClose={() => setOuvert(null)} />
    </div>
  );
}
