// src/features/fuel-tracking/sheets/DashboardSheet.tsx
// Dashboard FUEL (refait le 22/12/2026) : un seul tableau de bord pour tous les profils, qui répond aux besoins de chacun
// sur une page — les chiffres du mois (Direction), la fiabilité et la clôture (Energy Desk), ce qu'il y a à faire
// (Fuel Manager), la commande du mois et les données terrain à compléter (Support régional / O&M).
// Aucun calcul nouveau : les chiffres sont ceux des écrans (mêmes requêtes API), sommes et différences seulement.

import { useState, type CSSProperties, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import {
  getCommandeCycle, getConsommations, getDataHealth,
  type CommandeCycle, type ConsoResponse, type DataHealth, type FuelConsommationDashboard,
  type FuelConsommationResponse, type FuelConsommationSources, type FuelStockResponse,
} from "@/services/fuelTracking";
import { ErrorState, Skeleton } from "../ui";
import { FT } from "../theme";
import { fmt, monthLabel, totalOuPartiel } from "../helpers";
import { SourcePill, tdCompact, thCompact } from "./SuivisConsoVues";
import { Evolution, variationsNegatives } from "./VueEnsemble";
import { useActualisation } from "@/components/ActualisationModal";

type OngletFuel = "CONSOMMATION" | "STOCK" | "COMMANDE" | "ESTIMATION";

const moisCourant = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const L = (v: number | null | undefined) => (v == null ? "n.d." : `${fmt.format(Math.round(v))} L`);
const N = (v: number | null | undefined) => (v == null ? "n.d." : fmt.format(v));
const pct = (n: number | null | undefined, d: number | null | undefined) => (n == null || !d ? null : Math.round((100 * n) / d));

const carte: CSSProperties = { background: FT.card, border: `1px solid ${FT.border}`, borderRadius: FT.radius, boxShadow: FT.shadow, padding: 18 };

// ─────────────────────────────── Briques d'affichage ───────────────────────────────
function Kpi({ label, valeur, sous, ton, chargement }: { label: string; valeur: string; sous?: string | null; ton?: string; chargement?: boolean }) {
  return (
    <div className="ft-carte" style={{ ...carte, padding: "20px 22px" }}>
      <div style={{ fontSize: 12, fontWeight: 800, color: FT.textSub, letterSpacing: ".04em", textTransform: "uppercase" }}>{label}</div>
      {chargement ? <div style={{ marginTop: 10 }}><Skeleton h={34} /></div> : (
        <div style={{ fontSize: 34, fontWeight: 800, color: valeur === "n.d." ? FT.textSub : ton ?? FT.text, margin: "8px 0 4px", fontVariantNumeric: "tabular-nums" }}>{valeur}</div>
      )}
      {sous && <div style={{ fontSize: 13, color: FT.textMid }}>{sous}</div>}
    </div>
  );
}

function Titre({ children, sous, action }: { children: ReactNode; sous?: string; action?: ReactNode }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, marginBottom: 12 }}>
      <div>
        <div style={{ fontSize: 15, fontWeight: 800, color: FT.text }}>{children}</div>
        {sous && <div style={{ fontSize: 12, color: FT.textSub, marginTop: 2 }}>{sous}</div>}
      </div>
      {action}
    </div>
  );
}

function Ouvrir({ onClick, children = "Ouvrir →" }: { onClick?: () => void; children?: ReactNode }) {
  if (!onClick) return null;
  return (
    <button type="button" className="ft-sans-impression" onClick={onClick} style={{ flexShrink: 0, fontSize: 12.5, fontWeight: 800, height: 32, padding: "0 13px", borderRadius: 9,
      border: `1px solid ${FT.navy}`, color: FT.navy, background: FT.card, cursor: "pointer", whiteSpace: "nowrap" }}>{children}</button>
  );
}

type Action = { n: number | null; texte: string; ton: string; ecran: string; onOpen?: () => void };
/** Liste « À faire » : une ligne par action, le nombre de sites en pastille, l'écran où la traiter. */
function AFaire({ actions, vide }: { actions: Action[]; vide: string }) {
  const utiles = actions.filter((a) => a.n == null || a.n > 0);
  if (!utiles.length) return <div style={{ fontSize: 13, color: FT.green, fontWeight: 700, padding: "8px 0" }}>{vide}</div>;
  return (
    <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
      {utiles.map((a, k) => (
        <li key={k} style={{ display: "flex", alignItems: "center", gap: 12, padding: "11px 12px", borderRadius: 12, background: FT.cardAlt, border: `1px solid ${FT.border}` }}>
          <span style={{ minWidth: 46, textAlign: "center", fontSize: 15, fontWeight: 800, padding: "4px 8px", borderRadius: 999, color: a.ton, background: FT.card,
                         border: `1px solid ${FT.border}`, fontVariantNumeric: "tabular-nums" }}>{a.n == null ? "n.d." : fmt.format(a.n)}</span>
          <span style={{ flex: 1, fontSize: 13, color: FT.text, lineHeight: 1.4 }}>{a.texte}<span style={{ color: FT.textSub }}> · {a.ecran}</span></span>
          <Ouvrir onClick={a.onOpen} />
        </li>
      ))}
    </ol>
  );
}

function Ligne({ label, valeur, ton }: { label: string; valeur: string; ton?: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "9px 0", borderBottom: `1px solid ${FT.border}`, fontSize: 13 }}>
      <span style={{ color: FT.textMid }}>{label}</span>
      <b style={{ color: ton ?? FT.text, fontVariantNumeric: "tabular-nums" }}>{valeur}</b>
    </div>
  );
}

type Segment = { label: string; value: number; color: string; explication?: string };
/** Anneau cliquable : le chiffre principal au centre, sa légende, et au clic sur une part (ou sur sa ligne de légende) la part
 *  ressort avec une animation, les autres s'estompent, et son explication s'affiche dessous. Un second clic referme. */
function Anneau({ segments, centre, sousCentre, unite = "sites" }: { segments: Segment[]; centre: string; sousCentre: string; unite?: string }) {
  const [actif, setActif] = useState<string | null>(null);
  const total = segments.reduce((a, x) => a + x.value, 0);
  const vus = segments.filter((x) => x.value > 0);
  const vide = [{ label: "n.d.", value: 1, color: FT.slateL }];
  const sel = segments.find((x) => x.label === actif) ?? null;
  const basculer = (label: string) => setActif((a) => (a === label ? null : label));
  const part = (v: number) => (total ? `${Math.round((100 * v) / total)} %` : "");
  const val = (v: number) => (unite === "L" ? L(v) : fmt.format(v));
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap" }}>
        <div style={{ position: "relative", width: 160, height: 160, flexShrink: 0 }}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={vus.length ? vus : vide} dataKey="value" nameKey="label" innerRadius={52} outerRadius={72} paddingAngle={vus.length > 1 ? 2 : 0}
                strokeWidth={0} startAngle={90} endAngle={-270} animationDuration={700} style={{ cursor: vus.length ? "pointer" : "default", outline: "none" }}
                onClick={(_, i) => vus[i] && basculer(vus[i].label)}>
                {(vus.length ? vus : vide).map((x) => <Cell key={x.label} fill={x.color} fillOpacity={!actif || actif === x.label ? 1 : 0.28} style={{ transition: "fill-opacity .35s", outline: "none" }} />)}
              </Pie>
              {sel && sel.value > 0 && (
                <Pie key={sel.label} data={vus} dataKey="value" nameKey="label" innerRadius={48} outerRadius={80} paddingAngle={vus.length > 1 ? 2 : 0}
                  strokeWidth={0} startAngle={90} endAngle={-270} animationDuration={500} isAnimationActive style={{ cursor: "pointer", outline: "none" }}
                  onClick={(_, i) => vus[i] && basculer(vus[i].label)}>
                  {vus.map((x) => <Cell key={x.label} fill={x.label === sel.label ? x.color : "transparent"} style={{ outline: "none" }} />)}
                </Pie>
              )}
              {vus.length > 0 && !sel && <Tooltip formatter={(v, n) => [`${val(Number(v))} · ${part(Number(v))}`, n]} />}
            </PieChart>
          </ResponsiveContainer>
          <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", pointerEvents: "none", textAlign: "center" }}>
            <div key={sel?.label ?? "-"} className="ft-fade">
              <div style={{ fontSize: sel ? 20 : 22, fontWeight: 800, color: sel ? sel.color : FT.text, fontVariantNumeric: "tabular-nums", lineHeight: 1.1 }}>{sel ? part(sel.value) : centre}</div>
              <div style={{ fontSize: 11, color: FT.textSub, marginTop: 2, maxWidth: 90 }}>{sel ? sel.label.toLowerCase() : sousCentre}</div>
            </div>
          </div>
        </div>
        <div role="list" style={{ display: "grid", gap: 4, flex: "1 1 150px", minWidth: 150 }}>
          {segments.map((x) => (
            <button key={x.label} type="button" role="listitem" aria-pressed={actif === x.label} onClick={() => basculer(x.label)}
              style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, padding: "5px 7px", borderRadius: 8, border: "none", cursor: "pointer", textAlign: "left",
                       background: actif === x.label ? FT.slateL : "transparent", opacity: !actif || actif === x.label ? 1 : 0.55, transition: "all .25s" }}>
              <span aria-hidden style={{ width: 10, height: 10, borderRadius: 999, background: x.color, flexShrink: 0 }} />
              <span style={{ flex: 1, color: FT.textMid }}>{x.label}</span>
              <b style={{ color: FT.text, fontVariantNumeric: "tabular-nums" }}>{val(x.value)}</b>
              <span style={{ width: 38, textAlign: "right", color: FT.textSub, fontSize: 11.5 }}>{part(x.value)}</span>
            </button>
          ))}
        </div>
      </div>
      {sel ? (
        <div key={sel.label} className="ft-fade" role="note" style={{ borderLeft: `4px solid ${sel.color}`, background: FT.cardAlt, borderRadius: 10, padding: "10px 12px", fontSize: 12.5, color: FT.textMid, lineHeight: 1.5 }}>
          <b style={{ color: FT.text }}>{sel.label} · {val(sel.value)}</b>{total ? ` (${part(sel.value)})` : ""}. {sel.explication ?? ""}
        </div>
      ) : (
        <div className="ft-sans-impression" style={{ fontSize: 11.5, color: FT.textSub }}>Cliquer sur une part du graphe pour voir ce qu'elle représente.</div>
      )}
    </div>
  );
}

const grille4: CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 };
const grille2: CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))", gap: 12, alignItems: "start" };

// ─────────────────────────────── Bandeau ───────────────────────────────
/** Export PDF sans dépendance : impression du navigateur limitée au Dashboard (A4 paysage, couleurs conservées, boutons masqués),
 *  le titre du document donne le nom du fichier proposé (« Dashboard Fuel — Novembre 2026.pdf »). */
const STYLE_IMPRESSION = `
@media print {
  @page { size: A4 landscape; margin: 10mm; }
  body.ft-impression-dashboard * { visibility: hidden !important; }
  body.ft-impression-dashboard #dashboard-fuel, body.ft-impression-dashboard #dashboard-fuel * { visibility: visible !important; }
  body.ft-impression-dashboard #dashboard-fuel { position: absolute; left: 0; top: 0; width: 100%; }
  #dashboard-fuel .ft-sans-impression { display: none !important; }
  #dashboard-fuel, #dashboard-fuel * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  #dashboard-fuel .ft-carte { break-inside: avoid; box-shadow: none !important; }
}`;

function exporterPdf(periode?: string) {
  const titre = document.title;
  document.title = `Dashboard Fuel${periode ? ` — ${periode}` : ""}`;
  document.body.classList.add("ft-impression-dashboard");
  const fin = () => { document.body.classList.remove("ft-impression-dashboard"); document.title = titre; window.removeEventListener("afterprint", fin); };
  window.addEventListener("afterprint", fin);
  // Laisse les graphes se redimensionner avant l'impression.
  setTimeout(() => window.print(), 150);
}

function EnteteDashboard({ periode, periodPicker, sources, onActualiser, actualisation }: {
  periode?: string; periodPicker?: ReactNode; sources?: FuelConsommationSources; onActualiser?: () => void; actualisation?: boolean;
}) {
  const action: CSSProperties = { height: 36, padding: "0 15px", borderRadius: 10, fontSize: 13, fontWeight: 800, cursor: "pointer" };
  const actu = useActualisation();
  return (
    <header style={{ background: FT.headerGrad, color: FT.textOnDark, borderRadius: FT.radius, padding: "16px 20px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
      <div style={{ flex: "1 1 320px" }}>
        <div style={{ fontSize: 19, fontWeight: 800, letterSpacing: "-.01em" }}>ESCO SN · Dashboard Fuel{periode ? ` — ${periode}` : ""}</div>
        <div style={{ fontSize: 12.5, color: FT.textOnDarkSub, marginTop: 4 }}>Consommation, stock et commande du mois · mise à jour toutes les 5 min</div>
      </div>
      {periodPicker && <div style={{ background: "#fff", borderRadius: 10, color: FT.text }}>{periodPicker}</div>}
      <SourcePill label="Snowflake" status={sources?.snowflake} />
      <SourcePill label="ENOC" status={sources?.enoc} />
      {onActualiser && <button type="button" className="ft-sans-impression" onClick={() => actu.lancer(onActualiser)} style={{ ...action, border: "1px solid rgba(255,255,255,.45)", background: "transparent", color: "#fff" }}>
        {actualisation ? "Actualisation…" : "Actualiser"}</button>}
      {actu.modal}
      <button type="button" className="ft-sans-impression" onClick={() => exporterPdf(periode)} title="Choisir « Enregistrer en PDF » dans la fenêtre d'impression"
        style={{ ...action, border: "none", background: "#fff", color: FT.navy }}>Exporter PDF</button>
    </header>
  );
}

// ─────────────────────────────── Blocs du tableau de bord ───────────────────────────────
type Donnees = {
  bilan?: ConsoResponse; bilanLoading: boolean; stock?: FuelStockResponse; stockLoading: boolean; cycle?: CommandeCycle; cycleLoading: boolean;
  sante?: DataHealth; santeLoading: boolean; dashboard?: FuelConsommationDashboard;
  ouvrir: (t: OngletFuel) => (() => void) | undefined;
};

function chiffres(d: Donnees) {
  const k = d.bilan?.kpis_closing?.kpis ?? {};
  const v = (c: string) => k[c]?.valeur ?? null;
  const ve = d.bilan?.vue_ensemble ?? null;
  const ind = (c: string) => ve?.indicateurs.find((i) => i.cle === c)?.valeur ?? null;
  const conso = v("estimation_conso_mois_l"), prec = v("estimation_conso_prec_l");
  const consoC = totalOuPartiel(k.estimation_conso_mois_l), stockC = totalOuPartiel(k.estimation_stock_fin_l);
  return {
    consoC, stockC, ve, conso, prec, savings: conso != null && prec != null ? prec - conso : null,
    stockFin: stockC.valeur ?? ind("stock_fin_l"),
    livr: v("estimation_livraison_l") ?? ind("livraisons_l"),
    vol: v("vol_probable_l") ?? ind("vol_probable_l"),
    cert: ve?.certification ?? null, negatifs: variationsNegatives(ve),
    etape: ve?.cloture.find((e) => e.etat !== "fait") ?? null,
    cmd: d.cycle?.existe ? d.cycle.kpis ?? null : null,
    etapeCmd: d.cycle?.etapes.find((e) => e.statut !== "FAIT") ?? null,
    stockK: d.stock?.kpis ?? null,
  };
}

/** Indicateurs clés pour la Direction : chacun est une valeur de l'API ou une différence de deux valeurs. */
function IndicateursDirection({ d }: { d: Donnees }) {
  const t = d.bilan?.kpis?.target;
  const ind = (cle: string) => d.bilan?.vue_ensemble?.indicateurs.find((i) => i.cle === cle) ?? null;
  const ratio = ind("mesure_theorique_pct");
  const boost = d.bilan?.kpis_closing?.analyse?.sites_boostes ?? null;
  const tc = d.cycle?.existe ? d.cycle.synthese?.total_commande ?? null : null;
  const dCmd = tc ? tc.total_l - tc.total_prev_l : null;
  const liv = d.cycle?.suivi_livraisons ?? null;
  const signeL = (v: number | null) => (v == null ? "n.d." : `${v > 0 ? "+" : v < 0 ? "−" : ""}${fmt.format(Math.abs(Math.round(v)))} L`);
  // C10 : un site compté sans conso mesurée ne permet aucun verdict, donc ni rouge ni vert ; rien à comparer : le motif du serveur
  const nonMesures = t?.sites_non_mesures ?? 0;
  const lignes: Array<{ label: string; valeur: string; detail: string; ton?: string }> = [
    { label: "Consommation face au target", valeur: t?.ecart_global_pct == null ? "n.d." : `${t.ecart_global_pct > 0 ? "+" : ""}${t.ecart_global_pct.toLocaleString("fr-FR")} %`,
      detail: !t ? "aucun target" : t.motif_nd ? `aucun site comparable : ${t.motif_nd}`
        : `${signeL(t.ecart_global_l)} sur ${N(t.sites_comparables)} sites comparables${nonMesures ? `, dont ${N(nonMesures)} à conso non mesurée` : ""} · ${N(t.sites_sans_target)} sans target`,
      ton: t?.ecart_global_pct == null || nonMesures ? undefined : t.ecart_global_pct > 0 ? FT.red : FT.green },
    { label: "Mesuré / théorique", valeur: ratio?.valeur == null ? "n.d." : `${fmt.format(ratio.valeur)} %`,
      detail: ratio?.origine === "calcul_test" ? ratio.calcul_test_libelle ?? "Calcul EnerTrack (test)" : ratio?.sites != null ? `sur ${N(ratio.sites)} sites avec les deux valeurs` : "même périmètre de sites" },
    { label: "Commande face au mois précédent", valeur: signeL(dCmd),
      detail: tc ? `${L(tc.total_l)} contre ${L(tc.total_prev_l)} · ${N(tc.nb_sites)} sites` : "besoin non calculé", ton: dCmd == null ? undefined : dCmd > 0 ? FT.orange : FT.green },
    { label: "Commande livrée", valeur: liv?.taux_realisation_pct == null ? "n.d." : `${liv.taux_realisation_pct.toLocaleString("fr-FR")} %`,
      detail: liv ? `${L(liv.livre_sur_commande_l)} livrés sur ${L(liv.commande_l)} commandés · ${N(liv.sites_non_livres)} sites non livrés` : "suivi des livraisons n.d." },
    { label: "GE mobiles (sites solaires défaillants)", valeur: L(boost?.conso_boost_l),
      detail: boost ? `${N(boost.sites)} sites boostés · hors conso ESCO` : "aucun site boosté" },
  ];
  return (
    <div className="ft-carte" style={carte}>
      <Titre sous="Les tendances à suivre au niveau de la Direction">Indicateurs clés</Titre>
      {d.bilanLoading || d.cycleLoading ? <Skeleton h={200} /> : (
        <div style={{ display: "grid", gap: 2 }}>
          {lignes.map((l) => (
            <div key={l.label} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderBottom: `1px solid ${FT.border}` }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: FT.text }}>{l.label}</div>
                <div style={{ fontSize: 11.5, color: FT.textSub }}>{l.detail}</div>
              </div>
              <div style={{ fontSize: 19, fontWeight: 800, color: l.valeur === "n.d." ? FT.textSub : l.ton ?? FT.text, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{l.valeur}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function TableauDeBord({ d }: { d: Donnees }) {
  const c = chiffres(d);
  // Période d'analyse : écarts dans / hors seuil, jamais « certifié » ; mois de démarrage : certification issue du calcul de test
  const an = c.cert?.type === "ANALYSE" ? c.cert.analyse ?? null : null;
  const testLib = c.ve?.bilan?.calcul_test_libelle ?? null;
  const tauxCert = c.cert?.pct_certifies ?? pct(c.cert?.certifies, c.cert?.sites);
  const top = d.dashboard?.top_sites.slice(0, 10) ?? [];
  const mois = d.dashboard?.months ?? [];
  const s = d.sante?.couverture;
  return (
    <>
      {/* 1. Les chiffres du mois */}
      <div style={grille4}>
        <Kpi label="Consommation du mois" valeur={L(c.consoC.valeur)} chargement={d.bilanLoading}
          sous={c.consoC.note ?? (c.savings == null ? "estimation de la clôture" : `${c.savings >= 0 ? "Savings" : "Hausse"} : ${L(Math.abs(c.savings))} vs mois précédent`)} />
        <Kpi label="Stock fin de mois" valeur={L(c.stockFin)} sous={c.stockC.note ?? "estimé, toutes cuves"} chargement={d.bilanLoading} />
        <Kpi label="Livraisons du mois" valeur={L(c.livr)} sous="EYDON, cartes TOTAL et ajouts" chargement={d.bilanLoading} />
        <Kpi label="Pertes à instruire" valeur={L(c.vol)} sous="quantité probablement volée" ton={FT.red} chargement={d.bilanLoading} />
      </div>

      {/* 2. Fiabilité du chiffre · Stock des cuves · Commande du mois */}
      <div style={{ ...grille2, gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", alignItems: "stretch" }}>
        <div className="ft-carte" style={carte}>
          <Titre sous="Peut-on se fier au chiffre du mois ?" action={<Ouvrir onClick={d.ouvrir("CONSOMMATION")}>Suivi Conso →</Ouvrir>}>Fiabilité du chiffre</Titre>
          {d.bilanLoading ? <Skeleton h={150} /> : !c.cert ? <div style={{ fontSize: 13, color: FT.textSub }}>Aucun bilan pour cette période.</div> : an ? <>
            <Anneau centre={an.dans_seuil + an.hors_seuil ? `${pct(an.dans_seuil, an.dans_seuil + an.hors_seuil)} %` : "n.d."} sousCentre="dans le seuil" segments={[
              { label: "Écart dans le seuil", value: an.dans_seuil, color: FT.green, explication: "Écart mesuré entre deux relevés réels, sous max(50 L ; 5 % de la théorique)." },
              { label: "Écart hors seuil", value: an.hors_seuil, color: FT.red, explication: "Écart mesuré au-delà de max(50 L ; 5 % de la théorique) : à regarder avant la fin du mois." },
              { label: "Non certifiables", value: an.non_certifiables ?? 0, color: "#93A8D6", explication: "Une borne ou une livraison n'est pas confirmée : l'écart est donné pour information." },
              { label: "Non mesurables", value: an.non_mesurables, color: FT.orange, explication: "Aucun relevé réel de fin : la conso est estimée, l'écart ne mesure rien." },
              { label: "Non calculables", value: an.non_calculables, color: "#CBD5E1", explication: "Aucun stock utilisable ou conso non estimable : donnée à compléter." },
            ]} />
            <div style={{ fontSize: 12, color: FT.textSub, marginTop: 8 }}>Période d'analyse, pour information : la certification se fait sur un mois entier.</div>
          </> : (<>
            <Anneau centre={tauxCert == null ? "n.d." : `${tauxCert} %`} sousCentre="certifiés" segments={[
              { label: "Certifiés", value: c.cert.certifies ?? 0, color: FT.green, explication: "La variation de stock mesurée est proche de la conso théorique (écart dans le seuil) : le chiffre du site est fiable et peut être envoyé." },
              { label: "En écart", value: c.cert.non_certifies.ecart, color: FT.red, explication: "Le stock mesuré s'écarte trop de la conso théorique : à qualifier par le Fuel Manager (GE à l'arrêt, passage sur Grid, relevé faux ou vol) puis à valider par l'Energy Desk." },
              { label: "Variations négatives", value: c.cert.non_certifies.variation_negative, color: FT.orange, explication: "Le stock a monté sans livraison enregistrée : une livraison manque probablement dans ENOC, ou un relevé est faux. Le site ne peut pas être calculé tant que ce n'est pas corrigé." },
              { label: c.cert.par_statut ? "Non certifiables ou période ouverte" : "Non calculables", value: c.cert.non_calculables.total, color: "#CBD5E1", explication: c.cert.par_statut ? "Aucun relevé réel ne ferme encore la période, ou une borne est estimée ou non confirmée : la conso est estimée et ne peut pas être certifiée." : `Il manque une donnée pour comparer : ${N(c.cert.non_calculables.sans_theorique)} site(s) sans conso théorique (heures de marche ou puissance GE absentes) et ${N(c.cert.non_calculables.sans_variation)} sans variation de stock (relevé de début ou de fin manquant).` },
            ]} />
            {testLib && <div style={{ fontSize: 12, color: FT.textSub, marginTop: 8 }}>{testLib}</div>}
          </>)}
        </div>
        <div className="ft-carte" style={carte}>
          <Titre sous="Stock actuel des cuves" action={<Ouvrir onClick={d.ouvrir("STOCK")}>Suivi Stock →</Ouvrir>}>Stock des cuves</Titre>
          {d.stockLoading ? <Skeleton h={150} /> : !c.stockK ? <div style={{ fontSize: 13, color: FT.textSub }}>Aucune donnée de stock.</div> : (() => {
            const k = c.stockK;
            const autres = k.sites_avec_ge - k.sites_stock_critique - k.sites_stock_alerte - k.sites_sans_aucun_stock;
            return (
              <Anneau centre={N(k.sites_avec_ge)} sousCentre="sites avec GE" segments={[
                ...(autres >= 0 ? [{ label: "Autres cuves suivies", value: autres, color: FT.blue, explication: "Cuves dont le stock est connu et au-dessus des seuils d'alerte : pas d'action immédiate." }] : []),
                { label: "Cuves en alerte", value: k.sites_stock_alerte, color: FT.orange, explication: "Le stock approche du seuil bas : à prévoir dans la prochaine livraison." },
                { label: "Cuves critiques", value: k.sites_stock_critique, color: FT.red, explication: "Le stock est sous le seuil critique : risque d'arrêt du GE, livraison à déclencher en priorité." },
                { label: "Sans stock connu", value: k.sites_sans_aucun_stock, color: "#CBD5E1", explication: "Aucune mesure de stock, ni capteur Snowflake ni relevé ENOC : un relevé de jauge est nécessaire." },
              ]} />
            );
          })()}
        </div>
        <div className="ft-carte" style={carte}>
          <Titre sous={`Cycle de commande ${monthLabel(d.cycle?.mois ?? moisCourant())}`} action={<Ouvrir onClick={d.ouvrir("COMMANDE")}>Commande →</Ouvrir>}>Commande du mois</Titre>
          {d.cycleLoading ? <Skeleton h={150} /> : !c.cmd ? <div style={{ fontSize: 13, color: FT.textSub }}>Besoin non calculé pour ce mois.</div> : (() => {
            const k = c.cmd;
            const reste = Math.max(0, k.besoin_total_l - k.quantite_validee_total_l);
            return <>
              <Anneau unite="L" centre={`${pct(k.quantite_validee_total_l, k.besoin_total_l) ?? "n.d."} %`} sousCentre="validée" segments={[
                { label: "Quantité validée", value: k.quantite_validee_total_l, color: FT.green, explication: "Litres de la commande du mois déjà validés : ils peuvent partir en livraison." },
                { label: "Reste à valider", value: reste, color: "#CBD5E1", explication: "Commande avec marge moins la quantité validée : litres encore en attente de validation régionale ou Aktivco." },
              ]} />
              <div style={{ marginTop: 10 }}>
                <Ligne label="Commande avec marge" valeur={L(k.besoin_total_l)} />
                <Ligne label="Lignes à justifier" valeur={N(k.bloquants)} ton={k.bloquants > 0 ? FT.orange : undefined} />
                <Ligne label="Étape" valeur={c.etapeCmd ? c.etapeCmd.libelle : "cycle terminé"} ton={c.etapeCmd ? FT.orange : FT.green} />
              </div>
            </>;
          })()}
        </div>
      </div>

      {/* 3. Pour la Direction : tendance sur 3 mois et indicateurs clés */}
      <div style={{ ...grille2, gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))", alignItems: "stretch" }}>
        {d.bilanLoading ? <div className="ft-carte" style={carte}><Skeleton h={230} /></div>
          : c.ve ? <Evolution data={c.ve} nbMois={3} /> : <div className="ft-carte" style={carte}><Titre>Évolution sur 3 mois</Titre><div style={{ fontSize: 13, color: FT.textSub }}>Aucun historique pour cette période.</div></div>}
        <IndicateursDirection d={d} />
      </div>

      {/* 4. À faire · Top 10 */}
      <div style={grille2}>
        <div className="ft-carte" style={carte}>
          <Titre sous="Les actions du mois et l'écran où les traiter">À faire</Titre>
          <AFaire vide="Rien à traiter." actions={[
            { n: c.negatifs, texte: "Corriger les variations négatives : livraison manquante dans ENOC ou relevé faux", ton: FT.orange, ecran: "Suivi Conso", onOpen: d.ouvrir("CONSOMMATION") },
            { n: an ? an.hors_seuil : c.cert?.non_certifies.ecart ?? null, texte: an ? "Regarder les écarts hors seuil de la période : relevé faux, livraison manquante, passage sur Grid ou vol" : "Qualifier puis valider les sites en écart : GE à l'arrêt, passage sur Grid, relevé faux ou vol", ton: FT.red, ecran: "Suivi Conso", onOpen: d.ouvrir("CONSOMMATION") },
            { n: c.stockK?.sites_stock_critique ?? null, texte: "Réapprovisionner les cuves en stock critique", ton: FT.red, ecran: "Suivi Stock", onOpen: d.ouvrir("STOCK") },
            { n: c.cmd?.bloquants ?? null, texte: "Justifier les lignes de commande bloquantes", ton: FT.orange, ecran: "Commande", onOpen: d.ouvrir("COMMANDE") },
            { n: s?.sites_releve_en_retard ?? null, texte: "Faire un relevé de jauge (photo) sur les sites en retard", ton: FT.orange, ecran: "Suivi Stock", onOpen: d.ouvrir("STOCK") },
            { n: c.cert?.non_calculables.sans_theorique ?? null, texte: "Renseigner les heures de marche ou la puissance du GE", ton: FT.orange, ecran: "Suivi Conso", onOpen: d.ouvrir("CONSOMMATION") },
          ]} />
        </div>
        <div className="ft-carte" style={{ ...carte, padding: "18px 18px 14px" }}>
          <Titre sous={mois.length ? `Conso mesurée cumulée — ${mois.length > 1 ? `${monthLabel(mois[0])} → ${monthLabel(mois[mois.length - 1])}` : monthLabel(mois[0])}` : undefined}>Top 10 sites consommateurs</Titre>
          {!top.length ? <div style={{ fontSize: 13, color: FT.textSub }}>Aucun site avec conso mesurée sur la période.</div> : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead><tr><th style={thCompact}>#</th><th style={thCompact}>Site</th><th style={thCompact}>Nom</th><th style={thCompact}>Conso (L)</th><th style={thCompact}>Mois</th></tr></thead>
                <tbody>
                  {top.map((t, i) => (
                    <tr key={t.site_id} style={{ background: i % 2 ? FT.cardAlt : FT.card }}>
                      <td style={{ ...tdCompact, color: FT.textSub }}>{i + 1}</td>
                      <td style={{ ...tdCompact, fontWeight: 800 }}>{t.site_id}</td>
                      <td style={{ ...tdCompact, textAlign: "left", whiteSpace: "nowrap" }}>{t.site_name || "—"}</td>
                      <td style={{ ...tdCompact, fontWeight: 700 }}>{fmt.format(t.total_conso_l)}</td>
                      <td style={tdCompact}>{t.nb_mois_avec_conso}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

    </>
  );
}

// ─────────────────────────────── Écran ───────────────────────────────
export function DashboardSheet({
  data,
  isError = false,
  consoData,
  stockData,
  stockLoading = false,
  onNavigateTab,
  periodPicker,
  periode,
  period,
  sources,
  onActualiser,
  actualisation = false,
}: {
  data: FuelConsommationDashboard | undefined;
  loading?: boolean;
  /** Requête du tableau de bord (top sites) en erreur. */
  isError?: boolean;
  consoData?: FuelConsommationResponse;
  consoLoading?: boolean;
  consoError?: boolean;
  stockData?: FuelStockResponse;
  stockLoading?: boolean;
  stockError?: boolean;
  onNavigateTab?: (tab: OngletFuel) => void;
  /** Sélecteur de période (le même que Suivi Conso) affiché dans le bandeau. */
  periodPicker?: ReactNode;
  /** Libellé de la période affichée. */
  periode?: string;
  /** Période des bilans (Suivi Conso) ; vide = période par défaut du serveur. */
  period?: { debut: string; fin: string };
  sources?: FuelConsommationSources;
  onActualiser?: () => void;
  actualisation?: boolean;
}) {
  // Mêmes requêtes que les écrans, rafraîchies toutes les 5 min tant que le Dashboard est ouvert.
  const bilanParams = { date_debut: period?.debut || undefined, date_fin: period?.fin || undefined, page: 1, page_size: 1 };
  const bilanQ = useQuery({ queryKey: ["consommations", bilanParams], queryFn: () => getConsommations(bilanParams), refetchInterval: 300_000, staleTime: 60_000, retry: 1 });
  const cycleQ = useQuery({ queryKey: ["commande-cycle", moisCourant(), { page: 1 }], queryFn: () => getCommandeCycle({ mois: moisCourant(), limit: 1 }),
    refetchInterval: 300_000, staleTime: 60_000 });
  const santeQ = useQuery({ queryKey: ["fuel-sante"], queryFn: () => getDataHealth(), refetchInterval: 300_000, staleTime: 60_000, retry: 1 });

  const ouvrir = (t: OngletFuel) => (onNavigateTab ? () => onNavigateTab(t) : undefined);
  const d: Donnees = {
    bilan: bilanQ.data, bilanLoading: bilanQ.isLoading, stock: stockData, stockLoading, cycle: cycleQ.data, cycleLoading: cycleQ.isLoading,
    sante: santeQ.data, santeLoading: santeQ.isLoading, dashboard: data, ouvrir,
  };
  const libPeriode = periode ?? bilanQ.data?.periode?.libelle;
  return (
    <div id="dashboard-fuel" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <style>{STYLE_IMPRESSION}</style>
      <EnteteDashboard periode={libPeriode} periodPicker={periodPicker} sources={sources ?? consoData?.sources}
        onActualiser={onActualiser ? () => { onActualiser(); void bilanQ.refetch(); void cycleQ.refetch(); void santeQ.refetch(); } : undefined}
        actualisation={actualisation || bilanQ.isFetching || cycleQ.isFetching} />
      {bilanQ.isError && !bilanQ.data && <div className="ft-carte" style={carte}><ErrorState title="Bilans indisponibles" subtitle="Les indicateurs de Suivi Conso n'ont pas pu être lus. Réessayez avec Actualiser." /></div>}
      {isError && !data && <div className="ft-carte" style={carte}><ErrorState title="Top sites indisponible" /></div>}
      <section aria-label="Dashboard Fuel" style={{ display: "grid", gap: 12 }}>
        <TableauDeBord d={d} />
      </section>
    </div>
  );
}
