// Addendum v1.2.1 § 5 (lot S6) : toute période sélectionnée. Plusieurs mois pleins → addition des mois de la chaîne comptable,
// sans recalcul (mois non envoyé = PROVISOIRE) + bilans terrain qui touchent la période ; autre période → bilan d'analyse par
// site, sans certification et jamais exporté. Aucun calcul ici : tout vient de l'API ; valeur absente = « n.d. ».
import { Fragment, useState, type CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import { getChainesPeriode, type VueEnsembleData } from "@/services/fuelTracking";
import { FT } from "../theme";
import { card, fr, signe } from "./SuivisConsoVues";
import { ChaineBadge } from "./ChaineBadge";
import { Mouvements, petit } from "./CloturePanneaux";

const th: CSSProperties = { textAlign: "left", fontSize: 11, fontWeight: 800, color: FT.textSub, textTransform: "uppercase", padding: "6px 8px", borderBottom: `1px solid ${FT.border}`, whiteSpace: "nowrap" };
const td: CSSProperties = { fontSize: 12.5, padding: "6px 8px", borderBottom: `1px solid ${FT.border}`, color: FT.text, verticalAlign: "top" };
const num: CSSProperties = { ...td, textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };
const tuile = (l: string, v: string, sub?: string) => (
  <div key={l} style={{ border: `1px solid ${FT.border}`, borderRadius: 10, padding: "8px 10px" }}>
    <div style={{ fontSize: 10.5, fontWeight: 800, color: FT.textSub, textTransform: "uppercase" }}>{l}</div>
    <div style={{ fontSize: 17, fontWeight: 800, color: FT.navy, fontVariantNumeric: "tabular-nums" }}>{v}</div>
    {sub && <div style={{ fontSize: 11, color: FT.textSub }}>{sub}</div>}
  </div>
);
const CONFIANCES: Record<string, string> = { HAUTE: "haute", MOYENNE: "moyenne", FAIBLE: "faible", TRES_FAIBLE: "très faible" };
const confiance = (c: string | null | undefined) => (c ? ` · confiance ${CONFIANCES[c] ?? c.toLowerCase()}` : "");
const nb = (n: number) => n.toLocaleString("fr-FR");
const jj = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

/** `perimetre` : périmètre commun de la période (vue d'ensemble) : même total de sites et mêmes exclusions que les autres vues. */
export function ChainesPeriodePanel({ debut, fin, perimetre }: { debut?: string | null; fin?: string | null; perimetre?: VueEnsembleData["perimetre"] }) {
  const [page, setPage] = useState(1);
  const [site, setSite] = useState<string | null>(null);
  const d1 = debut?.slice(0, 10), d2 = fin?.slice(0, 10);
  const q = useQuery({ queryKey: ["fuel-chaines-periode", d1, d2, page], queryFn: () => getChainesPeriode(d1 as string, d2 as string, page),
    enabled: !!d1 && !!d2, staleTime: 60_000, retry: false, placeholderData: (x) => x });
  if (!d1 || !d2) return null;
  if (q.isLoading) return <div style={card}><div style={{ fontSize: 12.5, color: FT.textSub }}>Chaînes de stock sur la période : chargement…</div></div>;
  if (q.isError || !q.data) return <div style={card}><div style={{ fontSize: 12.5, color: FT.red }}>Chaînes de stock sur la période indisponibles.</div></div>;
  const d = q.data;
  // Avec un filtre, le périmètre de l'écran est plus petit que la chaîne : on garde alors les compteurs du calcul
  const commun = d.type === "ANALYSE" && perimetre && perimetre.calcules >= (d.compteurs?.analyses ?? 0) ? perimetre : null;
  const dejaNonCalcules = commun?.exclus.filter((x) => x.motif.startsWith("sans cuve")).reduce((s, x) => s + x.sites, 0) ?? 0;
  if (d.type === "MOIS") return null;   // un mois plein : panneau « Chaîne comptable du mois »
  const titre = d.type === "MOIS_MULTIPLES" ? "Plusieurs mois pleins : addition des mois, sans recalcul" : "Période intermédiaire : bilan d'analyse";
  return (
    <section aria-label="Chaînes de stock sur la période" style={{ ...card, display: "grid", gap: 12 }}>
      <div>
        <div style={{ fontSize: 14, fontWeight: 800 }}>Chaînes de stock du {jj(d.debut)} au {jj(d.fin)} — {titre}</div>
        <div style={{ fontSize: 12, color: FT.textSub, marginTop: 2 }}>
          {d.type === "MOIS_MULTIPLES"
            ? "Stock au début = stock figé du mois précédant la période ; livraisons, pertes et conso = somme des mois tels qu'envoyés à la Finance ; stock à la fin = celui du dernier mois. Aucune nouvelle certification sur la période agrégée."
            : d.note ?? ""}
        </div>
      </div>
      {d.type === "MOIS_MULTIPLES" && (
        <>
          {d.mois_hors_chaine && d.mois_hors_chaine.length > 0 && (
            <div role="note" style={{ fontSize: 12.5, background: FT.orangeL, padding: 8, borderRadius: 8 }}>Mois avant le démarrage de la chaîne (non agrégés) : {d.mois_hors_chaine.join(", ")}.</div>
          )}
          {d.comptable ? (
            <>
              <div style={{ fontSize: 12.5 }}>Chaîne comptable<ChaineBadge chaine="comptable" />
                {d.comptable.provisoires && d.comptable.provisoires.length > 0 && <b style={{ color: FT.orange, marginLeft: 8 }}>PROVISOIRE : {d.comptable.provisoires.join(", ")} non envoyé(s)</b>}
                {d.comptable.sites_incomplets ? <span style={{ color: FT.textSub }}> · {d.comptable.sites_incomplets} site(s) incomplet(s) : totaux n.d.</span> : null}
              </div>
              <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
                {tuile("Stock au début (figé)", fr(d.comptable.totaux.stock_debut_l ?? null))}
                {tuile("Livraisons", fr(d.comptable.totaux.livraisons_l ?? null))}
                {tuile("Pertes qualifiées", fr(d.comptable.totaux.pertes_l == null || d.comptable.totaux.pertes_regularisees_l == null ? null : d.comptable.totaux.pertes_l + d.comptable.totaux.pertes_regularisees_l))}
                {tuile("Conso déclarée", fr(d.comptable.totaux.conso_declaree_l ?? null), `dont régularisations ${fr(d.comptable.totaux.regularisation_cloture_l ?? null)}`)}
                {tuile("Stock à la fin", fr(d.comptable.totaux.stock_fin_l ?? null))}
              </div>
            </>
          ) : <div style={{ fontSize: 12.5, color: FT.textSub }}>Aucun mois de la sélection dans la chaîne comptable.</div>}
          {d.terrain && (
            <div style={{ fontSize: 12.5 }}>Chaîne terrain<ChaineBadge chaine="terrain" /> : {d.terrain.total.toLocaleString("fr-FR")} bilan(s) mesuré(s) touchent la période —
              {" "}{d.terrain.compteurs.certifies} certifié(s), {d.terrain.compteurs.a_qualifier} à qualifier, {d.terrain.compteurs.ouverts} ouvert(s) ·
              {" "}variations certifiées {fr(d.terrain.variations_certifiees_l)} · écarts non expliqués {fr(d.terrain.ecarts_non_expliques_l)}.</div>
          )}
        </>
      )}
      {d.type === "ANALYSE" && (
        <>
          {d.compteurs && (
            <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
              {commun && tuile("Périmètre de la période", `${nb(commun.sites)} sites`, `dont ${nb(commun.calcules)} calculés, comme dans les autres vues${commun.hors_chaine?.sites ? ` ; à part, ${nb(commun.hors_chaine.sites)} sans suivi de stock` : ""}`)}
              {tuile("Bilans d'analyse", d.compteurs.analyses.toLocaleString("fr-FR"), `dont ${(d.compteurs.estimes ?? 0).toLocaleString("fr-FR")} estimés, sans relevé de fin`)}
              {commun ? tuile("Non calculés", nb(commun.sites - commun.calcules), commun.exclus.map((x) => `${nb(x.sites)} : ${x.motif}`).join(" · ") || undefined)
                : tuile("Non calculables", d.compteurs.non_calculables.toLocaleString("fr-FR"), Object.entries(d.compteurs.motifs ?? {}).map(([m, n]) => `${n} : ${m}`).join(" · ") || undefined)}
              {tuile("Sans cuve", d.compteurs.sans_cuve.toLocaleString("fr-FR"), `tous les sites sans cuve du parc${dejaNonCalcules ? `, dont ${nb(dejaNonCalcules)} déjà dans les non calculés` : ""}`)}
              {d.totaux && tuile("Conso de la période", fr(d.totaux.conso_l ?? null), `mesurée ${fr(d.totaux.conso_mesuree_l ?? null)} · estimée ${fr(d.totaux.conso_estimee_l ?? null)}`)}
              {d.totaux && tuile("Conso théorique", fr(d.totaux.conso_theorique_l ?? null))}
            </div>
          )}
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr><th style={th}>Site</th><th style={th}>Début</th><th style={th}>Fin</th><th style={{ ...th, textAlign: "right" }}>Entrées</th>
                <th style={{ ...th, textAlign: "right" }}>Conso (analyse)</th><th style={{ ...th, textAlign: "right" }}>Théorique</th>
                <th style={{ ...th, textAlign: "right" }}>Écart (théorique − conso)</th><th style={th} /></tr></thead>
              <tbody>
                {(d.lignes ?? []).map((x) => (
                  <Fragment key={x.site_id}>
                  <tr>
                    <td style={td}><b>{x.site_id}</b><div style={{ fontSize: 11.5, color: FT.textSub }}>{x.site_name}</div></td>
                    {x.debut && x.fin ? (
                      <>
                        <td style={td} title={x.debut.phrase}>{fr(x.debut.stock_l)}<div style={{ fontSize: 11, color: FT.textSub }}>{x.debut.libelle} · {x.debut.borne}{confiance(x.debut.confiance)}</div></td>
                        <td style={td} title={x.fin.phrase}>{fr(x.fin.stock_l)}<div style={{ fontSize: 11, color: FT.textSub }}>{x.fin.libelle}{confiance(x.fin.confiance)}</div></td>
                        <td style={num}>{fr(x.entrees_l ?? null)}</td>
                        <td style={x.conso_l == null ? td : num}>{x.conso_l == null ? <><b>NON CALCULABLE</b><div style={{ fontSize: 11, color: FT.textSub }}>{x.motif ?? "motif n.d."}</div></> : fr(x.conso_l)}</td>
                        <td style={num}>{fr(x.conso_theorique_l ?? null)}</td>
                        <td style={num}>{x.mesurable ? signe(x.ecart_l == null ? null : -x.ecart_l) : x.conso_l == null ? "n.d." : x.conso_estimee ? "n.d. — borne estimée" : "non mesurable"}<div style={{ fontSize: 11, color: x.ecart_libelle === "hors seuil" ? FT.red : FT.textSub }}>{x.mesurable ? x.ecart_libelle : x.conso_estimee ? (x.cuve_vide ? "conso limitée au stock disponible (cuve vide probable)" : "conso estimée") : ""}</div></td>
                        <td style={td}><button type="button" aria-expanded={site === x.site_id} onClick={() => setSite(site === x.site_id ? null : x.site_id)} style={petit()}>{site === x.site_id ? "Fermer" : "Mouvements"}</button></td>
                      </>
                    ) : <td style={{ ...td, color: FT.textSub }} colSpan={7}>{x.libelle ?? x.statut} : {x.motif ?? "n.d."}</td>}
                  </tr>
                  {site === x.site_id && <tr><td colSpan={8} style={{ ...td, background: FT.cardAlt }}>
                    {[...(x.alertes ?? []), ...(x.reserves ?? [])].map((a) => <div key={a} style={{ color: FT.orange }}>{a}</div>)}
                    <Mouvements lignes={x.mouvements} />
                  </td></tr>}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          {(d.total ?? 0) > (d.limite ?? 50) && (
            <div style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12.5 }}>
              <button type="button" disabled={page <= 1 || q.isFetching} onClick={() => setPage(page - 1)}>Précédent</button>
              <span>Page {page} / {Math.ceil((d.total ?? 0) / (d.limite ?? 50))}</span>
              <button type="button" disabled={page * (d.limite ?? 50) >= (d.total ?? 0) || q.isFetching} onClick={() => setPage(page + 1)}>Suivant</button>
              {q.isFetching && <span style={{ color: FT.textSub }}>chargement…</span>}
            </div>
          )}
        </>
      )}
    </section>
  );
}
