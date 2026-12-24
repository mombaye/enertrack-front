// Addendum v1.2.1 (24/12/2026) : chaîne comptable du mois (ce qui part à la Finance) et certification unique sur les bilans
// terrain. Placé dans la vue Direction, à côté du calendrier de clôture. Aucun calcul ici : chiffres, contrôles et actions
// possibles viennent de l'API ; une valeur absente s'affiche « n.d. ».
import { useState, type CSSProperties } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { commenterRegularisation, deciderBilanTerrain, getBilansTerrain, getChaineComptable, recalculerChaineComptable,
  type BilanTerrain, type ChaineControle, type ChaineLigne } from "@/services/fuelTracking";
import { FT } from "../theme";
import { card, fr } from "./SuivisConsoVues";

const th: CSSProperties = { textAlign: "left", fontSize: 11, fontWeight: 800, color: FT.textSub, textTransform: "uppercase", padding: "6px 8px", borderBottom: `1px solid ${FT.border}`, whiteSpace: "nowrap" };
const td: CSSProperties = { fontSize: 12.5, padding: "6px 8px", borderBottom: `1px solid ${FT.border}`, color: FT.text, verticalAlign: "top" };
const num: CSSProperties = { ...td, textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };
const petit = (plein = false, actif = true): CSSProperties => ({ fontSize: 12, fontWeight: 700, padding: "4px 10px", borderRadius: 8,
  border: plein ? "none" : `1px solid ${FT.border}`, background: plein ? FT.navy : FT.card, color: plein ? "#fff" : FT.text,
  cursor: actif ? "pointer" : "not-allowed", opacity: actif ? 1 : 0.55 });
const erreurDe = (e: unknown) => (e as { response?: { data?: { detail?: string } } }).response?.data?.detail ?? "Erreur serveur.";

const ACTIONS: Record<string, string> = { CERTIFIER_RESERVE: "Certifier avec réserve", REFUSER: "Refuser", CONTESTER: "Contester", ANNULER: "Annuler la décision" };

function Controle({ label, c, detail }: { label: string; c: ChaineControle; detail: string }) {
  const ok = c.ok !== false;
  return (
    <div style={{ display: "flex", gap: 8, alignItems: "baseline", fontSize: 12.5 }}>
      <span aria-label={ok ? "contrôle respecté" : "contrôle non respecté"} style={{ padding: "1px 8px", borderRadius: 999, fontWeight: 800, fontSize: 11.5,
        background: ok ? FT.greenL : FT.redL, color: ok ? FT.green : FT.red }}>{ok ? "OK" : "KO"}</span>
      <span style={{ fontWeight: 700 }}>{label}</span><span style={{ color: FT.textSub }}>{detail}</span>
    </div>
  );
}

export function ChaineComptablePanel({ mois }: { mois: string | null }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["fuel-chaine", mois], queryFn: () => getChaineComptable(mois as string), enabled: !!mois, staleTime: 30_000, retry: false });
  const [msg, setMsg] = useState<string | null>(null);
  const recalc = useMutation({
    mutationFn: () => recalculerChaineComptable(mois as string),
    onSuccess: () => { setMsg("Calcul du mois mis à jour."); void qc.invalidateQueries({ queryKey: ["fuel-chaine", mois] }); void qc.invalidateQueries({ queryKey: ["fuel-bilans-terrain", mois] }); },
    onError: (e) => setMsg(erreurDe(e)),
  });
  if (!mois) return null;
  const d = q.data;
  // Mois hors chaîne (avant le démarrage S5) : rien à afficher, l'ancien fonctionnement reste.
  if (q.isSuccess && d && (!d.premier_mois || mois < d.premier_mois)) return null;
  if (q.isLoading) return <div style={card}><div style={{ fontSize: 12.5, color: FT.textSub }}>Chaîne comptable : chargement…</div></div>;
  if (q.isError || !d) return <div style={card}><div style={{ fontSize: 12.5, color: FT.red }}>Chaîne comptable indisponible (erreur serveur).</div></div>;
  const t = d.totaux, k = d.controles;
  const vide = d.sites === 0;
  return (
    <section aria-label="Chaîne comptable du mois" style={{ ...card, display: "grid", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "flex-start" }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 800 }}>Chaîne comptable — ce qui part à la Finance</div>
          <div style={{ fontSize: 12, color: FT.textSub, marginTop: 2 }}>
            Stock au 1er = stock figé du mois précédent ; flux à leur date réelle ; conso déclarée = stock au 1er + entrées − pertes − stock au dernier jour.
            {d.gele ? " Mois envoyé : lignes figées." : " Calcul provisoire, refait chaque nuit."}
          </div>
        </div>
        {!d.gele && d.peut_recalculer && d.calculable && (
          <button type="button" disabled={recalc.isPending} onClick={() => { setMsg(null); recalc.mutate(); }} style={petit(false, !recalc.isPending)}>
            {recalc.isPending ? "Calcul…" : "Recalculer maintenant"}</button>
        )}
      </div>
      {!d.calculable && d.motif && <div role="note" style={{ fontSize: 12.5, color: FT.textMid, background: FT.orangeL, padding: 8, borderRadius: 8 }}>Calcul impossible : {d.motif}.</div>}
      {vide && d.calculable && <div style={{ fontSize: 12.5, color: FT.textSub }}>Pas encore de calcul enregistré pour ce mois.</div>}
      {!vide && (
        <>
          <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
            {([["Stock au 1er (figé)", t.stock_debut_l], ["Livraisons", t.livraisons_l], ["Pertes qualifiées", t.pertes_l + t.pertes_regularisees_l],
              ["Régularisation N−1", t.regularisation_cloture_l], ["Conso déclarée", t.conso_declaree_l], ["Stock au dernier jour", t.stock_fin_l]] as Array<[string, number | null]>)
              .map(([l, v]) => (
                <div key={l} style={{ border: `1px solid ${FT.border}`, borderRadius: 10, padding: "8px 10px" }}>
                  <div style={{ fontSize: 10.5, fontWeight: 800, color: FT.textSub, textTransform: "uppercase" }}>{l}</div>
                  <div style={{ fontSize: 17, fontWeight: 800, color: FT.navy, fontVariantNumeric: "tabular-nums" }}>{fr(v)}</div>
                </div>
              ))}
          </div>
          <div style={{ display: "grid", gap: 4 }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: FT.textSub, textTransform: "uppercase" }}>Contrôles bloquants avant l'envoi</div>
            <Controle label="Bouclage de chaque ligne" c={k.bouclage_ligne} detail={`${k.bouclage_ligne.nb ?? 0} site(s) en écart`} />
            <Controle label="Continuité avec le stock figé" c={k.continuite} detail={`${k.continuite.nb ?? 0} site(s) en écart`} />
            <Controle label="Cumul depuis le démarrage" c={k.cumul}
              detail={`déclaré ${fr(k.cumul.declare_l ?? null)} · dont mesuré ${fr(k.cumul.mesure_l ?? null)}, estimé ${fr(k.cumul.estime_l ?? null)}`} />
            <Controle label="Commentaires de régularisation (> 50 L)" c={k.commentaires_manquants} detail={`${k.commentaires_manquants.nb ?? 0} manquant(s)`} />
            <div style={{ fontSize: 12, color: FT.textSub }}>{(k.non_calculables.nb ?? 0).toLocaleString("fr-FR")} site(s) non calculable(s) (stock figé absent).</div>
          </div>
          <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
            <div style={{ background: FT.blueL, borderRadius: 10, padding: 10, fontSize: 12.5 }}>
              <b>Certification (compteur unique)</b> : {d.certification.sites_certifies.toLocaleString("fr-FR")} site(s) certifié(s) sur {d.certification.sites.toLocaleString("fr-FR")}.
              <div style={{ color: FT.textMid, marginTop: 4 }}>{Object.entries(d.certification.bilans).map(([s, n]) => `${s.replace(/_/g, " ").toLowerCase()} : ${n}`).join(" · ") || "aucun bilan"}</div>
            </div>
            <div style={{ background: FT.orangeL, borderRadius: 10, padding: 10, fontSize: 12.5 }}>
              <b>Estimé, non certifié</b> : {d.periodes_ouvertes.sites.toLocaleString("fr-FR")} site(s) en période ouverte, {fr(d.periodes_ouvertes.conso_estimee_non_certifiee_l)} de conso estimée.
              <div style={{ color: FT.textMid, marginTop: 4 }}>Non certifiable tant qu'aucun relevé réel ne ferme la période{d.periodes_ouvertes.alertes_45j ? ` · ${d.periodes_ouvertes.alertes_45j} au-delà de 45 jours` : ""}.</div>
            </div>
          </div>
          <Regularisations mois={mois} lignes={d.lignes ?? []} gele={d.gele} peut={d.peut_recalculer} />
          <BilansAValider mois={mois} gele={d.gele} />
        </>
      )}
      {msg && <div role="status" style={{ fontSize: 12, color: FT.textMid }}>{msg}</div>}
    </section>
  );
}

function Regularisations({ mois, lignes, gele, peut }: { mois: string; lignes: ChaineLigne[]; gele: boolean; peut: boolean }) {
  const qc = useQueryClient();
  const [texte, setTexte] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: (s: string) => commenterRegularisation(mois, s, texte[s] ?? ""),
    onSuccess: () => { setErr(null); void qc.invalidateQueries({ queryKey: ["fuel-chaine", mois] }); },
    onError: (e) => setErr(erreurDe(e)),
  });
  if (!lignes.length) return null;
  return (
    <div style={{ display: "grid", gap: 6 }}>
      <div style={{ fontSize: 12, fontWeight: 800, color: FT.textSub, textTransform: "uppercase" }}>Régularisations de plus de 50 L : commentaire obligatoire ({lignes.length})</div>
      <div style={{ overflowX: "auto", maxHeight: 320 }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th style={th}>Site</th><th style={{ ...th, textAlign: "right" }}>Régularisation</th><th style={th}>Motif calculé</th><th style={th}>Commentaire</th></tr></thead>
          <tbody>
            {lignes.map((x) => (
              <tr key={x.site_id}>
                <td style={td}><b>{x.site_id}</b><div style={{ color: FT.textSub, fontSize: 11.5 }}>{x.site_name}</div></td>
                <td style={num}>{fr(x.regularisation_cloture_l)}</td>
                <td style={{ ...td, fontSize: 12 }}>{x.motif_regularisation ?? "n.d."}</td>
                <td style={td}>
                  {gele || !peut ? (x.commentaire_regularisation || <span style={{ color: FT.red }}>manquant</span>) : (
                    <div style={{ display: "flex", gap: 6 }}>
                      <input aria-label={`Commentaire de régularisation ${x.site_id}`} value={texte[x.site_id] ?? x.commentaire_regularisation ?? ""}
                        onChange={(e) => setTexte({ ...texte, [x.site_id]: e.target.value })}
                        style={{ flex: 1, minWidth: 160, fontSize: 12.5, padding: "4px 6px", borderRadius: 6, border: `1px solid ${FT.border}` }} />
                      <button type="button" disabled={m.isPending || !(texte[x.site_id] ?? "").trim()} onClick={() => m.mutate(x.site_id)}
                        style={petit(true, !m.isPending && !!(texte[x.site_id] ?? "").trim())}>Enregistrer</button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {err && <div role="alert" style={{ fontSize: 12, color: FT.red }}>{err}</div>}
    </div>
  );
}

function BilansAValider({ mois, gele }: { mois: string; gele: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["fuel-bilans-terrain", mois], queryFn: () => getBilansTerrain(mois, "A_QUALIFIER,A_VALIDER_RESERVE,A_RECERTIFIER"), staleTime: 30_000 });
  const [motif, setMotif] = useState<Record<number, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: ({ b, action }: { b: BilanTerrain; action: string }) => deciderBilanTerrain(b.id, action, motif[b.id] ?? ""),
    onSuccess: () => { setErr(null); void qc.invalidateQueries({ queryKey: ["fuel-bilans-terrain", mois] }); void qc.invalidateQueries({ queryKey: ["fuel-chaine", mois] }); },
    onError: (e) => setErr(erreurDe(e)),
  });
  if (q.isLoading) return <div style={{ fontSize: 12.5, color: FT.textSub }}>Bilans à valider : chargement…</div>;
  if (q.isError || !q.data) return <div style={{ fontSize: 12.5, color: FT.red }}>Bilans à valider indisponibles.</div>;
  const d = q.data;
  return (
    <div style={{ display: "grid", gap: 6 }}>
      <div style={{ fontSize: 12, fontWeight: 800, color: FT.textSub, textTransform: "uppercase" }}>
        Bilans terrain à traiter par le validateur ({d.total.toLocaleString("fr-FR")}{d.total > d.bilans.length ? `, ${d.bilans.length} affichés` : ""})
      </div>
      <div style={{ fontSize: 12, color: FT.textSub }}>
        Sous le seuil max(50 L ; 5 %), le bilan est certifié automatiquement. « À qualifier » : qualifier l'écart (vol, vidange validés dans ENOC) — pas de bouton Certifier.
        Une période ouverte ou une borne estimée n'est jamais certifiable.
      </div>
      {!d.bilans.length ? <div style={{ fontSize: 12.5, color: FT.textSub }}>Aucun bilan à traiter.</div> : (
        <div style={{ overflowX: "auto", maxHeight: 380 }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr><th style={th}>Site</th><th style={th}>Période</th><th style={{ ...th, textAlign: "right" }}>Variation retenue</th>
              <th style={{ ...th, textAlign: "right" }}>Théorique</th><th style={{ ...th, textAlign: "right" }}>Écart / seuil</th><th style={th}>Statut</th><th style={th}>Décision</th></tr></thead>
            <tbody>
              {d.bilans.map((b) => (
                <tr key={b.id}>
                  <td style={td}><b>{b.site_id}</b></td>
                  <td style={{ ...td, whiteSpace: "nowrap" }}>{b.debut.jour} → {b.fin?.jour ?? "ouvert"}</td>
                  <td style={num}>{fr(b.variation_retenue_l)}</td>
                  <td style={num}>{fr(b.conso_theorique_l)}</td>
                  <td style={num}>{fr(b.ecart_l)} / {fr(b.seuil_l)}</td>
                  <td style={td}>{b.libelle}{b.decision_motif ? <div style={{ fontSize: 11.5, color: FT.textSub }}>{b.decision_motif} ({b.decision_par ?? "n.d."})</div> : null}</td>
                  <td style={td}>
                    {gele || !d.peut_valider || !b.actions.length ? <span style={{ color: FT.textSub }}>—</span> : (
                      <div style={{ display: "grid", gap: 4 }}>
                        <input aria-label={`Motif ${b.site_id}`} placeholder="Motif (obligatoire)" value={motif[b.id] ?? ""} onChange={(e) => setMotif({ ...motif, [b.id]: e.target.value })}
                          style={{ fontSize: 12, padding: "3px 6px", borderRadius: 6, border: `1px solid ${FT.border}`, minWidth: 160 }} />
                        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                          {b.actions.map((a) => {
                            const actif = !m.isPending && (a === "ANNULER" || !!(motif[b.id] ?? "").trim());
                            return <button key={a} type="button" disabled={!actif} onClick={() => m.mutate({ b, action: a })} style={petit(a === "CERTIFIER_RESERVE", actif)}>{ACTIONS[a] ?? a}</button>;
                          })}
                        </div>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {err && <div role="alert" style={{ fontSize: 12, color: FT.red }}>{err}</div>}
    </div>
  );
}
