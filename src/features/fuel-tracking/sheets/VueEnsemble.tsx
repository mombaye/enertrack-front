// Vue Analyste — onglet « Vue d'ensemble » (maquette PO-1 v2 du Fuel Manager, proposition épurée du 22/12/2026 :
// structure de la maquette, style de l'application, sans texte d'aide). Toutes les valeurs viennent de l'API (bloc vue_ensemble),
// calculées sur les mêmes lignes que le tableau ; null = n.d., jamais 0.
import { Fragment } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { MotifSansConso, VueEnsembleData, VueIndicateur } from "@/services/fuelTracking";
import { FT } from "../theme";
import { ChaineBadge } from "./ChaineBadge";

const nf = (v: number | null | undefined, unite = "L") => (v === null || v === undefined ? "n.d."
  : unite === "%" ? `${Math.round(v).toLocaleString("fr-FR")} %` : `${Math.round(v).toLocaleString("fr-FR")}${unite ? ` ${unite}` : ""}`);
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const moisLong = (m: string) => new Date(`${m.slice(0, 7)}-01T00:00:00`).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
const moisLib = (m: string) => { const [y, n] = m.split("-").map(Number); return `${MOIS[n - 1]} ${y}`; };
// Codes visuels de Suivi Stock : cartes blanches, titres de section en capitales bleu marine, chiffres en gras.
const card = { border: `1px solid ${FT.border}`, background: FT.card, borderRadius: FT.radius, boxShadow: FT.shadow, padding: "14px 16px" } as const;
const titre = { fontSize: 12, fontWeight: 800, color: FT.navy, letterSpacing: ".02em", textTransform: "uppercase" } as const;
const ETAT: Record<string, { color: string; lib: string }> = {
  fait: { color: FT.green, lib: "fait" }, en_cours: { color: FT.blue, lib: "en cours" }, a_venir: { color: FT.textSub, lib: "à venir" },
};

const TON: Record<string, string> = { vol_probable_l: FT.red };

const SANS_CONSO = "sites-sans-conso";

function Indicateur({ i, onVole, p }: { i: VueIndicateur; onVole?: () => void; p?: VueEnsembleData["perimetre"] }) {
  const sub: string[] = [];
  // P1-1 : mois clôturé, le chiffre reçu par la Finance est affiché ; le calcul d'EnerTrack est dit à part, avec son nom
  if (i.origine === "cloture") sub.push("clôture reçue par la Finance");
  if (i.origine === "calcul_test") sub.push(i.calcul_test_libelle ?? "Calcul EnerTrack (test)");
  if (i.calcul_test_l != null) sub.push(`${i.calcul_test_libelle ?? "Calcul EnerTrack (test)"} : ${nf(i.calcul_test_l)}`);
  if (i.ecart_mois_precedent != null) sub.push(`${i.ecart_mois_precedent > 0 ? "+" : "−"}${nf(Math.abs(i.ecart_mois_precedent))} vs mois précédent`);
  // Conso du mois : « calculés sur le parc » ; les sites sans conso ont leur tableau juste en dessous, avec le motif et quoi faire
  const sansConso = i.cle === "conso_variation_l" && i.valeur != null && p?.exclus.length ? i.sites_nd ?? 0 : 0;
  if (i.sites != null) sub.push(sansConso ? `${i.sites.toLocaleString("fr-FR")} sites calculés sur ${p!.sites.toLocaleString("fr-FR")}` : `${i.sites.toLocaleString("fr-FR")} sites`);
  if (i.ecart_l != null) sub.push(`écart ${nf(i.ecart_l)}`);
  if (i.precedent != null && i.ecart_mois_precedent == null) sub.push(`mois précédent ${nf(i.precedent)}`);
  // P1-11 : jamais un « n.d. » sans son motif et le nombre de sites concernés
  if (!sansConso && i.motif_nd && (i.valeur == null || (i.sites_nd ?? 0) > 0)) sub.push(`${i.valeur == null ? "n.d." : `${(i.sites_nd ?? 0).toLocaleString("fr-FR")} site(s) non calculables`} · ${i.motif_nd}`);
  const cliquable = !!onVole && i.cle === "vol_probable_l";
  return (
    <div role={cliquable ? "button" : undefined} tabIndex={cliquable ? 0 : undefined} onClick={cliquable ? onVole : undefined}
      onKeyDown={cliquable ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onVole!(); } } : undefined}
      title={i.definition} style={{ ...card, padding: "12px 14px", minWidth: 0, cursor: cliquable ? "pointer" : "default" }}>
      <div style={{ fontSize: 10.5, fontWeight: 800, color: FT.textSub, letterSpacing: ".04em", textTransform: "uppercase" }}>{i.libelle}<ChaineBadge chaine={i.chaine} /></div>
      <div style={{ fontSize: 24, fontWeight: 800, color: i.valeur == null ? FT.textSub : TON[i.cle] ?? FT.text, fontVariantNumeric: "tabular-nums", margin: "4px 0 2px" }}>{nf(i.valeur, i.unite)}</div>
      {sub.map((x) => <div key={x} style={{ fontSize: 11.5, color: FT.textMid }}>{x}</div>)}
      {sansConso > 0 && <button type="button" onClick={() => document.getElementById(SANS_CONSO)?.scrollIntoView({ behavior: "smooth", block: "center" })}
        style={{ border: "none", background: "none", padding: 0, marginTop: 2, color: FT.blue, fontSize: 11.5, fontWeight: 700, cursor: "pointer", textAlign: "left" }}>
        {sansConso.toLocaleString("fr-FR")} sans conso : voir pourquoi</button>}
    </div>
  );
}

const SERIES: Array<[string, string, string]> = [
  ["conso_theorique_l", "Conso théorique", FT.navy], ["conso_variation_l", "Conso par variation de stock", FT.blue], ["livraisons_l", "Livraisons", "#9DB7E8"],
];

/** Évolution sur 6 mois des volumes du parc (historiques renvoyés par l'API avec chaque indicateur ; mois non calculé = barre absente). */
export function Evolution({ data, nbMois = 6 }: { data: VueEnsembleData; nbMois?: number }) {
  const parCle = Object.fromEntries(data.indicateurs.map((i) => [i.cle, i]));
  const series = SERIES.filter(([cle]) => parCle[cle]);
  const tous = parCle[series[0]?.[0]]?.historique.map((h) => h.mois) ?? [];
  const debut = Math.max(0, tous.length - nbMois);   // derniers mois seulement (Dashboard : 3)
  const mois = tous.slice(debut);
  if (!series.length || !mois.length) return null;
  // seules les barres marquées par l'API sont un calcul de test : les autres barres du même mois peuvent être celles de la clôture
  const test = mois.map((m, k) => ({ m, noms: series.filter(([cle]) => parCle[cle].historique[debut + k]?.origine === "calcul_test").map(([, nom]) => nom) })).filter((x) => x.noms.length);
  const lignes = mois.map((m, k) => ({ mois: moisLib(m), ...Object.fromEntries(series.map(([cle]) => [cle, parCle[cle].historique[debut + k]?.valeur ?? null])) }));
  return (
    <section aria-label={`Évolution sur ${nbMois} mois`} style={card}>
      <div style={{ ...titre, marginBottom: 10 }}>Évolution sur {nbMois} mois — conso théorique, variation de stock et livraisons [L]</div>
      <div style={{ height: 230 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={lignes} barGap={3} barCategoryGap="22%" margin={{ top: 4, right: 8, bottom: 0, left: 8 }}>
            <CartesianGrid vertical={false} stroke={FT.border} />
            <XAxis dataKey="mois" tickLine={false} axisLine={false} tick={{ fontSize: 11.5, fill: FT.textSub }} />
            <YAxis tickLine={false} axisLine={false} width={64} tick={{ fontSize: 11, fill: FT.textSub }} tickFormatter={(v: number) => v.toLocaleString("fr-FR")} />
            <Tooltip cursor={{ fill: "rgba(15,23,42,.04)" }} formatter={(v) => (v == null ? "n.d." : `${Math.round(Number(v)).toLocaleString("fr-FR")} L`)}
                     contentStyle={{ borderRadius: 8, border: `1px solid ${FT.border}`, fontSize: 12 }} />
            <Legend iconType="square" iconSize={10} wrapperStyle={{ fontSize: 12, color: FT.textMid }} />
            {series.map(([cle, nom, couleur]) => <Bar key={cle} dataKey={cle} name={nom} fill={couleur} radius={[3, 3, 0, 0]} />)}
          </BarChart>
        </ResponsiveContainer>
      </div>
      {test.length > 0 && <div role="note" style={{ fontSize: 11.5, color: FT.textSub, marginTop: 6 }}>{test.map((x) => (x.noms.length === series.length ? moisLib(x.m) : `${moisLib(x.m)}, ${x.noms.join(" et ").toLowerCase()}`)).join(" ; ")} : calcul EnerTrack (test), pas un chiffre de la clôture reçue par la Finance.</div>}
    </section>
  );
}

/** Étapes de la clôture du mois, en schéma de flux (fenêtre « Avancement de la clôture » du bandeau, 22/12/2026) :
 *  une carte par étape reliée par des flèches, l'état de chaque étape vient de l'API (fait / en cours / à venir). */
export function Fleche({ actif, couleur }: { actif: boolean; couleur?: string }) {
  const c = couleur ?? (actif ? FT.blue : "#C9D1DD");
  return (
    <svg aria-hidden width="100%" height="24" viewBox="0 0 40 24" preserveAspectRatio="none" style={{ alignSelf: "center", minWidth: 26 }}>
      <line x1="2" y1="12" x2="30" y2="12" stroke={c} strokeWidth="2.5" strokeDasharray={actif ? undefined : "4 3"} />
      <path d="M28 5 L38 12 L28 19 Z" fill={c} />
    </svg>
  );
}

/** compact : version étroite (vue Direction, à côté de « Écarts à expliquer ») — mêmes cartes et flèches, plus petites. */
export function EtapesCloture({ data, compact = false }: { data: VueEnsembleData; compact?: boolean }) {
  const n = data.cloture.length;
  const faites = data.cloture.filter((e) => e.etat === "fait").length;
  const enCours = data.cloture.filter((e) => e.etat === "en_cours").length;
  const pct = n ? Math.round(((faites + enCours * 0.5) / n) * 100) : 0;
  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: FT.textMid, marginBottom: 6 }}>
          <span><b style={{ color: FT.text }}>{faites}</b> terminée{faites > 1 ? "s" : ""} · <b style={{ color: FT.blue }}>{enCours}</b> en cours · <b style={{ color: FT.text }}>{n - faites - enCours}</b> à venir</span>
          <span style={{ fontWeight: 800, color: FT.navy }}>{n} étapes</span>
        </div>
        <div aria-hidden style={{ height: 8, borderRadius: 8, background: FT.slateL, overflow: "hidden" }}>
          <div style={{ width: `${pct}%`, height: "100%", background: `linear-gradient(90deg, ${FT.green}, ${FT.blue})`, borderRadius: 8 }} />
        </div>
      </div>
      <ol aria-label={`Clôture de ${moisLib(data.mois)}`}
        style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", alignItems: "stretch",
                 gridTemplateColumns: data.cloture.map((_, k) => (k ? `${compact ? 20 : 34}px minmax(0,1fr)` : "minmax(0,1fr)")).join(" ") }}>
        {data.cloture.map((e, k) => {
          const st = ETAT[e.etat] ?? ETAT.a_venir;
          const actif = e.etat !== "a_venir";
          const fait = e.etat === "fait";
          return (
            <Fragment key={e.cle}>
              {k > 0 && <li aria-hidden style={{ display: "flex" }}><Fleche actif={actif} /></li>}
              <li style={{ display: "grid", gap: compact ? 6 : 8, alignContent: "start", justifyItems: "center", textAlign: "center", padding: compact ? "12px 6px 10px" : "16px 12px 14px",
                           borderRadius: 14, border: `1.5px ${actif ? "solid" : "dashed"} ${actif ? st.color : "#C9D1DD"}`,
                           background: actif ? (fait ? "rgba(22,163,74,.06)" : "rgba(29,95,224,.06)") : FT.card,
                           boxShadow: e.etat === "en_cours" ? `0 0 0 4px rgba(29,95,224,.10)` : "none" }}>
                <span aria-hidden style={{ width: compact ? 30 : 40, height: compact ? 30 : 40, borderRadius: 40, display: "grid", placeItems: "center", fontWeight: 800, fontSize: compact ? 13 : 15,
                                           background: actif ? st.color : FT.slateL, color: actif ? "#fff" : FT.textSub }}>{k + 1}</span>
                <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: ".04em", textTransform: "uppercase", padding: "2px 8px", borderRadius: 999,
                               color: actif ? st.color : FT.textSub, background: actif ? "#fff" : FT.slateL, border: `1px solid ${actif ? st.color : FT.border}` }}>
                  {st.lib}</span>
                <span style={{ fontSize: compact ? 12.5 : 14, fontWeight: 800, color: FT.text, lineHeight: 1.25 }}>{e.libelle}</span>
                <span style={{ fontSize: compact ? 11.5 : 12, color: FT.textSub, lineHeight: 1.35 }}>{e.detail}</span>
              </li>
            </Fragment>
          );
        })}
      </ol>
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 11.5, color: FT.textSub, justifyContent: "center" }}>
        {(["fait", "en_cours", "a_venir"] as const).map((k) => (
          <span key={k} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <i style={{ width: 10, height: 10, borderRadius: 10, background: k === "a_venir" ? "#C9D1DD" : ETAT[k].color }} />{ETAT[k].lib}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Sites sans conso : une ligne par motif, ce qu'il faut faire, et la liste des sites au clic. La somme des lignes est le total. */
function SitesSansConso({ exclus }: { exclus: MotifSansConso[] }) {
  const total = exclus.reduce((s, x) => s + x.sites, 0);
  return (
    <section id={SANS_CONSO} aria-label="Sites sans conso" style={card}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
        <div style={titre}>Sites sans conso : {total.toLocaleString("fr-FR")}</div>
        <span style={{ fontSize: 12, color: FT.textSub }}>n.d., jamais comptés comme 0 L</span>
      </div>
      <ul style={{ listStyle: "none", margin: "8px 0 0", padding: 0 }}>
        {exclus.map((x) => (
          <li key={x.motif} style={{ display: "flex", gap: 14, padding: "10px 0", borderTop: `1px solid ${FT.border}`, fontSize: 13, lineHeight: 1.45 }}>
            <b style={{ minWidth: 34, textAlign: "right", fontSize: 18, lineHeight: 1.1, color: FT.navy, fontVariantNumeric: "tabular-nums" }}>{x.sites.toLocaleString("fr-FR")}</b>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, color: FT.text }}>{x.titre ?? x.motif}</div>
              {x.a_faire && <div style={{ color: FT.textMid }}>À faire : {x.a_faire}</div>}
              {!!x.ids?.length && <details>
                <summary style={{ cursor: "pointer", color: FT.blue, fontSize: 12, fontWeight: 600 }}>{x.sites > 1 ? "Voir les sites" : "Voir le site"}</summary>
                <div style={{ fontSize: 12, color: FT.textMid, marginTop: 4, overflowWrap: "anywhere" }}>{x.ids.join(", ")}{x.sites > x.ids.length ? ` et ${(x.sites - x.ids.length).toLocaleString("fr-FR")} autre(s)` : ""}</div>
              </details>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Un seul périmètre par période, avec le détail des sites exclus (28/12/2026). */
export function Perimetre({ p }: { p: NonNullable<VueEnsembleData["perimetre"]> }) {
  const n = (x: number) => x.toLocaleString("fr-FR");
  return (
    <>
    <section aria-label="Périmètre de la période" style={{ ...card, fontSize: 12.5, color: FT.textMid, display: "grid", gap: 4 }}>
      <div><b style={{ color: FT.text }}>Périmètre : {n(p.sites)} sites</b>, dont {n(p.calcules)} calculés. Le même calcul sert à toute la page.</div>
      {p.hors_tableau > 0 && <div>Dont {n(p.hors_tableau)} {p.hors_tableau_note}.</div>}
      {!!p.hors_chaine?.sites && <div>À part, hors du décompte : {n(p.hors_chaine.sites)} site(s) du tableau que la chaîne de stock ne suit pas ({p.hors_chaine.motifs.map((x, k) =>
        <span key={x.motif} title={x.ids?.join(", ")}>{k > 0 ? " · " : ""}{n(x.sites)} {x.motif}{x.ids && x.sites <= 5 ? ` : ${x.ids.join(", ")}` : ""}</span>)}).</div>}
      {!!p.hors_ge?.sites && <div>Livraisons sur sites sans GE ni cuve, hors conso ESCO : {n(Math.round(p.hors_ge.litres))} L sur {n(p.hors_ge.sites)} site(s).</div>}
      {p.sites_boostes > 0 && <div>À part : {n(p.sites_boostes)} site(s) boosté(s) par GE mobile.</div>}
    </section>
    {p.exclus.length > 0 && <SitesSansConso exclus={p.exclus} />}
    </>
  );
}

/** Sites en variation négative. Moteur unique : leur conso est n.d., ils sont donc comptés dans la qualité des données. */
export const variationsNegatives = (d: VueEnsembleData | null | undefined): number | null => (!d ? null
  : (d.certification.type ? d.qualite?.find((q) => q.drill === "negatives")?.sites : undefined) ?? d.certification.non_certifies.variation_negative);

export function VueEnsemble({ data, onDrill, onCertification }: { data: VueEnsembleData | null | undefined; onDrill?: (cle: "cert" | "ecart" | "neg" | "ncalc" | "vole") => void; onCertification?: () => void }) {
  if (!data) return <div role="status" style={{ ...card, fontSize: 12.5, color: FT.textSub }}>Vue d'ensemble en cours de calcul…</div>;
  const c = data.certification;
  const pct = c.pct_certifies ?? 0;
  const an = c.certifies == null ? c.analyse : undefined;      // A1 : période d'analyse, jamais présentée comme certifiée
  const maxBilan = Math.max(1, ...data.bilan.lignes.filter((l) => !l.controle).map((l) => Math.abs(l.valeur ?? 0)));
  const nNeg = variationsNegatives(data) ?? 0;
  const ligneCert = (lib: string, n: number | null, color: string, cle?: "cert" | "ecart" | "neg" | "ncalc") => (
    <button key={lib} type="button" disabled={!cle || !onDrill} onClick={cle && onDrill ? () => onDrill(cle) : undefined}
      style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, width: "100%", padding: "7px 0", border: "none",
               borderBottom: `1px solid ${FT.border}`, background: "none", cursor: cle && onDrill ? "pointer" : "default", fontSize: 13, color: FT.text, textAlign: "left" }}>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 9 }}><span aria-hidden style={{ width: 8, height: 8, borderRadius: 8, background: color }} />{lib}</span>
      <b style={{ fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>{n == null ? "n.d." : n.toLocaleString("fr-FR")}</b>
    </button>
  );
  return (
    <div style={{ display: "grid", gap: 14 }}>
      {/* 6 indicateurs */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 12 }}>
        {data.indicateurs.map((i) => <Indicateur key={i.cle} i={i} p={data.perimetre} onVole={onDrill ? () => onDrill("vole") : undefined} />)}
      </div>

      {data.perimetre && <Perimetre p={data.perimetre} />}

      <section aria-label="Avancement de la clôture" style={card}>
        <div style={{ ...titre, marginBottom: 14 }}>Avancement de la clôture — {moisLong(data.mois)}</div>
        <EtapesCloture data={data} />
      </section>

      <Evolution data={data} />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(330px, 1fr))", gap: 14, alignItems: "start" }}>
        {/* Certification */}
        <section aria-label={`${an ? "Écarts" : "Certification"} des ${c.sites} sites`} style={card}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
            <div style={titre}>{an ? "Écarts" : "Certification"} des {c.sites.toLocaleString("fr-FR")} sites</div>
            {onCertification && <button type="button" onClick={onCertification} title={c.regle}
              style={{ border: "none", background: "none", color: FT.blue, fontSize: 12.5, fontWeight: 600, cursor: "pointer", padding: 0 }}>Voir les règles</button>}
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, margin: "10px 0 6px" }}>
            <span style={{ fontSize: 28, fontWeight: 700, color: FT.text }}>{an ? an.dans_seuil.toLocaleString("fr-FR") : c.pct_certifies == null ? "n.d." : `${pct} %`}</span>
            <span style={{ fontSize: 12.5, color: FT.textSub }}>{an ? `dans le seuil sur ${(an.dans_seuil + an.hors_seuil).toLocaleString("fr-FR")} écart(s) mesurable(s)` : "certifiés"}</span>
          </div>
          {data.bilan.calcul_test_libelle && !an && <div role="note" style={{ fontSize: 12, color: FT.textMid, marginBottom: 6 }}>{data.bilan.calcul_test_libelle}</div>}
          {c.certifies == null && c.motif && <div role="note" style={{ fontSize: 12, color: FT.textMid, marginBottom: 6 }}>{c.motif}</div>}
          <div aria-hidden style={{ display: "flex", height: 8, borderRadius: 4, overflow: "hidden", background: "#EEF1F5", marginBottom: 8 }}>
            {(an ? [[an.dans_seuil, FT.green], [an.hors_seuil, FT.red], [an.non_certifiables ?? 0, "#93A8D6"], [an.non_mesurables, FT.orange], [an.non_calculables, "#C9D1DD"]]
              : [[c.certifies ?? 0, FT.green], [c.non_certifies.ecart, FT.red], [c.non_certifies.variation_negative, FT.orange], [c.non_calculables.total, "#C9D1DD"]]).map(([n, col], k) => (
              <div key={k} style={{ width: `${c.sites ? (100 * (n as number)) / c.sites : 0}%`, background: col as string }} />
            ))}
          </div>
          {an ? <>
            {ligneCert("Écart dans le seuil", an.dans_seuil, FT.green)}
            {ligneCert("Écart hors seuil", an.hors_seuil, FT.red)}
            {ligneCert("Non certifiable · relevé estimé ou livraison non confirmée", an.non_certifiables ?? 0, "#93A8D6")}
            {ligneCert("Non mesurable · fin estimée, sans relevé réel", an.non_mesurables, FT.orange)}
            {ligneCert("Non calculables", an.non_calculables, "#C9D1DD")}
          </> : <>
          {ligneCert("Certifiés automatiquement", c.certifies, FT.green, "cert")}
          {ligneCert("Non certifiés · écart hors seuil", c.non_certifies.ecart, FT.red, "ecart")}
          {ligneCert("Non certifiés · variation négative", c.non_certifies.variation_negative, FT.orange, "neg")}
          {ligneCert(c.par_statut ? "Non certifiables ou période ouverte" : "Non calculables", c.non_calculables.total, "#C9D1DD", "ncalc")}
          {ligneCert("dont certifiés manuellement", c.certifies_manuellement, "transparent")}
          </>}
        </section>

        {/* Bilan matière */}
        <section aria-label="Bilan matière de la période" style={card} title={data.bilan.note}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, marginBottom: 8 }}>
            <div style={titre}>Bilan matière de la période<ChaineBadge chaine={data.bilan.chaine} /></div>
            <span style={{ fontSize: 12, color: FT.textSub }}>litres{data.bilan.sites_calcules != null ? ` · ${data.bilan.sites_calcules.toLocaleString("fr-FR")} sites calculés` : data.bilan.sites_ge != null ? ` · ${data.bilan.sites_ge.toLocaleString("fr-FR")} sites avec GE` : ""}</span>
          </div>
          {data.bilan.calcul_test_libelle && <div role="note" style={{ fontSize: 12, color: FT.orange, fontWeight: 700, marginBottom: 6 }}>{data.bilan.calcul_test_libelle}</div>}
          <table style={{ borderCollapse: "collapse", width: "100%" }}>
            <tbody>
              {data.bilan.lignes.map((l) => (
                <tr key={l.cle} style={{ borderTop: l.total || l.controle ? `1px solid ${FT.border}` : undefined }}>
                  <td style={{ padding: "5px 0", fontSize: 12.5, color: FT.text, fontWeight: l.total ? 600 : 400, whiteSpace: "nowrap" }}>
                    <span style={{ display: "inline-block", width: 14, color: FT.textSub }}>{l.signe}</span>{l.libelle}
                  </td>
                  <td style={{ padding: "5px 8px", width: "32%" }}>
                    {!l.controle && l.valeur != null && (
                      <div style={{ height: 6, borderRadius: 3, background: l.total ? FT.navy : "#D5DDEA", width: `${(100 * Math.abs(l.valeur)) / maxBilan}%` }} />
                    )}
                  </td>
                  <td style={{ padding: "5px 0", fontSize: 12.5, textAlign: "right", fontWeight: l.total ? 700 : 500, fontVariantNumeric: "tabular-nums",
                    color: l.valeur == null ? FT.textSub : l.controle && Math.abs(l.valeur) >= 0.5 ? FT.orange : FT.text }}>{nf(l.valeur, "")}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.bilan.a_part && <div role="note" style={{ fontSize: 12, color: FT.textMid, marginTop: 8 }}>{data.bilan.a_part.libelle} : {nf(data.bilan.a_part.stock_initial_l, "L")} de stock au 1er,
            {" "}{nf(data.bilan.a_part.livree_l, "L")} livrés, {nf(data.bilan.a_part.autre_l, "L")} de rajouts − retraits.</div>}
        </section>

        {/* Qualité des données */}
        <section aria-label="Qualité des données" style={card}>
          <div style={{ ...titre, marginBottom: 8 }}>Qualité des données</div>
          {data.qualite.map((x) => (
            <div key={x.libelle} style={{ padding: "6px 0" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12.5 }}>
                <span style={{ color: FT.text }}>{x.libelle}</span>
                <span style={{ fontWeight: 600, color: x.drill ? FT.orange : FT.text, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                  {x.pct != null ? `${x.pct} %` : `${x.sites.toLocaleString("fr-FR")} sites`}
                </span>
              </div>
              {x.pct != null && <div title={`${x.sites} / ${x.total} sites`} style={{ height: 6, borderRadius: 3, background: "#EEF1F5", marginTop: 5 }}>
                <div style={{ height: 6, borderRadius: 3, width: `${x.pct}%`, background: x.pct >= 80 ? FT.green : x.pct >= 50 ? FT.orange : FT.red }} />
              </div>}
            </div>
          ))}
          {nNeg > 0 && onDrill && (
            <button type="button" onClick={() => onDrill("neg")}
              style={{ marginTop: 8, border: "none", background: "none", padding: 0, color: FT.blue, fontSize: 12.5, fontWeight: 600, cursor: "pointer" }}>
              {nNeg.toLocaleString("fr-FR")} {nNeg > 1 ? "variations négatives" : "variation négative"} à corriger
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
