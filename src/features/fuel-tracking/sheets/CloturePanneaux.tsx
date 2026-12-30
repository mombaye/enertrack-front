// Corrections de la clôture de décembre (demande du Fuel Manager du 28/12/2026) : vols et écarts d'inventaire déclarés dans ENOC
// (P1-8, P1-15), novembre clôturé / « Calcul EnerTrack (test) » (P1-1), détail par site avec départ et mouvements (P1-12, P1-13).
// Aucun calcul ici : tout vient de l'API ; une valeur absente s'affiche « n.d. ».
import { Fragment, useState, type CSSProperties, type ReactNode } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { decideStockMovement, getCalculTest, getChaineSites, getDeclarationsCloture, type ChaineLigne, type ChaineMouvement, type FiltreSites, type NatureDeclaration } from "@/services/fuelTracking";
import { FT } from "../theme";
import { card, fr } from "./SuivisConsoVues";

export const th: CSSProperties = { textAlign: "left", fontSize: 11, fontWeight: 800, color: FT.textSub, textTransform: "uppercase", padding: "6px 8px", borderBottom: `1px solid ${FT.border}`, whiteSpace: "nowrap" };
export const thR: CSSProperties = { ...th, textAlign: "right" };
export const td: CSSProperties = { fontSize: 12.5, padding: "6px 8px", borderBottom: `1px solid ${FT.border}`, color: FT.text, verticalAlign: "top" };
export const num: CSSProperties = { ...td, textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };
export const petit = (plein = false, actif = true): CSSProperties => ({ fontSize: 12, fontWeight: 700, padding: "4px 10px", borderRadius: 8,
  border: plein ? "none" : `1px solid ${FT.border}`, background: plein ? FT.navy : FT.card, color: plein ? "#fff" : FT.text,
  cursor: actif ? "pointer" : "not-allowed", opacity: actif ? 1 : 0.55 });
export const champ: CSSProperties = { fontSize: 12.5, padding: "5px 8px", borderRadius: 8, border: `1px solid ${FT.border}`, background: FT.card, color: FT.text };
export const jj = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "n.d.");
const signe = (v: number | null | undefined) => (v == null ? "n.d." : `${v > 0 ? "+" : v < 0 ? "−" : ""}${fr(Math.abs(v))}`);
const nb = (n: number) => n.toLocaleString("fr-FR");
const erreurDe = (e: unknown) => (e as { response?: { data?: { detail?: string } } }).response?.data?.detail ?? "Erreur serveur.";
/** Conso d'un mois sans relevé de fin : estimée, en tout ou en partie quand un relevé a fermé un bilan pendant le mois. */
const consoEstimee = (x: ChaineLigne) => (x.conso_declaree_l == null || x.statut_stock !== "ESTIME_PROJETE" ? null : x.passage?.bilans?.length ? "estimée en partie" : "estimée");
const NATURE: Record<string, string> = { LIVRAISON: "Livraison", RAJOUT: "Ponction ajout", RETRAIT: "Ponction retrait", VOL: "Vol", VIDANGE: "Vidange", ECART_INVENTAIRE: "Écart d'inventaire" };

export function Tuile({ l, v, sub, ton = FT.navy }: { l: string; v: string; sub?: ReactNode; ton?: string }) {
  return (
    <div style={{ border: `1px solid ${FT.border}`, borderRadius: 10, padding: "8px 10px" }}>
      <div style={{ fontSize: 10.5, fontWeight: 800, color: FT.textSub, textTransform: "uppercase" }}>{l}</div>
      <div style={{ fontSize: 17, fontWeight: 800, color: ton, fontVariantNumeric: "tabular-nums" }}>{v}</div>
      {sub && <div style={{ fontSize: 11.5, color: FT.textSub }}>{sub}</div>}
    </div>
  );
}

export function Pages({ page, total, limite, onPage, charge }: { page: number; total: number; limite: number; onPage: (n: number) => void; charge?: boolean }) {
  const n = Math.max(1, Math.ceil(total / limite));
  if (n <= 1) return null;
  return (
    <nav aria-label="Pagination" style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12.5, color: FT.textMid }}>
      <button type="button" disabled={page <= 1 || charge} onClick={() => onPage(page - 1)} style={petit(false, page > 1)}>Précédent</button>
      <span>Page {page} / {n}</span>
      <button type="button" disabled={page >= n || charge} onClick={() => onPage(page + 1)} style={petit(false, page < n)}>Suivant</button>
      {charge && <span>chargement…</span>}
    </nav>
  );
}

/** Entrées et sorties d'un site, chacune avec son numéro de demande ENOC, sa date réelle, son signe et son statut. */
export function Mouvements({ lignes }: { lignes: ChaineMouvement[] | undefined }) {
  if (!lignes?.length) return <div style={{ fontSize: 12.5, color: FT.textSub }}>Aucun mouvement ENOC sur la période.</div>;
  return (
    <table aria-label="Mouvements ENOC" style={{ width: "100%", borderCollapse: "collapse" }}>
      <thead><tr><th style={th}>N° de demande</th><th style={th}>Date réelle</th><th style={th}>Type</th><th style={thR}>Litres</th><th style={th}>Statut</th></tr></thead>
      <tbody>
        {lignes.map((m, k) => (
          <tr key={`${m.ref}-${k}`}>
            <td style={{ ...td, fontWeight: 700 }}>{m.ref ?? <span style={{ color: FT.red }}>sans numéro</span>}</td><td style={td}>{jj(m.jour)}</td>
            <td style={td}>{NATURE[m.nature] ?? m.nature}</td><td style={{ ...num, color: m.litres < 0 ? FT.red : FT.text }}>{signe(m.litres)}</td>
            <td style={{ ...td, color: m.statut === "confirmé" ? FT.textMid : FT.orange }}>{m.statut}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Vols, vidanges et écarts d'inventaire du mois : trois natures jamais mélangées, « saisi par » et « validé par » séparés.
 *  Seul circuit de validation (A3) : vue Direction et onglet « À qualifier » affichent ce panneau ; `site` = un seul site. */
export function DeclarationsCloturePanel({ mois, site }: { mois: string; site?: string }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["fuel-declarations-cloture", mois], queryFn: () => getDeclarationsCloture(mois), staleTime: 30_000, retry: false });
  const [nature, setNature] = useState<NatureDeclaration | null>(null);
  const [aConfirmer, setAConfirmer] = useState<{ id: number; d: "valider" | "rejeter" } | null>(null);
  const [motif, setMotif] = useState<Record<number, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: ({ id, d }: { id: number; d: "valider" | "rejeter" }) => decideStockMovement(id, d, motif[id] ?? ""),
    onSettled: () => setAConfirmer(null),
    onSuccess: () => { setErr(null); for (const k of ["fuel-declarations-cloture", "fuel-chaine", "fuel-chaine-sites", "consommations"]) void qc.invalidateQueries({ queryKey: [k] }); },
    onError: (e) => setErr(erreurDe(e)),
  });
  if (q.isLoading) return <div style={{ fontSize: 12.5, color: FT.textSub }}>Vols et écarts d'inventaire : chargement…</div>;
  if (q.isError || !q.data) return <div style={{ fontSize: 12.5, color: FT.red }}>Vols et écarts d'inventaire indisponibles.</div>;
  const d = q.data;
  const tuiles = d.natures ? d.natures.map((n) => ({ cle: n.nature, ...n })) : d.familles.map((f) => ({ cle: f.famille as NatureDeclaration, ...f }));
  const cleDe = (x: (typeof d.lignes)[number]): NatureDeclaration => (d.natures ? x.cle_nature ?? x.famille : x.famille);
  const choisie = nature ?? tuiles.find((t) => t.declarations > 0)?.cle ?? tuiles[0]?.cle;
  const lignes = d.lignes.filter((x) => (site ? x.site_id === site : cleDe(x) === choisie));
  // Mode transition : le valideur confirme en son nom, enregistré avec la décision
  const decider = (id: number, quoi: "valider" | "rejeter") => (d.mode === "transition" ? setAConfirmer({ id, d: quoi }) : m.mutate({ id, d: quoi }));
  return (
    <section aria-label="Vols et écarts d'inventaire" style={{ display: "grid", gap: 8 }}>
      <div style={{ fontSize: 12, fontWeight: 800, color: FT.textSub, textTransform: "uppercase" }}>Vols, vidanges et écarts d'inventaire déclarés dans ENOC{site ? ` · ${site}` : ""}</div>
      {!site && <>
      <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))" }}>
        {tuiles.map((f) => (
          <button key={f.cle} type="button" aria-pressed={choisie === f.cle} onClick={() => setNature(f.cle)}
            style={{ textAlign: "left", cursor: "pointer", padding: "10px 12px", borderRadius: 10, background: choisie === f.cle ? FT.blueL : FT.card,
              border: `1px solid ${choisie === f.cle ? FT.blue : FT.border}` }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, color: FT.textSub, textTransform: "uppercase" }}>{f.libelle}</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: FT.navy, fontVariantNumeric: "tabular-nums" }}>{f.declarations ? fr(f.litres) : "aucune déclaration"}</div>
            <div style={{ fontSize: 11.5, color: FT.textMid }}>{nb(f.declarations)} déclaration(s), {nb(f.sites)} site(s){f.cle !== "ECART" ? ` · validés ${fr(f.valides_l)}` : ""}</div>
          </button>
        ))}
      </div>
      {d.familles.filter((f) => f.cloture_excel_l != null).map((f) => (
        <div key={f.famille} style={{ fontSize: 12.5, color: FT.textMid }}>{f.libelle} : <b style={{ color: FT.text }}>{fr(f.litres)}</b> sur {nb(f.declarations)} déclaration(s) ·{" "}
          <span style={{ color: Math.abs(f.ecart_l ?? 0) > 0.5 ? FT.orange : FT.green, fontWeight: 700 }}>clôture Excel {fr(f.cloture_excel_l)}, {Math.abs(f.ecart_l ?? 0) > 0.5 ? `écart ${signe(f.ecart_l)} absent d'ENOC` : "égal à ENOC"}</span></div>))}
      </>}
      {!d.peut_valider && lignes.some((x) => x.decidable) && <div role="note" style={{ fontSize: 12.5, color: FT.textMid }}>Valider ou rejeter : réservé au Fuel Manager ou à l'Energy Desk Manager local.</div>}
      <div style={{ fontSize: 12, color: FT.textSub }}>{d.note}</div>
      {!lignes.length ? <div style={{ fontSize: 12.5, color: FT.textSub }}>Aucune déclaration {site ? "ENOC pour ce site ce mois-ci" : "pour ce mois"}.</div> : (
        <div style={{ overflow: "auto", maxHeight: 360 }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr><th style={th}>N°</th><th style={th}>Site</th><th style={th}>Nature</th><th style={thR}>Litres</th><th style={th}>Détecté le</th>
              <th style={th}>Saisi par</th><th style={th}>Validé par</th><th style={th}>Statut</th><th style={th}>Décision</th></tr></thead>
            <tbody>
              {lignes.map((x) => {
                const ok = !m.isPending && !!(motif[x.id] ?? "").trim();
                return (
                  <tr key={x.id}>
                    <td style={{ ...td, fontWeight: 700, whiteSpace: "nowrap" }} title={x.fichier ?? undefined}>{x.code}</td>
                    <td style={td}><b>{x.site_id}</b><div style={{ fontSize: 11.5, color: FT.textSub }}>{x.site_name ?? ""}</div></td>
                    <td style={td}>{x.nature}{x.doublon && <div style={{ fontSize: 11.5, color: FT.orange }}>doublon, non compté</div>}</td>
                    <td style={num}>{fr(x.litres)}</td><td style={td}>{jj(x.detecte_le)}</td><td style={td}>{x.saisi_par ?? "n.d."}</td>
                    <td style={td}>{x.valide_par ?? <span style={{ color: FT.textSub }}>—</span>}{x.decide_le && <div style={{ fontSize: 11.5, color: FT.textSub }}>{jj(x.decide_le)}</div>}</td>
                    <td style={td}>{x.statut_libelle}{x.motif && <div style={{ fontSize: 11.5, color: FT.textSub }}>{x.motif}</div>}</td>
                    <td style={td}>{!x.decidable || !d.peut_valider ? <span style={{ color: FT.textSub }}>—</span> : aConfirmer?.id === x.id ? (
                      <div role="group" aria-label={`Confirmation ${x.code}`} style={{ display: "grid", gap: 6, minWidth: 200 }}>
                        <span>{aConfirmer.d === "valider" ? "Valider" : "Rejeter"} {fr(x.litres)} au nom de <b>{d.valideur ?? "n.d."}</b> ? Ce nom est enregistré avec la décision.</span>
                        <span style={{ display: "flex", gap: 4 }}>
                          <button type="button" disabled={m.isPending} onClick={() => m.mutate(aConfirmer)} style={petit(true, !m.isPending)}>Confirmer</button>
                          <button type="button" disabled={m.isPending} onClick={() => setAConfirmer(null)} style={petit(false, !m.isPending)}>Annuler</button>
                        </span>
                      </div>
                    ) : (
                      <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                        <input aria-label={`Motif ${x.code}`} placeholder="Motif (obligatoire)" value={motif[x.id] ?? ""} onChange={(e) => setMotif({ ...motif, [x.id]: e.target.value })}
                          style={{ ...champ, fontSize: 12, padding: "3px 6px", minWidth: 140 }} />
                        <button type="button" disabled={!ok} onClick={() => decider(x.id, "valider")} style={petit(true, ok)}>Valider</button>
                        <button type="button" disabled={!ok} onClick={() => decider(x.id, "rejeter")} style={petit(false, ok)}>Rejeter</button>
                      </div>
                    )}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {err && <div role="alert" style={{ fontSize: 12, color: FT.red }}>{err}</div>}
    </section>
  );
}

/** Mois de démarrage : la clôture importée, verrouillée, et le recalcul d'EnerTrack à part, avec l'écart site par site. */
export function MoisCloturePanel({ mois }: { mois: string }) {
  const [page, setPage] = useState(1);
  const [ouvert, setOuvert] = useState(false);
  const q = useQuery({ queryKey: ["fuel-calcul-test", page], queryFn: () => getCalculTest(page), staleTime: 5 * 60_000, retry: false, placeholderData: keepPreviousData, enabled: ouvert });
  const d = q.data, r = d?.resume;
  return (
    <section aria-label="Mois clôturé" style={{ ...card, display: "grid", gap: 14 }}>
      <div>
        <div style={{ fontSize: 14, fontWeight: 800 }}>Mois clôturé, chiffres verrouillés</div>
        <div style={{ fontSize: 12, color: FT.textSub, marginTop: 2 }}>Les lignes Finance de ce mois sont celles de la clôture Excel reçue par la Finance. Elles ne bougent plus, même si une donnée ENOC arrive en retard.</div>
      </div>
      <DeclarationsCloturePanel mois={mois} />
      <div style={{ display: "grid", gap: 8 }}>
        <button type="button" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)} style={{ ...petit(), justifySelf: "start" }}>{ouvert ? "Masquer" : "Voir"} le calcul EnerTrack (test), site par site</button>
        {ouvert && q.isLoading && <div style={{ fontSize: 12.5, color: FT.textSub }}>Calcul en cours, il peut prendre une minute la première fois…</div>}
        {ouvert && q.isError && <div role="alert" style={{ fontSize: 12.5, color: FT.red }}>Calcul de test indisponible.</div>}
        {ouvert && d && (
          <>
            <div role="note" style={{ fontSize: 12.5, background: FT.orangeL, padding: 8, borderRadius: 8, color: FT.textMid }}><b>Calcul EnerTrack (test).</b> {d.note ?? d.detail}</div>
            {r && <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
              {([["Conso", r.conso], ["Stock au dernier jour", r.stock]] as const).map(([l, x]) => (
                <Tuile key={l} l={`${l} : ${nb(x.sites)} sites comparables`} v={`${fr(x.calcul_l)} / ${fr(x.cloture_l)}`} sub={`calcul test / clôture · ${nb(x.dans_seuil)} site(s) dans max(50 L ; 5 %)`} />))}
            </div>}
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead><tr><th style={th}>Site</th><th style={thR}>Conso clôturée</th><th style={thR}>Conso test</th><th style={thR}>Écart</th>
                  <th style={thR}>Stock clôturé</th><th style={thR}>Stock test</th><th style={thR}>Écart</th><th style={th}>Motif si n.d.</th></tr></thead>
                <tbody>{d.lignes.map((x) => (
                  <tr key={x.site_id}>
                    <td style={td}><b>{x.site_id}</b><div style={{ fontSize: 11.5, color: FT.textSub }}>{x.site_name}</div></td>
                    <td style={num}>{fr(x.conso_cloture_l)}</td><td style={num}>{fr(x.conso_calcul_l)}</td><td style={{ ...num, fontWeight: 700 }}>{signe(x.ecart_conso_l)}</td>
                    <td style={num}>{fr(x.stock_cloture_l)}</td><td style={num}>{fr(x.stock_calcul_l)}</td><td style={{ ...num, fontWeight: 700 }}>{signe(x.ecart_stock_l)}</td>
                    <td style={{ ...td, fontSize: 11.5, color: FT.textMid }}>{x.motif ?? "—"}</td>
                  </tr>))}</tbody>
              </table>
            </div>
            <Pages page={page} total={d.total} limite={d.limite} onPage={setPage} charge={q.isFetching} />
          </>
        )}
      </div>
    </section>
  );
}

const FILTRES: Array<[FiltreSites, string]> = [["", "Tous"], ["mouvements", "Avec mouvements retenus"], ["hors_ge", "Livrés sans GE ni cuve"], ["depart", "Écart au départ"], ["alertes", "Alertes"],
  ["non_confirmees", "Livraison non confirmée"], ["non_calculables", "Conso non calculable"]];

/** Détail par site du mois : bilan, départ de la chaîne (CE, CK, CM) et chaque mouvement avec sa demande ENOC. */
export function DetailSitesPanel({ mois }: { mois: string }) {
  const [ouvert, setOuvert] = useState(false);
  const [filtre, setFiltre] = useState<FiltreSites>("");
  const [saisie, setSaisie] = useState("");
  const [txt, setTxt] = useState("");
  const [page, setPage] = useState(1);
  const [site, setSite] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["fuel-chaine-sites", mois, filtre, txt, page], queryFn: () => getChaineSites(mois, { filtre, q: txt, page }), enabled: ouvert,
    staleTime: 30_000, retry: false, placeholderData: keepPreviousData });
  const d = q.data;
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <button type="button" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)} style={{ ...petit(), justifySelf: "start" }}>{ouvert ? "Masquer" : "Voir"} le détail par site (départ, mouvements ENOC)</button>
      {ouvert && (
        <>
          <form onSubmit={(e) => { e.preventDefault(); setTxt(saisie.trim()); setPage(1); }} style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
            {FILTRES.map(([k, l]) => (
              <button key={k} type="button" aria-pressed={filtre === k} onClick={() => { setFiltre(k); setPage(1); }} style={petit(filtre === k)}>
                {l}{k && d?.filtres ? ` · ${nb(d.filtres[k] ?? 0)}` : ""}</button>))}
            <input aria-label="Rechercher un site du mois" placeholder="Site (ID ou nom)" value={saisie} onChange={(e) => setSaisie(e.target.value)} style={{ ...champ, marginLeft: "auto" }} />
            <button type="submit" style={petit()}>Rechercher</button>
          </form>
          {q.isLoading && <div style={{ fontSize: 12.5, color: FT.textSub }}>Chargement…</div>}
          {q.isError && <div role="alert" style={{ fontSize: 12.5, color: FT.red }}>Détail par site indisponible.</div>}
          {d && (!d.lignes?.length ? <div style={{ fontSize: 12.5, color: FT.textSub }}>Aucun site.</div> : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead><tr><th style={th}>Site</th><th style={thR}>Stock au 1er</th><th style={thR}>Livraisons</th><th style={thR}>Ponctions</th><th style={thR}>Pertes</th>
                  <th style={thR}>Conso déclarée</th><th style={thR}>Stock fin</th><th style={th}>Statut du stock</th><th style={th} /></tr></thead>
                <tbody>{d.lignes.map((x) => {
                  const o = site === x.site_id, s = x.demarrage;
                  return (
                    <Fragment key={x.site_id}>
                      <tr>
                        <td style={td}><b>{x.site_id}</b><div style={{ fontSize: 11.5, color: FT.textSub }}>{x.site_name}</div></td>
                        <td style={num}>{fr(x.stock_debut_l)}</td><td style={num}>{fr(x.livraisons_l)}{x.livraison_non_confirmee && <div style={{ fontSize: 11, color: FT.orange }}>non confirmée</div>}</td>
                        <td style={num}>{signe(x.rajouts_retraits_l)}</td><td style={num}>{fr(x.pertes_l)}</td><td style={num}>{fr(x.conso_declaree_l)}{consoEstimee(x) && <div style={{ fontSize: 11, color: FT.orange }}>{consoEstimee(x)}</div>}</td><td style={num}>{fr(x.stock_fin_l)}</td>
                        <td style={td}>{x.libelle_statut}{x.confiance && <div style={{ fontSize: 11.5, color: FT.textSub }}>confiance {x.confiance.toLowerCase().replace("_", " ")}</div>}</td>
                        <td style={td}><button type="button" aria-expanded={o} onClick={() => setSite(o ? null : x.site_id)} style={petit()}>{o ? "Fermer" : "Détail"}</button></td>
                      </tr>
                      {o && <tr><td colSpan={9} style={{ ...td, background: FT.cardAlt }}>
                        <div style={{ display: "grid", gap: 8 }}>
                          {s && <div style={{ fontSize: 12.5 }}><b>Départ de la chaîne :</b> relevé du {jj(s.ce)}, {fr(s.ck_l)}{s.ck_estimee ? " (stock estimé, « à fiabiliser »)" : ""} · stock envoyé à la Finance {fr(s.cm_l)} ·
                            {" "}écart entre les deux chaînes <b>{signe(s.ecart_chaines_l)}</b></div>}
                          {(x.alertes ?? []).map((a) => <div key={a} style={{ fontSize: 12.5, color: FT.orange }}>{a}</div>)}
                          {x.phrase && <div style={{ fontSize: 12.5, color: FT.textMid }}>{x.phrase}</div>}
                          <Mouvements lignes={x.mouvements} />
                        </div>
                      </td></tr>}
                    </Fragment>
                  );
                })}</tbody>
              </table>
            </div>))}
          {d && <Pages page={page} total={d.total} limite={d.limite} onPage={setPage} charge={q.isFetching} />}
        </>
      )}
    </div>
  );
}
