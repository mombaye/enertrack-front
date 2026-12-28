// Efficacité énergétique — portage React de l'onglet « eff » du fichier Pilotage Grid (module EFF de public/pilotage-app/index.html),
// au design Fuel. Mêmes données (jeu « efficacite » en base), mêmes calculs, mêmes filtres, colonnes, graphiques et fiche site.
// Aucune règle nouvelle : la détection des baisses est faite en amont (jeu importé), cet écran ne fait que l'afficher.
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Area, Bar, CartesianGrid, Cell, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { getPgDataset, pgApiError } from "@/services/pilotageGrid";
import { FT } from "@/features/fuel-tracking/theme";
import { telechargerExcel } from "@/features/fuel-tracking/exportExcel";
import { CandidatsVague } from "@/features/pilotage-esco/PanneauxGrid";
import { INK, MUTED, RULE, f1, fmtN, ml } from "../format";
import { KpiRow, Panel, StateBox, card, smallBtn, td, tdn, th, thn } from "../PgUi";

// Couleurs des natures de baisse et des séries, reprises de l'interface d'origine.
const CV = ["#2E7D5B", "#B0425A", "#5B5FC7", "#8E6C3A", "#D08A1E", "#9AA4A9"];
const BEFORE = "#9AA4A9";
const MONEY = "#16262E";
const SOFT = "#E4EBE9";

export type EffRaw = { months: string[]; cats: string[]; nanalyse: number; sites: unknown[][] };
export type EffSite = {
  i: number; id: string; name: string; tar: string; ps: number; reg: string; ag: string; rup: string; av: number; ap: number; bs: number;
  cat: number; conf: string; vague: boolean; pmb: number | null; pma: number | null; ek: number; ef: number; erk: number; er: number;
  pu: number; cpt: boolean; ctr: boolean; psch: boolean; r2: number; hd: number | null; kwh: number[]; ht: number[]; full: boolean[];
  ri: number; lab: string; dname: string; pm: number;
};

/** Même lecture que l'original : [id,name,tar,ps,reg,agence,rup,av,ap,bs,cat,conf,vague,pmb,pma,ek,ef,erk,erf,pu,cpt,ctr,psch,r2,hd,kwh[],ht[],full[]]. */
export function prepareEff(D: EffRaw): EffSite[] {
  return D.sites.map((r, i) => {
    const id = String(r[0]);
    const name = r[1] as string;
    const s = {
      i, id, name, tar: r[2] as string, ps: r[3] as number, reg: r[4] === "SAN" ? "Sans Site_ID" : (r[4] as string), ag: r[5] as string,
      rup: r[6] as string, av: r[7] as number, ap: r[8] as number, bs: r[9] as number, cat: r[10] as number, conf: r[11] as string,
      vague: !!r[12], pmb: (r[13] as number | null) ?? null, pma: (r[14] as number | null) ?? null, ek: r[15] as number, ef: r[16] as number,
      erk: r[17] as number, er: r[18] as number, pu: r[19] as number, cpt: !!r[20], ctr: !!r[21], psch: !!r[22], r2: r[23] as number,
      hd: (r[24] as number | null) ?? null, kwh: r[25] as number[], ht: r[26] as number[], full: (r[27] as unknown[]).map(Boolean),
      ri: D.months.indexOf(r[6] as string),
    };
    const lab = id.startsWith("SANS_ID") ? "Sans Site_ID" : id;
    const dname = name && name !== "None" && name !== "nan" ? name : id.startsWith("SANS_ID") ? `Contrat ${id.split(" · ")[1]}` : "";
    const pm = s.pmb != null && s.pma != null ? (s.pma - s.pmb) / s.pmb : 0;
    return { ...s, lab, dname, pm };
  });
}

export const sumK = (a: EffSite[], k: "ek" | "ef" | "er" | "erk") => a.reduce((x, s) => x + s[k], 0);
export const med = (a: number[]) => { if (!a.length) return 0; const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
const qt = (a: number[], p: number) => {
  if (!a.length) return null;
  const b = [...a].sort((x, y) => x - y); const i = (b.length - 1) * p, l = Math.floor(i);
  return b[l] + (b[Math.ceil(i)] - b[l]) * (i - l);
};
/** Grands nombres comme l'original : Md, M, k. */
export const big = (v: number) => { const a = Math.abs(v); return a >= 1e9 ? `${f1(v / 1e9)} Md` : a >= 1e6 ? `${f1(v / 1e6)} M` : a >= 1e3 ? `${fmtN(v / 1e3)} k` : fmtN(v); };
const nbJours = (m: string) => { const [y, mo] = m.split("-").map(Number); return new Date(y, mo, 0).getDate(); };

const KEY: Record<string, keyof EffSite> = { id: "lab", name: "dname", tar: "tar", ps: "ps", rup: "rup", av: "av", ap: "ap", bs: "bs", pm: "pm", ek: "ek", ef: "ef", er: "er", cat: "cat" };
const COLS: Array<[string | null, string, boolean]> = [
  ["id", "Site_ID", false], ["name", "Site_Name", false], ["tar", "Tarif", false], ["ps", "P. souscrite", true], ["rup", "Baisse depuis", false],
  ["av", "Avant (kWh/mois)", true], ["ap", "Après (kWh/mois)", true], ["bs", "Baisse", true], ["pm", "P. max avant → après", true],
  ["ek", "Économie kWh/an", true], ["ef", "Économie FCFA/an", true], ["er", "Économies réalisées FCFA", true], ["cat", "Nature", false], [null, "Évolution", false],
];
const sel = { height: 34, borderRadius: 8, border: `1px solid ${FT.border}`, background: FT.card, padding: "0 8px", fontSize: 12.5, color: FT.text } as const;
const lbl = { display: "grid", gap: 4, fontSize: 10.5, fontWeight: 800, color: FT.textSub, textTransform: "uppercase", letterSpacing: ".04em" } as const;
const axe = { fontSize: 11, fill: MUTED };

function Spark({ s, n }: { s: EffSite; n: number }) {
  const w = 110, h = 24;
  const v = s.kwh.map((x, j) => (s.full[j] ? x : null));
  const mx = Math.max(1, ...v.filter((x): x is number => x != null));
  let d = "";
  v.forEach((x, j) => { if (x == null) return; const X = ((j / (n - 1)) * w).toFixed(1), Y = (h - 2 - (x / mx) * (h - 4)).toFixed(1); d += (d && v[j - 1] != null ? "L" : "M") + X + "," + Y; });
  const xr = ((s.ri / (n - 1)) * w).toFixed(1);
  return <svg width={w} height={h} aria-hidden="true"><line x1={xr} x2={xr} y1="0" y2={h} stroke={RULE} strokeWidth="2" /><path d={d} fill="none" stroke={CV[s.cat]} strokeWidth="1.5" /></svg>;
}

export function EfficaciteSection({ onOpenSite }: { onOpenSite: (siteKey: string) => void }) {
  const q = useQuery({ queryKey: ["pg-dataset-eff"], queryFn: () => getPgDataset("efficacite") as Promise<EffRaw>, staleTime: Infinity, retry: 1 });
  const D = q.data;
  const S = useMemo(() => (D?.sites ? prepareEff(D) : []), [D]);

  const [cSel, setCSel] = useState<Set<number>>(new Set([0]));
  const [reg, setReg] = useState(""); const [tar, setTar] = useState(""); const [conf, setConf] = useState(""); const [yr, setYr] = useState("");
  const [search, setSearch] = useState("");
  const [sortK, setSortK] = useState("ek"); const [dir, setDir] = useState(-1);
  const [shown, setShown] = useState(100);
  const [curId, setCurId] = useState<number | null>(null);

  // Filtres de l'onglet (nature, région, tarif, confiance, année) : indicateurs, graphiques et tableau.
  const f = useMemo(() => S.filter((x) => cSel.has(x.cat) && (!reg || x.reg === reg) && (!tar || x.tar === tar) && (!conf || x.conf === conf) && (!yr || x.rup.startsWith(yr))), [S, cSel, reg, tar, conf, yr]);
  // Recherche : tableau seulement (comme l'original, qui ne recalcule que le tableau à la frappe).
  const view = useMemo(() => {
    const s = search.trim().toLowerCase();
    const v = s ? f.filter((x) => `${x.id} ${x.dname} ${x.ag}`.toLowerCase().includes(s)) : f;
    const k = KEY[sortK] ?? (sortK as keyof EffSite);
    return [...v].sort((a, b) => { const x = a[k], y = b[k]; return (typeof x === "string" ? x.localeCompare(y as string, "fr") : (x as number) - (y as number)) * dir; });
  }, [f, search, sortK, dir]);

  if (q.isLoading) return <StateBox kind="loading">Chargement du jeu « Efficacité énergétique »…</StateBox>;
  if (q.isError) return <StateBox kind="error">Efficacité énergétique indisponible : {pgApiError(q.error)}</StateBox>;
  if (!D?.sites || !D.months) return <StateBox kind="empty">Jeu « Efficacité énergétique » absent ou illisible : importez-le pour afficher cet écran.</StateBox>;

  const M = D.months, C = D.cats, n = M.length;
  const E = S.filter((s) => s.cat === 0);
  const eff = f.filter((s) => s.cat === 0);
  const cur = (curId != null && f.includes(S[curId]) ? S[curId] : null) ?? [...f].sort((a, b) => b.ek - a.ek)[0] ?? null;

  // Graphique 1 : sites par mois de rupture et nature
  const cnt = C.map(() => Array(n).fill(0) as number[]); f.forEach((s) => { if (s.ri >= 0) cnt[s.cat][s.ri]++; });
  const used = [...Array(n).keys()].filter((j) => cnt.some((c) => c[j]));
  const lo = Math.min(...used, n), hi = Math.max(...used, 0);
  const rng = [...Array(Math.max(0, hi - lo + 1)).keys()].map((j) => j + lo);
  const catsUsed = C.map((_, i) => i).filter((i) => rng.some((j) => cnt[i][j]));
  const dates = rng.map((j) => Object.fromEntries([["label", ml(M[j])], ...C.map((_, i) => [`c${i}`, cnt[i][j]])]));

  // Graphique 2 : profil autour de la baisse (médiane, quartiles), en % du niveau avant
  const K = [...Array(31).keys()].map((x) => x - 12);
  const vals: number[][] = K.map(() => []);
  f.forEach((s) => { const lvl = s.av / 30.4375; if (!lvl) return; K.forEach((k, j) => { const m = s.ri + k; if (m < 0 || m >= n || !s.full[m]) return; vals[j].push((s.kwh[m] / nbJours(M[m]) / lvl) * 100); }); });
  const evt = K.map((k, j) => { const q1 = qt(vals[j], 0.25), q3 = qt(vals[j], 0.75); return { label: (k > 0 ? "+" : "") + k, med: qt(vals[j], 0.5), band: q1 == null || q3 == null ? null : [q1, q3] }; });

  // Graphique 3 : évolution kWh avant / après la baisse de chaque site et montant HTVA
  const kb = Array(n).fill(0), ka = Array(n).fill(0), h = Array(n).fill(0);
  f.forEach((s) => { for (let j = 0; j < n; j++) { (j < s.ri ? kb : ka)[j] += s.kwh[j]; h[j] += s.ht[j]; } });
  const evo = M.map((m, j) => ({ label: ml(m), kb: kb[j], ka: ka[j], ht: h[j] }));

  const onSort = (k: string) => { if (sortK === k) setDir(-dir); else { setSortK(k); setDir(["id", "name", "tar", "rup", "cat"].includes(k) ? 1 : -1); } setShown(100); };
  const toggleCat = (c: number) => { const s = new Set(cSel); if (s.has(c)) s.delete(c); else s.add(c); setCSel(s); setShown(100); };
  const regions = [...new Set(S.map((s) => s.reg))].sort();
  const tarifs = [...new Set(S.map((s) => s.tar))].sort();

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 14 }}>
      <Panel title="Baisses durables de consommation et efficacité énergétique"
        note="Sites de la BDD Grid, consommation mensuelle après prorata des factures, juillet 2023 à août 2026.">
        <p style={{ margin: 0, fontSize: 13, color: FT.textMid, lineHeight: 1.55 }}>
          Sur <b>{fmtN(D.nanalyse)}</b> sites dont l'historique est suffisant, <b>{fmtN(S.length)}</b> présentent une baisse durable de consommation.{" "}
          <b>{fmtN(E.length)}</b> relèvent probablement de l'efficacité énergétique ({fmtN(E.filter((s) => s.conf === "Forte").length)} avec une confiance forte) :
          baisse médiane de {f1(med(E.map((s) => s.bs)))} %, site toujours en service, sans changement de compteur, de contrat ni de puissance souscrite,
          et avec un montant HTVA qui baisse lui aussi. Elles représentent environ <b>{big(sumK(E, "ek"))} kWh</b> et <b>{big(sumK(E, "ef"))} FCFA HTVA</b> économisés
          par an, soit {big(sumK(E, "er"))} FCFA déjà économisés depuis les baisses. Les baisses se concentrent sur 2024, avec des vagues régionales (mars 2024 à
          Diourbel et Thiès, janvier 2026 à Dakar), qui ressemblent à des programmes d'actions déployés par zone.
        </p>
      </Panel>

      <KpiRow items={[
        ["Sites filtrés", fmtN(f.length), "baisse durable détectée"],
        ["Économie annuelle", `${big(sumK(f, "ek"))} kWh`, "par an, au rythme actuel"],
        ["Soit en montant", `${big(sumK(f, "ef"))} FCFA`, "HTVA par an"],
        ["Économies réalisées", `${big(sumK(f, "er"))} FCFA`, `${big(sumK(f, "erk"))} kWh depuis les baisses`],
        ["Baisse médiane", f.length ? `${f1(med(f.map((s) => s.bs)))} %` : "–", "du niveau de consommation"],
        ["Confiance forte", fmtN(eff.filter((s) => s.conf === "Forte").length), "sites en efficacité probable"],
      ]} />

      <section aria-label="Filtres de l'onglet" style={{ ...card, padding: "12px 14px", display: "flex", flexWrap: "wrap", gap: 14, alignItems: "flex-end" }}>
        <div style={lbl}>Nature de la baisse
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {C.map((c, i) => {
              const on = cSel.has(i);
              return (
                <button key={c} type="button" aria-pressed={on} onClick={() => toggleCat(i)}
                  style={{ ...smallBtn, display: "inline-flex", alignItems: "center", gap: 6, textTransform: "none", letterSpacing: 0, background: on ? FT.blueL : FT.card, borderColor: on ? FT.gold : FT.border, color: on ? FT.navy : FT.textMid }}>
                  <span aria-hidden style={{ width: 10, height: 10, borderRadius: 2, background: CV[i] }} />{c} <span style={{ color: FT.textSub }}>({S.filter((s) => s.cat === i).length})</span>
                </button>
              );
            })}
          </div>
        </div>
        <label style={lbl}>Région<select style={sel} value={reg} onChange={(e) => setReg(e.target.value)}><option value="">Toutes</option>{regions.map((r) => <option key={r}>{r}</option>)}</select></label>
        <label style={lbl}>Tarif<select style={sel} value={tar} onChange={(e) => setTar(e.target.value)}><option value="">Tous</option>{tarifs.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label style={lbl}>Confiance<select style={sel} value={conf} onChange={(e) => setConf(e.target.value)}><option value="">Toutes</option><option>Forte</option><option>Moyenne</option></select></label>
        <label style={lbl}>Année de la baisse<select style={sel} value={yr} onChange={(e) => setYr(e.target.value)}><option value="">Toutes</option><option>2024</option><option>2025</option><option>2026</option></select></label>
      </section>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(420px, 1fr))", gap: 14 }}>
        <Panel title="Date de la baisse" note="Nombre de sites par mois de rupture détecté, selon la nature de la baisse.">
          <div style={{ height: 260 }}>
            <ResponsiveContainer>
              <ComposedChart data={dates}>
                <CartesianGrid stroke={RULE} vertical={false} />
                <XAxis dataKey="label" tick={axe} />
                <YAxis tick={axe} allowDecimals={false} label={{ value: "Sites", angle: -90, position: "insideLeft", fill: MUTED, fontSize: 11 }} />
                <Tooltip formatter={(v: number, name: string) => [`${v} sites`, name]} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                {catsUsed.map((i) => <Bar key={i} dataKey={`c${i}`} name={C[i]} stackId="a" fill={CV[i]} isAnimationActive={false} />)}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title="Profil moyen autour de la baisse" note="Consommation de chaque site rapportée à son niveau avant la baisse, alignée sur le mois de rupture (0). Médiane et quartiles des sites filtrés.">
          <div style={{ height: 260 }}>
            <ResponsiveContainer>
              <ComposedChart data={evt}>
                <CartesianGrid stroke={RULE} vertical={false} />
                <XAxis dataKey="label" tick={axe} />
                <YAxis tick={axe} tickFormatter={(v: number) => `${v} %`} domain={["auto", "auto"]} />
                <Tooltip formatter={(v: number | number[], name: string) => [Array.isArray(v) ? `${f1(v[0])} – ${f1(v[1])} %` : v == null ? "–" : `${f1(v)} %`, name]} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <ReferenceLine x="0" stroke={INK} strokeWidth={2} label={{ value: "baisse", position: "insideTopRight", fill: INK, fontSize: 12 }} />
                <Area dataKey="band" name="Quartiles 25–75 %" stroke="none" fill={SOFT} fillOpacity={1} isAnimationActive={false} />
                <Line dataKey="med" name="Médiane" stroke={CV[0]} strokeWidth={2.5} dot={false} isAnimationActive={false} connectNulls />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <Panel title="Évolution des consommations et des montants des sites filtrés"
        note="Somme mensuelle des consommations (barres, kWh) et des montants HTVA (ligne, FCFA). Les barres claires sont les mois avant la baisse de chaque site, les barres foncées les mois après.">
        <div style={{ height: 300 }}>
          <ResponsiveContainer>
            <ComposedChart data={evo}>
              <CartesianGrid stroke={RULE} vertical={false} />
              <XAxis dataKey="label" tick={axe} />
              <YAxis yAxisId="y" tick={axe} tickFormatter={big} label={{ value: "kWh", angle: -90, position: "insideLeft", fill: MUTED, fontSize: 11 }} />
              <YAxis yAxisId="y2" orientation="right" tick={axe} tickFormatter={big} label={{ value: "FCFA HTVA", angle: 90, position: "insideRight", fill: MUTED, fontSize: 11 }} />
              <Tooltip formatter={(v: number, name: string) => [`${fmtN(v)}${name === "Montant HTVA" ? " FCFA" : " kWh"}`, name]} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar yAxisId="y" dataKey="kb" name="kWh avant la baisse du site" stackId="k" fill={BEFORE} isAnimationActive={false} />
              <Bar yAxisId="y" dataKey="ka" name="kWh après la baisse du site" stackId="k" fill={CV[0]} isAnimationActive={false} />
              <Line yAxisId="y2" dataKey="ht" name="Montant HTVA" stroke={MONEY} strokeWidth={2} dot={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      <Panel title="Sites concernés" note="Triés par économie annuelle estimée. Cliquez sur une ligne pour voir l'évolution du site.">
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
          <input type="search" value={search} onChange={(e) => { setSearch(e.target.value); setShown(100); }} placeholder="Site_ID, nom, agence…" aria-label="Rechercher un site"
            style={{ ...sel, minWidth: 260 }} />
          <button type="button" style={smallBtn} disabled={view.length === 0} onClick={() => telechargerExcel("efficacite_energetique",
            ["Site", "Nom", "Tarif", "PS (kW)", "Baisse depuis", "Avant (kWh/mois)", "Après (kWh/mois)", "Baisse %", "Économie (kWh/an)", "Économie (FCFA/an)", "Déjà économisé (FCFA)", "Nature", "Confiance"],
            view.map((s) => [s.lab, s.dname, s.tar, s.ps, s.rup, s.av, s.ap, s.bs, s.ek, s.ef, s.er, C[s.cat], s.cat === 0 ? s.conf : ""]), "Efficacité")}>Exporter (Excel)</button>
          <span role="status" style={{ marginLeft: "auto", fontSize: 12, color: FT.textSub }}>{fmtN(Math.min(shown, view.length))} sur {fmtN(view.length)} sites</span>
        </div>
        <div style={{ overflow: "auto", maxHeight: 560 }}>
          <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: 0, minWidth: 1500 }}>
            <thead><tr>
              {COLS.map(([k, l, num]) => (
                <th key={l} scope="col" style={num ? thn : th} aria-sort={k && sortK === k ? (dir === 1 ? "ascending" : "descending") : undefined}>
                  {k ? <button type="button" onClick={() => onSort(k)} style={{ all: "unset", cursor: "pointer" }}>{l}{sortK === k ? (dir === 1 ? " ▲" : " ▼") : ""}</button> : l}
                </th>
              ))}
            </tr></thead>
            <tbody>
              {view.length === 0 && (
                <tr><td colSpan={14} style={{ ...td, color: FT.textSub, padding: 16, whiteSpace: "normal" }}>Aucun site ne correspond. Réactivez une nature de baisse ou élargissez les filtres.</td></tr>
              )}
              {view.slice(0, shown).map((s) => {
                const on = s === cur;
                return (
                  <tr key={s.i} tabIndex={0} aria-selected={on} onClick={() => setCurId(s.i)} onKeyDown={(e) => { if (e.key === "Enter") setCurId(s.i); }}
                    style={{ cursor: "pointer", background: on ? FT.blueL : undefined }}>
                    <td style={td}><b>{s.lab}</b>{s.vague && <span style={{ marginLeft: 6, fontSize: 10.5, padding: "1px 6px", borderRadius: 999, background: FT.slateL, color: FT.textMid }}>vague</span>}</td>
                    <td style={td}>{s.dname}</td>
                    <td style={td}>{s.tar}</td>
                    <td style={tdn}>{f1(s.ps)} kW</td>
                    <td style={td}>{ml(s.rup)}</td>
                    <td style={tdn}>{fmtN(s.av)}</td>
                    <td style={tdn}>{fmtN(s.ap)}</td>
                    <td style={{ ...tdn, color: FT.green }}>−{f1(s.bs)} %</td>
                    <td style={tdn}>{s.pmb != null && s.pma != null ? `${f1(s.pmb)} → ${f1(s.pma)}` : "–"}</td>
                    <td style={tdn}>{fmtN(s.ek)}</td>
                    <td style={tdn}><b>{fmtN(s.ef)}</b></td>
                    <td style={tdn}>{fmtN(s.er)}</td>
                    <td style={td}><span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><span aria-hidden style={{ width: 10, height: 10, borderRadius: 2, background: CV[s.cat] }} />{s.cat === 0 ? `Efficacité (${(s.conf || "").toLowerCase()})` : C[s.cat]}</span></td>
                    <td style={td}><Spark s={s} n={n} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {shown < view.length && <div style={{ textAlign: "center", marginTop: 10 }}><button type="button" style={smallBtn} onClick={() => setShown(shown + 100)}>Afficher 100 de plus</button></div>}
      </Panel>

      <FicheEff s={cur} M={M} C={C} onOpenSite={onOpenSite} />

      <CandidatsVague />

      <Panel title="Méthode">
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: FT.textMid, lineHeight: 1.6 }}>
          <li>Séries mensuelles en kWh par jour, sur les seuls mois entièrement couverts par des factures retenues (annulées, hors scope, doublons de période et ancien contrat après bascule exclus). Valeurs supérieures à 5 fois la médiane du site écartées.</li>
          <li>Sites analysés : au moins 18 mois complets et plus de 1 kWh par jour. Pour chaque site, recherche du mois qui sépare le mieux la série en deux niveaux (rupture de moyenne), avec au moins 6 mois avant et 6 mois après. La saisonnalité du portefeuille est très faible (moins de 1 % d'écart entre mois) et a été corrigée.</li>
          <li>Baisse retenue si : niveau après au moins 10 % sous le niveau avant, écart statistiquement net (t ≥ 4), au moins 80 % des mois après sous le niveau d'avant et les 3 derniers mois toujours 10 % en dessous (baisse durable).</li>
          <li>Nature : arrêt ou quasi-arrêt si le niveau après est inférieur à 15 % du niveau avant ; changement de compteur ou de contrat si un nouveau n° de compteur ou une bascule de contrat apparaît dans les 2 mois autour de la baisse ; changement de puissance souscrite ou fin de relevés estimés lorsqu'ils coïncident ; conso en baisse sans baisse du montant si le montant HTVA par jour baisse moins de la moitié de la consommation ; sinon efficacité énergétique probable. Confiance forte si la puissance max relevée baisse d'au moins 10 % ou si la rupture explique au moins 60 % de la variance.</li>
          <li>Économie annuelle = (niveau avant − niveau après) × 365 jours × prix moyen HTVA du site. Économies réalisées = écart au niveau d'avant cumulé sur les mois complets depuis la baisse.</li>
        </ul>
      </Panel>
    </div>
  );
}

function FicheEff({ s, M, C, onOpenSite }: { s: EffSite | null; M: string[]; C: string[]; onOpenSite: (id: string) => void }) {
  if (!s) return <Panel title="Évolution du site"><StateBox kind="empty">Aucun site</StateBox></Panel>;
  const sansId = s.lab === "Sans Site_ID";
  const nd = M.map(nbJours);
  const rupLabel = ml(s.rup);
  const data = M.map((m, j) => ({
    label: ml(m), kwh: s.full[j] ? s.kwh[j] : null, ht: s.full[j] ? s.ht[j] : null,
    avant: j < s.ri ? (s.av / 30.4375) * nd[j] : null, apres: j >= s.ri ? (s.ap / 30.4375) * nd[j] : null, j,
  }));
  const attrs: Array<[string, string]> = [
    ["Tarif", s.tar], ["Puissance souscrite", `${f1(s.ps)} kW`], ["Agence", s.ag || "–"],
    ["P. max relevée", s.pmb != null ? `${f1(s.pmb)} → ${s.pma != null ? f1(s.pma) : "–"}` : "–"], ["Prix moyen HTVA", `${fmtN(s.pu)} FCFA/kWh`],
    ["Baisse du montant HTVA", s.hd == null ? "–" : `−${f1(s.hd)} %`],
    ["Économie annuelle", `${fmtN(s.ek)} kWh`], ["Économie annuelle", `${fmtN(s.ef)} FCFA`], ["Économies réalisées", `${fmtN(s.er)} FCFA`],
    ["Changement de compteur", s.cpt ? "Oui" : "Non"], ["Changement de contrat", s.ctr ? "Oui" : "Non"], ["Changement de PS", s.psch ? "Oui" : "Non"],
  ];
  return (
    <section aria-label="Évolution du site" style={{ ...card, padding: "14px 16px", display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 800, color: FT.text }}>Évolution du site</h3>
          <div style={{ fontSize: 16, fontWeight: 800, color: FT.navy, marginTop: 6 }}>{sansId ? `Contrat ${s.id.split(" · ")[1]}` : s.id}</div>
          <div style={{ fontSize: 14, fontWeight: 600, color: FT.textMid }}>{sansId ? "Sans Site_ID" : s.dname}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8, maxWidth: "60ch" }}>
          <p style={{ margin: 0, fontSize: 12.5, color: FT.textMid }}>
            Baisse détectée à partir de <b>{rupLabel}</b> : de {fmtN(s.av)} à {fmtN(s.ap)} kWh par mois (−{f1(s.bs)} %). {C[s.cat]}{s.cat === 0 ? `, confiance ${(s.conf || "").toLowerCase()}` : ""}.
            {s.vague ? " La baisse fait partie d’une vague de baisses simultanées dans la même région." : ""}
          </p>
          <button type="button" style={smallBtn} onClick={() => onOpenSite(s.id)}>Ouvrir la fiche complète du site</button>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: 8 }}>
        {attrs.map(([l, v], i) => (
          <div key={l + i} style={{ background: FT.slateL, borderRadius: FT.radiusSm, padding: "7px 10px" }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, color: FT.textSub, textTransform: "uppercase", letterSpacing: ".04em" }}>{l}</div>
            <div style={{ fontSize: 13, fontWeight: 700, color: FT.text }}>{v}</div>
          </div>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(420px, 1fr))", gap: 14 }}>
        <div>
          <h4 style={{ margin: "0 0 2px", fontSize: 13, color: FT.text }}>Consommation mensuelle</h4>
          <p style={{ margin: "0 0 6px", fontSize: 12, color: FT.textSub }}>kWh par mois ; lignes pointillées : niveau moyen avant et après la baisse (corrigé de la durée du mois).</p>
          <div style={{ height: 240 }}>
            <ResponsiveContainer>
              <ComposedChart data={data}>
                <CartesianGrid stroke={RULE} vertical={false} />
                <XAxis dataKey="label" tick={axe} />
                <YAxis tick={axe} tickFormatter={big} />
                <Tooltip formatter={(v: number | null, name: string) => [v == null ? "–" : fmtN(v), name]} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <ReferenceLine x={rupLabel} stroke={INK} strokeWidth={2} label={{ value: rupLabel, position: "insideTopRight", fill: INK, fontSize: 12 }} />
                <Bar dataKey="kwh" name="Consommation" isAnimationActive={false}>
                  {data.map((d) => <Cell key={d.j} fill={d.j < s.ri ? BEFORE : CV[s.cat]} />)}
                </Bar>
                <Line dataKey="avant" name="Niveau avant" stroke={INK} strokeDasharray="5 4" strokeWidth={1.5} dot={false} isAnimationActive={false} />
                <Line dataKey="apres" name="Niveau après" stroke={CV[s.cat]} strokeDasharray="5 4" strokeWidth={2} dot={false} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div>
          <h4 style={{ margin: "0 0 2px", fontSize: 13, color: FT.text }}>Montant HTVA mensuel</h4>
          <p style={{ margin: "0 0 6px", fontSize: 12, color: FT.textSub }}>FCFA par mois ; trait vertical : mois de la baisse.</p>
          <div style={{ height: 240 }}>
            <ResponsiveContainer>
              <ComposedChart data={data}>
                <CartesianGrid stroke={RULE} vertical={false} />
                <XAxis dataKey="label" tick={axe} />
                <YAxis tick={axe} tickFormatter={big} />
                <Tooltip formatter={(v: number | null) => [v == null ? "–" : `${fmtN(v)} FCFA`, "Montant HTVA"]} />
                <ReferenceLine x={rupLabel} stroke={INK} strokeWidth={2} label={{ value: rupLabel, position: "insideTopRight", fill: INK, fontSize: 12 }} />
                <Bar dataKey="ht" name="Montant HTVA" isAnimationActive={false}>
                  {data.map((d) => <Cell key={d.j} fill={d.j < s.ri ? BEFORE : MONEY} />)}
                </Bar>
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </section>
  );
}
