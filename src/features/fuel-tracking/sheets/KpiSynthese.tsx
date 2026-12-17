// src/features/fuel-tracking/sheets/KpiSynthese.tsx
// Synthèse du mois : mêmes KPI et même présentation (valeur + libellé, deux colonnes) que l'en-tête du fichier Closing,
// avec le design de l'application. Toutes les valeurs sont les totaux du tableau Suivi Conso (calculs EnerTrack, aucun fichier).
// Chaque valeur est cliquable : une fenêtre explique d'où elle vient et l'opération faite.
import { useState } from "react";
import type { AnalyseGroupe, ClosingKpis, ClosingKpiValue, ConsoEstimeeSynthese } from "@/services/fuelTracking";
import { Modal } from "../ui";
import { FT } from "../theme";

const LEFT = ["nb_sites_ge", "stock_initial_l", "appoint_initial_l", "commande_mois_suivant_l", "commande_non_livree_l", "livree_l", "autre_l"];
const MIDDLE = ["conso_moyenne_jour_l", "stock_final_l", "appoint_final_l", "conso_releves_l", "perdue_l", "check_l", "nb_sites"];
// Tableau envoyé à la Finance (bloc de droite de l'en-tête du Closing), recalculé à partir du tableau Suivi Conso ; couleurs du fichier
// signe : fond vert si la valeur est positive (économie vs mois précédent), rouge si négative (surconsommation)
const FINANCE: { id: string; color?: string; bg?: string; bold?: boolean; signe?: boolean }[] = [
  { id: "nb_jours" }, { id: "ecart_theorique_l", color: "#C00000" }, { id: "vol_probable_l", color: "#C00000" },
  { id: "estimation_conso_mois_l", bold: true }, { id: "ge_mobiles_l", color: "#6B3FC2" }, { id: "estimation_conso_prec_l", color: "#0070C0" },
  { id: "savings_l", bold: true, signe: true }, { id: "estimation_stock_fin_l", color: "#5B9BD5" },
  { id: "estimation_stock_fin_prec_l", color: "#0070C0" }, { id: "estimation_livraison_l", color: "#F4B183" },
];

const fmt = (k: string, n: number | null | undefined) => {
  if (n === null || n === undefined) return "n.d.";
  if (k === "conso_moyenne_jour_l") return n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (k === "check_l" && Math.abs(n) < 0.5) return "-";
  const r = Math.round(n);
  return r < 0 ? `(${Math.abs(r).toLocaleString("fr-FR")})` : r.toLocaleString("fr-FR");
};
const fr = (v: string) => v.split("-").reverse().join("/");

export function KpiSynthese({ data }: { data: ClosingKpis | null | undefined }) {
  const [open, setOpen] = useState<string | null>(null);
  if (!data) return null;
  const k = data.kpis;
  const [y, m] = data.mois.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  const full = !data.debut || (data.debut.endsWith("-01") && data.fin === `${data.mois}-${String(last).padStart(2, "0")}`);
  const titre = full ? new Date(y, m - 1, 1).toLocaleDateString("fr-FR", { month: "long", year: "numeric" }) : `du ${fr(data.debut!)} au ${fr(data.fin!)}`;

  const Row = ({ id }: { id: string }) => {
    const v: ClosingKpiValue | undefined = k[id];
    const neg = v?.valeur !== null && v?.valeur !== undefined && v.valeur < 0;
    return (
      <button type="button" onClick={() => setOpen(id)} title="Voir d'où vient cette valeur"
        style={{ display: "grid", gridTemplateColumns: "80px 1fr", gap: 10, alignItems: "baseline", width: "100%", textAlign: "left", padding: "3px 6px",
          border: "none", borderBottom: `1px solid ${FT.border}`, background: "transparent", cursor: "pointer", borderRadius: 6 }}
        onMouseEnter={(e) => { e.currentTarget.style.background = FT.blueL; }} onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}>
        <span style={{ textAlign: "right", fontWeight: 800, fontSize: 12.5, fontVariantNumeric: "tabular-nums", color: v?.valeur == null ? FT.textSub : neg ? FT.red : FT.navy }}>
          {fmt(id, v?.valeur)}
        </span>
        <span style={{ fontSize: 11.5, color: FT.text, lineHeight: 1.25 }}>{v?.libelle ?? id}</span>
      </button>
    );
  };

  const cur = open ? k[open] : null;
  const det = cur?.detail;
  return (
    <section aria-label="Synthèse conso fuel" style={{ border: FT.borderCrisp, background: FT.card, borderRadius: 14, boxShadow: FT.shadow, padding: "10px 14px" }}>
      <div style={{ fontSize: 14, fontWeight: 800, color: FT.text, marginBottom: 4 }}>Synthèse conso fuel — {titre}</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "0 20px", alignItems: "start" }}>
        <div>{LEFT.map((id) => <Row key={id} id={id} />)}</div>
        <div>{MIDDLE.map((id) => <Row key={id} id={id} />)}</div>
        {FINANCE.some((f) => k[f.id]) && (
          <table aria-label="Tableau Finance" style={{ borderCollapse: "collapse", width: "100%", fontSize: 11.5, border: "1.5px solid #0B1220", alignSelf: "start" }}>
            <tbody>
              {FINANCE.filter((f) => k[f.id]).map((f) => {
                const v = k[f.id];
                return (
                  <tr key={f.id} onClick={() => setOpen(f.id)} title="Voir d'où vient cette valeur" style={{ cursor: "pointer" }}>
                    <td style={{ border: "1px solid #0B1220", padding: "3px 6px", color: f.color ?? FT.text, fontWeight: f.bold ? 800 : 600 }}>{v.libelle}</td>
                    <td style={{ border: "1px solid #0B1220", padding: "3px 6px", textAlign: "right", fontWeight: 800, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap",
                      background: f.signe && v.valeur != null ? (v.valeur < 0 ? "#F4B6B6" : "#C6EFCE") : f.bg,
                      color: v.valeur == null ? FT.textSub : f.signe ? (v.valeur < 0 ? "#9C0006" : "#006100") : v.valeur < 0 ? "#C00000" : FT.text }}>{fmt(f.id, v.valeur)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      {data.analyse && <AnalyseTable groupes={data.analyse.groupes} parType={data.analyse.par_type} total={data.analyse.total} meme={data.analyse.meme_perimetre} estimee={data.analyse.conso_estimee}
        boostes={data.analyse.sites_boostes} />}

      {open && cur && (
        <Modal title={cur.libelle} onClose={() => setOpen(null)} maxWidth={620}>
          <div style={{ display: "grid", gap: 12, fontSize: 13, color: FT.text }}>
            <div style={{ fontSize: 26, fontWeight: 800, color: FT.navy, fontVariantNumeric: "tabular-nums" }}>{fmt(open, cur.valeur)}{cur.valeur != null && open !== "nb_sites" && open !== "nb_sites_ge" && open !== "nb_jours" && open !== "conso_moyenne_jour_l" ? " L" : open === "conso_moyenne_jour_l" && cur.valeur != null ? " L/jour" : ""}</div>
            {det ? (
              <>
                <div><div style={{ fontWeight: 800, marginBottom: 2 }}>D'où vient la donnée</div>{det.source}</div>
                <div><div style={{ fontWeight: 800, marginBottom: 2 }}>Opération faite</div>{det.operation}</div>
                {det.composantes.length > 0 && (
                  <table style={{ borderCollapse: "collapse", width: "100%" }}>
                    <tbody>
                      {det.composantes.map((c) => (
                        <tr key={c.libelle} style={{ borderBottom: `1px solid ${FT.border}` }}>
                          <td style={{ padding: "5px 4px" }}>{c.libelle}</td>
                          <td style={{ padding: "5px 4px", textAlign: "right", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
                            {c.valeur === null ? "n.d." : c.valeur.toLocaleString("fr-FR", { maximumFractionDigits: 2 })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                <div style={{ fontSize: 12, color: FT.textMid }}><b>Périmètre :</b> {det.perimetre} <b>Période :</b> {fr(det.periode[0])} → {fr(det.periode[1])}.</div>
              </>
            ) : <div>Pas de détail disponible pour cette valeur.</div>}
          </div>
        </Modal>
      )}
    </section>
  );
}

// Synthèse « Analyse variation de stock Vs estimation théorique » : nombre de sites et totaux par groupe (mêmes valeurs que le tableau)
const GROUPE_COULEUR: Record<string, string> = { certifies: "#1E7B3C", alerte: "#B42318", sans_theorique: "#6B7A90", non_calculables: "#B7791F" };
const GROUPE_AIDE: Record<string, string> = {
  certifies: "Écart entre variation de stock et conso théorique dans le seuil de tolérance choisi (colonne « Seuil de tolérance Alerte », par défaut max(50 L ; 5 %))",
  alerte: "Écart au-delà de la tolérance, ou variation de stock négative : à instruire auprès des équipes opérationnelles",
  sans_theorique: "Conso théorique non calculable (type de GE, PRP, puissance, courbe ou temps de marche manquant)",
  non_calculables: "Conso théorique calculée mais variation de stock non calculable (stock initial / final, mouvements ENOC ou volé / vidangé du fichier de closing manquants)",
};
const litres = (v: number | null, n: number, total: number) => (v === null
  ? <span style={{ color: FT.textSub }} title="Aucun site du groupe n'a cette valeur">n.d.</span>
  : <span title={n < total ? `Somme sur ${n} site(s) renseigné(s) sur ${total}` : undefined} style={{ color: v < 0 ? FT.red : undefined }}>
      {Math.round(v).toLocaleString("fr-FR")}{n < total ? " *" : ""}</span>);

const TYPE_AIDE: Record<string, string> = {
  habituel: "Sites qui déclarent un GE dans la Base GE : conso théorique = CPH × temps de marche, variation = relevés de stock et mouvements ENOC",
};
const BOOST_AIDE = "Site sans GE fixe boosté par GE mobile (addendum v1.1) : aucune variation de stock ; conso boost = carburant entré "
  + "(livré + ajouts − retraits, ENOC) − carburant laissé dans le GE mobile (non renseigné : 0) ; hors total et hors des 3 analyses";

type GroupeType = AnalyseGroupe & { booste?: boolean; conso_boost_l?: number | null; sites_conso_boost?: number };
function AnalyseTable({ groupes, parType, total, meme, estimee, boostes }: { groupes: AnalyseGroupe[]; parType?: GroupeType[]; total: AnalyseGroupe;
  meme?: AnalyseGroupe & { variation_pct_theorique?: number | null }; estimee?: ConsoEstimeeSynthese;
  boostes?: { libelle: string; sites: number; conso_boost_l: number | null; note: string } }) {
  const [vue, setVue] = useState<"type" | "statut">(parType?.length ? "type" : "statut");
  const parStatut = groupes.filter((g) => g.sites > 0 || g.cle !== "non_calculables");
  const shown: GroupeType[] = vue === "type" && parType?.length ? parType : parStatut;
  const couleur = (g: AnalyseGroupe & { booste?: boolean }) => vue === "type" ? (g.booste ? "#6B3FC2" : FT.navy) : GROUPE_COULEUR[g.cle ?? ""] ?? FT.textSub;
  const aide = (g: AnalyseGroupe & { booste?: boolean }) => vue === "type" ? (g.booste ? BOOST_AIDE : TYPE_AIDE[g.cle ?? ""]) : GROUPE_AIDE[g.cle ?? ""];
  const onglet = (k: "type" | "statut", lib: string) => (
    <button type="button" role="tab" aria-selected={vue === k} onClick={() => setVue(k)}
      style={{ fontSize: 11.5, fontWeight: 700, padding: "3px 10px", borderRadius: 7, cursor: "pointer", border: `1px solid ${vue === k ? FT.blue : FT.border}`,
        background: vue === k ? FT.blue : FT.card, color: vue === k ? "#fff" : FT.textMid }}>{lib}</button>
  );
  const th = { padding: "4px 8px", fontSize: 11, fontWeight: 800, color: FT.textMid, textAlign: "right" as const, borderBottom: `2px solid ${FT.border}` };
  const td = { padding: "3px 8px", fontSize: 12, textAlign: "right" as const, fontVariantNumeric: "tabular-nums" as const, borderBottom: `1px solid ${FT.border}` };
  return (
    <div style={{ marginTop: 12 }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginBottom: 4 }}>
        <div style={{ fontSize: 13, fontWeight: 800, color: FT.text }}>Analyse variation de stock Vs estimation théorique</div>
        {!!parType?.length && (
          <div role="tablist" aria-label="Regrouper les sites" style={{ display: "inline-flex", gap: 4 }}>
            {onglet("type", "Par type de site")}{onglet("statut", "Par statut d'alerte")}
          </div>
        )}
      </div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 640 }}>
          <thead>
            <tr>
              <th style={{ ...th, textAlign: "left" }}>{vue === "type" && parType?.length ? "Type de site" : "Sites"}</th><th style={th}>Nbre de sites</th><th style={th}>Conso théorique (L)</th>
              <th style={th}>Variation de stock (L)</th><th style={th}>DELTA théorique − variation (L)</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((g) => (
              <tr key={g.cle}>
                <td style={{ ...td, textAlign: "left" }} title={aide(g)}>
                  <span style={{ display: "inline-block", width: 9, height: 9, borderRadius: 999, background: couleur(g), marginRight: 8 }} />
                  {g.libelle}
                  {g.dont && g.sites > 0 && (
                    <span style={{ color: FT.textSub, fontSize: 11.5 }}>
                      {" — dont "}{Object.entries(g.dont).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${k}`).join(", ")}
                    </span>
                  )}
                </td>
                <td style={{ ...td, fontWeight: 800, color: couleur(g) }}>{g.sites.toLocaleString("fr-FR")}</td>
                <td style={td}>{litres(g.conso_theorique_l, g.sites_theorique, g.sites)}</td>
                <td style={td}>{g.booste
                  ? <span style={{ fontStyle: "italic", color: "#6B3FC2" }} title="Site sans GE fixe : aucune variation de stock. Conso boost = carburant entré − carburant laissé dans le GE mobile (addendum v1.1), hors total.">
                      conso boost {g.conso_boost_l != null ? `${Math.round(g.conso_boost_l).toLocaleString("fr-FR")}` : "n.d."}</span>
                  : litres(g.variation_l, g.sites_variation, g.sites)}</td>
                <td style={{ ...td, fontWeight: 700 }}>{litres(g.delta_l, g.sites_delta, g.sites)}</td>
              </tr>
            ))}
            <tr style={{ background: "#FFF2CC" }}>
              <td style={{ ...td, textAlign: "left", fontWeight: 800 }}>Total{boostes && boostes.sites > 0 ? " (hors sites boostés)" : ""}</td>
              <td style={{ ...td, fontWeight: 800 }}>{total.sites.toLocaleString("fr-FR")}</td>
              <td style={{ ...td, fontWeight: 800 }}>{litres(total.conso_theorique_l, total.sites_theorique, total.sites)}</td>
              <td style={{ ...td, fontWeight: 800 }}>{litres(total.variation_l, total.sites_variation, total.sites)}</td>
              <td style={{ ...td, fontWeight: 800 }}>{litres(total.delta_l, total.sites_delta, total.sites)}</td>
            </tr>
            {meme && meme.sites > 0 && (
              <tr style={{ background: "#E2EFDA" }}
                  title="Seuls les sites qui ont à la fois une conso théorique et une variation de stock : les deux colonnes portent sur les mêmes sites et se comparent directement (le Total additionne des sites différents dans chaque colonne).">
                <td style={{ ...td, textAlign: "left", fontWeight: 800 }}>
                  Même périmètre (sites avec conso théorique et variation)
                  {meme.variation_pct_theorique != null && (
                    <span style={{ marginLeft: 8, fontWeight: 700, color: meme.variation_pct_theorique >= 100 ? FT.green : FT.red }}>
                      variation = {meme.variation_pct_theorique.toLocaleString("fr-FR")} % de la théorie
                    </span>
                  )}
                </td>
                <td style={{ ...td, fontWeight: 800 }}>{meme.sites.toLocaleString("fr-FR")}</td>
                <td style={{ ...td, fontWeight: 800 }}>{litres(meme.conso_theorique_l, meme.sites_theorique, meme.sites)}</td>
                <td style={{ ...td, fontWeight: 800 }}>{litres(meme.variation_l, meme.sites_variation, meme.sites)}</td>
                <td style={{ ...td, fontWeight: 800 }}>{litres(meme.delta_l, meme.sites_delta, meme.sites)}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {boostes && boostes.sites > 0 && (
        <div role="note" style={{ marginTop: 6, padding: "6px 10px", borderRadius: 8, background: "#F3EEFF", border: "1px solid #D9CCF5", fontSize: 12, color: FT.text }}
          title={boostes.note}>
          <b>{boostes.libelle} : {boostes.conso_boost_l != null ? `${Math.round(boostes.conso_boost_l).toLocaleString("fr-FR")} L` : "n.d."}</b>
          {" "}sur {boostes.sites.toLocaleString("fr-FR")} site{boostes.sites > 1 ? "s" : ""} sans GE fixe — hors total de variation et hors des 3 analyses.
        </div>
      )}
      {estimee && estimee.sites_sans_variation > 0 && (
        <div role="note" style={{ marginTop: 6, padding: "6px 10px", borderRadius: 8, background: "#F3EEFF", border: "1px solid #D9CCF5", fontSize: 12, color: FT.text }}
          title="Estimation affichée à part : elle ne remplace jamais une variation de stock, ne change ni le DELTA ni l'alerte, et le stock estimé n'est jamais repris comme relevé.">
          <b>Sites sans variation de stock : conso estimée ≈ {estimee.conso_l != null ? `${Math.round(estimee.conso_l).toLocaleString("fr-FR")} L` : "n.d."}</b>
          {" "}sur {estimee.sites_sans_variation.toLocaleString("fr-FR")} sites —{" "}
          {Object.entries(estimee.par_source).filter(([, v]) => v.sites > 0)
            .map(([k, v]) => `${k} : ${v.sites} sites, ${Math.round(v.conso_l ?? 0).toLocaleString("fr-FR")} L`).join(" ; ")}
          {estimee.sites_sans_preuve > 0 && ` ; ${estimee.sites_sans_preuve} sites sans aucune preuve (n.d.)`}
          {estimee.stock_final_estime.sites > 0 && estimee.stock_final_estime.stock_l != null
            && `. Stock final estimé : ${Math.round(estimee.stock_final_estime.stock_l).toLocaleString("fr-FR")} L sur ${estimee.stock_final_estime.sites} sites.`}
        </div>
      )}
      <div style={{ fontSize: 11, color: FT.textSub, marginTop: 4 }}>
        Chaque site est compté une seule fois. « * » = somme partielle (survolez pour voir sur combien de sites).
        {" "}Le Total additionne, dans chaque colonne, des sites différents : comparez la ligne « Même périmètre ».
      </div>
    </div>
  );
}

