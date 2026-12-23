// src/features/fuel-tracking/sheets/StockProjection.tsx
// Suivis Stock — « Stocks projetés & sites à risque » : même interface et même process que la feuille Dashboard du classeur
// « Esco Senegal _Projection Stock & Sites a risque_v5.xlsx ». Bouton « Plus de détail » : les tableaux des onglets
// 1. DG RunTime Tracker, 4. Fuel Stock Tracker et 3. Fuel Deliveries Tracker (pagination serveur).
// Écart assumé avec le fichier : un site sans relevé a un stock INCONNU (« n.d. »), jamais 0 L.

import { createContext, useContext, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Clock3, Download, Fuel, Info, SlidersHorizontal, ListTree, Search, Truck } from "lucide-react";
import { exporterStockProjection } from "./StockProjectionExport";
import {
  getStockProjection,
  getStockProjectionDetail,
  getStockProjectionZoom,
  type FuelConsommationSources,
  type ProjectionFiltres,
  type FuelSourceStatus,
  type ProjectionZoomType,
  type ProjectionDetailRow,
  type ProjectionVue,
  type StockProjectionDashboard,
  type StockProjectionDetail,
} from "@/services/fuelTracking";
import { Card, EmptyState, ErrorState, Modal, Pager, Skeleton } from "../ui";
import { FT } from "../theme";
import { AideProvider, Explicable, Th, useAide } from "./StockProjectionAide";
import { Evolution, FicheSite } from "./StockProjectionCharts";

const n0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const n1 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
const n2 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nd = <span style={{ color: FT.textSub }} title="Donnée absente : jamais remplacée par 0">n.d.</span>;
const L = (v: number | null | undefined) => (v === null || v === undefined ? nd : `${n0.format(v)} L`);
const num = (v: number | null | undefined, f = n0) => (v === null || v === undefined ? nd : f.format(v));
const dmy = (s: string | null | undefined) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : null);
const dm = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
const pct = (v: number | null | undefined) => (v === null || v === undefined ? nd : `${v > 0 ? "+" : ""}${Math.round(v * 100)} %`);

// ─── Couleurs reprises à l'identique des mises en forme conditionnelles du classeur ESCO v5 ───
// Feuille Dashboard (tableau des 15 sites) : priorité et mesure.
const DASH_PRIO: Record<string, [string, string]> = {
  "1": ["#FBE1E0", "#9B1C1A"], "2": ["#FBE1E0", "#9B1C1A"], "3": ["#FBEFD2", "#7A5300"], "4": ["#E3E9F2", "#002060"],
  "5": ["#DDF3E8", "#1E6B47"], "6": ["#F3F6FA", "#5A6B85"], n: [FT.slateL, FT.slate],
};
const DASH_MESURE: Record<string, [string, string]> = { Fiable: ["#DDF3E8", "#1E6B47"], "À confirmer": ["#FBEFD2", "#7A5300"] };
function Prio({ p }: { p: string | null | undefined }) {
  if (!p) return nd;
  const [bg, fg] = DASH_PRIO[p[0]] ?? DASH_PRIO.n;
  return <span style={{ background: bg, color: fg, padding: "2px 8px", borderRadius: 999, fontWeight: 700, fontSize: 11.5, whiteSpace: "nowrap" }}>{p}</span>;
}
// Onglets 1, 2, 3 et 4 (trackers) : remplissage de la cellule entière, comme dans Excel.
const XL = {
  vert: ["#C6EFCE", "#006100"], jaune: ["#FFEB9C", "#9C5700"], rose: ["#FFC7CE", "#9C0006"], bleu: ["#DDEBF7", "#1F4E79"],
  gris: ["#F2F2F2", "#7F7F7F"], gris2: ["#D9D9D9", "#7F7F7F"], rouge: ["#C00000", "#FFFFFF"], vertClair: ["#E2EFDA", "#375623"], orange: ["#FCE4D6", "#C55A11"],
} as const;
type Ton = keyof typeof XL;
const remplir = (t: Ton | null | undefined, gras = false): CSSProperties => (t ? { background: XL[t][0], color: XL[t][1], fontWeight: gras ? 800 : 400 } : {});
/** Onglet 1 col. U — statut de fonctionnement du GE. */
const TON_GE: Record<string, [Ton, boolean]> = {
  OK: ["vert", false], "À SURVEILLER": ["jaune", true], CRITIQUE: ["rose", true], "DONNÉES INSUFFISANTES": ["bleu", false], "SANS DONNÉE": ["gris", false],
};
/** Onglet 2 col. V — statut de consommation. */
const TON_CONSO: Record<string, [Ton, boolean]> = { OK: ["vert", false], "À SURVEILLER": ["jaune", false], CRITIQUE: ["rose", false] };
/** Onglet 4 col. AA — statut d'actualisation. */
const TON_ACTU: Record<string, [Ton, boolean]> = {
  "ACTUALISÉ": ["vert", true], "À RAFRAÎCHIR": ["jaune", true], "PÉRIMÉ": ["orange", true], "NON ACTUALISÉ": ["rose", true],
  "NON RENSEIGNÉ": ["gris2", true], "DATE MANQUANTE": ["gris2", true],
};
/** Onglet 4 col. AV — priorité ; col. AW — mesure. */
const TON_PRIO: Record<string, Ton> = { "1": "rouge", "2": "rose", "3": "jaune", "4": "bleu", "5": "vert", "6": "gris2" };
const TON_MESURE: Record<string, Ton> = { Fiable: "vert", "À confirmer": "jaune" };
const ton = (m: Record<string, [Ton, boolean]>, v: string | null | undefined) => (v && m[v] ? remplir(m[v][0], m[v][1]) : {});
/** Onglet 1 col. X:BL — échelle à 3 couleurs sur le Rh du jour : 0 h blanc, 6 h jaune, 18 h rouge. */
function echelleRh(v: number | null): CSSProperties {
  if (v === null) return { color: FT.textSub };
  const mix = (a: number[], b: number[], t: number) => a.map((x, k) => Math.round(x + (b[k] - x) * t));
  const B = [255, 255, 255], J = [255, 235, 132], Rg = [248, 105, 107];
  const c = v <= 0 ? B : v <= 6 ? mix(B, J, v / 6) : v <= 18 ? mix(J, Rg, (v - 6) / 12) : Rg;
  return { background: `rgb(${c.join(",")})`, color: FT.text };
}
/** Onglet 4 col. AZ:CC — stock projeté : ≤ 0 rouge, ≤ seuil rose, ≤ 2 × seuil jaune, sinon vert clair. */
function tonProjection(v: number | null, seuil: number | null): CSSProperties {
  if (v === null) return {};
  if (v <= 0) return remplir("rouge", true);
  if (seuil && v <= seuil) return remplir("rose", true);
  if (seuil && v <= 2 * seuil) return remplir("jaune");
  return remplir("vertClair");
}
/** Onglet 3 : valeur négative en rouge plein ; écart fuel/vols ≤ −50 rose, ≥ 50 bleu (prioritaires). */
function tonLivraison(v: number | null, ecart = false): CSSProperties {
  if (v === null) return {};
  if (ecart && v <= -50) return remplir("rose");
  if (ecart && v >= 50) return remplir("bleu");
  return v < 0 ? remplir("rouge") : {};
}

const STATUT_TONE: Record<string, [string, string]> = {
  OK: XL.vert as unknown as [string, string], "À SURVEILLER": XL.jaune as unknown as [string, string], CRITIQUE: XL.rose as unknown as [string, string],
  "À RAVITAILLER": XL.rose as unknown as [string, string], "SANS DONNÉE": XL.gris as unknown as [string, string],
  "DONNÉES INSUFFISANTES": XL.bleu as unknown as [string, string], "SANS GE": [FT.slateL, FT.slate], "SANS CPH": [FT.slateL, FT.slate],
  ...DASH_MESURE, "Stock inconnu": [FT.slateL, FT.slate],
  "ACTUALISÉ": XL.vert as unknown as [string, string], "À RAFRAÎCHIR": XL.jaune as unknown as [string, string], "NON RENSEIGNÉ": XL.gris2 as unknown as [string, string],
};
function Badge({ v }: { v: string | null | undefined }) {
  if (!v) return nd;
  const [bg, fg] = STATUT_TONE[v] ?? [FT.slateL, FT.slate];
  return <span style={{ background: bg, color: fg, padding: "2px 8px", borderRadius: 999, fontWeight: 700, fontSize: 11.5, whiteSpace: "nowrap" }}>{v}</span>;
}

const sectionTitle: CSSProperties = { fontSize: 12, fontWeight: 800, color: FT.navy, letterSpacing: ".02em", margin: "0 0 10px" };

// ─── Feuille Dashboard ──────────────────────────────────────────────────────

/** Autre écran de Suivis Stock, ouvert depuis « Plus de détail » (la barre d'onglets du haut a été retirée). */
export type StockVue = { key: string; label: string; icon: ReactNode; sub: string };

export function StockProjection({ sources, autresVues = [], onVue }: { sources?: FuelConsommationSources; autresVues?: StockVue[]; onVue?: (key: string) => void } = {}) {
  const [filtres, setFiltres] = useState<ProjectionFiltres>({});
  const q = useQuery({ queryKey: ["stock-projection", filtres], queryFn: () => getStockProjection(filtres), staleTime: 5 * 60_000, placeholderData: (prev) => prev });
  const [detail, setDetail] = useState(false);
  const [site, setSite] = useState<string | null>(null);
  const [vue, setVue] = useState<ProjectionVue | null>(null);
  const [zoom, setZoom] = useState<ZoomReq | null>(null);
  const onZoom = (z: ZoomReq) => setZoom((cur) => (sameZoom(cur, z) ? null : z));

  if (q.isLoading) return <div style={{ display: "grid", gap: 12 }}><Skeleton h={110} /><Skeleton h={90} /><Skeleton h={260} /></div>;
  if (q.isError || !q.data) return <ErrorState />;
  const d = q.data;
  const vide = !d.kpis.sites_suivis;
  const zp = { D: d.date_donnees, filtres, onClose: () => setZoom(null) };
  const changer = (f: ProjectionFiltres) => { setFiltres(f); setZoom(null); };
  if (vue) {
    return (
      <AideProvider params={d.parametres}>
        <SiteCtx.Provider value={setSite}>
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <style>{CLICK_CSS}</style>
            <Header d={d} onDetail={() => setDetail(true)} sources={sources} />
            <DetailPage vue={vue} onVue={setVue} onBack={() => setVue(null)} filtres={filtres} />
            {detail && <DetailModal onClose={() => setDetail(false)} onPick={(v) => { setVue(v); setDetail(false); }} autresVues={autresVues} onVue={onVue} />}
            {site && <FicheSite siteId={site} onClose={() => setSite(null)} />}
          </div>
        </SiteCtx.Provider>
      </AideProvider>
    );
  }
  return (
    <AideProvider params={d.parametres}>
    <SiteCtx.Provider value={setSite}>
    <div style={{ display: "flex", flexDirection: "column", gap: 14, opacity: q.isFetching && q.isPlaceholderData ? 0.6 : 1 }}>
      <style>{CLICK_CSS}</style>
      <Header d={d} onDetail={() => setDetail(true)} sources={sources} />
      <Filtres d={d} filtres={filtres} onChange={changer} />
      {vide ? <EmptyState icon={<Fuel size={18} />} title="Aucun site pour ces filtres" subtitle="Changer ou réinitialiser les filtres." /> : <>
      <Kpis d={d} />
      <Heatmap d={d} zoom={zoom} onZoom={onZoom} />
      <PremiersSites d={d} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))", gap: 14 }}>
        <ProjectionParc d={d} zoom={zoom} onZoom={onZoom} />
        <Regions d={d} zoom={zoom} onZoom={onZoom} />
      </div>
      <Top15 d={d} />
      <Historique d={d} zoom={zoom} onZoom={onZoom} />
      <Retenir d={d} />
      <Lecture d={d} />
      </>}
      {zoom && <ZoomPanel key={zoom.zone + zoom.label + zoom.type} z={zoom} {...zp} />}
      {detail && <DetailModal onClose={() => setDetail(false)} onPick={(v) => { setVue(v); setDetail(false); }} autresVues={autresVues} onVue={onVue} />}
      {site && <FicheSite siteId={site} onClose={() => setSite(null)} />}
    </div>
    </SiteCtx.Provider>
    </AideProvider>
  );
}

/** Ouvre la fiche d'un site (courbes 41 j + 30 j) depuis n'importe quel tableau. */
const SiteCtx = createContext<(id: string) => void>(() => undefined);
function SiteLien({ id }: { id: string }) {
  const ouvrir = useContext(SiteCtx);
  return (
    <button type="button" onClick={() => ouvrir(id)} title="Voir la fiche et les courbes du site" className="sp-click"
            style={{ all: "unset", cursor: "pointer", fontWeight: 700, color: FT.navy, textDecoration: "underline dotted", textUnderlineOffset: 3 }}>{id}</button>
  );
}

/** Filtres du tableau de bord : tous les indicateurs, graphes et détails sont recomptés côté serveur sur les sites choisis. */
function Filtres({ d, filtres, onChange }: { d: StockProjectionDashboard; filtres: ProjectionFiltres; onChange: (f: ProjectionFiltres) => void }) {
  const m = d.filtres;
  const actifs = !!(filtres.region || filtres.perimetre || filtres.mesure);
  const sel: CSSProperties = { height: 34, borderRadius: 8, border: `1px solid ${FT.border}`, padding: "0 8px", fontSize: 13, background: FT.card, color: FT.text };
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", background: FT.card, border: `1px solid ${FT.border}`, borderRadius: FT.radius, padding: "10px 14px" }}>
      <SlidersHorizontal size={15} color={FT.textSub} aria-hidden />
      <span style={{ fontSize: 12.5, fontWeight: 800, color: FT.textMid }}>Filtres</span>
      <select aria-label="Région" value={filtres.region ?? ""} onChange={(e) => onChange({ ...filtres, region: e.target.value || undefined })} style={sel}>
        <option value="">Toutes les régions</option>
        {(m?.regions ?? []).map((r) => <option key={r} value={r}>{r}</option>)}
      </select>
      <select aria-label="Périmètre" value={filtres.perimetre ?? ""} onChange={(e) => onChange({ ...filtres, perimetre: (e.target.value || undefined) as ProjectionFiltres["perimetre"] })} style={sel}>
        <option value="">Tous les sites</option>
        {Object.entries(m?.perimetres ?? { ge: "Sites avec GE", sans_ge: "Cuves sans GE" }).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
      <select aria-label="Mesure du stock" value={filtres.mesure ?? ""} onChange={(e) => onChange({ ...filtres, mesure: e.target.value || undefined })} style={sel}>
        <option value="">Toutes les mesures</option>
        {(m?.mesures ?? ["Fiable", "À confirmer", "Stock inconnu"]).map((x) => <option key={x} value={x}>{x === "Fiable" ? "Mesure fiable" : x === "À confirmer" ? "Mesure à confirmer" : x}</option>)}
      </select>
      {actifs && (
        <button type="button" onClick={() => onChange({})}
                style={{ height: 34, padding: "0 12px", borderRadius: 8, border: `1px solid ${FT.border}`, background: FT.slateL, color: FT.textMid, fontWeight: 700, fontSize: 12.5, cursor: "pointer" }}>
          Réinitialiser
        </button>
      )}
      <span style={{ marginLeft: "auto", fontSize: 12, color: FT.textSub }}>
        {actifs ? `${n0.format(d.kpis.sites_suivis)} sites sur ${n0.format(m?.sites_parc ?? d.kpis.sites_suivis)} · indicateurs et graphes recalculés sur ces sites` : `${n0.format(d.kpis.sites_suivis)} sites`}
      </span>
    </div>
  );
}

function SourcePill({ label, status, withTime }: { label: string; status: FuelSourceStatus | undefined; withTime?: boolean }) {
  const ok = !!status?.connected;
  const data = status?.last_data_date
    ? new Date(status.last_data_date).toLocaleString("fr-FR", withTime ? { dateStyle: "short", timeStyle: "short" } : { dateStyle: "short" })
    : null;
  const title = status === undefined ? `${label} : état en cours de lecture`
    : status.error ? `${label} : ${status.error}`
    : `${label} : ${ok ? "actif" : "inactif"} · dernière synchro ${status.last_run_at ? new Date(status.last_run_at).toLocaleString("fr-FR") : "jamais"} · donnée la plus récente ${data ?? "—"}`;
  return (
    <span title={title} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, padding: "6px 11px", borderRadius: 999, cursor: "help",
                                 background: status === undefined ? "rgba(255,255,255,.14)" : ok ? "rgba(34,197,94,.22)" : "rgba(239,68,68,.28)" }}>
      <span aria-hidden style={{ width: 7, height: 7, borderRadius: 7, background: status === undefined ? "#cbd5e1" : ok ? "#4ade80" : "#f87171" }} />
      {label}{status !== undefined && <span style={{ fontWeight: 500, opacity: 0.85 }}>{ok ? " actif" : " inactif"}{data ? ` · ${data}` : ""}</span>}
    </span>
  );
}

function Header({ d, onDetail, sources }: { d: StockProjectionDashboard; onDetail: () => void; sources?: FuelConsommationSources }) {
  return (
    <div style={{ background: FT.headerGrad, color: FT.textOnDark, borderRadius: FT.radius, padding: "16px 20px", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
      <div style={{ flex: "1 1 300px" }}>
        <div style={{ fontSize: 19, fontWeight: 800, letterSpacing: "-.01em" }}>ESCO SN · Stocks projetés & sites à risque</div>
        <div style={{ fontSize: 12.5, color: FT.textOnDarkSub, marginTop: 4 }}>
          Données du tracker au {dmy(d.date_donnees)} · projection sur 30 jours sans livraison · {n0.format(d.kpis.sites_suivis)} sites (GE déterminé ou stock de fuel)
        </div>
      </div>
      <span style={{ fontSize: 12.5, fontWeight: 700, background: "rgba(255,255,255,.14)", padding: "6px 12px", borderRadius: 999 }}>● Données au {dm(d.date_donnees)}</span>
      <SourcePill label="Snowflake" status={sources?.snowflake} />
      <SourcePill label="ENOC" status={sources?.enoc} withTime />
      <BoutonExporter />
      <button type="button" onClick={onDetail}
              style={{ height: 38, padding: "0 16px", borderRadius: 10, border: "none", background: "#fff", color: FT.navy, fontWeight: 800, fontSize: 13, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}>
        <ListTree size={16} /> Plus de détail
      </button>
    </div>
  );
}

/** Exporte tout le parc (sans filtre) au format du fichier « Projection Stock & Sites à risque v5 » : Dashboard + onglets 1 à 5. */
function BoutonExporter() {
  const [etape, setEtape] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  async function exporter() {
    setErreur(null);
    setEtape("Préparation…");
    try {
      await exporterStockProjection(setEtape);
    } catch {
      setErreur("L'export n'a pas pu lire toutes les données. Réessayer.");
    } finally {
      setEtape(null);
    }
  }
  return (
    <span style={{ display: "inline-flex", flexDirection: "column", alignItems: "flex-end", gap: 2 }}>
      <button type="button" onClick={exporter} disabled={!!etape} aria-busy={!!etape}
              title="Classeur Excel au format du fichier « Projection Stock & Sites à risque » : Dashboard, DG RunTime, Fuel Consumption, Fuel Deliveries, Fuel Stock, Sites critiques (tout le parc, sans filtre)"
              style={{ height: 38, padding: "0 16px", borderRadius: 10, border: "1px solid rgba(255,255,255,.55)", background: "transparent", color: "#fff", fontWeight: 800, fontSize: 13, cursor: etape ? "wait" : "pointer", display: "inline-flex", alignItems: "center", gap: 8, opacity: etape ? 0.8 : 1 }}>
        <Download size={16} /> {etape ? "Export en cours…" : "Exporter"}
      </button>
      {(etape || erreur) && <span role="status" style={{ fontSize: 11, color: erreur ? "#fecaca" : FT.textOnDarkSub }}>{erreur ?? etape}</span>}
    </span>
  );
}

function Kpi({ label, value, sub, tone }: { label: string; value: ReactNode; sub: ReactNode[]; tone?: string }) {
  const { ouvrir } = useAide();
  return (
    <div {...clickable(() => ouvrir(label, value), `${label} : ${typeof value === "string" ? value : ""} — explication`, false)} title="Cliquer pour l'explication"
         style={{ background: FT.card, border: `1px solid ${FT.border}`, borderRadius: FT.radius, padding: "12px 14px", position: "relative" }}>
      <Info size={13} aria-hidden style={{ position: "absolute", top: 10, right: 10, color: FT.textSub, opacity: 0.6 }} />
      <div style={{ fontSize: 10.5, fontWeight: 800, color: FT.textSub, letterSpacing: ".04em" }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 800, color: tone ?? FT.text, margin: "4px 0 2px" }}>{value}</div>
      {sub.map((s, i) => <div key={i} style={{ fontSize: 11.5, color: FT.textMid }}>{s}</div>)}
    </div>
  );
}

function Kpis({ d }: { d: StockProjectionDashboard }) {
  const k = d.kpis;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))", gap: 10 }}>
      <Kpi label="SITES SUIVIS" value={n0.format(k.sites_suivis)} sub={[`${n0.format(k.sites_ge)} GE · ${n0.format(k.sites_sans_ge)} cuves sans GE`, `${n0.format(k.stocks_a_confirmer)} stocks à confirmer`, `${n0.format(k.stocks_inconnus)} stocks inconnus`]} />
      <Kpi label="STOCK DU PARC" value={L(k.stock_parc_l)} sub={[`au ${dmy(d.date_donnees)}`, k.valeur_parc_fcfa === null ? "valeur n.d. (prix du litre absent)" : `${n1.format(k.valeur_parc_fcfa / 1e6)} M FCFA`]} />
      <Kpi label="IMMÉDIAT" tone={FT.red} value={n0.format(k.immediat)} sub={[`${n0.format(k.immediat_qte_l)} L à commander`, `dont ${n0.format(k.immediat_stock_nul)} à stock nul`]} />
      <Kpi label="SOUS 7 JOURS" tone={FT.orange} value={n0.format(k.sous_7j)} sub={[`${n0.format(k.sous_7j_qte_l)} L à commander`, `dont ${n0.format(k.sous_3j)} sous 3 jours`]} />
      <Kpi label="À SEC SOUS 7 J" value={n0.format(k.a_sec_7j)} sub={[`≤ 14 j : ${n0.format(k.a_sec_14j)} sites`, "sans livraison"]} />
      <Kpi label="À CONFIRMER" value={n0.format(k.a_confirmer_prioritaires)} sub={[`sur ${n0.format(k.prioritaires)} prioritaires`, "mesure à refaire sur site"]} />
      <Kpi label="STOCK À J+30" value={L(k.stock_j30_l)} sub={[k.evolution_j30 === null ? "—" : `${pct(k.evolution_j30)} vs aujourd'hui`, `conso du parc ${n0.format(k.conso_parc_l_j)} L/j`]} />
    </div>
  );
}

// ─── Graphes cliquables : chaque point ouvre son détail juste en dessous du graphe ───

type Zone = "heat" | "parc" | "regions" | "hist";
type ZoomReq = { zone: Zone; type: ProjectionZoomType; jour?: string; region?: string; label: string };
const sameZoom = (a: ZoomReq | null, b: ZoomReq) => !!a && a.type === b.type && a.jour === b.jour && a.region === b.region && a.zone === b.zone;

/** Rend un élément de graphe cliquable au clavier comme à la souris (Entrée / Espace). */
function clickable(onClick: () => void, label: string, selected: boolean) {
  return {
    role: "button" as const,
    tabIndex: 0,
    "aria-label": label,
    "aria-pressed": selected,
    onClick,
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } },
    className: "sp-click",
  };
}
const CLICK_CSS = `.sp-click{cursor:pointer;transition:filter .12s, outline-color .12s}.sp-click:hover{filter:brightness(.9)}.sp-click:focus-visible{outline:2px solid ${FT.navy};outline-offset:1px}`;

type ZoomProps = { d: StockProjectionDashboard; zoom: ZoomReq | null; onZoom: (z: ZoomReq) => void };

function Heatmap({ d, zoom, onZoom }: ZoomProps) {
  const ambre = 20, rouge = 40;
  // Feuille Dashboard F14:AI20 : 0 #EAF1F8 · 1 #B3E5F2 · ≥ 2 #4CC3E0 · ≥ ambre #F2A81D · ≥ rouge #E5484D.
  const tone = (v: number) => (v >= rouge ? ["#E5484D", "#fff"] : v >= ambre ? ["#F2A81D", "#111"] : v >= 2 ? ["#4CC3E0", "#0B2A3A"] : v >= 1 ? ["#B3E5F2", FT.text] : ["#EAF1F8", FT.textSub]);
  return (
    <Card>
      <div style={sectionTitle}>PROJECTION — NOMBRE DE SITES SOUS LEUR SEUIL DE RAVITAILLEMENT, PAR RÉGION ET PAR JOUR (sans nouvelle livraison)</div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ borderCollapse: "separate", borderSpacing: 2, fontSize: 11.5, width: "100%" }}>
          <thead><tr>
            <th scope="col" style={{ textAlign: "left", padding: "4px 6px", color: FT.textSub }}>Région</th>
            {d.jours_projection.map((j) => <th key={j} scope="col" style={{ padding: "4px 2px", color: FT.textSub, fontWeight: 600, minWidth: 34 }}>{dm(j)}</th>)}
            <th scope="col" style={{ padding: "4px 6px", color: FT.textSub }}>Max</th>
          </tr></thead>
          <tbody>
            {d.heatmap.map((r) => {
              const zr: ZoomReq = { zone: "heat", type: "region", region: r.region, label: `${r.region} : sites à ravitailler sous 7 jours` };
              return (
                <tr key={r.region}>
                  <th scope="row" {...clickable(() => onZoom(zr), `Voir les sites à ravitailler sous 7 jours : ${r.region}`, sameZoom(zoom, zr))}
                      style={{ textAlign: "left", padding: "4px 6px", whiteSpace: "nowrap", fontWeight: r.region === "Parc" ? 800 : 600, textDecoration: "underline dotted", textUnderlineOffset: 3 }}>{r.region}</th>
                  {r.jours.map((v, i) => {
                    const [bg, fg] = tone(v);
                    const z: ZoomReq = { zone: "heat", type: "seuil", jour: d.jours_projection[i], region: r.region, label: `${r.region} · ${dmy(d.jours_projection[i])}` };
                    const sel = sameZoom(zoom, z);
                    return (
                      <td key={i} {...clickable(() => onZoom(z), `${v} sites sous le seuil le ${dmy(d.jours_projection[i])}, ${r.region} : voir le détail`, sel)}
                          title={`${r.region} · ${dmy(d.jours_projection[i])} : ${v} sites sous le seuil — cliquer pour le détail`}
                          style={{ background: bg, color: fg, textAlign: "center", borderRadius: 4, padding: "4px 0", fontWeight: 600, outline: sel ? `2px solid ${FT.navy}` : undefined }}>{v}</td>
                    );
                  })}
                  <td style={{ textAlign: "center", fontWeight: 800 }}>{r.max}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div style={{ fontSize: 11.5, color: FT.textSub, marginTop: 8 }}>
        Paliers : 0 · 1 · 2 et plus · ≥ {ambre} (ambre) · ≥ {rouge} (rouge) sites sous le seuil ce jour-là. Ligne « Parc » : total.
        <b style={{ color: FT.textMid }}> Cliquer sur une case</b> pour la liste des sites, <b style={{ color: FT.textMid }}>sur une région</b> pour ses sites à ravitailler sous 7 jours.
      </div>
    </Card>
  );
}

function ProjectionParc({ d, zoom, onZoom }: ZoomProps) {
  const v = d.projection_parc_l;
  const max = Math.max(1, d.kpis.stock_parc_l, ...v);
  const sous = d.heatmap.find((h) => h.region === "Parc")?.jours ?? [];
  return (
    <Card>
      <div style={sectionTitle}>PROJECTION DU PARC — STOCK [L] ET SITES SOUS LE SEUIL</div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 150 }}>
        {v.map((x, i) => {
          const z: ZoomReq = { zone: "parc", type: "seuil", jour: d.jours_projection[i], region: "Parc", label: `Parc · ${dmy(d.jours_projection[i])}` };
          const sel = sameZoom(zoom, z);
          return (
            <div key={i} {...clickable(() => onZoom(z), `${dmy(d.jours_projection[i])} : ${n0.format(x)} L, ${sous[i] ?? 0} sites sous le seuil — voir le détail`, sel)}
                 title={`${dmy(d.jours_projection[i])} : ${n0.format(x)} L · ${sous[i] ?? 0} sites sous le seuil — cliquer pour le détail`}
                 style={{ flex: 1, height: "100%", display: "flex", alignItems: "flex-end" }}>
              <div style={{ width: "100%", height: `${(x / max) * 100}%`, background: sel ? FT.navy : FT.blue, borderRadius: "3px 3px 0 0", minHeight: 2 }} />
            </div>
          );
        })}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: FT.textSub, marginTop: 4 }}>
        <span>{dm(d.jours_projection[0])} · {n0.format(v[0] ?? 0)} L</span><span>{dm(d.jours_projection[v.length - 1])} · {n0.format(v[v.length - 1] ?? 0)} L · {sous[sous.length - 1] ?? 0} sites sous le seuil</span>
      </div>
      <div style={{ fontSize: 11.5, color: FT.textSub, marginTop: 6 }}>Cliquer sur un jour : sites sous leur seuil ce jour-là, dont ceux à sec.</div>
    </Card>
  );
}

function Regions({ d, zoom, onZoom }: ZoomProps) {
  const max = Math.max(1, ...d.regions.map((r) => r.total_7j));
  return (
    <Card>
      <div style={sectionTitle}>SITES À RAVITAILLER SOUS 7 JOURS PAR RÉGION</div>
      <div style={{ display: "grid", gap: 4 }}>
        {d.regions.map((r) => {
          const z: ZoomReq = { zone: "regions", type: "region", region: r.region, label: `${r.region} : sites à ravitailler sous 7 jours` };
          const sel = sameZoom(zoom, z);
          return (
            <div key={r.region} {...clickable(() => onZoom(z), `${r.region} : ${r.total_7j} sites à ravitailler sous 7 jours — voir le détail`, sel)}
                 style={{ display: "grid", gridTemplateColumns: "120px 1fr 40px", gap: 8, alignItems: "center", fontSize: 12, padding: "3px 4px", borderRadius: 6, background: sel ? FT.blueL : undefined }}>
              <span style={{ fontWeight: 600 }}>{r.region}</span>
              <div style={{ display: "flex", height: 14, background: FT.slateL, borderRadius: 4, overflow: "hidden" }}>
                <div title={`Immédiat : ${r.immediat}`} style={{ width: `${(r.immediat / max) * 100}%`, background: FT.red }} />
                <div title={`Sous 3 j : ${r.sous_3j}`} style={{ width: `${(r.sous_3j / max) * 100}%`, background: FT.orange }} />
                <div title={`Sous 7 j : ${r.sous_7j}`} style={{ width: `${(r.sous_7j / max) * 100}%`, background: "#F5C26B" }} />
              </div>
              <b style={{ textAlign: "right" }}>{r.total_7j}</b>
            </div>
          );
        })}
      </div>
      <div style={{ display: "flex", gap: 14, fontSize: 11.5, color: FT.textMid, marginTop: 10, flexWrap: "wrap" }}>
        <span><i style={{ display: "inline-block", width: 10, height: 10, background: FT.red, borderRadius: 2 }} /> Immédiat</span>
        <span><i style={{ display: "inline-block", width: 10, height: 10, background: FT.orange, borderRadius: 2 }} /> Sous 3 j</span>
        <span><i style={{ display: "inline-block", width: 10, height: 10, background: "#F5C26B", borderRadius: 2 }} /> Sous 7 j</span>
        <span style={{ color: FT.textSub }}>· cliquer sur une région pour ses sites</span>
      </div>
    </Card>
  );
}

function Historique({ d, zoom, onZoom }: ZoomProps) {
  const h = d.historique;
  const max = Math.max(1, ...h.map((x) => Math.max(x.conso_parc_l, x.livraisons_l)));
  const rhMax = Math.max(1, ...h.map((x) => x.rh_moyen ?? 0));
  return (
    <Card>
      <div style={sectionTitle}>HISTORIQUE DE LA FENÊTRE DU TRACKER ({h.length} JOURS) — LIVRAISONS, CONSOMMATION, TEMPS DE MARCHE</div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 140 }}>
        {h.map((x) => {
          const z: ZoomReq = { zone: "hist", type: "jour", jour: x.date, region: "Parc", label: `Mouvements du ${dmy(x.date)}` };
          const sel = sameZoom(zoom, z);
          return (
            <div key={x.date} {...clickable(() => onZoom(z), `${dmy(x.date)} : conso ${n0.format(x.conso_parc_l)} L, livraisons ${n0.format(x.livraisons_l)} L — voir les mouvements`, sel)}
                 title={`${dmy(x.date)} · conso ${n0.format(x.conso_parc_l)} L · livraisons ${n0.format(x.livraisons_l)} L · Rh moyen ${x.rh_moyen === null ? "n.d." : n2.format(x.rh_moyen) + " h"} — cliquer pour les mouvements`}
                 style={{ flex: 1, display: "flex", alignItems: "flex-end", gap: 1, height: "100%", position: "relative", borderRadius: 3, background: sel ? FT.blueL : undefined }}>
              <div style={{ flex: 1, height: `${(x.conso_parc_l / max) * 100}%`, background: FT.blue, borderRadius: "2px 2px 0 0" }} />
              <div style={{ flex: 1, height: `${(x.livraisons_l / max) * 100}%`, background: FT.green, borderRadius: "2px 2px 0 0" }} />
              {x.rh_moyen !== null && <div style={{ position: "absolute", left: "35%", bottom: `${(x.rh_moyen / rhMax) * 100}%`, width: 5, height: 5, borderRadius: 5, background: FT.orange }} />}
            </div>
          );
        })}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: FT.textSub, marginTop: 4, gap: 8, flexWrap: "wrap" }}>
        <span>{dmy(h[0]?.date)}</span>
        <span style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <span><i style={{ display: "inline-block", width: 10, height: 10, background: FT.blue, borderRadius: 2 }} /> Conso du parc [L/j]</span>
          <span><i style={{ display: "inline-block", width: 10, height: 10, background: FT.green, borderRadius: 2 }} /> Livraisons [L/j]</span>
          <span><i style={{ display: "inline-block", width: 8, height: 8, background: FT.orange, borderRadius: 8 }} /> Rh moyen par GE [h/j]</span>
          <span>· cliquer sur un jour pour ses mouvements par site</span>
        </span>
        <span>{dmy(h[h.length - 1]?.date)}</span>
      </div>
    </Card>
  );
}

function Chip({ label, value, tone }: { label: string; value: ReactNode; tone?: string }) {
  return (
    <div style={{ background: FT.slateL, borderRadius: 10, padding: "8px 12px", minWidth: 110 }}>
      <div style={{ fontSize: 10.5, fontWeight: 800, color: FT.textSub, letterSpacing: ".03em" }}><Explicable label={label} valeur={value} /></div>
      <div style={{ fontSize: 16, fontWeight: 800, color: tone ?? FT.text }}>{value}</div>
    </div>
  );
}

const limiteCell = (r: Record<string, any>, D: string) =>
  r.date_limite_commande ? (r.date_limite_commande < D ? <b style={{ color: FT.red }}>dépassée</b> : dmy(r.date_limite_commande)) : nd;
const qteCell = (v: number | null) => (v === null || v === undefined ? <span title="Cuve non renseignée" style={{ color: FT.textSub }}>n.d.</span> : n0.format(v));

/** Détail d'un point cliqué, affiché dans un modal (pagination serveur). */
function ZoomPanel({ z, D, onClose, filtres }: { z: ZoomReq; D: string; onClose: () => void; filtres: ProjectionFiltres }) {
  const region = z.region === "Parc" && filtres.region ? filtres.region : z.region;
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(15);
  const [tous, setTous] = useState(false);
  const q = useQuery({
    queryKey: ["stock-projection-zoom", z.type, z.jour, region, tous, page, limit, filtres.perimetre, filtres.mesure],
    queryFn: () => getStockProjectionZoom({ type: z.type, jour: z.jour, region, tous, page, limit, perimetre: filtres.perimetre || undefined, mesure: filtres.mesure }),
    placeholderData: (prev) => prev,
  });
  const d = q.data;
  const s = d?.resume ?? {};
  return (
    <Modal title={d?.titre ?? z.label} onClose={onClose} maxWidth={1240}>
      {z.type === "jour" && (
        <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, color: FT.textMid, marginBottom: 12 }}>
          <input type="checkbox" checked={tous} onChange={(e) => { setTous(e.target.checked); setPage(1); }} />
          Afficher tous les sites (pas seulement ceux avec un mouvement ou un écart)
        </label>
      )}
      {q.isError ? <ErrorState /> : !d ? <Skeleton h={220} /> : (
        <>
          {d.evolution && <Evolution e={d.evolution} jour={z.jour} portee={region && region !== "Parc" ? region : "tout le parc"} />}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
            {z.type === "seuil" && <>
              <Chip label="SITES SOUS LE SEUIL" value={n0.format(s.sites ?? 0)} tone={FT.orange} />
              <Chip label="DONT À SEC" value={n0.format(s.a_sec ?? 0)} tone={FT.red} />
              <Chip label="STOCK CE JOUR (PORTÉE)" value={L(s.stock_jour_l)} />
              <Chip label="SITES PROJETÉS" value={n0.format(s.sites_projetes ?? 0)} />
              <Chip label="À COMMANDER (CES SITES)" value={L(s.quantite_a_commander_l)} />
            </>}
            {z.type === "region" && <>
              <Chip label="À RAVITAILLER SOUS 7 J" value={n0.format(s.sites ?? 0)} tone={FT.orange} />
              <Chip label="IMMÉDIAT" value={n0.format(s.immediat ?? 0)} tone={FT.red} />
              <Chip label="SOUS 3 J" value={n0.format(s.sous_3j ?? 0)} />
              <Chip label="SOUS 7 J" value={n0.format(s.sous_7j ?? 0)} />
              <Chip label="À COMMANDER" value={L(s.quantite_a_commander_l)} />
              <Chip label="MESURE À CONFIRMER" value={n0.format(s.a_confirmer ?? 0)} />
            </>}
            {z.type === "jour" && <>
              <Chip label="LIVRÉ EYDON" value={L(s.eydon_l)} tone={FT.green} />
              <Chip label="LIVRÉ TOTAL" value={L(s.total_l)} tone={FT.green} />
              <Chip label="PONCTIONS" value={L(s.ponctions_l)} />
              <Chip label="CONSO DU PARC" value={L(s.conso_l)} tone={FT.blue} />
              <Chip label="RH MOYEN PAR GE" value={s.rh_moyen === null || s.rh_moyen === undefined ? nd : `${n2.format(s.rh_moyen)} h`} />
              <Chip label="SITES LIVRÉS" value={n0.format(s.sites_livres ?? 0)} />
              <Chip label="ÉCARTS < −50 L" value={n0.format(s.ecarts_50 ?? 0)} tone={(s.ecarts_50 ?? 0) > 0 ? FT.red : undefined} />
            </>}
          </div>
          {!d.results.length ? (
            <EmptyState icon={<Search size={18} />} title="Aucun site" subtitle={z.type === "jour" ? "Aucun mouvement ni écart ce jour-là. Cocher « Afficher tous les sites » pour la conso par site." : "Aucun site concerné."} />
          ) : (
            <div style={{ overflow: "auto", maxHeight: "55vh", border: `1px solid ${FT.border}`, borderRadius: 10, opacity: q.isFetching ? 0.6 : 1 }}>
              <table style={{ borderCollapse: "separate", borderSpacing: 0, width: "100%" }}>
                <thead><tr>
                  {(z.type === "jour"
                    ? ["Site", "Nom", "Région", "Rh [h]", "Conso [L]", "Livré EYDON [L]", "Livré TOTAL [L]", "Ponction [L]", "Stock fin de journée [L]", "Écart fuel/vols [L]"]
                    : [...(z.type === "region" ? ["Rang"] : []), "Site", "Nom", "Région", ...(z.type === "seuil" ? [`Stock le ${dm(z.jour!)} [L]`] : []), "Stock aujourd'hui [L]", "Seuil [L]",
                       "Conso [L/j]", "Date limite de commande", "Rupture projetée", "À commander [L]", "Priorité", "Mesure"]
                  ).map((h) => <Th key={h} label={h} style={th} />)}
                </tr></thead>
                <tbody>
                  {d.results.map((r) => z.type === "jour" ? (
                    <tr key={r.site_id}>
                      <td style={td}><SiteLien id={r.site_id} /></td><td style={{ ...td, textAlign: "left" }}>{r.site_name ?? nd}</td><td style={td}>{r.region ?? "Sans région"}</td>
                      <td style={td} title={r.rh_source ? `source : ${r.rh_source}` : "aucune donnée de marche"}>{num(r.rh, n1)}</td>
                      <td style={td}>{num(r.conso_l)}</td>
                      <td style={{ ...td, color: r.eydon_l ? FT.green : FT.textSub, fontWeight: r.eydon_l ? 700 : 400 }}>{n0.format(r.eydon_l)}</td>
                      <td style={{ ...td, color: r.total_l ? FT.green : FT.textSub, fontWeight: r.total_l ? 700 : 400 }}>{n0.format(r.total_l)}</td>
                      <td style={{ ...td, color: r.ponction_l ? FT.orange : FT.textSub }}>{n0.format(r.ponction_l)}</td>
                      <td style={{ ...td, fontWeight: 700 }}>{num(r.stock_fin_l)}</td>
                      <td style={{ ...td, color: r.ecart_l !== null && r.ecart_l < -50 ? FT.red : undefined, fontWeight: r.ecart_l !== null && r.ecart_l < -50 ? 700 : 400 }}>{num(r.ecart_l)}</td>
                    </tr>
                  ) : (
                    <tr key={r.site_id}>
                      {z.type === "region" && <td style={td}>{r.rang ?? "—"}</td>}
                      <td style={td}><SiteLien id={r.site_id} /></td><td style={{ ...td, textAlign: "left" }}>{r.site_name ?? nd}</td><td style={td}>{r.region ?? "Sans région"}</td>
                      {z.type === "seuil" && <td style={{ ...td, fontWeight: 700, color: r.a_sec ? FT.red : FT.orange }}>{r.a_sec ? "à sec" : n0.format(r.stock_jour_l)}</td>}
                      <td style={td}>{num(r.stock_l)}</td><td style={td}>{num(r.seuil_l)}</td><td style={td}>{num(r.conso_retenue_l_j, n1)}</td>
                      <td style={td}>{limiteCell(r, D)}</td>
                      <td style={td}>{(r.stock_l ?? 1) <= 0 ? <b style={{ color: FT.red }}>à sec</b> : r.date_rupture ? dmy(r.date_rupture) : "> 1 an"}</td>
                      <td style={{ ...td, fontWeight: 700 }}>{qteCell(r.quantite_a_commander_l)}</td>
                      <td style={td}><Prio p={r.priorite} /></td><td style={td}><Badge v={r.mesure} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {d.count > 0 && (
            <div style={{ marginTop: 10 }}>
              <Pager page={page} totalPages={Math.max(1, Math.ceil(d.count / limit))} hasPrev={page > 1} hasNext={page * limit < d.count}
                     onPrev={() => setPage(page - 1)} onNext={() => setPage(page + 1)} pageSize={limit} onPageSizeChange={(n) => { setLimit(n); setPage(1); }} pageSizeOptions={[15, 25, 50, 100]} />
            </div>
          )}
        </>
      )}
    </Modal>
  );
}

function PremiersSites({ d }: { d: StockProjectionDashboard }) {
  const t = d.top.slice(0, 5);
  if (!t.length) return null;
  return (
    <div style={{ background: FT.redL, border: `1px solid ${FT.red}33`, borderRadius: FT.radius, padding: "10px 14px", fontSize: 13, color: FT.text }}>
      <b>▶ À ravitailler en premier :</b>{" "}
      {t.map((r, i) => (
        <span key={r.site_id}>{i > 0 && "   ·   "}<b>{r.site_id}</b>{r.region ? ` (${r.region})` : ""} · {r.quantite_a_commander_l === null ? "qté n.d. (cuve non renseignée)" : `${n0.format(r.quantite_a_commander_l)} L`}</span>
      ))}
    </div>
  );
}

const th: CSSProperties = { position: "sticky", top: 0, zIndex: 1, background: FT.slateL, color: FT.text, fontSize: 10.5, fontWeight: 800, textAlign: "center", padding: "8px 8px", borderBottom: `1px solid ${FT.borderStrong}`, whiteSpace: "nowrap" };
const td: CSSProperties = { padding: "7px 8px", borderBottom: `1px solid ${FT.border}`, fontSize: 12, textAlign: "center", whiteSpace: "nowrap" };

function Top15({ d }: { d: StockProjectionDashboard }) {
  return (
    <Card>
      <div style={sectionTitle}>LES 15 SITES À RAVITAILLER EN PRIORITÉ — classés par marge avant la date limite de commande</div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: 0 }}>
          <thead><tr>{["Rang", "Site", "Nom", "Région", "Stock [L]", "Seuil [L]", "Auton. [j]", "Date limite de commande", "Rupture projetée", "À commander [L]", "Priorité", "Mes."].map((h) => <Th key={h} label={h} style={th} />)}</tr></thead>
          <tbody>
            {d.top.map((r) => (
              <tr key={r.site_id}>
                <td style={td}>{r.rang}</td><td style={td}><SiteLien id={r.site_id} /></td><td style={{ ...td, textAlign: "left" }}>{r.site_name ?? nd}</td>
                <td style={td}>{r.region ?? "Sans région"}</td><td style={td}>{num(r.stock_l)}</td><td style={td}>{num(r.seuil_l)}</td><td style={td}>{num(r.autonomie_j, n1)}</td>
                <td style={td}>{r.date_limite_commande ? (r.date_limite_commande < d.date_donnees ? <b style={{ color: FT.red }}>dépassée</b> : dmy(r.date_limite_commande)) : nd}</td>
                <td style={td}>{(r.stock_l ?? 1) <= 0 ? <b style={{ color: FT.red }}>à sec</b> : r.date_rupture ? dmy(r.date_rupture) : "> 1 an"}</td>
                <td style={td}>{r.quantite_a_commander_l === null ? <span title="Cuve non renseignée" style={{ color: FT.textSub }}>n.d.</span> : n0.format(r.quantite_a_commander_l)}</td>
                <td style={td}><Prio p={r.priorite} /></td>
                <td style={{ ...td, fontWeight: 800, color: r.mesure === "Fiable" ? "#2E9E6B" : r.mesure === "À confirmer" ? "#C98A12" : FT.textSub }} title={r.mesure ?? ""}>{r.mesure === "Fiable" ? "●" : "○"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ fontSize: 11.5, color: FT.textSub, marginTop: 8 }}>● mesure fiable · ○ mesure à confirmer</div>
    </Card>
  );
}

function Retenir({ d }: { d: StockProjectionDashboard }) {
  const marks = ["①", "②", "③", "④", "⑤", "⑥"];
  return (
    <Card>
      <div style={sectionTitle}>CE QU'IL FAUT RETENIR</div>
      <div style={{ display: "grid", gap: 6, fontSize: 13, color: FT.text }}>
        {d.retenir.map((t, i) => <div key={i}>{marks[i]} {t}</div>)}
      </div>
    </Card>
  );
}

function Lecture({ d }: { d: StockProjectionDashboard }) {
  const p = d.parametres;
  return (
    <Card>
      <div style={sectionTitle}>MODE DE LECTURE ET FRAÎCHEUR DES DONNÉES</div>
      <div style={{ display: "grid", gap: 6, fontSize: 12.5, color: FT.textMid, lineHeight: 1.5 }}>
        <div>Projection : stock du site à la date des données (stock jour par jour du « Fuel Deliveries Tracker ») diminué chaque jour de la conso journalière retenue, sans aucune livraison.</div>
        <div>Seuil de ravitaillement par site = {p.seuil_jours} jours d'autonomie × conso retenue, au moins {n0.format(p.seuil_min_l)} L.</div>
        <div>Conso retenue = Rh des 7 derniers jours × CPH du site (repli : conso du dernier bilan). Marge avant commande = jours avant le seuil − délai de ravitaillement ({p.delai_j} j) ; priorité : ≤ 0 immédiat, ≤ 3 j, ≤ 7 j, ≤ 14 j, &gt; 14 j.</div>
        <div>Mesure « À confirmer » : dernière mesure de stock de plus de {p.fraicheur_j} jours ou bilan passé sous zéro : la projection repose sur un stock incertain. Quantité à commander = au plus {p.commande_max_j} jours de conso, dans la limite de la cuve.</div>
        <div>Stock de départ : relevé le plus récent (registre stock validé ou stock final du dernier bilan), puis + livraisons ENOC (Truck / EYDON, Carte Total, ponctions) − conso, recalé sur la jauge finale de chaque ravitaillement. Un site sans aucun relevé est « stock inconnu », jamais compté à 0 L.</div>
        <div>Prix du litre : {d.prix_litre === null ? "non renseigné (valeurs en FCFA n.d.)" : `${n0.format(d.prix_litre)} FCFA`}. Calcul mis à jour automatiquement avec les données FMS et ENOC (cache 10 min).</div>
      </div>
    </Card>
  );
}

// ─── « Plus de détail » : les 3 tableaux ────────────────────────────────────

const VUES: { key: ProjectionVue; label: string; sub: string; icon: ReactNode }[] = [
  { key: "runtime", label: "DG RunTime Tracker", sub: "Temps de marche des GE, Rh par jour sur 41 jours", icon: <Clock3 size={20} /> },
  { key: "stock", label: "Fuel Stock Tracker", sub: "Seuils, priorité de ravitaillement, projection 30 jours", icon: <Fuel size={20} /> },
  { key: "livraisons", label: "Fuel Deliveries Tracker", sub: "Livraisons, conso et stock jour par jour", icon: <Truck size={20} /> },
];

function DetailModal({ onClose, onPick, autresVues = [], onVue }: { onClose: () => void; onPick: (v: ProjectionVue) => void; autresVues?: StockVue[]; onVue?: (key: string) => void }) {
  return (
    <Modal title="Plus de détail" onClose={onClose} maxWidth={640}>
      <div style={{ fontSize: 11, fontWeight: 800, color: FT.textSub, letterSpacing: ".04em", marginBottom: 8 }}>TABLEAUX DU FICHIER DE PROJECTION</div>
      <div style={{ display: "grid", gap: 10 }}>
        {VUES.map((v) => (
          <button key={v.key} type="button" onClick={() => onPick(v.key)}
                  style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", borderRadius: 12, border: `1px solid ${FT.border}`, background: FT.card, cursor: "pointer", textAlign: "left" }}>
            <span style={{ width: 40, height: 40, borderRadius: 10, background: FT.blueL, color: FT.blue, display: "grid", placeItems: "center", flexShrink: 0 }}>{v.icon}</span>
            <span><b style={{ display: "block", fontSize: 14, color: FT.text }}>{v.label}</b><span style={{ fontSize: 12.5, color: FT.textSub }}>{v.sub}</span></span>
          </button>
        ))}
      </div>
      {onVue && autresVues.length > 0 && <>
        <div style={{ fontSize: 11, fontWeight: 800, color: FT.textSub, letterSpacing: ".04em", margin: "18px 0 8px" }}>AUTRES ÉCRANS DE SUIVIS STOCK</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 8 }}>
          {autresVues.map((v) => (
            <button key={v.key} type="button" title={v.sub} onClick={() => { onVue(v.key); onClose(); }}
                    style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 12px", borderRadius: 10, border: `1px solid ${FT.border}`, background: FT.card, cursor: "pointer", textAlign: "left", fontSize: 13, fontWeight: 700, color: FT.text }}>
              <span style={{ color: FT.blue, display: "inline-flex" }}>{v.icon}</span>{v.label}
            </button>
          ))}
        </div>
      </>}
    </Modal>
  );
}

/** Tracker choisi, affiché directement sur la page (à la place du tableau de bord), avec retour au tableau de bord. */
function DetailPage({ vue, onVue, onBack, filtres }: { vue: ProjectionVue; onVue: (v: ProjectionVue) => void; onBack: () => void; filtres?: ProjectionFiltres }) {
  const cur = VUES.find((v) => v.key === vue)!;
  return (
    <Card>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
        <button type="button" onClick={onBack}
                style={{ height: 32, padding: "0 12px", borderRadius: 8, border: `1px solid ${FT.border}`, background: FT.card, color: FT.navy, fontWeight: 700, fontSize: 12.5, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}>
          <ArrowLeft size={14} /> Tableau de bord
        </button>
        <div style={{ fontSize: 15, fontWeight: 800, color: FT.text }}>{cur.label}</div>
        <span style={{ fontSize: 12, color: FT.textSub }}>{cur.sub}</span>
        <div role="group" aria-label="Choisir le tracker" style={{ display: "flex", gap: 6, marginLeft: "auto", flexWrap: "wrap" }}>
          {VUES.map((v) => (
            <button key={v.key} type="button" onClick={() => onVue(v.key)} aria-pressed={v.key === vue}
                    style={{ height: 32, padding: "0 12px", borderRadius: 999, border: `1px solid ${v.key === vue ? FT.navy : FT.border}`, background: v.key === vue ? FT.navy : FT.card, color: v.key === vue ? "#fff" : FT.textMid, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>
              {v.label}
            </button>
          ))}
        </div>
      </div>
      <DetailTable vue={vue} key={vue} initial={filtres} />
    </Card>
  );
}

const FILTRES: Record<ProjectionVue, { champ: "statut" | "priorite" | "mesure"; label: string; options: [string, string][] }[]> = {
  runtime: [{ champ: "statut", label: "Statut GE", options: [["OK", "OK"], ["À SURVEILLER", "À surveiller"], ["CRITIQUE", "Critique"], ["DONNÉES INSUFFISANTES", "Données insuffisantes"], ["SANS DONNÉE", "Sans donnée"]] }],
  stock: [
    { champ: "priorite", label: "Priorité", options: [["1", "1 · Immédiat"], ["2", "2 · Sous 3 j"], ["3", "3 · Sous 7 j"], ["4", "4 · Sous 14 j"], ["5", "5 · > 14 j"], ["6", "6 · Sans conso"], ["n.d.", "Stock inconnu"]] },
    { champ: "mesure", label: "Mesure", options: [["Fiable", "Fiable"], ["À confirmer", "À confirmer"]] },
  ],
  livraisons: [],
};

function DetailTable({ vue, initial }: { vue: ProjectionVue; initial?: ProjectionFiltres }) {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [search, setSearch] = useState("");
  const [region, setRegion] = useState(initial?.region ?? "");
  const [f, setF] = useState<Record<string, string>>(vue === "stock" && initial?.mesure && initial.mesure !== "Stock inconnu" ? { mesure: initial.mesure } : {});
  const q = useQuery({
    queryKey: ["stock-projection-detail", vue, page, limit, search, region, f],
    queryFn: () => getStockProjectionDetail({ vue, page, limit, search, region, ...f }),
    placeholderData: (prev) => prev,
  });
  const d = q.data;
  const sel: CSSProperties = { height: 34, borderRadius: 8, border: `1px solid ${FT.border}`, padding: "0 8px", fontSize: 13, background: FT.card, color: FT.text };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <label style={{ display: "flex", alignItems: "center", gap: 6, ...sel, minWidth: 220 }}>
          <Search size={14} color={FT.textSub} />
          <input aria-label="Rechercher un site" placeholder="Rechercher un site" value={search}
                 onChange={(e) => { setSearch(e.target.value); setPage(1); }} style={{ border: "none", outline: "none", fontSize: 13, width: "100%", background: "transparent", color: FT.text }} />
        </label>
        <select aria-label="Région" value={region} onChange={(e) => { setRegion(e.target.value); setPage(1); }} style={sel}>
          <option value="">Toutes les régions</option>
          {(d?.regions ?? []).map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
        {FILTRES[vue].map((fi) => (
          <select key={fi.champ} aria-label={fi.label} value={f[fi.champ] ?? ""} onChange={(e) => { setF({ ...f, [fi.champ]: e.target.value }); setPage(1); }} style={sel}>
            <option value="">{fi.label} : tous</option>
            {fi.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        ))}
        {d && <span style={{ fontSize: 12, color: FT.textSub, marginLeft: "auto" }}>{n0.format(d.count)} sites · données au {dmy(d.date_donnees)}</span>}
      </div>
      {q.isError ? <ErrorState /> : !d ? <Skeleton h={320} /> : !d.results.length ? (
        <EmptyState icon={<Search size={18} />} title="Aucun site" subtitle="Aucun site ne correspond aux filtres." />
      ) : (
        <div style={{ overflow: "auto", maxHeight: "70vh", border: `1px solid ${FT.border}`, borderRadius: 10, opacity: q.isFetching ? 0.6 : 1 }}>
          {vue === "runtime" && <RuntimeTable d={d} />}
          {vue === "stock" && <StockTable d={d} />}
          {vue === "livraisons" && <LivraisonsTable d={d} />}
        </div>
      )}
      {d && d.count > 0 && (
        <Pager page={page} totalPages={Math.max(1, Math.ceil(d.count / limit))} hasPrev={page > 1} hasNext={page * limit < d.count}
               onPrev={() => setPage(page - 1)} onNext={() => setPage(page + 1)} pageSize={limit} onPageSizeChange={(s) => { setLimit(s); setPage(1); }} />
      )}
    </div>
  );
}

const stickyId: CSSProperties = { position: "sticky", left: 0, background: FT.card, zIndex: 2, fontWeight: 700 };
const Ident = ({ r }: { r: ProjectionDetailRow }) => (
  <>
    <td style={{ ...td, ...stickyId }}><SiteLien id={r.site_id} /></td>
    <td style={{ ...td, textAlign: "left", maxWidth: 180, overflow: "hidden", textOverflow: "ellipsis" }} title={r.site_name ?? ""}>{r.site_name ?? nd}</td>
    <td style={td}>{r.region ?? "Sans région"}</td>
  </>
);
const HeadIdent = ({ top = 0 }: { top?: number }) => (
  <>
    <th scope="col" style={{ ...th, top, left: 0, zIndex: 4 }}>ID du site</th><th scope="col" style={{ ...th, top }}>Nom du site</th><th scope="col" style={{ ...th, top }}>Région O&M</th>
  </>
);

function RuntimeTable({ d }: { d: StockProjectionDetail }) {
  return (
    <table style={{ borderCollapse: "separate", borderSpacing: 0 }}>
      <thead><tr>
        <HeadIdent />
        {["Type de GE", "Fuel target [L/mois]", `Jours avec donnée FMS (sur ${d.jours.length})`, "Rh moyen de la fenêtre [h/j]", "Statut fonctionnement GE", "Rh moyen 7 derniers jours [h/j]", "Tendance 7 j vs fenêtre", "Target Rh [h/j]"].map((h) => <Th key={h} label={h} style={th} />)}
        {d.jours.map((j) => <th key={j} scope="col" style={th}>{dm(j)}</th>)}
      </tr></thead>
      <tbody>
        {d.results.map((r) => (
          <tr key={r.site_id}>
            <Ident r={r} />
            <td style={td}>{r.type_ge ?? nd}</td><td style={{ ...td, ...((r.target_l_mois ?? 0) < 0 ? remplir("rose") : {}) }}>{num(r.target_l_mois)}</td><td style={td}>{r.jours_fms}</td>
            <td style={td}>{num(r.rh_moy, n2)}</td><td style={{ ...td, ...ton(TON_GE, r.statut_ge) }}>{r.statut_ge ?? nd}</td><td style={{ ...td, fontWeight: 700 }}>{num(r.rh_7j, n2)}</td>
            <td style={td}>{pct(r.tendance_7j)}</td><td style={td}>{num(r.target_rh, n2)}</td>
            {(r.rh as (number | null)[]).map((v, i) => (
              <td key={i} style={{ ...td, ...echelleRh(v) }} title={`${dmy(d.jours[i])} · source : ${(r.rh_sources as (string | null)[])[i] ?? "aucune"}`}>{v === null ? "·" : n1.format(v)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function StockTable({ d }: { d: StockProjectionDetail }) {
  return (
    <table style={{ borderCollapse: "separate", borderSpacing: 0 }}>
      <thead><tr>
        <HeadIdent />
        {["Rang", "Cuve [L]", "Stock retenu [L]", "Date de la dernière mesure", "Source de la mesure", "Statut d'actualisation", "Alerte autonomie", "Seuil de ravitaillement [L]",
          "CPH [L/h]", "Rh retenu moyen [h/j]", "Conso journalière retenue [L/j]", "Origine de la conso", "Statut consommation", `Autonomie au ${dm(d.date_donnees)} [j]`,
          "Jours avant le seuil", "Date de passage sous le seuil", "Date limite de commande", "Marge avant commande [j]", "Date de rupture projetée",
          "Quantité à commander [L]", "Priorité de ravitaillement", "Mesure du stock"].map((h) => <Th key={h} label={h} style={th} />)}
        {d.jours_projection.map((j) => <th key={j} scope="col" style={th}>{dm(j)}</th>)}
      </tr></thead>
      <tbody>
        {d.results.map((r) => (
          <tr key={r.site_id}>
            <Ident r={r} />
            <td style={td}>{r.rang ?? "—"}</td><td style={td}>{num(r.capacite_l)}</td><td style={{ ...td, fontWeight: 700 }}>{num(r.stock_l)}</td>
            <td style={td}>{dmy(r.recale_le && r.recale_le > (r.ancre_date ?? "") ? r.recale_le : r.ancre_date) ?? nd}</td>
            <td style={{ ...td, textAlign: "left" }}>{r.recale_le && r.recale_le > (r.ancre_date ?? "") ? "Jauge finale de refueling" : r.ancre_source ?? nd}</td>
            <td style={{ ...td, ...ton(TON_ACTU, r.actualisation) }}>{r.actualisation ?? nd}</td><td style={{ ...td, ...(r.alerte === "À RAVITAILLER" ? remplir("rose") : {}) }}>{r.alerte ?? nd}</td><td style={td}>{num(r.seuil_l)}</td>
            <td style={td} title={r.cph_source ?? ""}>{num(r.cph_l_h, n2)}</td><td style={td}>{num(r.rh_7j, n2)}</td><td style={{ ...td, fontWeight: 700 }}>{num(r.conso_retenue_l_j, n1)}</td>
            <td style={{ ...td, textAlign: "left" }}>{r.conso_source ?? nd}</td><td style={{ ...td, ...ton(TON_CONSO, r.statut_conso) }}>{r.statut_conso ?? nd}</td>
            <td style={td}>{num(r.autonomie_j, n1)}</td><td style={td}>{num(r.jours_avant_seuil, n1)}</td><td style={td}>{dmy(r.date_passage_seuil) ?? nd}</td>
            <td style={td}>{dmy(r.date_limite_commande) ?? nd}</td><td style={td}>{num(r.marge_j, n1)}</td><td style={td}>{dmy(r.date_rupture) ?? nd}</td>
            <td style={{ ...td, fontWeight: 700 }}>{r.quantite_a_commander_l === null ? <span title="Cuve non renseignée" style={{ color: FT.textSub }}>n.d.</span> : n0.format(r.quantite_a_commander_l)}</td>
            <td style={{ ...td, ...(r.priorite && TON_PRIO[r.priorite[0]] ? remplir(TON_PRIO[r.priorite[0]], true) : {}) }}>{r.priorite ?? nd}</td>
            <td style={{ ...td, ...(r.mesure && TON_MESURE[r.mesure] ? remplir(TON_MESURE[r.mesure], true) : {}) }}>{r.mesure ?? nd}</td>
            {(r.projection as (number | null)[]).map((v, i) => (
              <td key={i} style={{ ...td, ...tonProjection(v, r.seuil_l) }}>{v === null ? "·" : n0.format(v)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const GRILLE: [string, string][] = [["grille_eydon", "Livré EYDON"], ["grille_total", "Livré TOTAL"], ["grille_ponction", "Ponction"], ["conso", "Conso [L]"], ["grille_stock", "Stock fin de journée [L]"], ["grille_ecart", "Écart fuel/vols [L]"]];

function LivraisonsTable({ d }: { d: StockProjectionDetail }) {
  return (
    <table style={{ borderCollapse: "separate", borderSpacing: 0 }}>
      <thead>
        <tr>
          <th colSpan={14} scope="colgroup" style={{ ...th, height: 33, boxSizing: "border-box", textAlign: "left" }}>RÉCAPITULATIF PAR SITE — fenêtre de {d.jours.length} jours</th>
          {d.jours.map((j) => <th key={j} colSpan={GRILLE.length} scope="colgroup" style={{ ...th, height: 33, boxSizing: "border-box", borderLeft: `2px solid ${FT.borderStrong}` }}>{dmy(j)}</th>)}
        </tr>
        <tr>
          <HeadIdent top={33} />
          {["Date du stock de départ", "Stock de départ [L]", "Source", "Livré EYDON (fenêtre) [L]", "Livré TOTAL (fenêtre) [L]", "Ponctions (fenêtre) [L]", "Jours avec livraison",
            "Date du dernier passage", "Jours depuis le dernier passage", "Total écart fuel/vols [L]", "Nb d'écarts < −50 L"].map((h) => <Th key={h} label={h} style={{ ...th, top: 33 }} />)}
          {d.jours.map((j) => GRILLE.map(([k, h], i) => <th key={j + k} scope="col" style={{ ...th, top: 33, fontWeight: 700, ...(i === 0 ? { borderLeft: `2px solid ${FT.borderStrong}` } : {}) }}>{h}</th>))}
        </tr>
      </thead>
      <tbody>
        {d.results.map((r) => (
          <tr key={r.site_id}>
            <Ident r={r} />
            <td style={td}>{dmy(r.ancre_date) ?? nd}</td><td style={td}>{num(r.ancre_stock_l)}</td><td style={{ ...td, textAlign: "left" }}>{r.ancre_source ?? nd}</td>
            <td style={{ ...td, ...tonLivraison(r.livre_eydon_l) }}>{num(r.livre_eydon_l)}</td><td style={{ ...td, ...tonLivraison(r.livre_total_l) }}>{num(r.livre_total_l)}</td>
            <td style={{ ...td, ...tonLivraison(r.ponctions_l) }}>{num(r.ponctions_l)}</td><td style={td}>{r.jours_avec_livraison}</td>
            <td style={td}>{dmy(r.dernier_passage) ?? nd}</td><td style={td}>{num(r.jours_depuis_passage)}</td>
            <td style={{ ...td, ...tonLivraison(r.ecart_total_l, true) }}>{num(r.ecart_total_l)}</td><td style={td}>{r.nb_ecarts_50}</td>
            {d.jours.map((j, di) => GRILLE.map(([k], i) => {
              const v = (r[k] as (number | null)[])[di];
              const zero = (k.startsWith("grille_") && k !== "grille_stock" && k !== "grille_ecart" && v === 0);
              return (
                <td key={j + k} style={{ ...td, ...(i === 0 ? { borderLeft: `2px solid ${FT.borderStrong}` } : {}), color: zero ? FT.border : k === "grille_stock" ? FT.text : undefined, fontWeight: k === "grille_stock" ? 700 : undefined, ...tonLivraison(v, k === "grille_ecart") }}>
                  {v === null ? "·" : zero ? "0" : n0.format(v)}
                </td>
              );
            }))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
