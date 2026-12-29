// Commande Fuel (22/12/2026, demande utilisateur) : écran d'accueil simple au design de Suivi Stock — bandeau, indicateurs et
// Synthèse Commande seulement. Tout le reste s'ouvre en fenêtre depuis les boutons du bandeau, rien n'est retiré :
// cycle et actions (5 étapes : besoin calculé, validation Ops, bon fournisseur, livraison, rapprochement), détail par site,
// contrôles bloquants, suivi des livraisons, zones et stock en excès, fichier Ops de référence.
// Ouvre le MOIS EN COURS par défaut (critère A8). Les droits sont contrôlés côté serveur.
import { useState, type ReactNode } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { FUSIONS } from "@/layouts/fusions";
import { AlertTriangle, CheckCircle2, Circle, Download, FileSpreadsheet, ListChecks, Loader2, MapPin, ShoppingCart, Table2, Truck } from "lucide-react";
import {
  calculerCommandeCycle, cloturerCommande, gelerCommande, getCommandeCycle, saisirCommandeLigne, telechargerBonCommande, validerOpsCommande,
  type CommandeControle, type CommandeCycle, type CommandeLigne, type FuelConsommationSources,
} from "@/services/fuelTracking";
import { EmptyState, ErrorState, Modal, Pager, Skeleton } from "../ui";
import { FT } from "../theme";
import { monthLabel } from "../helpers";
import { SuiviLivraisons, SyntheseCommande, Zones } from "./CommandeTableauBord";

const L = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v).toLocaleString("fr-FR")} L`);
const LJ = (v: number | null | undefined) => (v == null ? "—" : `${v.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} L/j`);
const petit = { fontSize: 11, color: FT.textSub } as const;
const err = (e: unknown) => (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Erreur inconnue";
const controlesRefuses = (e: unknown) => (e as { response?: { data?: { controles?: CommandeControle[] } } })?.response?.data?.controles ?? [];
const moisCourant = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const STATUTS: Record<string, string> = { CALCULE: "Calculé", RELEVE_REQUIS: "Relevé requis", ABERRANT: "Aberrant", SANS_HISTORIQUE: "Sans historique" };
const btn = (primary = false) => ({ fontSize: 12.5, fontWeight: 700, padding: "6px 12px", borderRadius: 8, cursor: "pointer",
  border: primary ? "none" : `1px solid ${FT.borderStrong}`, background: primary ? FT.blue : FT.card, color: primary ? "#fff" : FT.text });

function Ligne({ x, peut, gelee, onDone }: { x: CommandeLigne; peut: boolean; gelee: boolean; onDone: () => void }) {
  const [q, setQ] = useState(x.quantite_validee_l == null ? "" : String(x.quantite_validee_l));
  const [j, setJ] = useState(x.justification ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  // Refus : rien n'est enregistré en base. La saisie reste à l'écran et le champ justification s'ouvre, même si la ligne n'avait aucun contrôle.
  const [refus, setRefus] = useState<CommandeControle[]>([]);
  const m = useMutation({ mutationFn: () => saisirCommandeLigne(x.id, { quantite_l: q, justification: j }),
    onSuccess: () => { setRefus([]); setMsg("Enregistré."); onDone(); }, onError: (e) => { setRefus(controlesRefuses(e)); setMsg(`Non enregistré. ${err(e)}`); } });
  const td = { padding: "6px 8px", borderTop: `1px solid ${FT.border}`, fontSize: 12.5, verticalAlign: "top" as const };
  const num = { ...td, textAlign: "right" as const, fontVariantNumeric: "tabular-nums" as const };
  return (
    <tr style={{ background: x.bloquant ? FT.orangeL : undefined }}>
      <td style={td}><b>{x.site_id}</b>{x.site_name ? <div style={petit}>{x.site_name}</div> : null}
        {x.typologie ? <div style={petit}>{x.typologie}</div> : null}{x.batch ? <div style={petit}>{x.batch}</div> : null}</td>
      <td style={td} title={x.motif_calcul ?? undefined}>{STATUTS[x.statut_calcul]}{x.motif_calcul && <div style={petit}>{x.motif_calcul}</div>}</td>
      <td style={num} title={x.source_conso_libelle ? `Source : ${x.source_conso_libelle}` : undefined}>{LJ(x.conso_jour_l)}
        {x.mois_ref && <div style={petit}>{/^\d{4}-\d{2}$/.test(x.mois_ref) ? monthLabel(x.mois_ref) : x.mois_ref}{x.source_conso === "CLOTURE" && " · clôture"}</div>}</td>
      <td style={num} title={x.source_stock_libelle ? `Source : ${x.source_stock_libelle}` : undefined}>{L(x.stock_actuel_l)}
        {x.date_stock && <div style={petit}>{new Date(x.date_stock).toLocaleDateString("fr-FR")}{x.source_stock === "CLOTURE" && " · clôture"}</div>}</td>
      <td style={num}>{L(x.conso_fin_mois_l)}</td>
      <td style={num}>{L(x.non_livre_l)}</td>
      <td style={num}>{L(x.stock_debut_l)}</td>
      <td style={num}>{L(x.besoin_rationnel_l)}</td>
      <td style={num}>{L(x.commande_sans_marge_l)}</td>
      <td style={num}>{L(x.marge_l)}{!!x.marge_prevue_l && <div style={petit}>prévue {L(x.marge_prevue_l)}</div>}</td>
      <td style={{ ...num, fontWeight: 700, color: x.besoin_l ? FT.blue : undefined }}>{L(x.besoin_l)}{x.plafonne_cuve && <div style={{ ...petit, color: FT.orange }}>plafonnée cuve</div>}</td>
      <td style={{ ...num, color: x.stock_final_estime_l != null && x.stock_final_estime_l < 0 ? FT.red : undefined }}>{L(x.stock_final_estime_l)}</td>
      <td style={num}>{L(x.ref_ops_l)}</td>
      <td style={td}>
        {peut && !gelee ? (
          <div style={{ display: "grid", gap: 4 }}>
            <input aria-label={`Quantité pour ${x.site_id}`} value={q} onChange={(e) => setQ(e.target.value)} inputMode="decimal" style={{ width: 90, fontSize: 12 }} />
            {(x.controles.length > 0 || refus.length > 0 || j) && <input aria-label={`Justification pour ${x.site_id}`} value={j} onChange={(e) => setJ(e.target.value)} placeholder="justification" style={{ width: 180, fontSize: 12 }} />}
            <button type="button" onClick={() => m.mutate()} disabled={m.isPending} style={{ ...btn(), padding: "2px 8px", fontSize: 11.5 }}>Enregistrer</button>
          </div>
        ) : <span style={{ fontWeight: 700 }}>{L(x.quantite_validee_l)}</span>}
        {x.voie && <div style={petit}>{x.voie === "EYDON" ? "camion EYDON" : "carte TOTAL"}</div>}
        {msg && <div role="status" style={{ fontSize: 11, color: m.isError ? FT.red : FT.textMid }}>{msg}</div>}
      </td>
      <td style={td}>{x.controles.length === 0 ? "—" : x.controles.map((c) => <div key={c.code} title={c.detail} style={{ color: x.bloquant ? FT.orange : FT.textMid, fontSize: 11.5 }}>• {c.libelle}</div>)}
        {x.justification && <div style={{ fontSize: 11, color: FT.textSub }}>Justifié : {x.justification} ({x.justifie_par})</div>}</td>
      {gelee && <td style={num}>{L(x.livre_l)}{x.ecart_pct != null && <div style={{ fontSize: 11, color: x.ticket ? FT.red : FT.textSub }}>{x.ecart_pct > 0 ? "+" : ""}{x.ecart_pct} %{x.ticket ? " · ticket" : ""}</div>}</td>}
    </tr>
  );
}

type Filtre = { statut?: string; controle?: string; ticket?: boolean; search?: string; page: number };
type Fenetre = "CYCLE" | "SITES" | "LIVRAISONS" | "ZONES" | "OPS";

function SourcePill({ label, ok }: { label: string; ok: boolean | undefined }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, padding: "6px 11px", borderRadius: 999,
                   background: ok === undefined ? "rgba(255,255,255,.14)" : ok ? "rgba(34,197,94,.22)" : "rgba(239,68,68,.28)" }}>
      <span aria-hidden style={{ width: 7, height: 7, borderRadius: 7, background: ok === undefined ? "#cbd5e1" : ok ? "#4ade80" : "#f87171" }} />
      {label}{ok !== undefined && <span style={{ fontWeight: 500, opacity: 0.85 }}>{ok ? " actif" : " inactif"}</span>}
    </span>
  );
}

function BoutonBandeau({ icon, label, onClick, alerte }: { icon: ReactNode; label: string; onClick: () => void; alerte?: boolean }) {
  return (
    <button type="button" onClick={onClick}
            style={{ height: 36, padding: "0 13px", borderRadius: 10, border: "none", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 7,
                     fontWeight: 800, fontSize: 12.5, background: alerte ? FT.orangeL : "#fff", color: alerte ? FT.orange : FT.navy }}>
      {icon}{label}
    </button>
  );
}

/** Calcul lancé en tâche de fond : en cours (l'écran se met à jour tout seul) ou arrêté, avec son motif. */
function SuiviCalcul({ d }: { d: CommandeCycle }) {
  if (!d.calcul) return null;
  const enCours = d.calcul.statut === "EN_COURS";
  return (
    <span role="status" style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 12.5, color: enCours ? FT.textMid : FT.red }}>
      {enCours ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <AlertTriangle size={15} aria-hidden />}
      {enCours ? "Calcul en cours : les mois de référence sont relus, l'écran se met à jour tout seul." : `Calcul arrêté : ${d.calcul.detail}`}
    </span>
  );
}

/** Commande calculée avant que la clôture de son mois de référence soit prise en compte : le serveur refuse la validation et le gel. */
function AvisRecalcul({ motif }: { motif: string }) {
  return (
    <span role="alert" style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 12.5, fontWeight: 700, color: FT.orange }}>
      <AlertTriangle size={15} aria-hidden /> Quantités à refaire : {motif}. La validation et le bon fournisseur restent bloqués jusque-là.
    </span>
  );
}

function Kpi({ label, value, sub, tone }: { label: string; value: ReactNode; sub: ReactNode[]; tone?: string }) {
  return (
    <div style={{ background: FT.card, border: `1px solid ${FT.border}`, borderRadius: FT.radius, padding: "12px 14px" }}>
      <div style={{ fontSize: 10.5, fontWeight: 800, color: FT.textSub, letterSpacing: ".04em" }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 800, color: tone ?? FT.text, margin: "4px 0 2px" }}>{value}</div>
      {sub.filter((x) => x != null).map((x, i) => <div key={i} style={{ fontSize: 11.5, color: FT.textMid }}>{x}</div>)}
    </div>
  );
}

function Kpis({ d }: { d: CommandeCycle }) {
  const k = d.kpis!, t = d.synthese?.total_commande;
  const etape = d.etapes.find((e) => e.statut === "EN_COURS") ?? [...d.etapes].reverse().find((e) => e.statut === "FAIT");
  const prev = monthLabel(d.synthese?.mois_prev ?? null);
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
      <Kpi label="TOTAL COMMANDE" tone={FT.blue} value={L(t?.total_l ?? k.besoin_total_l)}
           sub={[t ? `${t.ecart_qte_l > 0 ? "+" : ""}${Math.round(t.ecart_qte_l).toLocaleString("fr-FR")} L vs ${prev}` : "—", "ajustements compris"]} />
      <Kpi label="SITES" value={k.sites.toLocaleString("fr-FR")} sub={[k.sites_commandes == null ? null : `${k.sites_commandes.toLocaleString("fr-FR")} à commander`, t ? `${t.ecart_sites > 0 ? "+" : ""}${t.ecart_sites} vs ${prev}` : "—"]} />
      {k.eydon_total_l != null && <Kpi label="VOIE DE LIVRAISON" value={L(k.eydon_total_l)} sub={["camion EYDON", `carte TOTAL ${L(k.carte_total_l)}`]} />}
      <Kpi label="SANS MARGE" value={L(k.sans_marge_total_l)} sub={[`avec marge ${L(k.besoin_total_l)}`]} />
      <Kpi label="STOCK DÉBUT LIVRAISON" value={L(k.stock_debut_total_l)} sub={[`dont commandé non livré ${L(k.non_livre_total_l)}`]} />
      <Kpi label="STOCK FINAL ESTIMÉ" value={L(k.stock_final_total_l)} sub={[`fin ${monthLabel(d.mois)}`]} />
      <Kpi label="BLOQUANTS" tone={k.bloquants ? FT.orange : FT.green} value={k.bloquants.toLocaleString("fr-FR")} sub={["à justifier avant validation"]} />
      <Kpi label="ÉTAPE DU CYCLE" value={<span style={{ fontSize: 17 }}>{etape?.libelle ?? "—"}</span>}
           sub={[etape ? (etape.statut === "FAIT" ? "faite" : "en cours") : "—", `quantité validée ${L(k.quantite_validee_total_l)}`]} />
    </div>
  );
}

/** Étapes, actions du cycle, justifications par typologie et méthode (fenêtre « Cycle & actions »). */
function CycleActions({ d, onDone, typoJ, setTypoJ }: { d: CommandeCycle; onDone: () => void; typoJ: Record<string, string>; setTypoJ: (v: Record<string, string>) => void }) {
  const [msg, setMsg] = useState<string | null>(null);
  const mois = d.mois;
  const act = useMutation({
    mutationFn: async (a: "calculer" | "valider" | "geler" | "cloturer") => {
      if (a === "calculer") return calculerCommandeCycle(mois);
      if (a === "valider") return validerOpsCommande(mois, typoJ);
      if (a === "geler") return gelerCommande(mois);
      return cloturerCommande(mois, "");
    },
    onSuccess: (r) => { setMsg((r as { en_cours?: boolean } | undefined)?.en_cours ? null : "Fait."); onDone(); },
    onError: (e) => setMsg(err(e)),
  });
  const k = d.kpis, pr = d.parametres;
  const enFond = d.calcul?.statut === "EN_COURS";
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <ol aria-label="Étapes du cycle" style={{ display: "flex", gap: 6, flexWrap: "wrap", listStyle: "none", padding: 0, margin: 0 }}>
        {d.etapes.map((e) => (
          <li key={e.etape} style={{ display: "flex", gap: 6, alignItems: "center", padding: "6px 10px", borderRadius: 999, fontSize: 12,
            border: `1px solid ${FT.border}`, background: e.statut === "FAIT" ? FT.greenL : e.statut === "EN_COURS" ? FT.blueL : FT.cardAlt }}>
            {e.statut === "FAIT" ? <CheckCircle2 size={13} color={FT.green} aria-hidden /> : <Circle size={13} color={FT.textSub} aria-hidden />}
            <b>{e.libelle}</b> <span style={{ color: FT.textMid }}>{e.statut === "FAIT" ? "fait" : e.statut === "EN_COURS" ? "en cours" : "à faire"}{e.par ? ` · ${e.par}` : ""}{e.le ? `, ${new Date(e.le).toLocaleDateString("fr-FR")}` : ""}{e.statut === "A_FAIRE" && e.note ? ` · ${e.note}` : ""}</span>
          </li>
        ))}
      </ol>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        {d.droits.calculer && !d.gelee && <button type="button" style={btn(true)} disabled={act.isPending || enFond} onClick={() => act.mutate("calculer")}>{d.existe ? "Recalculer le besoin" : "Calculer le besoin"}</button>}
        {d.existe && d.droits.valider && !d.gelee && <button type="button" style={btn()} disabled={act.isPending} onClick={() => act.mutate("valider")}>Valider (Ops)</button>}
        {d.existe && d.droits.geler && !d.gelee && <button type="button" style={btn()} disabled={act.isPending} onClick={() => act.mutate("geler")}>Émettre le bon et geler</button>}
        {d.gelee && <button type="button" style={btn()} onClick={() => telechargerBonCommande(mois).catch((e) => setMsg(err(e)))}><Download size={13} aria-hidden /> Bon fournisseur (CSV)</button>}
        {d.gelee && d.droits.cloturer && <button type="button" style={btn()} disabled={act.isPending} onClick={() => act.mutate("cloturer")}>Clôturer le rapprochement</button>}
        {act.isPending && <Loader2 size={15} className="animate-spin" aria-label="En cours" />}
        <SuiviCalcul d={d} />
        {msg && <span role="status" style={{ fontSize: 12.5, color: FT.textMid }}>{msg}</span>}
      </div>
      {(d.controles_typologie ?? []).length > 0 && (
        <div style={{ padding: 10, borderRadius: 10, background: FT.orangeL, fontSize: 12.5 }}>
          <b>Écart par typologie facturée de plus de 20 % par rapport à M-1</b> (justification requise avant la validation Ops) :
          {d.controles_typologie!.map((t) => (
            <div key={t.typologie} style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 4, flexWrap: "wrap" }}>
              <span>{t.typologie} : {L(t.quantite_l)} contre {L(t.m1_l)} ({t.ecart_pct > 0 ? "+" : ""}{t.ecart_pct} %)</span>
              {t.justification ? <span style={{ color: FT.textMid }}>justifié : {t.justification}</span> : d.droits.valider && !d.gelee &&
                <input aria-label={`Justification typologie ${t.typologie}`} placeholder="justification" value={typoJ[t.typologie] ?? ""} onChange={(e) => setTypoJ({ ...typoJ, [t.typologie]: e.target.value })} style={{ fontSize: 12, width: 220 }} />}
            </div>
          ))}
        </div>
      )}
      {d.recalcul_requis && <AvisRecalcul motif={d.recalcul_requis} />}
      {k && (
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 12.5, color: FT.textMid }}>
          {(k.plafonnes_cuve ?? 0) > 0 && <span>{k.plafonnes_cuve} site(s) plafonné(s) par la cuve</span>}
          <span>Réf. Ops <b>{L(k.ref_ops_total_l)}</b></span>
          <span>Quantité validée <b>{L(k.quantite_validee_total_l)}</b> (bouclage {k.bouclage_l} L)</span>
          {k.livre_total_l != null && <span>Livré ENOC <b>{L(k.livre_total_l)}</b> · {k.tickets_rapprochement} ticket(s)</span>}
          <span>Bascule : écart besoin / Réf. Ops {k.bascule.ecart_pct == null ? "n.d." : `${k.bascule.ecart_pct} %`} (seuil {k.bascule.seuil_pct} %, {k.bascule.mois_requis} mois, à valider)</span>
        </div>
      )}
      <div style={{ fontSize: 11.5, color: FT.textSub }}>
        Règles du fichier du Fuel Manager : conso par jour du dernier mois complet ; stock de clôture de ce mois, ou « avant + livré » du dernier ticket ENOC reçu depuis,
        ramené à la fin du mois précédent, plus les tickets validés non livrés. Besoin net jusqu'à {pr?.seuil_commande_l ?? 100} L : + {pr?.marge_petite_l ?? 75} L de marge ;
        au-delà : + {pr?.marge_moyenne_l ?? 150} L ; à partir de {(pr?.palier_camion_l ?? 1000).toLocaleString("fr-FR")} L : + {pr?.marge_grande_l ?? 300} L, par camion EYDON et par milliers entiers.
        Quantités arrondies à {pr?.arrondi_l ?? 100} L.{d.cloture_reference ? ` Conso et stock du mois de référence : ${d.cloture_reference}.` : ""}
        Une commande de mois commencé est arrêtée au 25 du mois précédent. Écart Ops {Math.round(100 * (pr?.ecart_ops_pct ?? 0))} %,
        rapprochement {Math.round(100 * (pr?.ecart_rappro_pct ?? 0))} % (à valider).
        {d.calcule_le && ` Calculé le ${new Date(d.calcule_le).toLocaleString("fr-FR")} par ${d.calcule_par ?? "n.d."}.`}
      </div>
    </div>
  );
}

/** Détail par site (colonnes du fichier du Fuel Manager), filtres et saisie de la quantité validée (fenêtre « Détail par site »). */
function DetailSites({ mois, initial, onDone }: { mois: string; initial: Filtre; onDone: () => void }) {
  const [filtre, setFiltre] = useState<Filtre>(initial);
  const q = useQuery({ queryKey: ["commande-cycle", mois, filtre], queryFn: () => getCommandeCycle({ mois, ...filtre, limit: 50 }), placeholderData: keepPreviousData });
  const d = q.data, k = d?.kpis;
  if (q.isLoading) return <Skeleton h={300} />;
  if (q.isError || !d || !k) return <ErrorState />;
  return (
    <>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
        {[["Tous", {}], ["Bloquants", { controle: "BLOQUANT" }], ...Object.entries(k.par_statut).map(([s, n]) => [`${STATUTS[s] ?? s} (${n})`, { statut: s }]),
          ...Object.entries(k.par_controle).map(([c, n]) => [`${d.controles_libelles[c] ?? c} (${n})`, { controle: c }]),
          ...(d.gelee ? [["Tickets de rapprochement", { ticket: true }]] : [])].map(([lib, f]) => {
          const actif = JSON.stringify({ ...(f as object) }) === JSON.stringify({ statut: filtre.statut, controle: filtre.controle, ticket: filtre.ticket }, (_k, v) => v ?? undefined);
          return <button key={lib as string} type="button" onClick={() => setFiltre({ ...(f as object), search: filtre.search, page: 1 })}
            style={{ fontSize: 11.5, padding: "3px 9px", borderRadius: 999, border: `1px solid ${actif ? FT.blue : FT.border}`, background: actif ? FT.blueL : FT.card, cursor: "pointer" }}>{lib as string}{lib === "Bloquants" ? ` (${k.bloquants})` : ""}</button>;
        })}
        <input aria-label="Rechercher un site" placeholder="Site…" value={filtre.search ?? ""} onChange={(e) => setFiltre((x) => ({ ...x, search: e.target.value, page: 1 }))} style={{ fontSize: 12, padding: "2px 6px" }} />
        <span style={{ marginLeft: "auto", fontSize: 12, color: FT.textSub }}>{(d.total ?? 0).toLocaleString("fr-FR")} site(s)</span>
      </div>
      {(d.lignes ?? []).length === 0 ? <EmptyState icon={<Table2 size={18} />} title="Aucun site pour ce filtre" subtitle="Changer de filtre ou de recherche." /> : (
        <div style={{ overflow: "auto", maxHeight: "58vh", border: `1px solid ${FT.border}`, borderRadius: 12, opacity: q.isFetching ? 0.7 : 1 }}>
          <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 1900 }}>
            <thead><tr>{["Site", "Besoin", "Conso moy/jour", "Stock relevé", `Conso estimée jusqu'à fin ${monthLabel(d.synthese?.mois_prev ?? null)}`, "Commandé non livré",
              "Stock début livraison", `Besoin rationnel ${monthLabel(d.mois)}`, "Commande sans marge", "Marge", "Commande avec marge", `Stock final estimé fin ${monthLabel(d.mois)}`,
              "Réf. Ops", "Quantité validée", "Contrôles", ...(d.gelee ? ["Livré ENOC"] : [])].map((h) =>
              <th key={h} scope="col" style={{ padding: "7px 8px", textAlign: "left", fontSize: 10.5, fontWeight: 800, color: FT.textSub, textTransform: "uppercase", position: "sticky", top: 0, background: FT.cardAlt }}>{h}</th>)}</tr></thead>
            <tbody>{(d.lignes ?? []).map((x) => <Ligne key={`${x.id}-${x.quantite_validee_l}-${x.justification}`} x={x} peut={d.droits.valider} gelee={!!d.gelee} onDone={onDone} />)}</tbody>
          </table>
        </div>
      )}
      <Pager page={d.page ?? 1} totalPages={Math.max(1, Math.ceil((d.total ?? 0) / (d.limit ?? 50)))} hasPrev={(d.page ?? 1) > 1}
        hasNext={(d.page ?? 1) * (d.limit ?? 50) < (d.total ?? 0)} onPrev={() => setFiltre((x) => ({ ...x, page: Math.max(1, x.page - 1) }))}
        onNext={() => setFiltre((x) => ({ ...x, page: x.page + 1 }))} />
    </>
  );
}

export function CommandeCycleSection({ referenceOps, sources }: { referenceOps?: ReactNode; sources?: FuelConsommationSources }) {
  const qc = useQueryClient();
  const [mois, setMois] = useState(moisCourant);
  const [fenetre, setFenetre] = useState<{ f: Fenetre; filtre?: Filtre } | null>(null);
  // Gardées ici : une validation Ops refusée n'enregistre rien, et la fenêtre se ferme pour aller justifier les sites.
  const [typoJ, setTypoJ] = useState<Record<string, string>>({});
  // Accueil : seuls les totaux, la synthèse et les blocs du tableau de bord sont lus (une ligne de détail suffit).
  const q = useQuery({ queryKey: ["commande-cycle", mois, "accueil"], queryFn: () => getCommandeCycle({ mois, page: 1, limit: 1 }), placeholderData: keepPreviousData,
    refetchInterval: (x) => (x.state.data?.calcul?.statut === "EN_COURS" ? 5000 : false) });
  const d = q.data;
  const refresh = () => qc.invalidateQueries({ queryKey: ["commande-cycle"] });
  const lancer = useMutation({ mutationFn: () => calculerCommandeCycle(mois), onSettled: refresh });
  const titres: Record<Fenetre, string> = {
    CYCLE: `Cycle de commande — ${monthLabel(mois)}`, SITES: `Détail par site — ${monthLabel(mois)}`, LIVRAISONS: "Suivi des livraisons",
    ZONES: "Zones de livraison et stock en excès", OPS: "Référence Ops — fichier de commande importé (jusqu'à la bascule)",
  };
  const k = d?.kpis;
  const pr = d?.parametres as Record<string, unknown> | undefined;
  const retro = pr?.retroactif === true && typeof pr.date_calcul === "string" ? pr.date_calcul : null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, opacity: q.isFetching && q.isPlaceholderData ? 0.6 : 1 }}>
      <div style={{ background: FT.headerGrad, color: FT.textOnDark, borderRadius: FT.radius, padding: "16px 20px", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 300px" }}>
          <div style={{ fontSize: 19, fontWeight: 800, letterSpacing: "-.01em" }}>ESCO SN · Commande Fuel {monthLabel(mois)}</div>
          <div style={{ fontSize: 12.5, color: FT.textOnDarkSub, marginTop: 4 }}>
            Synthèse Commande du Fuel Manager · {d?.existe && k ? `${k.sites.toLocaleString("fr-FR")} sites` : "besoin non calculé"}
            {d?.calcule_le ? ` · calculé le ${new Date(d.calcule_le).toLocaleDateString("fr-FR")}` : ""}{d?.gelee ? " · commande gelée" : ""}
            {retro ? ` · commande arrêtée au ${new Date(retro).toLocaleDateString("fr-FR")}, avec les relevés et livraisons connus à cette date` : ""}
          </div>
        </div>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 700 }}>
          Mois <input type="month" value={mois} onChange={(e) => { if (e.target.value) { lancer.reset(); setTypoJ({}); setMois(e.target.value); } }} aria-label="Mois de la commande"
                      style={{ height: 34, borderRadius: 8, border: "none", padding: "0 8px", fontSize: 13, color: FT.text }} />
        </label>
        <SourcePill label="Snowflake" ok={sources?.snowflake?.connected} />
        <SourcePill label="ENOC" ok={sources?.enoc?.connected} />
        <nav aria-label="Commande Fuel" style={{ display: "flex", gap: 4, width: "100%", borderBottom: "1px solid rgba(255,255,255,.18)" }}>
          {(FUSIONS.find((f) => f.id === "commandes-carburant")?.onglets ?? []).map((o) => {
            const actif = o.to === "/modules/suivi-carburant/commandes";
            return (
              <Link key={o.to} to={o.to} aria-current={actif ? "page" : undefined}
                    style={{ padding: "7px 12px", fontSize: 13, fontWeight: 700, textDecoration: "none", marginBottom: -1,
                             color: actif ? "#fff" : FT.textOnDarkSub, borderBottom: `2px solid ${actif ? "#fff" : "transparent"}` }}>
                {o.label}
              </Link>
            );
          })}
        </nav>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", width: "100%" }}>
          <BoutonBandeau icon={<ListChecks size={15} />} label="Cycle & actions" onClick={() => setFenetre({ f: "CYCLE" })} />
          {d?.existe && <BoutonBandeau icon={<Table2 size={15} />} label="Détail par site" onClick={() => setFenetre({ f: "SITES", filtre: { page: 1 } })} />}
          {d?.existe && (k?.bloquants ?? 0) > 0 && <BoutonBandeau alerte icon={<AlertTriangle size={15} />} label={`Bloquants (${k!.bloquants})`}
                                                                  onClick={() => setFenetre({ f: "SITES", filtre: { controle: "BLOQUANT", page: 1 } })} />}
          {d?.suivi_livraisons && <BoutonBandeau icon={<Truck size={15} />} label="Livraisons" onClick={() => setFenetre({ f: "LIVRAISONS" })} />}
          {d?.zones && <BoutonBandeau icon={<MapPin size={15} />} label={`Zones & excès (${d.zones.nb_sites_exces})`} onClick={() => setFenetre({ f: "ZONES" })} />}
          {referenceOps && <BoutonBandeau icon={<FileSpreadsheet size={15} />} label="Fichier Ops" onClick={() => setFenetre({ f: "OPS" })} />}
        </div>
      </div>

      {q.isLoading && <div style={{ display: "grid", gap: 12 }}><Skeleton h={90} /><Skeleton h={320} /></div>}
      {q.isError && !d && <ErrorState />}
      {d && !d.existe && (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, paddingBottom: 24 }}>
          <EmptyState icon={<ShoppingCart size={18} />} title={`Aucun besoin calculé pour ${monthLabel(mois)}`}
                      subtitle={d.droits.calculer ? "Le calcul reprend les règles du fichier du Fuel Manager." : "Le calcul n'a pas encore été lancé par le Fuel Manager."} />
          {d.droits.calculer && d.calcul?.statut !== "EN_COURS" && (
            <button type="button" style={btn(true)} disabled={lancer.isPending} onClick={() => lancer.mutate()}>
              {lancer.isPending ? "Calcul en cours…" : `Calculer la commande de ${monthLabel(mois)}`}</button>
          )}
          {lancer.isError && <span role="alert" style={{ fontSize: 12.5, color: FT.red }}>{err(lancer.error)}</span>}
          <SuiviCalcul d={d} />
        </div>
      )}
      {d?.existe && d.calcul && <SuiviCalcul d={d} />}
      {d?.existe && d.recalcul_requis && d.calcul?.statut !== "EN_COURS" && (
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <AvisRecalcul motif={d.recalcul_requis} />
          {d.droits.calculer && <button type="button" style={btn(true)} disabled={lancer.isPending} onClick={() => lancer.mutate()}>{lancer.isPending ? "Calcul en cours…" : "Recalculer le besoin"}</button>}
          {lancer.isError && <span role="alert" style={{ fontSize: 12.5, color: FT.red }}>{err(lancer.error)}</span>}
        </div>
      )}
      {d?.existe && k && <Kpis d={d} />}
      {d?.existe && d.synthese && <SyntheseCommande key={`${d.mois}-${JSON.stringify(d.synthese.ajustements)}`} d={d} peut={d.droits.valider} />}

      {fenetre && d && (
        <Modal title={titres[fenetre.f]} onClose={() => setFenetre(null)} maxWidth={fenetre.f === "SITES" || fenetre.f === "OPS" ? 1500 : 1150}>
          {fenetre.f === "CYCLE" && <CycleActions d={d} onDone={refresh} typoJ={typoJ} setTypoJ={setTypoJ} />}
          {fenetre.f === "SITES" && <DetailSites mois={mois} initial={fenetre.filtre ?? { page: 1 }} onDone={refresh} />}
          {fenetre.f === "LIVRAISONS" && d.suivi_livraisons && <SuiviLivraisons d={d} />}
          {fenetre.f === "ZONES" && d.zones && <Zones d={d} />}
          {fenetre.f === "OPS" && referenceOps}
        </Modal>
      )}
    </div>
  );
}
