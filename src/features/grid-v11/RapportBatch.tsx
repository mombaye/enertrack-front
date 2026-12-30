// src/features/grid-v11/RapportBatch.tsx
// Rapport du batch (note Energy Desk du 22/12/2026) : complétude A1, HISTO_OUTLIER A2, S brut A3, K_CAP A4.
// Affiché en tête de l'onglet « Coefficients K · S · F » de l'écran Estimation. Un batch antérieur n'a pas de rapport.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { validerS, type EstimationBatch, type RapportBatch as Rapport } from "@/features/estimation/api";
import { card, Info, Kpi, td, th } from "./ui";

export const MOTIFS: Record<string, string> = {
  AUCUNE_SOURCE: "Aucune source (mesure, historique, load, cible)",
  CONTRAT_ABSENT: "Contrat SENELEC absent du référentiel",
  FACTURE_ABSENTE: "Aucune facture de référence (tarif)",
  TARIF_INCONNU: "Tarif non reconnu",
  MONTANT_ERREUR: "Montant non calculable",
  AUTRE: "Autre",
};
const PERIMETRES: Record<string, string> = {
  IN_SCOPE: "Périmètre déclaré", FACTURE_6M: "Facture SENELEC < 6 mois", LOT_M1: "Présent dans le lot du mois précédent", PROVISION_GM: "Provision Grid Manager M−1",
};
const INDICATEURS: [string, string][] = [
  ["HISTO_OUTLIER", "Historique aberrant (> 3 × R, alerte)"],
  ["FACTURE_SUSPECTE", "Facture suspecte écartée (> 5 × médiane)"],
  ["K_CAP", "K brut > 1,25 : mesure non utilisée"],
  ["K_SITE_INSTABLE", "K site instable : K réseau"],
  ["THEORETICAL", "Étape 4 (conso théorique)"],
  ["F_DEFAULT", "F par défaut (1,00)"],
  ["METER_UNDER", "Compteur FMS qui sous-mesure (C27)"],
  ["METER_UNDER_PERSISTENT", "Sous-mesure persistante (C27)"],
];

export default function RapportBatch({ batch: b }: { batch: EstimationBatch }) {
  const qc = useQueryClient();
  const [erreur, setErreur] = useState<string | null>(null);
  const valider = useMutation({
    mutationFn: () => validerS(b.id),
    onSuccess: () => {
      setErreur(null);
      qc.invalidateQueries({ queryKey: ["estimation-batches"] });
      qc.invalidateQueries({ queryKey: ["estimation-batch-status", b.id] });
    },
    onError: (e: unknown) => setErreur((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      ?? "Validation impossible."),
  });
  const r = (b.rapport && typeof b.rapport === "object" ? b.rapport : null) as Rapport | null;
  if (!r || r.attendus == null) {
    return <div style={card}><div style={{ fontWeight: 800, marginBottom: 4 }}>Rapport du batch</div>
      <Info>Pas de rapport pour ce lot (calculé avant les corrections du 22/12/2026). Relancez le mois pour l'obtenir.</Info></div>;
  }
  const motifs = Object.entries(r.nc_par_motif ?? {});
  const perim = Object.entries(r.par_perimetre ?? {});
  const s = r.s;
  const sAValider = !!b.s_hors_bornes && !b.s_valide_le;
  return (
    <div style={{ ...card, display: "grid", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
        <div style={{ fontWeight: 800 }}>Rapport du batch {b.label}</div>
        <span style={{ fontSize: 11.5, color: "#64748b" }}>{b.lance_auto ? "lancé automatiquement le 2 du mois" : "lancé depuis la page"}</span>
      </div>

      {sAValider && (
        <div role="alert" style={{ border: "1px solid #fbbf24", background: "#fffbeb", borderRadius: 10, padding: "10px 12px", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 320px", fontSize: 12.5 }}>
            <strong>Coefficient S hors bornes</strong> : S brut {s?.brut ?? "n.d."} sur {s?.nb_sites ?? "n.d."} sites ({s?.periode || "période n.d."}),
            écrêté à {b.s_saison ?? "n.d."}. À valider par l'Energy Desk avant d'utiliser ce batch.
          </div>
          <button type="button" disabled={valider.isPending} onClick={() => valider.mutate()}
            style={{ padding: "8px 14px", borderRadius: 8, border: "none", background: "#1e3a8a", color: "#fff", fontWeight: 700, fontSize: 12.5, cursor: "pointer" }}>
            {valider.isPending ? "Validation…" : "Valider le coefficient S"}
          </button>
          {erreur && <div style={{ flexBasis: "100%", fontSize: 12, color: "#dc2626" }}>{erreur}</div>}
        </div>
      )}
      {b.s_hors_bornes && b.s_valide_le && (
        <div style={{ fontSize: 12, color: "#15803d" }}>
          S brut {s?.brut} hors bornes validé le {new Date(b.s_valide_le).toLocaleDateString("fr-FR")}{b.s_valide_par_nom ? ` par ${b.s_valide_par_nom}` : ""}.
        </div>
      )}

      <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
        <Kpi label="Sites attendus" value={r.attendus ?? "n.d."} />
        <Kpi label="Estimés (kWh + montant)" value={r.estimes ?? "n.d."} color="#15803d" />
        <Kpi label="Non estimés" value={r.non_estimes ?? "n.d."} color={(r.non_estimes ?? 0) > 0 ? "#dc2626" : "#0f172a"} />
        <Kpi label="Hors périmètre" value={r.hors_scope ?? "n.d."} />
        <Kpi label={`Provision GM ${r.provision_gm_mois ?? ""} absents`} value={r.provision_gm_nb ? (r.provision_gm_absents_sans_motif ?? "n.d.") : "n.d."}
          color={(r.provision_gm_absents_sans_motif ?? 0) > 0 ? "#dc2626" : "#0f172a"} />
      </div>
      {!r.provision_gm_nb && (
        <div style={{ fontSize: 11.5, color: "#64748b" }}>Provision du Grid Manager de {r.provision_gm_mois ?? "M−1"} non importée : le contrôle des sites absents n'est pas fait.</div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 14 }}>
        <table style={{ width: "100%", borderCollapse: "collapse", alignSelf: "start" }}>
          <thead><tr style={{ background: "#f8faff" }}><th style={th}>Non estimés par motif</th><th style={{ ...th, textAlign: "right" }}>Sites</th></tr></thead>
          <tbody>
            {motifs.length === 0 ? <tr><td style={td} colSpan={2}>Aucun</td></tr> : motifs.map(([k, n]) => (
              <tr key={k}><td style={td}>{MOTIFS[k] ?? k}</td><td style={{ ...td, textAlign: "right", fontWeight: 700 }}>{n}</td></tr>
            ))}
          </tbody>
        </table>
        <table style={{ width: "100%", borderCollapse: "collapse", alignSelf: "start" }}>
          <thead><tr style={{ background: "#f8faff" }}><th style={th}>Indicateurs</th><th style={{ ...th, textAlign: "right" }}>Sites</th></tr></thead>
          <tbody>
            {INDICATEURS.map(([k, lib]) => (
              <tr key={k}><td style={td}>{lib}</td><td style={{ ...td, textAlign: "right", fontWeight: 700 }}>{r.indicateurs?.[k] ?? "n.d."}</td></tr>
            ))}
          </tbody>
        </table>
        <table style={{ width: "100%", borderCollapse: "collapse", alignSelf: "start" }}>
          <thead><tr style={{ background: "#f8faff" }}><th style={th}>Origine des sites estimés</th><th style={{ ...th, textAlign: "right" }}>Sites</th></tr></thead>
          <tbody>
            {perim.map(([k, n]) => (
              <tr key={k}><td style={td}>{PERIMETRES[k] ?? k}</td><td style={{ ...td, textAlign: "right", fontWeight: 700 }}>{n}</td></tr>
            ))}
            <tr><td style={td}>Sites de la provision GM inconnus du référentiel</td><td style={{ ...td, textAlign: "right", fontWeight: 700 }}>{r.sites_inconnus_provision_gm?.length ?? "n.d."}</td></tr>
            <tr><td style={td}>Hors périmètre mais facturés ou provisionnés</td><td style={{ ...td, textAlign: "right", fontWeight: 700 }}>{r.hors_scope_avec_facture_ou_provision?.length ?? "n.d."}</td></tr>
          </tbody>
        </table>
      </div>
      <div style={{ fontSize: 11.5, color: "#64748b" }}>Indice de fiabilité du batch (A7) : n.d., à venir avec l'onglet Fiabilité.</div>
    </div>
  );
}
