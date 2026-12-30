// src/features/estimation/FiabiliteTab.tsx
//
// A7 (note grid v2 du 22/12/2026, maquette v2 écrans 1 et 2) : fiabilité de la provision et validation par le Grid Manager.
// Tous les chiffres viennent du serveur (/fiabilite/, /validation/, /results/?tri=risque) ; aucun n'est recalculé ici.

import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import {
  type ActionLot, type DecisionGM, type EstimationBatch, type EstimationResult, type EtatValidation, type GardeFou,
  changerStatutLot, deciderSite, fetchFiabilite, fetchJournalSite, fetchSitesAbsents, fetchSitesRevue, fetchValidation,
  leverGardeFou, telechargerProvision,
} from "@/features/estimation/api";
import { detailProposition } from "@/features/estimation/calculTexte";

const nf0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nd = "n.d.";
const vide = (v: unknown): v is null | undefined | "" => v === null || v === undefined || v === "";
const M = (v: number | null | undefined) => (vide(v) ? nd : `${nf1.format(v / 1e6)} M`);
const F = (v: string | number | null | undefined) => (vide(v) ? nd : `${nf0.format(Math.round(Number(v)))} F`);
const K = (v: string | number | null | undefined) => (vide(v) ? nd : nf0.format(Math.round(Number(v))));
const P = (v: number | null | undefined, signe = false) =>
  vide(v) ? nd : `${signe && v > 0 ? "+" : ""}${(v * 100).toFixed(1).replace(".", ",")} %`;
const quand = (d: string | null | undefined) => (d ? new Date(d).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : "");
const erreur = (e: unknown) =>
  (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "L'action a échoué. Réessayez.";

const CLASSE: Record<string, { fond: string; texte: string; libelle: string }> = {
  A: { fond: "#dcfce7", texte: "#166534", libelle: "mesure FMS validée" },
  B: { fond: "#dbeafe", texte: "#1e40af", libelle: "mesure avec réserve" },
  C: { fond: "#fef3c7", texte: "#92400e", libelle: "historique sans alerte forte" },
  D: { fond: "#fee2e2", texte: "#991b1b", libelle: "alertes, à vérifier" },
  NC: { fond: "#f1f5f9", texte: "#475569", libelle: "aucune source" },
};
const ETAT: Record<GardeFou["etat"], { libelle: string; fond: string; texte: string }> = {
  BLOQUANT: { libelle: "Bloquant", fond: "#fee2e2", texte: "#991b1b" },
  A_TRAITER: { libelle: "À traiter", fond: "#fef3c7", texte: "#92400e" },
  VIGILANCE: { libelle: "Vigilance", fond: "#dbeafe", texte: "#1e40af" },
  CONFORME: { libelle: "Conforme", fond: "#dcfce7", texte: "#166534" },
  LEVE: { libelle: "Levé (dérogation)", fond: "#ede9fe", texte: "#5b21b6" },
};
const DECISION: Record<string, string> = { VALIDE: "Gardé", AJUSTE: "Ajusté", REVUE_TERRAIN: "Revue terrain" };
const STATUT: Record<string, string> = { CALCULE: "Calculé", A_VALIDER: "S à valider", EN_REVUE_GM: "En revue", VALIDE: "Validé", TRANSMIS_COMPTA: "Transmis" };
const JOURNAL: Record<string, string> = {
  OUVRIR_REVUE: "Revue ouverte", VALIDER: "Provision validée", ROUVRIR: "Lot rouvert", TRANSMETTRE: "Transmis en comptabilité",
  RECALCUL: "Lot recalculé", SANS_SOURCE: "Sites sans source calculés", DEROGATION_HORS_NORME: "Dérogation : hors norme", DEROGATION_SITES_ABSENTS: "Dérogation : sites absents",
  SITE_VALIDE: "Estimation gardée", SITE_AJUSTE: "Valeur ajustée", SITE_REVUE_TERRAIN: "Revue terrain demandée",
};
const ETAPES_CIRCUIT = ["Calculé", "Revue du Grid Manager", "Validé", "Transmis en comptabilité"];
const RANG: Record<string, number> = { CALCULE: 0, A_VALIDER: 0, EN_REVUE_GM: 1, VALIDE: 2, TRANSMIS_COMPTA: 3 };

const carte: React.CSSProperties = { border: "1px solid rgba(30,58,138,.10)", borderRadius: 12, background: "white", padding: "12px 14px" };
const th: React.CSSProperties = { padding: "9px 12px", textAlign: "left", fontSize: 11, fontWeight: 700, color: "#fff", background: "#1F3864", whiteSpace: "nowrap" };
const td: React.CSSProperties = { padding: "8px 12px", fontSize: 12.5, borderBottom: "1px solid rgba(30,58,138,.06)", verticalAlign: "top" };
const num: React.CSSProperties = { textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };
const champ: React.CSSProperties = { border: "1px solid #cbd5e1", borderRadius: 8, padding: "7px 10px", fontSize: 13, background: "white", width: "100%", boxSizing: "border-box" };
const bouton = (plein = false, inactif = false): React.CSSProperties => ({
  border: plein ? "1px solid #1e3a8a" : "1px solid #cbd5e1", background: plein ? "#1e3a8a" : "white", color: plein ? "white" : "#1e293b",
  borderRadius: 8, padding: "7px 12px", fontSize: 12.5, fontWeight: 700, cursor: inactif ? "not-allowed" : "pointer", opacity: inactif ? .5 : 1,
});

function Pastille({ fond, texte, children }: { fond: string; texte: string; children: React.ReactNode }) {
  return <span style={{ background: fond, color: texte, borderRadius: 999, padding: "2px 9px", fontSize: 11.5, fontWeight: 700, whiteSpace: "nowrap" }}>{children}</span>;
}

function Titre({ children, aide }: { children: React.ReactNode; aide?: string }) {
  return (
    <div style={{ marginBottom: 8 }}>
      <h3 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: "#0f172a" }}>{children}</h3>
      {aide && <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>{aide}</div>}
    </div>
  );
}

function Indicateur({ titre, valeur, detail }: { titre: string; valeur: React.ReactNode; detail: React.ReactNode }) {
  return (
    <div style={{ ...carte, flex: "1 1 155px" }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: "#475569" }}>{titre}</div>
      <div style={{ fontSize: 23, fontWeight: 800, color: "#0f172a", margin: "4px 0", fontVariantNumeric: "tabular-nums" }}>{valeur}</div>
      <div style={{ fontSize: 12, color: "#64748b" }}>{detail}</div>
    </div>
  );
}

// ─── Décision sur un site ─────────────────────────────────────────────────────
function DialogueDecision({ site, fermer, apres }: { site: EstimationResult; fermer: () => void; apres: () => void }) {
  const [choix, setChoix] = useState<DecisionGM>(site.montant_estime === null ? "AJUSTE" : (site.decision_gm || "VALIDE") as DecisionGM);
  const [kwh, setKwh] = useState("");
  const [montant, setMontant] = useState("");
  const [commentaire, setCommentaire] = useState("");
  const journal = useQuery({ queryKey: ["estimation-journal-site", site.id], queryFn: () => fetchJournalSite(site.id) });
  const envoi = useMutation({
    mutationFn: () => deciderSite(site.id, { decision: choix, commentaire, ...(choix === "AJUSTE" ? { kwh, montant } : {}) }),
    onSuccess: () => { toast.success(`${site.site_id} : décision enregistrée`); apres(); fermer(); },
    onError: (e) => toast.error(erreur(e)),
  });
  const ss = site.diagnostic?.sans_source;
  const propose = site.montant_estime === null && ss?.statut === "PROPOSE" ? ss : null;
  const incomplet = choix === "AJUSTE" && (!commentaire.trim() || (!kwh.trim() && !montant.trim()));
  const options: [DecisionGM, string, string][] = [
    ["VALIDE", "Garder l'estimation", `${K(site.conso_estimee_kwh)} kWh · ${F(site.montant_estime)}`],
    ["AJUSTE", "Ajuster la valeur", "kWh ou FCFA, avec justification"],
    ["REVUE_TERRAIN", "Demander une revue terrain", "l'estimation est gardée en attendant"],
  ];
  return (
    <Dialog open onOpenChange={(o) => { if (!o) fermer(); }}>
      <DialogContent style={{ maxWidth: 560 }}>
        <DialogTitle>{site.site_id} · {site.site_name}</DialogTitle>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ fontSize: 12.5, color: "#475569" }}>
            Étape {site.etape ?? nd} · mesure FMS {K(site.grid_conso_kwh)} kWh · historique {K(site.histo_kwh)} kWh · théorique {K(site.theorique_conso_kwh)} kWh
          </div>
          <fieldset style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 6 }}>
            <legend style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Décision du Grid Manager</legend>
            {options.map(([cle, lib, aide]) => {
              const bloque = cle !== "AJUSTE" && site.montant_estime === null;
              return (
                <label key={cle} style={{ ...carte, padding: "8px 12px", display: "flex", gap: 10, cursor: bloque ? "not-allowed" : "pointer", opacity: bloque ? .5 : 1, borderColor: choix === cle ? "#1e3a8a" : "#e2e8f0" }}>
                  <input type="radio" name="decision" checked={choix === cle} disabled={bloque} onChange={() => setChoix(cle)} />
                  <span style={{ fontSize: 13 }}><b>{lib}</b><br /><span style={{ fontSize: 12, color: "#64748b" }}>{aide}</span></span>
                </label>
              );
            })}
          </fieldset>
          {choix === "AJUSTE" && propose && (
            <div style={{ ...carte, background: "#fffbeb", borderColor: "#fde68a", display: "flex", alignItems: "center", gap: 12, fontSize: 12.5, color: "#92400e" }}>
              <span style={{ flex: 1 }}><b>Valeur proposée : {K(propose.kwh)} kWh</b><br />{detailProposition(propose, site.nb_jours_mois)}</span>
              <button type="button" style={bouton()} onClick={() => { setKwh(String(Math.round(Number(propose.kwh)))); if (!commentaire.trim()) setCommentaire(`Valeur proposée retenue. ${detailProposition(propose, site.nb_jours_mois)}`); }}>
                Reprendre
              </button>
            </div>
          )}
          {choix === "AJUSTE" && (
            <div style={{ display: "flex", gap: 10 }}>
              <label style={{ flex: 1, fontSize: 12, fontWeight: 700 }}>Conso (kWh)
                <input style={champ} inputMode="decimal" value={kwh} onChange={(e) => setKwh(e.target.value)} /></label>
              <label style={{ flex: 1, fontSize: 12, fontWeight: 700 }}>Montant (F HT)
                <input style={champ} inputMode="decimal" value={montant} onChange={(e) => setMontant(e.target.value)} placeholder="vide : calculé depuis les kWh" /></label>
            </div>
          )}
          <label style={{ fontSize: 12, fontWeight: 700 }}>Commentaire{choix === "AJUSTE" ? " (obligatoire)" : ""}
            <textarea rows={2} style={champ} value={commentaire} onChange={(e) => setCommentaire(e.target.value)} /></label>
          {!!journal.data?.journal.length && (
            <div style={{ fontSize: 12, color: "#475569", maxHeight: 110, overflowY: "auto" }}>
              {journal.data.journal.map((j) => (
                <div key={j.id}>{quand(j.date)} · {j.auteur || nd} · {JOURNAL[j.action] ?? j.action} · {F(j.avant.montant)} → {F(j.apres.montant)}{j.commentaire && ` · ${j.commentaire}`}</div>
              ))}
            </div>
          )}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <button style={bouton()} onClick={fermer}>Annuler</button>
            <button style={bouton(true, incomplet || envoi.isPending)} disabled={incomplet || envoi.isPending} onClick={() => envoi.mutate()}>
              {envoi.isPending ? "Enregistrement…" : "Enregistrer la décision"}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── Confirmation d'une action sur le lot (avec commentaire) ──────────────────
interface Demande { titre: string; texte: string; bouton: string; obligatoire: boolean; agir: (commentaire: string) => Promise<EtatValidation> }
function DialogueLot({ demande, fermer, apres }: { demande: Demande; fermer: () => void; apres: () => void }) {
  const [texte, setTexte] = useState("");
  const envoi = useMutation({
    mutationFn: () => demande.agir(texte),
    onSuccess: () => { toast.success(`${demande.titre} : fait`); apres(); fermer(); },
    onError: (e) => toast.error(erreur(e)),
  });
  const inactif = envoi.isPending || (demande.obligatoire && !texte.trim());
  return (
    <Dialog open onOpenChange={(o) => { if (!o) fermer(); }}>
      <DialogContent style={{ maxWidth: 480 }}>
        <DialogTitle>{demande.titre}</DialogTitle>
        <p style={{ fontSize: 13, color: "#334155", margin: 0 }}>{demande.texte}</p>
        <label style={{ fontSize: 12, fontWeight: 700 }}>{demande.obligatoire ? "Motif (obligatoire)" : "Commentaire"}
          <textarea rows={3} style={champ} value={texte} onChange={(e) => setTexte(e.target.value)} /></label>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button style={bouton()} onClick={fermer}>Annuler</button>
          <button style={bouton(true, inactif)} disabled={inactif} onClick={() => envoi.mutate()}>{envoi.isPending ? "En cours…" : demande.bouton}</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function DialogueAbsents({ id, fermer }: { id: number; fermer: () => void }) {
  const q = useQuery({ queryKey: ["estimation-absents", id], queryFn: () => fetchSitesAbsents(id) });
  return (
    <Dialog open onOpenChange={(o) => { if (!o) fermer(); }}>
      <DialogContent style={{ maxWidth: 560 }}>
        <DialogTitle>Sites attendus absents du lot</DialogTitle>
        {q.isLoading ? <p>Chargement…</p> : q.isError ? <p>Liste indisponible.</p> : (
          <div style={{ maxHeight: 380, overflowY: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr>{["Site", "Nom", "Attendu parce que"].map((h) => <th key={h} scope="col" style={th}>{h}</th>)}</tr></thead>
              <tbody>{q.data!.sites.map((s) => (
                <tr key={s.site_id}><td style={td}><b>{s.site_id}</b></td><td style={td}>{s.nom}</td>
                  <td style={td}>{({ IN_SCOPE: "dans le périmètre", FACTURE_6M: "facturé sur 6 mois", LOT_M1: "présent le mois précédent", PROVISION_GM: "provision du Grid Manager" } as Record<string, string>)[s.attendu_par] ?? s.attendu_par}</td></tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ─── Onglet ───────────────────────────────────────────────────────────────────
const FILTRES_VIDES = { classe: "C,D", decision: "", motif: "", indicateur: "", sans_montant: "", recherche: "" };

export default function FiabiliteTab({ batch }: { batch: EstimationBatch }) {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [filtres, setFiltres] = useState<Record<string, string>>(FILTRES_VIDES);
  const [site, setSite] = useState<EstimationResult | null>(null);
  const [demande, setDemande] = useState<Demande | null>(null);
  const [absents, setAbsents] = useState(false);
  const [export_, setExport] = useState(false);

  const fq = useQuery({ queryKey: ["estimation-fiabilite", batch.id], queryFn: () => fetchFiabilite(batch.id) });
  const vq = useQuery({ queryKey: ["estimation-validation", batch.id], queryFn: () => fetchValidation(batch.id) });
  const actifs = Object.fromEntries(Object.entries(filtres).filter(([, v]) => v));
  const sq = useQuery({ queryKey: ["estimation-revue", batch.id, page, actifs], queryFn: () => fetchSitesRevue(batch.id, page, actifs), placeholderData: keepPreviousData });

  const rafraichir = () => {
    for (const k of ["estimation-validation", "estimation-revue", "estimation-fiabilite", "estimation-journal-site"]) qc.invalidateQueries({ queryKey: [k] });
    qc.invalidateQueries({ queryKey: ["estimation-batches"] });
  };
  const filtrer = (f: Record<string, string>) => { setFiltres((x) => ({ ...x, ...f })); setPage(1); };

  if (fq.isLoading || vq.isLoading) return <div style={{ padding: 32, textAlign: "center", color: "#64748b", fontSize: 13 }}>Calcul de la fiabilité…</div>;
  if (fq.isError || vq.isError || !fq.data || !vq.data)
    return <div role="alert" style={{ padding: 32, textAlign: "center", color: "#991b1b", fontSize: 13 }}>{erreur(fq.error ?? vq.error)}{" "}
      <button style={bouton()} onClick={() => { fq.refetch(); vq.refetch(); }}>Réessayer</button></div>;

  const f = fq.data, v = vq.data, t = v.totaux;
  const enRevue = v.statut === "EN_REVUE_GM" && v.peut_valider;
  const ab = f.classes.filter((c) => c.classe === "A" || c.classe === "B");
  const variation = v.mois_precedent && v.mois_precedent.provision ? t.validee / v.mois_precedent.provision - 1 : null;
  const action = (a: ActionLot, titre: string, texte: string, libelle: string, obligatoire = false) =>
    setDemande({ titre, texte, bouton: libelle, obligatoire, agir: (c) => changerStatutLot(batch.id, a, c) });
  const telecharger = async () => {
    setExport(true);
    try {
      const url = URL.createObjectURL(await telechargerProvision(batch.id));
      const a = document.createElement("a");
      a.href = url; a.download = `provision_grid_${batch.label}.xlsx`; a.click();
      URL.revokeObjectURL(url);
    } catch (e) { toast.error(erreur(e)); } finally { setExport(false); }
  };
  const pages = Math.max(1, Math.ceil((sq.data?.count ?? 0) / 25));

  return (
    <div style={{ padding: "14px 18px", display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Circuit */}
      <section aria-label="Circuit de validation" style={{ ...carte, display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
        <ol style={{ display: "flex", gap: 8, flexWrap: "wrap", listStyle: "none", padding: 0, margin: 0 }}>
          {ETAPES_CIRCUIT.map((e, i) => {
            const rang = RANG[v.statut], ici = i === rang;
            return <li key={e} aria-current={ici ? "step" : undefined} style={{ fontSize: 12.5, fontWeight: ici ? 800 : 600, padding: "5px 12px", borderRadius: 999, background: ici ? "#1e3a8a" : i < rang ? "#dbeafe" : "#f1f5f9", color: ici ? "white" : i < rang ? "#1e40af" : "#64748b" }}>{i + 1} · {e}</li>;
          })}
        </ol>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button style={bouton(false, export_)} disabled={export_} onClick={telecharger}>{export_ ? "Préparation…" : "Exporter la provision (Excel)"}</button>
          {v.peut_valider && v.statut === "CALCULE" && <button style={bouton(true)} onClick={() => action("OUVRIR_REVUE", "Ouvrir la revue", "Vous pourrez garder, ajuster ou envoyer en revue terrain chaque site du lot.", "Ouvrir la revue")}>Ouvrir la revue</button>}
          {enRevue && <button style={bouton(true, v.bloquants > 0)} disabled={v.bloquants > 0} onClick={() => action("VALIDER", "Valider la provision", `Provision de ${v.label} : ${F(t.validee)} HT, dont ${F(t.ajustements)} d'ajustements. Le lot ne sera plus recalculé.`, "Valider la provision")}>
            Valider la provision{v.bloquants ? ` · ${v.bloquants} blocage${v.bloquants > 1 ? "s" : ""}` : ""}</button>}
          {v.peut_valider && v.statut === "VALIDE" && <>
            <button style={bouton()} onClick={() => action("ROUVRIR", "Rouvrir le lot", "La provision redevient modifiable ; la validation est retirée.", "Rouvrir", true)}>Rouvrir</button>
            <button style={bouton(true)} onClick={() => action("TRANSMETTRE", "Marquer comme transmis en comptabilité", "Le lot sera définitivement figé. Aucun fichier n'est envoyé par EnerTrack : transmettez l'export Excel à la comptabilité.", "Marquer comme transmis")}>Transmis en comptabilité</button>
          </>}
        </div>
        <div style={{ flexBasis: "100%", fontSize: 12.5, color: "#475569" }}>
          {v.statut === "A_VALIDER" ? "Coefficient S hors bornes : l'Energy Desk doit le valider (onglet Coefficients) avant la revue."
            : v.statut === "VALIDE" || v.statut === "TRANSMIS_COMPTA" ? `Validé par ${v.valide_par || nd} le ${quand(v.valide_le)} : ${F(v.provision_validee)} HT.${v.transmis_le ? ` Transmis par ${v.transmis_par || nd} le ${quand(v.transmis_le)}.` : ""}`
            : v.statut === "EN_REVUE_GM" ? `${t.gardes} gardés · ${t.ajustes} ajustés · ${t.revue_terrain} en revue terrain · ${t.sans_decision_cd} sites C et D sans décision`
            : "Provision calculée par EnerTrack, pas encore revue par le Grid Manager."}
          {!v.peut_valider && " La revue est réservée au Grid Manager et aux administrateurs."}
        </div>
      </section>

      {/* Indicateurs */}
      <section aria-label="Indicateurs" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <Indicateur titre="Indice de fiabilité" valeur={f.indice === null ? nd : <>{nf0.format(f.indice)}<span style={{ fontSize: 14, color: "#64748b" }}> / 100</span></>} detail="Score des sites pondéré par le montant · objectif 80" />
        <Indicateur titre="Provision HT après revue" valeur={M(t.validee)} detail={<>calculée {M(t.calculee)} · ajustements {M(t.ajustements)}{variation !== null && <> · {P(variation, true)} / {v.mois_precedent!.label}</>}</>} />
        <Indicateur titre="Fourchette prudente du facturé" valeur={f.fourchette ? `${nf0.format(f.fourchette.bas / 1e6)} → ${nf0.format(f.fourchette.haut / 1e6)} M` : nd}
          detail={f.fourchette ? `Valeur centrale ${nf0.format(f.fourchette.centre / 1e6)} M · erreurs de ${f.calibration.mois.join(", ")}` : "Pas assez de factures certifiées sur les mois précédents"} />
        <Indicateur titre="Part à confiance élevée (A + B)" valeur={P(ab.reduce((s, c) => s + (c.part ?? 0), 0))} detail={`${nf0.format(ab.reduce((s, c) => s + c.sites, 0))} sites · ${M(ab.reduce((s, c) => s + c.montant, 0))}`} />
      </section>

      {/* Garde-fous */}
      <section style={carte}>
        <Titre aide="Tant qu'un garde-fou bloquant est ouvert, la provision ne peut pas être validée.">Garde-fous avant validation</Titre>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr>{["État", "Contrôle", "Sites", "Montant HT", "Constat", "Action"].map((h) => <th key={h} scope="col" style={{ ...th, ...(h === "Sites" || h === "Montant HT" ? num : {}) }}>{h}</th>)}</tr></thead>
            <tbody>{v.garde_fous.map((g) => (
              <tr key={g.code}>
                <td style={td}><Pastille {...ETAT[g.etat]}>{ETAT[g.etat].libelle}</Pastille></td>
                <td style={{ ...td, fontWeight: 700 }}>{g.titre}</td>
                <td style={{ ...td, ...num }}>{nf0.format(g.sites)}</td>
                <td style={{ ...td, ...num }}>{g.montant ? M(g.montant) : "—"}</td>
                <td style={td}>{g.constat}{g.derogation && <div style={{ color: "#5b21b6" }}>{g.derogation.motif} ({g.derogation.auteur}, {quand(g.derogation.date)})</div>}</td>
                <td style={{ ...td, whiteSpace: "nowrap" }}>
                  <span style={{ display: "flex", gap: 6 }}>
                    {g.sites > 0 && g.filtre && <button style={bouton()} onClick={() => { filtrer({ ...FILTRES_VIDES, classe: "", ...g.filtre }); document.getElementById("sites-a-revoir")?.scrollIntoView?.({ behavior: "smooth" }); }}>Voir les sites</button>}
                    {g.code === "SITES_ABSENTS" && g.sites > 0 && <button style={bouton()} onClick={() => setAbsents(true)}>Lister</button>}
                    {g.derogeable && enRevue && <button style={bouton()} onClick={() => setDemande({ titre: `Lever : ${g.titre}`, texte: `${g.sites} site(s) concerné(s). La dérogation est tracée avec votre nom, la date et le motif.`, bouton: "Lever le blocage", obligatoire: true, agir: (m) => leverGardeFou(batch.id, g.code, m) })}>Déroger</button>}
                  </span>
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </section>

      {/* Classes */}
      <section style={carte}>
        <Titre aide={f.calibration.total.sites_mois ? `Justesse mesurée sur ${nf0.format(f.calibration.total.sites_mois)} sites-mois certifiés (${f.calibration.mois.join(", ")}), écart kWh estimé / facturé.` : "Aucune facture certifiée sur les mois précédents : justesse non calculable."}>
          La provision par niveau de confiance</Titre>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr>{["Classe", "Sites", "Montant", "Part", "À ±5 %", "À ±10 %", "Biais", "Écart P10 → P90"].map((h, i) => <th key={h} scope="col" style={{ ...th, ...(i ? num : {}) }}>{h}</th>)}</tr></thead>
            <tbody>{f.classes.map((c) => (
              <tr key={c.classe}>
                <td style={td}><Pastille {...CLASSE[c.classe]}>{c.classe}</Pastille> {CLASSE[c.classe].libelle}</td>
                <td style={{ ...td, ...num }}>{nf0.format(c.sites)}</td><td style={{ ...td, ...num }}>{c.classe === "NC" ? "—" : M(c.montant)}</td>
                <td style={{ ...td, ...num }}>{c.classe === "NC" ? "—" : P(c.part)}</td><td style={{ ...td, ...num }}>{P(c.part_5pct)}</td><td style={{ ...td, ...num }}>{P(c.part_10pct)}</td>
                <td style={{ ...td, ...num }}>{P(c.biais, true)}</td><td style={{ ...td, ...num }}>{vide(c.p10) ? nd : `${P(c.p10, true)} → ${P(c.p90, true)}`}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </section>

      {/* Sites à revoir */}
      <section style={carte} id="sites-a-revoir">
        <Titre aide="Triés par montant à risque = montant × (1 − score / 100). Les sites sans montant sont en tête.">Sites à revoir</Titre>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
          <input aria-label="Rechercher un site" placeholder="Site" style={{ ...champ, width: 170 }} value={filtres.recherche} onChange={(e) => filtrer({ recherche: e.target.value })} />
          <select aria-label="Classe" style={{ ...champ, width: 170 }} value={filtres.classe} onChange={(e) => filtrer({ classe: e.target.value })}>
            <option value="C,D">Classes C et D</option><option value="">Toutes les classes</option>
            {["A", "B", "C", "D", "NC"].map((c) => <option key={c} value={c}>Classe {c}</option>)}
          </select>
          <select aria-label="Motif" style={{ ...champ, width: 220 }} value={filtres.motif} onChange={(e) => filtrer({ motif: e.target.value })}>
            <option value="">Tous les motifs</option>{Object.entries(f.libelles).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <select aria-label="Décision" style={{ ...champ, width: 180 }} value={filtres.decision} onChange={(e) => filtrer({ decision: e.target.value })}>
            <option value="">Toutes les décisions</option><option value="AUCUNE">Sans décision</option>
            {Object.entries(DECISION).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          {(filtres.indicateur || filtres.sans_montant) && <button style={bouton()} onClick={() => filtrer(FILTRES_VIDES)}>Retirer : {filtres.sans_montant ? "sites sans montant" : filtres.indicateur === "K_CAP" ? "K au plafond" : "compteur à zéro"} ✕</button>}
        </div>
        {sq.isLoading ? <div style={{ padding: 20, color: "#64748b", fontSize: 13 }}>Chargement des sites…</div>
          : sq.isError ? <div role="alert" style={{ padding: 20, color: "#991b1b", fontSize: 13 }}>{erreur(sq.error)}</div>
          : !sq.data?.results.length ? <div style={{ padding: 20, color: "#64748b", fontSize: 13 }}>Aucun site pour ces filtres.</div>
          : <>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 980 }}>
                <thead><tr>{["Site", "Score", "Étape", "Motifs", "Estimé kWh", "Mesure FMS", "Historique", "Théorique", "Montant HT", "Décision du Grid Manager"].map((h, i) => <th key={h} scope="col" style={{ ...th, ...(i >= 4 && i <= 8 ? num : {}), ...(i === 9 ? { position: "sticky", right: 0 } : {}) }}>{h}</th>)}</tr></thead>
                <tbody>{sq.data.results.map((r) => {
                  const c = r.classe_fiabilite || "NC";
                  return (
                    <tr key={r.id}>
                      <td style={td}><b>{r.site_id}</b><div style={{ fontSize: 11.5, color: "#64748b" }}>{r.site_name}</div></td>
                      <td style={td}>{vide(r.score_fiabilite) ? nd : <Pastille {...CLASSE[c]}>{r.score_fiabilite} · {c}</Pastille>}</td>
                      <td style={td}>{r.etape ?? nd}</td>
                      <td style={{ ...td, maxWidth: 220 }}>{(r.motifs_fiabilite ?? []).filter(([, p]) => p < 0).map(([k]) => f.libelles[k] ?? k).join(" · ") || (r.etape === "NC" ? "aucune source" : r.montant_estime === null ? "montant non calculé" : "—")}</td>
                      <td style={{ ...td, ...num }}>{K(r.conso_estimee_kwh)}</td><td style={{ ...td, ...num }}>{K(r.grid_conso_kwh)}</td>
                      <td style={{ ...td, ...num }}>{K(r.histo_kwh)}</td><td style={{ ...td, ...num }}>{K(r.theorique_conso_kwh)}</td>
                      <td style={{ ...td, ...num }}>{r.montant_estime === null ? "à saisir" : F(r.montant_estime)}</td>
                      <td style={{ ...td, position: "sticky", right: 0, background: "white", boxShadow: "-6px 0 8px -8px rgba(15,23,42,.35)" }}>
                        {r.decision_gm && <div style={{ fontSize: 12, marginBottom: 4 }}><b>{DECISION[r.decision_gm]}</b>{r.decision_gm === "AJUSTE" && ` : ${F(r.montant_valide)}`}
                          <div style={{ color: "#64748b" }}>{r.decision_auteur_nom} · {quand(r.decision_date)}{r.decision_commentaire && ` · ${r.decision_commentaire}`}</div></div>}
                        {enRevue ? <button style={bouton()} onClick={() => setSite(r)}>{r.decision_gm ? "Modifier" : r.montant_estime === null ? "Saisir le montant" : "Décider"}</button> : !r.decision_gm && "—"}
                      </td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 10, fontSize: 12.5, color: "#475569" }}>
              <span>{nf0.format(sq.data.count)} sites · page {page} / {pages}</span>
              <span style={{ display: "flex", gap: 8 }}>
                <button style={bouton(false, page <= 1)} disabled={page <= 1} onClick={() => setPage(page - 1)}>Précédent</button>
                <button style={bouton(false, page >= pages)} disabled={page >= pages} onClick={() => setPage(page + 1)}>Suivant</button>
              </span>
            </div>
          </>}
      </section>

      {/* Suivi + journal */}
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        <section style={{ ...carte, flex: "1 1 420px" }}>
          <Titre aide="Une ligne se complète à l'arrivée des factures certifiées du mois.">Suivi mois par mois</Titre>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr>{["Mois", "Indice", "Sites certifiés", "À ±10 %", "Biais kWh", "Provision"].map((h) => <th key={h} scope="col" style={th}>{h}</th>)}</tr></thead>
            <tbody>{f.suivi.map((s) => (
              <tr key={s.mois}><td style={{ ...td, fontWeight: 700 }}>{s.mois}</td><td style={td}>{vide(s.indice) ? nd : nf0.format(s.indice)}</td>
                <td style={td}>{s.sites_factures || "attendus"}</td><td style={td}>{P(s.part_10pct)}</td><td style={td}>{P(s.biais, true)}</td><td style={td}>{STATUT[s.statut_provision] ?? s.statut_provision}</td></tr>
            ))}</tbody>
          </table>
        </section>
        <section style={{ ...carte, flex: "1 1 300px" }}>
          <Titre>Historique du lot</Titre>
          {v.journal.length ? v.journal.map((j) => (
            <div key={j.id} style={{ fontSize: 12.5, padding: "6px 0", borderBottom: "1px solid rgba(30,58,138,.06)" }}><b>{JOURNAL[j.action] ?? j.action}</b> · {j.auteur || nd} · {quand(j.date)}{j.commentaire && <div style={{ color: "#64748b" }}>{j.commentaire}</div>}</div>
          )) : <div style={{ fontSize: 12.5, color: "#64748b" }}>Aucune action pour l'instant.</div>}
        </section>
      </div>

      <details style={{ ...carte, fontSize: 12.5, color: "#334155" }}>
        <summary style={{ fontWeight: 700, cursor: "pointer" }}>Comment le score d'un site est calculé</summary>
        <p>Base selon l'étape : {Object.entries(f.bareme.FIAB_BASE_ETAPES).map(([k, p]) => `${k === "TARGET" ? "cible" : k} = ${p}`).join(" · ")}.</p>
        <p>Bonus et malus : {Object.entries(f.bareme.FIAB_AJUSTEMENTS).map(([k, p]) => `${f.libelles[k] ?? k} ${p > 0 ? "+" : "−"}${Math.abs(p)}`).join(" · ")}.</p>
        <p>Classes : A ≥ {f.bareme.FIAB_CLASSES.A} · B ≥ {f.bareme.FIAB_CLASSES.B} · C ≥ {f.bareme.FIAB_CLASSES.C} · D en dessous.</p>
      </details>

      {site && <DialogueDecision site={site} fermer={() => setSite(null)} apres={rafraichir} />}
      {demande && <DialogueLot demande={demande} fermer={() => setDemande(null)} apres={rafraichir} />}
      {absents && <DialogueAbsents id={batch.id} fermer={() => setAbsents(false)} />}
    </div>
  );
}
