// Accueil « Pilotage ESCO » (MVP0, retours CG du 21/12/2026) : agrège les chiffres déjà calculés par la plateforme,
// sans nouveau calcul. Un bloc sans source s'affiche « non disponible » avec sa raison. La bascule GRID / Fuel de
// l'en-tête filtre les blocs.
// 30/12/2026 : « Anomalies & tickets » (/pilotage-esco#tickets) est un écran à part, sans le pilotage au-dessus. Le pilotage suit la
// maquette ESCO : fraîcheur des sources, 5 indicateurs, 6 actions prioritaires, leviers, qualité des données ; aucun ticket ne s'y traite.
// 22/12/2026 : même design que le module Fuel (en-tête dégradé, KPI, tableaux à en-tête bleu marine, bande de filtres).
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { keepPreviousData, useIsFetching, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fuel, Layers, Search, Zap } from "lucide-react";
import { definirFocus, useFocus, type Focus } from "@/layouts/focus";
import { FT } from "@/features/fuel-tracking/theme";
import { GLOBAL_STYLES, Pager, Skeleton } from "@/features/fuel-tracking/ui";
import { tdCompact, thCompact } from "@/features/fuel-tracking/sheets/SuivisConsoVues";
import { fetchAccueil, fetchSyntheseTickets, fetchTickets, type Accueil, type FiltresTickets, type Levier, type NonDispo, type SourceFraicheur, type Ticket } from "./api";
import TicketDialog from "./TicketDialog";
import { QualiteDonnees } from "./PanneauxGrid";
import { TableauColonnes } from "./TableauColonnes";
import { OuvrirTicket } from "./OuvrirTicket";
import { btnEntete, btnEntetePlein, champEntete, EnTetePage } from "@/components/EnTetePage";
import { telechargerExcel } from "@/features/fuel-tracking/exportExcel";
import { KpiRow } from "@/features/pilotage-grid/PgUi";
import { useActualisation } from "@/components/ActualisationModal";
import { CarteKpi } from "../../components/CarteKpi";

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
const MOIS_LONGS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const moisLong = (p: string | null | undefined) => (p ? `${MOIS_LONGS[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}` : "");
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

function Entete({ focus, maj, sites, onActualiser, actualisation, periodes, periode, onPeriode, onExporter }: {
  focus: Focus; maj?: string; sites?: number | null; onActualiser: () => void; actualisation: boolean;
  periodes: string[]; periode?: string; onPeriode: (p: string) => void; onExporter?: () => void;
}) {
  const actu = useActualisation();
  return (
    <header style={{ background: FT.headerGrad, color: FT.textOnDark, borderRadius: FT.radius, padding: "16px 20px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
      <div style={{ flex: "1 1 320px" }}>
        <h1 style={{ margin: 0, fontSize: 19, fontWeight: 800, letterSpacing: "-.01em", color: "#fff" }}>ESCO SN · Pilotage ESCO</h1>
        <div style={{ fontSize: 12.5, color: FT.textOnDarkSub, marginTop: 4 }}>
          {[sites != null && `Périmètre : ${nf0.format(sites)} sites du référentiel unique`, moisLong(periode ?? periodes[0])].filter(Boolean).join(" · ") || "Marge, argent en jeu et leviers"}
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
      {periodes.length > 0 && (
        <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12.5, fontWeight: 700, color: FT.textOnDarkSub }}>Période
          <select aria-label="Mois de la marge" title="Mois de la marge et du coût carburant ; l'argent en jeu et la certification restent à aujourd'hui"
            value={periode ?? periodes[0]} onChange={(e) => onPeriode(e.target.value)} style={champEntete}>
            {periode && !periodes.includes(periode) && <option value={periode}>{moisLong(periode)}</option>}
            {periodes.map((p) => <option key={p} value={p}>{moisLong(p)}</option>)}
          </select>
        </label>
      )}
      {actu.modal}
      <button type="button" onClick={onExporter} disabled={!onExporter}
        style={{ height: 36, padding: "0 15px", borderRadius: 10, fontSize: 13, fontWeight: 800, cursor: "pointer", border: "1px solid rgba(255,255,255,.45)", background: "transparent", color: "#fff" }}>Exporter</button>
      <button type="button" onClick={() => actu.lancer(onActualiser)} title={maj}
        style={{ height: 36, padding: "0 15px", borderRadius: 10, fontSize: 13, fontWeight: 800, cursor: "pointer", border: "1px solid rgba(255,255,255,.45)", background: "transparent", color: "#fff" }}>
        {actualisation ? "Actualisation…" : "Actualiser"}
      </button>
    </header>
  );
}

// ── Fraîcheur des sources : une pastille par source, comme la maquette (vert à jour, orange en retard, rouge sans donnée) ──
const ETAT: Record<SourceFraicheur["etat"], { libelle: string; fond: string; texte: string }> = {
  A_JOUR: { libelle: "à jour", fond: FT.greenL, texte: FT.green }, EN_RETARD: { libelle: "retard", fond: FT.orangeL, texte: FT.orange }, JAMAIS: { libelle: "aucune donnée", fond: FT.redL, texte: FT.red },
};
const quand = (s: SourceFraicheur) => (s.periode ? moisFr(s.periode)
  : s.derniere_date ? new Date(s.derniere_date).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }) : null);

function Sources({ sources }: { sources: SourceFraicheur[] }) {
  return (
    <section aria-label="Fraîcheur des sources" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, fontSize: 12 }}>
      <span style={{ fontWeight: 700, color: FT.textMid, marginRight: 2 }}>Fraîcheur des sources</span>
      {sources.map((s) => {
        const e = ETAT[s.etat];
        return (
          <span key={s.cle} title={[s.libelle, e.libelle, s.detail].filter(Boolean).join(" — ")}
            style={{ padding: "4px 10px", borderRadius: 999, background: e.fond, color: e.texte, fontWeight: 600 }}>
            {s.libelle.replace(/\s*\(.*\)$/, "")} · {s.etat === "JAMAIS" ? e.libelle : quand(s)}{s.etat === "EN_RETARD" ? " (retard)" : ""}
          </span>
        );
      })}
    </section>
  );
}

// ── Indicateurs ─────────────────────────────────────────────────────────────────────────────────────────────────────────
function Kpi({ titre, valeur, sous, ton, nd, lien }: { titre: string; valeur?: string; sous?: ReactNode; ton?: string; nd?: string; lien?: string }) {
  const corps = <CarteKpi label={titre} valeur={nd ? "non disponible" : valeur} ton={ton} sous={nd ?? sous} />;
  return lien && !nd ? <Link to={lien} title="Ouvrir le détail" style={{ display: "grid", height: "100%", textDecoration: "none", color: "inherit" }}>{corps}</Link> : corps;
}

/** Les 5 indicateurs de la maquette ; la bascule Fuel les remplace par ceux du carburant. */
function Indicateurs({ d, focus }: { d: Accueil; focus: Focus }) {
  const m = d.marge, c = d.certification, cf = d.cout_carburant, r = d.recupere;
  const fuel = focus === "FUEL";
  return (
    <section aria-label="Indicateurs clés" className="esco-kpis" style={{ display: "grid", gap: 14, gridTemplateColumns: `repeat(${fuel ? 3 : 5}, minmax(0, 1fr))`, alignItems: "stretch" }}>
      {fuel ? (
        <>
          {estNd(cf)
            ? <Kpi titre="Coût carburant estimé" nd={cf.raison} />
            : <Kpi titre={`Coût carburant estimé · ${moisFr(cf.periode)}`} valeur={`${fcfa(cf.montant_estime)} F`} lien="/modules/suivi-carburant/consommations"
                sous={<>{nf0.format(cf.litres_mesures)} L mesurés sur {nf0.format(cf.nb_sites)} sites × {nf0.format(cf.prix_litre)} F/L · indicatif, non soustrait de la marge</>} />}
          <Kpi titre="Marge carburant" nd={estNd(m) ? "Pas de redevance carburant en FCFA dans la plateforme." : m.carburant.raison} />
          <Kpi titre="Coût O&M" nd={estNd(m) ? "Aucun coût O&M enregistré." : m.om.raison} />
        </>
      ) : (
        <>
          {estNd(m)
            ? <Kpi titre="Marge ESCO nette" nd={m.raison} />
            : <Kpi titre="Marge ESCO nette" valeur={`${fcfa(m.marge_grid)} F`} ton={(m.marge_grid ?? 0) < 0 ? FT.red : undefined} lien="/modules/dashboard-marge"
                sous={<>Redevance {fcfa(m.redevance_grid)} − Sénélec HT {fcfa(m.cout_grid_ht)} · GRID seul, carburant et O&amp;M non disponibles{m.nb_load_provisoire ? ` · provisoire : load du mois pas encore importé pour ${nf0.format(m.nb_load_provisoire)} sites` : ""}</>} />}
          {estNd(m)
            ? <Kpi titre="Sites en marge négative" nd={m.raison} />
            : <Kpi titre="Sites en marge négative" valeur={nf0.format(m.nb_sites_nok)} ton={m.nb_sites_nok ? FT.red : undefined} lien="/modules/dashboard-marge"
                sous={`${m.nb_sites ? `${nf1.format((100 * m.nb_sites_nok) / m.nb_sites)} % des ${nf0.format(m.nb_sites)} sites facturés` : "aucun site facturé"} · perte ${fcfa(m.perte_sites_nok == null ? null : Math.abs(m.perte_sites_nok))} F`} />}
          <Kpi titre="FCFA en jeu (ouvert)" valeur={d.en_jeu.montant == null ? "n.d." : `${fcfa(d.en_jeu.montant)} F`} sous="Non parvenues + anomalies ouvertes" />
          {estNd(r)
            ? <Kpi titre="Récupéré / économisé" nd={r.raison} />
            : <Kpi titre={`Récupéré / économisé ${r.annee}`} valeur={r.montant == null ? "n.d." : `${fcfa(r.montant)} F`} ton={FT.green} sous="Gains validés à la clôture" />}
          {estNd(c)
            ? <Kpi titre="Certifié par mesure" nd={c.raison} />
            : <Kpi titre="Certifié par mesure" valeur={`${nf1.format(c.taux_mesure)} %`} lien="/certification"
                sous={`Cible 80 % · hors « certifié Sénélec » · campagne du ${dateFr(c.date)}`} />}
        </>
      )}
    </section>
  );
}

// ── Argent en jeu : les 6 premières actions (maquette). Lecture seule, le traitement se fait dans « Anomalies & tickets » ──
const NB_ACTIONS = 6;
const actionsVisibles = (l: Ticket[], focus: Focus) => (focus === "GRID" ? l.filter((t) => !t.source.startsWith("FUEL_")) : l).slice(0, NB_ACTIONS);
const statutAction = (t: Ticket) => (t.reclame ? { l: "Réclamé", fond: FT.orangeL, texte: FT.orange }
  : t.statut === "EN_COURS" ? { l: "En cours", fond: FT.violetL, texte: FT.violet } : { l: "À qualifier", fond: FT.slateL, texte: FT.textMid });

function ActionsPrioritaires({ lignes, type }: { lignes: Ticket[]; type?: string }) {
  const connus = lignes.filter((t) => t.montant_en_jeu != null);
  const g: CSSProperties = { ...tdCompact, textAlign: "left" };
  return (
    <section style={carte}>
      <Titre action={<Link to={lienTickets(type)} style={{ fontSize: 12.5, fontWeight: 800, color: FT.blue, textDecoration: "none", whiteSpace: "nowrap" }}>Voir tous les tickets →</Link>}>
        Argent en jeu — actions prioritaires</Titre>
      <div style={{ overflowX: "auto", border: `1px solid ${FT.border}`, borderRadius: 10 }}>
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 720 }}>
          <thead><tr>
            {["Site", "Problème détecté"].map((x) => <th key={x} style={{ ...thCompact, textAlign: "left" }}>{x}</th>)}
            <th style={{ ...thCompact, textAlign: "right" }}>FCFA en jeu</th>
            {["Responsable", "Échéance", "Statut"].map((x) => <th key={x} style={{ ...thCompact, textAlign: "left" }}>{x}</th>)}
          </tr></thead>
          <tbody>
            {!lignes.length && <tr><td colSpan={6} style={{ ...g, padding: "22px 10px", color: FT.textMid }}>Aucune action prioritaire en ce moment.</td></tr>}
            {lignes.map((t, i) => {
              const s = statutAction(t);
              return (
                <tr key={t.id} style={{ background: i % 2 ? FT.cardAlt : "#fff" }}>
                  <td style={g}>
                    <Link to={`/pilotage-grid/fiche-site?site=${encodeURIComponent(t.site_code)}`} title="Ouvrir la fiche site 360" style={{ fontWeight: 800, color: FT.navy, textDecoration: "none" }}>{t.site_code} {t.site_nom}</Link>
                    {t.region && <div style={{ fontSize: 11, color: FT.textSub }}>{t.region}</div>}
                  </td>
                  <td style={g}>{t.probleme}</td>
                  <td style={{ ...tdCompact, textAlign: "right", fontWeight: 800, whiteSpace: "nowrap" }} title={t.montant_libelle}>
                    {t.montant_en_jeu == null && t.source === "FUEL_RUPTURE" ? "Risque coupure" : fcfaPlein(t.montant_en_jeu)}</td>
                  <td style={g}>{t.responsable_role_libelle}</td>
                  <td style={{ ...g, whiteSpace: "nowrap", ...(t.en_retard ? { color: FT.red, fontWeight: 800 } : {}) }} title={t.en_retard ? "Échéance dépassée" : undefined}>{dateFr(t.echeance)}</td>
                  <td style={g}><span style={{ display: "inline-block", padding: "3px 10px", borderRadius: 999, fontSize: 11, fontWeight: 800, background: s.fond, color: s.texte, whiteSpace: "nowrap" }}>{s.l}</span></td>
                </tr>
              );
            })}
          </tbody>
          {lignes.length > 0 && <tfoot><tr>
            <td colSpan={2} style={{ ...g, fontWeight: 800, borderTop: `2px solid ${FT.border}` }}>Total top {lignes.length}</td>
            <td style={{ ...tdCompact, textAlign: "right", fontWeight: 800, whiteSpace: "nowrap", borderTop: `2px solid ${FT.border}` }}>{connus.length ? fcfaPlein(connus.reduce((a, t) => a + t.montant_en_jeu!, 0)) : "n.d."}</td>
            <td colSpan={3} style={{ ...g, fontSize: 11.5, color: FT.textSub, borderTop: `2px solid ${FT.border}` }}>{connus.length < lignes.length ? `${lignes.length - connus.length} sans montant` : ""}</td>
          </tr></tfoot>}
        </table>
      </div>
    </section>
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
      <Titre>Leviers identifiés</Titre>
      <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {leviers.map((l, i) => (
          <li key={l.cle} style={{ borderTop: i ? `1px solid ${FT.border}` : undefined }}>
            <Link to={l.lien ?? "#"} title="Ouvrir le détail" style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "11px 0", textDecoration: "none", color: "inherit" }}>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 13, fontWeight: 700, color: FT.text }}>{l.libelle}</span>
                <span style={{ fontSize: 11.5, color: FT.textSub }}>{l.disponible ? [l.nb_sites != null && `${nf0.format(l.nb_sites)} sites`, l.unite].filter(Boolean).join(" · ") : l.raison}</span>
              </span>
              <b style={{ fontSize: l.disponible ? 15 : 12, color: l.disponible ? FT.navy : FT.textSub, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{l.disponible ? `${fcfa(l.montant)} F` : "non disponible"}</b>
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

function TousLesTickets({ onOuvrir, famille }: { onOuvrir: (id: number) => void; famille?: string }) {
  const [f, setF] = useState<FiltresTickets>({ ...FILTRES0, famille: famille ?? "" });
  const [vue, setVue] = useState<"COLONNES" | "LISTE">("COLONNES");
  const [page, setPage] = useState(1);
  const [taille, setTaille] = useState(25);
  const q = useQuery({ queryKey: ["esco", "tickets", f, page, taille], queryFn: () => fetchTickets(f, page, taille), placeholderData: keepPreviousData });
  const s = useQuery({ queryKey: ["esco", "tickets", "synthese", f], queryFn: () => fetchSyntheseTickets(f), placeholderData: keepPreviousData });
  const maj = (p: Partial<FiltresTickets>) => { setF((x) => ({ ...x, ...p })); setPage(1); };
  return (
    <section style={carte}>
      <Titre sous={vue === "LISTE" && q.data ? `${nf0.format(q.data.count)} tickets${q.isFetching ? " · mise à jour…" : ""}` : undefined}
        action={(
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <div role="group" aria-label="Affichage" style={{ display: "inline-flex", border: `1px solid ${FT.border}`, borderRadius: 8, overflow: "hidden" }}>
              {([["COLONNES", "Colonnes"], ["LISTE", "Liste"]] as const).map(([v, l]) => (
                <button key={v} type="button" aria-pressed={vue === v} onClick={() => setVue(v)}
                  style={{ height: 32, padding: "0 12px", border: "none", cursor: "pointer", fontSize: 12, fontWeight: 700, background: vue === v ? FT.navy : "#fff", color: vue === v ? "#fff" : FT.textMid }}>{l}</button>
              ))}
            </div>
          </div>
        )}>Tous les tickets</Titre>
      {s.data && (
        <div style={{ marginBottom: 12 }}>
          <KpiRow items={[
            ["Tickets ouverts", nf0.format(s.data.nb_ouverts), `${nf0.format(s.data.nb_en_retard)} en retard`],
            ["FCFA en jeu", s.data.montant_en_jeu == null ? "n.d." : `${fcfa(s.data.montant_en_jeu)} F`, `${nf0.format(s.data.nb_non_chiffres)} tickets non chiffrés`],
            ["Délai moyen de clôture", s.data.delai_cloture_j == null ? "n.d." : `${nf1.format(s.data.delai_cloture_j)} j`,
              s.data.nb_clos_90j ? `cible ${s.data.cible_cloture_j} j · ${nf0.format(s.data.nb_clos_90j)} clos en 90 jours` : `cible ${s.data.cible_cloture_j} j · aucun ticket clos en 90 jours`],
            ["Récupéré ce mois", s.data.recupere_mois == null ? "n.d." : `${fcfa(s.data.recupere_mois)} F`, s.data.nb_gains_mois ? `${nf0.format(s.data.nb_gains_mois)} gains validés` : "aucun gain validé ce mois"],
          ]} />
        </div>
      )}
      <div style={{ display: "flex", alignItems: "flex-end", gap: 12, flexWrap: "wrap", padding: "10px 12px", borderRadius: 10, background: FT.slateL, marginBottom: 12 }}>
        {vue === "LISTE" && <div style={etiquette}>Statut
          <div role="group" aria-label="Statut" style={{ display: "inline-flex", border: `1px solid ${FT.border}`, borderRadius: 8, overflow: "hidden", background: "#fff" }}>
            {STATUTS.map(([v, l]) => (
              <button key={v} type="button" aria-pressed={f.statut === v} onClick={() => maj({ statut: v })}
                style={{ height: 32, padding: "0 11px", border: "none", cursor: "pointer", fontSize: 12, fontWeight: 700,
                         background: f.statut === v ? FT.navy : "transparent", color: f.statut === v ? "#fff" : FT.textMid }}>{l}</button>
            ))}
          </div>
        </div>}
        <label style={etiquette}>Type
          <select aria-label="Type" value={f.famille ?? ""} onChange={(e) => maj({ famille: e.target.value, source: "" })} style={champ}>
            <option value="">Tous</option>
            {q.data?.familles?.map((x) => <option key={x.valeur} value={x.valeur}>{x.libelle}</option>)}
          </select>
        </label>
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
      {vue === "COLONNES" ? (
        s.isError ? <div role="alert" style={{ padding: "10px 14px", borderRadius: 10, background: FT.redL, color: FT.red, fontSize: 12.5 }}>Impossible de charger les tickets.</div>
          : s.data ? <TableauColonnes f={f} colonnes={s.data.colonnes} onOuvrir={onOuvrir} /> : <Skeleton h={240} />
      ) : q.isError ? (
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

/** Export Excel de l'accueil : indicateurs, leviers et actions prioritaires, tels qu'affichés. */
function exporterPilotage(d: Accueil) {
  const m = d.marge, L: (string | number | null)[][] = [];
  if (estNd(m)) L.push(["Indicateur", "Marge ESCO nette (GRID)", null, m.raison]);
  else L.push(["Indicateur", `Redevance GRID ${m.periode}`, m.redevance_grid, "FCFA"], ["Indicateur", `Sénélec HT ${m.periode}`, m.cout_grid_ht, "FCFA"],
    ["Indicateur", `Marge ESCO nette (GRID) ${m.periode}`, m.marge_grid, "FCFA"], ["Indicateur", "Sites en marge négative", m.nb_sites_nok, `sur ${m.nb_sites}`]);
  L.push(["Indicateur", "FCFA en jeu (ouvert)", d.en_jeu.montant, "Non parvenues + anomalies ouvertes"]);
  L.push(["Indicateur", "Récupéré / économisé", estNd(d.recupere) ? null : d.recupere.montant, estNd(d.recupere) ? d.recupere.raison : `année ${d.recupere.annee}`]);
  L.push(["Indicateur", "Certifié par mesure (%)", estNd(d.certification) ? null : d.certification.taux_mesure, estNd(d.certification) ? d.certification.raison : `campagne du ${dateFr(d.certification.date)}`]);
  d.leviers.forEach((l) => L.push(["Levier", l.libelle, l.montant ?? null, l.disponible ? (l.unite ?? "FCFA") : (l.raison ?? "non disponible")]));
  d.actions.slice(0, NB_ACTIONS).forEach((t) => L.push(["Action prioritaire", `${t.site_code} ${t.site_nom} · ${t.probleme}`, t.montant_en_jeu, `${t.responsable_role_libelle} · échéance ${dateFr(t.echeance)}`]));
  telechargerExcel(`pilotage_esco_${estNd(m) ? "" : m.periode}`, ["Type", "Libellé", "Valeur", "Détail"], L, "Pilotage ESCO");
}

// ── Page ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Adresse de l'écran « Anomalies & tickets » (menu GRID, mails d'alerte). `type` : famille de tickets déjà choisie. */
const lienTickets = (type?: string) => `/pilotage-esco${type ? `?type=${type}` : ""}#tickets`;

/** Deux écrans, une adresse : le pilotage, et « Anomalies & tickets » (#tickets), qui n'affiche que les tickets. */
export default function PilotageEscoPage() {
  return useLocation().hash === "#tickets" ? <PageTickets /> : <Pilotage />;
}

function PageTickets() {
  const qc = useQueryClient();
  const type = useSearchParams()[0].get("type") ?? "";
  const [ouvert, setOuvert] = useState<number | null>(null);
  const enCours = useIsFetching({ queryKey: ["esco", "tickets"] }) > 0;
  const haut = useRef<HTMLDivElement>(null);
  useEffect(() => { haut.current?.scrollIntoView?.({ block: "start" }); }, []);
  return (
    <div ref={haut} className="fuelbook" style={{ maxWidth: 1600, margin: "0 auto", display: "flex", flexDirection: "column", gap: 16 }}>
      <style>{GLOBAL_STYLES}</style>
      <EnTetePage titre="Anomalies & tickets" sousTitre="Un ticket = un problème, un montant, un responsable, une échéance.">
        <button type="button" style={btnEntete} onClick={() => qc.invalidateQueries({ queryKey: ["esco", "tickets"] })}>{enCours ? "Actualisation…" : "Actualiser"}</button>
        <OuvrirTicket style={btnEntetePlein} />
      </EnTetePage>
      <TousLesTickets key={type} famille={type} onOuvrir={setOuvert} />
      <TicketDialog id={ouvert} onClose={() => setOuvert(null)} />
    </div>
  );
}

/** Bascule Fuel : les premières actions carburant (elles n'ont souvent pas de montant, donc absentes du classement général). */
function ActionsCarburant() {
  const f = { ...FILTRES0, famille: "CARBURANT" };
  const q = useQuery({ queryKey: ["esco", "tickets", f, 1, NB_ACTIONS], queryFn: () => fetchTickets(f, 1, NB_ACTIONS) });
  if (q.isError) return <section style={carte}><div role="alert" style={{ color: FT.red, fontSize: 12.5 }}>Impossible de charger les actions carburant.</div></section>;
  return q.data ? <ActionsPrioritaires lignes={q.data.results} type="CARBURANT" /> : <Skeleton h={220} />;
}

function Pilotage() {
  const focus = useFocus();
  const qc = useQueryClient();
  const [periode, setPeriode] = useState<string>();
  const q = useQuery({ queryKey: ["esco", "accueil", periode ?? ""], queryFn: () => fetchAccueil(periode), refetchInterval: 5 * 60_000, placeholderData: keepPreviousData });
  const d = q.data;
  const sources = d?.fraicheur.sources.filter((s) => focus === "TOUT"
    || (focus === "FUEL" ? s.cle.startsWith("fuel_") || s.cle === "closing_carburant" : !s.cle.startsWith("fuel_") && s.cle !== "closing_carburant")) ?? [];

  return (
    <div className="fuelbook" style={{ maxWidth: 1600, margin: "0 auto", display: "flex", flexDirection: "column", gap: 16 }}>
      <style>{GLOBAL_STYLES}</style>
      <Entete focus={focus} maj={d ? `données du ${new Date(d.genere_le).toLocaleString("fr-FR")}` : undefined}
        sites={d?.perimetre_sites} onActualiser={() => qc.invalidateQueries({ queryKey: ["esco"] })} actualisation={q.isFetching}
        periodes={d?.periodes ?? []} periode={periode} onPeriode={setPeriode} onExporter={d ? () => exporterPilotage(d) : undefined} />
      {sources.length > 0 && <Sources sources={sources} />}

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

          {focus === "FUEL" ? <ActionsCarburant /> : (
            <div style={{ display: "grid", gap: 16, gridTemplateColumns: "minmax(0, 1fr) minmax(280px, 340px)", alignItems: "start" }} className="esco-deux-colonnes">
              <ActionsPrioritaires lignes={actionsVisibles(d.actions, focus)} />
              <Leviers leviers={d.leviers} />
            </div>
          )}
          <QualiteDonnees periode={periode} />
        </div>
      )}
      <style>{"@media (max-width: 1100px) { .esco-deux-colonnes { grid-template-columns: 1fr !important; } .esco-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; } }"
        + "@media (max-width: 640px) { .esco-kpis { grid-template-columns: 1fr !important; } }"}</style>
    </div>
  );
}
