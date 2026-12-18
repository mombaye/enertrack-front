// Maquette « Suivis Consommations » (dossier SPEC_EnerTrack_Addendum, v1.1 du 17/12/2026), demandes du 18/12/2026 :
// même structure, mêmes blocs et mêmes KPI que la maquette ; seul le design (couleurs, polices) est celui de l'application.
// Aucune règle de calcul ici : chaque chiffre est une valeur de l'API, ou un comptage / une somme / une différence de ces
// valeurs. Une valeur absente s'affiche « n.d. », jamais 0. Ce que la maquette montre sans source dans EnerTrack (actions,
// circuit des pertes, gel J+3, prix du litre…) est affiché avec la mention « non disponible ».
import { Fragment, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import type { ConsoResponse, ConsoRow, DroitsFuel } from "@/services/fuelTracking";
import { FT } from "../theme";

type Alerte = "Conforme" | "En écart" | "Variation négative" | null | undefined;

// ─────────────────────────────── utilitaires d'affichage ───────────────────────────────
export const fr = (v: number | null | undefined, unite = "L", dec = 0) =>
  v === null || v === undefined || !Number.isFinite(v) ? "n.d."
    : `${v.toLocaleString("fr-FR", { minimumFractionDigits: dec, maximumFractionDigits: dec })}${unite ? ` ${unite}` : ""}`;
const signe = (v: number | null | undefined, unite = "L", dec = 0) => (v == null || !Number.isFinite(v) ? "n.d." : `${v > 0 ? "+" : v < 0 ? "−" : ""}${fr(Math.abs(v), unite, dec)}`);
const pct = (n: number, d: number) => (d ? `${Math.round((100 * n) / d)} %` : "n.d.");
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
export const moisLib = (m: string | null | undefined) => (m && /^\d{4}-\d{2}/.test(m) ? `${MOIS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}` : null);
const dateFr = (s: string | null | undefined) => (s ? new Date(s).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" }) : "n.d.");

export const card: CSSProperties = { border: FT.borderCrisp, background: FT.card, borderRadius: 14, boxShadow: FT.shadow, padding: "12px 14px" };
const th: CSSProperties = { textAlign: "left", fontSize: 11, fontWeight: 800, color: FT.textSub, textTransform: "uppercase", padding: "6px 8px", borderBottom: `1px solid ${FT.border}`, whiteSpace: "nowrap" };
const td: CSSProperties = { fontSize: 12.5, padding: "6px 8px", borderBottom: `1px solid ${FT.border}`, color: FT.text, verticalAlign: "top" };
const num: CSSProperties = { ...td, textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };
const lien: CSSProperties = { fontWeight: 800, color: FT.blue, background: "none", border: "none", cursor: "pointer", padding: 0, fontSize: 12.5 };
const grid = (min = 200): CSSProperties => ({ display: "grid", gridTemplateColumns: `repeat(auto-fit, minmax(${min}px, 1fr))`, gap: 10 });
const pill = (actif: boolean): CSSProperties => ({ fontSize: 12.5, fontWeight: 700, padding: "6px 12px", borderRadius: 999, border: `1px solid ${actif ? FT.navy : FT.border}`, background: actif ? FT.navy : FT.card, color: actif ? "#fff" : FT.textMid, cursor: "pointer" });
const bouton = (actif: boolean, principal = false): CSSProperties => ({ flex: "1 1 140px", minHeight: 40, borderRadius: 10, fontWeight: 700, fontSize: 13,
  border: actif ? (principal ? "none" : `1px solid ${FT.navy}`) : `1px solid ${FT.border}`, background: actif ? (principal ? FT.navy : FT.card) : FT.cardAlt,
  color: actif ? (principal ? "#fff" : FT.navy) : FT.textSub, cursor: actif ? "pointer" : "not-allowed" });

function Titre({ children, sub, right }: { children: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div style={{ display: "flex", gap: 10, alignItems: "flex-start", justifyContent: "space-between", marginBottom: 8, flexWrap: "wrap" }}>
      <div>
        <div style={{ fontSize: 14, fontWeight: 800, color: FT.text }}>{children}</div>
        {sub && <div style={{ fontSize: 12, color: FT.textSub, marginTop: 2 }}>{sub}</div>}
      </div>
      {right}
    </div>
  );
}

function Kpi({ label, value, sub, tone = FT.navy }: { label: string; value: string; sub?: ReactNode; tone?: string }) {
  return (
    <div style={{ ...card, minWidth: 0 }}>
      <div style={{ fontSize: 11, fontWeight: 800, color: FT.textSub, textTransform: "uppercase" }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 800, color: tone, marginTop: 4, fontVariantNumeric: "tabular-nums" }}>{value}</div>
      {sub && <div style={{ fontSize: 11.5, color: FT.textSub, marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

function Note({ children, tone = FT.blueL }: { children: ReactNode; tone?: string }) {
  return <div role="note" style={{ ...card, boxShadow: "none", background: tone, fontSize: 12.5, color: FT.textMid }}>{children}</div>;
}

function Badge({ statut }: { statut: string | null | undefined }) {
  const s = statut === "CERTIFIE" ? { t: "✓ Certifié", c: FT.green, b: FT.greenL } : statut === "NON_CERTIFIE" ? { t: "✕ Non certifié", c: FT.red, b: FT.redL }
    : { t: "○ Non calculable", c: FT.textMid, b: FT.cardAlt };
  return <span style={{ padding: "1px 8px", borderRadius: 999, background: s.b, color: s.c, fontWeight: 700, fontSize: 12, whiteSpace: "nowrap" }}>{s.t}</span>;
}

/** Valeurs d'un site lues dans la ligne de l'API (aucun calcul de règle). */
export function valeursSite(r: ConsoRow) {
  const av = r.analyse_variation, rv = r.ravitaillement, et = r.estimation_theorique;
  const theo = av?.conso_theorique_retenue_l ?? null;
  const retenue = av?.variation_l ?? null;                                        // conso retenue (pertes qualifiées déduites)
  const pertesQ = rv && (rv.vole_retenu_l != null || rv.vidange_retenu_l != null) ? (rv.vole_retenu_l ?? 0) + (rv.vidange_retenu_l ?? 0) : null;
  const brute = retenue == null ? null : retenue + (pertesQ ?? 0);                 // variation avant déduction des pertes
  const pertesP = rv && (rv.vole_l != null || rv.fuite_l != null) ? (rv.vole_l ?? 0) + (rv.fuite_l ?? 0) : null;   // vols / fuites ENOC
  return {
    theo, retenue, brute, pertesQ, pertesP, ecart: av?.certification?.ecart_l ?? (theo != null && retenue != null ? theo - retenue : null),
    seuil: av?.certification?.seuil_l ?? av?.tolerance_l ?? null, statut: av?.certification?.statut ?? null, motif: av?.certification?.motif ?? av?.alerte_motif ?? null,
    region: r.inventaire?.region ?? r.zone ?? null, typeGe: et?.type_ge ?? r.modele_ge ?? null, kw: et?.prp_kw?.[0] ?? null,
    heures: et?.tm_retenu_h ?? r.cph?.runtime_h ?? null, srcH: et?.tm_source ?? r.cph?.runtime_source ?? null, cph: et?.cph_l_h ?? r.cph?.cph_l_h ?? null,
  };
}

function csv(nom: string, entetes: string[], lignes: Array<Array<string | number | null | undefined>>) {
  const esc = (x: string | number | null | undefined) => { const t = x == null ? "" : String(x); return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const blob = new Blob(["﻿" + [entetes, ...lignes].map((l) => l.map(esc).join(";")).join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nom; a.click(); URL.revokeObjectURL(a.href);
}

// ─────────────────────────────── En-tête, glossaire, bandeau « tous les sites » ───────────────────────────────
const GLOSSAIRE: Array<[string, string]> = [
  ["Conso théorique", "Heures de marche retenues × CPH du GE à sa charge réelle. C'est le modèle de référence."],
  ["Variation de stock", "Stock début + livraisons + ajouts − retraits − stock fin entre deux relevés : la conso mesurée."],
  ["Écart", "Théorique − variation de stock. Négatif : on a consommé plus que le modèle."],
  ["Certifié", "|écart| ≤ max(50 L ; 5 %) et, sous 100 L de théorique, ratio variation / théorique entre 0,5 et 1,5."],
  ["Non certifié", "Écart hors seuil ou variation négative. Une action est ouverte avec un responsable et une échéance."],
  ["Non calculable", "Théorique ou variation impossible à calculer : donnée manquante, traitée en qualité des données."],
  ["Variation négative", "Le stock a augmenté plus que les livraisons saisies : livraison absente d'ENOC ou relevé faux."],
  ["CPH", "Consommation par heure du GE (L/h), lue sur la courbe constructeur à la charge réelle."],
  ["Heures retenues", "Source choisie parmi 5 : index FMS, compteur contrôleur, relevé terrain, alarme day_dg_on, redresseur."],
];

export function EnteteMaquette({ d, vue, onActualiser, onExport, exportBusy }: { d: ConsoResponse | undefined; vue: string; onActualiser: () => void; onExport: () => void; exportBusy: boolean }) {
  const [glo, setGlo] = useState(false);
  const mois = moisLib(d?.vue_ensemble?.mois ?? d?.kpis_closing?.mois) ?? d?.periode?.libelle ?? "n.d.";
  const per = d?.periode;
  const fil = ({ analyste: "", analyses: "Synthèse des analyses", inventaire: "Synthèse par rubrique", direction: "Vue Direction" } as Record<string, string>)[vue] ?? "";
  return (
    <header style={{ ...card, display: "grid", gap: 8 }}>
      <div style={{ fontSize: 11.5, color: FT.textSub, fontWeight: 700 }}>Fuel · Carburant des groupes › Suivis Consommations{fil ? ` › ${fil}` : ""}</div>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, justifyContent: "space-between" }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: FT.text }}>Suivis Consommations — {mois}</h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 4, fontSize: 12 }}>
            <span style={{ padding: "2px 8px", borderRadius: 999, background: d?.fraicheur?.perime ? FT.orangeL : FT.greenL, color: FT.textMid }}>Snowflake · {dateFr(d?.fraicheur?.snowflake_derniere_date)}</span>
            <span style={{ padding: "2px 8px", borderRadius: 999, background: FT.cardAlt, color: FT.textMid }}>ENOC · voir « Sources » dans Configuration</span>
            <span style={{ color: FT.textSub }}>Période : {per?.personnalisee ? `relevés du ${dateFr(per.personnalisee.releve_initial)} au ${dateFr(per.personnalisee.releve_final)}` : per ? `du ${dateFr(per.debut)} au ${dateFr(per.fin)}, relevés selon les sites` : "n.d."}</span>
          </div>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button type="button" onClick={onActualiser} style={pill(false)}>Actualiser</button>
          <button type="button" onClick={onExport} disabled={exportBusy} style={pill(true)}>{exportBusy ? "Export…" : "Exporter la clôture"}</button>
          <button type="button" onClick={() => setGlo((g) => !g)} aria-expanded={glo} style={pill(false)}>ⓘ Glossaire des indicateurs</button>
        </div>
      </div>
      {glo && (
        <dl style={{ ...grid(260), margin: 0 }}>
          {GLOSSAIRE.map(([t, def]) => (
            <div key={t} style={{ border: `1px solid ${FT.border}`, borderRadius: 10, padding: "8px 10px" }}>
              <dt style={{ fontWeight: 800, fontSize: 12.5, color: FT.text }}>{t}</dt><dd style={{ margin: "2px 0 0", fontSize: 12, color: FT.textMid }}>{def}</dd>
            </div>
          ))}
        </dl>
      )}
    </header>
  );
}

/** Bandeau affiché quand la liste de tous les sites n'est pas (encore) là ou qu'elle est tronquée par la borne serveur. */
export function EtatTousSites({ loading, error, rows, total }: { loading: boolean; error: boolean; rows: ConsoRow[] | undefined; total: number | undefined }) {
  if (loading && !rows) return <div role="status" style={{ ...card, color: FT.textSub, fontSize: 12.5 }}>Chargement de tous les sites de la période…</div>;
  if (error && !rows) return <div role="alert" style={{ ...card, color: FT.red, fontSize: 12.5 }}>Liste des sites indisponible : cette partie ne peut pas être affichée.</div>;
  if (rows && total != null && rows.length < total)
    return <Note tone={FT.orangeL}>Calcul sur {rows.length.toLocaleString("fr-FR")} sites sur {total.toLocaleString("fr-FR")} (limite de 1 000 sites par lecture) : resserrer les filtres.</Note>;
  return null;
}

// ─────────────────────────────── « Sites qui composent le chiffre » (drill) ───────────────────────────────
export type DrillKey = "cert" | "ecart" | "neg" | "ncalc" | "vole";
const DRILL_TITRES: Record<DrillKey, string> = { cert: "Certifiés automatiquement", ecart: "Non certifiés · écart hors seuil", neg: "Non certifiés · variation négative",
  ncalc: "Non calculables", vole: "Quantité probablement volée" };

export function drillSites(rows: ConsoRow[], key: DrillKey) {
  const out = rows.map((r) => ({ r, v: valeursSite(r) })).filter(({ v, r }) => {
    if (key === "cert") return v.statut === "CERTIFIE";
    if (key === "ncalc") return v.statut === "NON_CALCULABLE" || (!v.statut && (v.theo == null || v.retenue == null));
    if (key === "neg") return v.statut === "NON_CERTIFIE" && v.retenue != null && v.retenue < 0;
    if (key === "ecart") return v.statut === "NON_CERTIFIE" && !(v.retenue != null && v.retenue < 0);
    return (r.ravitaillement?.vole_l ?? 0) > 0;
  }).map(({ r, v }) => ({ r, v, dernier: key === "vole" ? r.ravitaillement?.vole_l ?? null : v.ecart }));
  return out.sort((a, b) => Math.abs(b.dernier ?? 0) - Math.abs(a.dernier ?? 0));
}

export function DrillSites({ cle, rows, onClose, onSite }: { cle: DrillKey; rows: ConsoRow[] | undefined; onClose: () => void; onSite: (r: ConsoRow) => void }) {
  const [q, setQ] = useState("");
  const [reg, setReg] = useState("");
  const liste = useMemo(() => (rows ? drillSites(rows, cle) : []), [rows, cle]);
  const regions = [...new Set(liste.map((x) => x.v.region).filter(Boolean) as string[])].sort();
  const vis = liste.filter((x) => (!reg || x.v.region === reg) && (!q || `${x.r.site_id} ${x.r.site_name ?? ""}`.toLowerCase().includes(q.toLowerCase())));
  const dern = cle === "vole" ? "Volé (L)" : "Écart (L)";
  return (
    <div role="dialog" aria-modal="true" aria-label={`Sites qui composent le chiffre : ${DRILL_TITRES[cle]}`} onClick={onClose}
      style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.35)", zIndex: 60, display: "grid", placeItems: "center", padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ ...card, width: "min(880px, 100%)", maxHeight: "86vh", display: "grid", gridTemplateRows: "auto auto 1fr auto", gap: 8 }}>
        <Titre sub={rows ? `${liste.length.toLocaleString("fr-FR")} sites` : "Chargement…"} right={<button type="button" onClick={onClose} aria-label="Fermer" style={{ ...lien, fontSize: 18, color: FT.textSub }}>×</button>}>
          Sites qui composent le chiffre — {DRILL_TITRES[cle]}
        </Titre>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input aria-label="Rechercher" placeholder="⌕ Rechercher" value={q} onChange={(e) => setQ(e.target.value)} style={{ fontSize: 12.5, padding: "6px 8px", borderRadius: 8, border: `1px solid ${FT.border}` }} />
          <select aria-label="Région" value={reg} onChange={(e) => setReg(e.target.value)} style={{ fontSize: 12.5, padding: "6px 8px", borderRadius: 8, border: `1px solid ${FT.border}` }}>
            <option value="">Région ▾</option>{regions.map((x) => <option key={x}>{x}</option>)}
          </select>
          <button type="button" style={pill(false)} onClick={() => csv(`sites_${cle}.csv`, ["Site", "Nom", "Région", "Théorique (L)", "Variation (L)", dern],
            vis.map((x) => [x.r.site_id, x.r.site_name, x.v.region, x.v.theo, x.v.retenue, x.dernier]))}>⤓ Exporter</button>
        </div>
        <div style={{ overflow: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr><th style={th}>Site</th><th style={th}>Région</th><th style={{ ...th, textAlign: "right" }}>Théorique (L)</th><th style={{ ...th, textAlign: "right" }}>Variation (L)</th><th style={{ ...th, textAlign: "right" }}>{dern}</th></tr></thead>
            <tbody>
              {vis.slice(0, 300).map((x) => (
                <tr key={x.r.site_id}>
                  <td style={td}><button type="button" style={lien} onClick={() => onSite(x.r)}>{x.r.site_id}</button><div style={{ fontSize: 11.5, color: FT.textSub }}>{x.r.site_name ?? ""}</div></td>
                  <td style={td}>{x.v.region ?? "—"}</td><td style={num}>{fr(x.v.theo, "", 1)}</td><td style={num}>{fr(x.v.retenue, "", 1)}</td><td style={num}>{fr(x.dernier, "", 1)}</td>
                </tr>
              ))}
              {rows && vis.length === 0 && <tr><td colSpan={5} style={{ ...td, color: FT.textSub }}>Aucun site.</td></tr>}
            </tbody>
          </table>
        </div>
        <div style={{ fontSize: 11.5, color: FT.textSub }}>Triés par impact. Cliquer sur un site ouvre sa fiche.{vis.length > 300 ? " 300 premiers affichés : utiliser la recherche." : ""}</div>
      </div>
    </div>
  );
}

// ─────────────────────────────── Onglet « Certification » : règles, simulateur, théorique vs variation ───────────────────────────────
type Params = { sF: number; sP: number; gOn: boolean; gMin: number; rMin: number; rMax: number };
const REGLE: Params = { sF: 50, sP: 5, gOn: true, gMin: 100, rMin: 0.5, rMax: 1.5 };

/** Simulation d'affichage seulement : ne change aucun statut enregistré. */
export function simuler(paires: Array<[number, number]>, p: Params) {
  let c = 0, e = 0, n = 0;
  for (const [L, d] of paires) {
    if (d < 0) { n++; continue; }
    let ok = L === 0 ? d === 0 : Math.abs(L - d) <= Math.max(p.sF, (p.sP / 100) * L);
    if (ok && p.gOn && L > 0 && L < p.gMin) { const ratio = d / L; ok = ratio >= p.rMin && ratio <= p.rMax; }
    if (ok) c++; else e++;
  }
  return { c, e, n };
}

export function OngletCertification({ d, rows, peutProposer }: { d: ConsoResponse | undefined; rows: ConsoRow[] | undefined; peutProposer: boolean }) {
  const [p, setP] = useState<Params>(REGLE);
  const paires = useMemo(() => (rows ?? []).map((r) => valeursSite(r)).filter((v) => v.theo != null && v.retenue != null).map((v) => [v.theo!, v.retenue!] as [number, number]), [rows]);
  const nx = (rows?.length ?? 0) - paires.length;
  const base = simuler(paires, REGLE), cur = simuler(paires, p);
  const total = Math.max(1, rows?.length ?? 0);
  const moved = Math.abs(cur.c - base.c);
  const msg = moved === 0 ? `Avec ces paramètres, la règle donne le même résultat que la règle en vigueur : ${cur.c} sites certifiés sur ${rows?.length ?? 0}.`
    : `${moved} sites ${cur.c < base.c ? "perdent" : "gagnent"} le statut « certifié » par rapport à la règle en vigueur (${base.c} → ${cur.c}). ${cur.c < base.c ? "Ils rejoindraient la liste des sites à traiter." : "Vérifier qu'on ne certifie pas des écarts réels."}`;
  const champ = (lib: string, k: keyof Params, unite: string, step: number, min: number, max: number) => (
    <label style={{ display: "grid", gap: 3, fontSize: 12, color: FT.textMid }}>
      <span>{lib} <b style={{ color: FT.text }}>{String(p[k]).replace(".", ",")} {unite}</b></span>
      <input type="range" min={min} max={max} step={step} value={Number(p[k])} disabled={k !== "sF" && k !== "sP" && !p.gOn}
        onChange={(e) => setP((o) => ({ ...o, [k]: Number(e.target.value) }))} />
    </label>
  );
  const a = d?.kpis_closing?.analyse;
  const regle = d?.vue_ensemble?.certification.regle;
  const tuiles: Array<[string, number, string, string]> = [
    ["Certifiés", cur.c, FT.green, cur.c === base.c ? "=" : `${cur.c > base.c ? "+" : "−"}${Math.abs(cur.c - base.c)}`],
    ["Non certifiés · écart", cur.e, FT.red, cur.e === base.e ? "=" : `${cur.e > base.e ? "+" : "−"}${Math.abs(cur.e - base.e)}`],
    ["Variation négative", cur.n, FT.orange, "indépendant du seuil"], ["Non calculables", nx, FT.textSub, "indépendant du seuil"],
  ];
  return (
    <section aria-label="Certification" style={{ display: "grid", gap: 10 }}>
      <div style={card}>
        <Titre sub={regle ? `Règle en vigueur : ${regle}` : undefined}>Règles de certification de la variation de stock</Titre>
        <div style={grid(220)}>
          {[["1 · Certifié automatiquement", "|théorique − variation| ≤ max(50 L ; 5 % de la théorique), et la règle 2 si le site consomme peu.", FT.green],
            ["2 · Garde-fou petits sites", "Si théorique < 100 L : certifié seulement si 0,5 ≤ variation / théorique ≤ 1,5. Évite de certifier 70 L mesurés pour 20 L théoriques.", FT.blue],
            ["3 · Non certifié", "Écart hors seuil, ratio hors bornes ou variation négative. Motif affiché sur chaque site. Certification manuelle possible, justification obligatoire.", FT.red],
            ["4 · Non calculable", "Pas de théorique ou pas de variation : donnée manquante, pas un écart. Traité dans « Qualité des données ».", FT.textSub]].map(([t, x, c]) => (
            <div key={t} style={{ border: `1px solid ${FT.border}`, borderLeft: `4px solid ${c}`, borderRadius: 10, padding: "8px 10px" }}>
              <div style={{ fontWeight: 800, fontSize: 12.5, color: FT.text }}>{t}</div><div style={{ fontSize: 12, color: FT.textMid, marginTop: 2 }}>{x}</div>
            </div>
          ))}
        </div>
        <div style={{ fontSize: 12, color: FT.textMid, marginTop: 8 }}>🔒 <b>Gel à l'envoi Finance (J+3)</b> : les statuts et litres envoyés sont figés. Un relevé arrivé après l'envoi crée une régularisation sur le mois suivant, jamais une modification du mois envoyé. <i>(Gel non disponible dans EnerTrack à ce jour.)</i></div>
      </div>

      <div style={card}>
        <Titre sub="Modifier la règle et voir combien de sites changent de statut avant de la valider. Simulation à l'écran : aucun statut n'est modifié.">Simulateur de seuils</Titre>
        {!rows ? <div style={{ color: FT.textSub, fontSize: 12.5 }}>Chargement des sites…</div> : (
          <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
            <div style={{ display: "grid", gap: 8 }}>
              {champ("Seuil fixe", "sF", "L", 10, 0, 300)}
              {champ("Seuil en % de la théorique", "sP", "%", 1, 0, 30)}
              <label style={{ fontSize: 12.5, fontWeight: 700 }}><input type="checkbox" checked={p.gOn} onChange={() => setP((o) => ({ ...o, gOn: !o.gOn }))} /> Garde-fou petits sites</label>
              {champ("Théorique en dessous de", "gMin", "L", 10, 0, 500)}
              {champ("Ratio variation / théorique minimum", "rMin", "", 0.05, 0, 1)}
              {champ("Ratio variation / théorique maximum", "rMax", "", 0.05, 1, 3)}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" style={bouton(true)} onClick={() => setP(REGLE)}>Revenir à la règle en vigueur</button>
                <button type="button" style={bouton(false, true)} disabled title={peutProposer ? "Nouvelle version de la règle : à créer dans l'administration (regle_certification)" : "Réservé à l'Energy Desk"}>Proposer cette règle (validation Energy Desk)</button>
              </div>
            </div>
            <div style={{ display: "grid", gap: 8, alignContent: "start" }}>
              <div style={grid(130)}>
                {tuiles.map(([l, n, c, dl]) => (
                  <div key={l} style={{ border: `1px solid ${FT.border}`, borderTop: `4px solid ${c}`, borderRadius: 10, padding: "8px 10px" }}>
                    <div style={{ fontSize: 11.5, color: FT.textMid, fontWeight: 700 }}>{l}</div>
                    <div style={{ fontSize: 22, fontWeight: 800, color: c }}>{n.toLocaleString("fr-FR")}</div>
                    <div style={{ fontSize: 11, color: FT.textSub }}>{dl}</div>
                  </div>
                ))}
              </div>
              <div aria-hidden style={{ display: "flex", height: 12, borderRadius: 6, overflow: "hidden", background: FT.cardAlt }}>
                {([[cur.c, FT.green], [cur.e, FT.red], [cur.n, FT.orange], [nx, "#CBD3E1"]] as Array<[number, string]>).map(([n, c], i) => <div key={i} style={{ width: `${(100 * n) / total}%`, background: c }} />)}
              </div>
              <div style={{ fontSize: 12.5, color: FT.text }}>{msg}</div>
              <div style={{ fontSize: 11.5, color: FT.textSub }}>À savoir : simulation sur les {paires.length.toLocaleString("fr-FR")} sites qui ont une théorique et une variation ({rows.length.toLocaleString("fr-FR")} sites au total). Statut enregistré par l'API : {d?.vue_ensemble?.certification.certifies ?? "n.d."} certifiés.</div>
            </div>
          </div>
        )}
      </div>

      <div style={card}>
        <Titre sub="Seuil : max(50 L ; 5 % de la théorique) · chaque site compté une seule fois">Conso théorique face à la variation de stock</Titre>
        {!a ? <div style={{ fontSize: 12.5, color: FT.textSub }}>n.d. pour cette période.</div> : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr><th style={th}>Groupe de sites</th>{["Sites", "Théorique (L)", "Variation (L)", "Écart (L)"].map((h) => <th key={h} style={{ ...th, textAlign: "right" }}>{h}</th>)}</tr></thead>
            <tbody>
              {a.groupes.map((g) => (
                <tr key={g.libelle}><td style={td}>{g.libelle}</td><td style={num}>{g.sites.toLocaleString("fr-FR")}</td><td style={num}>{fr(g.conso_theorique_l, "")}</td><td style={num}>{fr(g.variation_l, "")}</td><td style={num}>{signe(g.delta_l, "")}</td></tr>
              ))}
              {a.meme_perimetre && (
                <tr style={{ background: FT.cardAlt, fontWeight: 800 }}>
                  <td style={td}>Même périmètre{a.meme_perimetre.variation_pct_theorique != null ? ` — la variation vaut ${Math.round(a.meme_perimetre.variation_pct_theorique)} % de la théorie` : ""}</td>
                  <td style={num}>{a.meme_perimetre.sites.toLocaleString("fr-FR")}</td><td style={num}>{fr(a.meme_perimetre.conso_theorique_l, "")}</td><td style={num}>{fr(a.meme_perimetre.variation_l, "")}</td><td style={num}>{signe(a.meme_perimetre.delta_l, "")}</td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}

// ─────────────────────────────── Onglet « Répartition » : consommations ventilées par colonne ───────────────────────────────
type DimRep = { id: string; label: string; get: (r: ConsoRow) => string | null | undefined; filtre?: string };
const DIMS_REP: DimRep[] = [
  { id: "region", label: "Région O&M", get: (r) => r.zone, filtre: "zone" },
  { id: "racc", label: "On-Grid / Off-Grid", get: (r) => r.inventaire?.on_grid },
  { id: "type", label: "Type de GE", get: (r) => r.estimation_theorique?.type_ge ?? r.modele_ge, filtre: "type_ge" },
  { id: "src", label: "Source du temps de marche", get: (r) => r.estimation_theorique?.tm_source ?? r.cph?.runtime_source },
  { id: "cat", label: "Catégorie EnerTrack", get: (r) => r.typologie, filtre: "typologie" },
  { id: "tfact", label: "Typologie facturée", get: (r) => r.inventaire?.typologie_facturee },
  { id: "tcible", label: "Typologie cible contractuelle", get: (r) => r.inventaire?.typologie_cible },
  { id: "io", label: "Indoor / Outdoor", get: (r) => r.inventaire?.indoor_outdoor },
  { id: "fab", label: "Fabricant GE", get: (r) => r.estimation_theorique?.fabricant_ge, filtre: "fabricant_ge" },
  { id: "energie", label: "Configuration énergétique", get: (r) => r.typologie_energie, filtre: "typologie_energie" },
  { id: "zur", label: "Zone (Urbain / Rural)", get: (r) => r.inventaire?.zone_urbain_rural },
  { id: "tsite", label: "Type de site", get: (r) => r.inventaire?.type_site },
  { id: "treelle", label: "Typologie réelle", get: (r) => r.inventaire?.typologie_reelle },
  { id: "tsimple", label: "Typo simple", get: (r) => r.inventaire?.typo_simple },
  { id: "tfstd", label: "Typologie facturée standard", get: (r) => r.inventaire?.typologie_facturee_standard },
  { id: "sfge", label: "Statut site facturé avec ou sans GE", get: (r) => r.inventaire?.statut_facture_ge },
];
const DIMS_A_BRANCHER: string[] = [];

export function OngletRepartition({ rows, onFiltre }: { rows: ConsoRow[]; onFiltre: (cle: string, valeur: string) => void }) {
  const [dim, setDim] = useState("region");
  const D = DIMS_REP.find((x) => x.id === dim) ?? DIMS_REP[0];
  const { lignes, tot } = useMemo(() => {
    const m = new Map<string, { n: number; th: number; v: number; neg: number; thR: number; vR: number }>();
    for (const r of rows) {
      const k = D.get(r) || "Non renseigné";
      const e = m.get(k) ?? { n: 0, th: 0, v: 0, neg: 0, thR: 0, vR: 0 };
      const v = valeursSite(r);
      e.n++;
      if (v.retenue != null && v.retenue < 0) e.neg++;
      else {
        if (v.theo != null) e.th += v.theo;
        if (v.retenue != null) e.v += v.retenue;
        if (v.theo != null && v.retenue != null) { e.thR += v.theo; e.vR += v.retenue; }
      }
      m.set(k, e);
    }
    const l = [...m.entries()].map(([k, e]) => ({ k, ...e })).sort((x, y) => y.th - x.th);
    const t = l.reduce((s, e) => ({ n: s.n + e.n, th: s.th + e.th, v: s.v + e.v, neg: s.neg + e.neg, thR: s.thR + e.thR, vR: s.vR + e.vR }), { n: 0, th: 0, v: 0, neg: 0, thR: 0, vR: 0 });
    return { lignes: l, tot: t };
  }, [rows, D]);
  const ratio = (e: { thR: number; vR: number }) => (e.thR > 0 ? `${Math.round((100 * e.vR) / e.thR)} %` : "n.d.");
  const maxTh = Math.max(1, ...lignes.map((e) => e.th));
  return (
    <section aria-label="Répartition" style={card}>
      <Titre sub="Conso théorique et variation de stock ventilées selon la colonne choisie" right={<span style={{ fontSize: 12, color: FT.textSub }}>{rows.length.toLocaleString("fr-FR")} sites</span>}>Répartition des consommations</Titre>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
        <label style={{ fontSize: 12.5 }}>Répartir par{" "}
          <select value={dim} onChange={(e) => setDim(e.target.value)} style={{ fontSize: 12.5, padding: "4px 8px", borderRadius: 8, border: `1px solid ${FT.border}` }}>
            {DIMS_REP.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
            {DIMS_A_BRANCHER.map((x) => <option key={x} disabled>{x} (à brancher)</option>)}
          </select>
        </label>
        {DIMS_REP.slice(0, 5).map((x) => <button key={x.id} type="button" aria-pressed={dim === x.id} onClick={() => setDim(x.id)} style={pill(dim === x.id)}>{x.label}</button>)}
      </div>
      <div style={{ overflow: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th style={th}>{D.label}</th>{["Sites", "Théorique (L)", "Variation (L)", "Écart (L)", "Variation / théo", "Part du théorique"].map((h) => <th key={h} style={{ ...th, textAlign: "right" }}>{h}</th>)}</tr></thead>
          <tbody>
            {lignes.map((e) => (
              <tr key={e.k} onClick={D.filtre && e.k !== "Non renseigné" ? () => onFiltre(D.filtre!, e.k) : undefined} style={{ cursor: D.filtre ? "pointer" : "default" }}
                title={D.filtre ? "Filtrer la liste « Sites à traiter »" : undefined}>
                <td style={{ ...td, fontWeight: 700 }}>{e.k}</td><td style={num}>{e.n.toLocaleString("fr-FR")}</td><td style={num}>{fr(e.th, "")}</td><td style={num}>{fr(e.v, "")}</td>
                <td style={num}>{signe(e.th - e.v, "")}</td>
                <td style={{ ...num, color: e.thR > 0 && (e.vR / e.thR < 0.8 || e.vR / e.thR > 1.2) ? FT.red : FT.text }}>{ratio(e)}</td>
                <td style={{ ...td, minWidth: 140 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <div style={{ flex: 1, height: 8, background: FT.cardAlt, borderRadius: 4 }}><div style={{ width: `${(100 * e.th) / maxTh}%`, height: 8, borderRadius: 4, background: FT.blue }} /></div>
                    <span style={{ fontSize: 12, fontVariantNumeric: "tabular-nums" }}>{tot.th ? `${((100 * e.th) / tot.th).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %` : "n.d."}</span>
                  </div>
                </td>
              </tr>
            ))}
            <tr style={{ background: FT.cardAlt, fontWeight: 800 }}>
              <td style={td}>Total</td><td style={num}>{tot.n.toLocaleString("fr-FR")}</td><td style={num}>{fr(tot.th, "")}</td><td style={num}>{fr(tot.v, "")}</td><td style={num}>{signe(tot.th - tot.v, "")}</td><td style={num}>{ratio(tot)}</td><td style={td} />
            </tr>
          </tbody>
        </table>
      </div>
      <div style={{ fontSize: 12, color: FT.textMid, marginTop: 8, display: "grid", gap: 3 }}>
        <b style={{ color: FT.text }}>Lecture</b>
        <span>Variation / théo = variation de stock ÷ conso théorique, sur les sites qui ont les deux et une variation positive. Sous 80 % : la théorie est trop haute ou du fuel manque au bilan ; au-dessus de 120 % : heures ou puissance sous-estimées, ou pertes.</span>
        <span>Les variations négatives ({tot.neg.toLocaleString("fr-FR")} sites) sont exclues des sommes : livraison absente d'ENOC ou relevé faux.</span>
        <span>{D.filtre ? "Cliquer sur une ligne filtre la liste « Sites à traiter »." : "Cette colonne n'est pas un filtre du tableau : pas de filtrage au clic."}</span>
      </div>
    </section>
  );
}

// ─────────────────────────────── Onglet « Sites à traiter » : vue compacte + fiche site ───────────────────────────────
export function SitesCompact({ rows, total, onSite }: { rows: ConsoRow[]; total: number; onSite: (r: ConsoRow) => void }) {
  // Triés par |écart| ; les variations négatives (écart non comparable) puis les non calculables viennent après.
  const rang = (r: ConsoRow) => { const v = valeursSite(r); return v.retenue != null && v.retenue < 0 ? 1 : v.ecart == null ? 2 : 0; };
  const tries = [...rows].sort((a, b) => rang(a) - rang(b) || Math.abs(valeursSite(b).ecart ?? 0) - Math.abs(valeursSite(a).ecart ?? 0));
  return (
    <div style={{ display: "grid", gap: 8, padding: "10px 12px" }}>
      <Note>Suivi des actions : n.d. — le module d'actions (responsable, échéance, statut Ouvert / En cours / Résolu) n'existe pas encore dans EnerTrack.</Note>
      <div style={{ overflow: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr>{["Site", "GE", "Heures retenues", "CPH", "Théorique (L)", "Variation (L)", "Écart théorique − variation", "Certification", "Action · responsable · échéance"].map((h, i) => <th key={h} style={{ ...th, textAlign: i >= 2 && i <= 6 ? "right" : "left" }}>{h}</th>)}</tr></thead>
          <tbody>
            {tries.map((r) => { const v = valeursSite(r); return (
              <tr key={r.site_id}>
                <td style={td}><button type="button" style={lien} onClick={() => onSite(r)}>{r.site_id}</button><div style={{ fontSize: 11.5, color: FT.textSub }}>{r.site_name ?? ""}{v.region ? ` · ${v.region}` : ""}</div></td>
                <td style={td}>{v.typeGe ?? "n.d."}<div style={{ fontSize: 11.5, color: FT.textSub }}>{fr(v.kw, "kW", 0)}</div></td>
                <td style={num}>{fr(v.heures, "h", 1)}<div style={{ fontSize: 11.5, color: FT.textSub }}>{v.srcH ?? ""}</div></td>
                <td style={num}>{fr(v.cph, "", 2)}</td><td style={num}>{fr(v.theo, "", 1)}</td><td style={num}>{fr(v.retenue, "", 1)}</td>
                <td style={{ ...num, fontWeight: 800, color: v.statut === "NON_CERTIFIE" ? FT.red : FT.text }}>{v.retenue != null && v.retenue < 0 ? "non comparable" : signe(v.ecart, "", 1)}</td>
                <td style={td}><Badge statut={v.statut} /><div style={{ fontSize: 11.5, color: FT.textSub }}>{v.motif ? `motif : ${v.motif}` : ""}</div></td>
                <td style={{ ...td, color: FT.textSub }}>{v.statut === "CERTIFIE" ? "Aucune action · certifié" : r.stock?.action || "n.d."}</td>
              </tr>); })}
            {tries.length === 0 && <tr><td colSpan={9} style={{ ...td, color: FT.textSub }}>Aucun site.</td></tr>}
          </tbody>
        </table>
      </div>
      <div style={{ fontSize: 11.5, color: FT.textSub }}>{rows.length.toLocaleString("fr-FR")} sites affichés sur {total.toLocaleString("fr-FR")} · triés par écart. Tout le détail : bouton « Tableau détaillé ».</div>
    </div>
  );
}

const MOTIFS = ["Compteur horaire figé ou faux", "Relevé de stock corrigé après vérification", "Livraison saisie en retard dans ENOC", "Site passé sur Grid pendant la période", "Autre (préciser)"];

export function FicheSite({ row, droits, onClose, onFicheComplete, onCertifier }: {
  row: ConsoRow; droits: DroitsFuel | undefined; onClose: () => void; onFicheComplete: () => void;
  onCertifier: (bilanId: number, commentaire: string) => Promise<void>;
}) {
  const v = valeursSite(row);
  const et = row.estimation_theorique, rv = row.ravitaillement, si = row.stock_initial_sources, sf = row.stock_final_sources;
  const [manuel, setManuel] = useState(false);
  const [motif, setMotif] = useState("");
  const [just, setJust] = useState("");
  const [etat, setEtat] = useState<string | null>(null);
  const peutCertifier = !!droits?.actions?.certifier && row.stock?.bilan_id != null;
  const ok = !!motif && just.trim().length >= 15;
  const sources: Array<[string, number | null | undefined]> = [["Index compteur FMS", et?.tm_index_fms_h], ["Compteur contrôleur", et?.tm_controleur_h], ["Relevé de terrain", et?.tm_terrain_h],
    ["Alarme day_dg_on", et?.tm_dg_on_h], ["Redresseur (day_rectifier_on)", et?.tm_rectifier_h]];
  const livre = rv ? (rv.eydon_l ?? 0) + (rv.carte_total_l ?? 0) + (rv.ajout_l ?? 0) - (rv.retrait_l ?? 0) : null;
  const ligne = (lib: string, val: string, fort = false) => (
    <div key={lib} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "4px 0", borderBottom: `1px solid ${FT.border}`, fontSize: 12.5, fontWeight: fort ? 800 : 400 }}><span>{lib}</span><span style={{ fontVariantNumeric: "tabular-nums" }}>{val}</span></div>
  );
  const enregistrer = async () => {
    if (!ok || !peutCertifier) return;
    setEtat("Enregistrement…");
    try { await onCertifier(row.stock.bilan_id!, `${motif} — ${just.trim()}`); setEtat("Certification enregistrée."); setManuel(false); }
    catch { setEtat("Certification refusée par le serveur."); }
  };
  const charge = et?.taux_charge;
  return (
    <aside role="dialog" aria-modal="true" aria-label={`Fiche site ${row.site_id}`} style={{ position: "fixed", top: 0, right: 0, bottom: 0, width: "min(520px, 100%)", background: FT.card, boxShadow: "-8px 0 24px rgba(15,23,42,.18)", zIndex: 60, overflow: "auto", padding: 16, display: "grid", gap: 10, alignContent: "start" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 800, color: FT.textSub }}>FICHE SITE</div>
          <div style={{ fontSize: 17, fontWeight: 800 }}>{row.site_id} · {row.site_name ?? ""}</div>
          <div style={{ fontSize: 12, color: FT.textSub }}>{[v.region, row.typologie_energie, v.typeGe, v.kw != null ? fr(v.kw, "kW") : null].filter(Boolean).join(" · ")}</div>
        </div>
        <button type="button" onClick={onClose} aria-label="Fermer" style={{ ...lien, fontSize: 20, color: FT.textSub }}>✕</button>
      </div>
      <div style={{ display: "flex", gap: 6, alignItems: "flex-start" }}><Badge statut={v.statut} /><span style={{ fontSize: 12, color: FT.textMid }}>{row.analyse_variation?.alerte_detail ?? v.motif ?? ""}</span></div>

      <div style={card}>
        <Titre>Temps de marche — 5 sources</Titre>
        {sources.map(([lib, h]) => ligne(lib, fr(h, "h", 1)))}
        <div style={{ fontSize: 12, color: FT.textMid, marginTop: 4 }}>Retenue : <b>{fr(v.heures, "h", 1)}</b> · {v.srcH ?? "source n.d."}</div>
      </div>
      <div style={grid(140)}>
        <Kpi label="Puissance" value={fr(et?.p_retenue_kw, "kW", 2)} sub={charge != null ? `charge ${Math.round(charge <= 1 ? charge * 100 : charge)} %` : undefined} />
        <Kpi label="CPH" value={fr(v.cph, "L/h", 2)} sub={et?.cph_extrapolation ? "courbe extrapolée" : undefined} />
        <Kpi label="Seuil" value={fr(v.seuil, "L")} sub="max(50 ; 5 %)" />
      </div>
      <div style={card}>
        <Titre>Stock</Titre>
        {ligne(`${dateFr(si?.date)} · stock initial (${si?.source ?? "source n.d."})`, fr(si?.retenue_l, "L", 1))}
        {ligne("Livraisons, ajouts, retraits (ENOC)", fr(livre, "L", 1))}
        {ligne(`${dateFr(sf?.date)} · stock final (${sf?.source ?? "source n.d."})`, fr(sf?.retenue_l, "L", 1))}
        {ligne("Variation brute", fr(v.brute, "L", 1), true)}
        {ligne("− pertes qualifiées (vol, vidange)", fr(v.pertesQ, "L", 1))}
        {ligne("= Conso retenue", fr(v.retenue, "L", 1), true)}
        {ligne("Conso théorique", fr(v.theo, "L", 1))}
        <div style={{ fontSize: 12, color: FT.textMid, marginTop: 4 }}>
          {v.brute != null && v.theo != null && v.seuil != null && v.brute - v.theo > v.seuil ? "« À qualifier » : la cuve s'est vidée plus que le théorique." : "Pas « à qualifier » : la cuve ne s'est pas vidée plus que le théorique au-delà du seuil."}
        </div>
      </div>
      <div style={card}>
        <Titre>Action en cours</Titre>
        <div style={{ fontSize: 12.5, color: FT.textMid }}>{row.stock?.action || "n.d."}</div>
        <div style={{ fontSize: 11.5, color: FT.textSub, marginTop: 4 }}>Responsable, échéance, statut et ticket ENOC : module d'actions non disponible.</div>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" style={bouton(false)} disabled title="Demande de relevé : circuit non disponible dans EnerTrack">Demander un relevé</button>
        <button type="button" style={bouton(peutCertifier)} disabled={!peutCertifier} aria-expanded={manuel} onClick={() => setManuel((m) => !m)}
          title={peutCertifier ? undefined : row.stock?.bilan_id == null ? "Aucun bilan de stock à certifier pour ce site" : "Réservé aux rôles Fuel qui certifient"}>Certifier manuellement…</button>
        <button type="button" style={bouton(true)} onClick={onFicheComplete}>Fiche complète</button>
      </div>
      {manuel && (
        <div style={{ ...card, display: "grid", gap: 8 }}>
          <Titre right={<button type="button" onClick={() => setManuel(false)} aria-label="Fermer" style={{ ...lien, color: FT.textSub }}>×</button>}>Certification manuelle</Titre>
          <label style={{ fontSize: 12.5, display: "grid", gap: 3 }}>Motif
            <select value={motif} onChange={(e) => setMotif(e.target.value)} style={{ fontSize: 12.5, padding: "6px 8px", borderRadius: 8, border: `1px solid ${FT.border}` }}>
              <option value="">Choisir un motif…</option>{MOTIFS.map((m) => <option key={m}>{m}</option>)}
            </select>
          </label>
          <label style={{ fontSize: 12.5, display: "grid", gap: 3 }}>Justification (obligatoire, 15 caractères au moins)
            <textarea value={just} onChange={(e) => setJust(e.target.value)} rows={3} style={{ fontSize: 12.5, padding: 8, borderRadius: 8, border: `1px solid ${FT.border}` }} />
          </label>
          <div style={{ fontSize: 11.5, color: FT.textSub }}>📎 Pièce jointe : non disponible. Écart &gt; 200 L : une seconde validation (Energy Desk Manager local) est prévue par la spec ; elle n'existe pas encore dans EnerTrack.</div>
          <button type="button" style={bouton(ok, true)} disabled={!ok} onClick={enregistrer}>Certifier avec justification</button>
        </div>
      )}
      {etat && <div role="status" style={{ fontSize: 12.5, color: FT.textMid }}>{etat}</div>}
      <div style={card}>
        <Titre>Historique de certification</Titre>
        <div style={{ fontSize: 12.5, color: FT.textMid }}>{row.certification?.date ? `${dateFr(row.certification.date)} · ${row.certification.niveau ?? "certifié"} par ${row.certification.par ?? "n.d."}${row.certification.commentaire ? ` — ${row.certification.commentaire}` : ""}` : "Aucune certification manuelle."}</div>
      </div>
    </aside>
  );
}

// ─────────────────────────────── Onglet « À qualifier » : selon le profil Fuel connecté ───────────────────────────────
const ROLES_LIB: Record<string, string> = { FUEL_MANAGER: "Fuel Manager", ENERGY_DESK_LOCAL: "Energy Desk Manager local", SUPPORT_REGIONAL: "Support régional Energy Desk", OM: "O&M", DIRECTION: "Direction" };
const ROLE_NOTE: Record<string, string> = {
  FUEL_MANAGER: "Saisit les pertes dans ENOC ; ne peut pas valider ses propres saisies.",
  ENERGY_DESK_LOCAL: "Seul valideur des pertes saisies par le Fuel Manager.",
  SUPPORT_REGIONAL: "Lecture, contrôle, commentaire et export : aucune écriture sur les quantités.",
};

export function aQualifier(rows: ConsoRow[]) {
  return rows.map((r) => ({ r, v: valeursSite(r) }))
    .filter(({ v }) => v.brute != null && v.theo != null && v.seuil != null && v.brute - v.theo > v.seuil)
    .map(({ r, v }) => ({ r, v, plafond: v.brute! - v.theo!, type: (r.ravitaillement?.vole_l ?? 0) > 0 ? "Vol" : (r.ravitaillement?.fuite_l ?? 0) > 0 ? "Vidange / fuite" : "—" }))
    .sort((a, b) => b.plafond - a.plafond);
}

export function OngletAQualifier({ rows, droits, isAdmin = false, onSite }: { rows: ConsoRow[]; droits: DroitsFuel | undefined; isAdmin?: boolean; onSite: (r: ConsoRow) => void }) {
  const liste = useMemo(() => aQualifier(rows), [rows]);
  const [sel, setSel] = useState<string | null>(null);
  const [demande, setDemande] = useState(false);
  const somme = (f: (x: (typeof liste)[number]) => number | null) => liste.reduce((s, x) => s + (f(x) ?? 0), 0);
  const avecPertes = liste.filter((x) => (x.v.pertesP ?? 0) > 0);
  const role = droits?.role_fuel ?? null;
  const libRole = role ? ROLES_LIB[role] ?? role : isAdmin ? "Tous les droits Fuel (admin ou mode transition)" : "Aucun rôle Fuel";
  const note = role ? ROLE_NOTE[role] ?? "Lecture." : isAdmin ? "Sans rôle Fuel attribué, le serveur accorde tous les droits Fuel (admin, ou tant qu'aucun Energy Desk local n'est actif)." : "Lecture seule.";
  const peutDecider = role === "ENERGY_DESK_LOCAL" || (!role && isAdmin);
  const peutDemander = role !== "SUPPORT_REGIONAL" && (!!droits?.actions?.envoyer_demande || isAdmin);
  const s = liste.find((x) => x.r.site_id === sel) ?? null;
  const profil = (
    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 12.5 }}>
      <span style={{ color: FT.textSub }}>Profil connecté :</span>
      <span style={{ ...pill(true), cursor: "default" }}>{libRole}</span>
      <span style={{ color: FT.textMid }}>{note}</span>
    </div>
  );
  return (
    <section aria-label="À qualifier" style={{ display: "grid", gap: 10 }}>
      <div style={card}>
        <Titre sub="Variation brute = stock début + livré + ajouts/retraits − stock fin, sans aucune perte déduite. Un site est « à qualifier » quand sa variation brute dépasse le théorique de plus que le seuil.">
          Sites à qualifier — la cuve s'est vidée plus que ce que le GE aurait dû brûler
        </Titre>
        <div style={grid(190)}>
          <Kpi label="Sites à qualifier" value={liste.length.toLocaleString("fr-FR")} sub="variation brute − théorique > seuil" />
          <Kpi label="Plafond qualifiable" value={fr(liste.length ? somme((x) => x.plafond) : null)} sub="Σ (variation brute − théorique)" tone={FT.red} />
          <Kpi label="Pertes ENOC proposées" value={fr(avecPertes.length ? somme((x) => x.v.pertesP) : null)} sub={`${avecPertes.length} sites · en attente de décision`} tone={FT.orange} />
          <Kpi label="Pertes validées" value="n.d." sub="circuit de validation non disponible" />
        </div>
      </div>
      {profil}
      <div style={{ ...card, padding: 0, overflow: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr>{["Site", "Région", "Variation brute (L)", "Théorique (L)", "Plafond qualifiable (L)", "Pertes ENOC proposées (L)", "Type"].map((h, i) => <th key={h} style={{ ...th, textAlign: i >= 2 && i <= 5 ? "right" : "left" }}>{h}</th>)}</tr></thead>
          <tbody>
            {liste.length === 0 && <tr><td style={{ ...td, color: FT.textSub }} colSpan={7}>Aucun site à qualifier sur cette période.</td></tr>}
            {liste.slice(0, 300).map((x) => (
              <tr key={x.r.site_id} style={{ background: sel === x.r.site_id ? FT.blueL : undefined }}>
                <td style={td}><button type="button" style={lien} onClick={() => setSel(x.r.site_id)}>{x.r.site_id}</button></td>
                <td style={td}>{x.v.region ?? "—"}</td><td style={num}>{fr(x.v.brute, "", 0)}</td><td style={num}>{fr(x.v.theo, "", 0)}</td>
                <td style={{ ...num, color: FT.red, fontWeight: 700 }}>{fr(x.plafond, "", 0)}</td><td style={num}>{fr(x.v.pertesP, "", 0)}</td><td style={td}>{x.type}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ fontSize: 11.5, color: FT.textSub }}>Triés par plafond{liste.length > 300 ? " · 300 premiers affichés" : ""}. Pertes proposées : vols et fuites ENOC de la période. Cliquer sur un site ouvre sa fiche de qualification.</div>
      {s && (
        <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))" }}>
          <div style={card}>
            <div style={{ fontSize: 11, fontWeight: 800, color: FT.textSub }}>FICHE SITE · QUALIFICATION DES PERTES</div>
            <div style={{ fontSize: 16, fontWeight: 800 }}>{s.r.site_id}</div>
            <div style={{ fontSize: 12, color: FT.textSub, marginBottom: 8 }}>{s.v.region ?? "—"} · statut avant qualification : {s.v.statut === "NON_CERTIFIE" ? "Non certifié" : s.v.statut === "CERTIFIE" ? "Certifié" : "Non calculable"}</div>
            <Titre>Bilan de la cuve</Titre>
            {([["stock initial", s.r.stock_initial_sources?.retenue_l], ["+ livré (EYDON, carte TOTAL)", s.r.ravitaillement ? (s.r.ravitaillement.eydon_l ?? 0) + (s.r.ravitaillement.carte_total_l ?? 0) : null],
              ["+ ajouts − retraits", s.r.ravitaillement ? (s.r.ravitaillement.ajout_l ?? 0) - (s.r.ravitaillement.retrait_l ?? 0) : null], ["− stock final", s.r.stock_final_sources?.retenue_l],
              ["= Variation brute", s.v.brute], ["− vol validé", null], ["− vidange validée", null], ["= Conso retenue", s.v.retenue], ["Théorique", s.v.theo],
              ["Écart résiduel (théorique − conso retenue)", s.v.ecart], ["Plafond qualifiable restant", s.plafond]] as Array<[string, number | null | undefined]>).map(([l, val]) => (
              <div key={l} style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, padding: "3px 0", borderBottom: `1px solid ${FT.border}`, fontWeight: l.startsWith("=") ? 800 : 400 }}>
                <span>{l}</span><span style={{ fontVariantNumeric: "tabular-nums" }}>{l.includes("validé") ? "n.d." : fr(val, "L")}</span>
              </div>
            ))}
            <div style={{ fontSize: 12.5, color: FT.textMid, marginTop: 6 }}>Non certifié : la cuve a perdu {fr(s.plafond)} de plus que ce que le GE aurait dû brûler.{(s.v.pertesP ?? 0) > 0 ? " Une perte ENOC est proposée." : ""}</div>
            <button type="button" style={{ ...lien, marginTop: 6 }} onClick={() => onSite(s.r)}>Ouvrir la fiche site complète →</button>
          </div>
          <div style={{ ...card, display: "grid", gap: 8, alignContent: "start" }}>
            <Titre>Pertes du site</Titre>
            <div style={{ fontSize: 12.5 }}>{s.type} · {fr(s.v.pertesP)} <span style={{ padding: "1px 8px", borderRadius: 999, background: FT.orangeL, color: FT.orange, fontWeight: 700, fontSize: 11 }}>Proposée</span></div>
            <div style={{ fontSize: 12, color: FT.textSub }}>Source : ENOC (vols et fuites de la période). Quantité ENOC {(s.v.pertesP ?? 0) <= s.plafond ? "≤" : ">"} plafond {fr(s.plafond)}.</div>
            {profil}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" style={bouton(peutDecider, true)} disabled title={peutDecider ? "Enregistrement des décisions : circuit des pertes (lot P) non disponible" : "Réservé à l'Energy Desk Manager local"}>Valider la perte</button>
              <button type="button" style={bouton(peutDecider)} disabled title={peutDecider ? "Circuit des pertes (lot P) non disponible" : "Réservé à l'Energy Desk Manager local"}>Refuser</button>
              <button type="button" style={bouton(peutDemander)} disabled={!peutDemander} aria-expanded={demande} onClick={() => setDemande((x) => !x)}>Demander la qualification…</button>
              <button type="button" style={bouton(false)} disabled title="Commentaires : non disponibles">Commenter</button>
            </div>
            <div style={{ fontSize: 12, color: FT.textMid }}>
              {peutDecider ? "Votre profil peut valider ou refuser cette perte." : role === "FUEL_MANAGER" ? "Le Fuel Manager saisit la perte dans ENOC : il ne peut pas la valider." : "Votre profil ne peut pas décider de cette perte."}
              {" "}L'enregistrement des décisions arrive avec le circuit des pertes (lot P de l'addendum v1.1) : aucune quantité n'est modifiée ici.
            </div>
            {demande && (
              <div style={{ border: `1px solid ${FT.border}`, borderRadius: 10, padding: 10, display: "grid", gap: 6, fontSize: 12.5 }}>
                <b>Demande de qualification → action pour le Fuel Manager</b>
                <label style={{ display: "grid", gap: 3 }}>Type présumé <select style={{ fontSize: 12.5, padding: "5px 8px", borderRadius: 8, border: `1px solid ${FT.border}`, background: FT.card, color: FT.text }}><option>Vol</option><option>Vidange / fuite</option><option>Autre perte</option></select></label>
                <label style={{ display: "grid", gap: 3 }}>Quantité indicative (L) — plafond {fr(s.plafond)} <input type="number" min={0} max={Math.round(s.plafond)} style={{ fontSize: 12.5, padding: "5px 8px", borderRadius: 8, border: `1px solid ${FT.border}`, background: FT.card, color: FT.text , width: 140 }} /></label>
                <label style={{ display: "grid", gap: 3 }}>Commentaire <textarea rows={2} style={{ fontSize: 12.5, padding: "5px 8px", borderRadius: 8, border: `1px solid ${FT.border}`, background: FT.card, color: FT.text }} /></label>
                <div style={{ color: FT.textSub }}>La demande ne crée aucune quantité de perte : le Fuel Manager saisit la perte dans ENOC, puis elle revient ici comme « proposée ».</div>
                <button type="button" style={bouton(false, true)} disabled title="Envoi des demandes : circuit non disponible">Envoyer la demande au Fuel Manager</button>
              </div>
            )}
            <Titre>Historique</Titre>
            <div style={{ fontSize: 12, color: FT.textSub }}>Aucune décision enregistrée.</div>
          </div>
        </div>
      )}
    </section>
  );
}

// ─────────────────────────────── Vue « Synthèse analyses » ───────────────────────────────
type Col = [string, (r: ConsoRow) => string];
const f1 = (v: number | null | undefined, dec = 1) => fr(v, "", dec);
const ANALYSES: Array<{ num: number; id: string; titre: string; q: string; get: (r: ConsoRow) => Alerte; detail: (r: ConsoRow) => string | null | undefined; cols: Col[] }> = [
  { num: 1, id: "a1", titre: "Stock vs théorique", q: "La variation de stock est-elle dans le seuil de la conso théorique ?", get: (r) => r.analyse_variation?.alerte,
    detail: (r) => r.analyse_variation?.alerte_detail ?? r.analyse_variation?.alerte_motif,
    cols: [["Théorique retenue (L)", (r) => f1(r.analyse_variation?.conso_theorique_retenue_l)], ["Variation de stock (L)", (r) => f1(r.analyse_variation?.variation_l)],
      ["Grande différence ?", (r) => r.analyse_variation?.grande_difference ?? "n.d."], ["Delta théo − observée (L)", (r) => f1(r.analyse_variation?.delta_l)], ["Seuil (L)", (r) => f1(r.analyse_variation?.tolerance_l)]] },
  { num: 2, id: "a2", titre: "Mois vs mois précédent", q: "La conso du mois est-elle proche de celle du mois précédent ?", get: (r) => r.analyse_mensuelle?.alerte,
    detail: (r) => r.analyse_mensuelle?.alerte_detail ?? r.analyse_mensuelle?.alerte_motif,
    cols: [["Jours", (r) => f1(r.analyse_mensuelle?.nb_jours, 0)], ["Conso moyenne (L/j)", (r) => f1(r.analyse_mensuelle?.conso_moyenne_l_j, 2)], ["Estimation du mois (L)", (r) => f1(r.analyse_mensuelle?.estimation_mois_l)],
      ["Équivalent mois précédent (L)", (r) => f1(r.analyse_mensuelle?.equivalent_n1_l)], ["Delta (L)", (r) => f1(r.analyse_mensuelle?.delta_l)], ["Seuil (L)", (r) => f1(r.analyse_mensuelle?.tolerance_l ?? r.analyse_mensuelle?.seuil_alerte_l)]] },
  { num: 3, id: "a3", titre: "Estimation vs target", q: "La conso estimée respecte-t-elle le target du site ?", get: (r) => r.analyse_target?.alerte,
    detail: (r) => r.analyse_target?.alerte_detail ?? r.analyse_target?.alerte_motif,
    cols: [["Target du mois (L)", (r) => f1(r.analyse_target?.target_mois_l)], ["Estimation du mois (L)", (r) => f1(r.analyse_target?.estimation_mois_l)],
      ["Delta target − estimation (L)", (r) => f1(r.analyse_target?.delta_l)], ["Seuil (L)", (r) => f1(r.analyse_target?.tolerance_l ?? r.analyse_target?.seuil_alerte_l)]] },
];
const PRIO = [{ n: 3, p: "P1", lib: "P1 · visite terrain", q: "les 3 analyses" }, { n: 2, p: "P2", lib: "P2 · relevé à refaire", q: "2 analyses sur 3" }, { n: 1, p: "P3", lib: "P3 · contrôle bureau", q: "1 seule analyse" }];
const pastille = (a: Alerte) => a === "Conforme" ? { t: "✓ Conforme", c: FT.green, b: FT.greenL } : a === "En écart" ? { t: "▲ En écart", c: FT.red, b: FT.redL }
  : a === "Variation négative" ? { t: "⊖ Var. négative", c: FT.orange, b: FT.orangeL } : { t: "n.d.", c: FT.textSub, b: FT.cardAlt };
function Pastille({ a }: { a: Alerte }) { const p = pastille(a); return <span style={{ padding: "1px 8px", borderRadius: 999, background: p.b, color: p.c, fontWeight: 700, fontSize: 12, whiteSpace: "nowrap" }}>{p.t}</span>; }

export function SyntheseAnalyses({ rows, seuils, onSite }: { rows: ConsoRow[]; seuils: Array<string | null | undefined>; onSite: (r: ConsoRow) => void }) {
  const [filtre, setFiltre] = useState<string>("P1");
  const [q, setQ] = useState("");
  const [selA, setSelA] = useState("a1");
  const [mode, setMode] = useState<"syn" | "det">("syn");
  const [filtA, setFiltA] = useState<string>("all");
  const [qA, setQA] = useState("");
  const stats = ANALYSES.map((a) => {
    const v = rows.map(a.get);
    const conf = v.filter((x) => x === "Conforme").length, ec = v.filter((x) => x === "En écart").length, neg = v.filter((x) => x === "Variation négative").length;
    return { ...a, conf, ec, neg, per: conf + ec + neg, hors: v.length - conf - ec - neg };
  });
  const parSite = rows.map((r) => {
    const v = ANALYSES.map((a) => a.get(r));
    const n = v.filter((x) => x === "En écart" || x === "Variation négative").length;
    return { r, v, n, p: PRIO.find((x) => x.n === n)?.p ?? null };
  });
  const negPartout = parSite.filter((s) => s.v.every((x) => x === "Variation négative")).length;
  const varNulleNeg = rows.filter((r) => r.analyse_variation?.alerte === "Variation négative" && r.analyse_variation?.variation_l === 0).length;
  const visibles = parSite.filter((s) => (filtre === "TOUS" || s.p === filtre) && (!q || s.r.site_id.toLowerCase().includes(q.toLowerCase())));
  const A = stats.find((s) => s.id === selA)!;
  const iA = ANALYSES.findIndex((x) => x.id === selA);
  const detail = rows.filter((r) => (filtA === "all" || A.get(r) === filtA) && (!qA || r.site_id.toLowerCase().includes(qA.toLowerCase())));
  const certLib = (a: Alerte) => (a === "Conforme" ? "✓ Certifié automatiquement" : a === "Variation négative" ? "✕ Non certifié · var. négative" : a === "En écart" ? "✕ Non certifié · écart hors seuil" : "○ Non calculable");
  return (
    <section aria-label="Synthèse des analyses" style={{ display: "grid", gap: 10 }}>
      <div style={{ fontSize: 12.5, color: FT.textSub }}>{rows.length.toLocaleString("fr-FR")} sites · chaque analyse a son propre périmètre de sites calculables</div>
      <div style={grid(260)}>
        {stats.map((s, i) => (
          <button key={s.num} type="button" onClick={() => setSelA(s.id)} aria-pressed={selA === s.id} style={{ ...card, textAlign: "left", cursor: "pointer", outline: selA === s.id ? `2px solid ${FT.navy}` : "none" }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: FT.textSub, textTransform: "uppercase" }}>{s.num} · {s.titre} · seuil {seuils[i] ?? "n.d."}</div>
            <div style={{ fontSize: 26, fontWeight: 800, color: FT.navy, marginTop: 4 }}>{pct(s.conf, s.per)}</div>
            <div style={{ fontSize: 12, color: FT.textSub }}>certifiés sur {s.per.toLocaleString("fr-FR")} sites calculables</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 8, fontSize: 12 }}>
              <span style={{ color: FT.green }}><b>{s.conf}</b> certifiés</span><span style={{ color: FT.red }}><b>{s.ec}</b> en écart</span>
              <span style={{ color: FT.orange }}><b>{s.neg}</b> var. négative</span><span style={{ color: FT.textSub }}><b>{s.hors}</b> hors périmètre</span>
            </div>
          </button>
        ))}
      </div>
      <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))" }}>
        <div style={{ ...card, display: "grid", gap: 6, fontSize: 12.5, color: FT.textMid, alignContent: "start" }}>
          <b style={{ color: FT.text }}>Lecture croisée</b>
          <span><b>Les mêmes {negPartout.toLocaleString("fr-FR")} variations négatives bloquent les 3 analyses.</b> Tant qu'une livraison manque dans ENOC ou qu'un relevé est faux, aucune des trois comparaisons n'est possible pour ces sites. Les corriger d'abord fait monter les trois taux de conformité en même temps.</span>
          <span><b>Les périmètres ne sont pas les mêmes</b> : {stats.map((s) => s.per.toLocaleString("fr-FR")).join(", ")} sites. Comparer les taux d'une analyse à l'autre n'a de sens qu'en le précisant.</span>
        </div>
        <div style={card}>
          <Titre>Priorisation des sites</Titre>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr><th style={th}>Sites en écart dans…</th><th style={{ ...th, textAlign: "right" }}>Sites</th><th style={th}>Priorité</th></tr></thead>
            <tbody>{PRIO.map((x) => <tr key={x.p}><td style={td}>{x.q}</td><td style={num}>{parSite.filter((s) => s.p === x.p).length.toLocaleString("fr-FR")}</td><td style={{ ...td, fontWeight: 800 }}>{x.lib}</td></tr>)}</tbody>
          </table>
          <div style={{ fontSize: 11.5, color: FT.textSub, marginTop: 6 }}>Calculé par jointure sur l'ID du site · {parSite.filter((s) => s.v.every((x) => x === "Conforme")).length} site(s) conforme(s) partout.</div>
        </div>
      </div>
      <div style={card}>
        <Titre sub="un site, ses 3 verdicts, sa priorité">Vue croisée par site</Titre>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8, alignItems: "center" }}>
          {[...PRIO.map((x) => [x.p, x.lib]), ["TOUS", "Tous les sites"]].map(([k, lib]) => (
            <button key={k} type="button" aria-pressed={filtre === k} onClick={() => setFiltre(k)} style={pill(filtre === k)}>
              {lib} ({(k === "TOUS" ? parSite.length : parSite.filter((s) => s.p === k).length).toLocaleString("fr-FR")})
            </button>
          ))}
          <input aria-label="Rechercher un site" placeholder="⌕ Rechercher un site…" value={q} onChange={(e) => setQ(e.target.value)}
            style={{ marginLeft: "auto", fontSize: 12, padding: "5px 8px", borderRadius: 8, border: `1px solid ${FT.border}` }} />
        </div>
        <div style={{ overflow: "auto", maxHeight: 440 }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr>{["Site", ...ANALYSES.map((a) => `${a.num} · ${a.titre}`), "Priorité", "Remarque"].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
            <tbody>
              {visibles.length === 0 && <tr><td colSpan={6} style={{ ...td, color: FT.textSub }}>Aucun site.</td></tr>}
              {visibles.slice(0, 200).map((s) => (
                <tr key={s.r.site_id}>
                  <td style={td}><button type="button" onClick={() => onSite(s.r)} style={lien}>{s.r.site_id}</button></td>
                  {s.v.map((a, i) => <td key={i} style={td}><Pastille a={a} /></td>)}
                  <td style={{ ...td, fontWeight: 800 }}>{s.p ? PRIO.find((x) => x.p === s.p)!.lib : s.v.every((x) => x === "Conforme") ? "Certifié" : "—"}</td>
                  <td style={{ ...td, color: FT.textSub }}>{s.r.analyse_variation?.alerte === "Variation négative" && s.r.analyse_variation.variation_l === 0 ? "variation 0 L classée négative : à vérifier" : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {visibles.length > 200 && <div style={{ fontSize: 11.5, color: FT.textSub, marginTop: 6 }}>200 premiers sites affichés : utiliser la recherche.</div>}
      </div>
      <div style={card}>
        <Titre sub={A.q} right={
          <span role="group" aria-label="Mode" style={{ display: "inline-flex", gap: 4 }}>
            <button type="button" aria-pressed={mode === "syn"} onClick={() => setMode("syn")} style={pill(mode === "syn")}>Synthèse</button>
            <button type="button" aria-pressed={mode === "det"} onClick={() => setMode("det")} style={pill(mode === "det")}>Détail par site</button>
          </span>}>
          Analyse {A.num} · {A.titre}
        </Titre>
        <div style={{ display: "flex", gap: 6, marginBottom: 8, flexWrap: "wrap" }}>
          {stats.map((s) => <button key={s.id} type="button" aria-pressed={selA === s.id} onClick={() => setSelA(s.id)} style={pill(selA === s.id)}>{s.num} · {s.titre}</button>)}
        </div>
        {mode === "syn" ? (
          <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 12.5, marginBottom: 6 }}>Statut des {rows.length.toLocaleString("fr-FR")} sites</div>
              {([["Conformes", A.conf, FT.green], ["En écart", A.ec, FT.red], ["Variation négative", A.neg, FT.orange], ["Hors périmètre (non calculable)", A.hors, FT.textSub]] as const).map(([l, n, c]) => (
                <div key={l} style={{ marginBottom: 6 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5 }}><span>{l}</span><b>{n.toLocaleString("fr-FR")} · {pct(n, rows.length)}</b></div>
                  <div style={{ height: 8, background: FT.cardAlt, borderRadius: 4 }}><div style={{ width: `${rows.length ? (100 * n) / rows.length : 0}%`, height: 8, borderRadius: 4, background: c }} /></div>
                </div>
              ))}
              <div style={{ fontSize: 11.5, color: FT.textSub }}>Seuil de tolérance : {seuils[iA] ?? "n.d."} · % calculés sur {rows.length.toLocaleString("fr-FR")} sites</div>
            </div>
            <div style={{ display: "grid", gap: 8, alignContent: "start" }}>
              <div style={{ fontWeight: 800, fontSize: 12.5 }}>Contrôles de cohérence</div>
              <div style={{ fontSize: 12.5, color: FT.textMid }}><b>Périmètre</b> : {A.per.toLocaleString("fr-FR")} sites calculables sur {rows.length.toLocaleString("fr-FR")}.</div>
              {iA === 0 && <div style={{ fontSize: 12.5, color: FT.textMid }}><b>Variation nulle</b> : {varNulleNeg} site(s) à 0 L classé(s) « Variation négative » — une variation nulle n'est pas négative.</div>}
              <div style={{ fontWeight: 800, fontSize: 12.5 }}>Prochaines actions</div>
              <ol style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: FT.textMid, display: "grid", gap: 3 }}>
                <li>Corriger les {A.neg} variations négatives (livraison manquante dans ENOC ou relevé faux).</li>
                <li>Traiter les {A.ec} sites en écart, en commençant par les P1.</li>
                <li>Compléter les données des {A.hors} sites hors périmètre.</li>
              </ol>
            </div>
          </div>
        ) : (
          <div style={{ display: "grid", gap: 8 }}>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
              {([["all", "Tous", rows.length], ["Conforme", "Conformes", A.conf], ["En écart", "En écart", A.ec], ["Variation négative", "Variations négatives", A.neg]] as Array<[string, string, number]>).map(([k, l, n]) => (
                <button key={k} type="button" aria-pressed={filtA === k} onClick={() => setFiltA(k)} style={pill(filtA === k)}>{l} · {n.toLocaleString("fr-FR")}</button>
              ))}
              <input aria-label="Rechercher un site dans l'analyse" placeholder="⌕ Rechercher un site…" value={qA} onChange={(e) => setQA(e.target.value)} style={{ fontSize: 12, padding: "5px 8px", borderRadius: 8, border: `1px solid ${FT.border}` }} />
              <button type="button" style={pill(false)} onClick={() => csv(`analyse_${A.num}.csv`, ["Site", ...A.cols.map((c) => c[0]), "Alerte", "Certification", "Détail de l'alerte"],
                detail.map((r) => [r.site_id, ...A.cols.map((c) => c[1](r)), A.get(r) ?? "n.d.", certLib(A.get(r)), A.detail(r) ?? ""]))}>⤓ Exporter le détail</button>
            </div>
            <div style={{ overflow: "auto", maxHeight: 460 }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead><tr><th style={th}>Site</th>{A.cols.map((c) => <th key={c[0]} style={{ ...th, textAlign: "right" }}>{c[0]}</th>)}<th style={th}>Alerte · certification</th><th style={th}>Détail de l'alerte</th></tr></thead>
                <tbody>
                  {detail.slice(0, 200).map((r) => (
                    <tr key={r.site_id}>
                      <td style={td}><button type="button" style={lien} onClick={() => onSite(r)}>{r.site_id}</button></td>
                      {A.cols.map((c) => <td key={c[0]} style={num}>{c[1](r)}</td>)}
                      <td style={td}><Pastille a={A.get(r)} /><div style={{ fontSize: 11.5, color: FT.textSub }}>{certLib(A.get(r))}</div></td>
                      <td style={{ ...td, color: FT.textMid, minWidth: 260 }}>{A.detail(r) ?? "—"}</td>
                    </tr>
                  ))}
                  {detail.length === 0 && <tr><td colSpan={A.cols.length + 3} style={{ ...td, color: FT.textSub }}>Aucun site.</td></tr>}
                </tbody>
              </table>
            </div>
            {detail.length > 200 && <div style={{ fontSize: 11.5, color: FT.textSub }}>200 premiers sites affichés : utiliser la recherche ou l'export.</div>}
          </div>
        )}
      </div>
    </section>
  );
}

// ─────────────────────────────── Vue « Synthèse inventaire » ───────────────────────────────
type Dim = string;
const DIMS: Array<[Dim, string, (r: ConsoRow) => string | null | undefined]> = [
  ["typologie_energie", "Configuration énergétique", (r) => r.typologie_energie], ["typologie", "Catégorie EnerTrack", (r) => r.typologie], ["zone", "Région O&M", (r) => r.zone],
  ["on_grid", "On-Grid / Off-Grid", (r) => r.inventaire?.on_grid], ["type_ge", "Type de GE", (r) => r.estimation_theorique?.type_ge ?? r.modele_ge],
  ["tfstd", "Typologie facturée standard", (r) => r.inventaire?.typologie_facturee_standard], ["sfge", "Statut site facturé avec ou sans GE", (r) => r.inventaire?.statut_facture_ge],
  ["zur", "Zone (Urbain / Rural)", (r) => r.inventaire?.zone_urbain_rural], ["tsite", "Type de site", (r) => r.inventaire?.type_site],
];
const MESURES: Array<{ k: string; lib: string; unite: string; get: (r: ConsoRow) => number | null | undefined }> = [
  { k: "h", lib: "Heures de marche GE", unite: "h", get: (r) => valeursSite(r).heures },
  { k: "th", lib: "Conso théorique", unite: "L", get: (r) => r.analyse_variation?.conso_theorique_retenue_l },
  { k: "va", lib: "Variation de stock", unite: "L", get: (r) => r.analyse_variation?.variation_l },
  { k: "es", lib: "Estimation du mois", unite: "L", get: (r) => r.analyse_mensuelle?.estimation_mois_l },
  { k: "n1", lib: "Équivalent mois précédent", unite: "L", get: (r) => r.analyse_mensuelle?.equivalent_n1_l },
  { k: "ta", lib: "Target du mois", unite: "L", get: (r) => r.analyse_target?.target_mois_l },
];

export function SyntheseInventaire({ rows }: { rows: ConsoRow[] }) {
  const [dim, setDim] = useState<Dim>("typologie_energie");
  const [moyenne, setMoyenne] = useState(false);
  const [tri, setTri] = useState<{ k: string; desc: boolean }>({ k: "sites", desc: true });
  const get = DIMS.find((x) => x[0] === dim)![2];
  const groupes = useMemo(() => {
    const m = new Map<string, { sites: number; v: Record<string, { s: number; n: number }> }>();
    for (const r of rows) {
      const g = get(r) || "Non renseigné";
      const e = m.get(g) ?? { sites: 0, v: Object.fromEntries(MESURES.map((x) => [x.k, { s: 0, n: 0 }])) };
      e.sites += 1;
      for (const x of MESURES) { const val = x.get(r); if (val != null && Number.isFinite(val)) { e.v[x.k].s += val; e.v[x.k].n += 1; } }
      m.set(g, e);
    }
    return [...m.entries()].map(([label, e]) => ({ label, ...e }));
  }, [rows, get]);
  const valeur = (g: { v: Record<string, { s: number; n: number }> }, k: string) => (g.v[k].n === 0 ? null : moyenne ? g.v[k].s / g.v[k].n : g.v[k].s);
  const tries = [...groupes].sort((a, b) => {
    if (tri.k === "label") return (tri.desc ? -1 : 1) * a.label.localeCompare(b.label);
    const va = tri.k === "sites" ? a.sites : valeur(a, tri.k) ?? -Infinity;
    const vb = tri.k === "sites" ? b.sites : valeur(b, tri.k) ?? -Infinity;
    return tri.desc ? vb - va : va - vb;
  });
  const total = { v: Object.fromEntries(MESURES.map((x) => [x.k, groupes.reduce((acc, g) => ({ s: acc.s + g.v[x.k].s, n: acc.n + g.v[x.k].n }), { s: 0, n: 0 })])) };
  const delta = (g: { v: Record<string, { s: number; n: number }> }) => { const a = valeur(g, "es"), b = valeur(g, "n1"); return a == null || b == null ? null : a - b; };
  const entete = (k: string, lib: string, right = true) => (
    <th style={{ ...th, textAlign: right ? "right" : "left", cursor: "pointer" }} aria-sort={tri.k === k ? (tri.desc ? "descending" : "ascending") : "none"}
      onClick={() => setTri((t) => ({ k, desc: t.k === k ? !t.desc : true }))}>{lib} {tri.k === k ? (tri.desc ? "▼" : "▲") : ""}</th>
  );
  const hNeg = rows.filter((r) => (valeursSite(r).heures ?? 0) < 0).length;
  const sansGroupe = groupes.find((g) => g.label === "Non renseigné")?.sites ?? 0;
  return (
    <section aria-label="Synthèse par rubrique d'inventaire" style={{ display: "grid", gap: 10 }}>
      <div style={{ ...card, display: "grid", gap: 10 }}>
        <Titre sub={`${rows.length.toLocaleString("fr-FR")} sites · période du tableau Suivis Consommations`}>Synthèse heures & consommations par rubrique d'inventaire</Titre>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", fontSize: 12.5 }}>
          <label>Regrouper les sites par{" "}
            <select value={dim} onChange={(e) => setDim(e.target.value as Dim)} style={{ fontSize: 12.5, padding: "4px 8px", borderRadius: 8, border: `1px solid ${FT.border}` }}>
              {DIMS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          <span role="group" aria-label="Afficher" style={{ display: "inline-flex", gap: 4 }}>
            {([[false, "Totaux"], [true, "Moyenne par site"]] as const).map(([v, l]) => (
              <button key={l} type="button" aria-pressed={moyenne === v} onClick={() => setMoyenne(v)} style={pill(moyenne === v)}>{l}</button>
            ))}
          </span>
        </div>
        <div style={{ overflow: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr>{entete("label", DIMS.find((x) => x[0] === dim)![1], false)}{entete("sites", "Sites")}{MESURES.map((x) => <Fragment key={x.k}>{entete(x.k, `${x.lib} (${x.unite})`)}</Fragment>)}<th style={{ ...th, textAlign: "right" }}>Delta conso (L)</th></tr></thead>
            <tbody>
              {tries.map((g) => (
                <tr key={g.label}>
                  <td style={{ ...td, fontWeight: 700, position: "sticky", left: 0, background: FT.card }}>{g.label}</td>
                  <td style={num}>{g.sites.toLocaleString("fr-FR")}</td>
                  {MESURES.map((x) => <td key={x.k} style={num} title={`${g.v[x.k].n} site(s) avec la valeur`}>{fr(valeur(g, x.k), "")}</td>)}
                  <td style={num}>{signe(delta(g), "")}</td>
                </tr>
              ))}
              <tr style={{ background: FT.cardAlt, fontWeight: 800 }}>
                <td style={td}>Total</td><td style={num}>{rows.length.toLocaleString("fr-FR")}</td>
                {MESURES.map((x) => { const t = total.v[x.k]; return <td key={x.k} style={num}>{fr(t.n === 0 ? null : moyenne ? t.s / t.n : t.s, "")}</td>; })}
                <td style={num}>{signe(delta(total), "")}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div style={{ fontSize: 11.5, color: FT.textSub }}>Cliquer sur un en-tête trie la colonne · la première colonne reste fixe au défilement. Delta conso = estimation du mois − équivalent du mois précédent. Un site sans valeur n'est pas compté comme 0 (survoler une cellule).</div>
      </div>
      <div style={card}>
        <Titre>Points d'attention</Titre>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: FT.textMid, display: "grid", gap: 3 }}>
          <li>{hNeg} site(s) avec des heures de marche négatives : compteurs remis à zéro ou relevés inversés, à exclure avant tout calcul de CPH.</li>
          <li>{sansGroupe} site(s) sans valeur pour la rubrique choisie (« Non renseigné ») : à compléter dans l'inventaire.</li>
          <li>Les rubriques Base GE (typologie facturée standard, statut facturé, zone, type de site) viennent du dernier fichier Base GE importé dans Configuration.</li>
        </ul>
      </div>
    </section>
  );
}

// ─────────────────────────────── Vue « Direction » ───────────────────────────────
export function VueDirection({ d }: { d: ConsoResponse | undefined }) {
  const [prix, setPrix] = useState("");
  const p = parseFloat(prix.replace(",", ".")) || 0;
  const F = (l: number | null) => (p && l != null ? `${Math.round(l * p).toLocaleString("fr-FR")} FCFA` : "— FCFA");
  const k = d?.kpis_closing?.kpis ?? {};
  const v = (c: string) => k[c]?.valeur ?? null;
  const vue = d?.vue_ensemble;
  const ind = (c: string) => vue?.indicateurs.find((i) => i.cle === c)?.valeur ?? null;
  const cert = vue?.certification;
  const conso = v("estimation_conso_mois_l"), prec = v("estimation_conso_prec_l");
  const stockFin = v("estimation_stock_fin_l") ?? ind("stock_fin_l");
  const livr = v("estimation_livraison_l") ?? ind("livraisons_l");
  const vol = v("vol_probable_l") ?? ind("vol_probable_l");
  const mois = moisLib(vue?.mois ?? d?.kpis_closing?.mois) ?? d?.periode?.libelle ?? "n.d.";
  const a = d?.kpis_closing?.analyse;
  const grp = (cle: string) => a?.groupes.find((g) => `${g.cle ?? ""} ${g.libelle}`.toLowerCase().includes(cle));
  const certG = grp("certifi"), ncG = grp("alerte"), sansTh = grp("sans conso"), mp = a?.meme_perimetre, tot = a?.total;
  const thTot = tot?.conso_theorique_l ?? null, vaTot = tot?.variation_l ?? null;
  const thSansVar = thTot != null && mp?.conso_theorique_l != null ? thTot - mp.conso_theorique_l : null;
  const vaSansTh = sansTh?.variation_l ?? null;
  const rappro = vaTot != null && mp?.variation_l != null ? vaTot - mp.variation_l - (vaSansTh ?? 0) : null;
  const cascade: Array<[string, number | null, "base" | "step" | "sub" | "warn"]> = [
    [`Conso théorique (${tot?.sites ?? "n.d."} sites)`, thTot, "base"], ["− Théorique des sites sans variation", thSansVar == null ? null : -thSansVar, "step"],
    [`= Théorique du périmètre commun (${mp?.sites ?? "n.d."})`, mp?.conso_theorique_l ?? null, "sub"],
    [`+ Écart des sites certifiés (${certG?.sites ?? "n.d."})`, certG?.delta_l == null ? null : -certG.delta_l, "step"],
    [`+ Écart des sites non certifiés (${ncG?.sites ?? "n.d."})`, ncG?.delta_l == null ? null : -ncG.delta_l, "step"],
    ["= Variation du périmètre commun", mp?.variation_l ?? null, "sub"], [`+ Variation des ${sansTh?.sites ?? "n.d."} sites sans théorique`, vaSansTh, "step"],
    ["− Écart de rapprochement", rappro == null ? null : -rappro, "warn"], ["= Variation de stock (mesuré)", vaTot, "base"],
  ];
  const bases = cascade.filter((c) => c[2] !== "step" && c[2] !== "warn").map((c) => c[1]).filter((x): x is number => x != null);
  const MIN = bases.length ? Math.max(0, Math.min(...bases) * 0.85) : 0, MAX = bases.length ? Math.max(...bases) * 1.05 : 1;
  const pos = (x: number) => Math.min(100, Math.max(0, ((x - MIN) / Math.max(1, MAX - MIN)) * 100));
  let run = 0;
  const barres = cascade.map(([l, val, t]) => {
    if (val == null) return { l, val, t, left: 0, w: 0 };
    let a0: number, b0: number;
    if (t === "base" || t === "sub") { a0 = MIN; b0 = val; run = val; } else { a0 = Math.min(run, run + val); b0 = Math.max(run, run + val); run += val; }
    return { l, val, t, left: pos(a0), w: Math.max(0.6, pos(b0) - pos(a0)) };
  });
  const M = mois.toUpperCase();
  const finance: Array<[string, number | null, string, boolean?]> = [
    ["Nbre de jour Mois actuel", v("nb_jours"), "base de projection"],
    ["Ecart Conso Théorique Vs Conso Variation de Stock", v("ecart_theorique_l"), "voir l'analyse"],
    ["Probable Quantité volée (Investigations à mener)", vol, "= Σ plafond qualifiable non traité · sites à qualifier"],
    ["Pertes qualifiées — vols (L)", null, "saisis par le Fuel Manager dans ENOC, validés par l'Energy Desk Manager local", true],
    ["Pertes qualifiées — vidanges / fuites (L)", null, "même circuit", true],
    ["Écart non expliqué (L)", null, "pertes non validées au gel J+3 · régularisation possible en M+1", true],
    [`Estimation Conso Fuel ${M} Sites ESCO (Litres)`, conso, "conso ESCO = conso retenue"],
    ["Consommation GE mobiles — pertes d'exploitation sites solaires défaillants (L)", a?.sites_boostes?.conso_boost_l ?? null, `ligne à part, non incluse dans la conso ESCO${a?.sites_boostes ? ` · ${a.sites_boostes.sites} sites` : ""}`, true],
    ["Estimation Conso Fuel du mois précédent Sites ESCO (Litres)", prec, "⚠ à comparer au chiffre envoyé le mois précédent"],
    ["Savings (Projeté sur le mois)", conso != null && prec != null ? prec - conso : null, "= mois précédent − mois"],
    [`Estimation Stock fin ${M}`, stockFin, ""],
    ["Estimation Stock fin du mois précédent", v("estimation_stock_fin_prec_l"), "⚠ à comparer au chiffre envoyé le mois précédent"],
    [`Estimation Livraison Fuel ${M}`, livr, "livraisons ENOC"],
  ];
  return (
    <section aria-label="Vue Direction" style={{ display: "grid", gap: 10 }}>
      <div style={{ ...card, display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 800 }}>Clôture carburant — {mois}</div>
          <div style={{ fontSize: 12, color: FT.textSub }}>Chiffres provisoires · validation Energy Desk en cours · données Snowflake au {dateFr(d?.fraicheur?.snowflake_derniere_date)}</div>
        </div>
        <button type="button" onClick={() => window.print()} style={pill(false)}>Rapport PDF</button>
      </div>
      <div style={grid(200)}>
        <Kpi label="Consommation du mois" value={fr(conso)} sub={conso != null && prec != null ? `Savings : ${fr(prec - conso)} vs mois précédent` : undefined} />
        <Kpi label="Stock fin de mois (estimé)" value={fr(stockFin)} sub={`valeur : ${p ? F(stockFin) : "saisir le prix du litre ci-dessous"}`} />
        <Kpi label="Livraisons du mois" value={fr(livr)} sub="EYDON, cartes TOTAL et ajouts" />
        <Kpi label="Pertes à instruire" value={fr(vol)} sub="quantité probablement volée" tone={FT.red} />
      </div>
      <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))" }}>
        <div style={card}>
          <Titre>Valorisation financière</Titre>
          <label style={{ fontSize: 12.5, display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>Prix du litre retenu (FCFA / L)
            <input inputMode="decimal" value={prix} onChange={(e) => setPrix(e.target.value)} style={{ width: 110, fontSize: 12.5, padding: "4px 8px", borderRadius: 8, border: `1px solid ${FT.border}` }} />
          </label>
          <div style={{ fontSize: 11.5, color: FT.textSub, marginBottom: 6 }}>{p ? `Valeurs calculées à ${p.toLocaleString("fr-FR")} FCFA / L, saisie locale non enregistrée. À remplacer par le prix contractuel du mois avant envoi.` : "Saisir le prix du litre du mois (prix contractuel EYDON) pour valoriser les écarts et le stock. Le prix n'est pas encore une donnée d'EnerTrack."}</div>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr><th style={th}>Poste</th><th style={{ ...th, textAlign: "right" }}>Litres</th><th style={{ ...th, textAlign: "right" }}>FCFA</th></tr></thead>
            <tbody>
              {([["Consommation du mois (estimation)", conso], ["Stock fin de mois (estimé)", stockFin], ["Livraisons du mois", livr], ["Quantité probablement volée", vol, 1], [`Écart théorique / variation (${mp?.sites ?? "n.d."} sites)`, mp?.delta_l != null ? Math.abs(mp.delta_l) : null, 1]] as Array<[string, number | null, number?]>).map(([l, L, warn]) => (
                <tr key={l}><td style={td}>{l}</td><td style={{ ...num, color: warn ? FT.red : FT.text, fontWeight: 700 }}>{fr(L, "")}</td><td style={num}>{F(L)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={card}>
          <Titre sub="Sommes de l'analyse « variation vs théorique » par groupe de sites.">Du théorique au mesuré : cascade des écarts</Titre>
          {!a ? <div style={{ fontSize: 12.5, color: FT.textSub }}>n.d. pour cette période.</div> : (
            <div style={{ display: "grid", gap: 4 }}>
              {barres.map((b) => (
                <div key={b.l} style={{ display: "grid", gridTemplateColumns: "minmax(180px, 1.2fr) 2fr 90px", gap: 8, alignItems: "center", fontSize: 12 }}>
                  <span style={{ fontWeight: b.t === "base" || b.t === "sub" ? 800 : 400, color: FT.text }}>{b.l}</span>
                  <div style={{ position: "relative", height: 12, background: FT.cardAlt, borderRadius: 3 }}>
                    {b.val != null && <div style={{ position: "absolute", left: `${b.left}%`, width: `${b.w}%`, height: 12, borderRadius: 3,
                      background: b.t === "base" ? FT.navy : b.t === "sub" ? "#93A8D6" : b.t === "warn" ? FT.orange : b.val < 0 ? FT.green : FT.red }} />}
                  </div>
                  <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums", fontWeight: 700 }}>{b.t === "step" || b.t === "warn" ? signe(b.val, "") : fr(b.val, "")}</span>
                </div>
              ))}
              <div style={{ fontSize: 11.5, color: FT.textSub }}>Axe à partir de {Math.round(MIN).toLocaleString("fr-FR")} L.</div>
              {rappro != null && Math.abs(rappro) >= 0.5 && (
                <Note tone={FT.orangeL}><b>Écart de rapprochement : {signe(-rappro)} à expliquer.</b> La somme des parties ne retrouve pas la variation totale. Tant qu'il n'est pas expliqué, l'envoi à la Finance devrait rester bloqué.</Note>
              )}
            </div>
          )}
        </div>
      </div>
      <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))" }}>
        <div style={card}>
          <Titre sub="Lignes v1.1 : conso ESCO = conso retenue (variation brute − pertes validées)" right={<span style={{ fontSize: 11.5, padding: "2px 8px", borderRadius: 999, background: FT.orangeL, color: FT.orange, fontWeight: 700 }}>Brouillon · non envoyé</span>}>
            Chiffres transmis à la Finance — {mois}
          </Titre>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr><th style={th}>Ligne du tableau Finance</th><th style={{ ...th, textAlign: "right" }}>Litres</th><th style={th}>Contrôle avant envoi</th></tr></thead>
            <tbody>
              {finance.map(([lib, val, ctl, v11]) => (
                <tr key={lib}>
                  <td style={td}>{v11 && <span style={{ fontSize: 10.5, fontWeight: 800, color: FT.blue, marginRight: 6 }}>v1.1</span>}{lib}</td>
                  <td style={num}>{fr(val, "")}</td><td style={{ ...td, color: FT.textSub }}>{ctl}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ display: "grid", gap: 10, alignContent: "start" }}>
          <div style={card}>
            <Titre>Contrôle de continuité : le mois précédent ne doit pas changer après envoi</Titre>
            <div style={{ fontSize: 12.5, color: FT.textMid }}>Dans le tableau de ce mois, la conso du mois précédent vaut <b>{fr(prec)}</b> et son stock de fin <b>{fr(v("estimation_stock_fin_prec_l"))}</b> : à comparer aux chiffres envoyés le mois dernier (non conservés dans EnerTrack).</div>
            <div style={{ fontSize: 12, color: FT.textSub, marginTop: 6 }}>🔒 À l'envoi (J+3), l'outil gèle les litres et les statuts de certification du mois. Un relevé reçu après l'envoi passe en régularisation sur le mois suivant ; l'envoi suivant est bloqué si une valeur M-1 diffère sans justification. <i>Gel non disponible à ce jour.</i></div>
          </div>
          <div style={card}>
            <Titre>Peut-on se fier au chiffre ?</Titre>
            {cert ? (
              <>
                <div style={{ fontSize: 28, fontWeight: 800, color: FT.navy }}>{cert.pct_certifies == null ? "n.d." : `${Math.round(cert.pct_certifies)} %`}</div>
                <div style={{ fontSize: 12, color: FT.textSub, marginBottom: 8 }}>des {cert.sites.toLocaleString("fr-FR")} sites sont certifiés ({cert.certifies}) : écart variation de stock / théorique dans le seuil</div>
                {([["✓", "Certifiés", cert.certifies, FT.green], ["✕", "Non certifiés · écart", cert.non_certifies.ecart, FT.red], ["✕", "Non certifiés · var. négative", cert.non_certifies.variation_negative, FT.red], ["○", "Non calculables", cert.non_calculables.total, FT.textMid]] as const).map(([s, l, n, c]) => (
                  <div key={l} style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, padding: "3px 0", color: c }}><span>{s} {l}</span><b>{n.toLocaleString("fr-FR")}</b></div>
                ))}
                {mp?.variation_pct_theorique != null && <div style={{ fontSize: 12, color: FT.textMid, marginTop: 6 }}>Sur les {mp.sites.toLocaleString("fr-FR")} sites où les deux calculs existent, la conso mesurée par variation de stock vaut {Math.round(mp.variation_pct_theorique)} % de la théorie ({fr(mp.variation_l)} contre {fr(mp.conso_theorique_l)}).</div>}
              </>
            ) : <div style={{ color: FT.textSub, fontSize: 12.5 }}>n.d.</div>}
          </div>
        </div>
      </div>
    </section>
  );
}
