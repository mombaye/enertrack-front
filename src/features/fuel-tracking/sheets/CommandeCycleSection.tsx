// Lot R4 (addendum PO-1 § 4, 17/12/2026) : cycle de commande en 5 étapes (maquette du PO) — besoin calculé, validation Ops,
// bon fournisseur (commande gelée), livraison (ENOC), rapprochement. Ouvre le MOIS EN COURS par défaut (critère A8).
// Le fichier Ops importé reste affiché en dessous comme référence (colonne « Réf. Ops ») jusqu'à la bascule.
// Les droits sont contrôlés côté serveur ; les boutons n'apparaissent que si l'action est permise.
import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Circle, Download, Loader2, RefreshCw } from "lucide-react";
import {
  calculerCommandeCycle, cloturerCommande, gelerCommande, getCommandeCycle, saisirCommandeLigne, telechargerBonCommande, validerOpsCommande,
  type CommandeLigne,
} from "@/services/fuelTracking";
import { Card, Pager, SheetTitle, Skeleton } from "../ui";
import { FT } from "../theme";
import { monthLabel } from "../helpers";
import { SyntheseTable } from "./CommandeSheet";

const L = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v).toLocaleString("fr-FR")} L`);
const LJ = (v: number | null | undefined) => (v == null ? "—" : `${v.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} L/j`);
const petit = { fontSize: 11, color: FT.textSub } as const;
const err = (e: unknown) => (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Erreur inconnue";
const moisCourant = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const STATUTS: Record<string, string> = { CALCULE: "Calculé", RELEVE_REQUIS: "Relevé requis", ABERRANT: "Aberrant", SANS_HISTORIQUE: "Sans historique" };
const btn = (primary = false) => ({ fontSize: 12.5, fontWeight: 700, padding: "6px 12px", borderRadius: 8, cursor: "pointer",
  border: primary ? "none" : `1px solid ${FT.borderStrong}`, background: primary ? FT.blue : FT.card, color: primary ? "#fff" : FT.text });

function Ligne({ x, peut, gelee, onDone }: { x: CommandeLigne; peut: boolean; gelee: boolean; onDone: () => void }) {
  const [q, setQ] = useState(x.quantite_validee_l == null ? "" : String(x.quantite_validee_l));
  const [j, setJ] = useState(x.justification ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  const m = useMutation({ mutationFn: () => saisirCommandeLigne(x.id, { quantite_l: q, justification: j }),
    onSuccess: () => { setMsg("Enregistré."); onDone(); }, onError: (e) => setMsg(err(e)) });
  const td = { padding: "6px 8px", borderTop: `1px solid ${FT.border}`, fontSize: 12.5, verticalAlign: "top" as const };
  const num = { ...td, textAlign: "right" as const, fontVariantNumeric: "tabular-nums" as const };
  return (
    <tr style={{ background: x.bloquant ? FT.orangeL : undefined }}>
      <td style={td}><b>{x.site_id}</b>{x.site_name ? <div style={petit}>{x.site_name}</div> : null}
        {x.typologie ? <div style={petit}>{x.typologie}</div> : null}{x.batch ? <div style={petit}>{x.batch}</div> : null}</td>
      <td style={td} title={x.motif_calcul ?? undefined}>{STATUTS[x.statut_calcul]}{x.motif_calcul && <div style={petit}>{x.motif_calcul}</div>}</td>
      <td style={num}>{LJ(x.conso_jour_l)}{x.mois_ref && <div style={petit}>{/^\d{4}-\d{2}$/.test(x.mois_ref) ? monthLabel(x.mois_ref) : x.mois_ref}</div>}</td>
      <td style={num}>{L(x.stock_actuel_l)}{x.date_stock && <div style={petit}>{new Date(x.date_stock).toLocaleDateString("fr-FR")}</div>}</td>
      <td style={num}>{L(x.conso_fin_mois_l)}</td>
      <td style={num}>{L(x.non_livre_l)}</td>
      <td style={num}>{L(x.stock_debut_l)}</td>
      <td style={num}>{L(x.besoin_rationnel_l)}</td>
      <td style={num}>{L(x.commande_sans_marge_l)}</td>
      <td style={num}>{L(x.marge_l)}{x.marge_prevue_l != null && <div style={petit}>prévue {L(x.marge_prevue_l)}</div>}</td>
      <td style={{ ...num, fontWeight: 700, color: x.besoin_l ? FT.blue : undefined }}>{L(x.besoin_l)}{x.plafonne_cuve && <div style={{ ...petit, color: FT.orange }}>plafonnée cuve</div>}</td>
      <td style={{ ...num, color: x.stock_final_estime_l != null && x.stock_final_estime_l < 0 ? FT.red : undefined }}>{L(x.stock_final_estime_l)}</td>
      <td style={num}>{L(x.ref_ops_l)}</td>
      <td style={td}>
        {peut && !gelee ? (
          <div style={{ display: "grid", gap: 4 }}>
            <input aria-label={`Quantité pour ${x.site_id}`} value={q} onChange={(e) => setQ(e.target.value)} inputMode="decimal" style={{ width: 90, fontSize: 12 }} />
            {(x.controles.length > 0 || j) && <input aria-label={`Justification pour ${x.site_id}`} value={j} onChange={(e) => setJ(e.target.value)} placeholder="justification" style={{ width: 180, fontSize: 12 }} />}
            <button type="button" onClick={() => m.mutate()} disabled={m.isPending} style={{ ...btn(), padding: "2px 8px", fontSize: 11.5 }}>Enregistrer</button>
          </div>
        ) : <span style={{ fontWeight: 700 }}>{L(x.quantite_validee_l)}</span>}
        {msg && <div role="status" style={{ fontSize: 11, color: FT.textMid }}>{msg}</div>}
      </td>
      <td style={td}>{x.controles.length === 0 ? "—" : x.controles.map((c) => <div key={c.code} title={c.detail} style={{ color: x.bloquant ? FT.orange : FT.textMid, fontSize: 11.5 }}>• {c.libelle}</div>)}
        {x.justification && <div style={{ fontSize: 11, color: FT.textSub }}>Justifié : {x.justification} ({x.justifie_par})</div>}</td>
      {gelee && <td style={num}>{L(x.livre_l)}{x.ecart_pct != null && <div style={{ fontSize: 11, color: x.ticket ? FT.red : FT.textSub }}>{x.ecart_pct > 0 ? "+" : ""}{x.ecart_pct} %{x.ticket ? " · ticket" : ""}</div>}</td>}
    </tr>
  );
}

export function CommandeCycleSection() {
  const qc = useQueryClient();
  const [mois, setMois] = useState(moisCourant);
  const [filtre, setFiltre] = useState<{ statut?: string; controle?: string; ticket?: boolean; search?: string; page: number }>({ page: 1 });
  const [typoJ, setTypoJ] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["commande-cycle", mois, filtre], queryFn: () => getCommandeCycle({ mois, ...filtre, limit: 50 }), placeholderData: keepPreviousData });
  const d = q.data;
  const refresh = () => qc.invalidateQueries({ queryKey: ["commande-cycle"] });
  const act = useMutation({
    mutationFn: async (a: "calculer" | "valider" | "geler" | "cloturer") => {
      if (a === "calculer") return calculerCommandeCycle(mois);
      if (a === "valider") return validerOpsCommande(mois, typoJ);
      if (a === "geler") return gelerCommande(mois);
      return cloturerCommande(mois, "");
    },
    onSuccess: () => { setMsg(null); refresh(); },
    onError: (e) => setMsg(err(e)),
  });
  const k = d?.kpis;
  return (
    <Card padded={false} style={{ padding: 18 }}>
      <SheetTitle icon={<RefreshCw size={17} />} title="Cycle de commande"
        subtitle="Besoin calculé → validation Ops → bon fournisseur → livraison → rapprochement. Le fichier Ops importé reste affiché plus bas comme référence." />
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", margin: "12px 0" }}>
        <label style={{ fontSize: 12.5, color: FT.textMid }}>Mois <input type="month" value={mois} onChange={(e) => { setMois(e.target.value); setFiltre({ page: 1 }); }} aria-label="Mois de la commande" /></label>
        {d?.droits.calculer && !d.gelee && <button type="button" style={btn(true)} disabled={act.isPending} onClick={() => act.mutate("calculer")}>{d.existe ? "Recalculer le besoin" : "Calculer le besoin"}</button>}
        {d?.existe && d.droits.valider && !d.gelee && <button type="button" style={btn()} disabled={act.isPending} onClick={() => act.mutate("valider")}>Valider (Ops)</button>}
        {d?.existe && d.droits.geler && !d.gelee && <button type="button" style={btn()} disabled={act.isPending} onClick={() => act.mutate("geler")}>Émettre le bon et geler</button>}
        {d?.gelee && <button type="button" style={btn()} onClick={() => telechargerBonCommande(mois).catch((e) => setMsg(err(e)))}><Download size={13} aria-hidden /> Bon fournisseur (CSV)</button>}
        {d?.gelee && d.droits.cloturer && <button type="button" style={btn()} disabled={act.isPending} onClick={() => act.mutate("cloturer")}>Clôturer le rapprochement</button>}
        {act.isPending && <Loader2 size={15} className="animate-spin" aria-label="En cours" />}
      </div>
      {msg && <div role="alert" style={{ fontSize: 12.5, color: FT.red, marginBottom: 8 }}>{msg}</div>}
      {d && (
        <ol aria-label="Étapes du cycle" style={{ display: "flex", gap: 6, flexWrap: "wrap", listStyle: "none", padding: 0, margin: "0 0 12px" }}>
          {d.etapes.map((e) => (
            <li key={e.etape} style={{ display: "flex", gap: 6, alignItems: "center", padding: "6px 10px", borderRadius: 999, fontSize: 12,
              border: `1px solid ${FT.border}`, background: e.statut === "FAIT" ? FT.greenL : e.statut === "EN_COURS" ? FT.blueL : FT.cardAlt }}>
              {e.statut === "FAIT" ? <CheckCircle2 size={13} color={FT.green} aria-hidden /> : <Circle size={13} color={FT.textSub} aria-hidden />}
              <b>{e.libelle}</b> <span style={{ color: FT.textMid }}>{e.statut === "FAIT" ? "fait" : e.statut === "EN_COURS" ? "en cours" : "à faire"}{e.par ? ` · ${e.par}` : ""}{e.le ? `, ${new Date(e.le).toLocaleDateString("fr-FR")}` : ""}</span>
            </li>
          ))}
        </ol>
      )}
      {q.isLoading && <Skeleton h={240} />}
      {q.isError && <div role="alert" style={{ color: FT.red, fontSize: 13 }}>Cycle de commande indisponible : {err(q.error)}</div>}
      {d && !d.existe && <div style={{ fontSize: 13, color: FT.textMid }}>Aucun besoin calculé pour ce mois.</div>}
      {d?.existe && k && (
        <>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 12.5, color: FT.textMid, marginBottom: 10 }}>
            <span><b>{k.sites.toLocaleString("fr-FR")}</b> sites</span>
            <span>Commande sans marge <b>{L(k.sans_marge_total_l)}</b></span>
            <span>Commande avec marge <b>{L(k.besoin_total_l)}</b></span>
            <span>Commandé non livré <b>{L(k.non_livre_total_l)}</b></span>
            {(k.plafonnes_cuve ?? 0) > 0 && <span>{k.plafonnes_cuve} site(s) plafonné(s) par la cuve</span>}
            <span>Réf. Ops <b>{L(k.ref_ops_total_l)}</b></span>
            <span>Quantité validée <b>{L(k.quantite_validee_total_l)}</b> (bouclage {k.bouclage_l} L)</span>
            {k.livre_total_l != null && <span>Livré ENOC <b>{L(k.livre_total_l)}</b> · {k.tickets_rapprochement} ticket(s)</span>}
            <span>Bascule : écart besoin / Réf. Ops {k.bascule.ecart_pct == null ? "n.d." : `${k.bascule.ecart_pct} %`} (seuil {k.bascule.seuil_pct} %, {k.bascule.mois_requis} mois, à valider)</span>
          </div>
          <div style={{ fontSize: 11.5, color: FT.textSub, marginBottom: 8 }}>
            Méthode du fichier du Fuel Manager : conso du dernier mois complet certifié, stock relevé projeté à la fin du mois précédent + commandé non livré,
            marge fixe du site (fichiers Ops), sinon {Math.round(100 * (d.parametres?.marge_pct ?? 0))} %. Paramètres : arrondi {d.parametres?.arrondi_l} L, écart Ops {Math.round(100 * (d.parametres?.ecart_ops_pct ?? 0))} %,
            rapprochement {Math.round(100 * (d.parametres?.ecart_rappro_pct ?? 0))} % — marge, arrondi et seuil de rapprochement à valider par le PO.
            {d.calcule_le && ` Calculé le ${new Date(d.calcule_le).toLocaleString("fr-FR")} par ${d.calcule_par ?? "n.d."}.`}
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
            {[["Tous", {}], ["Bloquants", { controle: "BLOQUANT" }], ...Object.entries(k.par_statut).map(([s, n]) => [`${STATUTS[s] ?? s} (${n})`, { statut: s }]),
              ...Object.entries(k.par_controle).map(([c, n]) => [`${d.controles_libelles[c] ?? c} (${n})`, { controle: c }]),
              ...(d.gelee ? [["Tickets de rapprochement", { ticket: true }]] : [])].map(([lib, f]) => {
              const actif = JSON.stringify({ ...(f as object) }) === JSON.stringify({ statut: filtre.statut, controle: filtre.controle, ticket: filtre.ticket }, (_k, v) => v ?? undefined);
              return <button key={lib as string} type="button" onClick={() => setFiltre({ ...(f as object), page: 1 })}
                style={{ fontSize: 11.5, padding: "3px 9px", borderRadius: 999, border: `1px solid ${actif ? FT.blue : FT.border}`, background: actif ? FT.blueL : FT.card, cursor: "pointer" }}>{lib as string}{lib === "Bloquants" ? ` (${k.bloquants})` : ""}</button>;
            })}
            <input aria-label="Rechercher un site" placeholder="Site…" value={filtre.search ?? ""} onChange={(e) => setFiltre((x) => ({ ...x, search: e.target.value, page: 1 }))} style={{ fontSize: 12, padding: "2px 6px" }} />
          </div>
          {d.synthese && (
            <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 12 }}>
              <div style={{ flex: "1 1 480px", minWidth: 420 }}>
                <SyntheseTable title="Synthèse par catégorie / batch — commande calculée" rows={d.synthese.categorie} currentLabel={monthLabel(d.mois)} prevLabel={monthLabel(d.synthese.mois_prev)} />
              </div>
              <div style={{ flex: "1 1 480px", minWidth: 420 }}>
                <SyntheseTable title="Synthèse par typologie facturée — commande calculée" rows={d.synthese.typologie} currentLabel={monthLabel(d.mois)} prevLabel={monthLabel(d.synthese.mois_prev)} />
              </div>
              <div style={{ flexBasis: "100%", fontSize: 11.5, color: FT.textSub }}>
                {monthLabel(d.synthese.mois_prev)} : {d.synthese.source_prev === "cycle" ? "quantités validées du cycle précédent" : "fichier Ops importé"}.
              </div>
            </div>
          )}
          {(d.controles_typologie ?? []).length > 0 && (
            <div style={{ marginBottom: 10, padding: 10, borderRadius: 10, background: FT.orangeL, fontSize: 12.5 }}>
              <b>Écart par typologie facturée de plus de 20 % par rapport à M-1</b> (justification requise avant la validation Ops) :
              {d.controles_typologie!.map((t) => (
                <div key={t.typologie} style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 4, flexWrap: "wrap" }}>
                  <span>{t.typologie} : {L(t.quantite_l)} contre {L(t.m1_l)} ({t.ecart_pct > 0 ? "+" : ""}{t.ecart_pct} %)</span>
                  {t.justification ? <span style={{ color: FT.textMid }}>justifié : {t.justification}</span> : d.droits.valider && !d.gelee &&
                    <input aria-label={`Justification typologie ${t.typologie}`} placeholder="justification" value={typoJ[t.typologie] ?? ""} onChange={(e) => setTypoJ((x) => ({ ...x, [t.typologie]: e.target.value }))} style={{ fontSize: 12, width: 220 }} />}
                </div>
              ))}
            </div>
          )}
          <div style={{ overflow: "auto", maxHeight: 620, border: `1px solid ${FT.border}`, borderRadius: 12, opacity: q.isFetching ? 0.7 : 1 }}>
            <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 1900 }}>
              <thead><tr>{["Site", "Besoin", "Conso moy/jour", "Stock relevé", `Conso estimée jusqu'à fin ${monthLabel(d.synthese?.mois_prev ?? null)}`, "Commandé non livré",
                "Stock début livraison", `Besoin rationnel ${monthLabel(d.mois)}`, "Commande sans marge", "Marge", "Commande avec marge", `Stock final estimé fin ${monthLabel(d.mois)}`,
                "Réf. Ops", "Quantité validée", "Contrôles", ...(d.gelee ? ["Livré ENOC"] : [])].map((h) =>
                <th key={h} scope="col" style={{ padding: "7px 8px", textAlign: "left", fontSize: 10.5, fontWeight: 800, color: FT.textSub, textTransform: "uppercase", position: "sticky", top: 0, background: FT.cardAlt }}>{h}</th>)}</tr></thead>
              <tbody>{(d.lignes ?? []).map((x) => <Ligne key={`${x.id}-${x.quantite_validee_l}-${x.justification}`} x={x} peut={d.droits.valider} gelee={!!d.gelee} onDone={refresh} />)}</tbody>
            </table>
          </div>
          <Pager page={d.page ?? 1} totalPages={Math.max(1, Math.ceil((d.total ?? 0) / (d.limit ?? 50)))} hasPrev={(d.page ?? 1) > 1}
            hasNext={(d.page ?? 1) * (d.limit ?? 50) < (d.total ?? 0)} onPrev={() => setFiltre((x) => ({ ...x, page: Math.max(1, x.page - 1) }))}
            onNext={() => setFiltre((x) => ({ ...x, page: x.page + 1 }))} />
        </>
      )}
    </Card>
  );
}
