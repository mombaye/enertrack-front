// src/features/estimation/SansSourceDialog.tsx
//
// Bouton « Calculer les sites sans source » de « Résultats EnerTrack » (demande du 30/12/2026) : lance le calcul des sites
// « Aucune source disponible » du mois, puis montre ce qu'il a donné, site par site. Tout vient du serveur (/sans-source/).
import { useEffect, useRef, type CSSProperties } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { Loader2, Play } from "lucide-react";
import { fetchSansSource, lancerSansSource, type EstimationBatch, type LigneSansSource } from "@/features/estimation/api";
import { ETAPE, SOURCE_THEO, detailProposition, fcfa, kwh, texteManque } from "@/features/estimation/calculTexte";
import { Fenetre, btn, libelleLot, majuscule } from "@/features/estimation/LotsEstimation";

const STATUT: Record<LigneSansSource["statut"], { libelle: string; fond: string; texte: string }> = {
  CALCULE: { libelle: "Calculé", fond: "#dcfce7", texte: "#166534" },
  PROPOSE: { libelle: "Proposé", fond: "#fef3c7", texte: "#92400e" },
  SANS_DONNEE: { libelle: "Sans donnée", fond: "#f1f5f9", texte: "#475569" },
};
const MONTANT_ABSENT: Record<string, string> = {
  CONTRAT_ABSENT: "pas de contrat relié", FACTURE_ABSENTE: "pas de facture pour connaître le tarif", TARIF_INCONNU: "tarif inconnu", MONTANT_ERREUR: "montant non calculable",
};
const td: CSSProperties = { padding: "9px 10px", fontSize: 12.5, borderBottom: "1px solid rgba(15,23,42,.07)", verticalAlign: "top", textAlign: "left" };
const nombre: CSSProperties = { ...td, textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" };
const pluriel = (n: number) => `${n.toLocaleString("fr-FR")} site${n > 1 ? "s" : ""}`;

function Origine({ l, jours }: { l: LigneSansSource; jours: number }) {
  if (l.statut === "SANS_DONNEE") return <>Il manque : {texteManque(l)}.</>;
  if (l.statut === "CALCULE") return <>{l.etape === "4" ? `Théorique : ${SOURCE_THEO[l.load_source ?? ""] ?? "n.d."}` : ETAPE[l.etape ?? ""]?.regle ?? "Règles en vigueur"}</>;
  return <>{detailProposition(l, jours)}{l.decision_gm && <b> Tranché par le Grid Manager : {kwh(l.valeur_validee_kwh)}.</b>}</>;
}

export default function SansSourceDialog({ batch, onClose }: { batch: EstimationBatch; onClose: () => void }) {
  const qc = useQueryClient();
  const cle = ["estimation-sans-source", batch.id];
  const q = useQuery({ queryKey: cle, queryFn: () => fetchSansSource(batch.id), refetchInterval: x => (x.state.data?.etat === "EN_COURS" ? 2000 : false) });
  const lancer = useMutation({
    mutationFn: () => lancerSansSource(batch.id),
    onSuccess: d => qc.setQueryData(cle, d),
    onError: (e: { response?: { data?: { detail?: string } } }) => { toast.error(e?.response?.data?.detail || "Le calcul n'a pas pu être lancé."); q.refetch(); },
  });
  const d = q.data, enCours = d?.etat === "EN_COURS" || lancer.isPending;

  // Calcul terminé : le tableau, les cartes et la validation du mois se relisent.
  const avant = useRef(d?.etat);
  useEffect(() => {
    if (avant.current === "EN_COURS" && d?.etat === "TERMINE") {
      for (const k of ["estimation-batches", "estimation-results", "estimation-sources", "estimation-fiabilite", "estimation-validation", "estimation-revue", "estimation-compare", "estimation-results-all"])
        qc.invalidateQueries({ queryKey: [k] });
    }
    avant.current = d?.etat;
  }, [d?.etat, qc]);

  const jours = new Date(batch.year, batch.month, 0).getDate();
  return (
    <Fenetre titre="Calculer les sites sans source" largeur={d?.lignes.length ? 940 : 560} onClose={onClose}
      aide={`${majuscule(libelleLot(batch))} : sites sans mesure, sans facture, sans load et sans cible au moment de l'estimation.`}>
      {q.isError ? <p role="status" style={{ fontSize: 13, color: "#991b1b", margin: 0 }}>Données indisponibles : le serveur n'a pas répondu.</p>
        : !d ? <p role="status" style={{ fontSize: 13, color: "#64748b", margin: 0 }}>Chargement…</p> : (
        <>
          <ol style={{ margin: "0 0 14px", paddingLeft: 20, listStyle: "decimal", fontSize: 13, color: "#334155", display: "grid", gap: 6 }}>
            <li><b>Relire les données du mois.</b> Si une facture, un load ou une mesure est arrivé depuis, le site est estimé avec les règles en vigueur.</li>
            <li><b>Sinon, proposer une valeur</b> tirée des données du site : compteur incomplet, dernier mois mesuré ou dernière cible connue. Elle n'entre dans la provision que si le Grid Manager la retient.</li>
            <li><b>Sinon, dire ce qui manque.</b> Rien n'est inventé, et les autres sites ne changent pas.</li>
          </ol>

          {(d.empechement || (d.etat === "ECHEC" && !enCours)) && (
            <div role="status" style={{ marginBottom: 14, padding: "10px 12px", borderRadius: 8, fontSize: 13, background: "#fff7ed", border: "1px solid #fed7aa", color: "#9a3412" }}>
              {d.empechement ?? d.message}
            </div>
          )}
          {enCours && (
            <div role="status" style={{ marginBottom: 14, padding: "10px 12px", borderRadius: 8, fontSize: 13, background: "#eff6ff", border: "1px solid #bfdbfe", color: "#1e40af", display: "flex", alignItems: "center", gap: 8 }}>
              <Loader2 size={15} style={{ animation: "spin 1s linear infinite" }}/> Calcul en cours : lecture des données des sites…
            </div>
          )}
          {!enCours && d.bilan && d.etat === "TERMINE" && (
            <p role="status" style={{ margin: "0 0 12px", fontSize: 13.5, color: "#0f172a" }}>
              <b>{pluriel(d.bilan.traites)}</b> au dernier calcul : <b style={{ color: "#166534" }}>{d.bilan.calcules} calculé{d.bilan.calcules > 1 ? "s" : ""}</b>, <b style={{ color: "#92400e" }}>{d.bilan.proposes} proposé{d.bilan.proposes > 1 ? "s" : ""}</b>, <b style={{ color: "#475569" }}>{d.bilan.sans_donnee} sans donnée</b>.
            </p>
          )}

          {!!d.lignes.length && (
            <div style={{ overflowX: "auto", border: "1px solid rgba(15,23,42,.1)", borderRadius: 8 }}>
              <table aria-label="Sites sans source" style={{ width: "100%", borderCollapse: "collapse", minWidth: 720 }}>
                <thead><tr style={{ background: "#1F3864" }}>
                  {["Site", "Résultat", "Conso", "Montant HTVA", "D'où vient la valeur"].map((h, i) => (
                    <th key={h} scope="col" style={{ ...td, color: "#fff", fontSize: 11, fontWeight: 700, whiteSpace: "nowrap", textAlign: i === 2 || i === 3 ? "right" : "left" }}>{h}</th>
                  ))}
                </tr></thead>
                <tbody>
                  {d.lignes.map(l => {
                    const s = STATUT[l.statut];
                    return (
                      <tr key={l.id}>
                        <td style={td}><b>{l.site_id ?? "n.d."}</b><div style={{ fontSize: 11.5, color: "#64748b" }}>{l.site_name}</div></td>
                        <td style={td}><span style={{ background: s.fond, color: s.texte, borderRadius: 6, padding: "2px 8px", fontSize: 11.5, fontWeight: 700, whiteSpace: "nowrap" }}>{s.libelle}</span></td>
                        <td style={nombre}><b>{kwh(l.kwh)}</b></td>
                        <td style={nombre}>{fcfa(l.montant)}{l.kwh != null && l.montant == null && l.motif_montant && <div style={{ fontSize: 11.5, color: "#64748b", whiteSpace: "normal" }}>{MONTANT_ABSENT[l.motif_montant] ?? "motif n.d."}</div>}</td>
                        <td style={{ ...td, color: "#334155" }}><Origine l={l} jours={jours} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
            <button type="button" onClick={onClose} style={btn(false)}>Fermer</button>
            <button type="button" onClick={() => lancer.mutate()} disabled={!!d.empechement || enCours || !d.sites} style={btn(true, !!d.empechement || enCours || !d.sites)}>
              <Play size={14}/> {d.sites ? `${d.lignes.length ? "Recalculer" : "Calculer"} ${pluriel(d.sites)}` : "Aucun site à calculer"}
            </button>
          </div>
        </>
      )}
    </Fenetre>
  );
}
