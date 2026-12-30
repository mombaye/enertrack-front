// src/components/EtatSnowflake.tsx
// Pastille « Snowflake connecté / non connecté » du bandeau « Conso & estimation ».
// Source : dernière synchro de la conso Grid / ACM / solaire (GET /core/sync-freshness/). Le texte brut de l'erreur n'est pas affiché.
import { ageLabel, useSyncFreshness, type SyncSource } from "@/components/SyncFreshnessBanner";

const TONS = {
  ok: { fond: "#D1FAE5", texte: "#065F46", point: "#059669" },
  ko: { fond: "#FEE2E2", texte: "#991B1B", point: "#DC2626" },
  attente: { fond: "rgba(255,255,255,.16)", texte: "#fff", point: "#CBD5E1" },
};

/** `connecte` vient du serveur ; absent (serveur pas encore à jour) : déduit de la dernière exécution. */
export function snowflakeConnecte(s: SyncSource): boolean {
  return s.connecte ?? (s.etat === "A_JOUR" && s.derniere_execution?.statut !== "FAILED");
}

export default function EtatSnowflake() {
  const q = useSyncFreshness();
  const s = q.data?.sources.find((x) => x.cle === "financial_conso");
  const [ton, texte, aide] = q.isLoading ? [TONS.attente, "Snowflake : vérification…", "Lecture de l'état de la connexion."]
    : !s ? [TONS.attente, "Snowflake : état inconnu", "Le serveur n'a pas donné l'état de la connexion."]
    : snowflakeConnecte(s) ? [TONS.ok, "Snowflake connecté", `Dernière synchro réussie ${ageLabel(s.age_minutes)}.`]
    : [TONS.ko, "Snowflake non connecté", s.age_minutes == null ? "Aucune synchro réussie." : `Dernière synchro réussie ${ageLabel(s.age_minutes)} : les chiffres mesurés datent de ce moment.`];
  return (
    <span role="status" title={aide} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 10px", borderRadius: 999, background: ton.fond,
      color: ton.texte, fontSize: 12, fontWeight: 800, whiteSpace: "nowrap", cursor: "help" }}>
      <span aria-hidden style={{ width: 8, height: 8, borderRadius: 999, background: ton.point, flexShrink: 0 }} />{texte}
    </span>
  );
}
