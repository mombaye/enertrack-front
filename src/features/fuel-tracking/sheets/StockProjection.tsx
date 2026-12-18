// src/features/fuel-tracking/sheets/StockProjection.tsx
// Suivis Stock — « Stocks projetés & sites à risque » : même interface et même process que la feuille Dashboard du classeur
// « Esco Senegal _Projection Stock & Sites a risque_v5.xlsx ». Bouton « Plus de détail » : les tableaux des onglets
// 1. DG RunTime Tracker, 4. Fuel Stock Tracker et 3. Fuel Deliveries Tracker (pagination serveur).
// Écart assumé avec le fichier : un site sans relevé a un stock INCONNU (« n.d. »), jamais 0 L.

import { useState, type CSSProperties, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Clock3, Fuel, ListTree, Search, Truck } from "lucide-react";
import {
  getStockProjection,
  getStockProjectionDetail,
  type ProjectionDetailRow,
  type ProjectionVue,
  type StockProjectionDashboard,
  type StockProjectionDetail,
} from "@/services/fuelTracking";
import { Card, EmptyState, ErrorState, Modal, Pager, Skeleton } from "../ui";
import { FT } from "../theme";

const n0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const n1 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
const n2 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nd = <span style={{ color: FT.textSub }} title="Donnée absente : jamais remplacée par 0">n.d.</span>;
const L = (v: number | null | undefined) => (v === null || v === undefined ? nd : `${n0.format(v)} L`);
const num = (v: number | null | undefined, f = n0) => (v === null || v === undefined ? nd : f.format(v));
const dmy = (s: string | null | undefined) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : null);
const dm = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
const pct = (v: number | null | undefined) => (v === null || v === undefined ? nd : `${v > 0 ? "+" : ""}${Math.round(v * 100)} %`);

const PRIO_TONE: Record<string, [string, string]> = {
  "1": [FT.redL, FT.red], "2": [FT.orangeL, FT.orange], "3": [FT.orangeL, FT.orange], "4": [FT.blueL, FT.blue],
  "5": [FT.greenL, FT.green], "6": [FT.slateL, FT.slate], n: [FT.slateL, FT.slate],
};
function Prio({ p }: { p: string | null | undefined }) {
  if (!p) return nd;
  const [bg, fg] = PRIO_TONE[p[0]] ?? PRIO_TONE.n;
  return <span style={{ background: bg, color: fg, padding: "2px 8px", borderRadius: 999, fontWeight: 700, fontSize: 11.5, whiteSpace: "nowrap" }}>{p}</span>;
}
const STATUT_TONE: Record<string, [string, string]> = {
  OK: [FT.greenL, FT.green], "À SURVEILLER": [FT.orangeL, FT.orange], CRITIQUE: [FT.redL, FT.red], "À RAVITAILLER": [FT.redL, FT.red],
  "SANS DONNÉE": [FT.slateL, FT.slate], "DONNÉES INSUFFISANTES": [FT.slateL, FT.slate], "SANS GE": [FT.slateL, FT.slate], "SANS CPH": [FT.slateL, FT.slate],
  Fiable: [FT.greenL, FT.green], "À confirmer": [FT.orangeL, FT.orange], "Stock inconnu": [FT.slateL, FT.slate],
  "ACTUALISÉ": [FT.greenL, FT.green], "À RAFRAÎCHIR": [FT.orangeL, FT.orange], "NON RENSEIGNÉ": [FT.slateL, FT.slate],
};
function Badge({ v }: { v: string | null | undefined }) {
  if (!v) return nd;
  const [bg, fg] = STATUT_TONE[v] ?? [FT.slateL, FT.slate];
  return <span style={{ background: bg, color: fg, padding: "2px 8px", borderRadius: 999, fontWeight: 700, fontSize: 11.5, whiteSpace: "nowrap" }}>{v}</span>;
}

const sectionTitle: CSSProperties = { fontSize: 12, fontWeight: 800, color: FT.navy, letterSpacing: ".02em", margin: "0 0 10px" };

// ─── Feuille Dashboard ──────────────────────────────────────────────────────

export function StockProjection() {
  const q = useQuery({ queryKey: ["stock-projection"], queryFn: getStockProjection, staleTime: 5 * 60_000 });
  const [detail, setDetail] = useState(false);
  const [vue, setVue] = useState<ProjectionVue | null>(null);

  if (q.isLoading) return <div style={{ display: "grid", gap: 12 }}><Skeleton h={110} /><Skeleton h={90} /><Skeleton h={260} /></div>;
  if (q.isError || !q.data) return <ErrorState />;
  const d = q.data;
  if (!d.kpis.sites_suivis) return <EmptyState icon={<Fuel size={18} />} title="Aucun site à projeter" subtitle="Aucune donnée FMS ni site avec GE pour la fenêtre." />;
  if (vue) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <Header d={d} onDetail={() => setDetail(true)} />
        <DetailPage vue={vue} onVue={setVue} onBack={() => setVue(null)} />
        {detail && <DetailModal onClose={() => setDetail(false)} onPick={(v) => { setVue(v); setDetail(false); }} />}
      </div>
    );
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <Header d={d} onDetail={() => setDetail(true)} />
      <Kpis d={d} />
      <Heatmap d={d} />
      <PremiersSites d={d} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))", gap: 14 }}>
        <ProjectionParc d={d} />
        <Regions d={d} />
      </div>
      <Top15 d={d} />
      <Historique d={d} />
      <Retenir d={d} />
      <Lecture d={d} />
      {detail && <DetailModal onClose={() => setDetail(false)} onPick={(v) => { setVue(v); setDetail(false); }} />}
    </div>
  );
}

function Header({ d, onDetail }: { d: StockProjectionDashboard; onDetail: () => void }) {
  return (
    <div style={{ background: FT.headerGrad, color: FT.textOnDark, borderRadius: FT.radius, padding: "16px 20px", display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
      <div style={{ flex: "1 1 420px" }}>
        <div style={{ fontSize: 19, fontWeight: 800, letterSpacing: "-.01em" }}>ESCO SN · Stocks projetés & sites à risque</div>
        <div style={{ fontSize: 12.5, color: FT.textOnDarkSub, marginTop: 4 }}>
          Données du tracker au {dmy(d.date_donnees)} · projection sur 30 jours sans livraison · {n0.format(d.kpis.sites_suivis)} sites (GE déterminé ou stock de fuel)
        </div>
      </div>
      <span style={{ fontSize: 12.5, fontWeight: 700, background: "rgba(255,255,255,.14)", padding: "6px 12px", borderRadius: 999 }}>● Données au {dm(d.date_donnees)}</span>
      <button type="button" onClick={onDetail}
              style={{ height: 38, padding: "0 16px", borderRadius: 10, border: "none", background: "#fff", color: FT.navy, fontWeight: 800, fontSize: 13, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}>
        <ListTree size={16} /> Plus de détail
      </button>
    </div>
  );
}

function Kpi({ label, value, sub, tone }: { label: string; value: ReactNode; sub: ReactNode[]; tone?: string }) {
  return (
    <div style={{ background: FT.card, border: `1px solid ${FT.border}`, borderRadius: FT.radius, padding: "12px 14px" }}>
      <div style={{ fontSize: 10.5, fontWeight: 800, color: FT.textSub, letterSpacing: ".04em" }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 800, color: tone ?? FT.text, margin: "4px 0 2px" }}>{value}</div>
      {sub.map((s, i) => <div key={i} style={{ fontSize: 11.5, color: FT.textMid }}>{s}</div>)}
    </div>
  );
}

function Kpis({ d }: { d: StockProjectionDashboard }) {
  const k = d.kpis;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))", gap: 10 }}>
      <Kpi label="SITES SUIVIS" value={n0.format(k.sites_suivis)} sub={[`${n0.format(k.sites_ge)} GE · ${n0.format(k.sites_sans_ge)} cuves sans GE`, `${n0.format(k.stocks_a_confirmer)} stocks à confirmer`, `${n0.format(k.stocks_inconnus)} stocks inconnus`]} />
      <Kpi label="STOCK DU PARC" value={L(k.stock_parc_l)} sub={[`au ${dmy(d.date_donnees)}`, k.valeur_parc_fcfa === null ? "valeur n.d. (prix du litre absent)" : `${n1.format(k.valeur_parc_fcfa / 1e6)} M FCFA`]} />
      <Kpi label="IMMÉDIAT" tone={FT.red} value={n0.format(k.immediat)} sub={[`${n0.format(k.immediat_qte_l)} L à commander`, `dont ${n0.format(k.immediat_stock_nul)} à stock nul`]} />
      <Kpi label="SOUS 7 JOURS" tone={FT.orange} value={n0.format(k.sous_7j)} sub={[`${n0.format(k.sous_7j_qte_l)} L à commander`, `dont ${n0.format(k.sous_3j)} sous 3 jours`]} />
      <Kpi label="À SEC SOUS 7 J" value={n0.format(k.a_sec_7j)} sub={[`≤ 14 j : ${n0.format(k.a_sec_14j)} sites`, "sans livraison"]} />
      <Kpi label="À CONFIRMER" value={n0.format(k.a_confirmer_prioritaires)} sub={[`sur ${n0.format(k.prioritaires)} prioritaires`, "mesure à refaire sur site"]} />
      <Kpi label="STOCK À J+30" value={L(k.stock_j30_l)} sub={[k.evolution_j30 === null ? "—" : `${pct(k.evolution_j30)} vs aujourd'hui`, `conso du parc ${n0.format(k.conso_parc_l_j)} L/j`]} />
    </div>
  );
}

function Heatmap({ d }: { d: StockProjectionDashboard }) {
  const ambre = 20, rouge = 40;
  const tone = (v: number) => (v >= rouge ? [FT.red, "#fff"] : v >= ambre ? ["#F59E0B", "#111"] : v >= 2 ? ["#FCD9A8", FT.text] : v >= 1 ? ["#FDEFD9", FT.text] : [FT.slateL, FT.textSub]);
  return (
    <Card>
      <div style={sectionTitle}>PROJECTION — NOMBRE DE SITES SOUS LEUR SEUIL DE RAVITAILLEMENT, PAR RÉGION ET PAR JOUR (sans nouvelle livraison)</div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ borderCollapse: "separate", borderSpacing: 2, fontSize: 11.5, width: "100%" }}>
          <thead><tr>
            <th scope="col" style={{ textAlign: "left", padding: "4px 6px", color: FT.textSub }}>Région</th>
            {d.jours_projection.map((j) => <th key={j} scope="col" style={{ padding: "4px 2px", color: FT.textSub, fontWeight: 600, minWidth: 34 }}>{dm(j)}</th>)}
            <th scope="col" style={{ padding: "4px 6px", color: FT.textSub }}>Max</th>
          </tr></thead>
          <tbody>
            {d.heatmap.map((r) => (
              <tr key={r.region}>
                <th scope="row" style={{ textAlign: "left", padding: "4px 6px", whiteSpace: "nowrap", fontWeight: r.region === "Parc" ? 800 : 600 }}>{r.region}</th>
                {r.jours.map((v, i) => { const [bg, fg] = tone(v); return <td key={i} style={{ background: bg, color: fg, textAlign: "center", borderRadius: 4, padding: "4px 0", fontWeight: 600 }}>{v}</td>; })}
                <td style={{ textAlign: "center", fontWeight: 800 }}>{r.max}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ fontSize: 11.5, color: FT.textSub, marginTop: 8 }}>
        Paliers : 0 · 1 · 2 et plus · ≥ {ambre} (ambre) · ≥ {rouge} (rouge) sites sous le seuil ce jour-là. Ligne « Parc » : total. Seuil par site : tableau « Fuel Stock Tracker ».
      </div>
    </Card>
  );
}

function PremiersSites({ d }: { d: StockProjectionDashboard }) {
  const t = d.top.slice(0, 5);
  if (!t.length) return null;
  return (
    <div style={{ background: FT.redL, border: `1px solid ${FT.red}33`, borderRadius: FT.radius, padding: "10px 14px", fontSize: 13, color: FT.text }}>
      <b>▶ À ravitailler en premier :</b>{" "}
      {t.map((r, i) => (
        <span key={r.site_id}>{i > 0 && "   ·   "}<b>{r.site_id}</b>{r.region ? ` (${r.region})` : ""} · {r.quantite_a_commander_l === null ? "qté n.d. (cuve non renseignée)" : `${n0.format(r.quantite_a_commander_l)} L`}</span>
      ))}
    </div>
  );
}

function ProjectionParc({ d }: { d: StockProjectionDashboard }) {
  const v = d.projection_parc_l;
  const max = Math.max(1, d.kpis.stock_parc_l, ...v);
  const sous = d.heatmap.find((h) => h.region === "Parc")?.jours ?? [];
  return (
    <Card>
      <div style={sectionTitle}>PROJECTION DU PARC — STOCK [L] ET SITES SOUS LE SEUIL</div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 150 }}>
        {v.map((x, i) => (
          <div key={i} title={`${dmy(d.jours_projection[i])} : ${n0.format(x)} L · ${sous[i] ?? 0} sites sous le seuil`}
               style={{ flex: 1, height: `${(x / max) * 100}%`, background: FT.blue, borderRadius: "3px 3px 0 0", minHeight: 2 }} />
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: FT.textSub, marginTop: 4 }}>
        <span>{dm(d.jours_projection[0])} · {n0.format(v[0] ?? 0)} L</span><span>{dm(d.jours_projection[v.length - 1])} · {n0.format(v[v.length - 1] ?? 0)} L · {sous[sous.length - 1] ?? 0} sites sous le seuil</span>
      </div>
    </Card>
  );
}

function Regions({ d }: { d: StockProjectionDashboard }) {
  const max = Math.max(1, ...d.regions.map((r) => r.total_7j));
  return (
    <Card>
      <div style={sectionTitle}>SITES À RAVITAILLER SOUS 7 JOURS PAR RÉGION</div>
      <div style={{ display: "grid", gap: 8 }}>
        {d.regions.map((r) => (
          <div key={r.region} style={{ display: "grid", gridTemplateColumns: "120px 1fr 40px", gap: 8, alignItems: "center", fontSize: 12 }}>
            <span style={{ fontWeight: 600 }}>{r.region}</span>
            <div style={{ display: "flex", height: 14, background: FT.slateL, borderRadius: 4, overflow: "hidden" }}>
              <div title={`Immédiat : ${r.immediat}`} style={{ width: `${(r.immediat / max) * 100}%`, background: FT.red }} />
              <div title={`Sous 3 j : ${r.sous_3j}`} style={{ width: `${(r.sous_3j / max) * 100}%`, background: FT.orange }} />
              <div title={`Sous 7 j : ${r.sous_7j}`} style={{ width: `${(r.sous_7j / max) * 100}%`, background: "#F5C26B" }} />
            </div>
            <b style={{ textAlign: "right" }}>{r.total_7j}</b>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", gap: 14, fontSize: 11.5, color: FT.textMid, marginTop: 10 }}>
        <span><i style={{ display: "inline-block", width: 10, height: 10, background: FT.red, borderRadius: 2 }} /> Immédiat</span>
        <span><i style={{ display: "inline-block", width: 10, height: 10, background: FT.orange, borderRadius: 2 }} /> Sous 3 j</span>
        <span><i style={{ display: "inline-block", width: 10, height: 10, background: "#F5C26B", borderRadius: 2 }} /> Sous 7 j</span>
      </div>
    </Card>
  );
}

const th: CSSProperties = { position: "sticky", top: 0, zIndex: 1, background: FT.slateL, color: FT.text, fontSize: 10.5, fontWeight: 800, textAlign: "center", padding: "8px 8px", borderBottom: `1px solid ${FT.borderStrong}`, whiteSpace: "nowrap" };
const td: CSSProperties = { padding: "7px 8px", borderBottom: `1px solid ${FT.border}`, fontSize: 12, textAlign: "center", whiteSpace: "nowrap" };

function Top15({ d }: { d: StockProjectionDashboard }) {
  return (
    <Card>
      <div style={sectionTitle}>LES 15 SITES À RAVITAILLER EN PRIORITÉ — classés par marge avant la date limite de commande</div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: 0 }}>
          <thead><tr>{["Rang", "Site", "Nom", "Région", "Stock [L]", "Seuil [L]", "Auton. [j]", "Date limite de commande", "Rupture projetée", "À commander [L]", "Priorité", "Mes."].map((h) => <th key={h} scope="col" style={th}>{h}</th>)}</tr></thead>
          <tbody>
            {d.top.map((r) => (
              <tr key={r.site_id}>
                <td style={td}>{r.rang}</td><td style={{ ...td, fontWeight: 700 }}>{r.site_id}</td><td style={{ ...td, textAlign: "left" }}>{r.site_name ?? nd}</td>
                <td style={td}>{r.region ?? "Sans région"}</td><td style={td}>{num(r.stock_l)}</td><td style={td}>{num(r.seuil_l)}</td><td style={td}>{num(r.autonomie_j, n1)}</td>
                <td style={td}>{r.date_limite_commande ? (r.date_limite_commande < d.date_donnees ? <b style={{ color: FT.red }}>dépassée</b> : dmy(r.date_limite_commande)) : nd}</td>
                <td style={td}>{(r.stock_l ?? 1) <= 0 ? <b style={{ color: FT.red }}>à sec</b> : r.date_rupture ? dmy(r.date_rupture) : "> 1 an"}</td>
                <td style={td}>{r.quantite_a_commander_l === null ? <span title="Cuve non renseignée" style={{ color: FT.textSub }}>n.d.</span> : n0.format(r.quantite_a_commander_l)}</td>
                <td style={td}><Prio p={r.priorite} /></td>
                <td style={td} title={r.mesure ?? ""}>{r.mesure === "Fiable" ? "●" : "○"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ fontSize: 11.5, color: FT.textSub, marginTop: 8 }}>● mesure fiable · ○ mesure à confirmer</div>
    </Card>
  );
}

function Historique({ d }: { d: StockProjectionDashboard }) {
  const h = d.historique;
  const max = Math.max(1, ...h.map((x) => Math.max(x.conso_parc_l, x.livraisons_l)));
  const rhMax = Math.max(1, ...h.map((x) => x.rh_moyen ?? 0));
  return (
    <Card>
      <div style={sectionTitle}>HISTORIQUE DE LA FENÊTRE DU TRACKER ({h.length} JOURS) — LIVRAISONS, CONSOMMATION, TEMPS DE MARCHE</div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 140 }}>
        {h.map((x) => (
          <div key={x.date} title={`${dmy(x.date)} · conso ${n0.format(x.conso_parc_l)} L · livraisons ${n0.format(x.livraisons_l)} L · Rh moyen ${x.rh_moyen === null ? "n.d." : n2.format(x.rh_moyen) + " h"}`}
               style={{ flex: 1, display: "flex", alignItems: "flex-end", gap: 1, height: "100%", position: "relative" }}>
            <div style={{ flex: 1, height: `${(x.conso_parc_l / max) * 100}%`, background: FT.blue, borderRadius: "2px 2px 0 0" }} />
            <div style={{ flex: 1, height: `${(x.livraisons_l / max) * 100}%`, background: FT.green, borderRadius: "2px 2px 0 0" }} />
            {x.rh_moyen !== null && <div style={{ position: "absolute", left: "35%", bottom: `${(x.rh_moyen / rhMax) * 100}%`, width: 5, height: 5, borderRadius: 5, background: FT.orange }} />}
          </div>
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: FT.textSub, marginTop: 4 }}>
        <span>{dmy(h[0]?.date)}</span>
        <span style={{ display: "flex", gap: 12 }}>
          <span><i style={{ display: "inline-block", width: 10, height: 10, background: FT.blue, borderRadius: 2 }} /> Conso du parc [L/j]</span>
          <span><i style={{ display: "inline-block", width: 10, height: 10, background: FT.green, borderRadius: 2 }} /> Livraisons [L/j]</span>
          <span><i style={{ display: "inline-block", width: 8, height: 8, background: FT.orange, borderRadius: 8 }} /> Rh moyen par GE [h/j]</span>
        </span>
        <span>{dmy(h[h.length - 1]?.date)}</span>
      </div>
    </Card>
  );
}

function Retenir({ d }: { d: StockProjectionDashboard }) {
  const marks = ["①", "②", "③", "④", "⑤", "⑥"];
  return (
    <Card>
      <div style={sectionTitle}>CE QU'IL FAUT RETENIR</div>
      <div style={{ display: "grid", gap: 6, fontSize: 13, color: FT.text }}>
        {d.retenir.map((t, i) => <div key={i}>{marks[i]} {t}</div>)}
      </div>
    </Card>
  );
}

function Lecture({ d }: { d: StockProjectionDashboard }) {
  const p = d.parametres;
  return (
    <Card>
      <div style={sectionTitle}>MODE DE LECTURE ET FRAÎCHEUR DES DONNÉES</div>
      <div style={{ display: "grid", gap: 6, fontSize: 12.5, color: FT.textMid, lineHeight: 1.5 }}>
        <div>Projection : stock du site à la date des données (stock jour par jour du « Fuel Deliveries Tracker ») diminué chaque jour de la conso journalière retenue, sans aucune livraison.</div>
        <div>Seuil de ravitaillement par site = {p.seuil_jours} jours d'autonomie × conso retenue, au moins {n0.format(p.seuil_min_l)} L.</div>
        <div>Conso retenue = Rh des 7 derniers jours × CPH du site (repli : conso du dernier bilan). Marge avant commande = jours avant le seuil − délai de ravitaillement ({p.delai_j} j) ; priorité : ≤ 0 immédiat, ≤ 3 j, ≤ 7 j, ≤ 14 j, &gt; 14 j.</div>
        <div>Mesure « À confirmer » : dernière mesure de stock de plus de {p.fraicheur_j} jours ou bilan passé sous zéro : la projection repose sur un stock incertain. Quantité à commander = au plus {p.commande_max_j} jours de conso, dans la limite de la cuve.</div>
        <div>Stock de départ : relevé le plus récent (registre stock validé ou stock final du dernier bilan), puis + livraisons ENOC (Truck / EYDON, Carte Total, ponctions) − conso, recalé sur la jauge finale de chaque ravitaillement. Un site sans aucun relevé est « stock inconnu », jamais compté à 0 L.</div>
        <div>Prix du litre : {d.prix_litre === null ? "non renseigné (valeurs en FCFA n.d.)" : `${n0.format(d.prix_litre)} FCFA`}. Calcul mis à jour automatiquement avec les données FMS et ENOC (cache 10 min).</div>
      </div>
    </Card>
  );
}

// ─── « Plus de détail » : les 3 tableaux ────────────────────────────────────

const VUES: { key: ProjectionVue; label: string; sub: string; icon: ReactNode }[] = [
  { key: "runtime", label: "DG RunTime Tracker", sub: "Temps de marche des GE, Rh par jour sur 41 jours", icon: <Clock3 size={20} /> },
  { key: "stock", label: "Fuel Stock Tracker", sub: "Seuils, priorité de ravitaillement, projection 30 jours", icon: <Fuel size={20} /> },
  { key: "livraisons", label: "Fuel Deliveries Tracker", sub: "Livraisons, conso et stock jour par jour", icon: <Truck size={20} /> },
];

function DetailModal({ onClose, onPick }: { onClose: () => void; onPick: (v: ProjectionVue) => void }) {
  return (
    <Modal title="Plus de détail" onClose={onClose} maxWidth={560}>
      <div style={{ display: "grid", gap: 10 }}>
        {VUES.map((v) => (
          <button key={v.key} type="button" onClick={() => onPick(v.key)}
                  style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", borderRadius: 12, border: `1px solid ${FT.border}`, background: FT.card, cursor: "pointer", textAlign: "left" }}>
            <span style={{ width: 40, height: 40, borderRadius: 10, background: FT.blueL, color: FT.blue, display: "grid", placeItems: "center", flexShrink: 0 }}>{v.icon}</span>
            <span><b style={{ display: "block", fontSize: 14, color: FT.text }}>{v.label}</b><span style={{ fontSize: 12.5, color: FT.textSub }}>{v.sub}</span></span>
          </button>
        ))}
      </div>
    </Modal>
  );
}

/** Tracker choisi, affiché directement sur la page (à la place du tableau de bord), avec retour au tableau de bord. */
function DetailPage({ vue, onVue, onBack }: { vue: ProjectionVue; onVue: (v: ProjectionVue) => void; onBack: () => void }) {
  const cur = VUES.find((v) => v.key === vue)!;
  return (
    <Card>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
        <button type="button" onClick={onBack}
                style={{ height: 32, padding: "0 12px", borderRadius: 8, border: `1px solid ${FT.border}`, background: FT.card, color: FT.navy, fontWeight: 700, fontSize: 12.5, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}>
          <ArrowLeft size={14} /> Tableau de bord
        </button>
        <div style={{ fontSize: 15, fontWeight: 800, color: FT.text }}>{cur.label}</div>
        <span style={{ fontSize: 12, color: FT.textSub }}>{cur.sub}</span>
        <div role="group" aria-label="Choisir le tracker" style={{ display: "flex", gap: 6, marginLeft: "auto", flexWrap: "wrap" }}>
          {VUES.map((v) => (
            <button key={v.key} type="button" onClick={() => onVue(v.key)} aria-pressed={v.key === vue}
                    style={{ height: 32, padding: "0 12px", borderRadius: 999, border: `1px solid ${v.key === vue ? FT.navy : FT.border}`, background: v.key === vue ? FT.navy : FT.card, color: v.key === vue ? "#fff" : FT.textMid, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>
              {v.label}
            </button>
          ))}
        </div>
      </div>
      <DetailTable vue={vue} key={vue} />
    </Card>
  );
}

const FILTRES: Record<ProjectionVue, { champ: "statut" | "priorite" | "mesure"; label: string; options: [string, string][] }[]> = {
  runtime: [{ champ: "statut", label: "Statut GE", options: [["OK", "OK"], ["À SURVEILLER", "À surveiller"], ["CRITIQUE", "Critique"], ["DONNÉES INSUFFISANTES", "Données insuffisantes"], ["SANS DONNÉE", "Sans donnée"]] }],
  stock: [
    { champ: "priorite", label: "Priorité", options: [["1", "1 · Immédiat"], ["2", "2 · Sous 3 j"], ["3", "3 · Sous 7 j"], ["4", "4 · Sous 14 j"], ["5", "5 · > 14 j"], ["6", "6 · Sans conso"], ["n.d.", "Stock inconnu"]] },
    { champ: "mesure", label: "Mesure", options: [["Fiable", "Fiable"], ["À confirmer", "À confirmer"]] },
  ],
  livraisons: [],
};

function DetailTable({ vue }: { vue: ProjectionVue }) {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [search, setSearch] = useState("");
  const [region, setRegion] = useState("");
  const [f, setF] = useState<Record<string, string>>({});
  const q = useQuery({
    queryKey: ["stock-projection-detail", vue, page, limit, search, region, f],
    queryFn: () => getStockProjectionDetail({ vue, page, limit, search, region, ...f }),
    placeholderData: (prev) => prev,
  });
  const d = q.data;
  const sel: CSSProperties = { height: 34, borderRadius: 8, border: `1px solid ${FT.border}`, padding: "0 8px", fontSize: 13, background: FT.card, color: FT.text };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <label style={{ display: "flex", alignItems: "center", gap: 6, ...sel, minWidth: 220 }}>
          <Search size={14} color={FT.textSub} />
          <input aria-label="Rechercher un site" placeholder="Rechercher un site" value={search}
                 onChange={(e) => { setSearch(e.target.value); setPage(1); }} style={{ border: "none", outline: "none", fontSize: 13, width: "100%", background: "transparent", color: FT.text }} />
        </label>
        <select aria-label="Région" value={region} onChange={(e) => { setRegion(e.target.value); setPage(1); }} style={sel}>
          <option value="">Toutes les régions</option>
          {(d?.regions ?? []).map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
        {FILTRES[vue].map((fi) => (
          <select key={fi.champ} aria-label={fi.label} value={f[fi.champ] ?? ""} onChange={(e) => { setF({ ...f, [fi.champ]: e.target.value }); setPage(1); }} style={sel}>
            <option value="">{fi.label} : tous</option>
            {fi.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        ))}
        {d && <span style={{ fontSize: 12, color: FT.textSub, marginLeft: "auto" }}>{n0.format(d.count)} sites · données au {dmy(d.date_donnees)}</span>}
      </div>
      {q.isError ? <ErrorState /> : !d ? <Skeleton h={320} /> : !d.results.length ? (
        <EmptyState icon={<Search size={18} />} title="Aucun site" subtitle="Aucun site ne correspond aux filtres." />
      ) : (
        <div style={{ overflow: "auto", maxHeight: "70vh", border: `1px solid ${FT.border}`, borderRadius: 10, opacity: q.isFetching ? 0.6 : 1 }}>
          {vue === "runtime" && <RuntimeTable d={d} />}
          {vue === "stock" && <StockTable d={d} />}
          {vue === "livraisons" && <LivraisonsTable d={d} />}
        </div>
      )}
      {d && d.count > 0 && (
        <Pager page={page} totalPages={Math.max(1, Math.ceil(d.count / limit))} hasPrev={page > 1} hasNext={page * limit < d.count}
               onPrev={() => setPage(page - 1)} onNext={() => setPage(page + 1)} pageSize={limit} onPageSizeChange={(s) => { setLimit(s); setPage(1); }} />
      )}
    </div>
  );
}

const stickyId: CSSProperties = { position: "sticky", left: 0, background: FT.card, zIndex: 2, fontWeight: 700 };
const Ident = ({ r }: { r: ProjectionDetailRow }) => (
  <>
    <td style={{ ...td, ...stickyId }}>{r.site_id}</td>
    <td style={{ ...td, textAlign: "left", maxWidth: 180, overflow: "hidden", textOverflow: "ellipsis" }} title={r.site_name ?? ""}>{r.site_name ?? nd}</td>
    <td style={td}>{r.region ?? "Sans région"}</td>
  </>
);
const HeadIdent = ({ top = 0 }: { top?: number }) => (
  <>
    <th scope="col" style={{ ...th, top, left: 0, zIndex: 4 }}>ID du site</th><th scope="col" style={{ ...th, top }}>Nom du site</th><th scope="col" style={{ ...th, top }}>Région O&M</th>
  </>
);

function RuntimeTable({ d }: { d: StockProjectionDetail }) {
  const tol = d.parametres.tolerance_target;
  const cell = (v: number | null, t: number | null): CSSProperties => {
    if (v === null) return { color: FT.textSub };
    if (!t) return {};
    return v > t * (1 + tol) ? { background: FT.redL, color: FT.red } : v < t * (1 - tol) ? { background: FT.blueL, color: FT.blue } : { background: FT.greenL, color: FT.green };
  };
  return (
    <table style={{ borderCollapse: "separate", borderSpacing: 0 }}>
      <thead><tr>
        <HeadIdent />
        {["Type de GE", "Fuel target [L/mois]", `Jours avec donnée FMS (sur ${d.jours.length})`, "Rh moyen de la fenêtre [h/j]", "Statut fonctionnement GE", "Rh moyen 7 derniers jours [h/j]", "Tendance 7 j vs fenêtre", "Target Rh [h/j]"].map((h) => <th key={h} scope="col" style={th}>{h}</th>)}
        {d.jours.map((j) => <th key={j} scope="col" style={th}>{dm(j)}</th>)}
      </tr></thead>
      <tbody>
        {d.results.map((r) => (
          <tr key={r.site_id}>
            <Ident r={r} />
            <td style={td}>{r.type_ge ?? nd}</td><td style={td}>{num(r.target_l_mois)}</td><td style={td}>{r.jours_fms}</td>
            <td style={td}>{num(r.rh_moy, n2)}</td><td style={td}><Badge v={r.statut_ge} /></td><td style={{ ...td, fontWeight: 700 }}>{num(r.rh_7j, n2)}</td>
            <td style={td}>{pct(r.tendance_7j)}</td><td style={td}>{num(r.target_rh, n2)}</td>
            {(r.rh as (number | null)[]).map((v, i) => (
              <td key={i} style={{ ...td, ...cell(v, r.target_rh) }} title={`${dmy(d.jours[i])} · source : ${(r.rh_sources as (string | null)[])[i] ?? "aucune"}`}>{v === null ? "·" : n1.format(v)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function StockTable({ d }: { d: StockProjectionDetail }) {
  return (
    <table style={{ borderCollapse: "separate", borderSpacing: 0 }}>
      <thead><tr>
        <HeadIdent />
        {["Rang", "Cuve [L]", "Stock retenu [L]", "Date de la dernière mesure", "Source de la mesure", "Statut d'actualisation", "Alerte autonomie", "Seuil de ravitaillement [L]",
          "CPH [L/h]", "Rh retenu moyen [h/j]", "Conso journalière retenue [L/j]", "Origine de la conso", "Statut consommation", `Autonomie au ${dm(d.date_donnees)} [j]`,
          "Jours avant le seuil", "Date de passage sous le seuil", "Date limite de commande", "Marge avant commande [j]", "Date de rupture projetée",
          "Quantité à commander [L]", "Priorité de ravitaillement", "Mesure du stock"].map((h) => <th key={h} scope="col" style={th}>{h}</th>)}
        {d.jours_projection.map((j) => <th key={j} scope="col" style={th}>{dm(j)}</th>)}
      </tr></thead>
      <tbody>
        {d.results.map((r) => (
          <tr key={r.site_id}>
            <Ident r={r} />
            <td style={td}>{r.rang ?? "—"}</td><td style={td}>{num(r.capacite_l)}</td><td style={{ ...td, fontWeight: 700 }}>{num(r.stock_l)}</td>
            <td style={td}>{dmy(r.recale_le && r.recale_le > (r.ancre_date ?? "") ? r.recale_le : r.ancre_date) ?? nd}</td>
            <td style={{ ...td, textAlign: "left" }}>{r.recale_le && r.recale_le > (r.ancre_date ?? "") ? "Jauge finale de refueling" : r.ancre_source ?? nd}</td>
            <td style={td}><Badge v={r.actualisation} /></td><td style={td}><Badge v={r.alerte} /></td><td style={td}>{num(r.seuil_l)}</td>
            <td style={td} title={r.cph_source ?? ""}>{num(r.cph_l_h, n2)}</td><td style={td}>{num(r.rh_7j, n2)}</td><td style={{ ...td, fontWeight: 700 }}>{num(r.conso_retenue_l_j, n1)}</td>
            <td style={{ ...td, textAlign: "left" }}>{r.conso_source ?? nd}</td><td style={td}><Badge v={r.statut_conso} /></td>
            <td style={td}>{num(r.autonomie_j, n1)}</td><td style={td}>{num(r.jours_avant_seuil, n1)}</td><td style={td}>{dmy(r.date_passage_seuil) ?? nd}</td>
            <td style={td}>{dmy(r.date_limite_commande) ?? nd}</td><td style={td}>{num(r.marge_j, n1)}</td><td style={td}>{dmy(r.date_rupture) ?? nd}</td>
            <td style={{ ...td, fontWeight: 700 }}>{r.quantite_a_commander_l === null ? <span title="Cuve non renseignée" style={{ color: FT.textSub }}>n.d.</span> : n0.format(r.quantite_a_commander_l)}</td>
            <td style={td}><Prio p={r.priorite} /></td><td style={td}><Badge v={r.mesure} /></td>
            {(r.projection as (number | null)[]).map((v, i) => (
              <td key={i} style={{ ...td, ...(v !== null && r.seuil_l !== null && v < r.seuil_l ? { background: v <= 0 ? FT.redL : FT.orangeL, color: v <= 0 ? FT.red : FT.orange } : {}) }}>{v === null ? "·" : n0.format(v)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const GRILLE: [string, string][] = [["grille_eydon", "Livré EYDON"], ["grille_total", "Livré TOTAL"], ["grille_ponction", "Ponction"], ["conso", "Conso [L]"], ["grille_stock", "Stock fin de journée [L]"], ["grille_ecart", "Écart fuel/vols [L]"]];

function LivraisonsTable({ d }: { d: StockProjectionDetail }) {
  return (
    <table style={{ borderCollapse: "separate", borderSpacing: 0 }}>
      <thead>
        <tr>
          <th colSpan={14} scope="colgroup" style={{ ...th, height: 33, boxSizing: "border-box", textAlign: "left" }}>RÉCAPITULATIF PAR SITE — fenêtre de {d.jours.length} jours</th>
          {d.jours.map((j) => <th key={j} colSpan={GRILLE.length} scope="colgroup" style={{ ...th, height: 33, boxSizing: "border-box", borderLeft: `2px solid ${FT.borderStrong}` }}>{dmy(j)}</th>)}
        </tr>
        <tr>
          <HeadIdent top={33} />
          {["Date du stock de départ", "Stock de départ [L]", "Source", "Livré EYDON (fenêtre) [L]", "Livré TOTAL (fenêtre) [L]", "Ponctions (fenêtre) [L]", "Jours avec livraison",
            "Date du dernier passage", "Jours depuis le dernier passage", "Total écart fuel/vols [L]", "Nb d'écarts < −50 L"].map((h) => <th key={h} scope="col" style={{ ...th, top: 33 }}>{h}</th>)}
          {d.jours.map((j) => GRILLE.map(([k, h], i) => <th key={j + k} scope="col" style={{ ...th, top: 33, fontWeight: 700, ...(i === 0 ? { borderLeft: `2px solid ${FT.borderStrong}` } : {}) }}>{h}</th>))}
        </tr>
      </thead>
      <tbody>
        {d.results.map((r) => (
          <tr key={r.site_id}>
            <Ident r={r} />
            <td style={td}>{dmy(r.ancre_date) ?? nd}</td><td style={td}>{num(r.ancre_stock_l)}</td><td style={{ ...td, textAlign: "left" }}>{r.ancre_source ?? nd}</td>
            <td style={td}>{num(r.livre_eydon_l)}</td><td style={td}>{num(r.livre_total_l)}</td><td style={td}>{num(r.ponctions_l)}</td><td style={td}>{r.jours_avec_livraison}</td>
            <td style={td}>{dmy(r.dernier_passage) ?? nd}</td><td style={td}>{num(r.jours_depuis_passage)}</td>
            <td style={{ ...td, color: (r.ecart_total_l ?? 0) < 0 ? FT.red : undefined }}>{num(r.ecart_total_l)}</td><td style={td}>{r.nb_ecarts_50}</td>
            {d.jours.map((j, di) => GRILLE.map(([k], i) => {
              const v = (r[k] as (number | null)[])[di];
              const zero = (k.startsWith("grille_") && k !== "grille_stock" && k !== "grille_ecart" && v === 0);
              return (
                <td key={j + k} style={{ ...td, ...(i === 0 ? { borderLeft: `2px solid ${FT.borderStrong}` } : {}), color: zero ? FT.border : k === "grille_ecart" && v !== null && v < -50 ? FT.red : k === "grille_stock" ? FT.text : undefined, fontWeight: k === "grille_stock" ? 700 : undefined }}>
                  {v === null ? "·" : zero ? "0" : n0.format(v)}
                </td>
              );
            }))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
