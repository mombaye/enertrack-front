// Maquette « Suivis Consommations » (dossier SPEC_EnerTrack_Addendum, v1.1 du 17/12/2026), demande du 18/12/2026 :
// interface seulement, style de l'application. Aucune règle de calcul ici : chaque chiffre est une valeur de l'API
// (vue_ensemble, kpis_closing, statuts déjà calculés par site) ou un simple comptage / une somme de ces valeurs.
// Une valeur absente s'affiche « n.d. », jamais 0.
import { Fragment, useMemo, useState, type ReactNode } from "react";
import type { ConsoResponse, ConsoRow, VueEnsembleData } from "@/services/fuelTracking";
import { FT } from "../theme";

type Alerte = "Conforme" | "En écart" | "Variation négative" | null | undefined;

const fr = (v: number | null | undefined, unite = "L") =>
  v === null || v === undefined || !Number.isFinite(v) ? "n.d." : `${Math.round(v).toLocaleString("fr-FR")}${unite ? ` ${unite}` : ""}`;
const pct = (n: number, d: number) => (d ? `${Math.round((100 * n) / d)} %` : "n.d.");
const card = { border: FT.borderCrisp, background: FT.card, borderRadius: 14, boxShadow: FT.shadow, padding: "12px 14px" } as const;
const th = { textAlign: "left" as const, fontSize: 11, fontWeight: 800, color: FT.textSub, textTransform: "uppercase" as const, padding: "6px 8px", borderBottom: `1px solid ${FT.border}` };
const td = { fontSize: 12.5, padding: "6px 8px", borderBottom: `1px solid ${FT.border}`, color: FT.text };
const num = { ...td, textAlign: "right" as const, fontVariantNumeric: "tabular-nums" as const };

function Titre({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ fontSize: 14, fontWeight: 800, color: FT.text }}>{children}</div>
      {sub && <div style={{ fontSize: 12, color: FT.textSub, marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

function Kpi({ label, value, sub, tone = FT.navy }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div style={{ ...card, minWidth: 0 }}>
      <div style={{ fontSize: 11, fontWeight: 800, color: FT.textSub, textTransform: "uppercase" }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 800, color: tone, marginTop: 4 }}>{value}</div>
      {sub && <div style={{ fontSize: 11.5, color: FT.textSub, marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

const grid = (min = 200) => ({ display: "grid", gridTemplateColumns: `repeat(auto-fit, minmax(${min}px, 1fr))`, gap: 10 }) as const;

/** Bandeau affiché quand la liste de tous les sites n'est pas (encore) là ou qu'elle est tronquée par la borne serveur. */
export function EtatTousSites({ loading, error, rows, total }: { loading: boolean; error: boolean; rows: ConsoRow[] | undefined; total: number | undefined }) {
  if (loading && !rows) return <div style={{ ...card, color: FT.textSub, fontSize: 12.5 }}>Chargement de tous les sites de la période…</div>;
  if (error && !rows) return <div role="alert" style={{ ...card, color: FT.red, fontSize: 12.5 }}>Liste des sites indisponible : cette vue ne peut pas être affichée.</div>;
  if (rows && total != null && rows.length < total)
    return <div role="note" style={{ ...card, background: FT.orangeL, fontSize: 12.5 }}>Vue calculée sur {rows.length.toLocaleString("fr-FR")} sites sur {total.toLocaleString("fr-FR")} (limite de 1 000 sites par lecture) : resserrer les filtres.</div>;
  return null;
}

// ─────────────────────────────── Vue Analyste : onglet « Certification » ───────────────────────────────
export function OngletCertification({ vue, rows, onSite }: { vue: VueEnsembleData | null | undefined; rows: ConsoRow[] | undefined; onSite: (r: ConsoRow) => void }) {
  const c = vue?.certification;
  const [choix, setChoix] = useState<string | null>(null);
  if (!c) return <div style={{ ...card, color: FT.textSub }}>Certification non disponible pour cette période.</div>;
  const lignes: Array<[string, number, string, string, string]> = [
    ["Certifiés", c.certifies, FT.green, FT.greenL, "CERTIFIE"],
    ["Non certifiés · écart hors seuil", c.non_certifies.ecart, FT.red, FT.redL, "NON_CERTIFIE"],
    ["Non certifiés · variation négative", c.non_certifies.variation_negative, FT.red, FT.redL, "NON_CERTIFIE"],
    ["Non calculables · sans conso théorique", c.non_calculables.sans_theorique, FT.textMid, FT.cardAlt, "NON_CALCULABLE"],
    ["Non calculables · sans variation", c.non_calculables.sans_variation, FT.textMid, FT.cardAlt, "NON_CALCULABLE"],
  ];
  const statutChoisi = lignes.find((l) => l[0] === choix)?.[4];
  const sites = (rows ?? []).filter((r) => r.analyse_variation?.certification?.statut === statutChoisi);
  return (
    <section aria-label="Certification" style={{ display: "grid", gap: 10 }}>
      <div style={grid(180)}>
        <Kpi label="Sites" value={c.sites.toLocaleString("fr-FR")} />
        <Kpi label="Certifiés" value={c.certifies.toLocaleString("fr-FR")} sub={c.pct_certifies != null ? `${Math.round(c.pct_certifies)} % des sites` : "n.d."} tone={FT.green} />
        <Kpi label="Non certifiés" value={c.non_certifies.total.toLocaleString("fr-FR")} tone={FT.red} />
        <Kpi label="Non calculables" value={c.non_calculables.total.toLocaleString("fr-FR")} sub="donnée manquante, séparée des non certifiés" tone={FT.textMid} />
        <Kpi label="Certifiés manuellement" value={c.certifies_manuellement == null ? "n.d." : c.certifies_manuellement.toLocaleString("fr-FR")} />
      </div>
      <div style={card}>
        <Titre sub={<>Règle : {c.regle}</>}>Certification des {c.sites.toLocaleString("fr-FR")} sites</Titre>
        <div aria-hidden style={{ display: "flex", height: 14, borderRadius: 7, overflow: "hidden", background: FT.cardAlt, marginBottom: 10 }}>
          {lignes.map(([lib, n, col]) => n > 0 && <div key={lib} title={`${lib} : ${n}`} style={{ width: `${(100 * n) / Math.max(1, c.sites)}%`, background: col, opacity: lib.includes("calculables") ? 0.35 : 1 }} />)}
        </div>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th style={th}>Statut</th><th style={{ ...th, textAlign: "right" }}>Sites</th><th style={{ ...th, textAlign: "right" }}>Part</th><th style={th} /></tr></thead>
          <tbody>
            {lignes.map(([lib, n, col, bg, statut]) => (
              <tr key={lib}>
                <td style={td}><span style={{ padding: "1px 8px", borderRadius: 999, background: bg, color: col, fontWeight: 700 }}>{lib}</span></td>
                <td style={num}>{n.toLocaleString("fr-FR")}</td>
                <td style={num}>{pct(n, c.sites)}</td>
                <td style={{ ...td, textAlign: "right" }}><button type="button" aria-pressed={choix === lib} onClick={() => setChoix(choix === lib ? null : lib)} style={{ fontSize: 12, fontWeight: 700, color: FT.blue, background: "none", border: "none", cursor: "pointer" }} data-statut={statut}>{choix === lib ? "Masquer" : "Voir les sites →"}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {choix && (
        <div style={{ ...card, padding: 0, overflow: "auto", maxHeight: 420 }}>
          <div style={{ padding: "10px 12px", fontWeight: 800 }}>{choix} — {statutChoisi === "CERTIFIE" ? "" : "tous les sites de ce statut (sous-catégories confondues)"}</div>
          {!rows ? <div style={{ padding: 12, color: FT.textSub }}>Chargement des sites…</div> : (
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr>{["Site", "Conso théorique", "Variation", "Écart", "Seuil", "Motif"].map((h, i) => <th key={h} style={{ ...th, textAlign: i >= 1 && i <= 4 ? "right" : "left" }}>{h}</th>)}</tr></thead>
              <tbody>
                {sites.map((r) => { const av = r.analyse_variation!; const ce = av.certification!; return (
                  <tr key={r.site_id}>
                    <td style={td}><button type="button" onClick={() => onSite(r)} style={{ fontWeight: 800, color: FT.blue, background: "none", border: "none", cursor: "pointer", padding: 0 }}>{r.site_id}</button></td>
                    <td style={num}>{fr(av.conso_theorique_retenue_l)}</td><td style={num}>{fr(av.variation_l)}</td>
                    <td style={num}>{fr(ce.ecart_l)}</td><td style={num}>{fr(ce.seuil_l)}</td><td style={{ ...td, color: FT.textSub }}>{ce.motif ?? "—"}</td>
                  </tr>); })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </section>
  );
}

// ─────────────────────────────── Vue Analyste : onglet « Répartition » ───────────────────────────────
export function OngletRepartition({ vue }: { vue: VueEnsembleData | null | undefined }) {
  if (!vue) return <div style={{ ...card, color: FT.textSub }}>Répartition non disponible pour cette période.</div>;
  return (
    <section aria-label="Répartition" style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))" }}>
      <div style={card}>
        <Titre sub={vue.bilan.note}>Bilan matière</Titre>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <tbody>
            {vue.bilan.lignes.map((l) => (
              <tr key={l.cle} style={{ background: l.total ? FT.cardAlt : undefined, fontWeight: l.total ? 800 : 400 }}>
                <td style={{ ...td, width: 24, color: FT.textSub }}>{l.signe}</td>
                <td style={td}>{l.libelle}</td>
                <td style={{ ...num, color: l.controle && l.valeur != null && Math.abs(l.valeur) > 0.5 ? FT.red : td.color }}>{fr(l.valeur)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={card}>
        <Titre>Qualité des données</Titre>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th style={th}>Contrôle</th><th style={{ ...th, textAlign: "right" }}>Sites</th><th style={{ ...th, textAlign: "right" }}>Part</th></tr></thead>
          <tbody>
            {vue.qualite.map((x) => (
              <tr key={x.libelle}><td style={td}>{x.libelle}</td><td style={num}>{x.sites.toLocaleString("fr-FR")} / {x.total.toLocaleString("fr-FR")}</td><td style={num}>{x.pct == null ? "n.d." : `${Math.round(x.pct)} %`}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ─────────────────────────────── Vue Analyste : onglet « À qualifier » ───────────────────────────────
/** Sites non certifiés dont la conso retenue dépasse la conso théorique (statut et valeurs de l'API) ; pertes ENOC proposées
 *  = volé + vidangé retenus du bloc ravitaillement. Validation / refus des pertes : circuit du lot P, non disponible ici. */
export function OngletAQualifier({ rows, onSite }: { rows: ConsoRow[]; onSite: (r: ConsoRow) => void }) {
  const liste = useMemo(() => rows.filter((r) => {
    const av = r.analyse_variation;
    return av?.certification?.statut === "NON_CERTIFIE" && av.variation_l != null && av.conso_theorique_retenue_l != null && av.variation_l > av.conso_theorique_retenue_l;
  }).map((r) => {
    const av = r.analyse_variation!;
    const rv = r.ravitaillement;
    const pertes = rv && (rv.vole_retenu_l != null || rv.vidange_retenu_l != null) ? (rv.vole_retenu_l ?? 0) + (rv.vidange_retenu_l ?? 0) : null;
    return { r, theo: av.conso_theorique_retenue_l!, varia: av.variation_l!, depasse: av.variation_l! - av.conso_theorique_retenue_l!, pertes };
  }).sort((a, b) => b.depasse - a.depasse), [rows]);
  const somme = (k: "depasse" | "pertes") => liste.reduce((s, x) => s + (x[k] ?? 0), 0);
  const avecPertes = liste.filter((x) => x.pertes != null && x.pertes > 0).length;
  return (
    <section aria-label="À qualifier" style={{ display: "grid", gap: 10 }}>
      <div style={grid(200)}>
        <Kpi label="Sites à qualifier" value={liste.length.toLocaleString("fr-FR")} sub="variation au-dessus du théorique, hors seuil" />
        <Kpi label="Dépassement total" value={fr(somme("depasse"))} sub="variation − théorique" tone={FT.red} />
        <Kpi label="Pertes ENOC proposées" value={fr(avecPertes ? somme("pertes") : null)} sub={`${avecPertes} site(s) avec vol ou vidange ENOC`} tone={FT.orange} />
      </div>
      <div role="note" style={{ ...card, fontSize: 12.5, color: FT.textMid, background: FT.blueL }}>
        La validation et le refus des pertes (Energy Desk Manager local) et la demande de qualification (Fuel Manager) relèvent du lot P de l'addendum v1.1 : non disponibles sur cet écran.
      </div>
      <div style={{ ...card, padding: 0, overflow: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr>{["Site", "Zone", "Conso théorique", "Variation", "Dépassement", "Pertes ENOC proposées", "Motif"].map((h, i) => <th key={h} style={{ ...th, textAlign: i >= 2 && i <= 5 ? "right" : "left" }}>{h}</th>)}</tr></thead>
          <tbody>
            {liste.length === 0 && <tr><td style={{ ...td, color: FT.textSub }} colSpan={7}>Aucun site à qualifier sur cette période.</td></tr>}
            {liste.map((x) => (
              <tr key={x.r.site_id}>
                <td style={td}><button type="button" onClick={() => onSite(x.r)} style={{ fontWeight: 800, color: FT.blue, background: "none", border: "none", cursor: "pointer", padding: 0 }}>{x.r.site_id}</button></td>
                <td style={td}>{x.r.zone ?? "—"}</td>
                <td style={num}>{fr(x.theo)}</td><td style={num}>{fr(x.varia)}</td>
                <td style={{ ...num, color: FT.red, fontWeight: 700 }}>{fr(x.depasse)}</td><td style={num}>{fr(x.pertes)}</td>
                <td style={{ ...td, color: FT.textSub }}>{x.r.analyse_variation?.certification?.motif ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ─────────────────────────────── Vue « Synthèse analyses » ───────────────────────────────
const ANALYSES: Array<{ num: number; titre: string; q: string; get: (r: ConsoRow) => Alerte }> = [
  { num: 1, titre: "Stock vs théorique", q: "La variation de stock est-elle dans le seuil de la conso théorique ?", get: (r) => r.analyse_variation?.alerte },
  { num: 2, titre: "Mois vs mois précédent", q: "La conso du mois est-elle proche de celle du mois précédent ?", get: (r) => r.analyse_mensuelle?.alerte },
  { num: 3, titre: "Estimation vs target", q: "La conso estimée respecte-t-elle le target du site ?", get: (r) => r.analyse_target?.alerte },
];
const PRIO = [{ n: 3, p: "P1", lib: "visite terrain" }, { n: 2, p: "P2", lib: "relevé à refaire" }, { n: 1, p: "P3", lib: "contrôle bureau" }];
const pastille = (a: Alerte) => a === "Conforme" ? { t: "Conforme", c: FT.green, b: FT.greenL } : a === "En écart" ? { t: "En écart", c: FT.red, b: FT.redL }
  : a === "Variation négative" ? { t: "Var. négative", c: FT.orange, b: FT.orangeL } : { t: "n.d.", c: FT.textSub, b: FT.cardAlt };

export function SyntheseAnalyses({ rows, seuils, onSite }: { rows: ConsoRow[]; seuils: Array<string | null | undefined>; onSite: (r: ConsoRow) => void }) {
  const [filtre, setFiltre] = useState<string>("P1");
  const [q, setQ] = useState("");
  const stats = ANALYSES.map((a) => {
    const v = rows.map(a.get);
    const conf = v.filter((x) => x === "Conforme").length, ec = v.filter((x) => x === "En écart").length, neg = v.filter((x) => x === "Variation négative").length;
    return { ...a, conf, ec, neg, per: conf + ec + neg, hors: v.length - conf - ec - neg };
  });
  const parSite = rows.map((r) => {
    const v = ANALYSES.map((a) => a.get(r));
    const n = v.filter((x) => x === "En écart" || x === "Variation négative").length;
    return { r, v, n, p: PRIO.find((x) => x.n === n)?.p ?? null };
  });
  const negPartout = parSite.filter((s) => s.v.every((x) => x === "Variation négative")).length;
  const visibles = parSite.filter((s) => (filtre === "TOUS" || s.p === filtre) && (!q || s.r.site_id.toLowerCase().includes(q.toLowerCase()))).slice(0, 200);
  return (
    <section aria-label="Synthèse des analyses" style={{ display: "grid", gap: 10 }}>
      <div style={grid(260)}>
        {stats.map((s, i) => (
          <div key={s.num} style={card}>
            <div style={{ fontSize: 11, fontWeight: 800, color: FT.textSub, textTransform: "uppercase" }}>Analyse {s.num} · seuil {seuils[i] ?? "n.d."}</div>
            <div style={{ fontSize: 14, fontWeight: 800, margin: "2px 0 6px" }}>{s.titre}</div>
            <div style={{ fontSize: 26, fontWeight: 800, color: FT.navy }}>{pct(s.conf, s.per)}</div>
            <div style={{ fontSize: 12, color: FT.textSub }}>conformes sur {s.per.toLocaleString("fr-FR")} sites calculables</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 8, fontSize: 12 }}>
              <span style={{ color: FT.green }}><b>{s.conf}</b> conformes</span><span style={{ color: FT.red }}><b>{s.ec}</b> en écart</span>
              <span style={{ color: FT.orange }}><b>{s.neg}</b> var. négative</span><span style={{ color: FT.textSub }}><b>{s.hors}</b> hors périmètre</span>
            </div>
          </div>
        ))}
      </div>
      <div style={{ ...card, display: "grid", gap: 6, fontSize: 12.5, color: FT.textMid }}>
        <b style={{ color: FT.text }}>Lecture croisée</b>
        <span>{negPartout.toLocaleString("fr-FR")} site(s) ont une variation négative dans les 3 analyses : tant que la livraison ou le relevé n'est pas corrigé, aucune des trois comparaisons n'est possible pour eux.</span>
        <span>Les périmètres ne sont pas les mêmes ({stats.map((s) => s.per.toLocaleString("fr-FR")).join(", ")} sites) : un taux ne se compare à un autre qu'en le précisant.</span>
      </div>
      <div style={card}>
        <Titre sub="Un site, ses 3 verdicts, sa priorité : en écart dans les 3 analyses = P1, dans 2 = P2, dans 1 = P3.">Vue croisée par site</Titre>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8, alignItems: "center" }}>
          {[...PRIO.map((x) => [x.p, `${x.p} · ${x.lib}`]), ["TOUS", "Tous les sites"]].map(([k, lib]) => (
            <button key={k} type="button" aria-pressed={filtre === k} onClick={() => setFiltre(k)}
              style={{ fontSize: 12, fontWeight: 700, padding: "4px 10px", borderRadius: 999, border: `1px solid ${filtre === k ? FT.navy : FT.border}`, background: filtre === k ? FT.navy : FT.card, color: filtre === k ? "#fff" : FT.textMid, cursor: "pointer" }}>
              {lib} ({(k === "TOUS" ? parSite.length : parSite.filter((s) => s.p === k).length).toLocaleString("fr-FR")})
            </button>
          ))}
          <input aria-label="Rechercher un site" placeholder="Rechercher un site…" value={q} onChange={(e) => setQ(e.target.value)}
            style={{ marginLeft: "auto", fontSize: 12, padding: "5px 8px", borderRadius: 8, border: `1px solid ${FT.border}` }} />
        </div>
        <div style={{ overflow: "auto", maxHeight: 460 }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr>{["Site", ...ANALYSES.map((a) => `${a.num} · ${a.titre}`), "Priorité"].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
            <tbody>
              {visibles.length === 0 && <tr><td colSpan={5} style={{ ...td, color: FT.textSub }}>Aucun site.</td></tr>}
              {visibles.map((s) => (
                <tr key={s.r.site_id}>
                  <td style={td}><button type="button" onClick={() => onSite(s.r)} style={{ fontWeight: 800, color: FT.blue, background: "none", border: "none", cursor: "pointer", padding: 0 }}>{s.r.site_id}</button></td>
                  {s.v.map((a, i) => { const p = pastille(a); return <td key={i} style={td}><span style={{ padding: "1px 8px", borderRadius: 999, background: p.b, color: p.c, fontWeight: 700, fontSize: 12 }}>{p.t}</span></td>; })}
                  <td style={{ ...td, fontWeight: 800 }}>{s.p ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {parSite.filter((s) => (filtre === "TOUS" || s.p === filtre)).length > 200 && <div style={{ fontSize: 11.5, color: FT.textSub, marginTop: 6 }}>200 premiers sites affichés : utiliser la recherche.</div>}
      </div>
    </section>
  );
}

// ─────────────────────────────── Vue « Synthèse inventaire » ───────────────────────────────
type Dim = "typologie_energie" | "typologie" | "zone";
const DIMS: Array<[Dim, string]> = [["typologie_energie", "Configuration énergétique"], ["typologie", "Typologie"], ["zone", "Zone"]];
const MESURES: Array<{ k: string; lib: string; unite: string; get: (r: ConsoRow) => number | null | undefined }> = [
  { k: "h", lib: "Heures de marche GE", unite: "h", get: (r) => r.cph?.runtime_h },
  { k: "th", lib: "Conso théorique", unite: "L", get: (r) => r.analyse_variation?.conso_theorique_retenue_l },
  { k: "va", lib: "Variation de stock", unite: "L", get: (r) => r.analyse_variation?.variation_l },
  { k: "ta", lib: "Target période", unite: "L", get: (r) => r.target?.periode_l },
];

export function SyntheseInventaire({ rows }: { rows: ConsoRow[] }) {
  const [dim, setDim] = useState<Dim>("typologie_energie");
  const [moyenne, setMoyenne] = useState(false);
  const [tri, setTri] = useState<{ k: string; desc: boolean }>({ k: "sites", desc: true });
  const groupes = useMemo(() => {
    const m = new Map<string, { sites: number; v: Record<string, { s: number; n: number }> }>();
    for (const r of rows) {
      const g = (r[dim] as string | null) || "Non renseigné";
      const e = m.get(g) ?? { sites: 0, v: Object.fromEntries(MESURES.map((x) => [x.k, { s: 0, n: 0 }])) };
      e.sites += 1;
      for (const x of MESURES) { const val = x.get(r); if (val != null && Number.isFinite(val)) { e.v[x.k].s += val; e.v[x.k].n += 1; } }
      m.set(g, e);
    }
    return [...m.entries()].map(([label, e]) => ({ label, ...e }));
  }, [rows, dim]);
  const valeur = (g: (typeof groupes)[number], k: string) => (g.v[k].n === 0 ? null : moyenne ? g.v[k].s / g.v[k].n : g.v[k].s);
  const tries = [...groupes].sort((a, b) => {
    const va = tri.k === "sites" ? a.sites : tri.k === "label" ? 0 : valeur(a, tri.k) ?? -Infinity;
    const vb = tri.k === "sites" ? b.sites : tri.k === "label" ? 0 : valeur(b, tri.k) ?? -Infinity;
    if (tri.k === "label") return (tri.desc ? -1 : 1) * a.label.localeCompare(b.label);
    return tri.desc ? vb - va : va - vb;
  });
  const total = { sites: rows.length, v: Object.fromEntries(MESURES.map((x) => [x.k, groupes.reduce((acc, g) => ({ s: acc.s + g.v[x.k].s, n: acc.n + g.v[x.k].n }), { s: 0, n: 0 })])) };
  const entete = (k: string, lib: string, right = true) => (
    <th style={{ ...th, textAlign: right ? "right" : "left", cursor: "pointer" }} aria-sort={tri.k === k ? (tri.desc ? "descending" : "ascending") : "none"}
      onClick={() => setTri((t) => ({ k, desc: t.k === k ? !t.desc : true }))}>{lib} {tri.k === k ? (tri.desc ? "▼" : "▲") : ""}</th>
  );
  return (
    <section aria-label="Synthèse par rubrique d'inventaire" style={{ ...card, display: "grid", gap: 10 }}>
      <Titre sub={`${rows.length.toLocaleString("fr-FR")} sites · période du tableau Suivis Consommations`}>Synthèse heures & consommations par rubrique d'inventaire</Titre>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", fontSize: 12.5 }}>
        <label>Regrouper les sites par{" "}
          <select value={dim} onChange={(e) => setDim(e.target.value as Dim)} style={{ fontSize: 12.5, padding: "4px 8px", borderRadius: 8, border: `1px solid ${FT.border}` }}>
            {DIMS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <span role="group" aria-label="Afficher" style={{ display: "inline-flex", gap: 4 }}>
          {([[false, "Totaux"], [true, "Moyenne par site"]] as const).map(([v, l]) => (
            <button key={l} type="button" aria-pressed={moyenne === v} onClick={() => setMoyenne(v)}
              style={{ fontSize: 12, fontWeight: 700, padding: "4px 10px", borderRadius: 999, border: `1px solid ${moyenne === v ? FT.navy : FT.border}`, background: moyenne === v ? FT.navy : FT.card, color: moyenne === v ? "#fff" : FT.textMid, cursor: "pointer" }}>{l}</button>
          ))}
        </span>
      </div>
      <div style={{ overflow: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr>{entete("label", DIMS.find((x) => x[0] === dim)![1], false)}{entete("sites", "Sites")}{MESURES.map((x) => <Fragment key={x.k}>{entete(x.k, `${x.lib} (${x.unite})`)}</Fragment>)}</tr></thead>
          <tbody>
            {tries.map((g) => (
              <tr key={g.label}>
                <td style={{ ...td, fontWeight: 700, position: "sticky", left: 0, background: FT.card }}>{g.label}</td>
                <td style={num}>{g.sites.toLocaleString("fr-FR")}</td>
                {MESURES.map((x) => <td key={x.k} style={num} title={`${g.v[x.k].n} site(s) avec la valeur`}>{fr(valeur(g, x.k), "")}</td>)}
              </tr>
            ))}
            <tr style={{ background: FT.cardAlt, fontWeight: 800 }}>
              <td style={td}>Total</td><td style={num}>{total.sites.toLocaleString("fr-FR")}</td>
              {MESURES.map((x) => { const t = total.v[x.k]; return <td key={x.k} style={num}>{fr(t.n === 0 ? null : moyenne ? t.s / t.n : t.s, "")}</td>; })}
            </tr>
          </tbody>
        </table>
      </div>
      <div style={{ fontSize: 11.5, color: FT.textSub }}>
        Cliquer sur un en-tête trie la colonne. Somme des valeurs par site du tableau ; un site sans valeur n'est pas compté comme 0 (survoler une cellule pour le nombre de sites).
        Les autres rubriques de l'inventaire de la maquette (projection juin / mai) n'ont pas de source dans EnerTrack.
      </div>
    </section>
  );
}

// ─────────────────────────────── Vue « Direction » ───────────────────────────────
export function VueDirection({ d }: { d: ConsoResponse | undefined }) {
  const k = d?.kpis_closing?.kpis ?? {};
  const v = (c: string) => k[c]?.valeur ?? null;
  const vue = d?.vue_ensemble;
  const ind = (c: string) => vue?.indicateurs.find((i) => i.cle === c)?.valeur ?? null;
  const cert = vue?.certification;
  const conso = v("estimation_conso_mois_l"), prec = v("estimation_conso_prec_l");
  const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  const m = vue?.mois ?? d?.kpis_closing?.mois ?? null;
  const moisLib = m && /^\d{4}-\d{2}$/.test(m) ? `${MOIS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}` : d?.periode?.libelle ?? "n.d.";
  const finance: Array<[string, number | null, string]> = [
    ["Nbre de jours du mois", v("nb_jours"), "base de projection"],
    ["Écart conso théorique vs conso variation de stock", v("ecart_theorique_l"), "voir Synthèse analyses"],
    ["Probable quantité volée (investigations à mener)", v("vol_probable_l"), "sites à qualifier"],
    ["Pertes qualifiées — vols (v1.1)", null, "circuit du lot P non disponible"],
    ["Pertes qualifiées — vidanges / fuites (v1.1)", null, "circuit du lot P non disponible"],
    ["Écart non expliqué (v1.1)", null, "gel J+3 non disponible"],
    [`Estimation conso fuel ${moisLib}`, conso, "conso ESCO = conso retenue"],
    ["Consommation GE mobiles (v1.1, ligne à part)", d?.kpis_closing?.analyse?.sites_boostes?.conso_boost_l ?? null, "non incluse dans la conso ESCO"],
    ["Estimation conso fuel du mois précédent", prec, "à comparer au chiffre envoyé"],
    ["Savings (mois précédent − mois)", conso != null && prec != null ? prec - conso : null, "= mois précédent − mois"],
    ["Estimation stock fin du mois", v("estimation_stock_fin_l"), ""],
    ["Estimation stock fin du mois précédent", v("estimation_stock_fin_prec_l"), "à comparer au chiffre envoyé"],
    ["Estimation livraison fuel du mois", v("estimation_livraison_l"), "livraisons ENOC"],
  ];
  return (
    <section aria-label="Vue Direction" style={{ display: "grid", gap: 10 }}>
      <div style={{ fontSize: 12.5, color: FT.textSub }}>
        Clôture carburant — {moisLib} · chiffres provisoires tant que la validation Energy Desk et l'envoi Finance (J+3) ne sont pas faits.
      </div>
      <div style={grid(200)}>
        <Kpi label="Consommation du mois" value={fr(conso)} sub={conso != null && prec != null ? `Savings : ${fr(prec - conso)} vs mois précédent` : undefined} />
        <Kpi label="Stock fin de mois (estimé)" value={fr(v("estimation_stock_fin_l") ?? ind("stock_fin_l"))} sub="valeur FCFA : prix du litre non disponible" />
        <Kpi label="Livraisons du mois" value={fr(v("estimation_livraison_l") ?? ind("livraisons_l"))} sub="EYDON, cartes TOTAL et ajouts" />
        <Kpi label="Pertes à instruire" value={fr(v("vol_probable_l") ?? ind("vol_probable_l"))} sub="quantité probablement volée" tone={FT.red} />
      </div>
      <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))" }}>
        <div style={card}>
          <Titre sub="Lignes v1.1 : conso ESCO = conso retenue (variation brute − pertes validées).">Chiffres transmis à la Finance</Titre>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr><th style={th}>Ligne du tableau Finance</th><th style={{ ...th, textAlign: "right" }}>Litres</th><th style={th}>Contrôle avant envoi</th></tr></thead>
            <tbody>
              {finance.map(([lib, val, ctl]) => (
                <tr key={lib}><td style={td}>{lib}</td><td style={num}>{fr(val, lib.startsWith("Nbre") ? "" : "L")}</td><td style={{ ...td, color: FT.textSub }}>{ctl}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ display: "grid", gap: 10, alignContent: "start" }}>
          <div style={card}>
            <Titre>Peut-on se fier au chiffre ?</Titre>
            {cert ? (
              <>
                <div style={{ fontSize: 28, fontWeight: 800, color: FT.navy }}>{cert.pct_certifies == null ? "n.d." : `${Math.round(cert.pct_certifies)} %`}</div>
                <div style={{ fontSize: 12, color: FT.textSub, marginBottom: 8 }}>des {cert.sites.toLocaleString("fr-FR")} sites sont certifiés ({cert.regle})</div>
                {([["✓ Certifiés", cert.certifies, FT.green], ["✕ Non certifiés · écart", cert.non_certifies.ecart, FT.red], ["✕ Non certifiés · var. négative", cert.non_certifies.variation_negative, FT.red], ["○ Non calculables", cert.non_calculables.total, FT.textMid]] as const).map(([l, n, c]) => (
                  <div key={l} style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, padding: "3px 0", color: c }}><span>{l}</span><b>{n.toLocaleString("fr-FR")}</b></div>
                ))}
              </>
            ) : <div style={{ color: FT.textSub, fontSize: 12.5 }}>n.d.</div>}
          </div>
          <div style={card}>
            <Titre>Valorisation financière</Titre>
            <div style={{ fontSize: 12.5, color: FT.textSub }}>Prix du litre retenu (FCFA / L) : non disponible dans EnerTrack. Les montants FCFA s'afficheront quand la source sera branchée.</div>
          </div>
          <div style={card}>
            <Titre>Contrôle de continuité</Titre>
            <div style={{ fontSize: 12.5, color: FT.textSub }}>Le mois précédent ne doit pas changer après envoi. Le gel des litres et des statuts à l'envoi Finance (J+3) n'est pas encore disponible : comparer à la main les lignes « mois précédent » au chiffre envoyé.</div>
          </div>
        </div>
      </div>
    </section>
  );
}
