// Panneaux des écrans GRID demandés par la maquette cible (retours CG, 28/12/2026). Chaque panneau lit une API de lecture
// (esco/services/ecrans.py) qui reprend les chiffres déjà calculés par la plateforme. Absent ≠ 0 : « n.d. » avec sa raison.
import { useState, type CSSProperties, type ReactNode } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { FT } from "@/features/fuel-tracking/theme";
import { telechargerExcel } from "@/features/fuel-tracking/exportExcel";
import { useExpliquer } from "@/components/Explication";
import { explicationSynthese } from "@/features/suivi-conso/explications";
import { KpiRow, Panel, STYLE_ACTION, StateBox, smallBtn, td, tdn, th, thn } from "@/features/pilotage-grid/PgUi";
import { f1, fmtN, ml, money } from "@/features/pilotage-grid/format";
import { fetchCandidats, fetchConsoSynthese, fetchControlesPaiements, fetchEcartsReferentiel, fetchPenalitesSynthese, fetchQualite, fetchReclamations,
  type EtatControle, type ExceptionConso, type PenaliteLigne } from "./api";
import { OuvrirTicket } from "./OuvrirTicket";

const nd = "n.d.";
const n = (v: number | null | undefined, unite = "") => (v == null ? nd : `${fmtN(v)}${unite}`);
const pct = (v: number | null | undefined, signe = false) => (v == null ? nd : `${signe && v > 0 ? "+" : ""}${f1(v)} %`);
const dateFr = (d: string | null | undefined) => (d ? new Date(d).toLocaleDateString("fr-FR") : "—");
const bouton: CSSProperties = { ...smallBtn, padding: "4px 9px" };
const deux: CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 460px), 1fr))", gap: 14 };

const ETATS: Record<string, [string, string, string]> = {
  OK: ["Conforme", FT.green, FT.greenL], ECART: ["À vérifier", FT.orange, FT.orangeL], ND: ["non disponible", FT.textSub, FT.slateL], REFERENCE: ["Référence", FT.blue, FT.blueL],
};
function Etat({ e }: { e: EtatControle | "REFERENCE" }) {
  const [l, c, f] = ETATS[e];
  return <span style={{ fontSize: 11, fontWeight: 800, padding: "2px 9px", borderRadius: 999, color: c, background: f, whiteSpace: "nowrap" }}>{l}</span>;
}

/** Tableau du kit GRID : en-têtes [libellé, numérique ?], lignes déjà formatées. */
function Tableau({ tetes, vide, children, hauteur = 420 }: { tetes: [string, boolean?][]; vide?: string | false; children: ReactNode; hauteur?: number }) {
  return (
    <div className={tetes.at(-1)?.[0] === "" ? "pg-action" : undefined} style={{ minWidth: 0, overflow: "auto", maxHeight: hauteur, border: `1px solid ${FT.border}`, borderRadius: 10 }} tabIndex={0}>
      <style>{STYLE_ACTION}</style>
      <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: 0 }}>
        <thead><tr>{tetes.map(([l, num], i) => <th key={i} scope="col" style={num ? thn : th}>{l || <span className="sr-only">Action</span>}</th>)}</tr></thead>
        <tbody>{vide ? <tr><td colSpan={tetes.length} style={{ ...td, color: FT.textSub, padding: 16, whiteSpace: "normal" }}>{vide}</td></tr> : children}</tbody>
      </table>
    </div>
  );
}

function useFiche() {
  const nav = useNavigate();
  return (id: string) => nav(`/pilotage-grid/fiche-site?site=${encodeURIComponent(id)}`);
}
function LienSite({ id, nom }: { id: string; nom?: string | null }) {
  const ouvrir = useFiche();
  return (
    <button type="button" onClick={() => ouvrir(id)} title="Ouvrir la fiche site 360" style={{ all: "unset", cursor: "pointer", color: FT.navy }}>
      <b style={{ textDecoration: "underline", textUnderlineOffset: 2 }}>{id}</b>{nom ? <span style={{ color: FT.textSub }}> {nom}</span> : null}
    </button>
  );
}

// ── Pilotage ESCO : qualité des données ─────────────────────────────────────────────────────────────────────────────────
export function QualiteDonnees({ periode }: { periode?: string }) {
  const q = useQuery({ queryKey: ["esco", "qualite", periode ?? ""], queryFn: () => fetchQualite(periode), staleTime: 300_000 });
  return (
    <Panel title="Qualité des données" note="Un chiffre n'est fiable que si sa couverture l'est.">
      {q.isLoading ? <p role="status" style={{ margin: 0, fontSize: 12.5, color: FT.textSub }}>Chargement…</p> : q.isError || !q.data ? <p role="alert" style={{ margin: 0, fontSize: 12.5, color: FT.red }}>Qualité des données indisponible.</p> : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 18, gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))" }}>
          {q.data.lignes.map((l) => (
            <li key={l.cle}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12.5, color: FT.text }}>
                <span style={{ fontWeight: 700 }}>{l.libelle}</span><b style={{ whiteSpace: "nowrap" }}>{l.pct == null ? nd : `${f1(l.pct)} %`}</b>
              </div>
              <div aria-hidden style={{ height: 6, borderRadius: 999, background: FT.slateL, margin: "4px 0 3px", overflow: "hidden" }}>
                {l.pct != null && <div style={{ width: `${Math.min(100, l.pct)}%`, height: "100%", background: l.pct >= 90 ? FT.green : l.pct >= 60 ? FT.orange : FT.red }} />}
              </div>
              <div style={{ fontSize: 11.5, color: FT.textSub }}>{l.raison ?? `${n(l.nb)} sur ${n(l.total)} ${l.detail}`}</div>
            </li>
          ))}
          {q.data.lignes.length === 0 && <li style={{ fontSize: 12.5, color: FT.textSub }}>Aucune période évaluée.</li>}
        </ul>
      )}
    </Panel>
  );
}

// ── Paiements : contrôles de cohérence, plus anciennes factures non payées ──────────────────────────────────────────────
export function ControlesPaiements({ onOpenSite }: { onOpenSite: (id: string) => void }) {
  const q = useQuery({ queryKey: ["esco", "paiements"], queryFn: fetchControlesPaiements, staleTime: 60_000 });
  if (q.isLoading) return <StateBox kind="loading">Contrôles de paiement…</StateBox>;
  if (q.isError || !q.data) return <StateBox kind="error">Contrôles de paiement indisponibles.</StateBox>;
  const d = q.data;
  return (
    <div style={deux}>
      <Panel title="Contrôles de cohérence" note="Sur toute la base, sans les filtres de la page.">
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {d.controles.map((c) => (
            <li key={c.cle} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto auto", gap: 12, alignItems: "center", padding: "10px 0", borderBottom: `1px solid ${FT.border}` }}>
              <div><div style={{ fontSize: 13, fontWeight: 700, color: FT.text }}>{c.libelle}</div><div style={{ fontSize: 12, color: FT.textSub }}>{c.detail}</div></div>
              <b style={{ fontSize: 17, color: FT.navy, fontVariantNumeric: "tabular-nums" }}>{n(c.nb)}</b><Etat e={c.etat} />
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Impayées et sans statut : les plus anciennes" note="Âge compté depuis la date comptable.">
        <Tableau hauteur={330} tetes={[["Site"], ["Facture"], ["Date"], ["Âge", true], ["TTC (FCFA)", true], ["Statut"], ["Porteur"]]} vide={d.plus_anciennes.length === 0 && "Aucune facture impayée ou sans statut."}>
          {d.plus_anciennes.map((r) => (
            <tr key={`${r.numero}-${r.contrat}`} tabIndex={0} onClick={() => onOpenSite(r.site_id)} onKeyDown={(e) => e.key === "Enter" && onOpenSite(r.site_id)} style={{ cursor: "pointer" }}>
              <td style={{ ...td, fontWeight: 800 }}>{r.site_id}</td><td style={td}>{r.numero}</td><td style={td}>{dateFr(r.date)}</td>
              <td style={tdn}>{r.age_jours == null ? nd : `${fmtN(r.age_jours)} j`}</td><td style={tdn}>{fmtN(r.ttc)}</td><td style={td}>{r.statut}</td><td style={td}>{r.porteur}</td>
            </tr>
          ))}
        </Tableau>
      </Panel>
    </div>
  );
}

// ── Non parvenues : suivi des réclamations ──────────────────────────────────────────────────────────────────────────────
export function SuiviReclamations({ aReclamer, montant }: { aReclamer: number; montant: number }) {
  const q = useQuery({ queryKey: ["esco", "reclamations"], queryFn: fetchReclamations, staleTime: 60_000 });
  const v = (x: number | undefined) => (q.isLoading ? "…" : q.isError || x == null ? nd : fmtN(x));
  return (
    <KpiRow items={[
      ["À réclamer", `${fmtN(aReclamer)} sites`, `sans facture ou en retard de plus de 2 mois · ${money(montant)} FCFA estimés`],
      ["Réclamations envoyées", v(q.data?.envoyees), "tickets marqués « Réclamé à Sénélec »"],
      ["Réclamations closes", v(q.data?.closes), "facture reçue ou litige réglé"],
    ]} />
  );
}

// ── Conso & estimation : synthèse du mois, lots d'estimation, exceptions ────────────────────────────────────────────────
const LOT: Record<string, [string, string]> = { DONE: [FT.green, FT.greenL], RUNNING: [FT.blue, FT.blueL], PENDING: [FT.blue, FT.blueL], FAILED: [FT.red, FT.redL] };
const ZONES = ["BKL", "DBL", "DKR", "KDG", "KLD", "KLK", "MBR", "NDM", "STL", "THS", "TMB", "ZIG"];
const champ: CSSProperties = { height: 32, borderRadius: 8, border: `1px solid ${FT.border}`, background: "#fff", padding: "0 9px", fontSize: 12.5, color: FT.text };

const problemeConso = (e: ExceptionConso, p: string) =>
  `${e.diagnostic} sur ${ml(p)} : facturé ${n(e.facturee_kwh, " kWh")}, Snowflake ${n(e.efms_kwh, " kWh")}, target ${n(e.target_kwh, " kWh")}.`;

const CLES_SYNTHESE = ["facturee", "mesuree", "solaire", "hors_target", "sans_target"] as const;     // même ordre que les cartes

export function SyntheseConso() {
  const [periode, setPeriode] = useState<string>();
  const [zone, setZone] = useState("");
  const expliquer = useExpliquer();
  const q = useQuery({ queryKey: ["esco", "conso", periode ?? "", zone], queryFn: () => fetchConsoSynthese(periode, zone || undefined), placeholderData: keepPreviousData, staleTime: 300_000 });
  if (q.isLoading) return <StateBox kind="loading">Synthèse du mois…</StateBox>;
  if (q.isError || !q.data) return <StateBox kind="error">Synthèse du mois indisponible.</StateBox>;
  const d = q.data, k = d.kpis, p = d.periode ?? "";
  return (
    <section aria-label="Synthèse du mois" style={{ display: "grid", gap: 12, opacity: q.isFetching ? 0.6 : 1 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: FT.text }}>Synthèse du mois</h3>
        <select aria-label="Mois de la synthèse" value={p} onChange={(e) => setPeriode(e.target.value)} style={champ}>
          {d.periodes.length === 0 && <option value="">Aucun mois facturé</option>}
          {p && !d.periodes.includes(p) && <option value={p}>{ml(p)}</option>}
          {d.periodes.map((x) => <option key={x} value={x}>{ml(x)}</option>)}
        </select>
        <select aria-label="Région de la synthèse" value={zone} onChange={(e) => setZone(e.target.value)} style={champ}>
          <option value="">Toutes les régions</option>{ZONES.map((z) => <option key={z}>{z}</option>)}
        </select>
      </div>
      {k ? (
        <KpiRow expliquer={expliquer ? (i, valeur) => expliquer(explicationSynthese(CLES_SYNTHESE[i], d, valeur, `${ml(p)}${zone ? ` · région ${zone}` : ""}`)) : undefined} items={[
          ["Facturé Sénélec", n(k.facturee_kwh, " kWh"), `${fmtN(k.nb_facturee)} sites facturés sur ${fmtN(k.nb_sites)}`],
          ["Mesuré Snowflake", n(k.efms_kwh, " kWh"), `${fmtN(k.nb_efms)} sites mesurés · Grid, sinon ACM`],
          ["Solaire", n(k.solaire_kwh, " kWh"), k.solaire_cible_kwh != null ? `cible ${n(k.solaire_cible_kwh, " kWh")} · ${fmtN(k.nb_solaire)} sites mesurés` : `${fmtN(k.nb_solaire)} sites mesurés`],
          ["Sites hors target", n(k.hors_target), `au-delà de ± ${d.tolerance_pct} % · dont ${fmtN(k.au_dessus)} au-dessus, sur ${fmtN(k.evalues_target)} évalués`],
          ["Sans target", n(k.sans_target), `${pct(k.sans_target_pct)} des sites du mois${k.target_load_repris ? ` · ${fmtN(k.target_load_repris)} avec un ancien load` : ""}`],
        ]} />
      ) : <StateBox kind="empty">Aucune facture répartie par mois.</StateBox>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 14 }}>
        <Panel title="Lots d'estimation" note="6 derniers mois ; lancement automatique le 2 du mois à 6 h.">
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {d.lots.map((l) => {
              const [c, f] = (l.statut && LOT[l.statut]) || [FT.textMid, FT.slateL];
              return (
                <li key={l.periode} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, padding: "8px 0", borderBottom: `1px solid ${FT.border}`, fontSize: 12.5, color: FT.text }}>
                  <span><b>{ml(l.periode)}</b>{l.total != null && <span style={{ color: FT.textSub }}> · {fmtN(l.total)} sites{l.non_calculables ? `, ${fmtN(l.non_calculables)} non calculables` : ""}</span>}</span>
                  <span style={{ fontSize: 11, fontWeight: 800, padding: "2px 9px", borderRadius: 999, color: c, background: f }}>{l.libelle}</span>
                </li>
              );
            })}
          </ul>
        </Panel>
        <Panel title={`Exceptions à traiter (${fmtN(d.nb_exceptions)})`} style={{ gridColumn: "span 2", minWidth: 0 }}
          note={`Écart de plus de ${d.tolerance_pct} % entre facture et mesure Snowflake, ou entre facture et target ; les plus gros d'abord${d.nb_exceptions > d.exceptions.length ? ` (${d.exceptions.length} affichés)` : ""}. Le diagnostic est une piste à vérifier.`}>
          <Tableau hauteur={300} tetes={[["Site"], ["Facturé", true], ["Snowflake", true], ["Écart Snowflake", true], ["Target", true], ["Écart target", true], ["Piste"], [""]]} vide={d.exceptions.length === 0 && "Aucune exception sur ce mois."}>
            {d.exceptions.map((e) => (
              <tr key={e.site_id}>
                <td style={td}><LienSite id={e.site_id} nom={e.site_name} /></td><td style={tdn}>{n(e.facturee_kwh)}</td><td style={tdn}>{n(e.efms_kwh)}</td>
                <td style={tdn}>{pct(e.ecart_efms_pct, true)}</td><td style={tdn}>{n(e.target_kwh)}</td><td style={tdn}>{pct(e.ecart_target_pct, true)}</td><td style={td}>{e.diagnostic}</td>
                <td style={td}><OuvrirTicket style={bouton} pre={{ source: "CERTIFICATION", site_code: e.site_id, periode: p, probleme: problemeConso(e, p) }}>Ticket</OuvrirTicket></td>
              </tr>
            ))}
          </Tableau>
        </Panel>
      </div>
    </section>
  );
}

// ── Tarifs, puissance & pénalités ───────────────────────────────────────────────────────────────────────────────────────
function TopPenalites({ titre, note, lignes, source, mot }: { titre: string; note: string; lignes: PenaliteLigne[]; source: "PENALITE_COSPHI" | "PENALITE_PUISSANCE"; mot: string }) {
  return (
    <Panel title={titre} note={note}>
      <Tableau hauteur={340} tetes={[["Site"], ["Total payé", true], ["Mois touchés", true], ["Par mois", true], ["% du HT", true], [""]]} vide={lignes.length === 0 && "Aucun site concerné sur la période."}>
        {lignes.map((l) => (
          <tr key={`${l.site_id}-${l.contrat}`}>
            <td style={td}><LienSite id={l.site_id} nom={l.site_name} /></td><td style={{ ...tdn, fontWeight: 800 }}>{fmtN(l.total)}</td><td style={tdn}>{l.nb_mois}</td>
            <td style={tdn}>{fmtN(l.par_mois)}</td><td style={tdn}>{pct(l.pct_ht)}</td>
            <td style={td}><OuvrirTicket style={bouton} pre={{ source, site_code: l.site_id, periode: l.dernier_mois, montant: l.total, probleme: `${mot} sur ${l.nb_mois} mois (contrat ${l.contrat}) : ${fmtN(l.total)} FCFA, dernier mois ${ml(l.dernier_mois)}.` }}>Ticket</OuvrirTicket></td>
          </tr>
        ))}
      </Tableau>
    </Panel>
  );
}

export function SynthesePenalites() {
  const q = useQuery({ queryKey: ["esco", "penalites"], queryFn: fetchPenalitesSynthese, staleTime: 300_000 });
  if (q.isLoading) return <StateBox kind="loading">Synthèse des pénalités…</StateBox>;
  if (q.isError || !q.data) return <StateBox kind="error">Synthèse des pénalités indisponible.</StateBox>;
  const d = q.data, o = d.opportunites;
  if (!d.disponible) return <StateBox kind="empty">Synthèse non disponible : {d.raison}</StateBox>;
  const exporter = () => telechargerExcel(`penalites_${d.de}_${d.a}`, ["Type", "Site", "Nom", "Contrat", "Total payé (FCFA)", "Mois touchés", "Par mois (FCFA)", "% du HT", "Dernier mois"],
    ([["Cos φ", d.malus], ["Prime fixe", d.prime]] as const).flatMap(([t, l]) => l.map((x) => [t, x.site_id, x.site_name, x.contrat, x.total, x.nb_mois, x.par_mois, x.pct_ht, x.dernier_mois])), "Pénalités");
  return (
    <section aria-label="Synthèse des pénalités" style={{ display: "grid", gap: 12 }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: FT.text }}>12 derniers mois facturés : {ml(d.de)} → {ml(d.a)}</h3>
        <button type="button" style={{ ...smallBtn, marginLeft: "auto" }} onClick={exporter}>Exporter les tops (Excel)</button>
      </div>
      <KpiRow items={[
        ["Malus cos φ payé", `${money(d.malus_cosphi)} FCFA`, `${fmtN(d.nb_sites_malus)} sites`],
        ["Bonus cos φ reçu", `${money(d.bonus_cosphi)} FCFA`, "compté à part, non déduit du malus"],
        ["Dépassement de puissance", `${money(d.prime_fixe)} FCFA`, `${fmtN(d.nb_sites_prime)} sites · pénalité de prime fixe`],
        ["Opportunités d'optimisation", o ? fmtN(o.nb) : nd, o ? `${o.gain == null ? "gain n.d." : `${money(o.gain)} FCFA par an`} · simulation du ${dateFr(o.date)}` : "aucune simulation terminée"],
      ]} />
      <div style={deux}>
        <TopPenalites titre="Top malus cos φ" note="Batterie de condensateurs à vérifier en priorité." lignes={d.malus} source="PENALITE_COSPHI" mot="Malus cos φ" />
        <TopPenalites titre="Top dépassements de puissance" note="Puissance souscrite à revoir en priorité." lignes={d.prime} source="PENALITE_PUISSANCE" mot="Pénalité de prime fixe" />
      </div>
    </section>
  );
}

// ── Efficacité : candidats à la prochaine vague ─────────────────────────────────────────────────────────────────────────
export function CandidatsVague() {
  const q = useQuery({ queryKey: ["esco", "candidats"], queryFn: fetchCandidats, staleTime: 300_000 });
  if (q.isLoading) return <StateBox kind="loading">Sites candidats…</StateBox>;
  if (q.isError || !q.data) return <StateBox kind="error">Sites candidats indisponibles.</StateBox>;
  const d = q.data;
  if (!d.disponible) return <StateBox kind="empty">Sites candidats non disponibles : {d.raison}</StateBox>;
  return (
    <Panel title="Sites candidats à la prochaine vague"
      note={`${fmtN(d.nb)} sites facturés au-dessus de la référence de leur typologie sur ${ml(d.periode)}, sans baisse déjà détectée ; les ${d.lignes.length} plus gros écarts. Gain indicatif : écart du mois × 12 × coût du kWh.`}>
      <Tableau tetes={[["Site"], ["Typologie"], ["Conso du mois", true], ["Référence", true], ["Écart", true], ["Gain potentiel / an", true], [""]]} vide={d.lignes.length === 0 && "Aucun site au-dessus de sa référence."}>
        {d.lignes.map((l) => (
          <tr key={l.site_id}>
            <td style={td}><LienSite id={l.site_id} nom={l.site_name} /></td><td style={td}>{l.typologie ?? nd}</td><td style={tdn}>{fmtN(l.conso_kwh)} kWh</td><td style={tdn}>{fmtN(l.reference_kwh)} kWh</td>
            <td style={tdn}>{pct(l.ecart_pct, true)}</td><td style={{ ...tdn, fontWeight: 800 }}>{l.gain_an == null ? nd : `${fmtN(l.gain_an)} F`}</td>
            <td style={td}><OuvrirTicket style={bouton} pre={{ source: "TARIF_OPTIMISABLE", site_code: l.site_id, periode: d.periode, montant: l.gain_an,
              probleme: `Efficacité énergétique à planifier : ${fmtN(l.conso_kwh)} kWh sur ${ml(d.periode)} pour une référence de ${fmtN(l.reference_kwh)} kWh (${pct(l.ecart_pct, true)}).` }}>Planifier</OuvrirTicket></td>
          </tr>
        ))}
      </Tableau>
    </Panel>
  );
}

// ── Référentiel sites : écarts entre sources ────────────────────────────────────────────────────────────────────────────
export function EcartsReferentiel() {
  const [ouvert, setOuvert] = useState(false);
  const q = useQuery({ queryKey: ["esco", "referentiel"], queryFn: fetchEcartsReferentiel, staleTime: 300_000 });
  if (q.isLoading) return <StateBox kind="loading">Comparaison des sources…</StateBox>;
  if (q.isError || !q.data) return <StateBox kind="error">Comparaison des sources indisponible.</StateBox>;
  const d = q.data;
  const inconnus = d.lignes.reduce((s, l) => s + (l.inconnus ?? 0), 0);
  return (
    <Panel title="Un site, un seul comptage : écarts entre les sources"
      note={`${fmtN(d.nb_sites)} sites au référentiel · ${fmtN(inconnus)} identifiants inconnus dans les autres sources · contrats sans Site_ID : ${n(d.contrats_sans_site)} · typologie renseignée : ${pct(d.typologie_renseignee_pct)}.`}>
      <button type="button" aria-expanded={ouvert} style={smallBtn} onClick={() => setOuvert(!ouvert)}>{ouvert ? "Masquer le détail" : "Voir le détail par source, région et valeur"}</button>
      {ouvert && (
        <div style={{ display: "grid", gap: 14, marginTop: 12 }}>
          <Tableau tetes={[["Source"], ["Sites", true], ["Inconnus du référentiel", true], ["Du référentiel, absents ici", true], ["Exemples d'inconnus"], ["État"]]}>
            {d.lignes.map((l) => (
              <tr key={l.source}><td style={{ ...td, fontWeight: 700 }}>{l.source}</td><td style={tdn}>{n(l.nb)}</td><td style={tdn}>{n(l.inconnus)}</td><td style={tdn}>{n(l.absents)}</td>
                <td style={{ ...td, whiteSpace: "normal", color: FT.textMid }}>{l.exemples.join(", ") || "—"}</td><td style={td}><Etat e={l.etat} /></td></tr>
            ))}
          </Tableau>
          <div style={deux}>
            <div>
              <h4 style={{ margin: "0 0 8px", fontSize: 13, color: FT.text }}>Code de site → région</h4>
              <Tableau hauteur={320} tetes={[["Code"], ["Région"], ["Sites", true], ["Zones différentes trouvées"]]}>
                {d.regions.map((r) => (
                  <tr key={r.code}><td style={{ ...td, fontWeight: 800 }}>{r.code}</td><td style={td}>{r.region}</td><td style={tdn}>{fmtN(r.nb_sites)}</td>
                    <td style={{ ...td, color: r.autres_zones.length ? FT.orange : FT.textSub }}>{r.autres_zones.map((z) => `${z.zone} (${z.nb})`).join(", ") || "aucune"}</td></tr>
                ))}
              </Tableau>
            </div>
            <div>
              <h4 style={{ margin: "0 0 8px", fontSize: 13, color: FT.text }}>Valeurs à fusionner (même sens, écriture différente)</h4>
              <Tableau hauteur={320} tetes={[["Champ"], ["Écritures trouvées"], ["Proposée"], ["Sites", true]]} vide={d.a_fusionner.length === 0 && "Aucune écriture en double."}>
                {d.a_fusionner.map((f) => (
                  <tr key={f.champ + f.proposee}><td style={td}>{f.champ}</td><td style={{ ...td, whiteSpace: "normal" }}>{f.valeurs.map((v) => `${v.valeur} (${v.nb})`).join(" · ")}</td><td style={{ ...td, fontWeight: 700 }}>{f.proposee}</td><td style={tdn}>{fmtN(f.nb_sites)}</td></tr>
                ))}
              </Tableau>
            </div>
          </div>
          <p style={{ margin: 0, fontSize: 12, color: FT.textSub }}>Lecture seule : la correction se fait dans Gestion des sites, rien n'est modifié ici.</p>
        </div>
      )}
    </Panel>
  );
}
