// Sources & synchronisation (maquette ESCO, écran ADMIN ; retours CG du 23/12/2026) — API GET /esco/sources/ (lecture seule).
// Chaque source : mode, fréquence, dernière mise à jour, statut ; puis le journal des imports. Rien n'est relancé ici.
// Une source sans trace s'affiche « Jamais reçue », jamais « À jour ».
import type { CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { api } from "@/services/api";
import { FT } from "@/features/fuel-tracking/theme";
import { GLOBAL_STYLES } from "@/features/fuel-tracking/ui";
import { KpiRow, Panel, StateBox, td, tdn, th, thn } from "@/features/pilotage-grid/PgUi";

export type Etat = "A_JOUR" | "EN_RETARD" | "JAMAIS";

export interface SourceLigne {
  cle: string; libelle: string; mode: string; frequence: string | null; etat: Etat;
  derniere_date: string | null; age_jours: number | null; periode: string | null; detail: string | null; en_echec: boolean;
}
export interface ImportLigne {
  date: string | null; source: string; fichier: string | null; statut: string; statut_libelle: string;
  lignes_acceptees: number | null; lignes_rejetees: number | null; detail: string | null; par: string | null;
}
export interface PageSources {
  sources: SourceLigne[]; nb_a_jour: number; nb_en_retard: number; nb_bloquees: number; nb_jamais: number;
  dernier_import_carburant: ImportLigne | null; journal: ImportLigne[];
}

export const getSources = () => api.get<PageSources>("/esco/sources/").then((r) => r.data);

/** Statut affiché : « Bloquée » si la dernière exécution a échoué et la source n'est pas à jour. */
export function statutSource(s: SourceLigne): { libelle: string; fg: string; bg: string } {
  if (s.etat === "A_JOUR") return { libelle: "À jour", fg: FT.green, bg: FT.greenL };
  if (s.en_echec) return { libelle: "Bloquée", fg: FT.red, bg: FT.redL };
  if (s.etat === "EN_RETARD") return { libelle: "En retard", fg: FT.orange, bg: FT.orangeL };
  return { libelle: "Jamais reçue", fg: FT.slate, bg: FT.slateL };
}

const STATUT_IMPORT: Record<string, Etat | "KO"> = {
  SUCCESS: "A_JOUR", ACCEPTED: "A_JOUR", DONE: "A_JOUR", ACTIF: "A_JOUR",
  FAILURE: "KO", FAILED: "KO", REJECTED: "KO",
};

const fmtDate = (d: string | null) => (d ? new Date(d).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");
const fmtNb = (n: number | null) => (n === null ? "—" : n.toLocaleString("fr-FR"));
const pastille = (fg: string, bg: string): CSSProperties => ({ display: "inline-block", padding: "3px 9px", borderRadius: 999, fontSize: 11.5, fontWeight: 700, color: fg, background: bg });

export default function SourcesPage() {
  const q = useQuery({ queryKey: ["esco", "sources"], queryFn: getSources, refetchInterval: 5 * 60_000 });
  const d = q.data;

  return (
    <div className="fuelbook" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <style>{GLOBAL_STYLES}</style>
      <div style={{ background: FT.headerGrad, color: FT.textOnDark, borderRadius: FT.radius, padding: "16px 20px", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 320px", minWidth: 0 }}>
          <h1 style={{ margin: 0, fontSize: 19, fontWeight: 800, letterSpacing: "-.01em", color: "#fff" }}>ESCO SN · Sources & synchronisation</h1>
          <div style={{ fontSize: 12.5, color: FT.textOnDarkSub, marginTop: 4 }}>
            Chaque source, sa fréquence et sa dernière mise à jour · lecture seule, rien n'est relancé depuis cette page
          </div>
        </div>
        <button type="button" onClick={() => q.refetch()} disabled={q.isFetching}
          style={{ display: "inline-flex", alignItems: "center", gap: 7, height: 34, padding: "0 13px", borderRadius: 9, border: "1px solid rgba(255,255,255,.45)", background: "transparent", color: "#fff", fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>
          <RefreshCw size={15} aria-hidden /> {q.isFetching ? "Actualisation…" : "Actualiser"}
        </button>
      </div>

      {q.isLoading && <StateBox kind="loading">Chargement des sources…</StateBox>}
      {q.isError && <StateBox kind="error">Impossible de charger l'état des sources. Réessayez avec « Actualiser ».</StateBox>}

      {d && (
        <>
          <KpiRow items={[
            ["Sources à jour", `${d.nb_a_jour} / ${d.sources.length}`, "Dans le délai attendu de chaque source"],
            ["En retard", String(d.nb_en_retard), "Dernière mise à jour trop ancienne"],
            ["Bloquées", String(d.nb_bloquees), "Dernière exécution en échec"],
            ["Jamais reçues", String(d.nb_jamais), "Aucune trace en base"],
            ["Lignes rejetées", d.dernier_import_carburant ? fmtNb(d.dernier_import_carburant.lignes_rejetees) : "n.d.",
              d.dernier_import_carburant ? `Dernier import carburant · ${d.dernier_import_carburant.fichier ?? "—"}` : "Aucun import carburant en base"],
          ]} />

          <Panel title="Synchronisations" note="Une source sans mise à jour dans son délai passe « En retard » ; les connecteurs automatiques déclenchent déjà une alerte.">
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: 0, minWidth: 860 }}>
                <thead><tr>
                  <th scope="col" style={th}>Source</th><th scope="col" style={th}>Mode</th><th scope="col" style={th}>Fréquence</th>
                  <th scope="col" style={th}>Dernière mise à jour</th><th scope="col" style={thn}>Âge</th><th scope="col" style={th}>Statut</th><th scope="col" style={th}>Détail</th>
                </tr></thead>
                <tbody>
                  {d.sources.map((s) => {
                    const st = statutSource(s);
                    return (
                      <tr key={s.cle}>
                        <td style={{ ...td, fontWeight: 700 }}>{s.libelle}</td>
                        <td style={td}>{s.mode}</td>
                        <td style={td}>{s.frequence ?? "—"}</td>
                        <td style={td}>{fmtDate(s.derniere_date)}{s.periode ? ` · période ${s.periode}` : ""}</td>
                        <td style={tdn}>{s.age_jours === null ? "—" : `${s.age_jours} j`}</td>
                        <td style={td}><span style={pastille(st.fg, st.bg)}>{st.libelle}</span></td>
                        <td style={{ ...td, whiteSpace: "normal", color: FT.textMid, maxWidth: 360 }}>{s.detail ?? "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>

          <Panel title="Journal des imports" note="Derniers fichiers importés et calculs lancés, toutes sources confondues.">
            {d.journal.length === 0 ? <StateBox kind="empty">Aucun import enregistré.</StateBox> : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: 0, minWidth: 900 }}>
                  <thead><tr>
                    <th scope="col" style={th}>Date</th><th scope="col" style={th}>Source</th><th scope="col" style={th}>Fichier</th>
                    <th scope="col" style={th}>Statut</th><th scope="col" style={thn}>Acceptées</th><th scope="col" style={thn}>Rejetées</th>
                    <th scope="col" style={th}>Détail</th><th scope="col" style={th}>Par</th>
                  </tr></thead>
                  <tbody>
                    {d.journal.map((l, i) => {
                      const e = STATUT_IMPORT[l.statut];
                      const [fg, bg] = e === "A_JOUR" ? [FT.green, FT.greenL] : e === "KO" ? [FT.red, FT.redL] : [FT.slate, FT.slateL];
                      return (
                        <tr key={`${l.source}-${l.date}-${i}`}>
                          <td style={td}>{fmtDate(l.date)}</td>
                          <td style={td}>{l.source}</td>
                          <td style={{ ...td, maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis" }} title={l.fichier ?? undefined}>{l.fichier ?? "—"}</td>
                          <td style={td}><span style={pastille(fg, bg)}>{l.statut_libelle}</span></td>
                          <td style={tdn}>{fmtNb(l.lignes_acceptees)}</td>
                          <td style={{ ...tdn, color: l.lignes_rejetees ? FT.red : FT.text }}>{fmtNb(l.lignes_rejetees)}</td>
                          <td style={{ ...td, whiteSpace: "normal", color: FT.textMid, maxWidth: 320 }}>{l.detail ?? "—"}</td>
                          <td style={td}>{l.par ?? "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}
