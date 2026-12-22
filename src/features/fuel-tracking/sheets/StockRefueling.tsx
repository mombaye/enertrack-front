// src/features/fuel-tracking/sheets/StockRefueling.tsx
// Suivi refueling (Suivi Stock Fuel) : le journal des ravitaillements tenu jusqu'ici à la main dans le fichier
// « Suivi refueling <mois> », lu directement dans la copie ENOC de la plateforme (relue toutes les 5 min).
// Aucun nouveau calcul : chaque cellule est un champ de l'API des mouvements ENOC. Une Ponction donne deux lignes,
// comme dans le fichier : « Retrait » au site source, « Ajout » au site destinataire (quantité approuvée, règle validée).
// Une valeur absente reste « — » (jamais 0).

import { useMemo, useState, type CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Search, Truck } from "lucide-react";
import { getEnocMovements, type EnocMovementParams, type EnocMovementRow } from "@/services/fuelTracking";
import { Card, EmptyState, Pager, Skeleton } from "../ui";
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

export type LigneRefueling = {
  cle: string;
  reference: string | null;
  lien: string | null;
  date: string | null;
  dateDemande: string | null;
  siteId: string | null;
  siteName: string | null;
  zone: string | null;
  action: "Ajout" | "Retrait";
  source: string;
  autreSite: string | null;
  avantL: number | null;
  avantCm: number | null;
  quantite: number | null;
  apresL: number | null;
  apresCm: number | null;
  compteurAvant: number | null;
  compteurApres: number | null;
  technicien: string | null;
  validePar: string | null;
  statut: string | null;
  commentaire: string | null;
  preuves: number;
};

/** Un ticket ENOC → une ligne du journal (deux pour une Ponction : retrait au site source, ajout au site destinataire). */
export function lignesRefueling(r: EnocMovementRow): LigneRefueling[] {
  const commun = {
    reference: r.enoc_reference, lien: r.lien_enoc, date: r.date_comptable ?? r.date_reelle ?? r.date_demande, dateDemande: r.date_demande,
    source: SOURCE_LABEL[r.type_famille] ?? r.type_brut ?? "—", technicien: r.technicien, validePar: r.valideur, statut: r.statut_brut,
    commentaire: r.commentaire, preuves: r.nb_preuves,
  };
  if (r.type_famille !== "PONCTION") {
    return [{
      ...commun, cle: `${r.id}`, siteId: r.site_id, siteName: r.site_name, zone: r.zone, action: "Ajout", autreSite: null,
      avantL: r.niveau_avant_l, avantCm: r.niveau_avant_cm, quantite: r.quantite_reelle_l, apresL: r.niveau_apres_l, apresCm: r.niveau_apres_cm,
      compteurAvant: r.compteur_avant_h, compteurApres: r.compteur_apres_h,
    }];
  }
  const q = r.quantite_approuvee_l;
  return [
    {
      ...commun, cle: `${r.id}-R`, siteId: r.site_source, siteName: null, zone: null, action: "Retrait", autreSite: r.site_destinataire ?? r.site_id,
      avantL: r.niveau_source_avant_l, avantCm: r.niveau_source_avant_cm, quantite: q === null ? null : -q,
      apresL: r.niveau_source_apres_l, apresCm: r.niveau_source_apres_cm, compteurAvant: null, compteurApres: null,
    },
    {
      ...commun, cle: `${r.id}-A`, siteId: r.site_id, siteName: r.site_name, zone: r.zone, action: "Ajout", autreSite: r.site_source,
      avantL: r.niveau_avant_l, avantCm: r.niveau_avant_cm, quantite: q, apresL: r.niveau_apres_l, apresCm: r.niveau_apres_cm,
      compteurAvant: r.compteur_avant_h, compteurApres: r.compteur_apres_h,
    },
  ];
}

const ENTETES = [
  "Réf. ENOC", "Date opération", "Date de la demande", "Site ID", "Site", "Zone", "Action", "Source", "Site source / destination",
  "Qté initiale (L)", "Qté initiale (cm)", "Quantité (L)", "Qté finale (L)", "Qté finale (cm)", "Compteur GE avant (h)", "Compteur GE après (h)",
  "Technicien", "Validé par", "Statut ENOC", "Preuves", "Commentaire",
];

const jour = (v: string | null) => (v ? new Date(v).toLocaleDateString("fr-FR") : null);

function versExcel(l: LigneRefueling) {
  return [l.reference, jour(l.date), jour(l.dateDemande), l.siteId, l.siteName, l.zone, l.action, l.source, l.autreSite, l.avantL, l.avantCm,
    l.quantite, l.apresL, l.apresCm, l.compteurAvant, l.compteurApres, l.technicien, l.validePar, l.statut, l.preuves, l.commentaire];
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

const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

function N({ v, signe = false }: { v: number | null; signe?: boolean }) {
  if (v === null || v === undefined) return <span style={{ color: FT.textSub }} title="Non renseigné dans ENOC">—</span>;
  return <span style={{ color: v < 0 ? FT.red : FT.text, fontWeight: signe ? 700 : 400 }}>{signe && v > 0 ? "+" : ""}{nf.format(v)}</span>;
}

function T({ v }: { v: string | null }) {
  return v ? <>{v}</> : <span style={{ color: FT.textSub }}>—</span>;
}

const filtreLabel: CSSProperties = { display: "flex", flexDirection: "column", gap: 4, fontSize: 11.5, fontWeight: 700, color: FT.textMid };

export function StockRefueling() {
  const [mois, setMois] = useState(moisCourant);
  const [zone, setZone] = useState("");
  const [source, setSource] = useState("");
  const [site, setSite] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);
  const [export_, setExport] = useState<{ fait: number; total: number } | null>(null);
  const [erreurExport, setErreurExport] = useState<string | null>(null);

  const base: EnocMovementParams = useMemo(
    () => ({ ...bornes(mois), zone: zone || undefined, type_brut: source || undefined, site: site.trim() || undefined }),
    [mois, zone, source, site],
  );
  const params = { ...base, page, limit };
  const q = useQuery({ queryKey: ["stock-refueling", params], queryFn: () => getEnocMovements(params), placeholderData: (p) => p });
  const lignes = useMemo(() => (q.data?.data ?? []).flatMap(lignesRefueling), [q.data]);
  const zones = q.data?.facettes.zones ?? [];
  const pag = q.data?.pagination;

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
        {pag ? <><b style={{ color: FT.text }}>{nf.format(pag.total)}</b> tickets ENOC sur la période · une Ponction donne deux lignes (retrait au site source, ajout au site destinataire)</> : "\u00a0"}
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
          <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 1500 }}>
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
                <th style={thCompact}>Commentaire</th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((l, i) => {
                const fond = i % 2 ? FT.cardAlt : "#fff";
                return (
                  <tr key={l.cle} style={{ background: fond }}>
                    <td style={{ ...tdCompact, textAlign: "left", position: "sticky", left: 0, background: fond, whiteSpace: "nowrap" }}>
                      <b style={{ color: FT.navy }}>{l.siteId ?? "—"}</b>
                      {l.siteName && <div style={{ fontSize: 11, color: FT.textSub }}>{l.siteName}</div>}
                    </td>
                    <td style={{ ...tdCompact, whiteSpace: "nowrap" }}><T v={jour(l.date)} /></td>
                    <td style={tdCompact}><T v={l.zone} /></td>
                    <td style={{ ...tdCompact, fontWeight: 700, color: l.action === "Retrait" ? FT.red : FT.green }}>{l.action}</td>
                    <td style={{ ...tdCompact, whiteSpace: "nowrap" }}>{l.source}</td>
                    <td style={tdCompact}><T v={l.autreSite} /></td>
                    <td style={tdCompact}><N v={l.avantL} /></td>
                    <td style={tdCompact}><N v={l.avantCm} /></td>
                    <td style={tdCompact}><N v={l.quantite} signe /></td>
                    <td style={tdCompact}><N v={l.apresL} /></td>
                    <td style={tdCompact}><N v={l.apresCm} /></td>
                    <td style={{ ...tdCompact, whiteSpace: "nowrap" }}>
                      {l.compteurAvant === null && l.compteurApres === null ? <span style={{ color: FT.textSub }}>—</span> : <><N v={l.compteurAvant} /> → <N v={l.compteurApres} /></>}
                    </td>
                    <td style={{ ...tdCompact, whiteSpace: "nowrap" }}><T v={l.technicien} /></td>
                    <td style={{ ...tdCompact, whiteSpace: "nowrap" }}><T v={l.validePar} /></td>
                    <td style={tdCompact}><T v={l.statut} /></td>
                    <td style={{ ...tdCompact, whiteSpace: "nowrap" }}>
                      {l.reference ? (l.lien ? <a href={l.lien} target="_blank" rel="noreferrer" style={{ color: FT.blue, fontWeight: 700 }}>{l.reference}</a> : l.reference) : <span style={{ color: FT.textSub }}>—</span>}
                    </td>
                    <td style={{ ...tdCompact, textAlign: "left", maxWidth: 260 }}><T v={l.commentaire} /></td>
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
    </Card>
  );
}
