// src/features/estimation/ComparaisonFactureBloc.tsx
//
// Deux comparaisons face aux factures certifiées du mois (ramenées au mois) :
// la provision EnerTrack et le fichier estimé importé. Données : /estimation/batches/{id}/controle/
// (champ comparaison_facture). Aucun chiffre recalculé ici.

import type { ComparaisonFacture, ComparaisonMontants, ControleIndicateurs } from "@/features/estimation/api";

const nf0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const pct = (v: number | null | undefined, signe = false) =>
  v == null ? "—" : `${signe && v > 0 ? "+" : ""}${(v * 100).toFixed(1).replace(".", ",")} %`;
const f = (v: number | null | undefined) => (v == null ? "—" : `${nf0.format(Math.round(v))} F`);

function Carte({ titre, k, m, couleur, seuil }: { titre: string; k: ControleIndicateurs; m: ComparaisonMontants; couleur: string; seuil: number }) {
  return (
    <div style={{ flex: "1 1 260px", border: "1px solid rgba(30,58,138,.10)", borderRadius: 12, padding: "12px 14px", background: "white" }}>
      <div style={{ fontSize: 11, fontWeight: 800, color: "#64748b", textTransform: "uppercase", letterSpacing: ".06em" }}>{titre}</div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 4 }}>
        <span style={{ fontSize: 26, fontWeight: 900, color: couleur }}>{pct(k.part_5pct)}</span>
        <span style={{ fontSize: 12, color: "#64748b" }}>des sites à ±{Math.round(seuil * 100)} % de la facture</span>
      </div>
      <div style={{ fontSize: 12, color: "#334155", marginTop: 6, lineHeight: 1.7 }}>
        À ±10 % : <b>{pct(k.part_10pct)}</b> · biais conso <b>{pct(k.biais, true)}</b> · écart médian <b>{pct(k.ecart_median)}</b>
        <br />Montant HTVA {f(m.estime_htva)} face au facturé {f(m.certifie_htva)} : <b>{pct(m.ecart, true)}</b>
        <span style={{ color: "#94a3b8" }}> ({m.nb_sites} sites avec montant)</span>
      </div>
    </div>
  );
}

export default function ComparaisonFactureBloc({ data, isLoading }: { data: ComparaisonFacture | null | undefined; isLoading: boolean }) {
  const cadre: React.CSSProperties = { margin: "14px 18px 0", padding: "12px 14px", borderRadius: 12, background: "#f8faff", border: "1px solid rgba(30,58,138,.08)" };
  if (isLoading) return <div style={{ ...cadre, fontSize: 12, color: "#94a3b8" }}>Comparaison à la facture : chargement…</div>;
  if (!data) return null;
  if (!data.fichier_importe)
    return <div style={{ ...cadre, fontSize: 12, color: "#64748b" }}>Comparaison à la facture : aucun fichier estimé importé pour ce mois.</div>;
  const c = data.sites_communs!, s = data.par_source!, seuil = data.seuil_correspondance ?? 0.05;
  if (!c.enertrack.nb_sites)
    return <div style={{ ...cadre, fontSize: 12, color: "#64748b" }}>Comparaison à la facture : aucun site n'a à la fois une facture certifiée, une estimation EnerTrack et une estimation du fichier pour ce mois.</div>;
  return (
    <div style={cadre}>
      <div style={{ fontSize: 13, fontWeight: 800, color: "#0f172a" }}>Comparaison à la facture réelle (certifiée)</div>
      <div style={{ fontSize: 11.5, color: "#64748b", margin: "2px 0 10px" }}>
        Sur les <b>{c.enertrack.nb_sites}</b> sites qui ont une facture certifiée du mois, une estimation EnerTrack et une estimation du fichier (même périmètre pour les deux).
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <Carte titre="EnerTrack face à la facture" k={c.enertrack} m={c.montants.enertrack} couleur="#7c3aed" seuil={seuil} />
        <Carte titre="Fichier estimé face à la facture" k={c.externe} m={c.montants.externe} couleur="#0891b2" seuil={seuil} />
      </div>
      <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 8 }}>
        Sur tous les sites facturés de chaque source : EnerTrack {pct(s.enertrack.part_5pct)} à ±{Math.round(seuil * 100)} % ({s.enertrack.nb_sites} sites) ·
        fichier {pct(s.externe.part_5pct)} ({s.externe.nb_sites} sites). Factures du mois = milieu de période dans le mois, ramenées à {""}
        la durée du mois ; les factures non encore certifiées ne sont pas comptées.
      </div>
    </div>
  );
}
