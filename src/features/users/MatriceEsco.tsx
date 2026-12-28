// Matrice des droits ESCO (maquette « Utilisateurs & rôles », reprise telle quelle le 23/12/2026) — API GET /esco/roles/.
// Sert à attribuer les tickets et les alertes mail ; les accès aux écrans restent ceux d'aujourd'hui (affiché tel quel).
import { useQuery } from "@tanstack/react-query";
import { api } from "@/services/api";
import { FT } from "@/features/fuel-tracking/theme";
import { KpiRow, Panel, StateBox, td, th } from "@/features/pilotage-grid/PgUi";

type Niveau = "LECTURE" | "EDITION" | "VALIDATION" | null;
export interface MatriceRoles {
  modules: { cle: string; libelle: string }[];
  roles: { cle: string; libelle: string; droits: Record<string, Niveau>; nb_utilisateurs: number }[];
  actifs_30j?: number | null; validations_mois?: number;
  nb_actifs: number; nb_sans_role: number; applique_aux_ecrans: boolean; note: string;
}

export const ROLES_ESCO: { val: string; label: string }[] = [
  { val: "", label: "Aucun" }, { val: "DIRECTION", label: "Direction" }, { val: "CERTIFICATION", label: "Certification" },
  { val: "NRJ_DESK", label: "NRJ Desk" }, { val: "GRID_MANAGER", label: "Grid Manager" }, { val: "OM", label: "O&M" },
  { val: "CARBURANT", label: "Carburant" }, { val: "ADMIN", label: "Admin plateforme" },
];

const NIV: Record<string, [string, string, string]> = {
  LECTURE: ["Lecture", FT.textMid, FT.slateL], EDITION: ["Édition", FT.cyan, FT.cyanL], VALIDATION: ["Validation", FT.green, FT.greenL],
};

export default function MatriceEsco() {
  const q = useQuery({ queryKey: ["esco", "roles"], queryFn: () => api.get<MatriceRoles>("/esco/roles/").then((r) => r.data) });
  if (q.isLoading) return <StateBox kind="loading">Chargement de la matrice des rôles…</StateBox>;
  if (q.isError || !q.data) return <StateBox kind="error">Matrice des rôles ESCO indisponible.</StateBox>;
  const d = q.data;
  return (
    <div style={{ display: "grid", gap: 14 }}>
    <KpiRow items={[
      ["Utilisateurs actifs", d.actifs_30j == null ? "n.d." : String(d.actifs_30j), d.actifs_30j == null ? "connexions suivies à partir de cette version" : `connectés sur 30 jours, sur ${d.nb_actifs} comptes`],
      ["Sans rôle ESCO", String(d.nb_sans_role), "accès selon le rôle EnerTrack, inchangé"],
      ["Validations tracées ce mois", d.validations_mois == null ? "n.d." : String(d.validations_mois), "tickets clos et décisions de certification"],
    ]} />
    <Panel title="Matrice des droits ESCO" note={`Lecture · Édition · Validation (bon à payer, commande, clôture de ticket). ${d.note} ${d.nb_sans_role} compte(s) actif(s) sans rôle ESCO sur ${d.nb_actifs}.`}>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: 0, minWidth: 760 }}>
          <thead><tr>
            <th scope="col" style={th}>Rôle</th>
            {d.modules.map((m) => <th key={m.cle} scope="col" style={th}>{m.libelle}</th>)}
            <th scope="col" style={{ ...th, textAlign: "right" }}>Comptes</th>
          </tr></thead>
          <tbody>
            {d.roles.map((r) => (
              <tr key={r.cle}>
                <th scope="row" style={{ ...td, fontWeight: 700, textAlign: "left" }}>{r.libelle}</th>
                {d.modules.map((m) => {
                  const n = r.droits[m.cle];
                  if (!n) return <td key={m.cle} style={{ ...td, color: FT.textSub }}>—</td>;
                  const [lib, fg, bg] = NIV[n];
                  return <td key={m.cle} style={td}><span style={{ padding: "3px 9px", borderRadius: 999, fontSize: 11.5, fontWeight: 700, color: fg, background: bg }}>{lib}</span></td>;
                })}
                <td style={{ ...td, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{r.nb_utilisateurs}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
    </div>
  );
}
