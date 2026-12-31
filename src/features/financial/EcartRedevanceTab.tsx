// Onglet « Écart de redevance » de l'Évaluation financière : redevance calculée par EnerTrack face à celle facturée par Aktivco, site par
// site. La facture vient des fichiers déjà importés dans la partie Fuel (serveur : financial/services/facture_aktivco.py).
import { useMemo, useState, type CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Search } from "lucide-react";
import { CarteKpi, GrilleKpi } from "@/components/CarteKpi";
import { ExplicationProvider, useExpliquer, type Explication } from "@/components/Explication";
import { FT } from "@/features/fuel-tracking/theme";
import { nomMois } from "@/features/estimation/mois";
import { exportEcartsRedevance, fetchEcartsRedevance, type CauseEcart, type EcartsRedevance, type LigneEcart } from "./api";
import { mentionLoad, phraseLoad } from "./origineLoad";

const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const nombre = (v: string | number | null | undefined) => (v === null || v === undefined || v === "" ? null : Number(v));
const fcfa = (v: string | number | null | undefined) => { const x = nombre(v); return x === null ? "n.d." : `${nf.format(Math.round(x))} FCFA`; };
const signe = (v: string | number | null | undefined) => { const x = nombre(v); return x === null ? "n.d." : `${x > 0 ? "+" : ""}${nf.format(Math.round(x))} FCFA`; };
const millions = (v: number, avecSigne = false) => Math.abs(v) < 1_000_000 ? (avecSigne ? signe(v) : fcfa(v))
  : `${avecSigne && v > 0 ? "+" : ""}${(v / 1_000_000).toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} M FCFA`;
const watts = (v: string | number | null | undefined) => { const x = nombre(v); return x ? `${nf.format(x)} W` : "n.d."; };
const jj = (d: string) => d.slice(0, 10).split("-").reverse().join("/");
const couleur = (v: number | null) => (v === null || v === 0 ? FT.textMid : v > 0 ? "#B45309" : "#B91C1C");

export const CAUSES: Record<CauseEcart, { titre: string; phrase: string }> = {
  LOAD: { titre: "Load différent", phrase: "Même typologie, mais la facture utilise une autre puissance que le load du mois dans EnerTrack." },
  TYPOLOGIE: { titre: "Typologie ou configuration différente", phrase: "Même puissance, mais la facture utilise une autre typologie ou une autre configuration (Indoor, Outdoor)." },
  LES_DEUX: { titre: "Load et typologie différents", phrase: "La facture utilise une autre puissance et une autre typologie ou configuration." },
  MONTANT: { titre: "Mêmes données, montant différent", phrase: "Typologie, configuration et puissance sont les mêmes : le montant facturé n'est pas celui du catalogue d'EnerTrack." },
  EGAL: { titre: "Même redevance", phrase: "La redevance calculée est celle de la facture." },
  NON_FACTURE: { titre: "Non facturé pour le Grid", phrase: "Le site est dans la facture avec une redevance Grid à 0." },
  ABSENT_FACTURE: { titre: "Absent de la facture", phrase: "Le site n'est pas dans la facture Aktivco." },
  SANS_REDEVANCE: { titre: "Facturé, sans redevance dans EnerTrack", phrase: "Aktivco facture ce site, mais EnerTrack ne peut pas calculer sa redevance." },
  MONTANT_INCONNU: { titre: "Facturé, montant hors catalogue", phrase: "Aktivco facture ce site, mais le fichier ne donne pas le montant, et la typologie, la configuration et la puissance facturées ne sont pas dans le catalogue." },
};
const ECARTS: CauseEcart[] = ["LOAD", "TYPOLOGIE", "LES_DEUX", "MONTANT"];
const ORDRE: CauseEcart[] = [...ECARTS, "EGAL", "NON_FACTURE", "ABSENT_FACTURE", "SANS_REDEVANCE", "MONTANT_INCONNU"];
const SOURCE_FACTURE = "Onglet « Akt Inv. Senegal » du dernier fichier de targets ou de closing importé dans la partie Fuel";

const recalcule = (d: EcartsRedevance) => d.montants === "CATALOGUE";
const sourceDe = (d: EcartsRedevance) => `EnerTrack : évaluation financière du mois, avec le catalogue Redevance et cible Aktivco. Facture : ${SOURCE_FACTURE.toLowerCase().replace("akt inv. senegal", "Akt Inv. Senegal").replace("fuel", "Fuel")} (${d.fichier}, facture du ${jj(d.date_facture!)}).${recalcule(d) ? " Ce fichier dit seulement si le site est facturé : le montant est recalculé avec le même catalogue." : ""}`;

/** Pourquoi EnerTrack n'a pas de redevance pour un site facturé. */
const sansRedevance = (l: LigneEcart) => l.raison && l.connu && !l.evalue ? `Pas dans l'évaluation financière du mois : ${l.raison}.` : !l.connu ? "Ce site n'existe pas dans la Gestion des sites." : !l.evalue ? "Ce site n'est pas dans l'évaluation financière du mois : contrat Senelec non lié, ou payeur différent d'Aktivco."
  : !l.enertrack?.load_w ? "Aucun load connu pour ce site." : "Sa typologie, sa configuration et son load ne sont pas dans le catalogue.";

export function explicationEcart(l: LigneEcart, d: EcartsRedevance): Explication {
  const e = l.enertrack, a = l.aktivco, prorata = nombre(a?.prorata), partiel = prorata !== null && prorata > 0 && prorata < 1;
  const ligne = (label: string, redevance: string, x: LigneEcart["enertrack"] | LigneEcart["aktivco"], origine?: string | null) => ({ label, valeur: redevance,
    note: x ? [x.typologie ?? "typologie n.d.", x.configuration ?? "configuration n.d.", `${watts(x.load_w)}${origine ? ` (${origine})` : ""}`].join(" · ") : undefined });
  return {
    titre: "Écart de redevance", contexte: `${l.site_id}${l.site_name ? ` · ${l.site_name}` : ""}`, valeur: signe(l.ecart),
    bref: CAUSES[l.cause].phrase, motif: l.ecart === null ? (l.cause === "SANS_REDEVANCE" ? sansRedevance(l) : "Comparaison impossible.") : undefined,
    calcul: `Redevance calculée par EnerTrack − redevance facturée par Aktivco, pour un mois entier.${a?.recalcule ? " Redevance facturée = montant du catalogue pour la typologie, la configuration et la puissance de la facture." : ""}`,
    lignes: [
      ...(e ? [ligne("Redevance EnerTrack", fcfa(e.redevance), e, mentionLoad(e.load_origine, e.load_mois))] : []),
      ...(a ? [ligne(a.recalcule ? "Redevance facturée, recalculée" : "Redevance facturée", fcfa(a.mois_entier), a)] : []),
      ...(a && partiel ? [{ label: a.recalcule ? "Montant pour la partie facturée" : "Montant écrit dans la facture", valeur: fcfa(a.redevance), note: `site facturé ${(prorata * 100).toLocaleString("fr-FR", { maximumFractionDigits: 0 })} % du mois${a.recalcule ? "" : " : ramené au mois entier"}` }] : []),
      ...(l.ecart !== null ? [{ label: "Écart", valeur: signe(l.ecart), fort: true }] : [])],
    lecture: [l.ecart !== null && Number(l.ecart) !== 0 ? "Positif : EnerTrack calcule plus que ce qu'Aktivco facture. Négatif : Aktivco facture plus." : "", phraseLoad(e?.load_origine, e?.load_mois) ?? ""].filter(Boolean).join(" ") || undefined,
    source: sourceDe(d),
  };
}

const th: CSSProperties = { padding: "10px 12px", textAlign: "left", fontSize: 11.5, fontWeight: 800, color: FT.textMid, background: "#F1F5F9", whiteSpace: "nowrap", position: "sticky", top: 0 };
const td: CSSProperties = { padding: "9px 12px", fontSize: 12.5, color: FT.text, borderTop: `1px solid ${FT.border}`, verticalAlign: "top" };
const num: CSSProperties = { ...td, textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" };
const petit: CSSProperties = { fontSize: 11, color: FT.textSub, marginTop: 1 };
const PAR_PAGE = 100;

function Contenu({ d, periode }: { d: EcartsRedevance; periode: string }) {
  const expliquer = useExpliquer();
  const [filtre, setFiltre] = useState<CauseEcart | "ECARTS" | "TOUS">("ECARTS"), [recherche, setRecherche] = useState(""), [nb, setNb] = useState(PAR_PAGE);
  const [exportEnCours, setExportEnCours] = useState(false), [echecExport, setEchecExport] = useState(false);
  const et = Number(d.redevance_enertrack), fac = Number(d.redevance_facturee), total = et - fac, plus = Number(d.ecart_plus), moins = Number(d.ecart_moins);
  const lignes = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return d.lignes.filter((l) => (filtre === "TOUS" || (filtre === "ECARTS" ? ECARTS.includes(l.cause) : l.cause === filtre))
      && (!q || `${l.site_id} ${l.site_name ?? ""} ${l.zone ?? ""}`.toLowerCase().includes(q)));
  }, [d, filtre, recherche]);
  const provisoires = (d.loads.MESURE ?? 0) + (d.loads.DERNIER_CONNU ?? 0) + (d.loads.FACTURE ?? 0);
  const base = { contexte: periode, source: sourceDe(d) };
  const total_ = (titre: string, valeur: string, bref: string): Explication => ({ ...base, titre, valeur, bref,
    calcul: "Somme des sites comparables : ceux qui ont une redevance des deux côtés. La redevance d'un site facturé une partie du mois est ramenée au mois entier.",
    lignes: [{ label: "Redevance EnerTrack", valeur: fcfa(et) }, { label: "Redevance facturée", valeur: fcfa(fac) }, { label: "Écart", valeur: signe(total), note: `${signe(plus)} et ${signe(moins)}`, fort: true },
      { label: "Sites comparés", valeur: nf.format(d.sites_compares) }] });
  const parCause: Explication = { ...base, titre: "Sites en écart", valeur: nf.format(d.sites_en_ecart), bref: "Sites dont la redevance calculée n'est pas celle de la facture.", calcul: "Un site est en écart à partir de 1 FCFA de différence.",
    lignes: ECARTS.filter((c) => d.causes[c]).map((c) => ({ label: CAUSES[c].titre, valeur: `${nf.format(d.causes[c]!.sites)} sites`, note: signe(d.causes[c]!.ecart) })) };
  const choix: [CauseEcart | "ECARTS" | "TOUS", string, number][] = [["ECARTS", "Tous les écarts", d.sites_en_ecart], ...ORDRE.filter((c) => d.causes[c]).map((c) => [c, CAUSES[c].titre, d.causes[c]!.sites] as [CauseEcart, string, number]), ["TOUS", "Tous les sites", d.lignes.length]];
  const exporter = async () => { setExportEnCours(true); setEchecExport(false); try { await exportEcartsRedevance(d.periode); } catch { setEchecExport(true); } finally { setExportEnCours(false); } };

  return (
    <div style={{ display: "grid", gap: 14, gridTemplateColumns: "minmax(0, 1fr)" }}>
      <GrilleKpi>
        <CarteKpi label="Redevance EnerTrack" valeur={millions(et)} sous={`${nf.format(d.sites_compares)} sites comparés`} onExpliquer={() => expliquer?.(total_("Redevance EnerTrack", fcfa(et), "Redevance calculée avec le load du mois."))} />
        <CarteKpi label="Redevance facturée" valeur={millions(fac)} sous={`Aktivco, facture du ${jj(d.date_facture!)}${recalcule(d) ? ", recalculée" : ""}`} onExpliquer={() => expliquer?.(total_("Redevance facturée", fcfa(fac), "Redevance Grid facturée par Aktivco pour les mêmes sites."))} />
        <CarteKpi label="Écart" valeur={millions(total, true)} sous={`${millions(plus, true)} et ${millions(moins, true)}`} ton={couleur(total)} onExpliquer={() => expliquer?.(total_("Écart de redevance", signe(total), "Redevance calculée par EnerTrack − redevance facturée par Aktivco."))} />
        <CarteKpi label="Sites en écart" valeur={nf.format(d.sites_en_ecart)} sous={`sur ${nf.format(d.sites_compares)} comparés`} onExpliquer={() => expliquer?.(parCause)} />
      </GrilleKpi>
      {recalcule(d) && <div style={{ fontSize: 12.5, lineHeight: 1.5, color: FT.textMid, background: "#EFF6FF", border: "1px solid #BFDBFE", borderRadius: 10, padding: "9px 14px" }}>
        <strong style={{ color: FT.text }}>Redevance facturée recalculée.</strong> Le fichier dit quels sites Aktivco facture, avec quelle typologie, quelle configuration et quelle puissance, mais pas le montant. EnerTrack le reprend dans le catalogue Aktivco.</div>}
      {provisoires > 0 && <div role="note" style={{ fontSize: 12.5, color: FT.textMid, background: "#FEF9EC", border: "1px solid #F5E3B3", borderRadius: 10, padding: "9px 14px" }}>
        {nf.format(provisoires)} sites n'ont pas encore de load importé pour ce mois : leur redevance est provisoire ({[[d.loads.DERNIER_CONNU, "dernier load connu"], [d.loads.MESURE, "load mesuré"], [d.loads.FACTURE, "puissance facturée"]].filter(([n]) => n).map(([n, t]) => `${t} ${nf.format(Number(n))}`).join(", ")}).</div>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <div style={{ position: "relative", flex: "1 1 200px", maxWidth: 280 }}>
          <Search size={14} aria-hidden style={{ position: "absolute", left: 11, top: 11, color: FT.textSub }} />
          <input value={recherche} onChange={(e) => { setRecherche(e.target.value); setNb(PAR_PAGE); }} placeholder="Rechercher un site…" aria-label="Rechercher un site"
            style={{ width: "100%", boxSizing: "border-box", height: 36, padding: "0 12px 0 32px", borderRadius: 10, border: `1px solid ${FT.border}`, fontSize: 12.5, background: "#fff", color: FT.text }} />
        </div>
        <select value={filtre} onChange={(e) => { setFiltre(e.target.value as typeof filtre); setNb(PAR_PAGE); }} aria-label="Cause de l'écart"
          style={{ height: 36, maxWidth: "100%", padding: "0 10px", borderRadius: 10, border: `1px solid ${FT.border}`, fontSize: 12.5, background: "#fff", color: FT.text }}>
          {choix.map(([c, t, n]) => <option key={c} value={c}>{t} ({nf.format(n)})</option>)}
        </select>
        <button type="button" onClick={exporter} disabled={exportEnCours} style={{ marginLeft: "auto", height: 36, display: "inline-flex", alignItems: "center", gap: 7, padding: "0 14px", borderRadius: 10, border: `1px solid ${FT.border}`, background: "#fff", color: FT.text, fontSize: 12.5, fontWeight: 700, cursor: exportEnCours ? "wait" : "pointer" }}>
          <Download size={14} aria-hidden /> Exporter</button>
        {echecExport && <span role="alert" style={{ fontSize: 12.5, color: "#B91C1C" }}>L'export n'a pas abouti.</span>}
      </div>
      <div style={{ overflow: "auto", maxHeight: "65vh", border: `1px solid ${FT.border}`, borderRadius: 12, background: "#fff" }}>
        <table style={{ width: "100%", minWidth: 900, borderCollapse: "separate", borderSpacing: 0 }}>
          <thead><tr><th style={th}>Site</th><th style={{ ...th, textAlign: "right" }}>Redevance EnerTrack</th><th style={{ ...th, textAlign: "right" }}>Redevance facturée{recalcule(d) && <div style={{ ...petit, fontWeight: 600 }}>recalculée</div>}</th><th style={{ ...th, textAlign: "right" }}>Écart</th><th style={th}>Cause</th>
            <th style={{ ...th, textAlign: "right" }}>Load EnerTrack</th><th style={{ ...th, textAlign: "right" }}>Puissance facturée</th><th style={th}>Typologie</th></tr></thead>
          <tbody>{lignes.slice(0, nb).map((l) => {
            const e = l.enertrack, a = l.aktivco, mention = mentionLoad(e?.load_origine, e?.load_mois), prorata = nombre(a?.prorata);
            const typos = [e && [e.typologie, e.configuration].filter(Boolean).join(" · "), a && [a.typologie, a.configuration].filter(Boolean).join(" · ")];
            const autre = l.cause === "TYPOLOGIE" || l.cause === "LES_DEUX";
            return <tr key={l.site_id}>
              <td style={td}><strong>{l.site_id}</strong>{l.site_name && l.site_name !== l.site_id && <div style={petit}>{l.site_name}</div>}</td>
              <td style={num}>{fcfa(e?.redevance)}</td>
              <td style={num}>{a ? fcfa(a.mois_entier) : "n.d."}{prorata !== null && prorata > 0 && prorata < 1 && <div style={petit}>mois entier</div>}</td>
              <td style={{ ...num, padding: 0 }}><button type="button" className="valeur-expl" title="Voir la source et le calcul" onClick={() => expliquer?.(explicationEcart(l, d))}
                style={{ display: "block", width: "100%", padding: "9px 12px", textAlign: "right", fontWeight: 800, color: couleur(nombre(l.ecart)) }}>{signe(l.ecart)}</button></td>
              <td style={td}>{CAUSES[l.cause].titre}{l.cause === "SANS_REDEVANCE" && <div style={petit}>{sansRedevance(l)}</div>}</td>
              <td style={num}>{watts(e?.load_w)}{mention && <div style={petit}>{mention}</div>}</td>
              <td style={num}>{watts(a?.load_w)}</td>
              <td style={td}>{typos[0] || typos[1] || "n.d."}{autre && typos[1] && <div style={petit}>facturé : {typos[1]}</div>}</td>
            </tr>;
          })}</tbody>
        </table>
        {!lignes.length && <div style={{ padding: 36, textAlign: "center", fontSize: 13, color: FT.textMid }}>Aucun site pour ce choix.</div>}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 12.5, color: FT.textMid }}>
        {nf.format(Math.min(nb, lignes.length))} sites affichés sur {nf.format(lignes.length)}
        {lignes.length > nb && <button type="button" onClick={() => setNb((n) => n + PAR_PAGE)} style={{ border: `1px solid ${FT.border}`, background: "#fff", borderRadius: 9, padding: "6px 12px", fontSize: 12.5, fontWeight: 700, color: FT.text, cursor: "pointer" }}>Voir plus</button>}
      </div>
    </div>
  );
}

/** Facture en vigueur dans Configuration dont la redevance Grid n'est pas encore lue : quoi faire. */
function FactureNonLue({ n }: { n: NonNullable<EcartsRedevance["non_lu"]> }) {
  return (
    <div role="status" style={{ fontSize: 13, lineHeight: 1.55, color: FT.text, background: "#FEF9EC", border: "1px solid #F5E3B3", borderRadius: 10, padding: "12px 14px", marginBottom: 14 }}>
      Le fichier « {n.fichier} » (facture du {jj(n.date_facture)}) est bien dans Configuration, mais {n.sans_grid ? "il ne contient pas la redevance Grid des sites." : "sa redevance Grid n'est pas encore lue."}{" "}
      {n.sans_grid ? null : n.copie ? "Elle le sera cette nuit."
        : <>L'import n'avait gardé que la partie Fuel, et la copie du fichier n'est plus sur le serveur. Renvoyez-le une fois dans{" "}
          <a href="/modules/suivi-carburant/configuration" style={{ color: "#1A56C4", fontWeight: 700 }}>Configuration</a>, carte « Targets Fuel &amp; Grid » : les targets fuel ne changent pas.</>}
    </div>
  );
}

export default function EcartRedevanceTab({ annee, mois }: { annee: number; mois: number }) {
  const q = useQuery({ queryKey: ["ecarts-redevance", annee, mois], queryFn: () => fetchEcartsRedevance(annee, mois) });
  const periode = `${nomMois(mois)} ${annee}`;
  const message = (texte: string, role: "status" | "alert") => <div role={role} style={{ padding: 40, textAlign: "center", fontSize: 13.5, color: FT.textMid }}>{texte}</div>;
  return (
    <section style={{ background: FT.card, border: `1px solid ${FT.border}`, borderRadius: FT.radius, boxShadow: FT.shadow, padding: 18 }}>
      <h2 style={{ margin: "0 0 2px", fontSize: 16, fontWeight: 800, color: FT.navy }}>Écart de redevance par site · {periode}</h2>
      <p style={{ margin: "0 0 14px", fontSize: 12.5, color: FT.textMid }}>Redevance calculée par EnerTrack, comparée à celle qu'Aktivco facture. Dernier mois de la période choisie.</p>
      {q.isLoading ? message("Lecture des redevances…", "status") : q.isError || !q.data ? message("Les écarts de redevance n'ont pas pu être lus.", "alert")
        : <>{q.data.non_lu && <FactureNonLue n={q.data.non_lu} />}{!q.data.date_facture ? (q.data.non_lu ? null : message("Non disponible : aucune facture Aktivco à cette date dans les fichiers importés côté Fuel.", "status"))
          : <ExplicationProvider><Contenu key={q.data.periode} d={q.data} periode={periode} /></ExplicationProvider>}</>}
    </section>
  );
}
