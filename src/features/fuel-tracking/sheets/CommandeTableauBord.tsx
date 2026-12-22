// Tableau de bord de la commande, repris du fichier « Commande FUEL ESCO SENEGAL » du Fuel Manager (22/12/2026) :
//   - Synthèse Commande : par catégorie / batch et par typologie facturée résumée, mois vs M-1 (Nbre de site, commande
//     normale, saison hivernale, total, écarts), lignes d'ajustement saisies, TOTAL COMMANDE et « Check » ;
//   - Suivi des livraisons de la commande M-1 (onglet « Database_cmde ») ;
//   - Zone overview et Sites avec stock en excès (> 500 L utilisables après le mois).
// Une valeur non calculée reste « n.d. » (saison hivernale, ajustement non saisi) : jamais 0 inventé.
import { useState, type CSSProperties } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { saisirAjustementsCommande, type CommandeCycle, type CommandeSyntheseFM } from "@/services/fuelTracking";
import { Card, SheetTitle } from "../ui";
import { FT } from "../theme";
import { monthLabel } from "../helpers";
import { BarChart2, MapPin, Truck, Warehouse } from "lucide-react";

const n0 = (v: number | null | undefined) => (v == null ? "n.d." : Math.round(v).toLocaleString("fr-FR"));
const th: CSSProperties = { padding: "7px 9px", fontSize: 10.5, fontWeight: 800, color: FT.text, background: FT.slateL, textAlign: "center",
  borderBottom: `1px solid ${FT.borderStrong}`, whiteSpace: "nowrap" };
const td: CSSProperties = { padding: "6px 9px", fontSize: 12.5, borderBottom: `1px solid ${FT.border}`, textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };
const lib: CSSProperties = { ...td, textAlign: "left" };
const ecart = (v: number | null | undefined) => ({ ...td, color: v == null || v === 0 ? FT.textSub : v > 0 ? FT.green : FT.red });

function Entete({ cour, prev }: { cour: string; prev: string }) {
  return (
    <thead>
      <tr>
        <th style={{ ...th, textAlign: "left" }} rowSpan={2}>Libellé</th>
        <th style={th} colSpan={4}>{cour}</th>
        <th style={th} colSpan={4}>{prev}</th>
        <th style={th} colSpan={2}>Écart</th>
      </tr>
      <tr>{["Nbre de site", "Commande normale", "Saison hivernale", "TOTAL", "Nbre de site", "Commande normale", "Saison hivernale", "TOTAL", "Site", "Qté"].map((h, i) =>
        <th key={i} style={th}>{h}</th>)}</tr>
    </thead>
  );
}

function Ligne({ r }: { r: CommandeSyntheseFM }) {
  const gras = r.is_total_row ? { fontWeight: 800, background: FT.slateL } : {};
  return (
    <tr>
      <td style={{ ...lib, ...gras }}>{r.label}</td>
      <td style={{ ...td, ...gras }}>{n0(r.nb_sites)}</td><td style={{ ...td, ...gras }}>{n0(r.commande_normale_l)}</td>
      <td style={{ ...td, ...gras, color: FT.textSub }}>{n0(r.commande_hivernale_l)}</td><td style={{ ...td, ...gras }}>{n0(r.total_l)}</td>
      <td style={{ ...td, ...gras }}>{n0(r.nb_sites_prev)}</td><td style={{ ...td, ...gras }}>{n0(r.commande_normale_prev_l)}</td>
      <td style={{ ...td, ...gras, color: FT.textSub }}>{n0(r.commande_hivernale_prev_l)}</td><td style={{ ...td, ...gras }}>{n0(r.total_prev_l)}</td>
      <td style={{ ...ecart(r.ecart_sites), ...gras }}>{n0(r.ecart_sites)}</td><td style={{ ...ecart(r.ecart_qte_l), ...gras }}>{n0(r.ecart_qte_l)}</td>
    </tr>
  );
}

function SyntheseCommande({ d, peut }: { d: CommandeCycle; peut: boolean }) {
  const s = d.synthese!;
  const qc = useQueryClient();
  const [val, setVal] = useState<Record<string, string>>(() => Object.fromEntries(s.ajustements.map((a) => [a.cle, a.total_l == null ? "" : String(a.total_l)])));
  const [msg, setMsg] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: () => saisirAjustementsCommande(d.mois, val),
    onSuccess: () => { setMsg("Ajustements enregistrés."); void qc.invalidateQueries({ queryKey: ["commande-cycle"] }); },
    onError: (e) => setMsg((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Erreur"),
  });
  const cour = monthLabel(d.mois), prev = monthLabel(s.mois_prev);
  const t = s.total_commande;
  const modifiable = peut && !d.gelee;
  return (
    <Card padded={false} style={{ padding: 16 }}>
      <SheetTitle icon={<BarChart2 size={16} />} title="Synthèse Commande"
        subtitle={`Tableau de bord du fichier du Fuel Manager — commande calculée ${cour} face à ${prev} (${s.source_prev === "cycle" ? "cycle précédent validé" : "fichier Ops importé"}).`} />
      <div style={{ overflowX: "auto", marginTop: 10 }}>
        <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 980 }} aria-label="Synthèse Commande par catégorie">
          <Entete cour={cour} prev={prev} />
          <tbody>
            <tr><td colSpan={11} style={{ ...lib, fontWeight: 800, color: FT.textMid, background: FT.cardAlt }}>CATÉGORIE</td></tr>
            {s.categorie.map((r) => <Ligne key={`c-${r.label}`} r={r} />)}
            {s.ajustements.map((a) => (
              <tr key={a.cle}>
                <td style={lib}>{a.label}</td><td style={td} />
                <td style={td}>{modifiable
                  ? <input aria-label={`${a.label} ${cour} (L)`} value={val[a.cle] ?? ""} inputMode="decimal" placeholder="n.d."
                      onChange={(e) => setVal((x) => ({ ...x, [a.cle]: e.target.value }))} style={{ width: 90, fontSize: 12, textAlign: "right" }} />
                  : n0(a.total_l)}</td>
                <td style={td} /><td style={td}>{n0(a.total_l)}</td><td style={td} /><td style={td}>{n0(a.total_prev_l)}</td><td style={td} />
                <td style={td}>{n0(a.total_prev_l)}</td><td style={td} />
                <td style={ecart(a.total_l == null || a.total_prev_l == null ? null : a.total_l - a.total_prev_l)}>
                  {a.total_l == null || a.total_prev_l == null ? "n.d." : n0(a.total_l - a.total_prev_l)}</td>
              </tr>
            ))}
            <tr style={{ fontWeight: 800 }}>
              <td style={{ ...lib, fontWeight: 800, background: FT.blueL }}>{t.label}</td>
              <td style={{ ...td, background: FT.blueL }}>{n0(t.nb_sites)}</td><td style={{ ...td, background: FT.blueL }}>{n0(t.total_l)}</td>
              <td style={{ ...td, background: FT.blueL, color: FT.textSub }}>n.d.</td><td style={{ ...td, background: FT.blueL }}>{n0(t.total_l)}</td>
              <td style={{ ...td, background: FT.blueL }}>{n0(t.nb_sites_prev)}</td><td style={{ ...td, background: FT.blueL }}>{n0(t.total_prev_l)}</td>
              <td style={{ ...td, background: FT.blueL, color: FT.textSub }}>n.d.</td><td style={{ ...td, background: FT.blueL }}>{n0(t.total_prev_l)}</td>
              <td style={{ ...ecart(t.ecart_sites), background: FT.blueL }}>{n0(t.ecart_sites)}</td>
              <td style={{ ...ecart(t.ecart_qte_l), background: FT.blueL }}>{n0(t.ecart_qte_l)}</td>
            </tr>
            <tr><td colSpan={11} style={{ ...lib, fontWeight: 800, color: FT.textMid, background: FT.cardAlt }}>TYPOLOGIE FACTURÉE</td></tr>
            {s.typologie.map((r) => <Ligne key={`t-${r.label}`} r={r} />)}
            <tr>
              <td style={{ ...lib, fontWeight: 800 }}>Check</td><td style={td} />
              <td style={{ ...td, color: s.check_l === 0 ? FT.green : FT.red, fontWeight: 800 }}>{n0(s.check_l)}</td><td style={td} /><td style={td} /><td style={td} />
              <td style={{ ...td, color: s.check_prev_l === 0 ? FT.green : FT.red, fontWeight: 800 }}>{n0(s.check_prev_l)}</td><td style={td} colSpan={4} />
            </tr>
          </tbody>
        </table>
      </div>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 8, fontSize: 11.5, color: FT.textSub }}>
        {modifiable && <button type="button" onClick={() => m.mutate()} disabled={m.isPending}
          style={{ fontSize: 12, fontWeight: 700, padding: "5px 11px", borderRadius: 8, border: `1px solid ${FT.borderStrong}`, background: FT.card, cursor: "pointer" }}>
          Enregistrer les ajustements</button>}
        {msg && <span role="status">{msg}</span>}
        <span>Saison hivernale : stock « saison des pluies » non calculé (n.d.). Typologie résumée déduite des sources d'énergie installées (« Typo opérations »). Check = catégories − typologies (doit valoir 0).</span>
      </div>
    </Card>
  );
}

function SuiviLivraisons({ d }: { d: CommandeCycle }) {
  const l = d.suivi_livraisons!;
  const items: Array<[string, string, string?]> = [
    ["Quantité commandée validée", `${n0(l.commande_l)} L`, `${n0(l.sites_commandes)} sites · ${l.source_commande ?? "aucune commande trouvée"}`],
    ["Livré (ENOC) sur la commande", `${n0(l.livre_sur_commande_l)} L`, `${n0(l.nb_livraisons)} livraison(s) · ${n0(l.livre_total_l)} L livrés au total`],
    ["Taux de réalisation", l.taux_realisation_pct == null ? "n.d." : `${l.taux_realisation_pct.toLocaleString("fr-FR")} %`, "livré / commandé"],
    ["Sites livrés / non livrés", `${n0(l.sites_livres)} / ${n0(l.sites_non_livres)}`, `${n0(l.livre_hors_commande_l)} L livrés hors commande`],
  ];
  return (
    <Card padded={false} style={{ padding: 16 }}>
      <SheetTitle icon={<Truck size={16} />} title={`Suivi des livraisons — commande ${monthLabel(l.mois)}`} subtitle="Commandé validé face aux livraisons ENOC (camion EYDON et cartes TOTAL) du mois." />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12, marginTop: 10 }}>
        {items.map(([a, b, c]) => (
          <div key={a} style={{ borderLeft: `3px solid ${FT.blue}`, paddingLeft: 10 }}>
            <div style={{ fontSize: 10, fontWeight: 800, color: FT.textSub, textTransform: "uppercase" }}>{a}</div>
            <div style={{ fontSize: 18, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>{b}</div>
            {c && <div style={{ fontSize: 11, color: FT.textMid }}>{c}</div>}
          </div>
        ))}
      </div>
    </Card>
  );
}

function Zones({ d }: { d: CommandeCycle }) {
  const z = d.zones!;
  return (
    <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
      <Card padded={false} style={{ padding: 16, flex: "1 1 460px" }}>
        <SheetTitle icon={<MapPin size={16} />} title="Zone overview" subtitle={`Par zone de livraison (ENOC) : sites à commander et sites avec plus de ${n0(z.seuil_l)} L utilisables après le mois.`} />
        <div style={{ overflow: "auto", maxHeight: 380, marginTop: 10 }}>
          <table style={{ borderCollapse: "collapse", width: "100%" }} aria-label="Commande par zone de livraison">
            <thead><tr>{["Zone", "Sites", "Sites à commander", "Commande (L)", "Sites en excès", "Excédent (L)"].map((h) => <th key={h} style={{ ...th, position: "sticky", top: 0 }}>{h}</th>)}</tr></thead>
            <tbody>{z.zones.map((r) => (
              <tr key={r.zone}><td style={lib}>{r.zone}</td><td style={td}>{n0(r.sites)}</td><td style={td}>{n0(r.sites_a_commander)}</td>
                <td style={{ ...td, fontWeight: 700 }}>{n0(r.commande_l)}</td><td style={td}>{n0(r.sites_exces)}</td><td style={td}>{n0(r.exces_l)}</td></tr>
            ))}</tbody>
          </table>
        </div>
      </Card>
      <Card padded={false} style={{ padding: 16, flex: "1 1 460px" }}>
        <SheetTitle icon={<Warehouse size={16} />} title="Sites avec stock en excès"
          subtitle={`${n0(z.nb_sites_exces)} site(s), ${n0(z.exces_total_l)} L utilisables (stock final estimé − ${n0(z.seuil_l)} L) : sources possibles de ponction vers un site de la même zone.`} />
        <div style={{ overflow: "auto", maxHeight: 380, marginTop: 10 }}>
          <table style={{ borderCollapse: "collapse", width: "100%" }} aria-label="Sites avec stock en excès">
            <thead><tr>{["Site", "Zone", "Stock début", "Besoin du mois", "Stock final estimé", "Utilisable"].map((h) => <th key={h} style={{ ...th, position: "sticky", top: 0 }}>{h}</th>)}</tr></thead>
            <tbody>{z.sites_exces.map((r) => (
              <tr key={r.site_id}><td style={lib}><b>{r.site_id}</b> <span style={{ color: FT.textSub }}>{r.site_name}</span></td><td style={lib}>{r.zone ?? "—"}</td>
                <td style={td}>{n0(r.stock_debut_l)}</td><td style={td}>{n0(r.besoin_rationnel_l)}</td><td style={td}>{n0(r.stock_final_estime_l)}</td>
                <td style={{ ...td, fontWeight: 700, color: FT.green }}>{n0(r.utilisable_l)}</td></tr>
            ))}</tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export function CommandeTableauBord({ d }: { d: CommandeCycle }) {
  if (!d.existe || !d.synthese) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, marginBottom: 14 }}>
      <SyntheseCommande key={`${d.mois}-${JSON.stringify(d.synthese.ajustements)}`} d={d} peut={d.droits.valider} />
      {d.suivi_livraisons && <SuiviLivraisons d={d} />}
      {d.zones && <Zones d={d} />}
    </div>
  );
}
