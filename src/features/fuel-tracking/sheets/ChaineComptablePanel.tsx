// Addendum v1.2.1 (24/12/2026) : chaîne comptable du mois (ce qui part à la Finance) et certification unique sur les bilans
// terrain. Placé dans la vue Direction, à côté du calendrier de clôture. Aucun calcul ici : chiffres, contrôles et actions
// possibles viennent de l'API ; une valeur absente s'affiche « n.d. ».
import { useState, type CSSProperties } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { commenterRegularisation, comparerClotureExcel, deciderBilanTerrain, telechargerComparaison, getBilansTerrain, getChaineComptable, getEtatRelances, recalculerChaineComptable, telechargerRelance,
  type EtatRelance, type BilanTerrain, type ChaineControle, type ChaineLigne, type ComparaisonCloture, type EtapeRelance, type VueEnsembleData } from "@/services/fuelTracking";
import { FT } from "../theme";
import { card, fr, signe } from "./SuivisConsoVues";
import { DeclarationsCloturePanel, DetailSitesPanel } from "./CloturePanneaux";

const th: CSSProperties = { textAlign: "left", fontSize: 11, fontWeight: 800, color: FT.textSub, textTransform: "uppercase", padding: "6px 8px", borderBottom: `1px solid ${FT.border}`, whiteSpace: "nowrap" };
const td: CSSProperties = { fontSize: 12.5, padding: "6px 8px", borderBottom: `1px solid ${FT.border}`, color: FT.text, verticalAlign: "top" };
const num: CSSProperties = { ...td, textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };
const petit = (plein = false, actif = true): CSSProperties => ({ fontSize: 12, fontWeight: 700, padding: "4px 10px", borderRadius: 8,
  border: plein ? "none" : `1px solid ${FT.border}`, background: plein ? FT.navy : FT.card, color: plein ? "#fff" : FT.text,
  cursor: actif ? "pointer" : "not-allowed", opacity: actif ? 1 : 0.55 });
const erreurDe = (e: unknown) => (e as { response?: { data?: { detail?: string } } }).response?.data?.detail ?? "Erreur serveur.";

const ACTIONS: Record<string, string> = { QUALIFIER: "Qualifier l'écart", CERTIFIER_RESERVE: "Certifier avec réserve", REFUSER: "Refuser",
  CONTESTER: "Contester", ANNULER: "Annuler la décision" };
const NATURES: Array<[string, string]> = [["VOL", "Vol"], ["VIDANGE", "Vidange"], ["FUITE", "Fuite"], ["ERREUR_RELEVE", "Erreur de relevé"]];

function Controle({ label, c, detail }: { label: string; c: ChaineControle; detail: string }) {
  const ok = c.ok !== false;
  return (
    <div style={{ display: "flex", gap: 8, alignItems: "baseline", fontSize: 12.5 }}>
      <span aria-label={ok ? "contrôle respecté" : "contrôle non respecté"} style={{ padding: "1px 8px", borderRadius: 999, fontWeight: 800, fontSize: 11.5,
        background: ok ? FT.greenL : FT.redL, color: ok ? FT.green : FT.red }}>{ok ? "OK" : "KO"}</span>
      <span style={{ fontWeight: 700 }}>{label}</span><span style={{ color: FT.textSub }}>{detail}</span>
    </div>
  );
}

const listeSites = (c: ChaineControle) => (c.nb ? `${c.nb.toLocaleString("fr-FR")} site(s) : ${(c.sites ?? []).slice(0, 12).join(", ")}${c.nb > 12 ? "…" : ""}` : "aucun site");

/** A1 : ce que la conso déclarée contient en plus du mesuré et de l'estimé ; sans cette part, les trois chiffres ne s'additionnent pas. */
const regulCumul = (c: { declare_l?: number; mesure_l?: number; estime_l?: number }) => (c.declare_l == null || c.mesure_l == null || c.estime_l == null ? null : c.declare_l - c.mesure_l - c.estime_l);

/** `perimetre` : périmètre commun de la période (vue d'ensemble), pour afficher le même total de sites que les autres vues. */
export function ChaineComptablePanel({ mois, perimetre }: { mois: string | null; perimetre?: VueEnsembleData["perimetre"] }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["fuel-chaine", mois], queryFn: () => getChaineComptable(mois as string), enabled: !!mois, staleTime: 30_000, retry: false });
  const [msg, setMsg] = useState<string | null>(null);
  const recalc = useMutation({
    mutationFn: () => recalculerChaineComptable(mois as string),
    onSuccess: () => { setMsg("Calcul du mois mis à jour."); void qc.invalidateQueries({ queryKey: ["fuel-bilans-terrain", mois] }); },
    onError: (e) => setMsg(erreurDe(e)),
    // réussi ou refusé : les motifs de blocage de l'envoi peuvent avoir changé
    onSettled: () => { void qc.invalidateQueries({ queryKey: ["fuel-chaine", mois] }); void qc.invalidateQueries({ queryKey: ["fuel-cloture", mois] }); },
  });
  if (!mois) return null;
  const d = q.data;
  // Mois hors chaîne (avant le démarrage S5) : rien à afficher, l'ancien fonctionnement reste.
  if (q.isSuccess && d && (!d.premier_mois || mois < d.premier_mois)) return null;
  if (q.isLoading) return <div style={card}><div style={{ fontSize: 12.5, color: FT.textSub }}>Chaîne comptable : chargement…</div></div>;
  if (q.isError || !d) return <div style={card}><div style={{ fontSize: 12.5, color: FT.red }}>Chaîne comptable indisponible (erreur serveur).</div></div>;
  const t = d.totaux, k = d.controles, nc = d.non_calculables, rg = d.regularisations;
  const entier = (n: number | undefined) => (n ?? 0).toLocaleString("fr-FR");
  // C3 : mêmes postes, même ordre et même périmètre que le bilan matière (Analyste) et l'export Finance
  const postes: Array<[string, number | null, string?]> = d.bilan
    ? [...d.bilan.lignes.map((l): [string, number | null, string?] => [l.libelle, l.valeur, l.signe]), ["Conso déclarée", d.bilan.conso_declaree_l, "="], ["Écart résiduel (CHECK)", d.bilan.check_l]]
    : [["Stock au 1er (figé)", t.stock_debut_l], ["Livraisons", t.livraisons_l], ["Pertes qualifiées", t.pertes_l + t.pertes_regularisees_l],
      ["Régularisation N−1", t.regularisation_cloture_l], ["Régul. livraisons", t.regularisation_livraisons_l ?? null], ["Écart d'inventaire", t.ecart_inventaire_l ?? null],
      ["Conso déclarée", t.conso_declaree_l], ["Stock au dernier jour", t.stock_fin_l]];
  const vide = d.sites === 0;
  // Un seul total de sites sur tous les écrans ; avec un filtre, le périmètre de l'écran est plus petit que la chaîne : on garde alors celui de la chaîne
  const sitesBilan = d.certification.sites;
  const commun = perimetre && perimetre.sites >= sitesBilan ? perimetre.sites : null;
  return (
    <section aria-label="Chaîne comptable du mois" style={{ ...card, display: "grid", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "flex-start" }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 800 }}>Chaîne comptable — ce qui part à la Finance</div>
          <div style={{ fontSize: 12, color: FT.textSub, marginTop: 2 }}>
            Stock au 1er = stock figé du mois précédent ; flux à leur date réelle ; conso déclarée = stock au 1er + entrées − pertes − stock au dernier jour.
            {d.gele ? " Mois envoyé : lignes figées." : " Calcul provisoire, refait chaque nuit."}
          </div>
          {!d.gele && (d.sources_non_lues?.length ?? 0) > 0 && (
            <div role="alert" style={{ fontSize: 12, fontWeight: 700, color: FT.red, marginTop: 4 }}>Source non lue au dernier calcul : {d.sources_non_lues!.join(" ; ")}. Les derniers chiffres complets sont gardés.</div>
          )}
        </div>
        {!d.gele && d.peut_recalculer && d.calculable && (
          <button type="button" disabled={recalc.isPending} onClick={() => { setMsg(null); recalc.mutate(); }} style={petit(false, !recalc.isPending)}>
            {recalc.isPending ? "Calcul…" : "Recalculer maintenant"}</button>
        )}
      </div>
      {!d.calculable && d.motif && <div role="note" style={{ fontSize: 12.5, color: FT.textMid, background: FT.orangeL, padding: 8, borderRadius: 8 }}>Calcul impossible : {d.motif}.</div>}
      {vide && d.calculable && <div style={{ fontSize: 12.5, color: FT.textSub }}>Pas encore de calcul enregistré pour ce mois.</div>}
      {!vide && (
        <>
          <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
            {postes.map(([l, v, signe]) => {
              const ko = l.includes("CHECK") && Math.abs(v ?? 0) > 1;
              return (
                <div key={l} style={{ border: `1px solid ${signe === "=" ? FT.navy : FT.border}`, borderRadius: 10, padding: "8px 10px" }}>
                  <div style={{ fontSize: 10.5, fontWeight: 800, color: FT.textSub, textTransform: "uppercase" }}>{signe ? `${signe} ` : ""}{l}</div>
                  <div style={{ fontSize: 17, fontWeight: 800, color: ko ? FT.red : FT.navy, fontVariantNumeric: "tabular-nums" }}>{fr(v)}</div>
                </div>);
            })}
          </div>
          <div style={{ fontSize: 12.5, color: FT.textMid, display: "grid", gap: 2 }}>
            {d.sites_calcules != null && <div>Bilan sur <b>{entier(d.sites_calcules)} site(s) calculé(s)</b>.
              {nc && (nc.stock_debut_l || nc.livraisons_l || nc.rajouts_retraits_l) ? <> À part, sites non calculables : {fr(nc.stock_debut_l)} de stock au 1er, {fr(nc.livraisons_l)} livrés, {fr(nc.rajouts_retraits_l)} de rajouts − retraits.</> : null}</div>}
            {rg && <div>Dans la conso déclarée, régularisation de la clôture précédente {fr(t.regularisation_cloture_l)} : transition (relevé après le 1er) {fr(rg.TRANSITION.litres)} sur {entier(rg.TRANSITION.sites)} site(s) ·
              relevé reporté (R6) {fr(rg.R6.litres)} sur {entier(rg.R6.sites)} site(s).</div>}
          </div>
          <div style={{ display: "grid", gap: 4 }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: FT.textSub, textTransform: "uppercase" }}>Contrôles bloquants avant l'envoi</div>
            <Controle label="Bouclage de chaque ligne" c={k.bouclage_ligne} detail={`${k.bouclage_ligne.nb ?? 0} site(s) en écart`} />
            {k.bilan && <Controle label="Bouclage des totaux affichés" c={k.bilan} detail={`écart ${fr(k.bilan.ecart_l ?? null)}`} />}
            {k.negatifs && <Controle label="Aucun stock négatif, aucune conso déclarée négative" c={k.negatifs} detail={listeSites(k.negatifs)} />}
            {k.conso_nulle && <Controle label="Aucun taux projeté à 0 L/j sur un site qui a du carburant" c={k.conso_nulle} detail={listeSites(k.conso_nulle)} />}
            <Controle label="Continuité avec le stock figé" c={k.continuite} detail={`${k.continuite.nb ?? 0} site(s) en écart`} />
            <Controle label="Cumul depuis le démarrage" c={k.cumul}
              detail={`déclaré ${fr(k.cumul.declare_l ?? null)} = mesuré ${fr(k.cumul.mesure_l ?? null)} + estimé ${fr(k.cumul.estime_l ?? null)}${d.conso_estimee ? ` + régularisations ${fr(regulCumul(k.cumul))}` : ""}`} />
            <Controle label="Commentaires de régularisation (> 50 L)" c={k.commentaires_manquants} detail={`${k.commentaires_manquants.nb ?? 0} manquant(s)`} />
            <div style={{ fontSize: 12, color: FT.textSub }}>{(k.non_calculables.nb ?? 0).toLocaleString("fr-FR")} site(s) dont la conso n'est pas calculable, avec leur motif dans le détail par site{(d.releves_a_faire ?? 0) > 0 ? ` · ${entier(d.releves_a_faire)} relevé(s) à faire` : ""}{(d.sites_hors_ge?.sites ?? 0) > 0 ? ` · livraisons sur sites sans GE ni cuve, hors conso ESCO : ${fr(d.sites_hors_ge!.litres)} sur ${entier(d.sites_hors_ge!.sites)} site(s)${d.sites_hors_ge!.litres_avec_stock ? `, dont ${fr(d.sites_hors_ge!.litres_avec_stock)} déjà dans les livraisons (sites avec un stock figé)` : ""}` : ""}.</div>
          </div>
          <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
            <div style={{ background: FT.blueL, borderRadius: 10, padding: 10, fontSize: 12.5 }}>
              <b>Certification (compteur unique)</b> : {d.certification.sites_certifies.toLocaleString("fr-FR")} site(s) certifié(s) sur {(commun ?? sitesBilan).toLocaleString("fr-FR")}{commun ? `, dont ${sitesBilan.toLocaleString("fr-FR")} avec un bilan terrain ce mois-ci` : ""}.
              <div style={{ color: FT.textMid, marginTop: 4 }}>{(d.certification.statuts ? [...parStatut(d.certification), ...(sitesBilan > d.certification.sites ? [`sans bilan terrain sur le mois : ${(sitesBilan - d.certification.sites).toLocaleString("fr-FR")}`] : [])]
                : Object.entries(d.certification.bilans).map(([s, n]) => `${s.replace(/_/g, " ").toLowerCase()} : ${n}`)).join(" · ") || "aucun bilan"}</div>
            </div>
            <div style={{ background: FT.orangeL, borderRadius: 10, padding: 10, fontSize: 12.5 }}>
              <b>Estimé, non certifié</b> : {d.periodes_ouvertes.sites.toLocaleString("fr-FR")} site(s) en période ouverte, {fr(d.periodes_ouvertes.conso_estimee_non_certifiee_l)} de conso estimée depuis leur dernier relevé.
              {d.conso_estimee && <div style={{ marginTop: 4 }}>Conso estimée du mois : <b>{fr(d.conso_estimee.litres)}</b> sur {entier(d.conso_estimee.sites)} site(s), dont {fr(d.conso_estimee.dont_periode_ouverte_l)} en période ouverte.</div>}
              <div style={{ color: FT.textMid, marginTop: 4 }}>Non certifiable tant qu'aucun relevé réel ne ferme la période{d.periodes_ouvertes.alertes_45j ? ` · ${d.periodes_ouvertes.alertes_45j} au-delà de 45 jours` : ""}.</div>
            </div>
          </div>
          {(d.livraisons_non_confirmees?.sites ?? 0) > 0 && <div role="note" style={{ fontSize: 12.5, background: FT.orangeL, padding: 8, borderRadius: 8, color: FT.textMid }}>
            <b>Livraisons non confirmées :</b> {d.livraisons_non_confirmees!.demandes != null ? `${entier(d.livraisons_non_confirmees!.demandes)} demande(s), ` : ""}{fr(d.livraisons_non_confirmees!.litres)} sur {d.livraisons_non_confirmees!.sites.toLocaleString("fr-FR")} site(s){d.livraisons_non_confirmees!.net_l != null ? ` : ${fr(d.livraisons_non_confirmees!.livraisons_l ?? null)} de livraisons, ${fr(d.livraisons_non_confirmees!.rajouts_l ?? null)} de rajouts, ${fr(d.livraisons_non_confirmees!.retraits_l ?? null)} de retraits, soit ${fr(d.livraisons_non_confirmees!.net_l)} net` : ""}. Tickets validés depuis 15 jours au plus, pas encore clôturés dans ENOC ; un écart au réalisé sera régularisé le mois suivant.{d.livraisons_non_confirmees!.sans_quantite?.demandes ? ` À part, clôturées sans quantité réalisée : ${entier(d.livraisons_non_confirmees!.sans_quantite.demandes)} demande(s), ${fr(d.livraisons_non_confirmees!.sans_quantite.litres)}.` : ""}</div>}
          {d.demarrage && <div style={{ fontSize: 12.5, background: FT.cardAlt, padding: 8, borderRadius: 8, color: FT.textMid }}>
            <b>Départ de la chaîne :</b> écart entre le stock terrain et le stock comptable au 1er jour {fr(d.demarrage.ecart_chaines_l)}, sur {d.demarrage.sites_avec_ecart.toLocaleString("fr-FR")} site(s).
            {" "}{d.demarrage.ck_anciennes.toLocaleString("fr-FR")} relevé(s) de départ de plus de 15 jours · {d.demarrage.ck_estimees.toLocaleString("fr-FR")} stock(s) de départ estimé(s), à fiabiliser.</div>}
          <DetailSitesPanel mois={mois} />
          <DeclarationsCloturePanel mois={mois} />
          <Regularisations mois={mois} lignes={d.lignes ?? []} gele={d.gele} peut={d.peut_recalculer} />
          <BilansAValider mois={mois} gele={d.gele} />
          {d.periodes_ouvertes.sites > 0 && <PeriodesOuvertes mois={mois} />}
          <Relances mois={mois} />
          {d.peut_recalculer && <ComparaisonExcel mois={mois} />}
        </>
      )}
      {msg && <div role="status" style={{ fontSize: 12, color: FT.textMid }}>{msg}</div>}
    </section>
  );
}

/** Ce qui rend le commentaire obligatoire : chaque régularisation de plus de 50 L du site, avec son montant et sa raison. */
const SEUIL_COMMENTAIRE_L = 50;
const detailRegul = (x: ChaineLigne): Array<[string, number, string]> => {
  const tout: Array<[string, number | null | undefined, string]> = [
    ["Clôture précédente", x.regularisation_cloture_l, x.motif_regularisation ?? "motif n.d."],
    ["Perte régularisée", x.pertes_regularisees_l, "vol, vidange ou fuite d'un mois déjà envoyé, validé depuis"],
    ["Livraison régularisée", x.regularisation_livraisons_l, "livraison d'un mois déjà envoyé, corrigée depuis"]];
  const v = tout.filter((l): l is [string, number, string] => l[1] != null);
  const gros = v.filter((l) => Math.abs(l[1]) > SEUIL_COMMENTAIRE_L);
  return gros.length ? gros : v.slice(0, 1);
};

function Regularisations({ mois, lignes, gele, peut }: { mois: string; lignes: ChaineLigne[]; gele: boolean; peut: boolean }) {
  const qc = useQueryClient();
  const [texte, setTexte] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: (s: string) => commenterRegularisation(mois, s, texte[s] ?? ""),
    onSuccess: () => { setErr(null); void qc.invalidateQueries({ queryKey: ["fuel-chaine", mois] }); },
    onError: (e) => setErr(erreurDe(e)),
  });
  if (!lignes.length) return null;
  return (
    <div style={{ display: "grid", gap: 6 }}>
      <div style={{ fontSize: 12, fontWeight: 800, color: FT.textSub, textTransform: "uppercase" }}>Régularisations de plus de 50 L : commentaire obligatoire ({lignes.length})</div>
      <div style={{ overflowX: "auto", maxHeight: 320 }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th style={th}>Site</th><th style={{ ...th, textAlign: "right" }}>Régularisation</th><th style={th}>Motif calculé</th><th style={th}>Commentaire</th></tr></thead>
          <tbody>
            {lignes.map((x) => (
              <tr key={x.site_id}>
                <td style={td}><b>{x.site_id}</b><div style={{ color: FT.textSub, fontSize: 11.5 }}>{x.site_name}</div></td>
                <td style={num}>{detailRegul(x).map(([l, v]) => <div key={l}>{fr(v)}</div>)}{!detailRegul(x).length && "n.d."}</td>
                <td style={{ ...td, fontSize: 12 }}>{detailRegul(x).map(([l, , m]) => <div key={l}><b>{l}</b> : {m}</div>)}{!detailRegul(x).length && "n.d."}</td>
                <td style={td}>
                  {gele || !peut ? (x.commentaire_regularisation || <span style={{ color: FT.red }}>manquant</span>) : (
                    <div style={{ display: "flex", gap: 6 }}>
                      <input aria-label={`Commentaire de régularisation ${x.site_id}`} value={texte[x.site_id] ?? x.commentaire_regularisation ?? ""}
                        onChange={(e) => setTexte({ ...texte, [x.site_id]: e.target.value })}
                        style={{ flex: 1, minWidth: 160, fontSize: 12.5, padding: "4px 6px", borderRadius: 6, border: `1px solid ${FT.border}` }} />
                      <button type="button" disabled={m.isPending || !(texte[x.site_id] ?? "").trim()} onClick={() => m.mutate(x.site_id)}
                        style={petit(true, !m.isPending && !!(texte[x.site_id] ?? "").trim())}>Enregistrer</button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {err && <div role="alert" style={{ fontSize: 12, color: FT.red }}>{err}</div>}
    </div>
  );
}

const A_TRAITER = ["A_QUALIFIER", "VARIATION_NEGATIVE", "A_VALIDER_RESERVE", "A_RECERTIFIER"];
const minuscule = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
/** D4 : « 19 à qualifier · 1 variation négative », avec les libellés et les nombres de sites du filtre et de l'export. */
const parStatut = (c: { statuts?: Record<string, number>; libelles?: Record<string, string> } | undefined, codes?: string[]) => (codes ?? Object.keys(c?.libelles ?? c?.statuts ?? {}))
  .filter((k) => c?.statuts?.[k]).map((k) => `${minuscule(c!.libelles?.[k] ?? k.replace(/_/g, " ").toLowerCase())} : ${c!.statuts![k].toLocaleString("fr-FR")}`);

function BilansAValider({ mois, gele }: { mois: string; gele: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["fuel-bilans-terrain", mois], queryFn: () => getBilansTerrain(mois, A_TRAITER.join(",")), staleTime: 30_000 });
  const [motif, setMotif] = useState<Record<number, string>>({});
  const [nature, setNature] = useState<Record<number, string>>({});
  const [litres, setLitres] = useState<Record<number, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const natureDe = (b: BilanTerrain) => nature[b.id] ?? "VOL";
  const litresDe = (b: BilanTerrain) => litres[b.id] ?? (b.ecart_l != null && b.ecart_l > 0 ? String(Math.round(b.ecart_l)) : "");
  const qualifOk = (b: BilanTerrain) => natureDe(b) === "ERREUR_RELEVE" || (parseFloat(litresDe(b).replace(",", ".")) || 0) > 0;
  const m = useMutation({
    mutationFn: ({ b, action }: { b: BilanTerrain; action: string }) => deciderBilanTerrain(b.id, action, motif[b.id] ?? "",
      action === "QUALIFIER" ? { nature: natureDe(b), litres: natureDe(b) === "ERREUR_RELEVE" ? null : parseFloat(litresDe(b).replace(",", ".")) } : undefined),
    onSuccess: () => { setErr(null); void qc.invalidateQueries({ queryKey: ["fuel-bilans-terrain", mois] }); void qc.invalidateQueries({ queryKey: ["fuel-chaine", mois] }); },
    onError: (e) => setErr(erreurDe(e)),
  });
  if (q.isLoading) return <div style={{ fontSize: 12.5, color: FT.textSub }}>Bilans à valider : chargement…</div>;
  if (q.isError || !q.data) return <div style={{ fontSize: 12.5, color: FT.red }}>Bilans à valider indisponibles.</div>;
  const d = q.data;
  return (
    <div style={{ display: "grid", gap: 6 }}>
      <div style={{ fontSize: 12, fontWeight: 800, color: FT.textSub, textTransform: "uppercase" }}>
        Bilans terrain à traiter par le validateur ({d.total.toLocaleString("fr-FR")}{d.total > d.bilans.length ? `, ${d.bilans.length} affichés` : ""})
        {parStatut(d.compteurs, A_TRAITER).length > 0 && <span style={{ fontWeight: 600, textTransform: "none" }}> — nombre de sites : {parStatut(d.compteurs, A_TRAITER).join(" · ")}</span>}
      </div>
      <div style={{ fontSize: 12, color: FT.textSub }}>
        Sous le seuil max(50 L ; 5 %), le bilan est certifié automatiquement. « À qualifier » : qualifier l'écart (vol, vidange, fuite : les litres vont
        en pertes ; erreur de relevé : sans perte) ou refuser — pas de bouton Certifier.
        « Variation négative » : la cuve finit plus haut que tout ce qui y est entré ; corriger la livraison dans ENOC ou refaire le relevé.
        Une période ouverte ou une borne estimée n'est jamais certifiable.
      </div>
      {!d.bilans.length ? <div style={{ fontSize: 12.5, color: FT.textSub }}>Aucun bilan à traiter.</div> : (
        <div style={{ overflowX: "auto", maxHeight: 380 }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr><th style={th}>Site</th><th style={th}>Période</th><th style={{ ...th, textAlign: "right" }}>Variation retenue</th>
              <th style={{ ...th, textAlign: "right" }}>Théorique</th><th style={{ ...th, textAlign: "right" }}>Écart (théorique − conso) / seuil</th><th style={th}>Statut</th><th style={th}>Décision</th></tr></thead>
            <tbody>
              {d.bilans.map((b) => (
                <tr key={b.id}>
                  <td style={td}><b>{b.site_id}</b></td>
                  <td style={{ ...td, whiteSpace: "nowrap" }}>{b.debut.jour} → {b.fin?.jour ?? "ouvert"}</td>
                  <td style={num}>{fr(b.variation_retenue_l)}</td>
                  <td style={num}>{fr(b.conso_theorique_l)}</td>
                  <td style={num}>{signe(b.ecart_l == null ? null : -b.ecart_l)} / {fr(b.seuil_l)}</td>
                  <td style={td}>{b.libelle}{b.qualification ? <div style={{ fontSize: 11.5, color: FT.textMid }}>Qualifié : {b.qualification.libelle}{b.qualification.litres != null ? `, ${fr(b.qualification.litres)}` : ""}</div> : null}
                    {b.motif ? <div style={{ fontSize: 11.5, color: FT.textSub, maxWidth: 260 }}>{b.motif}</div> : null}
                    {b.decision_motif ? <div style={{ fontSize: 11.5, color: FT.textSub }}>{b.decision_motif} ({b.decision_par ?? "n.d."})</div> : null}</td>
                  <td style={td}>
                    {gele || !d.peut_valider || !b.actions.length ? <span style={{ color: FT.textSub }}>—</span> : (
                      <div style={{ display: "grid", gap: 4 }}>
                        <input aria-label={`Motif ${b.site_id}`} placeholder="Motif (obligatoire)" value={motif[b.id] ?? ""} onChange={(e) => setMotif({ ...motif, [b.id]: e.target.value })}
                          style={{ fontSize: 12, padding: "3px 6px", borderRadius: 6, border: `1px solid ${FT.border}`, minWidth: 160 }} />
                        {b.actions.includes("QUALIFIER") && (
                          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                            <select aria-label={`Nature de l'écart ${b.site_id}`} value={natureDe(b)} onChange={(e) => setNature({ ...nature, [b.id]: e.target.value })}
                              style={{ fontSize: 12, padding: "3px 6px", borderRadius: 6, border: `1px solid ${FT.border}` }}>
                              {NATURES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                            </select>
                            {natureDe(b) !== "ERREUR_RELEVE" && (
                              <input aria-label={`Litres qualifiés ${b.site_id}`} inputMode="decimal" placeholder="Litres" value={litresDe(b)}
                                onChange={(e) => setLitres({ ...litres, [b.id]: e.target.value })}
                                style={{ fontSize: 12, padding: "3px 6px", borderRadius: 6, border: `1px solid ${FT.border}`, width: 80 }} />
                            )}
                          </div>
                        )}
                        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                          {b.actions.map((a) => {
                            const actif = !m.isPending && (a === "ANNULER" || (!!(motif[b.id] ?? "").trim() && (a !== "QUALIFIER" || qualifOk(b))));
                            return <button key={a} type="button" disabled={!actif} onClick={() => m.mutate({ b, action: a })} style={petit(a === "CERTIFIER_RESERVE", actif)}>{ACTIONS[a] ?? a}</button>;
                          })}
                        </div>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {err && <div role="alert" style={{ fontSize: 12, color: FT.red }}>{err}</div>}
    </div>
  );
}


// § 3.4 : sites en période ouverte — dernier relevé réel, stock et conso estimés « non certifiables » (même calcul que l'export
// Finance, jamais un second), livraisons depuis le relevé. L'estimation n'entre jamais dans les totaux certifiés.
function PeriodesOuvertes({ mois }: { mois: string }) {
  const [ouvert, setOuvert] = useState(false);
  const q = useQuery({ queryKey: ["fuel-chaine", mois, "periode_ouverte"], queryFn: () => getChaineComptable(mois, "periode_ouverte"),
    enabled: ouvert, staleTime: 30_000 });
  const lignes = q.data?.lignes ?? [];
  return (
    <div style={{ display: "grid", gap: 6 }}>
      <button type="button" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)} style={{ ...petit(), justifySelf: "start" }}>
        {ouvert ? "Masquer" : "Voir"} les sites en période ouverte (estimation pour information)</button>
      {ouvert && (q.isLoading ? <div style={{ fontSize: 12.5, color: FT.textSub }}>Chargement…</div>
        : q.isError ? <div style={{ fontSize: 12.5, color: FT.red }}>Liste indisponible.</div> : (
          <div style={{ overflowX: "auto", maxHeight: 380 }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr><th style={th}>Site</th><th style={th}>Statut</th><th style={th}>Dernier relevé réel (départ du bilan)</th>
                <th style={{ ...th, textAlign: "right" }}>Stock estimé, non certifiable</th><th style={{ ...th, textAlign: "right" }}>Conso estimée, non certifiée</th>
                <th style={th}>Calcul</th></tr></thead>
              <tbody>
                {lignes.map((x) => {
                  const c = x.certification ?? { statut: null };
                  return (
                    <tr key={x.site_id}>
                      <td style={td}><b>{x.site_id}</b><div style={{ fontSize: 11.5, color: FT.textSub }}>{x.site_name}</div></td>
                      <td style={{ ...td, whiteSpace: "nowrap", color: c.alerte ? FT.red : FT.orange, fontWeight: 700 }}>{c.libelle ?? "n.d."}{c.alerte ? " · > 45 j" : ""}</td>
                      <td style={td}>{c.dernier_releve ?? "n.d."}</td>
                      <td style={num}>{fr(c.stock_estime_l ?? null)}<div style={{ fontSize: 11, color: FT.textSub }}>{c.statut_estimation ?? ""}{c.confiance ? ` · confiance ${c.confiance.toLowerCase().replace("_", " ")}` : ""}</div></td>
                      <td style={num}>{fr(c.conso_estimee_l ?? null)}</td>
                      <td style={{ ...td, fontSize: 11.5, color: FT.textMid, minWidth: 260 }}>{c.phrase ?? ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!lignes.length && <div style={{ fontSize: 12.5, color: FT.textSub }}>Aucun site en période ouverte.</div>}
          </div>
        ))}
    </div>
  );
}

const jourFr = (x: string) => new Date(x).toLocaleDateString("fr-FR");
/** Une phrase par relance : partie (quand, à combien de personnes), à venir, ou pas partie avec le motif. */
function phraseRelance(e: EtatRelance): string {
  const nom = e.etape === "j-3" ? "Relance J−3" : "Relance J+5";
  if (e.statut === "envoye") return `${nom} : envoyée${e.le ? ` le ${jourFr(e.le)}` : ""}, ${e.sites ?? 0} site(s), ${e.destinataires ?? 0} destinataire(s).`;
  if (e.statut === "rien_a_envoyer") return `${nom} : aucun site à relancer.`;
  if (e.statut === "a_venir") return `${nom} : prévue le ${jourFr(e.due_du)}.`;
  if (e.statut === "en_attente") return `${nom} : pas encore envoyée, prochain essai demain matin.`;
  const m = e.motif ? ` ${e.motif.replace(/\.$/, "")}.` : "";
  return e.statut === "manquee" ? `${nom} : non envoyée, délai dépassé le ${jourFr(e.due_au)}.${m}` : `${nom} : non envoyée, nouvel essai chaque matin jusqu'au ${jourFr(e.due_au)}.${m}`;
}

// § 3.4 : listes de relance (envoyées automatiquement le matin de J−3, de J+5 et au-delà de 45 jours ; ici en Excel à la demande)
function Relances({ mois }: { mois: string }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<EtapeRelance | null>(null);
  const etat = useQuery({ queryKey: ["fuel-relances-etat", mois], queryFn: () => getEtatRelances(mois), staleTime: 60_000, retry: false });
  const go = async (etape: EtapeRelance) => {
    setBusy(etape); setMsg(null);
    try { await telechargerRelance(mois, etape); } catch (e) { setMsg((e as Error).message); } finally { setBusy(null); }
  };
  const B: Array<[EtapeRelance, string]> = [["j-3", "Relance J−3 : sites sans donnée ENOC depuis J−15"], ["j+5", "Liste résiduelle J+5"], ["45j", "Périodes ouvertes > 45 jours"]];
  return (
    <div style={{ display: "grid", gap: 6 }}>
      <div style={{ fontSize: 12, fontWeight: 800, color: FT.textSub, textTransform: "uppercase" }}>Relances (Excel pour le Fuel Manager)</div>
      <div style={{ fontSize: 12, color: FT.textSub }}>Envoyées automatiquement par mail au Fuel Manager et à l'Energy Desk local : à J−3, à J+5 (jointe aussi au fichier de clôture) et au-delà de 45 jours de période ouverte.</div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {B.map(([e, l]) => <button key={e} type="button" disabled={!!busy} onClick={() => void go(e)} style={petit(false, !busy)}>{busy === e ? "Préparation…" : l}</button>)}
      </div>
      {(etat.data?.etapes ?? []).map((e) => <div key={e.etape} style={{ fontSize: 12, color: e.statut === "non_partie" || e.statut === "manquee" ? FT.red : FT.textMid }}>{phraseRelance(e)}</div>)}
      {msg && <div role="alert" style={{ fontSize: 12, color: FT.red }}>{msg}</div>}
    </div>
  );
}


const GRANDEUR: Record<string, string> = { stock_debut_l: "stock au 1er", livraisons_l: "livraisons", pertes_l: "pertes", conso_l: "conso", stock_fin_l: "stock fin" };
const RESULTAT: Array<[keyof ComparaisonCloture["resultats"], string]> = [["CONCORDANT", "Concordants"], ["ECART", "Écarts significatifs"],
  ["ND_ENERTRACK", "Non calculés dans EnerTrack"], ["ND_EXCEL", "Valeur absente de l'Excel"], ["ABSENT_ENERTRACK", "Absents d'EnerTrack"], ["ABSENT_EXCEL", "Absents de l'Excel"]];

// § 13 : clôture en double. Le fichier n'est pas conservé : il est lu, comparé, puis oublié (lecture seule).
function ComparaisonExcel({ mois }: { mois: string }) {
  const [fichier, setFichier] = useState<File | null>(null);
  const [r, setR] = useState<ComparaisonCloture | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lancer = async (xlsx = false) => {
    if (!fichier) return;
    setBusy(true); setErr(null);
    try { if (xlsx) await telechargerComparaison(mois, fichier); else setR(await comparerClotureExcel(mois, fichier)); }
    catch (e) { setErr(erreurDe(e)); } finally { setBusy(false); }
  };
  return (
    <div style={{ display: "grid", gap: 6 }}>
      <div style={{ fontSize: 12, fontWeight: 800, color: FT.textSub, textTransform: "uppercase" }}>Clôture en double : comparer avec le fichier Excel</div>
      <div style={{ fontSize: 12, color: FT.textSub }}>Déposer le fichier de clôture (onglet « Synthese conso fuel », .xlsx ou .xlsb). Comparaison site par site du stock au 1er,
        des livraisons, des pertes, de la conso et du stock au dernier jour ; écart significatif au-delà de max(50 L ; 5 %). Rien n'est enregistré.</div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        <input aria-label="Fichier de clôture Excel" type="file" accept=".xlsx,.xlsb" onChange={(e) => { setFichier(e.target.files?.[0] ?? null); setR(null); }} style={{ fontSize: 12 }} />
        <button type="button" disabled={!fichier || busy} onClick={() => void lancer()} style={petit(true, !!fichier && !busy)}>{busy ? "Comparaison…" : "Comparer"}</button>
        {r && <button type="button" disabled={busy} onClick={() => void lancer(true)} style={petit(false, !busy)}>Télécharger le détail (Excel)</button>}
      </div>
      {err && <div role="alert" style={{ fontSize: 12, color: FT.red }}>{err}</div>}
      {r && (
        <div style={{ display: "grid", gap: 6 }}>
          <div role="status" style={{ fontSize: 12.5, fontWeight: 700, padding: 8, borderRadius: 8, background: r.concordance_totale ? FT.greenL : FT.orangeL,
            color: r.concordance_totale ? FT.green : FT.text }}>
            {r.concordance_totale ? "Concordance totale : l'envoi depuis EnerTrack seul est possible."
              : `${r.resultats.CONCORDANT.toLocaleString("fr-FR")} site(s) concordant(s) sur ${r.sites.toLocaleString("fr-FR")}${r.pct_concordants != null ? ` (${r.pct_concordants} %)` : ""} : revoir les écarts avant l'envoi.`}
          </div>
          <div style={{ fontSize: 12, color: FT.textMid }}>{RESULTAT.map(([k, l]) => `${l} : ${r.resultats[k] ?? 0}`).join(" · ")}</div>
          <div style={{ fontSize: 12, color: FT.textMid }}>Conso EnerTrack {fr(r.totaux.conso_l_enertrack ?? null)} · Excel {fr(r.totaux.conso_l_excel ?? null)} ·
            stock fin EnerTrack {fr(r.totaux.stock_fin_l_enertrack ?? null)} · Excel {fr(r.totaux.stock_fin_l_excel ?? null)}</div>
          {Object.entries(r.colonnes).some(([, v]) => !v) && (
            <div role="note" style={{ fontSize: 12, color: FT.orange }}>Colonnes non trouvées dans le fichier : {Object.entries(r.colonnes).filter(([, v]) => !v).map(([k]) => k).join(", ")}.</div>
          )}
          {r.lignes.length > 0 && (
            <div style={{ overflowX: "auto", maxHeight: 320 }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead><tr><th style={th}>Site</th><th style={th}>Résultat</th><th style={th}>Écarts (EnerTrack − Excel)</th><th style={th}>Piste à vérifier</th></tr></thead>
                <tbody>
                  {r.lignes.map((y) => (
                    <tr key={y.site_id}>
                      <td style={td}><b>{y.site_id}</b></td><td style={td}>{y.libelle}</td>
                      <td style={{ ...td, whiteSpace: "nowrap" }}>{Object.entries(y.ecarts).map(([k, v]) => `${GRANDEUR[k] ?? k} ${v > 0 ? "+" : ""}${fr(v)}`).join(" · ") || "—"}</td>
                      <td style={{ ...td, fontSize: 11.5, color: FT.textMid }}>{y.piste || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
