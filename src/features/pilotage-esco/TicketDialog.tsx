// Détail d'un ticket Pilotage ESCO : informations, historique complet (qui / quand / quoi) et actions.
// Droits (contrôlés par l'API) : admin / manager ou responsable du ticket ; « prendre » et « commenter » ouverts à tous
// les rôles de lecture ; la validation d'un gain est réservée à admin / manager ou au rôle ESCO « Validation » du module.
import { MODULE_SOURCE } from "./api";
import { niveauEsco } from "@/auth/droitsEsco";
import { useState, type CSSProperties, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/auth/AuthContext";
import { FT } from "@/features/fuel-tracking/theme";
import { agirTicket, fetchTicket, fetchUtilisateurs } from "./api";

const nf0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const f = (v: number | null | undefined) => (v == null ? "n.d." : `${nf0.format(v)} F`);
const ROLES = [
  ["DIRECTION", "Direction"], ["CERTIFICATION", "Certification"], ["NRJ_DESK", "NRJ Desk"], ["GRID_MANAGER", "Grid Manager"],
  ["OM", "O&M"], ["CARBURANT", "Carburant"], ["ADMIN", "Admin"],
];

export default function TicketDialog({ id, onClose }: { id: number | null; onClose: () => void }) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const q = useQuery({ queryKey: ["esco", "ticket", id], queryFn: () => fetchTicket(id as number), enabled: id != null });
  // Valideur : admin / manager, ou rôle ESCO avec « Validation » sur le module de la source (même règle que l'API).
  const moduleTicket = q.data ? MODULE_SOURCE[q.data.source] : undefined;
  const valideur = user?.role === "admin" || user?.role === "manager" || (!!moduleTicket && niveauEsco(user?.role_esco, moduleTicket) === "VALIDATION");
  const users = useQuery({ queryKey: ["esco", "utilisateurs"], queryFn: fetchUtilisateurs, enabled: id != null && valideur, staleTime: 600_000 });
  const [form, setForm] = useState<Record<string, string>>({});
  const [erreur, setErreur] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: (corps: Record<string, unknown>) => agirTicket(id as number, corps),
    onSuccess: (t) => {
      qc.setQueryData(["esco", "ticket", id], t);
      qc.invalidateQueries({ queryKey: ["esco", "tickets"] });
      qc.invalidateQueries({ queryKey: ["esco", "accueil"] });
      setForm({}); setErreur(null);
    },
    onError: (e: { response?: { data?: { detail?: string } } }) => {
      setErreur(e.response?.data?.detail ?? "Action refusée.");
      // Le ticket a pu changer entre-temps (autre utilisateur, fermeture automatique) : on relit l'état du serveur.
      qc.invalidateQueries({ queryKey: ["esco", "ticket", id] });
      qc.invalidateQueries({ queryKey: ["esco", "tickets"] });
      qc.invalidateQueries({ queryKey: ["esco", "accueil"] });
    },
  });
  const t = q.data;
  const agir = (action: string, extra: Record<string, unknown> = {}) => m.mutate({ action, commentaire: form.commentaire ?? "", ...extra });
  const estResponsable = t?.responsable != null && t.responsable.id === Number(user?.user_id ?? user?.id);
  const peutGerer = valideur || estResponsable;

  return (
    <Dialog open={id != null} onOpenChange={(o) => { if (!o) { onClose(); setForm({}); setErreur(null); } }}>
      <DialogContent className="fuelbook max-h-[90vh] max-w-3xl overflow-y-auto" style={{ padding: 0, borderRadius: FT.radius, border: FT.borderCrisp, background: FT.card }}>
        <div style={{ background: FT.headerGrad, color: FT.textOnDark, padding: "16px 20px", paddingRight: 48 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            {t && <span style={{ fontSize: 11, fontWeight: 800, padding: "2px 9px", borderRadius: 999, background: "rgba(255,255,255,.16)", color: "#fff" }}>{t.reference}</span>}
            {t && <Statut t={t} clair />}
            {t?.reclame && <span style={{ fontSize: 11, fontWeight: 800, padding: "2px 9px", borderRadius: 999, background: FT.orangeL, color: FT.orange }}>Réclamé à Sénélec</span>}
          </div>
          <DialogTitle style={{ margin: "8px 0 0", fontSize: 18, fontWeight: 800, color: "#fff" }}>
            {t ? <>{t.site_code}{t.site_nom ? <span style={{ fontWeight: 600, color: FT.textOnDarkSub }}> · {t.site_nom}</span> : null}</> : "Ticket"}
          </DialogTitle>
          {t && <div style={{ fontSize: 12.5, color: FT.textOnDarkSub, marginTop: 3 }}>{t.source_libelle}{t.periode ? ` · ${t.periode}` : ""}</div>}
        </div>

        <div style={{ padding: "16px 20px 20px", display: "grid", gap: 14, fontSize: 13, color: FT.text }}>
          {q.isLoading && <p style={{ display: "flex", alignItems: "center", gap: 8, color: FT.textMid, margin: 0 }}><Loader2 className="animate-spin" size={16} />Chargement…</p>}
          {q.isError && <p role="alert" style={{ margin: 0, padding: "10px 14px", borderRadius: 10, background: FT.redL, color: FT.red }}>Impossible de charger le ticket.</p>}
          {t && (
            <>
              <p style={{ margin: 0, padding: "12px 14px", borderRadius: 10, background: FT.cardAlt, border: `1px solid ${FT.border}`, borderLeft: `4px solid ${t.en_retard ? FT.red : FT.navy}`, lineHeight: 1.5 }}>{t.probleme}</p>

              <dl style={{ margin: 0, display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))" }}>
                <Info label="FCFA en jeu" sous={t.montant_libelle}><b style={{ fontSize: 20 }}>{f(t.montant_en_jeu)}</b></Info>
                <Info label="Responsable" sous={t.responsable?.nom ?? "non affecté"}>{t.responsable_role_libelle}</Info>
                <Info label="Échéance" sous={t.en_retard ? "dépassée" : undefined} ton={t.en_retard ? FT.red : undefined}>
                  {t.echeance ? new Date(t.echeance).toLocaleDateString("fr-FR") : "—"}
                </Info>
                <Info label="Gain validé" sous={t.cloture_libelle ?? undefined} ton={t.gain_valide != null ? FT.green : FT.textSub}>
                  {t.gain_valide != null ? f(t.gain_valide) : "aucun"}
                </Info>
              </dl>

              <section aria-label="Actions" style={{ display: "grid", gap: 10, padding: "12px 14px", borderRadius: 10, background: FT.slateL, border: `1px solid ${FT.border}` }}>
                <label style={etiquette}>Commentaire (obligatoire pour clore ou rouvrir)
                  <textarea value={form.commentaire ?? ""} onChange={(e) => setForm({ ...form, commentaire: e.target.value })} rows={2} style={{ ...champ, height: "auto", padding: 8, resize: "vertical" }} />
                </label>
                {t.statut !== "CLOS" ? (
                  <div style={ligne}>
                    {!estResponsable && <button type="button" style={bouton("plein")} disabled={m.isPending} onClick={() => agir("prendre")}>Prendre en charge</button>}
                    <button type="button" style={bouton("contour", m.isPending || !form.commentaire)} disabled={m.isPending || !form.commentaire} onClick={() => agir("commenter")}>Commenter</button>
                    {peutGerer && (
                      <>
                        <label style={etiquette}>Échéance
                          <input type="date" value={form.echeance ?? ""} onChange={(e) => setForm({ ...form, echeance: e.target.value })} style={champ} />
                        </label>
                        <button type="button" style={bouton("contour", m.isPending || !form.echeance)} disabled={m.isPending || !form.echeance} onClick={() => agir("echeance", { echeance: form.echeance })}>Changer</button>
                      </>
                    )}
                  </div>
                ) : (
                  <div style={ligne}>
                    <button type="button" style={bouton("contour", m.isPending || !form.commentaire || !peutGerer)} disabled={m.isPending || !form.commentaire || !peutGerer} onClick={() => agir("rouvrir")}>Rouvrir</button>
                  </div>
                )}
                {t.statut !== "CLOS" && peutGerer && !t.source.startsWith("FUEL_") && (
                  <div style={{ ...ligne, paddingTop: 10, borderTop: `1px solid ${FT.border}` }}>
                    <button type="button" style={bouton("contour", m.isPending)} disabled={m.isPending} onClick={() => agir("reclamer", { reclame: !t.reclame })}>
                      {t.reclame ? "Annuler la réclamation" : "Marquer « Réclamé à Sénélec »"}
                    </button>
                    <span style={{ fontSize: 12, color: FT.textMid, alignSelf: "center" }}>{t.reclame ? "Réclamation envoyée à Sénélec." : "Le commentaire peut porter la référence du courrier."}</span>
                  </div>
                )}
                {t.statut !== "CLOS" && valideur && (
                  <div style={{ ...ligne, paddingTop: 10, borderTop: `1px solid ${FT.border}` }}>
                    <label style={etiquette}>Rôle
                      <select value={form.role ?? t.responsable_role} onChange={(e) => setForm({ ...form, role: e.target.value })} style={champ}>
                        {ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                    </label>
                    <label style={etiquette}>Personne
                      <select value={form.personne ?? String(t.responsable?.id ?? "")} onChange={(e) => setForm({ ...form, personne: e.target.value })} style={champ}>
                        <option value="">— non affecté —</option>
                        {users.data?.map((u) => <option key={u.id} value={u.id}>{u.nom}</option>)}
                      </select>
                    </label>
                    <button type="button" style={bouton("contour", m.isPending)} disabled={m.isPending}
                      onClick={() => agir("affecter", { responsable_role: form.role ?? t.responsable_role, responsable_id: (form.personne ?? String(t.responsable?.id ?? "")) || null })}>Affecter</button>
                  </div>
                )}
                {t.statut !== "CLOS" && peutGerer && (
                  <div style={{ ...ligne, paddingTop: 10, borderTop: `1px solid ${FT.border}` }}>
                    {valideur && (
                      <label style={etiquette}>Gain validé (FCFA, facultatif)
                        <input inputMode="decimal" value={form.gain ?? ""} onChange={(e) => setForm({ ...form, gain: e.target.value })} style={champ} placeholder="ex. 125000" />
                      </label>
                    )}
                    <button type="button" style={bouton("vert", m.isPending || !form.commentaire)} disabled={m.isPending || !form.commentaire}
                      onClick={() => agir("clore", { cloture: "RESOLU", gain_valide: form.gain || null })}>Clore : résolu</button>
                    <button type="button" style={bouton("contour", m.isPending || !form.commentaire)} disabled={m.isPending || !form.commentaire}
                      onClick={() => agir("clore", { cloture: "SANS_SUITE" })}>Classer sans suite</button>
                  </div>
                )}
                {erreur && <p role="alert" style={{ margin: 0, padding: "8px 12px", borderRadius: 8, background: FT.redL, color: FT.red, fontSize: 12.5 }}>{erreur}</p>}
              </section>

              <section aria-label="Historique">
                <div style={{ fontSize: 12, fontWeight: 800, color: FT.textSub, letterSpacing: ".04em", textTransform: "uppercase", marginBottom: 8 }}>Historique</div>
                <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10 }}>
                  {t.evenements.map((e, i) => (
                    <li key={i} style={{ display: "grid", gridTemplateColumns: "14px 1fr", gap: 10 }}>
                      <span aria-hidden style={{ width: 10, height: 10, marginTop: 4, borderRadius: 999, background: i === 0 ? FT.navy : FT.border, border: `2px solid ${FT.navy}` }} />
                      <div>
                        <b style={{ color: FT.text }}>{e.libelle}</b>
                        <span style={{ fontSize: 12, color: FT.textSub }}> · {e.par} · {new Date(e.le).toLocaleString("fr-FR")}</span>
                        {e.detail && <div style={{ color: FT.textMid, marginTop: 2 }}>{e.detail}</div>}
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Éléments au design du module Fuel ───────────────────────────────────────────────────────────────────────────────────
const champ: CSSProperties = { height: 32, borderRadius: 8, border: `1px solid ${FT.border}`, background: "#fff", padding: "0 9px", fontSize: 12.5, color: FT.text, minWidth: 150 };
const etiquette: CSSProperties = { display: "flex", flexDirection: "column", gap: 4, fontSize: 11.5, fontWeight: 700, color: FT.textMid };
const ligne: CSSProperties = { display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: 8 };

function bouton(genre: "plein" | "contour" | "vert", inactif = false): CSSProperties {
  const base: CSSProperties = { height: 32, padding: "0 13px", borderRadius: 9, fontSize: 12.5, fontWeight: 800, cursor: inactif ? "not-allowed" : "pointer", opacity: inactif ? 0.45 : 1, whiteSpace: "nowrap" };
  if (genre === "plein") return { ...base, border: "none", background: FT.navy, color: "#fff" };
  if (genre === "vert") return { ...base, border: "none", background: FT.green, color: "#fff" };
  return { ...base, border: `1px solid ${FT.navy}`, background: "#fff", color: FT.navy };
}

function Info({ label, sous, ton, children }: { label: string; sous?: string; ton?: string; children: ReactNode }) {
  return (
    <div style={{ padding: "10px 12px", borderRadius: 10, background: FT.cardAlt, border: `1px solid ${FT.border}` }}>
      <dt style={{ fontSize: 11, fontWeight: 800, color: FT.textSub, letterSpacing: ".04em", textTransform: "uppercase" }}>{label}</dt>
      <dd style={{ margin: "4px 0 0", fontWeight: 700, color: ton ?? FT.text }}>{children}</dd>
      {sous && <dd style={{ margin: "2px 0 0", fontSize: 11.5, color: ton === FT.red ? FT.red : FT.textMid }}>{sous}</dd>}
    </div>
  );
}

const STATUT_TON: Record<string, { fond: string; texte: string }> = {
  OUVERT: { fond: FT.blueL, texte: FT.blue }, EN_COURS: { fond: FT.violetL, texte: FT.violet }, CLOS: { fond: FT.slateL, texte: FT.textMid },
};

function Statut({ t, clair = false }: { t: { statut: string; statut_libelle: string; en_retard: boolean }; clair?: boolean }) {
  const s = STATUT_TON[t.statut] ?? STATUT_TON.CLOS;
  return (
    <>
      <span style={{ fontSize: 11, fontWeight: 800, padding: "2px 9px", borderRadius: 999, background: clair ? "#fff" : s.fond, color: s.texte }}>{t.statut_libelle}</span>
      {t.en_retard && t.statut !== "CLOS" && <span style={{ fontSize: 11, fontWeight: 800, padding: "2px 9px", borderRadius: 999, background: FT.redL, color: FT.red }}>en retard</span>}
    </>
  );
}
