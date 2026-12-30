// src/components/SyncFreshnessBanner.tsx
// Fraîcheur des synchronisations automatiques (Snowflake, ENOC) — GET /core/sync-freshness/.
// Une ligne discrète quand tout est à jour ; le détail s'ouvre seul dès qu'une synchro est en retard.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/services/api";

export type SyncEtat = "A_JOUR" | "EN_RETARD" | "JAMAIS";
export type SyncSource = {
  cle: string; libelle: string; planification: string; etat: SyncEtat;
  dernier_succes: string | null; age_minutes: number | null; age_max_minutes: number;
  derniere_execution: { statut: string; debut: string; fin: string | null; erreur: string | null } | null;
  /** Source lue à la dernière synchro terminée ; `erreur_source` : pourquoi elle ne l'a pas été. */
  connecte?: boolean; erreur_source?: string | null;
};
export type SyncFreshness = { genere_le: string; tout_a_jour: boolean; nb_en_alerte: number; sources: SyncSource[] };

const ETAT: Record<SyncEtat, { label: string; color: string; bg: string }> = {
  A_JOUR: { label: "À jour", color: "#047857", bg: "#ecfdf5" },
  EN_RETARD: { label: "En retard", color: "#b91c1c", bg: "#fef2f2" },
  JAMAIS: { label: "Jamais synchronisé", color: "#b45309", bg: "#fffbeb" },
};

/** Âge lisible ; « — » si aucune synchronisation réussie (jamais « 0 min »). */
export function ageLabel(min: number | null): string {
  if (min == null) return "—";
  if (min < 60) return `il y a ${min} min`;
  if (min < 48 * 60) return `il y a ${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`;
  return `il y a ${Math.floor(min / 1440)} j`;
}

export function useSyncFreshness() {
  return useQuery({
    queryKey: ["sync-freshness"],
    queryFn: async () => (await api.get<SyncFreshness>("/core/sync-freshness/")).data,
    refetchInterval: (query) => (query.state.status === "error" ? false : 5 * 60_000),
    staleTime: 60_000,
  });
}

export default function SyncFreshnessBanner() {
  const q = useSyncFreshness();
  const [ouvert, setOuvert] = useState<boolean | null>(null);
  const box = { borderRadius: 12, padding: "10px 14px", fontSize: 12.5, border: "1px solid rgba(0,60,113,.10)", background: "#fff" } as const;

  if (q.isLoading) return <div style={{ ...box, color: "#94a3b8" }}>Fraîcheur des données : vérification…</div>;
  if (q.isError || !q.data) {
    return <div role="alert" style={{ ...box, color: "#b45309", background: "#fffbeb" }}>Fraîcheur des données : état indisponible (le serveur n'a pas répondu).</div>;
  }
  const d = q.data;
  const detail = ouvert ?? !d.tout_a_jour;
  return (
    <section aria-label="Fraîcheur des données" style={{ ...box, background: d.tout_a_jour ? "#fff" : "#fef2f2", borderColor: d.tout_a_jour ? box.border : "#fecaca" }}>
      <button type="button" onClick={() => setOuvert(!detail)} aria-expanded={detail}
        style={{ all: "unset", cursor: "pointer", display: "flex", alignItems: "center", gap: 8, width: "100%", fontWeight: 700, color: d.tout_a_jour ? "#047857" : "#b91c1c" }}>
        <span aria-hidden style={{ width: 8, height: 8, borderRadius: 99, background: d.tout_a_jour ? "#10b981" : "#ef4444" }} />
        {d.tout_a_jour
          ? `Données à jour : ${d.sources.length} synchronisations automatiques dans les délais`
          : `${d.nb_en_alerte} synchronisation${d.nb_en_alerte > 1 ? "s" : ""} sur ${d.sources.length} hors délai : les chiffres concernés peuvent être périmés`}
        <span style={{ marginLeft: "auto", fontWeight: 600, color: "#64748b" }}>{detail ? "Masquer" : "Détail"}</span>
      </button>
      {detail && (
        <div style={{ overflowX: "auto", marginTop: 8 }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>{["Synchronisation", "État", "Dernier succès", "Planification", "Dernière exécution"].map((h) => (
                <th key={h} style={{ textAlign: "left", padding: "6px 10px", fontSize: 10.5, color: "#64748b", textTransform: "uppercase", letterSpacing: ".05em" }}>{h}</th>
              ))}</tr>
            </thead>
            <tbody>
              {d.sources.map((s) => (
                <tr key={s.cle} style={{ borderTop: "1px solid rgba(0,60,113,.06)" }}>
                  <td style={{ padding: "6px 10px", fontWeight: 600 }}>{s.libelle}</td>
                  <td style={{ padding: "6px 10px" }}>
                    <span style={{ padding: "2px 8px", borderRadius: 99, fontSize: 11, fontWeight: 700, color: ETAT[s.etat].color, background: ETAT[s.etat].bg, whiteSpace: "nowrap" }}>{ETAT[s.etat].label}</span>
                  </td>
                  <td style={{ padding: "6px 10px", whiteSpace: "nowrap" }} title={s.dernier_succes ?? undefined}>
                    {ageLabel(s.age_minutes)} <span style={{ color: "#94a3b8" }}>(max. {s.age_max_minutes} min)</span>
                  </td>
                  <td style={{ padding: "6px 10px", color: "#475569", whiteSpace: "nowrap" }}>{s.planification}</td>
                  <td style={{ padding: "6px 10px", color: "#475569" }}>
                    {s.derniere_execution ? `${s.derniere_execution.statut}${s.derniere_execution.erreur ? ` — ${s.derniere_execution.erreur}` : ""}` : "aucune"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
