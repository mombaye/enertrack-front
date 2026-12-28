// Non parvenues — portage React de l'onglet « gap » de l'interface d'origine (public/pilotage-app/index.html : gInfo, strip,
// renderGap, renderG), au design Fuel (lot 3, 23/12/2026). Mêmes calculs, mêmes statuts, mêmes colonnes, même tri, même
// affichage par paquets de 100 lignes. Données : jeu « sites » (GET /pilotage-grid/datasets/sites/), identique à l'iframe.
// Filtres appliqués : région, porteur, catégorie tarifaire, tension (sitePass) — la période ne s'applique pas ici, comme à l'origine.
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { FT } from "@/features/fuel-tracking/theme";
import { telechargerExcel } from "@/features/fuel-tracking/exportExcel";
import { SuiviReclamations } from "@/features/pilotage-esco/PanneauxGrid";
import { OuvrirTicket } from "@/features/pilotage-esco/OuvrirTicket";
import { getPgDataset, pgApiError, type PgFilterState } from "@/services/pilotageGrid";
import { INK, MUTED, RULE, dfr, energy, fmtN, ml, money } from "../format";
import { KpiRow, Panel, STYLE_ACTION, StateBox, smallBtn, td, tdn, th, thn } from "../PgUi";

// gp : [dernière fin de facture, états (chaîne « 0..3 » par mois), % couvert[], estimé non parvenu[], source[], provision[], kWh estimés, inList]
type Gp = [string | null, string, number[], number[], number[], number[], number, unknown] | null;
export type SitesDataset = {
  months: string[];
  sites: unknown[][];
  con: Array<Array<[unknown, ...unknown[]]>>;
  gp: Gp[];
  pm: string[];
  srcs: string[];
  corr: { today: string; compil: number };
};

export type GapInfo = { tot: number; after: number; before: number; aug: number; nMiss: number; tail: number | null; st: number; kwh: number };
export type GapSite = { id: string; lab: string; dname: string; ca: string; reg: string; por: string; tar: string; ten: string; last: string | null;
  con: string[]; gp: NonNullable<Gp>; g: GapInfo };

// Statuts (GST de l'origine) : libellé et couleur.
export const GST: Array<[string, string, string]> = [
  ["aucune", "Aucune facture reçue", "#16262E"],
  ["sev", "Plus de facture depuis plus de 4 mois", "#B0425A"],
  ["ret", "Retard de 2 à 4 mois", "#D08A1E"],
  ["trou", "Trous dans l'historique", "#5B5FC7"],
  ["ok", "À jour", "#2E7D5B"],
  ["na", "Non attendu (hors scope ou sans provision)", "#9AA4A9"],
];
// Cellules de la frise mensuelle : 0 attendu sans facture, 1 partiel, 2 non attendu, 3 couvert.
const CELL = [
  { bg: "#B0425A", label: "Attendu, aucune facture reçue" },
  { bg: "#D08A1E", label: "Partiellement couvert" },
  { bg: "transparent", label: "Non attendu (hors scope ou sans provision)" },
  { bg: "#D3DCD9", label: "Mois couvert par les factures reçues" },
];
const SRC_COLORS = ["#1E5B8E", "#E0741A", "#7A9A3A", "#5B5FC7", "#D08A1E", "#B0425A", "#8E8E8E", "#9AA4A9", "#2E7D5B", "#E0741A", "#16262E", "#C3CACD"];

const dayDiff = (a: string, b: string) => Math.round((new Date(`${b}T00:00:00`).getTime() - new Date(`${a}T00:00:00`).getTime()) / 864e5);

/** gInfo de l'origine : totaux, retard et statut d'un site. */
export function gapInfo(g: NonNullable<Gp>, GM: string[], today: string): GapInfo {
  const lastM = g[0] ? g[0].slice(0, 7) : null;
  let tot = 0, after = 0, before = 0, aug = 0, nMiss = 0;
  g[3].forEach((e, i) => {
    tot += e;
    if (e > 0) nMiss++;
    if (i === GM.length - 1) aug += e;
    if (lastM && GM[i] >= lastM) after += e; else before += e;
  });
  const tail = g[0] ? dayDiff(g[0], today) : null;
  let st: number;
  if (!g[0]) st = tot > 0 ? 0 : 5;
  else if (after > 0 && (tail as number) > 120) st = 1;
  else if (after > 0 && (tail as number) > 60) st = 2;
  else if (before > 0) st = 3;
  else st = 4;
  return { tot, after, before, aug, nMiss, tail, st, kwh: g[6] };
}

/** Sites de la compil avec leur statut (modèle S + gInfo de l'origine). */
export function buildGapSites(Q: SitesDataset): GapSite[] {
  const out: GapSite[] = [];
  Q.sites.forEach((s, i) => {
    const gp = Q.gp[i];
    if (!gp) return;
    const id = String(s[0]);
    const name = (s[1] as string) || "";
    const ca = s[11] == null ? "" : String(s[11]);
    const lab = id.startsWith("SANS_ID") ? "Sans Site_ID" : id.startsWith("SONATEL · ") ? "site_sonatel" : id;
    const dname = name || (id.startsWith("SANS_ID") ? `Contrat ${ca}` : "");
    const fin = (s[16] as string) || null;
    out.push({ id, lab, dname, ca, reg: String(s[2] ?? ""), tar: String(s[3] ?? ""), ten: String(s[4] ?? ""), por: String(s[10] ?? ""),
      last: gp[0] ? gp[0] : fin, con: (Q.con[i] || []).map((c) => String(c[0])), gp, g: gapInfo(gp, Q.pm, Q.corr.today) });
  });
  return out;
}

const sitePass = (s: GapSite, f: PgFilterState) =>
  (!f.region || s.reg === f.region) && (!f.porteur || s.por === f.porteur) && (!f.tarif || s.tar === f.tarif) && (!f.tension || s.ten === f.tension);

function Strip({ s, GM, srcs }: { s: GapSite; GM: string[]; srcs: string[] }) {
  const g = s.gp;
  return (
    <div style={{ display: "flex", gap: 1, alignItems: "center" }} role="img" aria-label={`Couverture mensuelle de ${s.lab}`}>
      {[...g[1]].map((c, i) => {
        const cell = CELL[Number(c)] ?? CELL[2];
        const title = `${ml(GM[i])} : ${g[2][i]} % couvert${g[4][i] >= 0 ? `, provision ${srcs[g[4][i]]} ${fmtN(g[5][i])} FCFA` : ", pas de provision"}${g[3][i] ? `, estimé non parvenu ${fmtN(g[3][i])} FCFA` : ""}`;
        return <span key={i} title={title} style={{ width: 9, height: 16, borderRadius: 1, flex: "none", background: cell.bg, boxShadow: Number(c) === 2 ? "inset 0 0 0 1px #E4EBE9" : undefined }} />;
      })}
    </div>
  );
}

export function NonParvenuesSection({ filters, onOpenSite }: { filters: PgFilterState; onOpenSite: (siteKey: string) => void }) {
  const q = useQuery({ queryKey: ["pg-dataset", "sites", "gap"], queryFn: () => getPgDataset("sites") as Promise<SitesDataset>, staleTime: Infinity, gcTime: 30 * 60_000 });
  const [sel, setSel] = useState<Set<number>>(() => new Set([0, 1, 2, 3, 4]));
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(100);

  const all = useMemo(() => (q.data ? buildGapSites(q.data) : []), [q.data]);
  const base = useMemo(() => all.filter((s) => sitePass(s, filters)), [all, filters]);

  const agg = useMemo(() => {
    const c = [0, 0, 0, 0, 0, 0], e = [0, 0, 0, 0, 0, 0];
    let T = 0, A = 0, K = 0;
    base.forEach((s) => { c[s.g.st]++; e[s.g.st] += s.g.tot; T += s.g.tot; A += s.g.aug; K += s.g.kwh; });
    return { c, e, T, A, K };
  }, [base]);

  const chart = useMemo(() => {
    if (!q.data) return { rows: [] as Record<string, number | string>[], keys: [] as number[] };
    const GM = q.data.pm, n = GM.length, bySrc: Record<number, number[]> = {};
    base.forEach((s) => { const g = s.gp; for (let i = 0; i < n; i++) { if (!g[3][i]) continue; const k = g[4][i]; (bySrc[k] = bySrc[k] || Array(n).fill(0))[i] += g[3][i]; } });
    const keys = Object.keys(bySrc).map(Number).sort((a, b) => bySrc[b].reduce((x, y) => x + y, 0) - bySrc[a].reduce((x, y) => x + y, 0));
    const rows = GM.map((m, i) => ({ label: ml(m), ...Object.fromEntries(keys.map((k) => [`s${k}`, bySrc[k][i]])) }));
    return { rows, keys };
  }, [q.data, base]);

  const list = useMemo(() => {
    const qq = query.trim().toLowerCase();
    let d = base.filter((s) => sel.has(s.g.st));
    if (qq) d = d.filter((s) => [s.id, s.dname, s.ca, s.con.join(" ")].join(" ").toLowerCase().includes(qq));
    return [...d].sort((a, b) => a.g.st - b.g.st || b.g.tot - a.g.tot);
  }, [base, sel, query]);

  if (q.isLoading) return <StateBox kind="loading">Chargement des factures non parvenues…</StateBox>;
  if (q.isError || !q.data) return <StateBox kind="error">Non parvenues indisponibles : {pgApiError(q.error)}</StateBox>;
  const Q = q.data, GM = Q.pm;
  const aReclamer = list.filter((s) => s.g.st <= 2);
  const manquants = (s: GapSite) => GM.filter((_, i) => s.gp[3][i] > 0);
  const exporter = (nom: string, l: GapSite[]) => telechargerExcel(`${nom}_${Q.corr.today}`,
    ["Site", "Nom", "Contrat", "Région", "Porteur", "Tarif", "Fin dernière facture", "Jours depuis", "Mois manquants", "Liste des mois manquants", "Estimation HTVA (FCFA)", "Estimation kWh", "Statut"],
    l.map((s) => [s.lab, s.dname, s.ca, s.reg, s.por, s.tar, s.last, s.g.tail, s.g.nMiss, manquants(s).join(", "), Math.round(s.g.tot), Math.round(s.g.kwh), GST[s.g.st][1]]), "Non parvenues");
  const sum = list.reduce((a, s) => a + s.g.tot, 0);
  const toggle = (i: number) => { setSel((p) => { const n = new Set(p); if (n.has(i)) n.delete(i); else n.add(i); return n; }); setShown(100); };

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 14 }}>
      <p style={{ margin: 0, fontSize: 12.5, color: MUTED, lineHeight: 1.5 }}>
        Référentiel : {fmtN(Q.corr.compil)} Site_ID de la compil provisions. Pour chaque site et chaque mois de {ml(GM[0])} à {ml(GM[GM.length - 1])} (dernier mois
        provisionné), les jours couverts par les factures reçues sont comparés aux jours attendus. Un mois est attendu lorsque la compil porte une provision
        positive et que la source n'est pas hors scope, off-grid, fournisseur tiers, groupe électrogène, en raccordement, démonté ou closing board.
        L'estimation vaut la provision du mois × la part des jours non couverts. Les écarts de 3 jours ou moins sont ignorés. Retard et ancienneté sont
        mesurés au {dfr(Q.corr.today)}.
      </p>

      <KpiRow items={[
        ["Non parvenu estimé", `${money(agg.T)} FCFA`, "HTVA"],
        [`Dont ${ml(GM[GM.length - 1])}`, `${money(agg.A)} FCFA`, "dernier mois provisionné, en attente"],
        ["Dont mois antérieurs", `${money(agg.T - agg.A)} FCFA`, "retards, trous, sites sans facture"],
        ["Consommation estimée", energy(agg.K), "non parvenue"],
        ...[0, 1, 2, 3].map((i): [string, string, string] => [GST[i][1], `${fmtN(agg.c[i])} sites`, `${money(agg.e[i])} FCFA estimés`]),
      ]} />

      <SuiviReclamations aReclamer={agg.c[0] + agg.c[1] + agg.c[2]} montant={agg.e[0] + agg.e[1] + agg.e[2]} />

      <Panel title="Montant non parvenu estimé par mois" note="HTVA estimé à partir des provisions de la compil, au prorata des jours non couverts, selon la source de la provision.">
        <div style={{ height: 300 }}>
          <ResponsiveContainer>
            <BarChart data={chart.rows} margin={{ top: 6, right: 8, left: 4, bottom: 0 }}>
              <CartesianGrid stroke={RULE} vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 10.5, fill: MUTED }} interval="preserveStartEnd" />
              <YAxis tickFormatter={(v: number) => money(v)} tick={{ fontSize: 10.5, fill: MUTED }} width={56} />
              <Tooltip formatter={(v: number) => `${money(v)} FCFA`} />
              <Legend wrapperStyle={{ fontSize: 11.5 }} />
              {chart.keys.map((k, j) => <Bar key={k} dataKey={`s${k}`} name={Q.srcs[k] || "Sans source"} stackId="a" fill={SRC_COLORS[j % SRC_COLORS.length]} isAnimationActive={false} />)}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      <Panel title="Sites" note="Cliquez sur un site pour ouvrir sa fiche.">
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 10 }}>
          {GST.map((x, i) => (
            <button key={x[0]} type="button" aria-pressed={sel.has(i)} onClick={() => toggle(i)}
              style={{ ...smallBtn, display: "inline-flex", alignItems: "center", gap: 6, background: sel.has(i) ? FT.blueL : FT.card, opacity: sel.has(i) ? 1 : 0.65 }}>
              <span aria-hidden style={{ width: 10, height: 10, borderRadius: 2, background: x[2] }} />{x[1]} <span style={{ color: FT.textSub }}>({fmtN(agg.c[i])})</span>
            </button>
          ))}
          <span style={{ flex: 1 }} />
          <button type="button" style={smallBtn} disabled={list.length === 0} onClick={() => exporter("non_parvenues", list)}>Exporter (Excel)</button>
          <button type="button" style={{ ...smallBtn, background: FT.navy, color: "#fff" }} disabled={aReclamer.length === 0} onClick={() => exporter("reclamation_senelec", aReclamer)}
            title="Fichier Excel des sites filtrés sans facture ou en retard de plus de 2 mois, avec les mois manquants, à joindre au courrier">Préparer la réclamation ({fmtN(aReclamer.length)})</button>
          <input type="search" value={query} onChange={(e) => { setQuery(e.target.value); setShown(100); }} placeholder="Site_ID, nom, contrat…" aria-label="Rechercher un site"
            style={{ height: 34, padding: "0 10px", borderRadius: 8, border: `1px solid ${FT.borderStrong}`, fontSize: 12.5, minWidth: 220 }} />
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 16px", fontSize: 12, color: MUTED, marginBottom: 10 }}>
          {[3, 1, 0, 2].map((i) => (
            <span key={i}><span aria-hidden style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, marginRight: 6, background: CELL[i].bg, boxShadow: i === 2 ? "inset 0 0 0 1px #C3CACD" : undefined }} />{CELL[i].label}</span>
          ))}
        </div>
        <div className="pg-action" style={{ overflow: "auto", maxHeight: 620 }}>
          <style>{STYLE_ACTION}</style>
          <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: 0 }}>
            <thead><tr>
              <th scope="col" style={th}>Site</th><th scope="col" style={th}>Site_Name</th>
              <th scope="col" style={th}>
                <div style={{ display: "flex", gap: 1 }} aria-label="Mois de la frise">
                  {GM.map((m, i) => <span key={m} style={{ width: 9, flex: "none", fontSize: 10, whiteSpace: "nowrap", overflow: "visible", color: "#fff" }}>{m.endsWith("-01") || i === 0 ? m.slice(0, 4) : ""}</span>)}
                </div>
              </th>
              <th scope="col" style={th}>Fin dernière facture</th><th scope="col" style={thn}>Jours depuis</th><th scope="col" style={thn}>Mois manquants</th>
              <th scope="col" style={thn}>Estimation HTVA</th><th scope="col" style={thn}>Estimation kWh</th><th scope="col" style={th}>Statut</th><th scope="col" style={th}><span className="sr-only">Action</span></th>
            </tr></thead>
            <tbody>
              {list.length === 0 ? (
                <tr><td colSpan={10} style={{ ...td, color: MUTED, padding: "16px 10px" }}>Aucun site ne correspond. Réactivez un statut ou élargissez les filtres.</td></tr>
              ) : list.slice(0, shown).map((s) => {
                const g = s.g;
                const hl = { color: FT.red, background: "rgba(176,66,90,.10)", fontWeight: 650 };
                const hw = { background: "rgba(208,138,30,.14)", fontWeight: 650 };
                return (
                  <tr key={s.id} tabIndex={0} onClick={() => onOpenSite(s.id)} onKeyDown={(e) => { if (e.key === "Enter") onOpenSite(s.id); }} style={{ cursor: "pointer" }}>
                    <td style={{ ...td, fontWeight: 700, color: INK }}>{s.lab}</td>
                    <td style={td}>{s.dname}</td>
                    <td style={td}><Strip s={s} GM={GM} srcs={Q.srcs} /></td>
                    <td style={{ ...td, ...(g.st <= 1 ? hl : g.st === 2 ? hw : {}) }}>{s.last ? dfr(s.last) : "Aucune"}</td>
                    <td style={tdn}>{g.tail != null ? fmtN(g.tail) : "–"}</td>
                    <td style={tdn}>{g.nMiss || "–"}</td>
                    <td style={{ ...tdn, ...(g.tot > 0 && g.st < 4 ? hl : {}) }}>{g.tot ? fmtN(g.tot) : "–"}</td>
                    <td style={tdn}>{g.kwh ? fmtN(g.kwh) : "–"}</td>
                    <td style={td}><span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><span aria-hidden style={{ width: 10, height: 10, borderRadius: 2, background: GST[g.st][2] }} />{GST[g.st][1]}</span></td>
                    <td style={td} onKeyDown={(e) => e.stopPropagation()}>{g.st <= 3 && g.tot > 0 && /^[A-Z]{3}_/.test(s.id) && (
                      <OuvrirTicket style={{ ...smallBtn, padding: "3px 9px" }} pre={{ source: "NON_PARVENUE", site_code: s.id, montant: g.tot, periode: manquants(s).at(-1),
                        probleme: `Facture non parvenue : ${g.nMiss} mois manquant(s) (${manquants(s).slice(-6).map(ml).join(", ")}), contrat ${s.ca || "n.d."}, dernière facture ${s.last ? dfr(s.last) : "aucune"}.` }}>Ticket</OuvrirTicket>
                    )}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 10, fontSize: 12.5, color: MUTED }}>
          <span role="status">{fmtN(Math.min(shown, list.length))} sur {fmtN(list.length)} sites, {fmtN(sum)} FCFA HTVA estimés</span>
          {shown < list.length && <button type="button" style={smallBtn} onClick={() => setShown((n) => n + 100)}>Afficher 100 de plus</button>}
        </div>
      </Panel>
    </div>
  );
}
