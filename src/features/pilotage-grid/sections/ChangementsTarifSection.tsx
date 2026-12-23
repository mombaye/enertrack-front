// Changements de tarif — portage React de l'onglet « tar » de l'interface d'origine (module TAR de public/pilotage-app/index.html),
// au design du module Fuel (lot 3, 23/12/2026). Mêmes données (jeu « tarifs »), mêmes calculs, mêmes colonnes ; rien d'ajouté.
// Une valeur absente s'affiche « – » ou « n.d. », jamais 0.
import { useMemo, useState, type CSSProperties, type KeyboardEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { FT } from "@/features/fuel-tracking/theme";
import { getPgDataset, pgApiError } from "@/services/pilotageGrid";
import { card, KpiRow, Panel, smallBtn, StateBox, td, tdn, th, thn } from "../PgUi";
import { dfr, f1, fmtN, money, MUTED, RULE } from "../format";

// Ligne d'un changement de contrat (indices de l'interface d'origine) :
// 0 site · 1 nom · 2 ancien contrat · 3 nouveau contrat · 4 tarif avant · 5 tarif après · 6 bascule · 7/8 puissance avant/après ·
// 9/10 factures avant/après · 11/12 kWh/jour avant/après · 13/14 FCFA/kWh avant/après · 15 écart · 16 économie annuelle ·
// 17 factures de l'ancien après bascule · 18 HTVA ancien après bascule · 19 dont payé · 20 kWh ancien après · 21/22 composantes
// avant/après · 23/24 K1/K2 après · 25 part K2 · 26 changement de tarif · 27..30 HTVA et kWh avant/après · 31 début période avant
export type TarRow = Array<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Comp = Record<string, number | null>;
export type TarifsData = {
  comp: { PMP: Comp; PGP: Comp };
  rows: TarRow[];
  bands: Array<[string, number | null, number | null, number | null, number | null]>;
  inv: Record<string, Array<any>>; // eslint-disable-line @typescript-eslint/no-explicit-any
};

const CL = ["Énergie", "Prime fixe", "Redevance", "TCO", "Cos φ", "Rappels et autres"];
const CL_COLORS = ["#E0741A", "#1E5B8E", "#7A9A3A", "#8E8E8E", "#2E7D5B", "#D08A1E"];
const SON = "#E0741A";
const AKT = "#1E5B8E";
const UP = "#B0425A";
const DOWN = "#2E7D5B";

const nd = (v: number | null | undefined) => v == null || Number.isNaN(v);
const pu1 = (v: number | null | undefined) => (nd(v) ? "–" : f1(v as number));
const sg = (v: number | null | undefined) => (nd(v) ? "–" : `${(v as number) > 0 ? "+" : ""}${fmtN(v as number)}`);
const ratio = (a: number, b: number) => (b ? a / b : null);

/** Calculs de l'en-tête (mêmes règles que l'interface d'origine). */
export function calculsTarif(rows: TarRow[]) {
  const P = rows.filter((r) => r[26] && r[4] === "PMP" && r[5] === "PGP");
  const O = rows.filter((r) => !r[26]);
  const X = rows.filter((r) => r[26] && !(r[4] === "PMP" && r[5] === "PGP"));
  const ok = P.filter((r) => r[13] != null && r[14] != null);
  const somme = (l: TarRow[], i: number) => l.reduce((a, r) => a + (r[i] || 0), 0);
  const pb = ratio(somme(ok, 27), somme(ok, 28));
  const pa = ratio(somme(ok, 29), somme(ok, 30));
  return {
    P, O, X, ok, pb, pa,
    gain: somme(ok, 16),
    ov: somme(P, 18), ovp: somme(P, 19), ov2: somme([...O, ...X], 18),
    nbSites: new Set(rows.map((r) => r[0])).size,
    nbSitesP: new Set(P.map((r) => r[0])).size,
  };
}

const cliquable: CSSProperties = { cursor: "pointer" };
const onEnter = (fn: () => void) => (e: KeyboardEvent) => { if (e.key === "Enter") fn(); };

export function ChangementsTarifSection({ onOpenSite }: { onOpenSite: (siteKey: string) => void }) {
  const q = useQuery({ queryKey: ["pg-dataset", "tarifs"], queryFn: () => getPgDataset("tarifs") as Promise<TarifsData>, staleTime: Infinity });
  if (q.isLoading) return <StateBox kind="loading">Chargement des changements de tarif…</StateBox>;
  if (q.isError) return <StateBox kind="error">Chargement impossible ({pgApiError(q.error)}).</StateBox>;
  const D = q.data;
  if (!D || !Array.isArray(D.rows) || D.rows.length === 0) return <StateBox kind="empty">Aucun changement de contrat dans le jeu « Changements de tarif ».</StateBox>;
  return <Contenu D={D} onOpenSite={onOpenSite} />;
}

function Contenu({ D, onOpenSite }: { D: TarifsData; onOpenSite: (siteKey: string) => void }) {
  const c = useMemo(() => calculsTarif(D.rows), [D.rows]);
  const [sk, setSk] = useState(16);
  const [sd, setSd] = useState(-1);
  const [cle, setCle] = useState<string | null>(null);
  const C = D.comp;
  const B = D.bands ?? [];

  const tries = useMemo(() => [...c.P].sort((a, b) => {
    const x = a[sk], y = b[sk];
    if (x == null) return 1;
    if (y == null) return -1;
    return (typeof x === "string" ? x.localeCompare(y, "fr") : x - y) * sd;
  }), [c.P, sk, sd]);

  const defaut = useMemo(() => c.P.filter((r) => r[16] != null).sort((a, b) => b[16] - a[16])[0] ?? null, [c.P]);
  const cur = (cle ? c.P.find((r) => `${r[0]}|${r[3]}` === cle) : null) ?? defaut;

  const trier = (k: number) => {
    if (sk === k) setSd(-sd);
    else { setSk(k); setSd([0, 6].includes(k) ? 1 : -1); }
  };

  const evol = c.pa != null && c.pb ? (c.pa / c.pb) * 100 - 100 : null;
  const sansTarif = [...new Set(c.X.map((r) => r[0]))].join(", ");
  const pmpPrix = B.find((b) => b[2] != null)?.[2];
  const pmpPrixFin = [...B].reverse().find((b) => b[2] != null)?.[2];
  const bascule = B.find((b) => b[2] != null && b[4] != null && (b[4] as number) < (b[2] as number));

  const cm: Array<[string, string, string]> = C ? [
    ["Facturation", nd(C.PMP.nd) ? "–" : `tous les ${Math.round(C.PMP.nd as number)} jours`, nd(C.PGP.nd) ? "–" : `tous les ${Math.round(C.PGP.nd as number)} jours`],
    ["Puissance souscrite (médiane)", nd(C.PMP.ps) ? "–" : `${f1((C.PMP.ps as number) / 1000)} kVA`, nd(C.PGP.ps) ? "–" : `${f1(C.PGP.ps as number)} kVA`],
    ["Consommation médiane", nd(C.PMP.kwhm) ? "–" : `${fmtN(C.PMP.kwhm as number)} kWh/mois`, nd(C.PGP.kwhm) ? "–" : `${fmtN(C.PGP.kwhm as number)} kWh/mois`],
    ["Prix de l'énergie", "prix unique", `K1 ${pu1(C.PGP.p1)} · K2 ${pu1(C.PGP.p2)} FCFA/kWh`],
    ["Part de la pointe (K2)", "–", nd(C.PGP.k2p) ? "–" : `${f1((C.PGP.k2p as number) * 100)} %`],
    ["Prime fixe mensuelle (médiane)", "aucune", nd(C.PGP.pfm) ? "–" : `${fmtN(C.PGP.pfm as number)} FCFA`],
    ...(["en", "pf", "rd", "tco", "cos"] as const).map((k, i) => [CL[i], pu1(C.PMP[k]), pu1(C.PGP[k])] as [string, string, string]),
    ["Total HTVA", pu1(C.PMP.pu), pu1(C.PGP.pu)],
    ["Factures analysées", `${nd(C.PMP.n) ? "–" : fmtN(C.PMP.n as number)} (${C.PMP.sites ?? "–"} sites)`, `${nd(C.PGP.n) ? "–" : fmtN(C.PGP.n as number)} (${C.PGP.sites ?? "–"} sites)`],
  ] : [];

  const autres = [...c.O, ...c.X].sort((a, b) => (b[18] || 0) - (a[18] || 0));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <Panel title="Changements de contrat et de tarif"
        note={`Un changement de contrat est détecté quand un site est facturé sur un nouveau n° de contrat ; la bascule est le premier jour facturé du nouveau contrat. Sur ${fmtN(D.rows.length)} changements (${fmtN(c.nbSites)} sites), ${fmtN(c.P.length)} sont un passage du tarif PMP au tarif PGP (${fmtN(c.nbSitesP)} sites), ${fmtN(c.O.length)} gardent le même tarif${c.X.length ? ` et ${c.X.length} passent par un contrat sans tarif renseigné (${sansTarif})` : ""}. Les bascules PMP → PGP datent surtout de juillet 2025 et d'avril à juillet 2026 : pour les plus récentes, l'« après » ne repose que sur 2 ou 3 factures.`}>
        <KpiRow items={[
          ["Sites ayant changé de contrat", fmtN(c.nbSites), `${fmtN(D.rows.length)} changements`],
          ["Dont passage PMP → PGP", `${fmtN(c.nbSitesP)} sites`, `${fmtN(c.ok.length)} avec un avant et un après mesurables`],
          ["Prix HTVA moyen, avant (PMP)", c.pb == null ? "n.d." : `${f1(c.pb)} FCFA/kWh`, "12 mois avant la bascule"],
          ["Prix HTVA moyen, après (PGP)", c.pa == null ? "n.d." : `${f1(c.pa)} FCFA/kWh`, evol == null ? "n.d." : `${evol.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} % vs PMP`],
          ["Économie annuelle estimée", `${money(c.gain)} FCFA`, "à consommation constante"],
          ["Ancien contrat facturé après bascule", `${money(c.ov + c.ov2)} FCFA`, `dont ${money(c.ov)} sur les sites PMP → PGP (${money(c.ovp)} payés)`],
        ]} />
      </Panel>

      <Panel title="PMP et PGP : deux structures de prix"
        note="Toutes les factures PMP et PGP du parc depuis janvier 2025 (hors valeurs aberrantes), HTVA par kWh facturé. La PMP facture l'énergie à un prix unique tous les deux mois, sans prime fixe ni cos φ. La PGP facture tous les mois une prime fixe, l'énergie en heures pleines (K1) et en pointe (K2), et applique une bonification ou une pénalité selon le cos φ.">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", gap: 12 }}>
          <div style={{ ...card, padding: 12, minWidth: 0 }}>
            <h4 style={{ margin: "0 0 2px", fontSize: 13, color: FT.text }}>Composantes du prix moyen</h4>
            <p style={{ margin: "0 0 8px", fontSize: 12, color: FT.textSub }}>FCFA HTVA par kWh facturé.</p>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: 0 }}>
                <thead><tr><th scope="col" style={th}>Élément</th><th scope="col" style={thn}>PMP</th><th scope="col" style={thn}>PGP</th></tr></thead>
                <tbody>
                  {cm.map((r, i) => (
                    <tr key={r[0]} style={i === 11 ? { background: FT.slateL } : undefined}>
                      <td style={{ ...td, fontWeight: i === 11 ? 800 : 400 }}>{r[0]}</td>
                      <td style={{ ...tdn, fontWeight: i === 11 ? 800 : 400 }}>{r[1]}</td>
                      <td style={{ ...tdn, fontWeight: i === 11 ? 800 : 400 }}>{r[2]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div style={{ ...card, padding: 12, minWidth: 0 }}>
            <h4 style={{ margin: "0 0 2px", fontSize: 13, color: FT.text }}>Prix moyen selon la consommation mensuelle</h4>
            <p style={{ margin: "0 0 8px", fontSize: 12, color: FT.textSub }}>
              {`Le prix PMP reste presque constant (${pu1(pmpPrix)} à ${pu1(pmpPrixFin)} FCFA/kWh) ; en PGP la prime fixe est diluée quand la consommation augmente. La PGP devient moins chère à partir de la tranche ${bascule ? bascule[0] : "–"} kWh/mois.`}
            </p>
            <div style={{ height: 280 }} role="img" aria-label="Prix moyen PMP et PGP par tranche de consommation mensuelle">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={B.map((b) => ({ tranche: b[0], PMP: b[2], PGP: b[4], nPMP: b[1], nPGP: b[3] }))} margin={{ top: 8, right: 12, left: 4, bottom: 24 }}>
                  <CartesianGrid stroke={RULE} vertical={false} />
                  <XAxis dataKey="tranche" tick={{ fontSize: 10.5, fill: MUTED }} interval={0} angle={-45} textAnchor="end" height={56}
                    label={{ value: "kWh par mois", position: "insideBottom", offset: -18, fontSize: 11, fill: MUTED }} />
                  <YAxis tick={{ fontSize: 10.5, fill: MUTED }} label={{ value: "FCFA HTVA / kWh", angle: -90, position: "insideLeft", fontSize: 11, fill: MUTED }} />
                  <Tooltip labelFormatter={(l) => `${l} kWh/mois`}
                    formatter={(v, name, item) => [`${v == null ? "–" : `${f1(v as number)} FCFA/kWh`} (${fmtN(Number((item?.payload as Record<string, number>)?.[name === "PMP" ? "nPMP" : "nPGP"] ?? 0))} factures)`, name]} />
                  <Legend verticalAlign="bottom" wrapperStyle={{ fontSize: 12, paddingTop: 20 }} />
                  <Line type="monotone" dataKey="PMP" stroke={SON} strokeWidth={2} dot={{ r: 3 }} connectNulls isAnimationActive={false} />
                  <Line type="monotone" dataKey="PGP" stroke={AKT} strokeWidth={2} dot={{ r: 3 }} connectNulls isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </Panel>

      <Panel title="Sites passés de PMP à PGP"
        note="Avant : factures de l'ancien contrat PMP sur les 12 mois précédant la bascule. Après : toutes les factures du nouveau contrat PGP. L'économie annuelle est estimée à consommation constante : consommation journalière après bascule × 365 × (prix avant − prix après). « Ancien contrat après bascule » : part, au prorata des jours, des factures de l'ancien contrat qui couvrent des jours postérieurs à la bascule. Cliquez sur une ligne pour le détail.">
        <div style={{ overflow: "auto", maxHeight: 520 }}>
          <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: 0, minWidth: 1180 }}>
            <thead><tr>
              {([[0, "Site", false], [null, "Site_Name", false], [6, "Bascule", false], [11, "kWh/jour avant", true], [12, "kWh/jour après", true],
                [13, "FCFA/kWh avant", true], [14, "FCFA/kWh après", true], [15, "Écart", true], [16, "Économie annuelle estimée", true],
                [10, "Factures PGP", true], [18, "Ancien contrat après bascule (HTVA)", true], [19, "dont payé", true]] as Array<[number | null, string, boolean]>)
                .map(([k, l, n]) => (
                  <th key={l} scope="col" style={{ ...(n ? thn : th), ...(k != null ? cliquable : {}) }}
                    aria-sort={k != null && k === sk ? (sd > 0 ? "ascending" : "descending") : undefined}>
                    {k != null ? <button type="button" onClick={() => trier(k)} style={{ all: "unset", cursor: "pointer" }}>{l}{k === sk ? (sd > 0 ? " ▲" : " ▼") : ""}</button> : l}
                  </th>
                ))}
            </tr></thead>
            <tbody>
              {tries.map((r) => {
                const on = r === cur;
                const k = `${r[0]}|${r[3]}`;
                return (
                  <tr key={k} tabIndex={0} onClick={() => setCle(k)} onKeyDown={onEnter(() => setCle(k))} aria-selected={on}
                    style={{ cursor: "pointer", background: on ? FT.blueL : undefined }}>
                    <td style={{ ...td, fontWeight: 700 }}>{r[0]}</td>
                    <td style={td}>{r[1]}</td>
                    <td style={td}>{dfr(r[6])}</td>
                    <td style={tdn}>{pu1(r[11])}</td>
                    <td style={tdn}>{pu1(r[12])}</td>
                    <td style={tdn}>{pu1(r[13])}</td>
                    <td style={tdn}>{pu1(r[14])}</td>
                    <td style={{ ...tdn, fontWeight: 600, color: r[15] == null ? MUTED : r[15] < 0 ? DOWN : UP }}>{r[15] == null ? "–" : `${r[15] > 0 ? "+" : ""}${f1(r[15])}`}</td>
                    <td style={tdn}>{r[16] == null ? <span style={{ color: MUTED }}>pas de référence</span> : fmtN(r[16])}</td>
                    <td style={tdn}>{r[10] ?? "–"}</td>
                    <td style={{ ...tdn, ...(r[18] > 0 ? { background: FT.orangeL, fontWeight: 700 } : {}) }}>{r[18] ? fmtN(r[18]) : "–"}</td>
                    <td style={tdn}>{r[19] ? fmtN(r[19]) : "–"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {cur && <Detail r={cur} inv={D.inv?.[`${cur[0]}|${cur[3]}`] ?? []} onOpenSite={onOpenSite} />}
      </Panel>

      <Panel title="Autres changements de contrat (même tarif)"
        note="Remplacement de contrat sans changement de catégorie tarifaire, le plus souvent PGP vers PGP (changement de compteur ou de titulaire). Cliquez sur une ligne pour ouvrir la fiche du site.">
        {autres.length === 0 ? <StateBox kind="empty">Aucun autre changement de contrat.</StateBox> : (
          <div style={{ overflow: "auto", maxHeight: 520 }}>
            <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: 0, minWidth: 1100 }}>
              <thead><tr>
                {["Site", "Site_Name", "Tarif", "Ancien contrat", "Nouveau contrat", "Bascule"].map((h) => <th key={h} scope="col" style={th}>{h}</th>)}
                {["FCFA/kWh avant", "FCFA/kWh après", "Factures de l'ancien après bascule", "HTVA correspondant", "dont payé"].map((h) => <th key={h} scope="col" style={thn}>{h}</th>)}
              </tr></thead>
              <tbody>
                {autres.map((r, i) => (
                  <tr key={`${r[0]}|${r[3]}|${i}`} tabIndex={0} onClick={() => onOpenSite(r[0])} onKeyDown={onEnter(() => onOpenSite(r[0]))} style={{ cursor: "pointer" }}>
                    <td style={{ ...td, fontWeight: 700 }}>{r[0]}</td>
                    <td style={td}>{r[1]}</td>
                    <td style={td}>{r[4]}{r[4] !== r[5] ? ` → ${r[5]}` : ""}</td>
                    <td style={td}>{r[2]}</td>
                    <td style={td}>{r[3]}</td>
                    <td style={td}>{dfr(r[6])}</td>
                    <td style={tdn}>{pu1(r[13])}</td>
                    <td style={tdn}>{pu1(r[14])}</td>
                    <td style={tdn}>{r[17]}</td>
                    <td style={{ ...tdn, ...(r[18] > 0 ? { background: FT.orangeL, fontWeight: 700 } : {}) }}>{r[18] ? fmtN(r[18]) : "–"}</td>
                    <td style={tdn}>{r[19] ? fmtN(r[19]) : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

function Detail({ r, inv, onOpenSite }: { r: TarRow; inv: Array<any>; onOpenSite: (siteKey: string) => void }) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const attrs: Array<[string, string]> = [
    ["Ancien contrat", `${r[2]} (${r[4]})`],
    ["Nouveau contrat", `${r[3]} (${r[5]})`],
    ["Date de bascule", dfr(r[6])],
    ["Puissance souscrite", `${r[7] == null ? "–" : f1(r[7])} → ${r[8] == null ? "–" : f1(r[8])} kVA`],
    ["Période avant", r[31] ? `${dfr(r[31])} → ${dfr(r[6])}` : "–"],
    ["Factures avant / après", `${r[9] ?? 0} / ${r[10] ?? 0}`],
    ["Conso avant", r[11] == null ? "–" : `${f1(r[11])} kWh/jour`],
    ["Conso après", r[12] == null ? "–" : `${f1(r[12])} kWh/jour`],
    ["Prix avant (PMP)", `${pu1(r[13])} FCFA/kWh`],
    ["Prix après (PGP)", `${pu1(r[14])} FCFA/kWh`],
    ["Prix K1 / K2 après", r[23] == null ? "–" : `${f1(r[23])} / ${r[24] == null ? "–" : f1(r[24])} FCFA/kWh`],
    ["Part K2 après", r[25] == null ? "–" : `${f1(r[25] * 100)} %`],
    ["Économie annuelle estimée", r[16] == null ? "–" : `${fmtN(r[16])} FCFA`],
    ["Ancien contrat après bascule", r[18] ? `${fmtN(r[18])} FCFA, ${fmtN(r[20] ?? 0)} kWh` : "Aucune facture"],
  ];
  const comp = (a: Array<number | null> | null | undefined, i: number) => {
    const v = (a?.[i] as number) + (i === 5 ? (a?.[6] || 0) : 0);
    return v == null || Number.isNaN(v) ? 0 : v;
  };
  const barres = [
    { nom: `Avant (${r[4]})`, ...Object.fromEntries(CL.map((l, i) => [l, comp(r[21], i)])) },
    { nom: `Après (${r[5]})`, ...Object.fromEntries(CL.map((l, i) => [l, comp(r[22], i)])) },
  ];
  return (
    <section aria-label={`Détail du changement de tarif ${r[0]}`} style={{ ...card, marginTop: 14, padding: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 30, fontWeight: 800, color: FT.navy, letterSpacing: "-.01em" }}>{r[0]}</div>
          <div style={{ fontSize: 13, color: FT.textMid }}>{r[1]}</div>
        </div>
        <button type="button" style={smallBtn} onClick={() => onOpenSite(r[0])}>Ouvrir la fiche complète du site</button>
      </div>
      <dl style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: "10px 16px", margin: "12px 0 0" }}>
        {attrs.map(([l, v]) => (
          <div key={l}>
            <dt style={{ fontSize: 10.5, fontWeight: 800, color: FT.textSub, textTransform: "uppercase", letterSpacing: ".04em" }}>{l}</dt>
            <dd style={{ margin: "2px 0 0", fontSize: 13, fontWeight: 600, color: FT.text }}>{v}</dd>
          </div>
        ))}
      </dl>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", gap: 14, marginTop: 14 }}>
        <div style={{ minWidth: 0 }}>
          <h4 style={{ margin: "0 0 2px", fontSize: 13, color: FT.text }}>Décomposition du prix avant et après</h4>
          <p style={{ margin: "0 0 8px", fontSize: 12, color: FT.textSub }}>FCFA HTVA par kWh.</p>
          <div style={{ height: 220 }} role="img" aria-label="Décomposition du prix par kWh avant et après la bascule">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barres} layout="vertical" margin={{ top: 4, right: 12, left: 8, bottom: 4 }}>
                <CartesianGrid stroke={RULE} horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 10.5, fill: MUTED }} />
                <YAxis type="category" dataKey="nom" tick={{ fontSize: 11, fill: MUTED }} width={90} />
                <Tooltip formatter={(v, n) => [`${f1(Number(v))} FCFA/kWh`, n]} />
                <Legend wrapperStyle={{ fontSize: 11.5 }} />
                {CL.map((l, i) => <Bar key={l} dataKey={l} stackId="p" fill={CL_COLORS[i]} isAnimationActive={false} />)}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <h4 style={{ margin: "0 0 2px", fontSize: 13, color: FT.text }}>Factures autour de la bascule</h4>
          <p style={{ margin: "0 0 8px", fontSize: 12, color: FT.textSub }}>Ancien contrat sur les 13 mois précédents, puis nouveau contrat. En rouge : factures de l'ancien contrat couvrant des jours après la bascule.</p>
          {inv.length === 0 ? <StateBox kind="empty">Aucune facture détaillée pour ce changement.</StateBox> : (
            <div style={{ overflow: "auto", maxHeight: 300 }}>
              <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: 0 }}>
                <thead><tr>
                  <th scope="col" style={th}>Contrat</th><th scope="col" style={th}>Période</th><th scope="col" style={thn}>Jours</th><th scope="col" style={thn}>kWh</th>
                  <th scope="col" style={thn}>HTVA</th><th scope="col" style={thn}>FCFA/kWh</th><th scope="col" style={thn}>Prime fixe</th><th scope="col" style={thn}>Cos φ</th><th scope="col" style={th}>Statut</th>
                </tr></thead>
                <tbody>
                  {inv.map((x, i) => {
                    const hl: CSSProperties = x[14] ? { background: FT.redL, color: FT.red } : {};
                    return (
                      <tr key={i}>
                        <td style={{ ...td, ...hl }}>{x[0] === "a" ? "Ancien" : "Nouveau"} ({x[12] || "–"})</td>
                        <td style={{ ...td, ...hl }}>{dfr(x[1])} → {dfr(x[2])}</td>
                        <td style={{ ...tdn, ...hl }}>{x[3]}</td>
                        <td style={{ ...tdn, ...hl }}>{nd(x[4]) ? "–" : fmtN(x[4])}</td>
                        <td style={{ ...tdn, ...hl }}>{nd(x[5]) ? "–" : fmtN(x[5])}</td>
                        <td style={{ ...tdn, ...hl }}>{x[4] ? fmtN(x[5] / x[4]) : "–"}</td>
                        <td style={{ ...tdn, ...hl }}>{x[7] ? fmtN(x[7]) : "–"}</td>
                        <td style={{ ...tdn, ...hl }}>{x[10] ? sg(x[10]) : "–"}</td>
                        <td style={{ ...td, ...hl }}>{x[13]}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
