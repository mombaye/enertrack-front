// Lot R6 (addendum PO-1 § 6, 17/12/2026) : « Sources & synchronisation » repris de la maquette du PO, dans Carburant →
// Configuration (à côté des fichiers dont il parle, pas de nouvel écran). Pour chaque source : mode, fréquence, dernière mise à
// jour, statut et alerte au-delà de 7 jours ; journal des imports (lignes rejetées, sites inconnus) ; closings manquants et
// couverture des relevés ENOC (le closing reste la référence des stocks de clôture tant qu'elle est < 95 %). Lecture seule.
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, DatabaseZap } from "lucide-react";
import { getSourcesFuel } from "@/services/fuelTracking";
import { Card, SheetTitle, Skeleton } from "../ui";
import { FT } from "../theme";

const STATUT = { A_JOUR: "À jour", EN_RETARD: "En retard", JAMAIS: "Jamais reçu" } as const;
const dt = (v: string | null) => (v ? new Date(v).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : "—");
const moisLib = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
const th = { padding: "6px 8px", textAlign: "left" as const, fontSize: 10.5, fontWeight: 800, color: FT.textSub, textTransform: "uppercase" as const, background: FT.cardAlt };
const td = { padding: "6px 8px", borderTop: `1px solid ${FT.border}`, fontSize: 12.5, verticalAlign: "top" as const };

export function SourcesFuelPanel() {
  const q = useQuery({ queryKey: ["sources-fuel"], queryFn: getSourcesFuel, refetchInterval: 5 * 60_000 });
  const d = q.data;
  const cov = d?.closing.couverture_enoc;
  return (
    <Card padded={false} style={{ padding: 18 }}>
      <SheetTitle icon={<DatabaseZap size={17} />} title="Sources & synchronisation"
        subtitle={`Mode, fréquence et dernière mise à jour de chaque source ; alerte au-delà de ${d?.alerte_jours ?? 7} jours sans mise à jour.`} />
      {q.isLoading && <Skeleton h={220} />}
      {q.isError && <div role="alert" style={{ color: FT.red, fontSize: 13 }}>Sources indisponibles.</div>}
      {d && cov && (
        <div style={{ display: "grid", gap: 14, marginTop: 10 }}>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <div role="status" style={{ flex: "1 1 320px", padding: 10, borderRadius: 10, fontSize: 12.5, background: d.closing.manquants.length ? FT.orangeL : FT.greenL }}>
              <b>Clôtures attendues :</b>{" "}
              {Object.entries(d.closing.mois).map(([m, f]) => <span key={m} style={{ marginRight: 10 }}>{moisLib(m)} {d.closing.enertrack?.[m] ? `— ${d.closing.enertrack[m].libelle}` : f ? "✓" : "— à importer"}</span>)}
            </div>
            <div style={{ flex: "1 1 320px", padding: 10, borderRadius: 10, fontSize: 12.5, background: FT.cardAlt }}>
              <b>Couverture ENOC</b> (relevé de moins de {cov.releve_max_j} j) : {cov.pct == null ? "n.d." : `${cov.pct.toLocaleString("fr-FR")} %`} —
              {" "}{cov.sites_releve_enoc_recent.toLocaleString("fr-FR")} / {cov.sites_avec_ge.toLocaleString("fr-FR")} sites avec GE. Seuil {cov.seuil_pct} % :{" "}
              <b>{cov.closing_reference ? "le closing reste la référence des stocks de clôture" : "ENOC peut devenir la référence des stocks de clôture"}</b>.
            </div>
          </div>
          <div style={{ overflowX: "auto", border: `1px solid ${FT.border}`, borderRadius: 10 }}>
            <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 760 }}>
              <thead><tr><th style={th}>Source</th><th style={th}>Mode</th><th style={th}>Fréquence</th><th style={th}>Dernière mise à jour</th><th style={th}>Statut</th></tr></thead>
              <tbody>{d.sources.map((s) => (
                <tr key={s.cle}>
                  <td style={td}><b>{s.libelle}</b>{s.detail && <div style={{ fontSize: 11, color: FT.textSub }}>{s.detail}</div>}</td>
                  <td style={td}>{s.mode}</td>
                  <td style={td}>{s.frequence}</td>
                  <td style={td}>{dt(s.derniere_mise_a_jour)}{s.age_jours != null && <span style={{ color: FT.textSub }}> · il y a {s.age_jours.toLocaleString("fr-FR")} j</span>}</td>
                  <td style={{ ...td, color: s.alerte ? FT.orange : FT.green, fontWeight: 700 }}>
                    {s.alerte ? <AlertTriangle size={13} aria-hidden /> : <CheckCircle2 size={13} aria-hidden />} {STATUT[s.statut]}
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <details>
            <summary style={{ cursor: "pointer", fontSize: 13, fontWeight: 800 }}>Journal des imports ({d.journal.length} derniers)</summary>
            <div style={{ overflowX: "auto", border: `1px solid ${FT.border}`, borderRadius: 10, marginTop: 8 }}>
              <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 900 }}>
                <thead><tr>{["Reçu le", "Type", "Fichier", "Statut", "Lignes", "Rejetées", "Sites inconnus"].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
                <tbody>{d.journal.map((j) => (
                  <tr key={j.id ?? `${j.type_libelle}-${j.fichier}`}>
                    <td style={td}>{dt(j.recu_le)}{j.par && <div style={{ fontSize: 11, color: FT.textSub }}>{j.par}</div>}</td>
                    <td style={td}>{j.type_libelle}</td>
                    <td style={td}>{j.fichier}</td>
                    <td style={td} title={j.message ?? undefined}>{j.statut_libelle}</td>
                    <td style={{ ...td, textAlign: "right" }}>{j.lignes.toLocaleString("fr-FR")}</td>
                    <td style={{ ...td, textAlign: "right", color: j.rejetees ? FT.red : undefined }}>{j.rejetees.toLocaleString("fr-FR")}</td>
                    <td style={{ ...td, textAlign: "right", color: j.sites_inconnus ? FT.orange : undefined }}>{j.sites_inconnus.toLocaleString("fr-FR")}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </details>
        </div>
      )}
    </Card>
  );
}
