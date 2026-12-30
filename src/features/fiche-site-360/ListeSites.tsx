// Fiche site 360 sans site choisi (30/12/2026) : la base des sites, prête à ouvrir. Mêmes données que la rubrique « Base complète »
// (API existante, rien n'est recalculé) ; une valeur absente s'affiche « n.d. », jamais 0.
import { useState, type CSSProperties } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CarteKpi, GrilleKpi } from "@/components/CarteKpi";
import { FT } from "@/features/fuel-tracking/theme";
import { Pager, Skeleton } from "@/features/fuel-tracking/ui";
import { tdCompact, thCompact } from "@/features/fuel-tracking/sheets/SuivisConsoVues";
import { STATUT_GE_LABELS } from "@/features/sites/admin/api";
import { fetchBaseSites, fetchBaseSynthese } from "@/features/sites/base/api";

const nf = (v: number | null | undefined) => (v == null ? "n.d." : v.toLocaleString("fr-FR", { maximumFractionDigits: 0 }));
const fcfa = (v: number | null | undefined) => (v == null ? <span style={{ color: FT.textSub }}>n.d.</span> : `${nf(v)} F`);
const TRIS = [["-pg_ttc_dernier_mois", "Facture Sénélec la plus élevée"], ["-pg_ttc_moyen_12m", "Moyenne 12 mois la plus élevée"], ["site_id", "Site_ID"], ["name", "Nom"]] as const;
const champ: CSSProperties = { height: 34, borderRadius: 8, border: `1px solid ${FT.border}`, background: "#fff", padding: "0 9px", fontSize: 12.5, color: FT.text };
const etiquette: CSSProperties = { display: "grid", gap: 4, fontSize: 11.5, fontWeight: 700, color: FT.textMid };
const g: CSSProperties = { ...tdCompact, textAlign: "left" };

export function ListeSites({ onChoisir }: { onChoisir: (siteId: string) => void }) {
  const [zone, setZone] = useState("all");
  const [tri, setTri] = useState<string>(TRIS[0][0]);
  const [page, setPage] = useState(1);
  const [taille, setTaille] = useState(25);
  const synthese = useQuery({ queryKey: ["fiche360-synthese", zone], queryFn: () => fetchBaseSynthese({ zone }), staleTime: 5 * 60_000, placeholderData: keepPreviousData, retry: false });
  const liste = useQuery({ queryKey: ["fiche360-liste", zone, tri, page, taille], queryFn: () => fetchBaseSites({ zone, ordering: tri, page, page_size: taille }),
    staleTime: 5 * 60_000, placeholderData: keepPreviousData, retry: false });
  const s = synthese.data, d = liste.data;
  const kpi = (v: number | null | undefined) => (synthese.isLoading ? "…" : nf(v));
  const avecGe = s && (s.par_statut_ge.GE_FIXE ?? 0) + (s.par_statut_ge.GE_MOBILE ?? 0);
  return (
    <div className="ft-fade" style={{ display: "grid", gap: 14 }}>
      <GrilleKpi label="Base des sites" nb={4}>
        <CarteKpi label="Sites" valeur={kpi(s?.total)} sous="base unique GRID + Carburant" />
        <CarteKpi label="Contrat Sénélec" valeur={kpi(s?.avec_contrat)} sous="sites avec un numéro de contrat" />
        <CarteKpi label="Groupe électrogène" valeur={kpi(avecGe)} sous="GE fixe ou mobile" />
        <CarteKpi label="Cuve carburant" valeur={kpi(s?.avec_cuves)} sous="sites avec au moins une cuve" />
      </GrilleKpi>
      <section aria-label="Liste des sites" style={{ background: FT.card, border: `1px solid ${FT.border}`, borderRadius: FT.radius, boxShadow: FT.shadow, padding: "16px 18px" }}>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
          <div style={{ flex: "1 1 260px" }}>
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: FT.text }}>Choisir un site</h2>
            <div style={{ fontSize: 12, color: FT.textMid, marginTop: 2 }}>Cliquez sur une ligne pour ouvrir sa fiche, ou cherchez par nom ou Site_ID en haut.</div>
          </div>
          <label style={etiquette}>Zone
            <select aria-label="Zone" value={zone} onChange={(e) => { setZone(e.target.value); setPage(1); }} style={champ}>
              <option value="all">Toutes</option>
              {s?.zones.map((z) => <option key={z} value={z}>{z}</option>)}
            </select>
          </label>
          <label style={etiquette}>Trier par
            <select aria-label="Trier par" value={tri} onChange={(e) => { setTri(e.target.value); setPage(1); }} style={champ}>
              {TRIS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
        </div>
        {liste.isError ? <div role="alert" style={{ color: FT.red, fontSize: 13 }}>Impossible de charger la liste des sites. La recherche en haut reste possible.</div> : !d ? <Skeleton h={320} /> : (
          <>
            <div style={{ overflowX: "auto", border: `1px solid ${FT.border}`, borderRadius: 10, opacity: liste.isFetching ? 0.6 : 1 }}>
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 860 }}>
                <thead><tr>
                  {["Site", "Zone", "Raccordement", "Groupe électrogène", "Tarif"].map((x) => <th key={x} style={{ ...thCompact, textAlign: "left" }}>{x}</th>)}
                  {["Puissance", "Facture Sénélec TTC", "Moyenne 12 mois"].map((x) => <th key={x} style={{ ...thCompact, textAlign: "right" }}>{x}</th>)}
                </tr></thead>
                <tbody>
                  {!d.results.length && <tr><td colSpan={8} style={{ ...g, padding: "22px 10px", color: FT.textMid }}>Aucun site pour ce choix.</td></tr>}
                  {d.results.map((x, i) => (
                    <tr key={x.site_id} onClick={() => onChoisir(x.site_id)} style={{ cursor: "pointer", background: i % 2 ? FT.cardAlt : "#fff" }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = FT.blueL; }} onMouseLeave={(e) => { e.currentTarget.style.background = i % 2 ? FT.cardAlt : "#fff"; }}>
                      <td style={{ ...g, whiteSpace: "nowrap" }}>
                        <button type="button" onClick={(e) => { e.stopPropagation(); onChoisir(x.site_id); }}
                          style={{ border: "none", background: "none", padding: 0, font: "inherit", fontWeight: 800, color: FT.navy, cursor: "pointer" }}>{x.site_id}</button>
                        <div style={{ fontSize: 11, color: FT.textSub }}>{x.name ?? "nom n.d."}</div>
                      </td>
                      <td style={g}>{x.zone || "n.d."}</td>
                      <td style={g}>{x.raccordement_grid || "n.d."}</td>
                      <td style={g}>{x.statut_ge ? STATUT_GE_LABELS[x.statut_ge] : "n.d."}</td>
                      <td style={g}>{[x.tarif_senelec, x.tension].filter(Boolean).join(" · ") || "n.d."}</td>
                      <td style={{ ...tdCompact, textAlign: "right", whiteSpace: "nowrap" }}>{x.puissance_souscrite_kw == null ? "n.d." : `${nf(x.puissance_souscrite_kw)} kW`}</td>
                      <td style={{ ...tdCompact, textAlign: "right", whiteSpace: "nowrap", fontWeight: 700 }}>{fcfa(x.pg_ttc_dernier_mois)}
                        {x.pg_mois_complet && <div style={{ fontSize: 11, color: FT.textSub, fontWeight: 400 }}>{x.pg_mois_complet.split("-").reverse().join("/")}</div>}</td>
                      <td style={{ ...tdCompact, textAlign: "right", whiteSpace: "nowrap" }}>{fcfa(x.pg_ttc_moyen_12m)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {d.count > 0 && <Pager page={page} totalPages={Math.max(1, Math.ceil(d.count / taille))} hasPrev={!!d.previous} hasNext={!!d.next}
              onPrev={() => setPage((p) => p - 1)} onNext={() => setPage((p) => p + 1)} pageSize={taille} onPageSizeChange={(n) => { setTaille(n); setPage(1); }} pageSizeOptions={[25, 50, 100]} />}
          </>
        )}
      </section>
    </div>
  );
}
