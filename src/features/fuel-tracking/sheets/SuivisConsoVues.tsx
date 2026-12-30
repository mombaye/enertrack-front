// Maquette « Suivis Consommations » (dossier SPEC_EnerTrack_Addendum, v1.1 du 17/12/2026), demandes du 18/12/2026 :
// même structure, mêmes blocs et mêmes KPI que la maquette ; seul le design (couleurs, polices) est celui de l'application.
// Aucune règle de calcul ici : chaque chiffre est une valeur de l'API, ou un comptage / une somme / une différence de ces
// valeurs. Une valeur absente s'affiche « n.d. », jamais 0. Ce que la maquette montre sans source dans EnerTrack (actions,
// circuit des pertes, gel J+5, prix du litre…) est affiché avec la mention « non disponible ».
import { Fragment, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import type { BilanTerrainCourt, ClotureEtat, ConsoResponse, VueEnsembleData, ConsoRow, DroitsFuel, EcartM1, FuelConsommationSources, FuelSourceStatus } from "@/services/fuelTracking";
import { envoyerCloture, exporterClotureErp, getChaineComptable, getCloture, getDeclarationsCloture, renvoyerMailCloture, telechargerClotureFinance } from "@/services/fuelTracking";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FT } from "../theme";
import { totalOuPartiel } from "../helpers";
import { ChaineBadge, type Chaine } from "./ChaineBadge";
import { EtapesCloture, Fleche, variationsNegatives } from "./VueEnsemble";
import { telechargerExcel } from "../exportExcel";
import { ChaineComptablePanel } from "./ChaineComptablePanel";
import { ChainesPeriodePanel } from "./ChainesPeriodePanel";
import { DeclarationsCloturePanel, MoisCloturePanel } from "./CloturePanneaux";
import { useActualisation } from "@/components/ActualisationModal";

type Alerte = "Conforme" | "En écart" | "Variation négative" | null | undefined;

// ─────────────────────────────── utilitaires d'affichage ───────────────────────────────
export const fr = (v: number | null | undefined, unite = "L", dec = 0) =>
  v === null || v === undefined || !Number.isFinite(v) ? "n.d."
    : `${v.toLocaleString("fr-FR", { minimumFractionDigits: dec, maximumFractionDigits: dec })}${unite ? ` ${unite}` : ""}`;
export const signe = (v: number | null | undefined, unite = "L", dec = 0) => (v == null || !Number.isFinite(v) ? "n.d." : `${v > 0 ? "+" : v < 0 ? "−" : ""}${fr(Math.abs(v), unite, dec)}`);
const pct = (n: number, d: number) => (d ? `${Math.round((100 * n) / d)} %` : "n.d.");
const pct1 = (n: number, d: number) => (d ? `${((100 * n) / d).toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %` : "n.d.");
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

function Badge({ statut, libelle }: { statut: string | null | undefined; libelle?: string | null }) {
  const s = statut === "CERTIFIE" ? { t: "Certifié", c: FT.green, b: FT.greenL } : statut === "NON_CERTIFIE" ? { t: "Non certifié", c: FT.red, b: FT.redL }
    : { t: libelle || "Non calculable", c: FT.textMid, b: FT.cardAlt };
  return <span style={{ padding: "1px 8px", borderRadius: 999, background: s.b, color: s.c, fontWeight: 700, fontSize: 12, whiteSpace: "nowrap" }}>{s.t}</span>;
}

/** Seuil de la règle unique (§ 15.3) : max(50 L ; 5 % de la théorique), quel que soit le seuil choisi dans le tableau détaillé. */
export const SEUIL_UNIQUE_LIB = "max(50 L ; 5 % de la conso théorique)";
const seuilUnique = (theo: number | null | undefined) => (theo == null ? null : Math.max(50, 0.05 * Math.abs(theo)));
/** Ce que vaut une conso estimée : « = théorique » seulement si les deux nombres sont les mêmes. */
const estimeeLib = (mu: ConsoRow["moteur"], retenue: number | null, theo: number | null, regul: number) => (!mu?.conso_estimee ? null
  : retenue != null && theo != null && Math.abs(retenue - theo) < 1 ? "estimée = théorique"
  : [mu.type === "MOIS_MULTIPLES" ? "estimée en partie" : "estimée", mu.cuve_vide ? "limitée au stock disponible (cuve vide probable)" : null,
     Math.abs(regul) >= 1 ? "régularisation comprise" : null].filter(Boolean).join(", "));
/** Bilan terrain hors de son seuil alors que l'écart du mois est dans le sien : le bilan commence avant le mois. */
const bilanHorsSeuil = (r: ConsoRow, ecart: number | null, seuil: number | null) => {
  const b = r.moteur?.bilan_terrain;
  return b && r.moteur!.type !== "ANALYSE" && !r.moteur!.certifie && !r.moteur!.non_certifiable && ecart != null && seuil != null && Math.abs(ecart) <= seuil && Math.abs(b.ecart_l) > b.seuil_l ? b : null;
};
const bilanDates = (b: BilanTerrainCourt) => `du ${dateFr(b.debut).slice(0, 5)} au ${dateFr(b.fin).slice(0, 5)}`;

/** D3 : un seul sens de « variation négative », le statut du site ; le même compte dans la vue Direction, le filtre, le tableau et l'export. */
export const estNegatif = (r: ConsoRow) => r.analyse_variation?.certification?.statut_terrain === "VARIATION_NEGATIVE" || r.moteur?.conso_negative_l != null;

/** Valeurs d'un site lues dans la ligne de l'API (aucun calcul de règle). */
export function valeursSite(r: ConsoRow) {
  const av = r.analyse_variation, rv = r.ravitaillement, et = r.estimation_theorique;
  const theo = av?.conso_theorique_retenue_l ?? null;
  const retenue = av?.variation_l ?? null;                                        // conso retenue (pertes qualifiées déduites)
  const pertesQ = rv && (rv.vole_retenu_l != null || rv.vidange_retenu_l != null) ? (rv.vole_retenu_l ?? 0) + (rv.vidange_retenu_l ?? 0) : null;
  const brute = retenue == null ? null : retenue + (pertesQ ?? 0);                 // variation avant déduction des pertes
  // Moteur unique : une régularisation d'un mois déjà envoyé est dans la conso déclarée, jamais dans l'écart ni dans « à qualifier »
  const regul = r.moteur?.conso_l != null && r.moteur.conso_comparee_l != null ? r.moteur.conso_l - r.moteur.conso_comparee_l : 0;
  const pertesP = rv && (rv.vole_l != null || rv.fuite_l != null) ? (rv.vole_l ?? 0) + (rv.fuite_l ?? 0) : null;   // vols / fuites ENOC
  // Moteur unique : un écart n'existe qu'entre deux relevés réels ; fin estimée → « non mesurable », jamais 0 (P1-14).
  // Le moteur donne conso − théorique ; les écrans affichent théorique − conso.
  const mu = r.moteur;
  const nonMesurable = !!mu && mu.conso_l != null && !mu.mesurable;
  const ecart = mu ? (mu.mesurable && mu.ecart_l != null ? -mu.ecart_l : null)
    : av?.certification?.ecart_l ?? (theo != null && retenue != null ? theo - retenue : null);
  const borneEstimee = !!mu && mu.conso_l != null && !!mu.borne_estimee;
  return {
    borneEstimee, theo, retenue, brute, regul, pertesQ, pertesP, ecart, nonMesurable, estimee: !!mu?.conso_estimee, estimeeLib: estimeeLib(mu, retenue, theo, regul), nonCertifiable: !!mu?.mesurable && !!mu.non_certifiable,
    seuil: (mu ? av?.seuil_certification_l : null) ?? av?.certification?.seuil_l ?? (mu ? seuilUnique(mu.theorique_comparee_l ?? theo) : av?.tolerance_l ?? null), statut: av?.certification?.statut ?? null, statutLib: av?.certification?.libelle ?? null, motif: av?.certification?.motif ?? (mu && av?.certification?.statut === "CERTIFIE" ? null : av?.alerte_motif) ?? null,
    region: r.inventaire?.region ?? r.zone ?? null, typeGe: et?.type_ge ?? r.modele_ge ?? null, kw: et?.prp_kw?.[0] ?? null,
    heures: et?.tm_retenu_h ?? r.cph?.runtime_h ?? null, srcH: et?.tm_source ?? r.cph?.runtime_source ?? null, cph: et?.cph_l_h ?? r.cph?.cph_l_h ?? null,
  };
}

/** Lignes des exports « Anomalies Fuel » et « Priorités données » quand le moteur unique calcule la période (décembre 2026 et après) :
 *  les valeurs de l'écran, site par site. L'ancien fichier du serveur lisait les bilans de relevés mensuels, qui n'existent plus. */
export function lignesExportMoteur(kind: "anomalies_fuel" | "priorites_donnees", rows: ConsoRow[]): { entetes: string[]; lignes: Array<Array<string | number | null>> } {
  const sites = rows.filter((r) => r.moteur && !r.boost).map((r) => ({ r, v: valeursSite(r) }));
  const lecture = ({ r, v }: (typeof sites)[number]) => (r.moteur!.type !== "ANALYSE" ? v.statutLib ?? "n.d."
    : v.ecart == null ? (v.retenue == null ? "Non calculable" : v.estimee ? "Non mesurable" : "Écart n.d.") : v.nonCertifiable ? "Non certifiable"
    : Math.abs(v.ecart) <= (v.seuil ?? 0) ? "Écart dans le seuil" : "Écart hors seuil");
  if (kind === "anomalies_fuel") return {
    entetes: ["Site", "Nom", "Région", "Théorique (L)", "Conso (L)", "dont régularisation, hors de l'écart (L)", "Écart théorique − conso (L)", "Seuil (L)", "Statut", "Motif"],
    lignes: sites.filter((x) => x.v.statut !== "CERTIFIE" && lecture(x) !== "Écart dans le seuil")
      .sort((a, b) => Math.abs(b.v.ecart ?? 0) - Math.abs(a.v.ecart ?? 0))
      .map((x) => [x.r.site_id, x.r.site_name ?? "", x.v.region ?? "", x.v.theo, x.v.retenue, x.v.regul || null, x.v.ecart, x.v.seuil, lecture(x), x.v.motif ?? x.r.moteur!.motif ?? ""]),
  };
  const manque = ({ v }: (typeof sites)[number]) => (v.retenue == null ? "Conso non calculable" : v.estimee ? "Relevé de stock réel de fin absent"
    : v.theo == null ? "Conso théorique absente (heures de marche ou CPH)" : v.nonCertifiable ? "Relevé ou livraison à confirmer" : null);
  return {
    entetes: ["Site", "Nom", "Région", "Donnée à compléter", "Motif"],
    lignes: sites.filter((x) => manque(x) != null).map((x) => [x.r.site_id, x.r.site_name ?? "", x.v.region ?? "", manque(x), x.r.moteur!.motif ?? x.r.moteur!.non_certifiable ?? x.v.motif ?? ""]),
  };
}

// Exports locaux au format Excel (.xlsx).
function csv(nom: string, entetes: string[], lignes: Array<Array<string | number | null | undefined>>) {
  telechargerExcel(nom, entetes, lignes);
}

// ─────────────────────────────── En-tête, bandeau « tous les sites » ───────────────────────────────
export type VueConso = "analyste" | "analyses" | "inventaire" | "direction";
export type OngletConso = "ensemble" | "certification" | "repartition" | "sites" | "qualifier" | "boostes" | "enoc";
// Direction en premier (demande du 22/12/2026), puis les vues de travail.
const VUES: Array<[VueConso, string]> = [["direction", "Direction"], ["analyste", "Analyste"], ["analyses", "Synthèse analyses"], ["inventaire", "Synthèse inventaire"]];
const TITRES: Record<VueConso, string> = { analyste: "Suivi Conso Fuel", analyses: "Synthèse des 3 analyses", inventaire: "Synthèse par rubrique d'inventaire", direction: "Clôture carburant" };

export function SourcePill({ label, status }: { label: string; status: FuelSourceStatus | undefined }) {
  const ok = !!status?.connected;
  const date = status?.last_data_date ? new Date(status.last_data_date).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }) : null;
  return (
    <span title={status?.error ? `${label} : ${status.error}` : `${label} : donnée la plus récente ${date ?? "n.d."}`}
      style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, padding: "6px 11px", borderRadius: 999,
               background: status === undefined ? "rgba(255,255,255,.14)" : ok ? "rgba(34,197,94,.22)" : "rgba(239,68,68,.28)" }}>
      <span aria-hidden style={{ width: 7, height: 7, borderRadius: 7, background: status === undefined ? "#cbd5e1" : ok ? "#4ade80" : "#f87171" }} />
      {label}{date && <span style={{ fontWeight: 500, opacity: 0.85 }}>{date}</span>}
    </span>
  );
}

/** Bandeau de l'écran, au design de Suivi Stock (22/12/2026) : titre du mois, période, sources, actions et vues ; puis la
 *  barre des onglets de la vue Analyste avec leur nombre de sites. Pas de glossaire ni de texte d'aide. */
export function EnteteMaquette({ d, vue, onVue, onglet, onOnglet, onglets, onActualiser, onExport, exportBusy, periodPicker, sources, actualisation }: {
  d: ConsoResponse | undefined; vue: VueConso; onVue: (v: VueConso) => void; onglet: OngletConso; onOnglet: (o: OngletConso) => void;
  onglets: Array<[OngletConso, string, string | number | null]>; onActualiser: () => void; onExport: () => void; exportBusy: boolean;
  periodPicker?: ReactNode; sources?: FuelConsommationSources; actualisation?: boolean;
}) {
  const actu = useActualisation();
  const mois = moisLib(d?.vue_ensemble?.mois ?? d?.kpis_closing?.mois) ?? d?.periode?.libelle ?? "n.d.";
  const per = d?.periode;
  const enChaine = !!d?.vue_ensemble?.certification.type;    // moteur unique : départ reporté, la période est celle choisie, pas deux dates de relevé
  const sites = d?.vue_ensemble?.certification.sites ?? d?.total;
  const action: CSSProperties = { height: 36, padding: "0 15px", borderRadius: 10, fontSize: 13, fontWeight: 800, cursor: "pointer" };
  return (
    <div style={{ display: "grid", gap: 10 }}>
      <header style={{ background: FT.headerGrad, color: FT.textOnDark, borderRadius: FT.radius, padding: "16px 20px 0", display: "grid", gap: 12 }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
          <div style={{ flex: "1 1 320px" }}>
            <div style={{ fontSize: 19, fontWeight: 800, letterSpacing: "-.01em" }}>ESCO SN · {TITRES[vue]} — {mois}</div>
            <div style={{ fontSize: 12.5, color: FT.textOnDarkSub, marginTop: 4 }}>
              {per?.personnalisee && !enChaine ? `Relevés du ${dateFr(per.personnalisee.releve_initial)} au ${dateFr(per.personnalisee.releve_final)}` : per ? `Du ${dateFr(per.debut)} au ${dateFr(per.fin)}` : "Période n.d."}
              {sites != null ? ` · ${sites.toLocaleString("fr-FR")} sites` : ""}
            </div>
          </div>
          {periodPicker && <div style={{ background: "#fff", borderRadius: 10, color: FT.text }}>{periodPicker}</div>}
          <SourcePill label="Snowflake" status={sources?.snowflake} />
          <SourcePill label="ENOC" status={sources?.enoc} />
          <button type="button" onClick={() => actu.lancer(onActualiser)} style={{ ...action, border: "1px solid rgba(255,255,255,.45)", background: "transparent", color: "#fff" }}>
            {actualisation ? "Actualisation…" : "Actualiser"}
          </button>
          {actu.modal}
          <button type="button" onClick={onExport} disabled={exportBusy} style={{ ...action, border: "none", background: "#fff", color: FT.navy }}>
            {exportBusy ? "Export en cours…" : vue === "direction" ? "Exporter le rapport" : d?.vue_ensemble?.certification.type === "ANALYSE" ? "Exporter l'analyse" : "Exporter la clôture"}
          </button>
        </div>
        <nav aria-label="Vues Suivi Conso Fuel" style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 4, borderTop: "1px solid rgba(255,255,255,.16)" }}>
          {VUES.map(([k, lib]) => (
            <button key={k} type="button" aria-current={vue === k ? "page" : undefined} onClick={() => onVue(k)}
              style={{ padding: "10px 12px", border: "none", background: "none", cursor: "pointer", fontSize: 13.5, fontWeight: 700,
                       color: vue === k ? "#fff" : FT.textOnDarkSub, borderBottom: `3px solid ${vue === k ? "#fff" : "transparent"}` }}>
              {lib}
            </button>
          ))}
        </nav>
      </header>
      {vue === "analyste" && (
        <div role="tablist" aria-label="Vue Analyste"
          style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 4, padding: 4, background: FT.card, border: `1px solid ${FT.border}`, borderRadius: 12, boxShadow: FT.shadow }}>
          {onglets.map(([k, lib, n]) => {
            const actif = onglet === k;
            return (
              <button key={k} type="button" role="tab" aria-selected={actif} onClick={() => onOnglet(k)}
                style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "8px 14px", borderRadius: 9, cursor: "pointer", fontSize: 13, border: "none",
                         fontWeight: 800, color: actif ? "#fff" : FT.textMid, background: actif ? FT.navy : "transparent" }}>
                {lib}
                {n != null && <span style={{ fontSize: 11.5, fontWeight: 700, padding: "1px 7px", borderRadius: 999, fontVariantNumeric: "tabular-nums",
                                             background: actif ? "rgba(255,255,255,.2)" : FT.slateL, color: actif ? "#fff" : FT.textMid }}>
                  {typeof n === "number" ? n.toLocaleString("fr-FR") : n}</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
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
const titreDrill = (cle: DrillKey, rows: ConsoRow[] | undefined) => (cle === "ncalc" && rows?.some((r) => r.moteur) ? "Non certifiables, période ouverte ou non calculables" : DRILL_TITRES[cle]);
const DRILL_TITRES: Record<DrillKey, string> = { cert: "Certifiés automatiquement", ecart: "Non certifiés · écart hors seuil", neg: "Variation négative (livraison absente d'ENOC ?)",
  ncalc: "Non calculables", vole: "Quantité probablement volée" };

export function drillSites(rows: ConsoRow[], key: DrillKey) {
  const out = rows.map((r) => ({ r, v: valeursSite(r) })).filter(({ v, r }) => {
    if (key === "cert") return v.statut === "CERTIFIE";
    if (key === "ncalc") return v.statut === "NON_CALCULABLE" || (!v.statut && (v.theo == null || v.retenue == null));
    if (key === "neg" && r.moteur) return estNegatif(r);
    if (key === "ecart" && r.moteur) return v.statut === "NON_CERTIFIE" && !estNegatif(r);
    if (key === "vole" && r.moteur) return (r.moteur.vols_a_instruire_l ?? 0) > 0;  // déclarés, pas encore validés : le même total que la ligne
    if (key === "neg") return v.statut === "NON_CERTIFIE" && v.retenue != null && v.retenue < 0;
    if (key === "ecart") return v.statut === "NON_CERTIFIE" && !(v.retenue != null && v.retenue < 0);
    return (r.ravitaillement?.vole_l ?? 0) > 0;
  }).map(({ r, v }) => ({ r, v, dernier: key === "vole" ? (r.moteur ? r.moteur.vols_a_instruire_l : r.ravitaillement?.vole_l) ?? null
    : key === "neg" && r.moteur ? r.moteur.conso_negative_l ?? r.analyse_variation?.variation_mesuree_l ?? null : v.ecart }));
  return out.sort((a, b) => Math.abs(b.dernier ?? 0) - Math.abs(a.dernier ?? 0));
}

export function DrillSites({ cle, rows, onClose, onSite }: { cle: DrillKey; rows: ConsoRow[] | undefined; onClose: () => void; onSite: (r: ConsoRow) => void }) {
  const [q, setQ] = useState("");
  const [reg, setReg] = useState("");
  const liste = useMemo(() => (rows ? drillSites(rows, cle) : []), [rows, cle]);
  const regions = [...new Set(liste.map((x) => x.v.region).filter(Boolean) as string[])].sort();
  const vis = liste.filter((x) => (!reg || x.v.region === reg) && (!q || `${x.r.site_id} ${x.r.site_name ?? ""}`.toLowerCase().includes(q.toLowerCase())));
  const dern = cle === "vole" ? (rows?.some((r) => r.moteur) ? "À instruire (L)" : "Volé (L)") : cle === "neg" && rows?.some((r) => r.moteur) ? "Conso calculée (L)" : "Écart (L)";
  return (
    <div role="dialog" aria-modal="true" aria-label={`Sites qui composent le chiffre : ${titreDrill(cle, rows)}`} onClick={onClose}
      style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.35)", zIndex: 60, display: "grid", placeItems: "center", padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ ...card, width: "min(880px, 100%)", maxHeight: "86vh", display: "grid", gridTemplateRows: "auto auto 1fr auto", gap: 8 }}>
        <Titre sub={rows ? `${liste.length.toLocaleString("fr-FR")} sites` : "Chargement…"} right={<button type="button" onClick={onClose} aria-label="Fermer" style={{ ...lien, fontSize: 18, color: FT.textSub }}>×</button>}>
          Sites qui composent le chiffre — {titreDrill(cle, rows)}
        </Titre>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input aria-label="Rechercher" placeholder="⌕ Rechercher" value={q} onChange={(e) => setQ(e.target.value)} style={{ fontSize: 12.5, padding: "6px 8px", borderRadius: 8, border: `1px solid ${FT.border}` }} />
          <select aria-label="Région" value={reg} onChange={(e) => setReg(e.target.value)} style={{ fontSize: 12.5, padding: "6px 8px", borderRadius: 8, border: `1px solid ${FT.border}` }}>
            <option value="">Région ▾</option>{regions.map((x) => <option key={x}>{x}</option>)}
          </select>
          <button type="button" style={pill(false)} onClick={() => csv(`sites_${cle}.xlsx`, ["Site", "Nom", "Région", "Théorique (L)", "Variation (L)", dern],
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
export function simuler(paires: Array<[number, number]>, p: Params, negativesAPart = true) {
  let c = 0, e = 0, n = 0;
  for (const [L, d] of paires) {
    if (d < 0 && negativesAPart) { n++; continue; }        // moteur unique : l'écart est mesuré, la règle s'applique
    let ok = L === 0 && negativesAPart ? d === 0 : Math.abs(L - d) <= Math.max(p.sF, (p.sP / 100) * L);
    if (ok && p.gOn && L > 0 && L < p.gMin) { const ratio = d / L; ok = ratio >= p.rMin && ratio <= p.rMax; }
    if (ok) c++; else e++;
  }
  return { c, e, n };
}

// Codes visuels de la Vue d'ensemble (22/12/2026) : cartes blanches, titres de section en capitales bleu marine, gros chiffres.
const carte: CSSProperties = { border: `1px solid ${FT.border}`, background: FT.card, borderRadius: FT.radius, boxShadow: FT.shadow, padding: "16px 18px" };
const sousTexte = (t: string) => <div style={{ fontSize: 11, fontWeight: 400, color: FT.textSub }}>{t}</div>;
const titreSection: CSSProperties = { fontSize: 12, fontWeight: 800, color: FT.navy, letterSpacing: ".02em", textTransform: "uppercase" };
const etiquette: CSSProperties = { fontSize: 10.5, fontWeight: 800, color: FT.textSub, letterSpacing: ".04em", textTransform: "uppercase" };

function EnTete({ titre, sub, right }: { titre: string; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
      <div style={titreSection}>{titre}</div>
      {sub && <div style={{ fontSize: 12, color: FT.textSub }}>{sub}</div>}
      {right}
    </div>
  );
}

const REGLES: Array<[string, string, string, string]> = [
  ["Certifié automatiquement", "L'écart entre théorique et variation reste sous max(50 L ; 5 % de la théorique).", FT.green, "contrôle de l'écart"],
  ["Garde-fou petits sites", "Sous 100 L de théorique, la variation doit rester entre 0,5 et 1,5 fois la théorique.", FT.blue, "contrôle du ratio"],
  ["Non certifié", "Écart hors seuil, ratio hors bornes ou variation négative. Certification manuelle possible avec justification.", FT.red, "à traiter"],
  ["Non calculable", "Théorique ou variation absente : donnée manquante, pas un écart.", "#8C97A8", "donnée manquante"],
];

// § 15.3 (addendum v1.2.1) : la seule règle depuis décembre 2026, appliquée aux bilans terrain, sans garde-fou.
const REGLES_TERRAIN: Array<[string, string, string, string]> = [
  ["Certifié", "Bilan fermé par un relevé réel : l'écart entre la théorique et la conso mesurée reste sous max(50 L ; 5 % de la théorique).", FT.green, "contrôle de l'écart"],
  ["À qualifier", "Écart hors seuil entre deux relevés réels. Le validateur traite le bilan dans la vue Direction, « Bilans terrain à traiter ».", FT.red, "à traiter"],
  ["Non certifié · variation négative", "La cuve finit plus haut que tout ce qui y est entré : livraison absente d'ENOC ou relevé faux.", FT.red, "à traiter"],
  ["Période ouverte", "Aucun relevé réel ne ferme la période : conso estimée, écart non mesurable. Un relevé est à faire.", FT.orange, "relevé à faire"],
  ["Non certifiable ou non calculable", "Borne ou livraison non confirmée, ou aucun stock utilisable : donnée à compléter, pas un écart.", "#8C97A8", "donnée à compléter"],
];
const REGLE_TERRAIN: Params = { ...REGLE, gOn: false };

export function OngletCertification({ d, rows: toutes, peutProposer, perimetre }: { d: ConsoResponse | undefined; rows: ConsoRow[] | undefined; peutProposer: boolean; perimetre?: PerimetreSites }) {
  const rows = useMemo(() => toutes && lignesPerimetre(toutes, perimetre), [toutes, perimetre]);
  const [reglages, setP] = useState<Params | null>(null);
  const moteur = !!d?.vue_ensemble?.certification.type;                     // moteur unique : règle du § 15.3, sur les seuls écarts mesurables
  const REGLE_ACTIVE = moteur ? REGLE_TERRAIN : REGLE;
  const p = reglages ?? REGLE_ACTIVE;
  // Un site estimé (écart non mesurable) ou non certifiable n'entre jamais dans « dans le seuil » : il est compté à part, comme dans les indicateurs.
  const { paires, nMes, nCertif } = useMemo(() => {
    const vs = (rows ?? []).map((r) => { const a = r.analyse_variation;
      return { v: valeursSite(r), mu: r.moteur, m: a?.delta_mesure_l != null && a.theorique_mesuree_l != null ? { t: a.theorique_mesuree_l, d: a.delta_mesure_l } : { t: null, d: null } }; });
    const ok = vs.filter(({ v, mu }) => (mu ? v.theo != null && v.ecart != null && !v.nonCertifiable : v.theo != null && v.retenue != null));
    // D1 : moteur unique, l'écart et la théorique du verdict (entre deux relevés réels), pas la part du mois
    return { paires: ok.map(({ v, mu, m }) => (mu ? [m.t ?? v.theo!, (m.t ?? v.theo!) - (m.t != null ? m.d! : v.ecart!)] : [v.theo!, v.retenue!]) as [number, number]),
      nMes: vs.filter(({ v }) => v.nonMesurable && v.estimee).length, nCertif: vs.filter(({ v }) => v.nonCertifiable).length };
  }, [rows]);
  const nx = (rows?.length ?? 0) - paires.length - nMes - nCertif;
  const base = simuler(paires, REGLE_ACTIVE, !moteur), cur = simuler(paires, p, !moteur);
  const total = Math.max(1, rows?.length ?? 0);
  const moved = Math.abs(cur.c - base.c);
  const modifie = JSON.stringify(p) !== JSON.stringify(REGLE_ACTIVE);
  const enAnalyse = d?.vue_ensemble?.certification.type === "ANALYSE";      // A1 : période d'analyse, le mot « certifié » n'apparaît jamais
  const [LOK, LKO] = moteur ? ["Écart dans le seuil", "Écart hors seuil"] : ["Certifiés", "Non certifiés · écart"];
  const msg = moteur ? `Avec ces paramètres : ${cur.c} écarts dans le seuil sur ${paires.length} mesurables (${base.c} avec la règle en vigueur).`
    : moved === 0 ? `Avec ces paramètres, la règle donne le même résultat que la règle en vigueur : ${cur.c} sites certifiés sur ${rows?.length ?? 0}.`
    : `${moved} sites ${cur.c < base.c ? "perdent" : "gagnent"} le statut « certifié » par rapport à la règle en vigueur (${base.c} puis ${cur.c}). ${cur.c < base.c ? "Ils rejoindraient la liste des sites à traiter." : "Vérifier qu'on ne certifie pas des écarts réels."}`;
  const champ = (lib: string, k: keyof Params, unite: string, step: number, min: number, max: number) => {
    const off = k !== "sF" && k !== "sP" && !p.gOn;
    return (
      <label style={{ display: "grid", gap: 6, opacity: off ? 0.45 : 1 }}>
        <span style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: FT.textMid }}>
          {lib}<b style={{ color: FT.navy, fontVariantNumeric: "tabular-nums" }}>{String(p[k]).replace(".", ",")}{unite ? ` ${unite}` : ""}</b>
        </span>
        <input type="range" min={min} max={max} step={step} value={Number(p[k])} disabled={off} style={{ width: "100%", accentColor: FT.blue }}
          onChange={(e) => setP({ ...p, [k]: Number(e.target.value) })} />
      </label>
    );
  };
  const a = d?.kpis_closing?.analyse;
  const ce = d?.vue_ensemble?.certification;
  const regle = ce?.regle;
  // Indicateurs : statuts enregistrés par l'API ; à défaut, ceux de la règle en vigueur sur les sites chargés.
  const kpis: Array<[string, number | null, string, string]> = ce && ce.certifies == null && ce.analyse ? [
    ["Écart dans le seuil", ce.analyse.dans_seuil, FT.green, "période d'analyse, pour information"],
    ["Écart hors seuil", ce.analyse.hors_seuil, FT.red, pct(ce.analyse.hors_seuil, ce.sites) + " des sites"],
    ["Non certifiables", ce.analyse.non_certifiables ?? null, FT.textMid, "relevé estimé ou livraison non confirmée"],
    ["Non mesurables", ce.analyse.non_mesurables, FT.orange, "fin estimée, sans relevé réel"],
    ["Non calculables", ce.analyse.non_calculables, FT.textMid, pct(ce.analyse.non_calculables, ce.sites) + " des sites"],
  ] : ce ? [
    ["Certifiés", ce.certifies, FT.green, pct(ce.certifies ?? 0, ce.sites) + " des sites"],
    ["Non certifiés · écart", ce.non_certifies.ecart, FT.red, pct(ce.non_certifies.ecart, ce.sites) + " des sites"],
    ["Variation négative", ce.non_certifies.variation_negative, FT.orange, pct(ce.non_certifies.variation_negative, ce.sites) + " des sites"],
    [ce.par_statut ? "Non certifiables ou période ouverte" : "Non calculables", ce.non_calculables.total, FT.textMid, pct(ce.non_calculables.total, ce.sites) + " des sites"],
  ] : [
    ["Certifiés", rows ? base.c : null, FT.green, rows ? pct(base.c, total) + " des sites" : ""],
    ["Non certifiés · écart", rows ? base.e : null, FT.red, rows ? pct(base.e, total) + " des sites" : ""],
    ["Variation négative", rows ? base.n : null, FT.orange, rows ? pct(base.n, total) + " des sites" : ""],
    ["Non calculables", rows ? nx : null, FT.textMid, rows ? pct(nx, total) + " des sites" : ""],
  ];
  const resultats: Array<[string, number, number, string]> = [
    [LOK, cur.c, base.c, FT.green], [LKO, cur.e, base.e, FT.red],
    ...(moteur ? [["Non mesurables (fin estimée)", nMes, nMes, FT.orange], ["Non certifiables", nCertif, nCertif, "#93A8D6"]] as Array<[string, number, number, string]>
      : [["Variation négative", cur.n, base.n, FT.orange]] as Array<[string, number, number, string]>),
    ["Non calculables", nx, nx, "#C9D1DD"],
  ];
  const regles = moteur ? REGLES_TERRAIN : REGLES;
  return (
    <section aria-label="Certification" style={{ display: "grid", gap: 14 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 12 }}>
        {kpis.map(([l, v, c, sub]) => (
          <div key={l} style={{ ...carte, padding: "12px 14px" }}>
            <div style={etiquette}>{l}</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: v == null ? FT.textSub : c === FT.textMid ? FT.text : c, fontVariantNumeric: "tabular-nums", margin: "4px 0 2px" }}>
              {v == null ? "n.d." : v.toLocaleString("fr-FR")}</div>
            <div style={{ fontSize: 11.5, color: FT.textMid }}>{sub}</div>
          </div>
        ))}
      </div>

      {enAnalyse ? <Note>Période d'analyse : les écarts sont donnés pour information, aucun site n'y reçoit de statut. La certification se fait sur un mois entier, bilan par bilan.</Note> : <div style={carte}>
        <EnTete titre="Règles de certification de la variation de stock" sub={regle ? `En vigueur : ${regle}` : undefined} />
        <ol aria-label="Règles de certification" style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", alignItems: "stretch",
                    gridTemplateColumns: regles.map((_, k) => (k ? "34px minmax(0,1fr)" : "minmax(0,1fr)")).join(" ") }}>
          {regles.map(([t, x, c, badge], k) => (
            <Fragment key={t}>
              {k > 0 && <li aria-hidden style={{ display: "flex" }}><Fleche actif couleur={c} /></li>}
              <li style={{ display: "grid", gap: 8, alignContent: "start", justifyItems: "center", textAlign: "center", padding: "16px 12px 14px",
                           borderRadius: 14, border: `1.5px solid ${c}`, background: `color-mix(in srgb, ${c} 6%, white)` }}>
                <span aria-hidden style={{ width: 40, height: 40, borderRadius: 40, display: "grid", placeItems: "center", fontWeight: 800, fontSize: 15, background: c, color: "#fff" }}>{k + 1}</span>
                <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: ".04em", textTransform: "uppercase", padding: "2px 8px", borderRadius: 999,
                               color: c, background: "#fff", border: `1px solid ${c}` }}>{badge}</span>
                <span style={{ fontSize: 14, fontWeight: 800, color: FT.text, lineHeight: 1.25 }}>{t}</span>
                <span style={{ fontSize: 12, color: FT.textSub, lineHeight: 1.4 }}>{x}</span>
              </li>
            </Fragment>
          ))}
        </ol>
        <div style={{ fontSize: 12, color: FT.textSub, marginTop: 10 }}>Les litres et statuts sont figés à l'envoi Finance (après J+5).</div>
      </div>}

      <div style={carte}>
        <EnTete titre="Simulateur de seuils" sub="Simulation à l'écran : aucun statut n'est modifié." />
        {rows && perimetre && perimetre.hors_tableau > 0 && <Note>Simulation sur les {rows.length.toLocaleString("fr-FR")} sites du tableau ; les {perimetre.hors_tableau.toLocaleString("fr-FR")} autres
          sites du périmètre sont comptés dans les cartes ci-dessus.</Note>}
        {!rows ? <div role="status" style={{ color: FT.textSub, fontSize: 12.5 }}>Chargement des sites…</div> : (
          <div style={{ display: "grid", gap: 24, gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))" }}>
            <div style={{ display: "grid", gap: 14, alignContent: "start" }}>
              {champ("Seuil fixe", "sF", "L", 10, 0, 300)}
              {champ("Seuil en % de la théorique", "sP", "%", 1, 0, 30)}
              {!moteur && <>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 700, color: FT.text, paddingTop: 4, borderTop: `1px solid ${FT.border}` }}>
                <input type="checkbox" checked={p.gOn} onChange={() => setP({ ...p, gOn: !p.gOn })} style={{ accentColor: FT.blue, width: 16, height: 16 }} /> Garde-fou petits sites
              </label>
              {champ("Théorique en dessous de", "gMin", "L", 10, 0, 500)}
              {champ("Ratio variation / théorique minimum", "rMin", "", 0.05, 0, 1)}
              {champ("Ratio variation / théorique maximum", "rMax", "", 0.05, 1, 3)}
              </>}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
                <button type="button" onClick={() => setP(null)} disabled={!modifie}
                  style={{ height: 38, padding: "0 14px", borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: modifie ? "pointer" : "default",
                           border: `1px solid ${FT.border}`, background: FT.card, color: modifie ? FT.text : FT.textSub }}>Revenir à la règle en vigueur</button>
                <button type="button" disabled title={peutProposer ? "Nouvelle version de la règle : à créer dans l'administration (regle_certification)" : "Réservé à l'Energy Desk"}
                  style={{ height: 38, padding: "0 14px", borderRadius: 10, fontSize: 13, fontWeight: 700, border: "none", background: FT.slateL, color: FT.textSub, cursor: "not-allowed" }}>
                  Proposer cette règle (validation Energy Desk)</button>
              </div>
            </div>
            <div style={{ display: "grid", gap: 12, alignContent: "start" }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                <span style={{ fontSize: 30, fontWeight: 800, color: FT.text, fontVariantNumeric: "tabular-nums" }}>{pct(cur.c, moteur ? paires.length : total)}</span>
                <span style={{ fontSize: 13, color: FT.textSub }}>{moteur ? "des écarts mesurables dans le seuil avec ces réglages" : "certifiés avec ces seuils"}</span>
              </div>
              <div aria-hidden style={{ display: "flex", height: 10, borderRadius: 10, overflow: "hidden", background: FT.slateL }}>
                {resultats.map(([l, n, , c]) => <div key={l} style={{ width: `${(100 * n) / total}%`, background: c }} />)}
              </div>
              <div>
                {resultats.map(([l, n, b, c]) => (
                  <div key={l} style={{ display: "grid", gridTemplateColumns: "1fr auto 64px", gap: 10, alignItems: "center", padding: "8px 0", borderBottom: `1px solid ${FT.border}`, fontSize: 13 }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 8, color: FT.text }}><i style={{ width: 9, height: 9, borderRadius: 9, background: c }} />{l}</span>
                    <b style={{ fontVariantNumeric: "tabular-nums" }}>{n.toLocaleString("fr-FR")}</b>
                    <span style={{ textAlign: "right", fontSize: 12, fontWeight: 700, color: n === b ? FT.textSub : FT.blue }}>{n === b ? "inchangé" : `${n > b ? "+" : "−"}${Math.abs(n - b)}`}</span>
                  </div>
                ))}
              </div>
              <div style={{ fontSize: 12.5, color: FT.text, lineHeight: 1.45, padding: "10px 12px", borderRadius: 10, background: moved ? "rgba(29,95,224,.07)" : FT.slateL }}>{msg}</div>
              <div style={{ fontSize: 11.5, color: FT.textSub }}>Simulation sur les {paires.length.toLocaleString("fr-FR")} sites {moteur ? "dont l'écart est mesurable et certifiable" : "qui ont une théorique et une variation"} ({rows.length.toLocaleString("fr-FR")} sites au total).{enAnalyse ? "" : moteur ? ` Le nombre de sites certifiés du mois (${ce?.certifies?.toLocaleString("fr-FR") ?? "n.d."}) vient des bilans terrain, pas de ce simulateur.` : ` Statut enregistré par l'API : ${ce?.certifies ?? "n.d."} certifiés.`}</div>
            </div>
          </div>
        )}
      </div>

      <div style={carte}>
        <EnTete titre="Conso théorique face à la variation de stock" sub="Seuil : max(50 L ; 5 % de la théorique) · chaque site compté une seule fois" />
        {!a ? <div style={{ fontSize: 12.5, color: FT.textSub }}>n.d. pour cette période.</div> : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr><th style={th}>Groupe de sites</th>{["Sites", "Théorique (L)", "Variation (L)", "Écart (L)"].map((h) => <th key={h} style={{ ...th, textAlign: "right" }}>{h}</th>)}</tr></thead>
            <tbody>
              {a.groupes.map((g) => (
                <tr key={g.libelle}><td style={{ ...td, padding: "9px 8px" }}>{g.libelle}</td><td style={num}>{g.sites.toLocaleString("fr-FR")}</td><td style={num}>{fr(g.conso_theorique_l, "")}</td><td style={num}>{fr(g.variation_l, "")}{Math.abs(g.regularisation_l ?? 0) >= 0.5 ? sousTexte(`dont régularisation ${signe(g.regularisation_l!)}`) : null}</td>
                  <td style={{ ...num, color: g.delta_l != null && g.delta_l < 0 ? FT.red : FT.text }}>{signe(g.delta_l, "")}</td></tr>
              ))}
              {a.meme_perimetre && (
                <tr style={{ background: FT.slateL, fontWeight: 800 }}>
                  <td style={{ ...td, padding: "9px 8px" }}>Même périmètre{a.meme_perimetre.variation_pct_theorique != null ? ` — la variation vaut ${Math.round(a.meme_perimetre.variation_pct_theorique)} % de la théorie` : ""}</td>
                  <td style={num}>{a.meme_perimetre.sites.toLocaleString("fr-FR")}</td><td style={num}>{fr(a.meme_perimetre.conso_theorique_l, "")}</td><td style={num}>{fr(a.meme_perimetre.variation_l, "")}</td><td style={num}>{signe(a.meme_perimetre.delta_l, "")}</td>
                </tr>
              )}
            </tbody>
          </table>
        )}
        {a?.groupes.some((g) => Math.abs(g.regularisation_l ?? 0) >= 0.5) && <div style={{ fontSize: 11.5, color: FT.textSub, marginTop: 8 }}>
          L'écart ne contient pas les régularisations d'un mois déjà envoyé ; la ligne « Même périmètre » les retire aussi de la variation.</div>}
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
    const m = new Map<string, { n: number; th: number; v: number; neg: number; thR: number; vR: number; nR: number }>();
    for (const r of rows) {
      const k = D.get(r) || "Non renseigné";
      const e = m.get(k) ?? { n: 0, th: 0, v: 0, neg: 0, thR: 0, vR: 0, nR: 0 };
      const v = valeursSite(r);
      e.n++;
      if (v.retenue != null && v.retenue < 0) e.neg++;
      else {
        if (v.theo != null) e.th += v.theo;
        if (v.retenue != null) e.v += v.retenue;
        if (r.moteur) { if (v.theo != null && v.ecart != null) { e.thR += v.theo; e.vR += v.theo - v.ecart; e.nR++; } }     // P1-14 : une fin estimée n'entre dans aucun ratio
        else if (v.theo != null && v.retenue != null) { e.thR += v.theo; e.vR += v.retenue; }
      }
      m.set(k, e);
    }
    const l = [...m.entries()].map(([k, e]) => ({ k, ...e })).sort((x, y) => y.th - x.th);
    const t = l.reduce((s, e) => ({ n: s.n + e.n, th: s.th + e.th, v: s.v + e.v, neg: s.neg + e.neg, thR: s.thR + e.thR, vR: s.vR + e.vR, nR: s.nR + e.nR }), { n: 0, th: 0, v: 0, neg: 0, thR: 0, vR: 0, nR: 0 });
    return { lignes: l, tot: t };
  }, [rows, D]);
  const ratio = (e: { thR: number; vR: number }) => (e.thR > 0 ? `${Math.round((100 * e.vR) / e.thR)} %` : "n.d.");
  const moteur = rows.some((r) => r.moteur);          // écart et ratio sur la même base : sites mesurables, hors régularisations
  const ecart = (e: { th: number; v: number; thR: number; vR: number; nR: number }) => (!moteur ? signe(e.th - e.v, "") : e.nR ? signe(e.thR - e.vR, "") : "n.d.");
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
                <td style={num}>{ecart(e)}</td>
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
              <td style={td}>Total</td><td style={num}>{tot.n.toLocaleString("fr-FR")}</td><td style={num}>{fr(tot.th, "")}</td><td style={num}>{fr(tot.v, "")}</td><td style={num}>{ecart(tot)}</td><td style={num}>{ratio(tot)}</td><td style={td} />
            </tr>
          </tbody>
        </table>
      </div>
      <div style={{ fontSize: 12, color: FT.textSub, marginTop: 8 }}>
        {moteur && <>Écart et ratio : sur les {tot.nR.toLocaleString("fr-FR")} sites dont l'écart est mesurable, hors régularisations d'un mois déjà envoyé. </>}
        {tot.neg.toLocaleString("fr-FR")} variations négatives exclues des sommes.{D.filtre ? " Cliquer sur une ligne pour filtrer les sites à traiter." : ""}
      </div>
    </section>
  );
}

// ─────────────────────────────── Onglet « Sites à traiter » : vue compacte + fiche site ───────────────────────────────
// Mêmes couleurs d'en-tête que le tableau détaillé (bandeau de groupes coloré, titres gris clair en capitales), contenu centré.
const GROUPES_COMPACT: Array<[string, number, string]> = [["Identification", 2, FT.navy], ["CPH", 2, "#6D28D9"], ["Comparaisons", 3, "#1A56C4"], ["Relevés de stock", 2, "#2E5E3E"], ["Certification", 2, "#B45309"]];
const thGroupe: CSSProperties = { padding: "6px 10px", fontSize: 10.5, fontWeight: 800, color: "#fff", textAlign: "center", letterSpacing: ".03em", textTransform: "uppercase",
  borderLeft: "1px solid rgba(255,255,255,.25)" };
// Titres de colonnes : bleu nuit du tableau détaillé (#1F3864, texte blanc, bordure #8EA9DB).
export const thCompact: CSSProperties = { padding: "9px 10px", fontSize: 11, fontWeight: 700, color: "#fff", background: "#1F3864", border: "1px solid #8EA9DB",
  textAlign: "center", verticalAlign: "middle", lineHeight: 1.25, whiteSpace: "nowrap" };
export const tdCompact: CSSProperties = { padding: "9px 10px", fontSize: 12.5, borderBottom: `1px solid ${FT.border}`, color: FT.text, textAlign: "center", verticalAlign: "middle", fontVariantNumeric: "tabular-nums" };

/** Relevés de départ et de fin d'un site : date, litres, source. Depuis décembre 2026, un mois sans relevé de fin montre le dernier relevé réel connu, sans
 *  le donner pour un relevé de fin (addendum v1.2.1, § 3.4) ; avant, les relevés du fichier de clôture. */
export function relevesSite(r: ConsoRow): { depart: Releve; fin: Releve; dernier: Releve | null } {
  const lu = (b?: { date?: string | null; retenue_l?: number | null; source?: string | null; motif?: string | null } | null): Releve =>
    ({ date: b?.date ?? null, litres: b?.retenue_l ?? null, source: b?.source ?? null, motif: b?.motif ?? null });
  if (!r.moteur) return { depart: lu(r.stock_initial_sources), fin: lu(r.stock_final_sources && { ...r.stock_final_sources, date: r.ravitaillement?.date_finale_fichier ?? r.stock_final_sources.date }), dernier: null };
  const d = r.dernier_releve, fin = lu(r.stock_final_terrain);
  return { depart: lu(r.stock_initial_terrain), fin, dernier: fin.date || !d?.date ? null : { date: d.date, litres: d.quantite_l, source: d.source, motif: d.remarque ?? null } };
}
type Releve = { date: string | null; litres: number | null; source: string | null; motif: string | null };

// Petit espace blanc entre deux groupes de colonnes, comme le tableau détaillé.
const ESPACE: CSSProperties = { width: 14, minWidth: 14, maxWidth: 14, padding: 0, border: "none", background: "#fff" };
const Espace = ({ th = false }: { th?: boolean }) => (th ? <th aria-hidden style={ESPACE} /> : <td aria-hidden style={ESPACE} />);

export function SitesCompact({ rows, total, onSite }: { rows: ConsoRow[]; total: number; onSite: (r: ConsoRow) => void }) {
  // Triés par |écart| ; les variations négatives (écart non comparable), les fins estimées (écart non mesurable) puis les non calculables viennent après.
  const rang = (r: ConsoRow) => { const v = valeursSite(r); return v.retenue != null && v.retenue < 0 ? 1 : v.ecart != null ? 0 : v.nonMesurable ? 2 : 3; };
  const tries = [...rows].sort((a, b) => rang(a) - rang(b) || Math.abs(valeursSite(b).ecart ?? 0) - Math.abs(valeursSite(a).ecart ?? 0));
  const sous = (x: ReactNode) => <div style={{ fontSize: 11.5, color: FT.textSub, marginTop: 2 }}>{x}</div>;
  const celluleReleve = (x: Releve) => (x.date ? <span title={x.source ?? undefined}>{dateFr(x.date)}{sous(fr(x.litres, "L", 0))}</span> : <span title={x.motif ?? undefined}>n.d.</span>);
  return (
    <div style={{ display: "grid", gap: 8, padding: "0 0 10px" }}>
      <div style={{ overflow: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>{GROUPES_COMPACT.map(([g, n, c], k) => <Fragment key={g}>{k > 0 && <Espace th />}<th colSpan={n} style={{ ...thGroupe, background: c }}>{g}</th></Fragment>)}</tr>
            <tr>{["Site", "GE", "Heures retenues", "CPH", "Théorique (L)", "Variation (L)", "Écart théorique − variation", "Relevé de départ", "Relevé de fin", "Certification", "Action · responsable · échéance"].map((h, k) => (
              <Fragment key={h}>{(k === 2 || k === 4 || k === 7 || k === 9) && <Espace th />}<th style={thCompact}>{h}</th></Fragment>))}</tr>
          </thead>
          <tbody>
            {tries.map((r, k) => { const v = valeursSite(r), R = relevesSite(r); return (
              <tr key={r.site_id} style={{ background: k % 2 ? FT.cardAlt : FT.card }}>
                <td style={{ ...tdCompact, minWidth: 170 }}><button type="button" style={lien} onClick={() => onSite(r)}>{r.site_id}</button>{sous(`${r.site_name ?? ""}${v.region ? ` · ${v.region}` : ""}`)}</td>
                <td style={{ ...tdCompact, minWidth: 110 }}>{v.typeGe ?? "n.d."}{sous(fr(v.kw, "kW", 0))}</td>
                <Espace />
                <td style={tdCompact}>{fr(v.heures, "h", 1)}{v.srcH ? sous(v.srcH) : null}</td>
                <td style={tdCompact}>{fr(v.cph, "", 2)}</td>
                <Espace />
                <td style={tdCompact}>{fr(v.theo, "", 1)}</td><td style={tdCompact}>{fr(v.retenue, "", 1)}{v.estimeeLib ? sous(v.estimeeLib) : Math.abs(v.regul) >= 1 ? sous(`dont régularisation ${signe(v.regul)}, hors de l'écart`) : null}</td>
                <td style={{ ...tdCompact, fontWeight: v.nonMesurable ? 400 : 800, color: v.nonMesurable ? FT.textSub : v.statut === "NON_CERTIFIE" ? FT.red : FT.text }}>{v.borneEstimee ? "n.d. — borne estimée" : v.nonMesurable ? (v.estimee ? "non mesurable" : "n.d.") : v.retenue != null && v.retenue < 0 ? "non comparable" : signe(v.ecart, "", 1)}</td>
                <Espace />
                <td style={{ ...tdCompact, minWidth: 120 }}>{celluleReleve(R.depart)}</td>
                <td style={{ ...tdCompact, minWidth: 150 }}>{R.fin.date || !r.moteur ? celluleReleve(R.fin) : <span title={R.fin.motif ?? undefined} style={{ color: "#8A4B00", fontWeight: 700 }}>{r.stock_final_terrain?.jours_ouverts != null ? "Pas encore de relevé" : "n.d."}</span>}
                  {R.dernier && sous(<span title={R.dernier.motif ?? undefined}>dernier connu : {dateFr(R.dernier.date)}, {fr(R.dernier.litres, "L", 0)}</span>)}</td>
                <Espace />
                <td style={tdCompact}><Badge statut={v.statut} libelle={v.statutLib} />{v.motif ? sous(`motif : ${v.motif}`) : null}</td>
                <td style={{ ...tdCompact, color: FT.textSub }}>{v.statut === "CERTIFIE" ? "Aucune action · certifié" : r.stock?.action || "n.d."}</td>
              </tr>); })}
            {tries.length === 0 && <tr><td colSpan={15} style={{ ...tdCompact, color: FT.textSub }}>Aucun site.</td></tr>}
          </tbody>
        </table>
      </div>
      <div style={{ fontSize: 11.5, color: FT.textSub, padding: "0 12px" }}>{rows.length.toLocaleString("fr-FR")} sites affichés sur {total.toLocaleString("fr-FR")} · triés par écart. Tout le détail : bouton « Tableau détaillé ».</div>
    </div>
  );
}

const MOTIFS = ["Compteur horaire figé ou faux", "Relevé de stock corrigé après vérification", "Livraison saisie en retard dans ENOC", "Site passé sur Grid pendant la période", "Autre (préciser)"];

/** A10 : le calcul complet de la conso théorique, tel que le serveur l'a fait ; sans heures ou sans CPH, le motif. */
export function calculTheorique(row: ConsoRow, v: { heures: number | null; cph: number | null; theo: number | null; srcH: string | null }) {
  const t = row.moteur?.theorique_detail, h = t?.heures ?? v.heures, cph = t?.cph_l_h ?? v.cph;
  if (v.theo == null) return `n.d. : ${t?.motif ?? row.analyse_variation?.conso_theorique_motif ?? "heures de marche ou CPH absents"}.`;
  if (h == null || cph == null) return null;
  const per = t?.du && t?.au ? `, du ${dateFr(t.du)} 0 h au ${dateFr(t.au)} 24 h` : "";
  return `${fr(h, "h", 2)} × ${fr(cph, "L/h", 2)} = ${fr(v.theo, "L", 1)} (${t?.source ?? v.srcH ?? "source n.d."}${per})${t?.reserve ? `. Avec réserve : ${t.reserve}` : ""}.`;
}

export function FicheSite({ row, droits, onClose, onFicheComplete, onCertifier }: {
  row: ConsoRow; droits: DroitsFuel | undefined; onClose: () => void; onFicheComplete: () => void;
  onCertifier: (bilanId: number, commentaire: string) => Promise<void>;
}) {
  const v = valeursSite(row);
  const et = row.estimation_theorique, rv = row.ravitaillement, si = row.stock_initial_sources, sf = row.stock_final_sources;
  const rel = relevesSite(row);
  const [manuel, setManuel] = useState(false);
  const [motif, setMotif] = useState("");
  const [just, setJust] = useState("");
  const [etat, setEtat] = useState<string | null>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  // Depuis décembre 2026, la certification se fait sur les bilans terrain (§ 15.3) : le serveur refuse l'ancienne certification par site.
  const surBilans = !!row.moteur;
  const peutCertifier = !!droits?.actions?.certifier && row.stock?.bilan_id != null && !surBilans;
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
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.35)", zIndex: 60, display: "grid", placeItems: "center", padding: 16 }}>
    <aside role="dialog" aria-modal="true" aria-label={`Fiche site ${row.site_id}`} onClick={(e) => e.stopPropagation()}
      style={{ width: "min(640px, 100%)", maxHeight: "88vh", background: FT.card, borderRadius: FT.radius, boxShadow: "0 24px 60px rgba(15,23,42,.25)", overflow: "auto", padding: 20, display: "grid", gap: 10, alignContent: "start" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 800, color: FT.textSub }}>FICHE SITE</div>
          <div style={{ fontSize: 17, fontWeight: 800 }}>{row.site_id} · {row.site_name ?? ""}</div>
          <div style={{ fontSize: 12, color: FT.textSub }}>{[v.region, row.typologie_energie, v.typeGe, v.kw != null ? fr(v.kw, "kW") : null].filter(Boolean).join(" · ")}</div>
        </div>
        <button type="button" onClick={onClose} aria-label="Fermer" style={{ ...lien, fontSize: 20, color: FT.textSub }}>✕</button>
      </div>
      <div style={{ display: "flex", gap: 6, alignItems: "flex-start" }}><Badge statut={v.statut} libelle={v.statutLib} /><span style={{ fontSize: 12, color: FT.textMid }}>{(row.moteur ? detailStock(row) : row.analyse_variation?.alerte_detail) ?? v.motif ?? ""}</span></div>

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
        {ligne(v.estimeeLib ? `= Conso retenue (${v.estimeeLib})` : "= Conso retenue", fr(v.retenue, "L", 1), true)}
        {Math.abs(v.regul) >= 1 && ligne("dont régularisation d'un mois déjà envoyé, hors de l'écart", signe(v.regul, "L", 1))}
        {ligne("Conso théorique (h × CPH)", fr(v.theo, "L", 1))}
        {surBilans && <div style={{ fontSize: 12, color: FT.textMid, padding: "2px 0 4px" }}>{calculTheorique(row, v)}</div>}
        {surBilans && ligne("Écart (théorique − conso)", v.borneEstimee ? "non mesurable — borne estimée" : v.nonMesurable ? (v.estimee ? "non mesurable" : "n.d.") : signe(v.ecart, "L", 1))}
        <div style={{ fontSize: 12, color: FT.textMid, marginTop: 4 }}>
          {v.borneEstimee ? `Écart non mesurable — borne estimée : ${row.moteur?.borne_estimee_motif ?? "aucun relevé réel ne ferme la période"}. Relevé réel à faire.`
            : v.nonMesurable && v.estimee ? "Écart non mesurable : aucun relevé réel ne ferme la période. Le site n'est pas « à qualifier »."
            : v.nonMesurable ? `Écart n.d. : ${row.moteur?.motif ?? "conso théorique absente"}. Le site n'est pas « à qualifier ».`
            : v.nonCertifiable ? "Non certifiable : une borne ou une livraison n'est pas confirmée. Le site n'est pas « à qualifier »."
            : row.moteur && v.statut === "CERTIFIE" && v.ecart != null && v.seuil != null && Math.abs(v.ecart) > v.seuil ? "Écart du mois au-delà du seuil, mais le bilan terrain est certifié : rien à qualifier."
            : bilanHorsSeuil(row, v.ecart, v.seuil) ? `Bilan terrain ${bilanDates(row.moteur!.bilan_terrain!)} hors de son seuil (écart ${signe(-row.moteur!.bilan_terrain!.ecart_l)}, seuil ${fr(row.moteur!.bilan_terrain!.seuil_l)}) : à traiter, même si l'écart du mois est dans le sien.`
            : aQualifier([row]).length > 0 ? "« À qualifier » : la cuve s'est vidée plus que le théorique." : "Pas « à qualifier » : la cuve ne s'est pas vidée plus que le théorique au-delà du seuil."}
        </div>
      </div>
      {surBilans && (
        <div style={card}>
          <Titre>Relevés réels de la cuve</Titre>
          {ligne(`Départ · ${dateFr(rel.depart.date)} (${rel.depart.source ?? "source n.d."})`, fr(rel.depart.litres, "L", 1))}
          {rel.fin.date ? ligne(`Fin · ${dateFr(rel.fin.date)} (${rel.fin.source ?? "source n.d."})`, fr(rel.fin.litres, "L", 1)) : ligne("Fin", row.stock_final_terrain?.jours_ouverts != null ? "pas encore de relevé" : "n.d.")}
          {rel.dernier && ligne(`Dernier connu · ${dateFr(rel.dernier.date)} (${rel.dernier.source ?? "source n.d."})`, fr(rel.dernier.litres, "L", 1), true)}
          {row.dernier_releve?.fms_date && ligne(`Fuel Sensor · ${dateFr(row.dernier_releve.fms_date)}, pour information`, fr(row.dernier_releve.fms_l, "L", 1))}
          {(rel.dernier?.motif || (!rel.fin.date && rel.fin.motif)) && <div style={{ fontSize: 12, color: FT.textMid, marginTop: 4 }}>{rel.dernier?.motif ?? rel.fin.motif}.</div>}
        </div>
      )}
      <div style={card}>
        <Titre>Action en cours</Titre>
        <div style={{ fontSize: 12.5, color: FT.textMid }}>{row.stock?.action || "n.d."}</div>
        <div style={{ fontSize: 11.5, color: FT.textSub, marginTop: 4 }}>Responsable, échéance, statut et ticket ENOC : module d'actions non disponible.</div>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" style={bouton(false)} disabled title="Demande de relevé : circuit non disponible dans EnerTrack">Demander un relevé</button>
        <button type="button" style={bouton(peutCertifier)} disabled={!peutCertifier} aria-expanded={manuel} onClick={() => setManuel((m) => !m)}
          title={peutCertifier ? undefined : surBilans ? "La certification se fait sur les bilans terrain : vue Direction, « Bilans terrain à traiter »" : row.stock?.bilan_id == null ? "Aucun bilan de stock à certifier pour ce site" : "Réservé aux rôles Fuel qui certifient"}>Certifier manuellement…</button>
        <button type="button" style={bouton(true)} onClick={onFicheComplete}>Fiche complète</button>
      </div>
      {surBilans && <div style={{ fontSize: 12, color: FT.textSub }}>Certification : elle se fait sur les bilans terrain, dans la vue Direction (« Bilans terrain à traiter »).</div>}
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
          <div style={{ fontSize: 11.5, color: FT.textSub }}>Pièce jointe : non disponible.</div>
          <button type="button" style={bouton(ok, true)} disabled={!ok} onClick={enregistrer}>Certifier avec justification</button>
        </div>
      )}
      {etat && <div role="status" style={{ fontSize: 12.5, color: FT.textMid }}>{etat}</div>}
      <div style={card}>
        <Titre>Historique de certification</Titre>
        <div style={{ fontSize: 12.5, color: FT.textMid }}>{row.certification?.date ? `${dateFr(row.certification.date)} · ${row.certification.niveau ?? "certifié"} par ${row.certification.par ?? "n.d."}${row.certification.commentaire ? ` — ${row.certification.commentaire}` : ""}` : "Aucune certification manuelle."}</div>
      </div>
    </aside>
    </div>
  );
}

// ─────────────────────────────── Onglet « À qualifier » : selon le profil Fuel connecté ───────────────────────────────
const ROLES_LIB: Record<string, string> = { FUEL_MANAGER: "Fuel Manager", ENERGY_DESK_LOCAL: "Energy Desk Manager local", SUPPORT_REGIONAL: "Support régional Energy Desk", OM: "O&M", DIRECTION: "Direction" };
const ROLE_NOTE: Record<string, string> = {
  FUEL_MANAGER: "Valide ou rejette les vols et vidanges déclarés dans ENOC.",
  ENERGY_DESK_LOCAL: "Valide ou rejette les vols et vidanges déclarés dans ENOC.",
  SUPPORT_REGIONAL: "Lecture, contrôle, commentaire et export : aucune écriture sur les quantités.",
};

export function aQualifier(rows: ConsoRow[]) {
  return rows.map((r) => ({ r, v: valeursSite(r) }))
    // fin estimée ou site non certifiable : l'écart n'est pas une perte à qualifier (P1-14, A2)
    // moteur unique : un bilan certifié n'a rien à qualifier ; le reste à qualifier est l'écart lui-même, pertes déjà validées et
    // régularisations d'un mois déjà envoyé déduites
    // D3 : une variation négative n'est pas une perte, elle a son propre statut
    .filter(({ r, v }) => !v.nonMesurable && !v.nonCertifiable && !(r.moteur && (v.statut === "CERTIFIE" || estNegatif(r)))
      && v.brute != null && v.theo != null && v.seuil != null && (!r.moteur || v.ecart != null))
    // un bilan terrain qui commence avant le mois peut dépasser son seuil alors que la part du mois tient dans le sien : le bilan décide
    .map(({ r, v }) => { const bt = bilanHorsSeuil(r, v.ecart, v.seuil); return { r, v, bt, plafond: bt ? bt.ecart_l : r.moteur ? -v.ecart! : v.brute! - v.theo! }; })
    .filter(({ v, bt, plafond }) => plafond > (bt ? bt.seuil_l : v.seuil!))
    .sort((a, b) => b.plafond - a.plafond);
}

type DeclSite = { vol: number; vidange: number; ecart: number; valVol: number; valVidange: number };

export function OngletAQualifier({ rows, droits, mois = null, isAdmin = false, perimetre, onSite }: { rows: ConsoRow[]; droits: DroitsFuel | undefined; mois?: string | null; isAdmin?: boolean; perimetre?: PerimetreSites; onSite: (r: ConsoRow) => void }) {
  const liste = useMemo(() => aQualifier(rows), [rows]);
  // A3 : les trois natures viennent des déclarations ENOC du mois, la même liste (et les mêmes totaux) que la vue Direction
  const decl = useQuery({ queryKey: ["fuel-declarations-cloture", mois], queryFn: () => getDeclarationsCloture(mois as string), enabled: !!mois, staleTime: 30_000, retry: false });
  const parSite = useMemo(() => {
    const m = new Map<string, DeclSite>();
    for (const x of decl.data?.lignes ?? []) {
      if (!x.compte) continue;
      const e = m.get(x.site_id) ?? { vol: 0, vidange: 0, ecart: 0, valVol: 0, valVidange: 0 };
      const cle = x.cle_nature ?? x.famille, val = x.statut === "VALIDATED" || x.statut === "CLOSED";
      if (cle === "ECART") e.ecart += x.litres;
      else if (cle === "VIDANGE") { e.vidange += x.litres; if (val) e.valVidange += x.litres; }
      else { e.vol += x.litres; if (val) e.valVol += x.litres; }
      m.set(x.site_id, e);
    }
    return m;
  }, [decl.data]);
  const pertesDe = (id: string) => { const e = parSite.get(id); return !decl.data ? null : e ? e.vol + e.vidange : 0; };
  const typeDe = (id: string) => { const e = parSite.get(id); return !decl.data ? "n.d." : [e?.vol ? "Vol" : null, e?.vidange ? "Vidange / fuite" : null, e?.ecart ? "Écart d'inventaire" : null].filter(Boolean).join(" · ") || "—"; };
  const famVol = decl.data?.familles.find((f) => f.famille === "VOL");
  const [sel, setSel] = useState<string | null>(null);
  const somme = (f: (x: (typeof liste)[number]) => number | null) => liste.reduce((s, x) => s + (f(x) ?? 0), 0);
  const avecPertes = liste.filter((x) => (pertesDe(x.r.site_id) ?? 0) > 0);
  const role = droits?.role_fuel ?? null;
  const libRole = role ? ROLES_LIB[role] ?? role : isAdmin ? "Tous les droits Fuel (admin ou mode transition)" : "Aucun rôle Fuel";
  const note = role ? ROLE_NOTE[role] ?? "Lecture." : isAdmin ? "Sans rôle Fuel attribué, le serveur accorde tous les droits Fuel (admin, ou tant qu'aucun Energy Desk local n'est actif)." : "Lecture seule.";
  const s = liste.find((x) => x.r.site_id === sel) ?? null;
  useEffect(() => {
    if (!sel) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setSel(null); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [sel]);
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
        <Titre sub="Variation brute = stock début + livré + ajouts/retraits − stock fin, sans aucune perte déduite. Un site est « à qualifier » quand sa variation, pertes déjà validées et régularisations d'un mois déjà envoyé déduites, dépasse le théorique de plus que le seuil.">
          Sites à qualifier — la cuve s'est vidée plus que ce que le GE aurait dû brûler
        </Titre>
        {perimetre && perimetre.hors_tableau > 0 && <div role="note" style={{ fontSize: 12.5, color: FT.textMid, marginBottom: 8 }}>Liste établie sur les sites du tableau ; les {perimetre.hors_tableau.toLocaleString("fr-FR")} autres
          sites du périmètre sont suivis par leurs bilans terrain, dans la vue Direction.</div>}
        <div style={grid(190)}>
          <Kpi label="Sites à qualifier" value={liste.length.toLocaleString("fr-FR")} sub="variation − pertes validées − régularisation − théorique > seuil" />
          <Kpi label="Plafond qualifiable" value={fr(liste.length ? somme((x) => x.plafond) : null)} sub="Σ (variation − pertes validées − régularisation − théorique)" tone={FT.red} />
          {(decl.data?.natures ?? []).map((n) => (
            <Kpi key={n.nature} label={n.libelle} value={n.declarations ? fr(n.litres) : "aucune déclaration"} tone={n.nature === "ECART" ? FT.navy : FT.orange}
              sub={`${n.declarations.toLocaleString("fr-FR")} déclaration(s), ${n.sites.toLocaleString("fr-FR")} site(s)${n.nature === "ECART" ? " · ni conso, ni perte" : ` · validés ${fr(n.valides_l)}`}`} />))}
        </div>
        {famVol && <div style={{ fontSize: 12.5, color: FT.textMid, marginTop: 8 }}>Vols et vidanges à instruire en {moisLib(mois)} : <b>{fr(famVol.litres)}</b> sur {famVol.declarations.toLocaleString("fr-FR")} déclaration(s), le même total que la vue Direction ;
          {" "}dont {fr(somme((x) => pertesDe(x.r.site_id)))} sur {avecPertes.length.toLocaleString("fr-FR")} site(s) de la liste ci-dessous.</div>}
        {decl.isLoading && <div role="status" style={{ fontSize: 12.5, color: FT.textSub, marginTop: 8 }}>Déclarations ENOC : chargement…</div>}
        {decl.isError && <div role="alert" style={{ fontSize: 12.5, color: FT.red, marginTop: 8 }}>Déclarations ENOC indisponibles : natures et litres n.d.</div>}
      </div>
      {profil}
      {mois && <div style={card}><DeclarationsCloturePanel mois={mois} /></div>}
      <div style={{ ...card, padding: 0, overflow: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>{([["Identification", 2, FT.navy], ["Comparaisons", 3, "#1A56C4"], ["Pertes", 2, "#B45309"]] as const).map(([g, n, c], k) => (
              <Fragment key={g}>{k > 0 && <Espace th />}<th colSpan={n} style={{ ...thGroupe, background: c }}>{g}</th></Fragment>))}</tr>
            <tr>{["Site", "Région", "Variation brute (L)", "Théorique (L)", "Plafond qualifiable (L)", "Vols et vidanges déclarés (L)", "Nature"].map((h, k) => (
              <Fragment key={h}>{(k === 2 || k === 5) && <Espace th />}<th style={thCompact}>{h}</th></Fragment>))}</tr>
          </thead>
          <tbody>
            {liste.length === 0 && <tr><td style={{ ...tdCompact, color: FT.textSub }} colSpan={9}>Aucun site à qualifier sur cette période.</td></tr>}
            {liste.slice(0, 300).map((x, k) => (
              <tr key={x.r.site_id} style={{ background: sel === x.r.site_id ? FT.blueL : k % 2 ? FT.cardAlt : FT.card }}>
                <td style={{ ...tdCompact, minWidth: 120 }}><button type="button" style={lien} onClick={() => setSel(x.r.site_id)}>{x.r.site_id}</button></td>
                <td style={tdCompact}>{x.v.region ?? "—"}</td>
                <Espace />
                <td style={tdCompact}>{fr(x.v.brute, "", 0)}{Math.abs(x.v.regul) >= 1 ? sousTexte(`dont régularisation ${signe(x.v.regul)}`) : null}</td><td style={tdCompact}>{fr(x.v.theo, "", 0)}</td>
                <td style={{ ...tdCompact, color: FT.red, fontWeight: 700 }}>{fr(x.plafond, "", 0)}{x.bt ? sousTexte(`bilan terrain ${bilanDates(x.bt)}`) : null}</td>
                <Espace />
                <td style={tdCompact}>{fr(pertesDe(x.r.site_id), "", 0)}</td><td style={tdCompact}>{typeDe(x.r.site_id)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ fontSize: 11.5, color: FT.textSub }}>Triés par plafond{liste.length > 300 ? " · 300 premiers affichés" : ""}. Vols, vidanges et écarts d'inventaire : déclarations ENOC du mois. Cliquer sur un site ouvre sa fiche de qualification.</div>
      {s && (
        <div onClick={() => setSel(null)} style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.35)", zIndex: 55, display: "grid", placeItems: "center", padding: 16 }}>
        <div role="dialog" aria-modal="true" aria-label={`Qualification des pertes ${s.r.site_id}`} onClick={(e) => e.stopPropagation()}
          style={{ width: "min(1000px, 100%)", maxHeight: "88vh", overflow: "auto", background: FT.pageBg, borderRadius: FT.radius, boxShadow: "0 24px 60px rgba(15,23,42,.25)", padding: 16, display: "grid", gap: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontSize: 15, fontWeight: 800, color: FT.navy }}>Qualification des pertes — {s.r.site_id}</div>
          <button type="button" aria-label="Fermer" onClick={() => setSel(null)} style={{ ...lien, fontSize: 20, color: FT.textSub }}>×</button>
        </div>
        <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))" }}>
          <div style={card}>
            <div style={{ fontSize: 11, fontWeight: 800, color: FT.textSub }}>FICHE SITE · QUALIFICATION DES PERTES</div>
            <div style={{ fontSize: 16, fontWeight: 800 }}>{s.r.site_id}</div>
            <div style={{ fontSize: 12, color: FT.textSub, marginBottom: 8 }}>{s.v.region ?? "—"} · statut avant qualification : {s.v.statut === "NON_CERTIFIE" ? "Non certifié" : s.v.statut === "CERTIFIE" ? "Certifié" : s.v.statutLib ?? "Non calculable"}</div>
            <Titre>Bilan de la cuve</Titre>
            {([["stock initial", s.r.stock_initial_sources?.retenue_l], ["+ livré (EYDON, carte TOTAL)", s.r.ravitaillement ? (s.r.ravitaillement.eydon_l ?? 0) + (s.r.ravitaillement.carte_total_l ?? 0) : null],
              ["+ ajouts − retraits", s.r.ravitaillement ? (s.r.ravitaillement.ajout_l ?? 0) - (s.r.ravitaillement.retrait_l ?? 0) : null], ["− stock final", s.r.stock_final_sources?.retenue_l],
              ["= Variation brute", s.v.brute], ["− vol validé", decl.data ? parSite.get(s.r.site_id)?.valVol ?? 0 : null], ["− vidange validée", decl.data ? parSite.get(s.r.site_id)?.valVidange ?? 0 : null], ["= Conso retenue", s.v.retenue],
              ...(Math.abs(s.v.regul) >= 1 ? [["dont régularisation d'un mois déjà envoyé, hors de l'écart", s.v.regul]] : []), ["Théorique", s.v.theo],
              ["Écart résiduel du mois (théorique − conso, hors régularisation)", s.v.ecart],
              ...(s.bt ? [[`Écart du bilan terrain ${bilanDates(s.bt)} (seuil ${fr(s.bt.seuil_l)})`, -s.bt.ecart_l]] : []), ["Plafond qualifiable restant", s.plafond]] as Array<[string, number | null | undefined]>).map(([l, val]) => (
              <div key={l} style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, padding: "3px 0", borderBottom: `1px solid ${FT.border}`, fontWeight: l.startsWith("=") ? 800 : 400 }}>
                <span>{l}</span><span style={{ fontVariantNumeric: "tabular-nums" }}>{fr(val, "L")}</span>
              </div>
            ))}
            <div style={{ fontSize: 12.5, color: FT.textMid, marginTop: 6 }}>{s.r.moteur?.type === "ANALYSE" ? "Écart hors seuil" : "Non certifié"} : la cuve a perdu {fr(s.plafond)} de plus que ce que le GE aurait dû brûler.{(pertesDe(s.r.site_id) ?? 0) > 0 ? " Une perte est déclarée dans ENOC." : ""}</div>
            <button type="button" style={{ ...lien, marginTop: 6 }} onClick={() => onSite(s.r)}>Ouvrir la fiche site complète</button>
          </div>
          <div style={{ ...card, display: "grid", gap: 8, alignContent: "start" }}>
            <Titre>Pertes du site</Titre>
            {mois ? <div style={{ overflowX: "auto" }}><DeclarationsCloturePanel mois={mois} site={s.r.site_id} /></div> : <div style={{ fontSize: 12.5, color: FT.textSub }}>Déclarations ENOC : choisir une période.</div>}
            {profil}
            <div style={{ fontSize: 12.5, color: FT.textMid }}>
              {parSite.has(s.r.site_id) ? (decl.data?.peut_valider ? "La validation ou le rejet se fait ici, déclaration par déclaration." : "La validation ou le rejet se fait dans cette liste, par le Fuel Manager ou l'Energy Desk Manager local.")
                : "Un vol ou une vidange se déclare dans ENOC ; la déclaration apparaît ensuite ici, à valider ou à rejeter."}</div>
          </div>
        </div>
        </div>
        </div>
      )}
    </section>
  );
}

// ─────────────────────────────── Vue « Synthèse analyses » ───────────────────────────────
type Col = [string, (r: ConsoRow) => string];
const f1 = (v: number | null | undefined, dec = 1) => fr(v, "", dec);
/** Verdict de l'analyse 1. Moteur unique : sur un mois entier, le statut du bilan terrain (le même que partout) ; sur une période
 *  d'analyse, seuls les écarts mesurables ont une lecture dans / hors seuil. Avant décembre 2026 : l'alerte de la ligne. */
const verdictStock = (r: ConsoRow): Alerte => {
  const av = r.analyse_variation, mu = r.moteur;
  if (!mu) return av?.alerte;
  if (mu.type === "ANALYSE" && av?.dans_seuil != null) return av.dans_seuil ? "Conforme" : "En écart";
  if (mu.type === "ANALYSE") {                    // règle § 15.3, jamais le seuil choisi dans le tableau détaillé
    const s = seuilUnique(mu.theorique_comparee_l ?? av?.conso_theorique_retenue_l ?? mu.conso_theorique_l);
    return mu.mesurable && !mu.non_certifiable && mu.ecart_l != null && s != null ? (Math.abs(mu.ecart_l) <= s ? "Conforme" : "En écart") : null;
  }
  return av?.certification?.statut === "CERTIFIE" ? "Conforme" : av?.certification?.statut === "NON_CERTIFIE" ? "En écart" : null;
};
const detailStock = (r: ConsoRow) => {
  const av = r.analyse_variation, c = av?.certification;
  if (!r.moteur || !c) return av?.alerte_detail ?? av?.alerte_motif;
  const lu = r.moteur.type === "ANALYSE" ? verdictStock(r) : null;
  if (lu) return `${lu === "Conforme" ? "Écart dans le seuil" : "Écart hors seuil"} · écart ${signe(av?.delta_mesure_l ?? -r.moteur.ecart_l!)} · seuil ${fr(av?.seuil_certification_l ?? seuilUnique(r.moteur.theorique_comparee_l ?? av?.conso_theorique_retenue_l ?? r.moteur.conso_theorique_l))}`;
  return [c.libelle, c.motif && c.motif !== c.libelle ? c.motif : null, r.moteur.mesurable && r.moteur.ecart_l != null ? `écart ${signe(-r.moteur.ecart_l)}` : null].filter(Boolean).join(" · ");
};
const ANALYSES: Array<{ num: number; id: string; titre: string; q: string; get: (r: ConsoRow) => Alerte; detail: (r: ConsoRow) => string | null | undefined; cols: Col[] }> = [
  { num: 1, id: "a1", titre: "Stock vs théorique", q: "La variation de stock est-elle dans le seuil de la conso théorique ?", get: verdictStock,
    detail: detailStock,
    cols: [["Théorique retenue (L)", (r) => f1(r.analyse_variation?.conso_theorique_retenue_l)], ["Variation de stock (L)", (r) => f1(r.analyse_variation?.variation_l)],
      ["Grande différence ?", (r) => r.analyse_variation?.grande_difference ?? "n.d."], ["Delta théo − observée (L)", (r) => f1((r.moteur ? r.analyse_variation?.delta_mesure_l : null) ?? r.analyse_variation?.delta_l)],
      ["Seuil (L)", (r) => f1(r.moteur ? valeursSite(r).seuil : r.analyse_variation?.tolerance_l)]] },
  { num: 2, id: "a2", titre: "Mois vs mois précédent (information)", q: "La conso du mois est-elle proche de celle du mois précédent ?", get: (r) => r.analyse_mensuelle?.alerte,
    detail: (r) => r.analyse_mensuelle?.alerte_detail ?? r.analyse_mensuelle?.alerte_motif,
    cols: [["Jours", (r) => f1(r.analyse_mensuelle?.nb_jours, 0)], ["Conso moyenne (L/j)", (r) => f1(r.analyse_mensuelle?.conso_moyenne_l_j, 2)], ["Estimation du mois (L)", (r) => f1(r.analyse_mensuelle?.estimation_mois_l)],
      ["Équivalent mois précédent (L)", (r) => f1(r.analyse_mensuelle?.equivalent_n1_l)], ["Delta (L)", (r) => f1(r.analyse_mensuelle?.delta_l)], ["Seuil (L)", (r) => f1(r.analyse_mensuelle?.tolerance_l ?? r.analyse_mensuelle?.seuil_alerte_l)]] },
  { num: 3, id: "a3", titre: "Estimation vs target (information)", q: "La conso estimée respecte-t-elle le target du site ?", get: (r) => r.analyse_target?.alerte,
    detail: (r) => r.analyse_target?.alerte_detail ?? r.analyse_target?.alerte_motif,
    cols: [["Target du mois (L)", (r) => f1(r.analyse_target?.target_mois_l)], ["Estimation du mois (L)", (r) => f1(r.analyse_target?.estimation_mois_l)],
      ["Delta target − estimation (L)", (r) => f1(r.analyse_target?.delta_l)], ["Seuil (L)", (r) => f1(r.analyse_target?.tolerance_l ?? r.analyse_target?.seuil_alerte_l)]] },
];
// § 15.3 : seul l'écart de stock (analyse 1) rend un site prioritaire ; les analyses 2 et 3, données pour information, ne font que le classer.
const PRIO = [{ n: 3, p: "P1", lib: "P1 · visite terrain", q: "l'écart de stock et les 2 analyses d'information" }, { n: 2, p: "P2", lib: "P2 · relevé à refaire", q: "l'écart de stock et 1 analyse d'information" },
  { n: 1, p: "P3", lib: "P3 · contrôle bureau", q: "l'écart de stock seul" }];
// Période d'analyse : pas de projection au mois, donc pas d'analyses 2 et 3 pour classer les sites ; une seule liste, l'écart hors seuil.
const PRIO_ANALYSE = [{ n: 1, p: "P1", lib: "Écart hors seuil", q: "l'écart de stock (les analyses 2 et 3 demandent un mois entier)" }];
const enAlerte = (a: Alerte) => a === "En écart" || a === "Variation négative";
const pastille = (a: Alerte) => a === "Conforme" ? { t: "Conforme", c: FT.green, b: FT.greenL } : a === "En écart" ? { t: "En écart", c: FT.red, b: FT.redL }
  : a === "Variation négative" ? { t: "⊖ Var. négative", c: FT.orange, b: FT.orangeL } : { t: "n.d.", c: FT.textSub, b: FT.cardAlt };
function Pastille({ a }: { a: Alerte }) { const p = pastille(a); return <span style={{ padding: "1px 8px", borderRadius: 999, background: p.b, color: p.c, fontWeight: 700, fontSize: 12, whiteSpace: "nowrap" }}>{p.t}</span>; }

/** A1 : même périmètre partout. */
type PerimetreSites = VueEnsembleData["perimetre"];
/** Nombre de sites du périmètre. Le total du tableau contient aussi les sites boostés, comptés à part : ne jamais lui ajouter les sites hors tableau. */
export const nbSitesPerimetre = (total: number, p: PerimetreSites | undefined) => (p && p.hors_tableau > 0 ? p.sites : total);
/** Le même périmètre, dit en toutes lettres : « 814 sites, dont 551 dans ce tableau et 263 … ». */
export const perimetreLib = (total: number, p: PerimetreSites | undefined) => {
  const n = (x: number) => x.toLocaleString("fr-FR");
  if (!p || p.hors_tableau <= 0) return `${n(total)} sites`;
  return `${n(p.sites)} sites, dont ${n(p.sites - p.hors_tableau)} dans ce tableau et ${n(p.hors_tableau)} ${p.hors_tableau_note}`
    + (p.hors_chaine?.sites ? ` ; à part, ${n(p.hors_chaine.sites)} site(s) du tableau sans suivi de stock (${p.hors_chaine.motifs.map((x) => `${n(x.sites)} ${x.motif}`).join(", ")})` : "")
    + (p.sites_boostes > 0 ? ` ; à part, ${n(p.sites_boostes)} site(s) boosté(s) par GE mobile` : "");
};

/** Sites d'une synthèse : ceux du périmètre commun présents dans le tableau (les sites boostés ont leur onglet, ils sont comptés à part). */
export const lignesPerimetre = (rows: ConsoRow[], p: PerimetreSites | undefined) => (p ? rows.filter((r) => !r.boost) : rows);
/** Rappel affiché quand des sites du périmètre ne sont pas dans le tableau : les totaux d'une synthèse ne les contiennent pas. */
const noteTotaux = (nb: number, p: PerimetreSites | undefined) => (p && p.hors_tableau > 0
  ? `Totaux et pourcentages de cette page : ${nb.toLocaleString("fr-FR")} sites du tableau. Les ${p.hors_tableau.toLocaleString("fr-FR")} autres sites du périmètre sont comptés dans les vues Direction et Analyste.` : null);

export function SyntheseAnalyses({ rows: toutes, seuils, onSite, analyse = false, perimetre, compteur }: { rows: ConsoRow[]; seuils: Array<string | null | undefined>; onSite: (r: ConsoRow) => void; analyse?: boolean; perimetre?: PerimetreSites;
  /** Compteur unique du mois (bilans terrain), pour le rappeler à côté du compte du tableau. */
  compteur?: { sites: number; certifies: number | null } | null }) {
  const rows = useMemo(() => lignesPerimetre(toutes, perimetre), [toutes, perimetre]);
  const moteur = rows.some((r) => r.moteur);
  const PRIOS = analyse ? PRIO_ANALYSE : PRIO;
  const [OK, ok] = analyse ? ["Dans le seuil", "dans le seuil"] : ["Certifiés", "certifiés"];      // A1 : jamais « certifié » sur une période d'analyse
  const [filtre, setFiltre] = useState<string>("P1");
  const [q, setQ] = useState("");
  const [selA, setSelA] = useState("a1");
  const [mode, setMode] = useState<"syn" | "det">("syn");
  const [filtA, setFiltA] = useState<string>("all");
  const [qA, setQA] = useState("");
  const [ouverte, setOuverte] = useState(false);
  useEffect(() => {
    if (!ouverte) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOuverte(false); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [ouverte]);
  const stats = ANALYSES.map((a) => {
    const v = rows.map(a.get);
    const conf = v.filter((x) => x === "Conforme").length, ec = v.filter((x) => x === "En écart").length, neg = v.filter((x) => x === "Variation négative").length;
    return { ...a, conf, ec, neg, per: conf + ec + neg, hors: v.length - conf - ec - neg };
  });
  const parSite = rows.map((r) => {
    const v = ANALYSES.map((a) => a.get(r));
    const n = v.filter(enAlerte).length;
    return { r, v, n, p: enAlerte(v[0]) ? (analyse ? "P1" : PRIO.find((x) => x.n === n)?.p ?? null) : null };
  });
  const negPartout = parSite.filter((s) => s.v.every((x) => x === "Variation négative")).length;
  const varNulleNeg = rows.filter((r) => verdictStock(r) === "Variation négative" && r.analyse_variation?.variation_l === 0).length;
  // Analyses 2 et 3 sur une période qui n'est pas un mois entier : aucune projection au mois, n.d. avec son motif
  // (motif commun à toute la période, jamais celui d'un seul site ; rien ne change avant décembre 2026)
  const motifNd = (i: number) => (i === 0 || !moteur || stats[i].per > 0 ? null : rows.map((r) => r.analyse_mensuelle?.estimation_mois_motif).find(Boolean) ?? null);
  const visibles = parSite.filter((s) => (filtre === "TOUS" || s.p === filtre) && (!q || s.r.site_id.toLowerCase().includes(q.toLowerCase())));
  const A = stats.find((s) => s.id === selA)!;
  const iA = ANALYSES.findIndex((x) => x.id === selA);
  const detail = rows.filter((r) => (filtA === "all" || A.get(r) === filtA) && (!qA || r.site_id.toLowerCase().includes(qA.toLowerCase())));
  // Analyse 1 : sommes des valeurs de l'API (théorique retenue, variation, delta) ; le delta est pris sur les sites qui ont les deux.
  const a1 = useMemo(() => {
    let theo = 0, nTheo = 0, varia = 0, nVaria = 0, theoC = 0, variaC = 0, nC = 0, deltaApi = 0, nDeltaApi = 0, grande = 0, regul = 0;
    for (const r of rows) {
      const av = r.analyse_variation; const t = av?.conso_theorique_retenue_l ?? null, v = av?.variation_l ?? null;
      if (t != null) { theo += t; nTheo++; }
      if (v != null) { varia += v; nVaria++; }
      // moteur unique : périmètre commun = sites dont l'écart est mesurable, conso hors régularisations d'un mois déjà envoyé
      if (r.moteur) { if (t != null && av?.delta_l != null) { theoC += t; variaC += t - av.delta_l; nC++; if (v != null) regul += v - (t - av.delta_l); } }
      else if (t != null && v != null) { theoC += t; variaC += v; nC++; }
      if (av?.delta_l != null) { deltaApi += av.delta_l; nDeltaApi++; }
      if (av?.grande_difference === "Oui") grande++;
    }
    return { theo: nTheo ? theo : null, nTheo, varia: nVaria ? varia : null, nVaria, theoCommun: nC ? theoC : null, variaCommun: nC ? variaC : null, nCommun: nC,
      delta: nC ? theoC - variaC : null, ecartPct: nC && theoC ? Math.round((100 * (variaC - theoC)) / theoC) : null, deltaApi: nDeltaApi ? deltaApi : null, nDeltaApi, grande, regul };
  }, [rows]);
  // Analyse 2 : sommes des valeurs de l'API du bloc mensuel (estimation N, équivalent N-1, delta, conso moyenne).
  const a2 = useMemo(() => {
    let est = 0, nEst = 0, eq = 0, nEq = 0, de = 0, nDe = 0, moy = 0, nMoy = 0;
    let moisN: string | null = null, moisN1: string | null = null, jours: number | null = null;
    for (const r of rows) {
      const m = r.analyse_mensuelle; if (!m) continue;
      moisN ??= m.mois_n_libelle ?? null; moisN1 ??= m.mois_n1_libelle ?? null; jours ??= m.jours_mois_n ?? null;
      if (m.estimation_mois_l != null) { est += m.estimation_mois_l; nEst++; }
      if (m.equivalent_n1_l != null) { eq += m.equivalent_n1_l; nEq++; }
      if (m.delta_l != null) { de += m.delta_l; nDe++; }
      if (m.conso_moyenne_l_j != null) { moy += m.conso_moyenne_l_j; nMoy++; }
    }
    const e = nEst ? est : null, q = nEq ? eq : null;
    return { est: e, nEst, eq: q, nEq, delta: nDe ? de : null, nDe, moy: nMoy ? moy : null, nMoy, moisN, moisN1, jours,
      diff: e != null && q != null ? e - q : null, pctVar: e != null && q ? Math.round((100 * (e - q)) / q) : null };
  }, [rows]);
  // Analyse 3 : sommes des valeurs de l'API du bloc target (target du mois, estimation, delta Target − Estimation, target journalier).
  const a3 = useMemo(() => {
    let ta = 0, nTa = 0, es = 0, nEs = 0, de = 0, nDe = 0, tj = 0, nTj = 0; let moisN: string | null = null;
    for (const r of rows) {
      const t = r.analyse_target; if (!t) continue;
      moisN ??= t.mois_n_libelle ?? null;
      if (t.target_mois_l != null) { ta += t.target_mois_l; nTa++; }
      if (t.estimation_mois_l != null) { es += t.estimation_mois_l; nEs++; }
      if (t.delta_l != null) { de += t.delta_l; nDe++; }
      if (t.target_l_j != null) { tj += t.target_l_j; nTj++; }
    }
    const a = nTa ? ta : null, b = nEs ? es : null;
    return { target: a, nTa, est: b, nEs, delta: nDe ? de : null, nDe, tj: nTj ? tj : null, moisN, diff: a != null && b != null ? a - b : null };
  }, [rows]);
  const sansTarget = rows.length - a3.nTa;
  const nf0 = (n: number) => n.toLocaleString("fr-FR");
  const entete: { kpis: Array<[string, number | null, string, boolean]>; phrase: string } | null = iA === 0 ? {
    kpis: [["Conso théorique retenue", a1.theo, `${nf0(a1.nTheo)} sites`, false], ["Variation de stock considérée", a1.varia, `${nf0(a1.nVaria)} sites`, false],
           ["Delta théorique − observée", a1.delta, `${nf0(a1.nCommun)} sites ${moteur ? "dont l'écart est mesurable" : "avec les deux valeurs"}`, true]],
    phrase: `Delta calculé sur les ${nf0(a1.nCommun)} sites ${moteur ? "dont l'écart est mesurable" : "où les deux valeurs existent"} : ${fr(a1.theoCommun)} théoriques contre ${fr(a1.variaCommun)} mesurés${a1.ecartPct != null ? ` (${a1.ecartPct > 0 ? "+" : "−"}${Math.abs(a1.ecartPct)} %)` : ""}.${Math.abs(a1.regul) >= 1 ? ` La variation contient en plus ${signe(a1.regul)} de régularisations d'un mois déjà envoyé, hors du delta.` : ""}`,
  } : iA === 1 ? {
    kpis: [[`Estimation ${a2.moisN ?? "du mois"}`, a2.est, `${nf0(a2.nEst)} sites`, false],
           [`Équivalent ${a2.moisN1 ?? "mois précédent"}${a2.jours ? ` sur ${a2.jours} j` : ""}`, a2.eq, `${nf0(a2.nEq)} sites`, false],
           [`Delta ${a2.moisN ?? "N"} vs ${a2.moisN1 ?? "N-1"}`, a2.delta, `${nf0(a2.nDe)} sites avec les deux valeurs`, true]],
    phrase: `Conso moyenne de la période : ${a2.moy == null ? "n.d." : `${Math.round(a2.moy).toLocaleString("fr-FR")} L/j`} pour l'ensemble des sites${a2.nMoy ? ` (${nf0(a2.nMoy)} sites calculés)` : ""}.`,
  } : iA === 2 ? {
    kpis: [["Fuel target retenu (A)", a3.target, `${nf0(a3.nTa)} sites avec un target`, false], [`Estimation ${a3.moisN ?? "du mois"} retenue (B)`, a3.est, `${nf0(a3.nEs)} sites`, false],
           ["Delta A − B", a3.delta, `${nf0(a3.nDe)} sites avec les deux valeurs`, true]],
    phrase: `Target journalier cumulé : ${a3.tj == null ? "n.d" : `${Math.round(a3.tj).toLocaleString("fr-FR")} L/j`}. ${a3.nTa < rows.length ? "Seuls " : ""}${nf0(a3.nTa)} sites sur ${nf0(rows.length)} ont un target.`,
  } : null;
  const a3Coherent = a3.diff != null && a3.delta != null && Math.abs(a3.diff - a3.delta) < 1;
  const a2Coherent = a2.diff != null && a2.delta != null && Math.abs(a2.diff - a2.delta) < 1;
  const controles: Array<[boolean, string]> = iA === 2 ? [
    a3.diff == null || a3.delta == null ? [false, "Target ou estimation non disponibles : contrôle impossible."]
      : a3Coherent ? [true, `${fr(a3.target)} − ${fr(a3.est)} = ${signe(a3.diff)} : le delta est cohérent avec les totaux.`]
      : [false, `Incohérence. ${fr(a3.target)} − ${fr(a3.est)} = ${signe(a3.diff)}, mais le delta affiché est ${signe(a3.delta)}. L'estimation (B) couvre ${nf0(a3.nEs)} sites alors que le target ne couvre que ${nf0(a3.nTa)} sites : les deux totaux ne sont pas comparables.`],
    ...(sansTarget > 0 ? [[false, `${nf0(sansTarget)} sites sans target (n.d.) : ${pct(sansTarget, rows.length)} du parc échappe à ce contrôle.`] as [boolean, string]] : []),
  ] : iA === 1 ? [
    a2.diff == null || a2.delta == null ? [false, "Totaux ou delta non disponibles : contrôle impossible."]
      : a2Coherent ? [true, `${fr(a2.est)} − ${fr(a2.eq)} = ${signe(a2.diff)} : le delta total est cohérent avec les totaux.`]
      : [false, `Incohérence. ${fr(a2.est)} − ${fr(a2.eq)} = ${signe(a2.diff)}, mais le total affiché est ${signe(a2.delta)} : ${fr(Math.abs(a2.diff - a2.delta))} d'écart. Le delta est calculé sur les ${nf0(a2.nDe)} sites qui ont les deux valeurs, alors que les totaux couvrent ${nf0(a2.nEst)} et ${nf0(a2.nEq)} sites.`],
    ...(A.neg && a2.pctVar != null ? [[false, a2.pctVar < 0
      ? `La baisse de ${Math.abs(a2.pctVar)} % n'est une économie que si les ${nf0(A.neg)} variations négatives sont corrigées : elles tirent l'estimation ${a2.moisN ? `de ${a2.moisN} ` : ""}vers le bas.`
      : `La hausse de ${a2.pctVar} % est à confirmer après correction des ${nf0(A.neg)} variations négatives.`] as [boolean, string]] : []),
  ] : iA === 0 ? [
    a1.delta != null && a1.deltaApi != null && Math.abs(a1.delta - a1.deltaApi) < 1 && a1.nDeltaApi === a1.nCommun
      ? [true, `Le delta (${signe(a1.delta)}) est cohérent avec le périmètre commun de ${a1.nCommun.toLocaleString("fr-FR")} sites.`]
      : [false, `Le delta du périmètre commun (${signe(a1.delta)}, ${a1.nCommun.toLocaleString("fr-FR")} sites) diffère de la somme des deltas par site (${signe(a1.deltaApi)}, ${a1.nDeltaApi.toLocaleString("fr-FR")} sites).`],
    moteur && !analyse ? [true, `${nf0(A.conf)} sites certifiés dans ce tableau : statut des bilans terrain${compteur?.certifies != null ? `, sur ${nf0(compteur.certifies)} certifiés dans tout le périmètre (${nf0(compteur.sites)} sites), le même compteur que les vues Direction et Analyste` : ""}.`]
      : moteur ? [true, `${nf0(A.conf)} écarts dans le seuil et ${nf0(A.ec)} hors seuil : règle unique ${SEUIL_UNIQUE_LIB}, la même que les vues Direction et Analyste.`]
      : a1.grande === A.ec
      ? [true, `${a1.grande.toLocaleString("fr-FR")} sites marqués « grande différence » et ${A.ec.toLocaleString("fr-FR")} en écart : les deux règles sont alignées.`]
      : [false, `${a1.grande.toLocaleString("fr-FR")} sites marqués « grande différence » mais ${A.ec.toLocaleString("fr-FR")} en écart : les deux règles ne sont pas alignées.`],
    ...(varNulleNeg ? [[false, `${varNulleNeg} site(s) à 0 L classé(s) « Variation négative » : une variation nulle n'est pas négative.`] as [boolean, string]] : []),
  ] : [[true, `Périmètre : ${A.per.toLocaleString("fr-FR")} sites calculables sur ${rows.length.toLocaleString("fr-FR")}.`]];
  const actions = iA === 2 ? [
    ...(a3.diff != null && a3.delta != null && !a3Coherent ? [`Restreindre le total (B) aux ${nf0(a3.nTa)} sites qui ont un target.`] : []),
    ...(sansTarget > 0 ? ["Compléter les targets manquants depuis la typologie facturée et la puissance facturée."] : []),
    ...(A.ec ? [`Traiter les ${nf0(A.ec)} sites en écart avec leur target.`] : []),
  ] : iA === 1 ? [
    ...(a2.diff != null && a2.delta != null && !a2Coherent ? ["Afficher les totaux et le delta sur le même périmètre de sites."] : []),
    `Qualifier les ${nf0(A.ec)} écarts : GE à l'arrêt, site passé sur Grid, relevé faux ou livraison non saisie.`,
    ...(A.neg ? [`Corriger les ${nf0(A.neg)} variations négatives (livraison manquante dans ENOC ou relevé faux).`] : []),
  ] : [
    `Corriger les ${A.neg.toLocaleString("fr-FR")} variations négatives (livraison manquante dans ENOC ou relevé faux).`,
    iA === 0 ? `Traiter les ${A.ec.toLocaleString("fr-FR")} écarts par ordre de litres, en commençant par les « vol possible ».` : `Traiter les ${A.ec.toLocaleString("fr-FR")} sites en écart, en commençant par les P1.`,
    ...(A.hors ? [`Compléter les données des ${A.hors.toLocaleString("fr-FR")} sites hors périmètre.`] : []),
  ];
  // Seule l'analyse 1 (règle § 15.3) certifie ; les deux autres sont données pour information (28/12/2026)
  const certLib = (a: Alerte, r?: ConsoRow) => iA === 0 && !analyse && r?.moteur ? r.analyse_variation?.certification?.libelle ?? "Non calculable" : iA > 0 ? "information, sans effet sur la certification" : analyse ? (a === "Conforme" ? "Écart dans le seuil" : a === "Variation négative" ? "Variation négative" : a === "En écart" ? "Écart hors seuil" : "Non mesurable ou non certifiable") : (a === "Conforme" ? "Certifié automatiquement" : a === "Variation négative" ? "Non certifié · var. négative" : a === "En écart" ? "Non certifié · écart hors seuil" : "Non calculable");
  return (
    <section aria-label="Synthèse des analyses" style={{ display: "grid", gap: 10 }}>
      <div style={{ fontSize: 12.5, color: FT.textSub }}>{perimetreLib(rows.length, perimetre)} · chaque analyse a son propre périmètre de sites calculables</div>
      {noteTotaux(rows.length, perimetre) && <div role="note" style={{ fontSize: 12.5, color: FT.textMid }}>{noteTotaux(rows.length, perimetre)}</div>}
      <div style={grid(260)}>
        {stats.map((s, i) => (
          <button key={s.num} type="button" aria-haspopup="dialog" onClick={() => { setSelA(s.id); setOuverte(true); }}
            style={{ border: `1px solid ${FT.border}`, background: FT.card, borderRadius: FT.radius, boxShadow: FT.shadow, padding: "20px 22px", textAlign: "left", cursor: "pointer" }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: FT.textSub, letterSpacing: ".04em", textTransform: "uppercase" }}>{s.num} · {s.titre} · seuil {seuils[i] ?? "n.d."}</div>
            <div style={{ fontSize: 38, fontWeight: 800, color: FT.navy, margin: "8px 0 2px", fontVariantNumeric: "tabular-nums" }}>{pct(s.conf, s.per)}</div>
            <div style={{ fontSize: 13, color: FT.textSub }}>{i === 0 ? ok : "dans le seuil"} sur {s.per.toLocaleString("fr-FR")} sites calculables</div>
            {i === 0 && moteur && !analyse && compteur?.certifies != null && <div style={{ fontSize: 12, color: FT.textMid, marginTop: 4 }}>
              {compteur.certifies.toLocaleString("fr-FR")} certifiés sur {compteur.sites.toLocaleString("fr-FR")} sites du périmètre</div>}
            {motifNd(i) && <div style={{ fontSize: 12, color: FT.orange, marginTop: 4 }}>n.d. : {motifNd(i)}</div>}
            <div aria-hidden style={{ display: "flex", height: 8, borderRadius: 8, overflow: "hidden", background: FT.slateL, marginTop: 12 }}>
              {([[s.conf, FT.green], [s.ec, FT.red], [s.neg, FT.orange], [s.hors, "#C9D1DD"]] as Array<[number, string]>).map(([n, c], k) => <div key={k} style={{ width: `${rows.length ? (100 * n) / rows.length : 0}%`, background: c }} />)}
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 10, fontSize: 13 }}>
              <span style={{ color: FT.green }}><b>{s.conf}</b> {i === 0 ? ok : "dans le seuil"}</span><span style={{ color: FT.red }}><b>{s.ec}</b> en écart</span>
              <span style={{ color: FT.orange }}><b>{s.neg}</b> var. négative</span><span style={{ color: FT.textSub }}><b>{s.hors}</b> hors périmètre</span>
            </div>
          </button>
        ))}
      </div>
      <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))" }}>
        {/* Lecture croisée : comptages des verdicts des 3 analyses (aucun calcul nouveau). */}
        <div style={{ ...card, display: "grid", gap: 10, alignContent: "start" }}>
          <Titre>Lecture croisée</Titre>
          <p style={{ margin: 0, fontSize: 13, color: FT.textMid, lineHeight: 1.55 }}>
            {negPartout > 0
              ? <>Les mêmes <b style={{ color: FT.orange }}>{negPartout.toLocaleString("fr-FR")} variations négatives</b> bloquent les 3 analyses. Tant qu'une livraison manque dans ENOC ou qu'un relevé est faux, aucune des trois comparaisons n'est possible pour ces sites. Les corriger d'abord fait monter les trois taux de conformité en même temps.</>
              : <>Aucun site n'a une variation négative dans les 3 analyses à la fois.</>}
          </p>
          <p style={{ margin: 0, fontSize: 13, color: FT.textMid, lineHeight: 1.55 }}>
            {new Set(stats.map((x) => x.per)).size === 1
              ? <>Les 3 analyses portent sur le même périmètre : <b style={{ color: FT.text }}>{(stats[0]?.per ?? 0).toLocaleString("fr-FR")}</b> sites. Leurs taux se comparent directement.</>
              : <>Les périmètres ne sont pas les mêmes : {stats.map((x, k) => <Fragment key={x.id}>{k ? (k === stats.length - 1 ? " et " : ", ") : ""}<b style={{ color: FT.text }}>{x.per.toLocaleString("fr-FR")}</b></Fragment>)} sites.
                {" "}Comparer les taux d'une analyse à l'autre n'a de sens qu'en le précisant{(stats[2]?.per ?? 0) < rows.length ? <> ; l'analyse « target » ne couvre que {pct(stats[2]?.per ?? 0, rows.length)} du parc</> : null}.</>}
          </p>
        </div>
        <div style={card}>
          <Titre>Priorisation des sites</Titre>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr><th style={thCompact}>Sites en écart sur…</th><th style={thCompact}>Sites</th><th style={thCompact}>Priorité</th></tr></thead>
            <tbody>{PRIOS.map((x, k) => <tr key={x.p} style={{ background: k % 2 ? FT.cardAlt : FT.card }}><td style={tdCompact}>{x.q}</td><td style={tdCompact}>{parSite.filter((s) => s.p === x.p).length.toLocaleString("fr-FR")}</td><td style={{ ...tdCompact, fontWeight: 800 }}>{x.lib}</td></tr>)}</tbody>
          </table>
          <div style={{ fontSize: 11.5, color: FT.textSub, marginTop: 6 }}>Un site sans écart de stock (analyse 1) n'est pas prioritaire : les analyses 2 et 3 sont données pour information · {parSite.filter((s) => s.v.every((x) => x === "Conforme")).length} site(s) conforme(s) partout.</div>
        </div>
      </div>
      <div style={card}>
        <Titre sub="Pour la clôture, seule l'analyse 1 compte (max(50 L ; 5 %)). Les analyses 2 et 3 sont données pour information.">Vue croisée par site</Titre>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8, alignItems: "center" }}>
          {[...PRIOS.map((x) => [x.p, x.lib]), ["TOUS", "Tous les sites"]].map(([k, lib]) => (
            <button key={k} type="button" aria-pressed={filtre === k} onClick={() => setFiltre(k)} style={pill(filtre === k)}>
              {lib} ({(k === "TOUS" ? parSite.length : parSite.filter((s) => s.p === k).length).toLocaleString("fr-FR")})
            </button>
          ))}
          <input aria-label="Rechercher un site" placeholder="⌕ Rechercher un site…" value={q} onChange={(e) => setQ(e.target.value)}
            style={{ marginLeft: "auto", fontSize: 12, padding: "5px 8px", borderRadius: 8, border: `1px solid ${FT.border}` }} />
        </div>
        <div style={{ overflow: "auto", maxHeight: 440 }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead style={{ position: "sticky", top: 0, zIndex: 1 }}><tr>{["Site", ...ANALYSES.map((a) => `${a.num} · ${a.titre}`), "Priorité", "Remarque"].map((h) => <th key={h} style={thCompact}>{h}</th>)}</tr></thead>
            <tbody>
              {visibles.length === 0 && <tr><td colSpan={6} style={{ ...tdCompact, color: FT.textSub }}>Aucun site.</td></tr>}
              {visibles.slice(0, 200).map((s, k) => (
                <tr key={s.r.site_id} style={{ background: k % 2 ? FT.cardAlt : FT.card }}>
                  <td style={tdCompact}><button type="button" onClick={() => onSite(s.r)} style={lien}>{s.r.site_id}</button></td>
                  {s.v.map((a, i) => <td key={i} style={tdCompact}><Pastille a={a} /></td>)}
                  <td style={{ ...tdCompact, fontWeight: 800 }}>{s.p ? PRIOS.find((x) => x.p === s.p)!.lib : s.v.every((x) => x === "Conforme") ? "Conforme partout" : "—"}</td>
                  <td style={{ ...tdCompact, color: FT.textSub }}>{s.v[0] === "Variation négative" && s.r.analyse_variation?.variation_l === 0 ? "variation 0 L classée négative : à vérifier" : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {visibles.length > 200 && <div style={{ fontSize: 11.5, color: FT.textSub, marginTop: 6 }}>200 premiers sites affichés : utiliser la recherche.</div>}
      </div>
      {ouverte && (
      <div onClick={() => setOuverte(false)} style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.35)", zIndex: 55, display: "grid", placeItems: "center", padding: 16 }}>
      <div role="dialog" aria-modal="true" aria-label={`Analyse ${A.num} · ${A.titre}`} onClick={(e) => e.stopPropagation()}
        style={{ ...card, width: "min(1100px, 100%)", maxHeight: "88vh", overflow: "auto", padding: "18px 20px", boxShadow: "0 24px 60px rgba(15,23,42,.25)" }}>
        <Titre sub={A.q} right={
          <span role="group" aria-label="Mode" style={{ display: "inline-flex", gap: 4 }}>
            <button type="button" aria-pressed={mode === "syn"} onClick={() => setMode("syn")} style={pill(mode === "syn")}>Synthèse</button>
            <button type="button" aria-pressed={mode === "det"} onClick={() => setMode("det")} style={pill(mode === "det")}>Détail par site</button>
            <button type="button" aria-label="Fermer" onClick={() => setOuverte(false)} style={{ ...lien, fontSize: 20, color: FT.textSub, marginLeft: 6 }}>×</button>
          </span>}>
          Analyse {A.num} · {A.titre}
        </Titre>
        <div style={{ display: "flex", gap: 6, marginBottom: 8, flexWrap: "wrap" }}>
          {stats.map((s) => <button key={s.id} type="button" aria-pressed={selA === s.id} onClick={() => setSelA(s.id)} style={pill(selA === s.id)}>{s.num} · {s.titre}</button>)}
        </div>
        {mode === "syn" ? (
          <div style={{ display: "grid", gap: 14 }}>
            {entete && (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
                  {entete.kpis.map(([l, v, sub, delta]) => (
                    <div key={l} style={{ border: `1px solid ${FT.border}`, borderRadius: FT.radius, padding: "12px 14px", background: FT.card }}>
                      <div style={{ fontSize: 10.5, fontWeight: 800, color: FT.textSub, letterSpacing: ".04em", textTransform: "uppercase" }}>{l}</div>
                      <div style={{ fontSize: 24, fontWeight: 800, color: v == null ? FT.textSub : delta && v < 0 ? FT.red : FT.text, margin: "4px 0 2px", fontVariantNumeric: "tabular-nums" }}>{delta ? signe(v) : fr(v)}</div>
                      <div style={{ fontSize: 11.5, color: FT.textMid }}>{sub}</div>
                    </div>
                  ))}
                </div>
                <div style={{ fontSize: 12.5, color: FT.textMid, padding: "10px 12px", borderRadius: 10, background: FT.slateL }}>{motifNd(iA) ? `n.d. : ${motifNd(iA)}.` : entete.phrase}</div>
              </>
            )}
            <div style={{ display: "grid", gap: 18, gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 8 }}>Statut des {rows.length.toLocaleString("fr-FR")} sites{perimetre && perimetre.hors_tableau > 0 ? " du tableau" : ""}</div>
                {([[iA === 0 ? OK : "Dans le seuil", A.conf, FT.green], ["En écart", A.ec, FT.red], ["Variation négative", A.neg, FT.orange], ["Hors périmètre", A.hors, "#9AA5B6"]] as const).map(([l, n, c]) => (
                  <div key={l} style={{ marginBottom: 8 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, marginBottom: 3 }}><span>{l}</span><b style={{ fontVariantNumeric: "tabular-nums" }}>{n.toLocaleString("fr-FR")} · {pct1(n, rows.length)}</b></div>
                    <div style={{ height: 8, background: FT.slateL, borderRadius: 8 }}><div style={{ width: `${rows.length ? (100 * n) / rows.length : 0}%`, height: 8, borderRadius: 8, background: c }} /></div>
                  </div>
                ))}
                <div style={{ fontSize: 11.5, color: FT.textSub }}>Seuil de tolérance : {seuils[iA] ?? "n.d."} · % calculés sur {rows.length.toLocaleString("fr-FR")} sites</div>
              </div>
              <div style={{ display: "grid", gap: 10, alignContent: "start" }}>
                <div style={{ fontWeight: 800, fontSize: 13 }}>Contrôles de cohérence</div>
                {controles.map(([ok, brut], k) => {
                  const ko = !ok && brut.startsWith("Incohérence. ");
                  const texte = ko ? brut.slice("Incohérence. ".length) : brut;
                  return (
                    <div key={k} style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 12.5, color: FT.textMid, lineHeight: 1.45 }}>
                      <span style={{ flexShrink: 0, fontSize: 11, fontWeight: 800, padding: "2px 8px", borderRadius: 999,
                                     background: ok ? "rgba(22,163,74,.10)" : ko ? FT.redL : FT.orangeL, color: ok ? FT.green : ko ? FT.red : FT.orange }}>
                        {ok ? "Cohérent" : ko ? "Incohérence" : "À clarifier"}</span>
                      <span>{texte}</span>
                    </div>
                  );
                })}
                <div style={{ fontWeight: 800, fontSize: 13, marginTop: 4 }}>Prochaines actions</div>
                <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
                  {actions.map((t, k) => (
                    <li key={k} style={{ display: "grid", gridTemplateColumns: "26px 1fr", gap: 8, alignItems: "start", fontSize: 12.5, color: FT.textMid, lineHeight: 1.45 }}>
                      <span aria-hidden style={{ width: 22, height: 22, borderRadius: 22, background: FT.navy, color: "#fff", display: "grid", placeItems: "center", fontSize: 11.5, fontWeight: 800 }}>{k + 1}</span>
                      <span>{t}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        ) : (
          <div style={{ display: "grid", gap: 8 }}>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
              {([["all", "Tous", rows.length], ["Conforme", "Conformes", A.conf], ["En écart", "En écart", A.ec], ["Variation négative", "Variations négatives", A.neg]] as Array<[string, string, number]>).map(([k, l, n]) => (
                <button key={k} type="button" aria-pressed={filtA === k} onClick={() => setFiltA(k)} style={pill(filtA === k)}>{l} · {n.toLocaleString("fr-FR")}</button>
              ))}
              <input aria-label="Rechercher un site dans l'analyse" placeholder="⌕ Rechercher un site…" value={qA} onChange={(e) => setQA(e.target.value)} style={{ fontSize: 12, padding: "5px 8px", borderRadius: 8, border: `1px solid ${FT.border}` }} />
              <button type="button" style={pill(false)} onClick={() => csv(`analyse_${A.num}.xlsx`, ["Site", ...A.cols.map((c) => c[0]), "Alerte", analyse ? "Lecture de l'écart" : "Certification", "Détail de l'alerte"],
                detail.map((r) => [r.site_id, ...A.cols.map((c) => c[1](r)), A.get(r) ?? "n.d.", certLib(A.get(r), r), A.detail(r) ?? ""]))}>⤓ Exporter le détail</button>
            </div>
            <div style={{ overflow: "auto", maxHeight: 460 }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead style={{ position: "sticky", top: 0, zIndex: 1 }}><tr><th style={thCompact}>Site</th>{A.cols.map((c) => <th key={c[0]} style={thCompact}>{c[0]}</th>)}<th style={thCompact}>{analyse ? "Alerte · lecture de l'écart" : "Alerte · certification"}</th><th style={thCompact}>Détail de l'alerte</th></tr></thead>
                <tbody>
                  {detail.slice(0, 200).map((r, k) => (
                    <tr key={r.site_id} style={{ background: k % 2 ? FT.cardAlt : FT.card }}>
                      <td style={tdCompact}><button type="button" style={lien} onClick={() => onSite(r)}>{r.site_id}</button></td>
                      {A.cols.map((c) => <td key={c[0]} style={tdCompact}>{c[1](r)}</td>)}
                      <td style={tdCompact}><Pastille a={A.get(r)} /><div style={{ fontSize: 11.5, color: FT.textSub }}>{certLib(A.get(r), r)}</div></td>
                      <td style={{ ...tdCompact, color: FT.textMid, minWidth: 260 }}>{A.detail(r) ?? "—"}</td>
                    </tr>
                  ))}
                  {detail.length === 0 && <tr><td colSpan={A.cols.length + 3} style={{ ...tdCompact, color: FT.textSub }}>Aucun site.</td></tr>}
                </tbody>
              </table>
            </div>
            {detail.length > 200 && <div style={{ fontSize: 11.5, color: FT.textSub }}>200 premiers sites affichés : utiliser la recherche ou l'export.</div>}
          </div>
        )}
      </div>
      </div>
      )}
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

export function SyntheseInventaire({ rows: toutes, perimetre }: { rows: ConsoRow[]; perimetre?: PerimetreSites }) {
  const rows = useMemo(() => lignesPerimetre(toutes, perimetre), [toutes, perimetre]);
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
  const entete = (k: string, lib: string) => (
    <th style={{ ...thCompact, cursor: "pointer", whiteSpace: "normal", minWidth: 110 }} aria-sort={tri.k === k ? (tri.desc ? "descending" : "ascending") : "none"}
      onClick={() => setTri((t) => ({ k, desc: t.k === k ? !t.desc : true }))}>{lib}{tri.k === k ? (tri.desc ? " ↓" : " ↑") : ""}</th>
  );
  const hNeg = rows.filter((r) => (valeursSite(r).heures ?? 0) < 0).length;
  const sansGroupe = groupes.find((g) => g.label === "Non renseigné")?.sites ?? 0;
  return (
    <section aria-label="Synthèse par rubrique d'inventaire" style={{ display: "grid", gap: 10 }}>
      <div style={{ ...card, display: "grid", gap: 10 }}>
        <Titre sub={`${perimetreLib(rows.length, perimetre)} · période du tableau Suivis Consommations`}>Synthèse heures & consommations par rubrique d'inventaire</Titre>
        {noteTotaux(rows.length, perimetre) && <div role="note" style={{ fontSize: 12.5, color: FT.textMid }}>{noteTotaux(rows.length, perimetre)}</div>}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", padding: "10px 12px", borderRadius: 12, background: FT.slateL }}>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600, color: FT.textMid }}>Regrouper les sites par
            <select aria-label="Regrouper les sites par" value={dim} onChange={(e) => setDim(e.target.value as Dim)}
              style={{ height: 38, border: `1px solid ${FT.border}`, borderRadius: 10, padding: "0 10px", fontSize: 13, fontWeight: 700, background: FT.card, color: FT.text, cursor: "pointer" }}>
              {DIMS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          <span role="group" aria-label="Afficher" style={{ display: "inline-flex", gap: 2, padding: 3, marginLeft: "auto", borderRadius: 10, background: FT.card, border: `1px solid ${FT.border}` }}>
            {([[false, "Totaux"], [true, "Moyenne par site"]] as const).map(([v, l]) => (
              <button key={l} type="button" aria-pressed={moyenne === v} onClick={() => setMoyenne(v)}
                style={{ height: 32, padding: "0 14px", borderRadius: 8, border: "none", fontSize: 13, fontWeight: 700, cursor: "pointer",
                         background: moyenne === v ? FT.navy : "transparent", color: moyenne === v ? "#fff" : FT.textMid }}>{l}</button>
            ))}
          </span>
        </div>
        <div style={{ overflow: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr>{entete("label", DIMS.find((x) => x[0] === dim)![1])}{entete("sites", "Sites")}{MESURES.map((x) => <Fragment key={x.k}>{entete(x.k, `${x.lib} (${x.unite})`)}</Fragment>)}<th style={{ ...thCompact, whiteSpace: "normal", minWidth: 110 }}>Delta conso (L)</th></tr></thead>
            <tbody>
              {tries.map((g, k) => {
                const bg = k % 2 ? FT.cardAlt : FT.card;
                const dl = delta(g);
                return (
                  <tr key={g.label} style={{ background: bg }}>
                    <td style={{ ...tdCompact, fontWeight: 700, position: "sticky", left: 0, background: bg }}>{g.label}</td>
                    <td style={tdCompact}>{g.sites.toLocaleString("fr-FR")}</td>
                    {MESURES.map((x) => <td key={x.k} style={tdCompact} title={`${g.v[x.k].n} site(s) avec la valeur`}>{fr(valeur(g, x.k), "")}</td>)}
                    <td style={{ ...tdCompact, color: dl != null && dl < 0 ? FT.red : FT.text }}>{signe(dl, "")}</td>
                  </tr>
                );
              })}
              <tr style={{ fontWeight: 800 }}>
                <td style={{ ...tdCompact, background: "#FFF2CC", position: "sticky", left: 0 }}>{perimetre && perimetre.hors_tableau > 0 ? "Total du tableau" : "Total"}</td><td style={{ ...tdCompact, background: "#FFF2CC" }}>{rows.length.toLocaleString("fr-FR")}</td>
                {MESURES.map((x) => { const t = total.v[x.k]; return <td key={x.k} style={{ ...tdCompact, background: "#FFF2CC" }}>{fr(t.n === 0 ? null : moyenne ? t.s / t.n : t.s, "")}</td>; })}
                <td style={{ ...tdCompact, background: "#FFF2CC" }}>{signe(delta(total), "")}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <div style={card}>
        <Titre>Points d'attention</Titre>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: FT.textMid, display: "grid", gap: 3 }}>
          <li>{hNeg} site(s) avec des heures de marche négatives : compteurs remis à zéro ou relevés inversés, à exclure avant tout calcul de CPH.</li>
          <li>{sansGroupe} site(s) sans valeur pour la rubrique choisie (« Non renseigné ») : à compléter dans l'inventaire.</li>
        </ul>
      </div>
    </section>
  );
}

// ─────────────────────────────── Vue « Direction » ───────────────────────────────
export type DirectionLiens = { onAnalyse?: () => void; onDrill?: (cle: DrillKey) => void; onBilan?: () => void };

/** Mois AAAA-MM si la période affichée est un mois entier, sinon null (la clôture ne se fait que sur un mois). */
export function moisEntier(debut?: string, fin?: string): string | null {
  if (!debut || !fin || debut.slice(0, 7) !== fin.slice(0, 7) || debut.slice(8) !== "01") return null;
  const [y, m] = [Number(fin.slice(0, 4)), Number(fin.slice(5, 7))];
  return Number(fin.slice(8)) === new Date(y, m, 0).getDate() ? fin.slice(0, 7) : null;
}

export function VueDirection({ d, liens = {}, filtre = false }: { d: ConsoResponse | undefined; liens?: DirectionLiens;
  /** Un filtre de l'écran est actif : les chiffres du mois portent sur les sites filtrés, la chaîne comptable sur tout le parc. */
  filtre?: boolean }) {
  const moisCloture = moisEntier(d?.periode?.debut, d?.periode?.fin);
  const cloture = useQuery({ queryKey: ["fuel-cloture", moisCloture], queryFn: () => getCloture(moisCloture as string), enabled: !!moisCloture, staleTime: 30_000 });
  const chaine = useQuery({ queryKey: ["fuel-chaine", moisCloture], queryFn: () => getChaineComptable(moisCloture as string), enabled: !!moisCloture, staleTime: 30_000, retry: false });
  const [prix, setPrix] = useState("");
  const p = parseFloat(prix.replace(",", ".")) || 0;
  const F = (l: number | null) => (p && l != null ? `${Math.round(l * p).toLocaleString("fr-FR")} FCFA` : "— FCFA");
  const k = d?.kpis_closing?.kpis ?? {};
  const v = (c: string) => k[c]?.valeur ?? null;
  const vue = d?.vue_ensemble;
  const ind = (c: string) => vue?.indicateurs.find((i) => i.cle === c)?.valeur ?? null;
  const cert = vue?.certification;
  const conso = v("estimation_conso_mois_l"), prec = v("estimation_conso_prec_l");
  const consoC = totalOuPartiel(k.estimation_conso_mois_l), stockC = totalOuPartiel(k.estimation_stock_fin_l);   // cartes : total, sinon partiel signalé
  const stockFin = v("estimation_stock_fin_l") ?? (stockC.note ? null : ind("stock_fin_l"));
  const livr = v("estimation_livraison_l") ?? ind("livraisons_l");
  const vol = v("vol_probable_l") ?? ind("vol_probable_l");
  const plusieurs = vue?.certification?.type === "MOIS_MULTIPLES";      // décembre et janvier ensemble : la période est nommée, pas le dernier mois
  const mois = (plusieurs ? d?.periode?.libelle : null) ?? moisLib(vue?.mois ?? d?.kpis_closing?.mois) ?? d?.periode?.libelle ?? "n.d.";
  const a = d?.kpis_closing?.analyse;
  // par clé : le libellé « Sites certifiés (Alerte App Fuel = Conforme) » contient aussi le mot « alerte »
  const grp = (cle: string, lib: string) => a?.groupes.find((g) => g.cle === cle) ?? a?.groupes.find((g) => !g.cle && g.libelle.toLowerCase().includes(lib));
  const certG = grp("certifies", "certifi"), ncG = grp("alerte", "alerte"), sansTh = grp("sans_theorique", "sans conso"), mp = a?.meme_perimetre, tot = a?.total;
  const thTot = tot?.conso_theorique_l ?? null, vaTot = tot?.variation_l ?? null;
  const rienMesure = !!cert?.type && mp?.sites === 0;          // aucun écart mesurable : le périmètre commun est vide, sa somme vaut 0
  const mpTh = mp?.conso_theorique_l ?? (rienMesure ? 0 : null), mpVa = mp?.variation_l ?? (rienMesure ? 0 : null);
  const thSansVar = thTot != null && mpTh != null ? thTot - mpTh : null;
  const vaSansTh = sansTh?.variation_l ?? null;
  const regulMp = mp?.regularisation_l ?? 0;          // régularisations des sites mesurés : ni écart, ni conso estimée
  const rappro = vaTot != null && mpVa != null ? vaTot - mpVa - (vaSansTh ?? 0) - regulMp : null;
  // le reste est séparé : conso estimée, et conso mesurée dont l'écart n'est pas calculable (théorique ou régularisation inconnue)
  const estimee = rappro == null ? null : a?.hors_ecart?.estimee_l ?? rappro, mesureeSansEcart = rappro == null || estimee == null ? 0 : rappro - estimee;
  // Moteur unique : les sites sans écart mesurable font le reste de la différence (jamais caché)
  const autres = cert?.type && mpVa != null && mpTh != null
    ? mpVa - mpTh + (certG?.delta_l ?? 0) + (ncG?.delta_l ?? 0) : null;
  const ecartTheo = mp?.delta_l != null ? Math.abs(mp.delta_l) : null;
  const enAnalyse = cert?.type === "ANALYSE";         // période intermédiaire : libellés de l'API, jamais « transmis à la Finance » ni « certifié »
  const surPeriode = enAnalyse || plusieurs;
  const mu = !!cert?.type;                            // moteur unique : le périmètre commun = les sites dont l'écart est mesurable
  const cascade: Array<[string, number | null, "base" | "step" | "sub" | "warn"]> = [
    [`Conso théorique (${tot?.sites ?? "n.d."} sites)`, thTot, "base"], [mu ? "− Théorique des sites sans écart mesurable" : "− Théorique des sites sans variation", thSansVar == null ? null : -thSansVar, "step"],
    [`= Théorique du périmètre commun (${mp?.sites ?? "n.d."})`, mpTh, "sub"],
    [`+ Écart des sites ${enAnalyse ? "dans le seuil" : "certifiés"} (${certG?.sites ?? "n.d."})`, certG?.delta_l == null ? null : -certG.delta_l, "step"],
    [`+ Écart des sites ${enAnalyse ? "hors seuil" : "non certifiés"} (${ncG?.sites ?? "n.d."})`, ncG?.delta_l == null ? null : -ncG.delta_l, "step"],
    ...(autres != null && Math.abs(autres) >= 0.5 ? [["+ Autres sites (non certifiables)", autres, "step"] as [string, number | null, "step"]] : []),
    ["= Variation du périmètre commun", mpVa, "sub"], [`+ Variation des ${sansTh?.sites ?? "n.d."} sites sans théorique`, vaSansTh, "step"],
    ...(Math.abs(regulMp) >= 0.5 ? [["+ Régularisations d'un mois déjà envoyé, hors de l'écart", regulMp, "step"] as [string, number | null, "step"]] : []),
    ...(mu && Math.abs(mesureeSansEcart) >= 0.5 ? [["+ Conso mesurée des sites dont l'écart n'est pas calculable", mesureeSansEcart, "step"] as [string, number | null, "step"]] : []),
    ...(mu ? [["+ Conso déclarée des sites sans relevé de fin (part mesurée et régularisations comprises)", estimee, "step"], ["= Consommation (mesurée + estimée)", vaTot, "base"]]
      : [["− Écart de rapprochement", rappro == null ? null : -rappro, "warn"], ["= Variation de stock (mesuré)", vaTot, "base"]]) as Array<[string, number | null, "base" | "step" | "warn"]>,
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
  const ch = (c: string) => k[c]?.chaine;
  const comptable = ch("estimation_stock_fin_l") === "comptable";
  const jourFin = d?.periode?.fin ? dateFr(d.periode.fin).slice(0, 5) : "";
  const clotureImportee = !!k._calcul_enertrack;      // mois de démarrage : clôture Excel verrouillée (P1-1)
  const partiel = (c: string) => (k[c]?.valeur == null && k[c]?.motif_nd ? `${k[c]!.motif_nd}${k[c]!.partiel_l != null ? ` : ${fr(k[c]!.partiel_l)}` : ""}` : null);
  const parc = filtre ? undefined : chaine.data;       // jamais une ligne « tout le parc » au milieu des sites filtrés
  const rg = parc?.regularisations;            // C4 : la transition et le relevé reporté (R6) ne se mélangent pas
  const motifPrec = partiel("estimation_conso_prec_l");   // A4 : clôture du mois précédent non importée → n.d., jamais une estimation
  const nc = parc && !clotureImportee && parc.sites ? parc.non_calculables : undefined;    // sites hors bilan, dits à part
  const finance: Array<[string, number | null, string, boolean?, string?]> = [
    // P1-2 : plus de ligne « base de projection » ; P1-8 : écart d'inventaire et vols sur deux lignes, jamais mélangés
    [clotureImportee ? "Ecart Conso Théorique Vs Conso Variation de Stock" : k.ecart_theorique_l?.libelle ?? "Écart d'inventaire", v("ecart_theorique_l"),
      clotureImportee ? "clôture Excel · stock absent des cuves" : ch("ecart_theorique_l") === "comptable" ? "stock qui n'existait que dans les comptes, ni conso ni perte" : "voir l'analyse", false, ch("ecart_theorique_l")],
    ...(nc?.ecart_inventaire_l ? [["dont écart d'inventaire des sites non calculables, hors de l'addition (L)", nc.ecart_inventaire_l, "déclaré sur des sites sans conso calculable", false, "comptable"] as [string, number, string, boolean, string]] : []),
    ["Probable Quantité volée (Investigations à mener)", vol, partiel("vol_probable_l") ?? (clotureImportee ? "clôture Excel" : "vols déclarés, pas encore validés"), false, ch("vol_probable_l")],
    ...(parc && !clotureImportee && parc.sites ? [
      ["Pertes qualifiées du mois (L)", parc.totaux.pertes_l, "vols, vidanges et fuites validés", false, "comptable"],
      ["Pertes validées après le gel, régularisées (L)", parc.totaux.pertes_regularisees_l, "déclarées sur un mois déjà envoyé", false, "comptable"],
      ["Régularisation de la clôture précédente (L)", parc.totaux.regularisation_cloture_l, "comprise dans la conso déclarée", false, "comptable"],
      ...(rg ? [["dont transition, relevé après le 1er (L)", rg.TRANSITION.litres, `${rg.TRANSITION.sites.toLocaleString("fr-FR")} site(s)`, false, "comptable"],
        ["dont relevé reporté, R6 (L)", rg.R6.litres, `${rg.R6.sites.toLocaleString("fr-FR")} site(s)`, false, "comptable"]] : []),
      ["Régularisation de livraisons (L)", parc.totaux.regularisation_livraisons_l ?? null, "livraisons d'un mois envoyé, corrigées depuis", false, "comptable"],
      // D5 : tout le parc, comme le tableau détaillé ; la part des sites non calculables est dite à la ligne suivante
      ["Rajouts − retraits du mois (L)", parc.totaux_parc?.rajouts_retraits_l ?? parc.totaux.rajouts_retraits_l, "ponctions entre sites et GE mobiles, hors livraisons", false, "comptable"],
      ...(parc.totaux_parc?.rajouts_retraits_l != null && nc?.rajouts_retraits_l ? [["dont rajouts − retraits des sites non calculables, hors de l'addition (L)", nc.rajouts_retraits_l, "sur des sites sans conso calculable", false, "comptable"] as [string, number, string, boolean, string]] : []),
    ] as Array<[string, number | null, string, boolean?, string?]> : []),
    [`Estimation Conso Fuel ${M} Sites ESCO (Litres)`, conso, partiel("estimation_conso_mois_l") ?? (clotureImportee ? "clôture Excel, verrouillée"
      : ch("estimation_conso_mois_l") === "comptable" ? "stock au 1er + entrées − pertes − stock au dernier jour" : "conso ESCO = conso retenue"), false, ch("estimation_conso_mois_l")],
    ["Consommation GE mobiles — pertes d'exploitation sites solaires défaillants (L)", a?.sites_boostes?.conso_boost_l ?? null, `ligne à part, non incluse dans la conso ESCO${a?.sites_boostes ? ` · ${a.sites_boostes.sites} sites` : ""}`, true],
    ["Estimation Conso Fuel du mois précédent Sites ESCO (Litres)", prec, motifPrec ?? "à comparer au chiffre envoyé le mois précédent", false, ch("estimation_conso_prec_l")],
    ["Savings (Projeté sur le mois)", ch("savings_l") ? v("savings_l") : conso != null && prec != null ? prec - conso : null, partiel("savings_l") ?? motifPrec ?? "= mois précédent − mois", false, ch("savings_l")],
    [`Estimation Stock fin ${M}`, stockFin, partiel("estimation_stock_fin_l") ?? (clotureImportee ? "clôture Excel, verrouillée" : comptable ? "stock comptable au dernier jour du mois" : ""), false, ch("estimation_stock_fin_l")],
    ["Estimation Stock fin du mois précédent", v("estimation_stock_fin_prec_l"), clotureImportee ? "clôture Excel, verrouillée" : ch("estimation_stock_fin_prec_l") === "comptable" ? "figé à l'envoi du mois précédent" : "à comparer au chiffre envoyé le mois précédent", false, ch("estimation_stock_fin_prec_l")],
    ...(nc?.stock_debut_l ? [["dont sites non calculables, hors de l'addition (L)", nc.stock_debut_l, `${nc.sites.toLocaleString("fr-FR")} site(s) sans conso calculable`, false, "comptable"] as [string, number, string, boolean, string]] : []),
    [`Estimation Livraison Fuel ${M}`, livr, clotureImportee ? "clôture Excel, verrouillée" : ch("estimation_livraison_l") === "comptable" ? "livraisons ENOC datées du mois" : "livraisons ENOC", false, ch("estimation_livraison_l")],
    ...(nc?.livraisons_l ? [["dont livraisons des sites non calculables, hors de l'addition (L)", nc.livraisons_l, "livrées à des sites sans conso calculable", false, "comptable"] as [string, number, string, boolean, string]] : []),
  ];
  // A7 : litres livrés hors bilan, sur leur propre ligne ; ceux des sites qui ont un stock figé sont déjà dans les livraisons
  const sansCuve = k.livraisons_sans_cuve_l;
  if (sansCuve && !clotureImportee && !filtre) finance.push([`${sansCuve.libelle} (L)`, sansCuve.valeur,
    [`${(sansCuve.sites ?? 0).toLocaleString("fr-FR")} site(s), hors bilan et hors de l'addition`, sansCuve.deja_comptees_l ? `dont ${fr(sansCuve.deja_comptees_l)} déjà dans les livraisons (sites avec un stock figé)` : null].filter(Boolean).join(" · "),
    false, "comptable"]);
  const lignesFinance = !enAnalyse ? finance : (["estimation_stock_fin_prec_l", "estimation_livraison_l", "estimation_conso_mois_l", "estimation_stock_fin_l", "vol_probable_l"]
    .filter((c) => k[c]).map((c) => [k[c]!.libelle, v(c), c === "vol_probable_l" ? "vols déclarés, pas encore validés" : "bilans d'analyse", false, ch(c)]) as typeof finance);
  return (
    <section aria-label="Vue Direction" style={{ display: "grid", gap: 10 }}>
      <div style={{ ...card, display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 800 }}>Clôture carburant — {mois}</div>
          <div style={{ fontSize: 12, color: FT.textSub }}>{clotureImportee ? "Mois clôturé : chiffres reçus par la Finance, verrouillés" : "Chiffres provisoires · validation Energy Desk en cours"} · données Snowflake au {dateFr(d?.fraicheur?.snowflake_derniere_date)}</div>
        </div>
        <button type="button" onClick={() => window.print()} style={pill(false)}>Rapport PDF</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 12 }}>
        {([[surPeriode ? "Consommation de la période" : "Consommation du mois", consoC.valeur, consoC.note ?? (conso != null && prec != null ? `Savings : ${fr(prec - conso)} vs mois précédent` : motifPrec ? `Savings : n.d. · ${motifPrec}` : null), FT.navy],
           [surPeriode ? `Stock au ${jourFin}` : clotureImportee ? "Stock fin de mois" : "Stock fin de mois (estimé)", stockC.note ? stockC.valeur : stockFin, stockC.note ?? `valeur : ${p ? F(stockFin) : "saisir le prix du litre ci-dessous"}`, FT.navy],
           [surPeriode ? "Livraisons de la période" : "Livraisons du mois", livr, "EYDON, cartes TOTAL et ajouts", FT.navy],
           ["Pertes à instruire", vol, partiel("vol_probable_l") ?? "vols déclarés, pas encore validés", FT.red]] as Array<[string, number | null, string | null, string]>).map(([l, val, sub, c]) => (
          <div key={l} style={{ border: `1px solid ${FT.border}`, background: FT.card, borderRadius: FT.radius, boxShadow: FT.shadow, padding: "20px 22px" }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: FT.textSub, letterSpacing: ".04em", textTransform: "uppercase" }}>{l}</div>
            <div style={{ fontSize: 36, fontWeight: 800, color: val == null ? FT.textSub : c, margin: "8px 0 4px", fontVariantNumeric: "tabular-nums" }}>{fr(val)}</div>
            {sub && <div style={{ fontSize: 13, color: FT.textMid }}>{sub}</div>}
          </div>
        ))}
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
              {([[surPeriode ? "Consommation de la période" : "Consommation du mois", conso], [surPeriode ? `Stock au ${jourFin}` : "Stock fin de mois", stockFin], [surPeriode ? "Livraisons de la période" : "Livraisons du mois", livr], ["Quantité probablement volée", vol, 1], [`Écart théorique / variation (${mp?.sites ?? "n.d."} sites)`, ecartTheo, 1]] as Array<[string, number | null, number?]>).map(([l, L, warn]) => (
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
              {rappro != null && Math.abs(mu ? estimee ?? 0 : rappro) >= 0.5 && (
                <Note tone={FT.orangeL}>{mu ? <><b>{fr(estimee)} de conso estimée</b> : sans relevé de fin, elle n'est pas mesurée et l'écart n'est pas mesurable.</>
                  : <><b>Écart de rapprochement : {signe(-rappro)} à expliquer</b> avant l'envoi à la Finance.</>}</Note>
              )}
            </div>
          )}
        </div>
      </div>
      <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))" }}>
        <div style={card}>
          <Titre sub={comptable ? "Conso = stock au 1er + entrées − pertes − stock au dernier jour" : "Conso ESCO = conso retenue (variation brute − pertes validées)"} right={clotureImportee
            ? <span style={{ fontSize: 11.5, padding: "2px 8px", borderRadius: 999, background: FT.greenL, color: FT.green, fontWeight: 700 }}>Clôture Excel · verrouillée</span> : cloture.data?.envoi
            ? <span style={{ fontSize: 11.5, padding: "2px 8px", borderRadius: 999, background: FT.greenL, color: FT.green, fontWeight: 700 }}>Envoyé le {dateFr(cloture.data.envoi.le.slice(0, 10))} · mois gelé</span>
            : <span style={{ fontSize: 11.5, padding: "2px 8px", borderRadius: 999, background: FT.orangeL, color: FT.orange, fontWeight: 700 }}>Brouillon · non envoyé</span>}>
            {enAnalyse ? "Chiffres de la période, non transmis à la Finance" : `Chiffres transmis à la Finance — ${mois}`}
          </Titre>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr><th style={th}>Ligne du tableau Finance</th><th style={{ ...th, textAlign: "right" }}>Litres</th><th style={th}>Contrôle avant envoi</th></tr></thead>
            <tbody>
              {lignesFinance.map(([lib, val, ctl, v11, chaine]) => (
                <tr key={lib}>
                  <td style={td}>{v11 && <span style={{ fontSize: 10.5, fontWeight: 800, color: FT.blue, marginRight: 6 }}>v1.1</span>}{lib}<ChaineBadge chaine={chaine as Chaine | undefined} /></td>
                  <td style={num}>{fr(val, "")}</td><td style={{ ...td, color: FT.textSub }}>{ctl}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtre && !!chaine.data?.sites && !clotureImportee && !enAnalyse && (
            <div role="note" style={{ fontSize: 12, color: FT.textMid, marginTop: 8 }}>Filtre actif : ces lignes portent sur les seuls sites filtrés. Les pertes, régularisations et rajouts du mois,
              connus pour tout le parc, sont dans « Chaîne comptable du mois » plus bas ; retirer le filtre pour les voir ici et refaire l'addition.</div>
          )}
          {!!parc?.sites && !clotureImportee && !enAnalyse && (
            <div style={{ fontSize: 12, color: FT.textSub, marginTop: 8 }}>Pour refaire l'addition : stock fin du mois précédent + livraisons + rajouts − retraits + régularisation de livraisons − pertes qualifiées − pertes régularisées
              − écart d'inventaire − stock de fin = conso du mois, au litre près{nc?.sites ? <>. {nc.sites.toLocaleString("fr-FR")} site(s) non calculable(s) : prendre les sommes partielles écrites dans la colonne « Contrôle avant envoi »
                (sites calculés) et retirer les lignes « dont … hors de l'addition »</> : null}.</div>
          )}
          {clotureImportee && (
            <div style={{ marginTop: 12 }}>
              <div style={{ fontSize: 12.5, fontWeight: 800 }}>{k._calcul_enertrack!.libelle}</div>
              <div style={{ fontSize: 12, color: FT.textSub, margin: "2px 0 6px" }}>{k._calcul_enertrack!.note}</div>
              <table aria-label="Calcul EnerTrack (test)" style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead><tr><th style={th}>Ligne</th><th style={{ ...th, textAlign: "right" }}>Clôture</th><th style={{ ...th, textAlign: "right" }}>Test</th><th style={{ ...th, textAlign: "right" }}>Écart</th></tr></thead>
                <tbody>{(k._calcul_enertrack!.lignes ?? []).map((x) => (
                  <tr key={x.cle}><td style={td}>{x.libelle ?? x.cle}</td><td style={num}>{fr(x.cloture_l, "")}</td><td style={num}>{fr(x.calcul_l, "")}</td>
                    <td style={num}>{x.calcul_l == null || x.cloture_l == null ? "n.d." : signe(x.calcul_l - x.cloture_l, "")}</td></tr>))}</tbody>
              </table>
            </div>
          )}
        </div>
        <div style={{ display: "grid", gap: 10, alignContent: "start" }}>
          {!enAnalyse && <div style={card}>
            <Titre>Contrôle de continuité : le mois précédent ne doit pas changer après envoi</Titre>
            <div style={{ fontSize: 12.5, color: FT.textMid }}>Dans le tableau de ce mois, la conso du mois précédent vaut <b>{fr(prec)}</b> et son stock de fin <b>{fr(v("estimation_stock_fin_prec_l"))}</b>{ch("estimation_stock_fin_prec_l") === "comptable"
              ? " : stock figé à l'envoi du mois précédent (chaîne comptable), il ne peut plus changer."
              : " : à comparer aux chiffres envoyés le mois dernier (non conservés dans EnerTrack)."}</div>
          </div>}
          <div style={card}>
            <Titre>Peut-on se fier au chiffre ?</Titre>
            {cert ? (
              <>
                <div style={{ fontSize: 28, fontWeight: 800, color: FT.navy }}>{enAnalyse && cert.analyse ? `${cert.analyse.dans_seuil.toLocaleString("fr-FR")} sur ${(cert.analyse.dans_seuil + cert.analyse.hors_seuil).toLocaleString("fr-FR")}` : cert.pct_certifies == null ? "n.d." : `${Math.round(cert.pct_certifies)} %`}</div>
                <div style={{ fontSize: 12, color: FT.textSub, marginBottom: 8 }}>{cert.certifies == null ? <>{enAnalyse ? "écarts mesurables dans le seuil · " : ""}{cert.motif ?? "période d'analyse, pour information"}</> : <>des {cert.sites.toLocaleString("fr-FR")} sites sont certifiés ({cert.certifies}) : écart variation de stock / théorique dans le seuil</>}</div>
                {(cert.certifies == null && cert.analyse ? [["Écart dans le seuil", cert.analyse.dans_seuil, FT.green], ["Écart hors seuil", cert.analyse.hors_seuil, FT.red],
                  ["Non certifiable (relevé estimé, livraison non confirmée)", cert.analyse.non_certifiables ?? null, "#93A8D6"], ["Non mesurable (fin estimée)", cert.analyse.non_mesurables, FT.orange], ["Non calculables", cert.analyse.non_calculables, FT.textSub]] as Array<[string, number | null, string]>
                  : [["Certifiés", cert.certifies, FT.green], ["Non certifiés · écart", cert.non_certifies.ecart, FT.red], ["Non certifiés · var. négative", cert.non_certifies.variation_negative, FT.red], [cert.par_statut ? "Non certifiables ou période ouverte" : "Non calculables", cert.non_calculables.total, FT.textSub]] as Array<[string, number | null, string]>).map(([l, n, c]) => (
                  <div key={l} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12.5, padding: "3px 0", color: FT.text }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><span aria-hidden style={{ width: 8, height: 8, borderRadius: 8, background: c }} />{l}</span><b>{n == null ? "n.d." : n.toLocaleString("fr-FR")}</b></div>
                ))}
                {mp?.variation_pct_theorique != null && <div style={{ fontSize: 12, color: FT.textMid, marginTop: 6 }}>Sur les {mp.sites.toLocaleString("fr-FR")} sites {mu ? "dont l'écart est mesurable" : "où les deux calculs existent"}, la conso mesurée par variation de stock vaut {Math.round(mp.variation_pct_theorique)} % de la théorie ({fr(mp.variation_l)} contre {fr(mp.conso_theorique_l)}).</div>}
              </>
            ) : <div style={{ color: FT.textSub, fontSize: 12.5 }}>n.d.</div>}
          </div>
        </div>
      </div>
      <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))" }}>
        <EcartsAExpliquer ecart={cert?.type ? ecartTheo : v("ecart_theorique_l") ?? ecartTheo} vol={vol}
          negatifs={variationsNegatives(vue)}
          bouclage={vue?.bilan?.lignes.find((l) => l.cle === "check_l")?.valeur ?? null} liens={liens} />
        <CalendrierCloture etapes={vue?.cloture ?? []} aTraiter={enAnalyse ? null : cert?.non_certifies.total ?? null} mois={moisCloture}
          importee={clotureImportee} etat={cloture.data} chargement={cloture.isLoading} erreur={cloture.isError} />
      </div>
      {clotureImportee && moisCloture ? <MoisCloturePanel mois={moisCloture} /> : <ChaineComptablePanel mois={moisCloture} perimetre={vue?.perimetre} />}
      {!moisCloture && <ChainesPeriodePanel debut={d?.periode?.debut} fin={d?.periode?.fin} perimetre={vue?.perimetre} />}
    </section>
  );
}

// « Écarts à expliquer » (maquette Direction, demande du 23/12/2026) : chiffres déjà calculés, liens vers les listes existantes.
function EcartsAExpliquer({ ecart, vol, negatifs, bouclage, liens }: { ecart: number | null; vol: number | null; negatifs: number | null;
                            bouclage: number | null; liens: DirectionLiens }) {
  const lien = (txt: string, f?: () => void) => f
    ? <button type="button" onClick={f} style={{ all: "unset", cursor: "pointer", color: FT.navy, fontWeight: 700, textDecoration: "underline" }}>{txt}</button>
    : <span style={{ color: FT.textSub }}>—</span>;
  const lignes: Array<[string, string, ReactNode, boolean?]> = [
    ["Écart conso théorique / variation de stock", fr(ecart, ""), lien("Analyse", liens.onAnalyse)],
    ["Quantité probablement volée, à instruire", fr(vol, ""), lien("Liste", liens.onDrill && (() => liens.onDrill!("vole"))), true],
    ["Sites en variation négative (livraison absente d'ENOC ?)", negatifs == null ? "n.d." : `${negatifs.toLocaleString("fr-FR")} sites`, lien("Liste", liens.onDrill && (() => liens.onDrill!("neg")))],
    ["Contrôle de bouclage du bilan matière", fr(bouclage, ""), lien("Détail", liens.onBilan)],
  ];
  return (
    <div style={card}>
      <Titre>Écarts à expliquer</Titre>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead><tr><th style={th}>Poste</th><th style={{ ...th, textAlign: "right" }}>Litres</th><th style={th}>Suite</th></tr></thead>
        <tbody>
          {lignes.map(([l, val, suite, rouge]) => (
            <tr key={l}><td style={td}>{l}</td><td style={{ ...num, color: rouge && val !== "n.d." ? FT.red : FT.text, fontWeight: 700 }}>{val}</td><td style={td}>{suite}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// « Calendrier de clôture » (23/12/2026) : étapes 1-2 = vue d'ensemble du serveur ; étapes 3-4 = état réel de la clôture du mois
// (gel + envoi Finance, export ERP). Droits : Fuel Manager, rôle ESCO Carburant, admin (contrôlés par l'API).
function CalendrierCloture({ etapes, aTraiter, mois, etat, chargement, erreur, importee = false }: { importee?: boolean;
  etapes: Array<{ cle: string; libelle: string; detail: string; etat: string }>; aTraiter: number | null; mois: string | null;
  etat: ClotureEtat | undefined; chargement: boolean; erreur: boolean }) {
  const qc = useQueryClient();
  const [confirmer, setConfirmer] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [erp, setErp] = useState(false);
  const DESC: Record<string, string> = { releves: "J+1 · Relevés de stock collectés", validation: "Validation Energy Desk et Fuel Manager",
    envoi: `J+${etat?.jours_gel ?? 5} · Chiffre envoyé à la Finance`, erp: "Export ERP · stock valorisé au dernier prix" };
  const env = etat?.envoi, ex = etat?.export_erp;
  const termine = !!mois && new Date(`${mois}-01T00:00:00`) < new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const etatDe = (cle: string, serveur: string) => importee ? (cle === "erp" ? "a_venir" : "fait") : cle === "envoi" ? (env ? (env.mail_statut === "ENVOYE" ? "fait" : "en_cours") : termine ? "en_cours" : "a_venir")
    : cle === "erp" ? (ex ? "fait" : env ? "en_cours" : "a_venir") : serveur;
  const sousDe = (e: { cle: string; detail: string }) => {
    if (importee) return e.cle === "envoi" ? "clôture Excel reçue par la Finance, verrouillée" : e.cle === "erp" ? "non disponible pour un mois clôturé dans l'Excel" : "fait dans la clôture Excel";
    if (e.cle === "validation") return aTraiter != null ? `${aTraiter.toLocaleString("fr-FR")} sites encore à traiter` : e.detail;
    if (e.cle === "releves") return e.detail.replace(/(\d[\d\s ]*) \/ (\d[\d\s ]*) sites relevés/, "$1 sites relevés sur $2");
    if (e.cle === "envoi" && env && env.mail_statut !== "ENVOYE") return `gelé le ${dateFr(env.le.slice(0, 10))} par ${env.par ?? "n.d."} · mail non parti`;
    if (e.cle === "envoi") return env ? `envoyé le ${dateFr(env.le.slice(0, 10))} par ${env.par ?? "n.d."} · ${env.mail_libelle.toLowerCase()} · mois gelé`
      : !mois ? "choisir un mois entier pour clôturer"
      : termine && etat?.envoi_possible_le && etat.envoi_possible_le > new Date().toISOString().slice(0, 10)
        ? `envoi possible à partir du ${dateFr(etat.envoi_possible_le)} (relevés jusqu'à J+${etat.jours_gel ?? 5})`
      : termine ? "verrouillage de la clôture : à faire" : "après la fin du mois";
    if (e.cle === "erp") return ex ? `exporté le ${dateFr(ex.le.slice(0, 10))} par ${ex.par ?? "n.d."}${ex.nb > 1 ? ` (${ex.nb} exports)` : ""}`
      : env ? `prix du litre : ${etat?.prix_litre != null ? `${etat.prix_litre.toLocaleString("fr-FR")} FCFA` : "n.d."}` : "après l'envoi à la Finance";
    return e.detail;
  };
  const exporter = async () => {
    if (!mois) return;
    setErp(true); setMsg(null);
    try { const nom = await exporterClotureErp(mois); setMsg(`Fichier ${nom} téléchargé.`); void qc.invalidateQueries({ queryKey: ["fuel-cloture", mois] }); }
    catch (e) { setMsg((e as Error).message); } finally { setErp(false); }
  };
  const finance = async () => {
    if (!mois) return;
    try { await telechargerClotureFinance(mois); } catch (e) { setMsg((e as Error).message); }
  };
  const renvoi = useMutation({
    mutationFn: (m: string) => renvoyerMailCloture(m),
    onSuccess: (nouvel, m) => {
      qc.setQueryData(["fuel-cloture", m], nouvel);     // le mois renvoyé, même si l'écran en montre déjà un autre
      setMsg(nouvel.envoi?.mail_statut === "ENVOYE" ? "Mail envoyé à la Finance." : "Le mail n'est toujours pas parti.");
    },
    onError: (e: unknown) => setMsg((e as { response?: { data?: { detail?: string } } }).response?.data?.detail ?? "Renvoi du mail impossible (erreur serveur)."),
    onSettled: (_r, erreurRenvoi, m) => { if (erreurRenvoi) void qc.invalidateQueries({ queryKey: ["fuel-cloture", m] }); },
  });
  const peut = !!etat?.peut_envoyer;
  const blocages = etat?.envoi_autorise === false ? etat.blocages_envoi ?? [] : [];     // P1-7 : décidé par le serveur
  const raisonEnvoi = !mois ? "La clôture se fait sur un mois entier : choisissez un mois dans le sélecteur de période."
    : !termine ? "Le mois n'est pas terminé." : !peut ? "Réservé au Fuel Manager (ou rôle ESCO Carburant) et aux administrateurs."
    : blocages.length ? `Envoi bloqué : ${blocages.join(" ; ")}.` : undefined;
  const raisonErp = !env ? "Envoyez d'abord le mois à la Finance." : !peut ? "Réservé au Fuel Manager (ou rôle ESCO Carburant) et aux administrateurs." : undefined;
  const btn = (actif: boolean, plein: boolean): CSSProperties => ({ flex: "1 1 180px", padding: "11px 14px", borderRadius: 10, fontSize: 13.5, fontWeight: 800,
    cursor: actif ? "pointer" : "not-allowed", opacity: actif ? 1 : 0.55, border: plein ? "none" : `1px solid ${FT.border}`,
    background: plein ? FT.navy : FT.card, color: plein ? "#fff" : FT.text });
  return (
    <div style={card}>
      <Titre>Calendrier de clôture{mois ? ` — ${moisLib(mois) ?? mois}` : ""}</Titre>
      {erreur && <Note tone={FT.redL}>État de la clôture indisponible (erreur serveur).</Note>}
      {/* Même schéma que « Avancement de la clôture » (Vue d'ensemble), version compacte : cartes reliées par des flèches horizontales. */}
      {!etapes.length ? <div style={{ fontSize: 12.5, color: FT.textSub }}>n.d. pour cette période.</div> : (
        <div style={{ overflowX: "auto" }}>
          <div style={{ minWidth: 520 }}>
            <EtapesCloture compact data={{ mois: mois ?? "", cloture: etapes.map((e) => ({ cle: e.cle, libelle: DESC[e.cle] ?? e.libelle, detail: sousDe(e), etat: etatDe(e.cle, e.etat) })) } as unknown as VueEnsembleData} />
          </div>
        </div>
      )}
      {env?.mail_statut === "NON_CONFIGURE" && <Note tone={FT.orangeL}>Aucune adresse Finance configurée : le mois est gelé mais aucun mail n'est parti. Téléchargez le fichier Finance pour l'envoyer.</Note>}
      {env?.mail_statut === "ECHEC" && <Note tone={FT.redL}>Le mail n'a pas pu partir ({env.mail_detail ?? "erreur"}) : le mois reste gelé, téléchargez le fichier Finance.</Note>}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 16 }}>
        {env
          ? <button type="button" onClick={() => void finance()} style={btn(true, true)}>Télécharger le fichier Finance</button>
          : <button type="button" disabled={!!raisonEnvoi || chargement} title={raisonEnvoi} onClick={() => setConfirmer(true)} style={btn(!raisonEnvoi && !chargement, true)}>Envoyer à la Finance</button>}
        {env && env.mail_statut !== "ENVOYE" && !importee && (
          <button type="button" disabled={!peut || renvoi.isPending} title={peut ? undefined : "Réservé au Fuel Manager (ou rôle ESCO Carburant) et aux administrateurs."}
            onClick={() => { setMsg(null); if (mois) renvoi.mutate(mois); }} style={btn(peut && !renvoi.isPending, false)}>{renvoi.isPending ? "Envoi…" : "Renvoyer le mail"}</button>
        )}
        <button type="button" disabled={!!raisonErp || erp} title={raisonErp} onClick={() => void exporter()} style={btn(!raisonErp && !erp, false)}>{erp ? "Export…" : "Exporter vers l'ERP"}</button>
      </div>
      {(raisonEnvoi && !env) && <div style={{ fontSize: 11.5, color: FT.textSub, marginTop: 6 }}>{raisonEnvoi}</div>}
      {msg && <div role="status" style={{ fontSize: 12, color: FT.textMid, marginTop: 6 }}>{msg}</div>}
      {confirmer && mois && etat && <ConfirmerEnvoi mois={mois} etat={etat} aTraiter={aTraiter} onFerme={() => setConfirmer(false)}
        onEnvoye={(nouvel) => { qc.setQueryData(["fuel-cloture", mois], nouvel); setConfirmer(false); setMsg(nouvel.envoi?.mail_statut === "ENVOYE" ? "Mois envoyé à la Finance et gelé." : "Mois gelé, mais aucun mail n'est parti."); }} />}
    </div>
  );
}

function ConfirmerEnvoi({ mois, etat, aTraiter, onFerme, onEnvoye }: { mois: string; etat: ClotureEtat; aTraiter: number | null;
  onFerme: () => void; onEnvoye: (e: ClotureEtat) => void }) {
  const [justif, setJustif] = useState("");
  const [ecarts, setEcarts] = useState<EcartM1[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: () => envoyerCloture(mois, justif),
    onSuccess: onEnvoye,
    onError: (e: unknown) => {
      const r = (e as { response?: { data?: { detail?: string; ecarts_m1?: EcartM1[] } } }).response?.data;
      if (r?.ecarts_m1?.length) setEcarts(r.ecarts_m1);
      setErreur(r?.detail ?? "Envoi impossible (erreur serveur).");
    },
  });
  const bloque = !!ecarts && !justif.trim();
  return (
    <div role="dialog" aria-modal="true" aria-label="Envoyer à la Finance" style={{ position: "fixed", inset: 0, background: "rgba(11,18,32,.45)", display: "grid", placeItems: "center", zIndex: 60 }}
      onKeyDown={(e) => { if (e.key === "Escape") onFerme(); }}>
      <div style={{ ...card, width: "min(560px, 92vw)", display: "grid", gap: 10 }}>
        <div style={{ fontSize: 16, fontWeight: 800 }}>Envoyer {moisLib(mois) ?? mois} à la Finance</div>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: FT.text, display: "grid", gap: 4 }}>
          <li>Le mois sera <b>gelé</b> : les chiffres du tableau Finance et les statuts de certification de chaque site sont figés, la certification des bilans du mois ne sera plus possible.</li>
          <li>{etat.destinataires_configures ? `Un mail avec le fichier Excel partira vers ${etat.destinataires_configures} adresse(s) Finance.` : "Aucune adresse Finance configurée : aucun mail ne partira, le fichier sera à télécharger."}</li>
          {aTraiter ? <li style={{ color: FT.orange, fontWeight: 700 }}>{aTraiter.toLocaleString("fr-FR")} site(s) ne sont pas encore certifiés : l'envoi reste possible, ce nombre sera enregistré avec l'envoi.</li> : null}
        </ul>
        {ecarts && (
          <div style={{ display: "grid", gap: 6 }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: FT.red }}>Les chiffres du mois précédent ont changé depuis leur envoi</div>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr><th style={th}>Ligne</th><th style={{ ...th, textAlign: "right" }}>Envoyé</th><th style={{ ...th, textAlign: "right" }}>Aujourd'hui</th><th style={{ ...th, textAlign: "right" }}>Écart</th></tr></thead>
              <tbody>{ecarts.map((x) => <tr key={x.libelle}><td style={td}>{x.libelle}</td><td style={num}>{fr(x.envoye_l, "")}</td><td style={num}>{fr(x.aujourd_hui_l, "")}</td><td style={{ ...num, color: FT.red }}>{signe(x.ecart_l, "")}</td></tr>)}</tbody>
            </table>
            <label style={{ fontSize: 12.5, display: "grid", gap: 4 }}>Justification (obligatoire)
              <textarea value={justif} onChange={(e) => setJustif(e.target.value)} rows={3} style={{ fontSize: 13, padding: 8, borderRadius: 8, border: `1px solid ${FT.border}`, resize: "vertical" }} />
            </label>
          </div>
        )}
        {erreur && !ecarts && <Note tone={FT.redL}>{erreur}</Note>}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button type="button" onClick={onFerme} style={pill(false)}>Annuler</button>
          <button type="button" disabled={m.isPending || bloque} onClick={() => { setErreur(null); m.mutate(); }}
            style={{ ...pill(true), opacity: m.isPending || bloque ? 0.55 : 1, cursor: m.isPending || bloque ? "not-allowed" : "pointer" }}>
            {m.isPending ? "Envoi…" : "Geler et envoyer"}</button>
        </div>
      </div>
    </div>
  );
}
