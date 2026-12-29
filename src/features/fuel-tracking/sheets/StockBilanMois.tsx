// Lot R5 (addendum PO-1 § 5, 17/12/2026) : maquette du PO intégrée aux onglets EXISTANTS de Suivis Stock (pas de nouvel écran).
//  - « Bilan de stock » : bilan du mois qui boucle (CHECK = 0) sur le même périmètre au début et à la fin, et écarts non expliqués ;
//  - « Priorités » : cuves critiques (< 15 %) triées par autonomie en jours ; relevé de plus de 30 j → autonomie « inconnue ».
// Toutes les valeurs viennent du serveur (mêmes lignes que Suivis Consommations) ; une valeur absente reste « — » avec sa raison.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Fuel, Scale } from "lucide-react";
import { getBilanMois, getCuvesCritiques } from "@/services/fuelTracking";
import { Card, EmptyState, SheetTitle, Skeleton } from "../ui";
import { FT } from "../theme";
import { PerimetreGeLine } from "./PerimetreGeLine";
import { fmtDateTime, tdStyle, thStyle } from "./stockRegistryUi";

const L = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v).toLocaleString("fr-FR")} L`);

const jm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

function moisPrecedent(): { debut: string; fin: string } {
  const d = new Date();
  const a = new Date(d.getFullYear(), d.getMonth() - 1, 1);
  const b = new Date(d.getFullYear(), d.getMonth(), 0);
  const iso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  return { debut: iso(a), fin: iso(b) };
}

export function BilanMoisCard() {
  const [p, setP] = useState(moisPrecedent);
  const q = useQuery({ queryKey: ["bilan-mois", p], queryFn: () => getBilanMois({ date_debut: p.debut, date_fin: p.fin }), placeholderData: (x) => x });
  const d = q.data;
  const t = d?.totaux;
  const lignes: Array<[string, number | null | undefined, string?]> = t ? [
    ["Stock début", t.stock_debut_l], ["+ Livré (EYDON + cartes)", t.livre_l], ["± Transferts (ajouts − retraits)", t.transferts_l],
    ["− Stock fin", t.stock_fin_l], ["= Sorties de cuve", t.sorties_cuve_l, "bold"],
    ["Conso retenue", t.conso_retenue_l], ["+ Pertes qualifiées (vol, vidange)", t.pertes_qualifiees_l],
    ...(Math.abs(t.regularisations_l ?? 0) >= 0.5 ? [["dont régularisations d'un mois déjà envoyé, hors de l'écart", t.regularisations_l] as [string, number | undefined]] : []),
  ] : [];
  return (
    <Card padded={false} style={{ padding: 18 }}>
      <SheetTitle icon={<Scale size={17} />} title="Bilan du mois (périmètre identique au début et à la fin)"
        subtitle="Stock début + livré ± transferts − stock fin = sorties de cuve = conso retenue + pertes qualifiées. Mêmes valeurs que Suivis Consommations." />
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", margin: "10px 0" }}>
        <label style={{ fontSize: 12, color: FT.textMid }}>Du <input type="date" value={p.debut} onChange={(e) => setP((x) => ({ ...x, debut: e.target.value }))} aria-label="Début du bilan" /></label>
        <label style={{ fontSize: 12, color: FT.textMid }}>au <input type="date" value={p.fin} onChange={(e) => setP((x) => ({ ...x, fin: e.target.value }))} aria-label="Fin du bilan" /></label>
      </div>
      {q.isLoading && <Skeleton h={200} />}
      {q.isError && <div role="alert" style={{ color: FT.red, fontSize: 13 }}>Bilan du mois indisponible.</div>}
      {d && !d.calcule && <EmptyState icon={<Scale size={20} />} title="Bilan non calculé" subtitle={d.detail ?? "Aucun bilan de stock pour cette période."} />}
      {d?.calcule && t && d.check && d.perimetre && (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(280px, 420px) 1fr", gap: 18, opacity: q.isFetching ? 0.7 : 1 }}>
          <div>
            <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 13 }}>
              <tbody>
                {lignes.map(([lib, v, b]) => (
                  <tr key={lib}><td style={{ ...tdStyle, fontWeight: b ? 800 : 500 }}>{lib}</td><td style={{ ...tdStyle, textAlign: "right", fontWeight: b ? 800 : 500, fontVariantNumeric: "tabular-nums" }}>{L(v)}</td></tr>
                ))}
                <tr><td style={tdStyle}>Conso théorique (CPH), sur {d.perimetre.avec_conso_theorique.toLocaleString("fr-FR")} site(s)</td><td style={{ ...tdStyle, textAlign: "right" }}>{L(t.conso_theorique_l)}</td></tr>
                <tr><td style={{ ...tdStyle, fontWeight: 800 }}>{Math.abs(t.regularisations_l ?? 0) >= 0.5 ? "Écart non expliqué (conso retenue − régularisations − théorique)" : "Écart non expliqué (conso retenue − théorique)"}</td><td style={{ ...tdStyle, textAlign: "right", fontWeight: 800 }}>{L(t.ecart_non_explique_l)}</td></tr>
              </tbody>
            </table>
            <div role="status" style={{ marginTop: 10, display: "flex", gap: 8, alignItems: "center", padding: "8px 12px", borderRadius: 10,
              background: d.check.boucle ? FT.greenL : FT.redL, color: FT.text, fontSize: 12.5, fontWeight: 700 }}>
              {d.check.boucle ? <CheckCircle2 size={16} color={FT.green} aria-hidden /> : <AlertTriangle size={16} color={FT.red} aria-hidden />}
              CHECK = {d.check.valeur_l.toLocaleString("fr-FR")} L {d.check.boucle ? "— le bilan boucle" : "— le bilan ne boucle pas : défaut de calcul à signaler"}
            </div>
          </div>
          <div style={{ fontSize: 12.5, color: FT.textMid, display: "grid", gap: 8, alignContent: "start" }}>
            <div><b>Périmètre :</b> {d.perimetre.dans_bilan.toLocaleString("fr-FR")} site(s) dans le bilan sur {d.perimetre.sites.toLocaleString("fr-FR")} ({d.perimetre.regle}).</div>
            {d.perimetre.hors_bilan > 0 && (
              <div><b>{d.perimetre.hors_bilan.toLocaleString("fr-FR")} hors bilan</b>, principales raisons :
                <ul style={{ margin: "4px 0 0 18px" }}>{Object.entries(d.perimetre.motifs_hors_bilan).map(([m, n]) => <li key={m}>{m} : {n.toLocaleString("fr-FR")}</li>)}</ul>
              </div>
            )}
            <div><b>{(d.tickets?.total ?? 0).toLocaleString("fr-FR")} écart(s) non expliqué(s)</b> au-delà du seuil de la règle unique ({d.analyse ? "période d'analyse, sans certification" : "statut « non certifié »"}), un par site :</div>
            {d.tickets && d.tickets.lignes.length > 0 && (
              <div style={{ overflow: "auto", maxHeight: 280, border: `1px solid ${FT.border}`, borderRadius: 10 }}>
                <table style={{ borderCollapse: "collapse", width: "100%" }}>
                  <thead><tr>{["Site", "Sorties de cuve", "Conso retenue", "Théorique", "Écart", "Seuil"].map((h) => <th key={h} scope="col" style={{ ...thStyle, textAlign: h === "Site" ? "left" : "right" }}>{h}</th>)}</tr></thead>
                  <tbody>{d.tickets.lignes.slice(0, 100).map((x) => (
                    <tr key={x.site_id}>
                      <td style={tdStyle}><b>{x.site_id}</b></td>
                      <td style={{ ...tdStyle, textAlign: "right" }}>{L(x.sorties_cuve_l)}</td>
                      <td style={{ ...tdStyle, textAlign: "right" }}>{L(x.conso_retenue_l)}</td>
                      <td style={{ ...tdStyle, textAlign: "right" }}>{L(x.conso_theorique_l)}</td>
                      {x.bilan_terrain ? <>
                        <td style={{ ...tdStyle, textAlign: "right", fontWeight: 800 }}>{L(x.bilan_terrain.ecart_l)}<div style={{ fontSize: 11, fontWeight: 400, color: FT.textSub }}>
                          bilan terrain du {jm(x.bilan_terrain.debut)} au {jm(x.bilan_terrain.fin)} ; part du mois : {L(x.ecart_non_explique_l)}</div></td>
                        <td style={{ ...tdStyle, textAlign: "right" }}>{L(x.bilan_terrain.seuil_l)}</td>
                      </> : <>
                        <td style={{ ...tdStyle, textAlign: "right", fontWeight: 800 }}>{L(x.ecart_non_explique_l)}</td>
                        <td style={{ ...tdStyle, textAlign: "right" }}>{L(x.seuil_l)}</td>
                      </>}
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}

export function CuvesCritiquesCard() {
  const q = useQuery({ queryKey: ["cuves-critiques"], queryFn: getCuvesCritiques });
  const d = q.data;
  return (
    <Card padded={false} style={{ padding: 18 }}>
      <SheetTitle icon={<Fuel size={17} />} title={`Cuves critiques (< ${d?.seuil_pct ?? 15} %), par autonomie`}
        subtitle={`Autonomie = stock / conso journalière du dernier bilan. Relevé de plus de ${d?.releve_max_j ?? 30} jours ou conso inconnue : autonomie « inconnue », en fin de liste.`} />
      <PerimetreGeLine p={d?.perimetre_ge} />
      {q.isLoading && <Skeleton h={200} />}
      {q.isError && <div role="alert" style={{ color: FT.red, fontSize: 13 }}>Cuves critiques indisponibles.</div>}
      {d && d.total === 0 && <EmptyState icon={<Fuel size={20} />} title="Aucune cuve critique" subtitle="Aucun site avec GE sous le seuil." />}
      {d && d.total > 0 && (
        <>
          <div style={{ fontSize: 12, color: FT.textSub, margin: "8px 0" }}>{d.total.toLocaleString("fr-FR")} cuve(s) · autonomie inconnue : {d.autonomie_inconnue.toLocaleString("fr-FR")}</div>
          <div style={{ overflow: "auto", maxHeight: 480, borderRadius: 12, border: `1px solid ${FT.border}` }}>
            <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 820 }}>
              <thead><tr>{["Site", "Stock", "Remplissage", "Relevé", "Conso / jour", "Autonomie"].map((h) => <th key={h} scope="col" style={{ ...thStyle, textAlign: h === "Site" ? "left" : "right" }}>{h}</th>)}</tr></thead>
              <tbody>{d.lignes.map((x, i) => (
                <tr key={x.site_id} style={{ background: i % 2 ? FT.cardAlt : "#fff" }}>
                  <td style={tdStyle}><b>{x.site_id}</b>{x.site_name ? ` · ${x.site_name}` : ""}</td>
                  <td style={{ ...tdStyle, textAlign: "right" }}>{L(x.stock_l)}</td>
                  <td style={{ ...tdStyle, textAlign: "right" }}>{x.stock_pct == null ? "—" : `${x.stock_pct.toLocaleString("fr-FR")} %`}</td>
                  <td style={{ ...tdStyle, textAlign: "right" }}>{x.date_releve ? fmtDateTime(x.date_releve, true) : "—"}</td>
                  <td style={{ ...tdStyle, textAlign: "right" }} title={x.conso_jour_source ?? undefined}>{x.conso_jour_l == null ? "—" : `${x.conso_jour_l.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} L`}</td>
                  <td style={{ ...tdStyle, textAlign: "right", fontWeight: 800, color: x.autonomie_j != null && x.autonomie_j < 3 ? FT.red : FT.text }}>
                    {x.autonomie_j == null ? <span title={x.autonomie_motif ?? undefined} style={{ fontWeight: 600, color: FT.textSub }}>inconnue ({x.autonomie_motif})</span> : `${x.autonomie_j.toLocaleString("fr-FR")} j`}
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </>
      )}
    </Card>
  );
}
