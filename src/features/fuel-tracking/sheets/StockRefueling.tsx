// src/features/fuel-tracking/sheets/StockRefueling.tsx
// Suivi refueling (Suivi Stock Fuel) : le journal des ravitaillements tenu jusqu'ici à la main dans le fichier
// « Suivi refueling <mois> », lu directement dans la copie ENOC de la plateforme (relue toutes les 5 min).
// Aucun nouveau calcul : chaque cellule est un champ de l'API des mouvements ENOC. Une Ponction donne deux lignes,
// comme dans le fichier : « Retrait » au site source, « Ajout » au site destinataire (quantité approuvée, règle validée).
// Corrections de suivi (22/12/2026, AFFICHAGE SEULEMENT) : jauges, litres, quantité réelle, compteur, site source,
// n° FMS et explication peuvent être corrigés par les valideurs ; la valeur ENOC reste visible, rien ne change dans les calculs.
// Une valeur absente reste « — » (jamais 0).

import { useMemo, useState, type CSSProperties } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Pencil, Search, Truck } from "lucide-react";
import {
  corrigerEnocMovement,
  getEnocMovements,
  type EnocChampCorrigeable,
  type EnocMovementParams,
  type EnocMovementRow,
} from "@/services/fuelTracking";
import { Card, EmptyState, Modal, Pager, Skeleton } from "../ui";
import { FT } from "../theme";
import { thCompact, tdCompact } from "./SuivisConsoVues";
import { inputStyle } from "./stockRegistryUi";
import { telechargerExcel } from "../exportExcel";

const SOURCES = [
  { key: "", label: "Toutes" },
  { key: "TOTAL_CARD", label: "Carte Total" },
  { key: "TRUCK", label: "Eydon" },
  { key: "PONCTION", label: "Ponction" },
] as const;
const SOURCE_LABEL: Record<EnocMovementRow["type_famille"], string> = { TOTAL_CARD: "Carte Total", TRUCK: "Eydon", PONCTION: "Ponction", AUTRE: "Autre" };

/** Colonnes du journal qui peuvent porter une correction de suivi. */
export type Col = "siteId" | "autreSite" | "avantL" | "avantCm" | "quantite" | "apresL" | "apresCm" | "compteurAvant" | "compteurApres" | "ticketFms" | "explication";
type Val = number | string | null;

export const COL_LABEL: Record<Col, string> = {
  siteId: "Site source", autreSite: "Site source", avantL: "Qté initiale (L)", avantCm: "Jauge avant (cm)", quantite: "Quantité réellement introduite (L)",
  apresL: "Qté finale (L)", apresCm: "Jauge après (cm)", compteurAvant: "Compteur GE avant (h)", compteurApres: "Compteur GE après (h)",
  ticketFms: "N° ticket FMS", explication: "Explication / observation",
};
const TEXTE: Col[] = ["siteId", "autreSite", "ticketFms", "explication"];

export type LigneRefueling = {
  cle: string;
  id: number;
  reference: string | null;
  lien: string | null;
  date: string | null;
  dateDemande: string | null;
  siteName: string | null;
  zone: string | null;
  action: "Ajout" | "Retrait";
  source: string;
  technicien: string | null;
  validePar: string | null;
  statut: string | null;
  commentaire: string | null;
  preuves: number;
  /** Valeur retenue pour l'affichage : la correction si elle existe, sinon la valeur ENOC. */
  v: Record<Col, Val>;
  /** Valeur ENOC d'origine (jamais modifiée). */
  enoc: Record<Col, Val>;
  /** Champ de l'API à corriger pour chaque colonne (absent = non corrigeable sur cette ligne). */
  champs: Partial<Record<Col, EnocChampCorrigeable>>;
  corriges: Col[];
  corrigePar: string | null;
  corrigeLe: string | null;
};

type Def = [Col, EnocChampCorrigeable | null, Val];

function construire(r: EnocMovementRow, base: Omit<LigneRefueling, "v" | "enoc" | "champs" | "corriges">, defs: Def[]): LigneRefueling {
  const corr = r.corrections ?? {};
  const v = {} as Record<Col, Val>, enoc = {} as Record<Col, Val>, champs: Partial<Record<Col, EnocChampCorrigeable>> = {}, corriges: Col[] = [];
  for (const [col, champ, valeur] of defs) {
    enoc[col] = valeur ?? null;
    v[col] = valeur ?? null;
    if (champ) {
      champs[col] = champ;
      const c = corr[champ];
      if (c !== undefined && c !== null && c !== "") { v[col] = c; corriges.push(col); }
    }
  }
  return { ...base, v, enoc, champs, corriges };
}

/** Un ticket ENOC → une ligne du journal (deux pour une Ponction : retrait au site source, ajout au site destinataire). */
export function lignesRefueling(r: EnocMovementRow): LigneRefueling[] {
  const commun = {
    id: r.id, reference: r.enoc_reference, lien: r.lien_enoc, date: r.date_comptable ?? r.date_reelle ?? r.date_demande, dateDemande: r.date_demande,
    source: SOURCE_LABEL[r.type_famille] ?? r.type_brut ?? "—", technicien: r.technicien, validePar: r.valideur, statut: r.statut_brut,
    commentaire: r.commentaire, preuves: r.nb_preuves, corrigePar: r.corrige_par ?? null, corrigeLe: r.corrige_le ?? null,
  };
  const suivi: Def[] = [["ticketFms", "ticket_fms", null], ["explication", "explication", null]];
  const destinataire: Def[] = [
    ["avantL", "niveau_avant_l", r.niveau_avant_l], ["avantCm", "niveau_avant_cm", r.niveau_avant_cm],
    ["apresL", "niveau_apres_l", r.niveau_apres_l], ["apresCm", "niveau_apres_cm", r.niveau_apres_cm],
    ["compteurAvant", "compteur_avant_h", r.compteur_avant_h], ["compteurApres", "compteur_apres_h", r.compteur_apres_h],
  ];
  if (r.type_famille !== "PONCTION") {
    return [construire(r, { ...commun, cle: `${r.id}`, siteName: r.site_name, zone: r.zone, action: "Ajout" }, [
      ["siteId", null, r.site_id], ["autreSite", null, null], ["quantite", "quantite_reelle_l", r.quantite_reelle_l], ...destinataire, ...suivi,
    ])];
  }
  const q = r.quantite_approuvee_l;
  return [
    construire(r, { ...commun, cle: `${r.id}-R`, siteName: null, zone: null, action: "Retrait" }, [
      ["siteId", "site_source", r.site_source], ["autreSite", null, r.site_destinataire ?? r.site_id], ["quantite", null, q === null ? null : -q],
      ["avantL", "niveau_source_avant_l", r.niveau_source_avant_l], ["avantCm", "niveau_source_avant_cm", r.niveau_source_avant_cm],
      ["apresL", "niveau_source_apres_l", r.niveau_source_apres_l], ["apresCm", "niveau_source_apres_cm", r.niveau_source_apres_cm],
      ["compteurAvant", null, null], ["compteurApres", null, null], ...suivi,
    ]),
    construire(r, { ...commun, cle: `${r.id}-A`, siteName: r.site_name, zone: r.zone, action: "Ajout" }, [
      ["siteId", null, r.site_id], ["autreSite", "site_source", r.site_source], ["quantite", null, q], ...destinataire, ...suivi,
    ]),
  ];
}

const ENTETES = [
  "Réf. ENOC", "N° ticket FMS", "Date opération", "Date de la demande", "Site ID", "Site", "Zone", "Action", "Source", "Site source / destination",
  "Qté initiale (L)", "Qté initiale (cm)", "Quantité (L)", "Qté finale (L)", "Qté finale (cm)", "Compteur GE avant (h)", "Compteur GE après (h)",
  "Technicien", "Validé par", "Statut ENOC", "Preuves", "Commentaire ENOC", "Explication", "Champs corrigés (valeur ENOC)",
];

const jour = (v: string | null) => (v ? new Date(v).toLocaleDateString("fr-FR") : null);
const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
const affiche = (v: Val) => (v === null ? "—" : typeof v === "number" ? nf.format(v) : v);

function versExcel(l: LigneRefueling) {
  const v = l.v;
  const corriges = l.corriges.map((c) => `${COL_LABEL[c]} (ENOC : ${affiche(l.enoc[c])})`).join(" ; ") || null;
  return [l.reference, v.ticketFms, jour(l.date), jour(l.dateDemande), v.siteId, l.siteName, l.zone, l.action, l.source, v.autreSite, v.avantL, v.avantCm,
    v.quantite, v.apresL, v.apresCm, v.compteurAvant, v.compteurApres, l.technicien, l.validePar, l.statut, l.preuves, l.commentaire, v.explication, corriges];
}

function moisCourant() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function bornes(mois: string) {
  const [a, m] = mois.split("-").map(Number);
  const fin = new Date(a, m, 0).getDate();
  return { date_debut: `${mois}-01`, date_fin: `${mois}-${String(fin).padStart(2, "0")}` };
}

/** Une cellule : valeur retenue ; si elle est corrigée, badge « corrigé » et valeur ENOC en info-bulle. */
function Cellule({ l, col, signe = false }: { l: LigneRefueling; col: Col; signe?: boolean }) {
  const v = l.v[col];
  const corrige = l.corriges.includes(col);
  const titre = corrige
    ? `Corrigé${l.corrigePar ? ` par ${l.corrigePar}` : ""}${l.corrigeLe ? ` le ${jour(l.corrigeLe)}` : ""} · valeur ENOC : ${affiche(l.enoc[col])}`
    : v === null ? "Non renseigné dans ENOC" : undefined;
  const contenu = v === null
    ? <span style={{ color: FT.textSub }}>—</span>
    : typeof v === "number"
      ? <span style={{ color: v < 0 ? FT.red : FT.text, fontWeight: signe ? 700 : 400 }}>{signe && v > 0 ? "+" : ""}{nf.format(v)}</span>
      : <>{v}</>;
  return (
    <span title={titre} style={corrige ? { display: "inline-block", padding: "1px 6px", borderRadius: 6, background: FT.blueL, lineHeight: 1.45 } : undefined}>
      {contenu}
      {corrige && <span aria-label="corrigé" style={{ marginLeft: 5, fontSize: 9.5, fontWeight: 800, color: FT.blue, textTransform: "uppercase", whiteSpace: "nowrap" }}>corrigé</span>}
    </span>
  );
}

function T({ v }: { v: string | null }) {
  return v ? <>{v}</> : <span style={{ color: FT.textSub }}>—</span>;
}

const filtreLabel: CSSProperties = { display: "flex", flexDirection: "column", gap: 4, fontSize: 11.5, fontWeight: 700, color: FT.textMid };

/** Fenêtre de correction d'une ligne : seuls les champs corrigeables, valeur ENOC rappelée, motif obligatoire. */
function Correction({ l, onClose }: { l: LigneRefueling; onClose: () => void }) {
  const qc = useQueryClient();
  const cols = (Object.keys(l.champs) as Col[]);
  const initial = useMemo(() => Object.fromEntries(cols.map((c) => [c, l.corriges.includes(c) ? String(l.v[c] ?? "") : ""])) as Record<Col, string>, [l]); // eslint-disable-line react-hooks/exhaustive-deps
  const [saisie, setSaisie] = useState<Record<Col, string>>(initial);
  const [motif, setMotif] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const changes = cols.filter((c) => saisie[c].trim() !== initial[c].trim());

  async function enregistrer() {
    if (!changes.length) { setErreur("Aucun champ modifié."); return; }
    if (!motif.trim()) { setErreur("Le motif est obligatoire."); return; }
    setEnvoi(true); setErreur(null);
    try {
      for (const c of changes) await corrigerEnocMovement(l.id, l.champs[c]!, saisie[c].trim() || null, motif.trim());
      await qc.invalidateQueries({ queryKey: ["stock-refueling"] });
      onClose();
    } catch (e) {
      const d = (e as { response?: { data?: { detail?: string } } }).response?.data?.detail;
      setErreur(d ?? "La correction n'a pas pu être enregistrée.");
      await qc.invalidateQueries({ queryKey: ["stock-refueling"] });
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <Modal title={`Corriger le suivi — ${l.v.siteId ?? "site inconnu"} · ${l.action} ${l.source}${l.reference ? ` · ${l.reference}` : ""}`} onClose={onClose} maxWidth={620}>
      <p style={{ margin: "0 0 12px", fontSize: 12.5, color: FT.textMid, lineHeight: 1.5 }}>
        La correction s'affiche dans le suivi à la place de la valeur ENOC, qui reste visible. Elle ne change aucun calcul (stock, bilans, conso, commande)
        et rien n'est renvoyé dans ENOC. Laisser un champ vide pour revenir à la valeur ENOC.
      </p>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
        <thead>
          <tr>
            <th style={{ ...thCompact, textAlign: "left" }}>Champ</th>
            <th style={thCompact}>Valeur ENOC</th>
            <th style={thCompact}>Valeur corrigée</th>
          </tr>
        </thead>
        <tbody>
          {cols.map((c) => (
            <tr key={c}>
              <td style={{ ...tdCompact, textAlign: "left", fontWeight: 700 }}><label htmlFor={`corr-${c}`}>{COL_LABEL[c]}</label></td>
              <td style={tdCompact}>{TEXTE.includes(c) && (c === "ticketFms" || c === "explication") ? <span style={{ color: FT.textSub }}>absent d'ENOC</span> : affiche(l.enoc[c])}</td>
              <td style={tdCompact}>
                {c === "explication"
                  ? <textarea id={`corr-${c}`} value={saisie[c]} onChange={(e) => setSaisie({ ...saisie, [c]: e.target.value })} rows={2} style={{ ...inputStyle, height: "auto", width: "100%", padding: 6 }} />
                  : <input id={`corr-${c}`} value={saisie[c]} inputMode={TEXTE.includes(c) ? "text" : "decimal"} onChange={(e) => setSaisie({ ...saisie, [c]: e.target.value })}
                           placeholder={TEXTE.includes(c) ? "" : "nombre"} style={{ ...inputStyle, width: "100%", textAlign: "center" }} />}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <label style={{ ...filtreLabel, marginTop: 12 }}>Motif (obligatoire)
        <input value={motif} onChange={(e) => setMotif(e.target.value)} placeholder="Ex. : jauge relue sur la photo, rapport FMS du ticket…" style={{ ...inputStyle, width: "100%" }} />
      </label>
      {erreur && <div role="alert" style={{ marginTop: 10, padding: "8px 12px", borderRadius: 8, background: FT.redL, color: FT.red, fontSize: 12.5 }}>{erreur}</div>}
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 14 }}>
        <button type="button" onClick={onClose} style={{ height: 34, padding: "0 14px", borderRadius: 8, border: `1px solid ${FT.border}`, background: "#fff", color: FT.textMid, fontWeight: 700, cursor: "pointer" }}>Annuler</button>
        <button type="button" onClick={enregistrer} disabled={envoi}
                style={{ height: 34, padding: "0 14px", borderRadius: 8, border: "none", background: FT.navy, color: "#fff", fontWeight: 700, cursor: envoi ? "default" : "pointer" }}>
          {envoi ? "Enregistrement…" : `Enregistrer${changes.length ? ` (${changes.length})` : ""}`}
        </button>
      </div>
    </Modal>
  );
}

export function StockRefueling() {
  const [mois, setMois] = useState(moisCourant);
  const [zone, setZone] = useState("");
  const [source, setSource] = useState("");
  const [site, setSite] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);
  const [export_, setExport] = useState<{ fait: number; total: number } | null>(null);
  const [erreurExport, setErreurExport] = useState<string | null>(null);
  const [edition, setEdition] = useState<LigneRefueling | null>(null);

  const base: EnocMovementParams = useMemo(
    () => ({ ...bornes(mois), zone: zone || undefined, type_brut: source || undefined, site: site.trim() || undefined }),
    [mois, zone, source, site],
  );
  const params = { ...base, page, limit };
  const q = useQuery({ queryKey: ["stock-refueling", params], queryFn: () => getEnocMovements(params), placeholderData: (p) => p });
  const lignes = useMemo(() => (q.data?.data ?? []).flatMap(lignesRefueling), [q.data]);
  const zones = q.data?.facettes.zones ?? [];
  const pag = q.data?.pagination;
  const peutCorriger = !!q.data?.can_validate;

  const changer = (f: () => void) => { f(); setPage(1); };

  async function exporter() {
    setErreurExport(null);
    const toutes: LigneRefueling[] = [];
    try {
      let p = 1, pages = 1;
      do {
        const r = await getEnocMovements({ ...base, page: p, limit: 100 });
        pages = r.pagination.totalPages;
        setExport({ fait: p, total: pages });
        toutes.push(...r.data.flatMap(lignesRefueling));
        p += 1;
      } while (p <= pages);
      telechargerExcel(`Suivi refueling ${mois}.xlsx`, ENTETES, toutes.map(versExcel), "Suivi refueling");
    } catch {
      setErreurExport("L'export n'a pas pu lire tous les tickets ENOC. Réessayer.");
    } finally {
      setExport(null);
    }
  }

  return (
    <Card>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 12, flexWrap: "wrap", padding: "10px 12px", borderRadius: 10, background: FT.slateL, marginBottom: 12 }}>
        <label style={filtreLabel}>Mois
          <input type="month" value={mois} onChange={(e) => e.target.value && changer(() => setMois(e.target.value))} style={inputStyle} aria-label="Mois" />
        </label>
        <label style={filtreLabel}>Zone
          <select value={zone} onChange={(e) => changer(() => setZone(e.target.value))} style={inputStyle} aria-label="Zone">
            <option value="">Toutes</option>
            {zones.map((z) => <option key={z} value={z}>{z}</option>)}
          </select>
        </label>
        <div style={filtreLabel}>Source
          <div role="group" aria-label="Source" style={{ display: "inline-flex", border: `1px solid ${FT.border}`, borderRadius: 8, overflow: "hidden", background: "#fff" }}>
            {SOURCES.map((s) => (
              <button key={s.key} type="button" aria-pressed={source === s.key} onClick={() => changer(() => setSource(s.key))}
                      style={{ height: 32, padding: "0 12px", border: "none", cursor: "pointer", fontSize: 12, fontWeight: 700,
                               background: source === s.key ? FT.navy : "transparent", color: source === s.key ? "#fff" : FT.textMid }}>
                {s.label}
              </button>
            ))}
          </div>
        </div>
        <label style={{ ...filtreLabel, flex: "1 1 200px" }}>Site ou réf. ENOC
          <span style={{ position: "relative", display: "flex" }}>
            <Search size={14} style={{ position: "absolute", left: 9, top: 9, color: FT.textSub }} />
            <input value={site} onChange={(e) => changer(() => setSite(e.target.value))} placeholder="THS_2747, FUEL-…" style={{ ...inputStyle, paddingLeft: 28, width: "100%" }} aria-label="Site ou réf. ENOC" />
          </span>
        </label>
        <button type="button" onClick={exporter} disabled={!!export_ || !pag?.total}
                style={{ height: 32, padding: "0 14px", borderRadius: 8, border: `1px solid ${FT.navy}`, background: FT.navy, color: "#fff", fontWeight: 700, fontSize: 12.5,
                         cursor: export_ || !pag?.total ? "default" : "pointer", opacity: !pag?.total ? 0.5 : 1, display: "inline-flex", alignItems: "center", gap: 6 }}>
          <Download size={14} /> {export_ ? `Export… ${export_.fait}/${export_.total}` : "Exporter Excel"}
        </button>
      </div>

      {erreurExport && <div role="alert" style={{ marginBottom: 10, padding: "8px 12px", borderRadius: 8, background: FT.redL, color: FT.red, fontSize: 12.5 }}>{erreurExport}</div>}

      <div style={{ fontSize: 12.5, color: FT.textMid, marginBottom: 8 }}>
        {pag ? <><b style={{ color: FT.text }}>{nf.format(pag.total)}</b> tickets ENOC sur la période · une Ponction donne deux lignes (retrait au site source, ajout au site destinataire)
          {peutCorriger && <> · le crayon en fin de ligne corrige le suivi (affichage seulement, aucun calcul modifié)</>}</> : "\u00a0"}
      </div>

      {q.isLoading ? (
        <Skeleton h={320} />
      ) : q.isError ? (
        <div role="alert" style={{ padding: "10px 14px", borderRadius: 10, background: FT.redL, color: FT.red, fontSize: 12.5 }}>
          Les tickets ENOC n'ont pas pu être chargés. Réessayer dans un instant.
        </div>
      ) : lignes.length === 0 ? (
        <EmptyState icon={<Truck size={22} />} title="Aucun ravitaillement ENOC" subtitle="Aucun ticket pour ces filtres." />
      ) : (
        <div style={{ overflowX: "auto", border: `1px solid ${FT.border}`, borderRadius: 10, opacity: q.isFetching ? 0.6 : 1 }}>
          <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 1750 }}>
            <thead>
              <tr>
                <th style={{ ...thCompact, position: "sticky", left: 0, zIndex: 2 }}>Site</th>
                <th style={thCompact}>Date</th>
                <th style={thCompact}>Zone</th>
                <th style={thCompact}>Action</th>
                <th style={thCompact}>Source</th>
                <th style={thCompact}>Site source /<br />destination</th>
                <th style={thCompact}>Qté initiale<br />(L)</th>
                <th style={thCompact}>Jauge<br />avant (cm)</th>
                <th style={thCompact}>Quantité<br />(L)</th>
                <th style={thCompact}>Qté finale<br />(L)</th>
                <th style={thCompact}>Jauge<br />après (cm)</th>
                <th style={thCompact}>Compteur GE<br />avant → après (h)</th>
                <th style={thCompact}>Technicien</th>
                <th style={thCompact}>Validé par</th>
                <th style={thCompact}>Statut ENOC</th>
                <th style={thCompact}>Réf. ENOC</th>
                <th style={thCompact}>N° ticket<br />FMS</th>
                <th style={thCompact}>Commentaire</th>
                <th style={thCompact}>Explication</th>
                {peutCorriger && <th style={thCompact}><span className="sr-only">Corriger</span></th>}
              </tr>
            </thead>
            <tbody>
              {lignes.map((l, i) => {
                const fond = i % 2 ? FT.cardAlt : "#fff";
                return (
                  <tr key={l.cle} style={{ background: fond }}>
                    <td style={{ ...tdCompact, textAlign: "left", position: "sticky", left: 0, background: fond, whiteSpace: "nowrap" }}>
                      <b style={{ color: FT.navy }}><Cellule l={l} col="siteId" /></b>
                      {l.siteName && <div style={{ fontSize: 11, color: FT.textSub }}>{l.siteName}</div>}
                    </td>
                    <td style={{ ...tdCompact, whiteSpace: "nowrap" }}><T v={jour(l.date)} /></td>
                    <td style={tdCompact}><T v={l.zone} /></td>
                    <td style={{ ...tdCompact, fontWeight: 700, color: l.action === "Retrait" ? FT.red : FT.green }}>{l.action}</td>
                    <td style={{ ...tdCompact, whiteSpace: "nowrap" }}>{l.source}</td>
                    <td style={tdCompact}><Cellule l={l} col="autreSite" /></td>
                    <td style={tdCompact}><Cellule l={l} col="avantL" /></td>
                    <td style={tdCompact}><Cellule l={l} col="avantCm" /></td>
                    <td style={tdCompact}><Cellule l={l} col="quantite" signe /></td>
                    <td style={tdCompact}><Cellule l={l} col="apresL" /></td>
                    <td style={tdCompact}><Cellule l={l} col="apresCm" /></td>
                    <td style={{ ...tdCompact, whiteSpace: "nowrap" }}>
                      {l.v.compteurAvant === null && l.v.compteurApres === null ? <span style={{ color: FT.textSub }}>—</span>
                        : <><Cellule l={l} col="compteurAvant" /> → <Cellule l={l} col="compteurApres" /></>}
                    </td>
                    <td style={{ ...tdCompact, whiteSpace: "nowrap" }}><T v={l.technicien} /></td>
                    <td style={{ ...tdCompact, whiteSpace: "nowrap" }}><T v={l.validePar} /></td>
                    <td style={tdCompact}><T v={l.statut} /></td>
                    <td style={{ ...tdCompact, whiteSpace: "nowrap" }}>
                      {l.reference ? (l.lien ? <a href={l.lien} target="_blank" rel="noreferrer" style={{ color: FT.blue, fontWeight: 700 }}>{l.reference}</a> : l.reference) : <span style={{ color: FT.textSub }}>—</span>}
                    </td>
                    <td style={{ ...tdCompact, whiteSpace: "nowrap" }}>{l.v.ticketFms === null ? <span style={{ color: FT.textSub }}>—</span> : <Cellule l={l} col="ticketFms" />}</td>
                    <td style={{ ...tdCompact, textAlign: "left", maxWidth: 220 }}><T v={l.commentaire} /></td>
                    <td style={{ ...tdCompact, textAlign: "left", maxWidth: 240 }}>{l.v.explication === null ? <span style={{ color: FT.textSub }}>—</span> : <Cellule l={l} col="explication" />}</td>
                    {peutCorriger && (
                      <td style={tdCompact}>
                        <button type="button" onClick={() => setEdition(l)} aria-label={`Corriger ${l.v.siteId ?? ""} ${l.action}`} title="Corriger le suivi de cette ligne"
                                style={{ height: 28, width: 28, borderRadius: 7, border: `1px solid ${FT.border}`, background: "#fff", color: FT.navy, cursor: "pointer", display: "inline-grid", placeItems: "center" }}>
                          <Pencil size={13} />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {pag && pag.total > 0 && (
        <Pager page={pag.page} totalPages={pag.totalPages} hasPrev={pag.hasPrev} hasNext={pag.hasNext}
               onPrev={() => setPage((p) => p - 1)} onNext={() => setPage((p) => p + 1)}
               pageSize={limit} onPageSizeChange={(n) => changer(() => setLimit(n))} pageSizeOptions={[25, 50, 100]} />
      )}

      {edition && <Correction l={edition} onClose={() => setEdition(null)} />}
    </Card>
  );
}
