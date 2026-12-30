// src/features/estimation/NouveauCalculTab.tsx
// Onglet « Nouveau calcul » : le calcul v1.2 à côté de l'estimation en vigueur, chacun face aux factures certifiées.
// Lecture seule : la provision et sa validation ne changent pas (bascule soumise à l'Energy Desk).
import { useMemo, useState, type CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, TriangleAlert } from "lucide-react";
import { CarteKpi, GrilleKpi } from "@/components/CarteKpi";
import { ExplicationProvider, useExpliquer, type Explication } from "@/components/Explication";
import { fetchNouveauCalcul, type EstimationBatch, type NouveauCalcul } from "@/features/estimation/api";
import { fcfa, kwh, nf0, pct } from "@/features/estimation/calculTexte";
import { deMois, libelleLot } from "@/features/estimation/LotsEstimation";
import { A_REVOIR, METHODES, explicationNouveauCalcul, methode, signe } from "@/features/estimation/nouveauCalcul";

const PAGE = 50;
const th: CSSProperties = { padding: "9px 12px", textAlign: "left", fontSize: 11.5, fontWeight: 700, color: "#475569", background: "#f8fafc", borderBottom: "1px solid #e2e8f0", whiteSpace: "nowrap" };
const td: CSSProperties = { padding: "9px 12px", fontSize: 12.5, color: "#0f172a", borderBottom: "1px solid #f1f5f9" };
const nombre: CSSProperties = { textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" };
const champ: CSSProperties = { background: "white", border: "1px solid #cbd5e1", borderRadius: 8, padding: "7px 10px", fontSize: 12.5, color: "#0f172a", fontFamily: "inherit" };
const message: CSSProperties = { padding: 32, textAlign: "center", color: "#64748b", fontSize: 13 };
const loin = (v: number | null) => v != null && Math.abs(v) > 0.1;
const enPct = (v: number | null | undefined) => (v == null ? "n.d." : `${nf0.format(v)} %`);

export default function NouveauCalculTab({ batch }: { batch: EstimationBatch }) {
  const q = useQuery({ queryKey: ["estimation-nouveau-calcul", batch.id, batch.finished_at], queryFn: () => fetchNouveauCalcul(batch.id), staleTime: 5 * 60 * 1000 });
  if (q.isLoading) return <div style={message}>Chargement…</div>;
  if (q.isError || !q.data) return <div style={message}>Données indisponibles : le serveur n'a pas répondu.</div>;
  if (!q.data.disponible) return (
    <div style={message}>Ce mois a été estimé avant le nouveau calcul. Relancez l'estimation, ou demandez à l'IT la commande <code>comparer_nouveau_calcul</code> : elle l'ajoute sans toucher à la provision.</div>
  );
  return <ExplicationProvider><Contenu d={q.data} mois={libelleLot(batch)} /></ExplicationProvider>;
}

function Contenu({ d, mois }: { d: NouveauCalcul; mois: string }) {
  const expliquer = useExpliquer()!;
  const [recherche, setRecherche] = useState("");
  const [filtre, setFiltre] = useState("");
  const [page, setPage] = useState(1);
  const { actuel, nouveau } = d.factures, juge = nouveau.nb_sites > 0, t = d.totaux;
  const nbRevoir = Object.values(d.a_revoir).reduce((a, b) => a + b, 0);
  const ecart = (a: number | null, b: number | null) => (a && b != null ? b / a - 1 : null);

  const lignes = useMemo(() => {
    const m = recherche.trim().toLowerCase();
    return d.sites.filter(s => (!m || `${s.site_id ?? ""} ${s.site_name ?? ""}`.toLowerCase().includes(m))
      && (!filtre || (filtre === "ECART" ? loin(s.ecart) : filtre === "REVOIR" ? !!s.a_revoir : s.a_revoir === filtre)));
  }, [d.sites, recherche, filtre]);
  const pages = Math.max(1, Math.ceil(lignes.length / PAGE)), vues = lignes.slice((page - 1) * PAGE, page * PAGE);
  const filtrer = (v: string) => { setFiltre(v); setPage(1); };

  const base = { contexte: mois, source: "Snowflake (compteurs Grid et AC), factures Senelec importées dans EnerTrack." };
  const justesse = (quoi: "actuel" | "nouveau"): Explication => {
    const k = d.factures[quoi];
    return { ...base, titre: quoi === "actuel" ? "Calcul en vigueur : sites justes" : "Nouveau calcul : sites justes", valeur: k.part_10pct == null ? "n.d." : pct(k.part_10pct),
      motif: juge ? undefined : "Aucune facture certifiée pour ce mois.", bref: "Part des sites dont l'estimation tombe à ±10 % de la facture réelle.",
      calcul: "Estimation ÷ facture certifiée du mois, site par site. Les deux calculs sont jugés sur les mêmes sites.",
      lignes: juge ? [{ label: "Sites jugés", valeur: nf0.format(k.nb_sites) }, { label: "Écart sur le total", valeur: signe(k.biais) }, { label: "Écart d'un site moyen", valeur: k.ecart_median == null ? "n.d." : pct(k.ecart_median), note: "valeur du milieu (médiane)" }] : undefined };
  };
  const total = (titre: string, a: number | null, b: number | null, n: number, f: (v: number | null) => string): Explication => ({
    ...base, titre, valeur: f(b), bref: "Total du nouveau calcul, comparé au total en vigueur.", calcul: "Somme des sites qui ont une valeur dans les deux calculs.",
    lignes: [{ label: "Sites comptés", valeur: nf0.format(n) }, { label: "Calcul en vigueur", valeur: f(a) }, { label: "Nouveau calcul", valeur: f(b), fort: true }, { label: "Écart", valeur: signe(ecart(a, b)) }],
    lecture: "La provision reste celle du calcul en vigueur." });
  const f1 = d.factures_m1;

  return (
    <div style={{ padding: "16px 18px 20px", display: "grid", gap: 16 }}>
      <p style={{ margin: 0, fontSize: 13, color: "#475569", lineHeight: 1.5 }}>Ce calcul tourne à côté de l'estimation en vigueur, pour comparer. <b>La provision du mois ne change pas.</b></p>

      {!!f1?.sans && (
        <div role="status" style={{ display: "flex", gap: 8, alignItems: "flex-start", padding: "10px 12px", borderRadius: 8, background: "#fffbeb", border: "1px solid #fde68a", color: "#92400e", fontSize: 13 }}>
          <TriangleAlert size={16} aria-hidden style={{ flexShrink: 0, marginTop: 1 }} />
          <span>La facture {deMois(f1.mois)} manque pour {nf0.format(f1.sans)} sites sur {nf0.format(f1.sites)}. C'est elle qui rend l'estimation la plus juste : importez-la, puis relancez le mois.</span>
        </div>
      )}

      <GrilleKpi surUneLigne nb={6} label="Nouveau calcul">
        <CarteKpi compact label="Justes à ±10 % : en vigueur" valeur={actuel.part_10pct == null ? "n.d." : pct(actuel.part_10pct)} sous={juge ? `${nf0.format(actuel.nb_sites)} sites facturés` : "aucune facture certifiée"} onExpliquer={() => expliquer(justesse("actuel"))} />
        <CarteKpi compact label="Justes à ±10 % : nouveau" valeur={nouveau.part_10pct == null ? "n.d." : pct(nouveau.part_10pct)} sous={juge ? "mêmes sites" : "aucune facture certifiée"} onExpliquer={() => expliquer(justesse("nouveau"))} />
        <CarteKpi compact label="Justesse attendue" valeur={enPct(d.score_attendu)} sous="nouveau calcul" onExpliquer={() => expliquer({ ...base, titre: "Justesse attendue", valeur: enPct(d.score_attendu),
          bref: "Part du montant qui devrait tomber à ±10 % de la facture.", calcul: "Chaque site prend le taux de réussite mesuré, d'août à octobre 2026, sur les sites dans la même situation. Moyenne pondérée par le montant.",
          lignes: d.par_etape.filter(e => e.score_moyen != null).map(e => ({ label: methode(e.etape), valeur: enPct(e.score_moyen), note: `${nf0.format(e.sites)} sites` })) })} />
        <CarteKpi compact label="Conso, nouveau calcul" valeur={kwh(t.nouveau_kwh)} sous={`${signe(ecart(t.actuel_kwh, t.nouveau_kwh))} face à l'actuel`} onExpliquer={() => expliquer(total("Conso, nouveau calcul", t.actuel_kwh, t.nouveau_kwh, t.sites_kwh, kwh))} />
        <CarteKpi compact label="Montant HTVA, nouveau calcul" valeur={fcfa(t.nouveau_montant)} sous={`${signe(ecart(t.actuel_montant, t.nouveau_montant))} face à l'actuel`} onExpliquer={() => expliquer(total("Montant HTVA, nouveau calcul", t.actuel_montant, t.nouveau_montant, t.sites_montant, fcfa))} />
        <CarteKpi compact label="Sites à revoir" valeur={nf0.format(nbRevoir)} sous="facture ou compteur à corriger" actif={filtre === "REVOIR"} onClick={() => filtrer(filtre === "REVOIR" ? "" : "REVOIR")} />
      </GrilleKpi>

      <div style={{ overflowX: "auto", border: "1px solid #e2e8f0", borderRadius: 10 }}>
        <table aria-label="Résultats par méthode" style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th style={th}>Méthode</th>{["Sites", "Montant HTVA", "Justesse attendue", "Justes : en vigueur", "Justes : nouveau"].map(h => <th key={h} style={{ ...th, textAlign: "right" }}>{h}</th>)}</tr></thead>
          <tbody>{d.par_etape.map(e => (
            <tr key={e.etape}>
              <td style={td}><b>{methode(e.etape)}</b><span style={{ display: "block", fontSize: 12, color: "#64748b", maxWidth: 620 }}>{METHODES[e.etape]?.regle}</span></td>
              <td style={{ ...td, ...nombre }}>{nf0.format(e.sites)}</td>
              <td style={{ ...td, ...nombre }}>{e.etape === "NC" ? "n.d." : fcfa(e.montant)}</td>
              <td style={{ ...td, ...nombre }}>{enPct(e.score_moyen)}</td>
              <td style={{ ...td, ...nombre }}>{e.actuel.part_10pct == null ? "n.d." : pct(e.actuel.part_10pct)}</td>
              <td style={{ ...td, ...nombre, fontWeight: 700 }}>{e.nouveau.part_10pct == null ? "n.d." : pct(e.nouveau.part_10pct)}</td>
            </tr>))}</tbody>
        </table>
      </div>

      <div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
          <label style={{ ...champ, display: "flex", alignItems: "center", gap: 6, width: 220 }}>
            <Search size={14} color="#64748b" aria-hidden />
            <input value={recherche} onChange={e => { setRecherche(e.target.value); setPage(1); }} placeholder="Site" aria-label="Rechercher un site" style={{ border: "none", outline: "none", font: "inherit", width: "100%", background: "transparent" }} />
          </label>
          <select value={filtre} onChange={e => filtrer(e.target.value)} aria-label="Filtrer les sites" style={champ}>
            <option value="">Tous les sites</option>
            <option value="ECART">Écart de plus de 10 % entre les deux calculs</option>
            <option value="REVOIR">Tous les sites à revoir ({nf0.format(nbRevoir)})</option>
            {Object.entries(d.a_revoir).map(([k, n]) => <option key={k} value={k}>{A_REVOIR[k] ?? k} ({nf0.format(n)})</option>)}
          </select>
          <span style={{ fontSize: 12.5, color: "#64748b" }}>{nf0.format(lignes.length)} sites</span>
        </div>
        <div style={{ overflowX: "auto", border: "1px solid #e2e8f0", borderRadius: 10 }}>
          <table aria-label="Sites" style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr><th style={th}>Site</th>{["En vigueur", "Nouveau", "Écart", ...(juge ? ["Facture", "Écart : en vigueur", "Écart : nouveau"] : [])].map(h => <th key={h} style={{ ...th, textAlign: "right" }}>{h}</th>)}<th style={th}>Méthode</th><th style={{ ...th, textAlign: "right" }}>Justesse attendue</th><th style={th}>À revoir</th></tr></thead>
            <tbody>
              {vues.map((s, i) => (
                <tr key={s.site_id ?? i}>
                  <td style={td}><b>{s.site_id ?? "n.d."}</b><span style={{ display: "block", fontSize: 11.5, color: "#64748b" }}>{s.site_name}</span></td>
                  <td style={{ ...td, ...nombre }}>{kwh(s.actuel_kwh)}</td>
                  <td className="cellule-expl" style={{ ...td, ...nombre }}><button type="button" className="valeur-expl" title="Voir la source et le calcul" onClick={() => expliquer(explicationNouveauCalcul(s, mois))} style={{ fontWeight: 700, textDecoration: "underline dotted #94a3b8", textUnderlineOffset: 3 }}>{kwh(s.nouveau_kwh)}</button></td>
                  <td style={{ ...td, ...nombre, color: loin(s.ecart) ? "#b45309" : undefined }}>{signe(s.ecart)}</td>
                  {juge && <>
                    <td style={{ ...td, ...nombre }}>{kwh(s.facture_kwh)}</td>
                    <td style={{ ...td, ...nombre, color: loin(s.ecart_actuel) ? "#dc2626" : undefined }}>{signe(s.ecart_actuel)}</td>
                    <td style={{ ...td, ...nombre, color: loin(s.ecart_nouveau) ? "#dc2626" : undefined }}>{signe(s.ecart_nouveau)}</td>
                  </>}
                  <td style={{ ...td, whiteSpace: "nowrap" }}>{methode(s.etape)}</td>
                  <td style={{ ...td, ...nombre }}>{enPct(s.score)}</td>
                  <td style={{ ...td, color: s.a_revoir ? "#92400e" : "#94a3b8" }}>{s.a_revoir ? A_REVOIR[s.a_revoir] ?? s.a_revoir : "—"}</td>
                </tr>
              ))}
              {!vues.length && <tr><td colSpan={juge ? 10 : 7} style={message}>Aucun site ne correspond.</td></tr>}
            </tbody>
          </table>
        </div>
        {pages > 1 && (
          <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 10, marginTop: 10, fontSize: 12.5, color: "#475569" }}>
            <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)} style={{ ...champ, cursor: page === 1 ? "not-allowed" : "pointer", opacity: page === 1 ? .5 : 1 }}>Précédent</button>
            Page {page} sur {pages}
            <button type="button" disabled={page === pages} onClick={() => setPage(page + 1)} style={{ ...champ, cursor: page === pages ? "not-allowed" : "pointer", opacity: page === pages ? .5 : 1 }}>Suivant</button>
          </div>
        )}
      </div>
    </div>
  );
}
