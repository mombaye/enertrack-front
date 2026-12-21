// Détail d'un ticket Pilotage ESCO : informations, historique complet (qui / quand / quoi) et actions.
// Droits (contrôlés par l'API) : admin / manager ou responsable du ticket ; « prendre » et « commenter » ouverts à tous
// les rôles de lecture ; la validation d'un gain est réservée à admin / manager.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/auth/AuthContext";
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
  const valideur = user?.role === "admin" || user?.role === "manager";
  const q = useQuery({ queryKey: ["esco", "ticket", id], queryFn: () => fetchTicket(id as number), enabled: id != null });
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
  const champ = "w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm";
  const bouton = "rounded-lg px-3 py-1.5 text-sm font-semibold disabled:opacity-40";
  const estResponsable = t?.responsable != null && t.responsable.id === Number(user?.user_id ?? user?.id);
  const peutGerer = valideur || estResponsable;

  return (
    <Dialog open={id != null} onOpenChange={(o) => { if (!o) { onClose(); setForm({}); setErreur(null); } }}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogTitle>{t ? `${t.reference} — ${t.site_code}${t.site_nom ? ` · ${t.site_nom}` : ""}` : "Ticket"}</DialogTitle>
        {q.isLoading && <p className="flex items-center gap-2 text-slate-500"><Loader2 className="animate-spin" size={16} />Chargement…</p>}
        {q.isError && <p className="text-rose-700">Impossible de charger le ticket.</p>}
        {t && (
          <div className="space-y-4 text-sm">
            <p className="text-slate-800">{t.probleme}</p>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3">
              <div><dt className="text-xs text-slate-500">FCFA en jeu</dt><dd className="font-semibold">{f(t.montant_en_jeu)}</dd><dd className="text-xs text-slate-500">{t.montant_libelle}</dd></div>
              <div><dt className="text-xs text-slate-500">Responsable</dt><dd>{t.responsable_role_libelle} · {t.responsable?.nom ?? "non affecté"}</dd></div>
              <div><dt className="text-xs text-slate-500">Échéance</dt><dd className={t.en_retard ? "font-semibold text-rose-700" : ""}>{t.echeance ? new Date(t.echeance).toLocaleDateString("fr-FR") : "—"}{t.en_retard && " (dépassée)"}</dd></div>
              <div><dt className="text-xs text-slate-500">Statut</dt><dd>{t.statut_libelle}{t.cloture_libelle ? ` · ${t.cloture_libelle}` : ""}</dd></div>
              <div><dt className="text-xs text-slate-500">Gain validé</dt><dd className={t.gain_valide != null ? "font-semibold text-emerald-700" : "text-slate-400"}>{t.gain_valide != null ? f(t.gain_valide) : "aucun"}</dd></div>
              <div><dt className="text-xs text-slate-500">Source</dt><dd>{t.source_libelle}{t.periode ? ` · ${t.periode}` : ""}</dd></div>
            </dl>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <label className="block text-xs font-medium text-slate-600">Commentaire (obligatoire pour clore ou rouvrir)
                <textarea value={form.commentaire ?? ""} onChange={(e) => setForm({ ...form, commentaire: e.target.value })} rows={2} className={champ} />
              </label>
              {t.statut !== "CLOS" ? (
                <div className="flex flex-wrap items-end gap-2">
                  {!estResponsable && <button type="button" className={`${bouton} bg-sky-700 text-white`} disabled={m.isPending} onClick={() => agir("prendre")}>Prendre en charge</button>}
                  <button type="button" className={`${bouton} border border-slate-300 bg-white`} disabled={m.isPending || !form.commentaire} onClick={() => agir("commenter")}>Commenter</button>
                  {peutGerer && (
                    <>
                      <label className="text-xs text-slate-600">Échéance
                        <input type="date" value={form.echeance ?? ""} onChange={(e) => setForm({ ...form, echeance: e.target.value })} className={champ} />
                      </label>
                      <button type="button" className={`${bouton} border border-slate-300 bg-white`} disabled={m.isPending || !form.echeance} onClick={() => agir("echeance", { echeance: form.echeance })}>Changer</button>
                    </>
                  )}
                </div>
              ) : (
                <button type="button" className={`${bouton} border border-slate-300 bg-white`} disabled={m.isPending || !form.commentaire || !peutGerer} onClick={() => agir("rouvrir")}>Rouvrir</button>
              )}
              {t.statut !== "CLOS" && valideur && (
                <div className="flex flex-wrap items-end gap-2">
                  <label className="text-xs text-slate-600">Rôle
                    <select value={form.role ?? t.responsable_role} onChange={(e) => setForm({ ...form, role: e.target.value })} className={champ}>
                      {ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </label>
                  <label className="text-xs text-slate-600">Personne
                    <select value={form.personne ?? String(t.responsable?.id ?? "")} onChange={(e) => setForm({ ...form, personne: e.target.value })} className={champ}>
                      <option value="">— non affecté —</option>
                      {users.data?.map((u) => <option key={u.id} value={u.id}>{u.nom}</option>)}
                    </select>
                  </label>
                  <button type="button" className={`${bouton} border border-slate-300 bg-white`} disabled={m.isPending}
                    onClick={() => agir("affecter", { responsable_role: form.role ?? t.responsable_role, responsable_id: (form.personne ?? String(t.responsable?.id ?? "")) || null })}>Affecter</button>
                </div>
              )}
              {t.statut !== "CLOS" && peutGerer && (
                <div className="flex flex-wrap items-end gap-2 border-t border-slate-200 pt-2">
                  {valideur && (
                    <label className="text-xs text-slate-600">Gain validé (FCFA, facultatif)
                      <input inputMode="decimal" value={form.gain ?? ""} onChange={(e) => setForm({ ...form, gain: e.target.value })} className={champ} placeholder="ex. 125000" />
                    </label>
                  )}
                  <button type="button" className={`${bouton} bg-emerald-700 text-white`} disabled={m.isPending || !form.commentaire}
                    onClick={() => agir("clore", { cloture: "RESOLU", gain_valide: form.gain || null })}>Clore : résolu</button>
                  <button type="button" className={`${bouton} border border-slate-300 bg-white`} disabled={m.isPending || !form.commentaire}
                    onClick={() => agir("clore", { cloture: "SANS_SUITE" })}>Classer sans suite</button>
                </div>
              )}
              {erreur && <p role="alert" className="text-sm text-rose-700">{erreur}</p>}
            </div>

            <div>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Historique</h3>
              <ol className="space-y-1.5 border-l-2 border-slate-200 pl-3">
                {t.evenements.map((e, i) => (
                  <li key={i}>
                    <span className="font-medium text-slate-800">{e.libelle}</span>
                    <span className="text-xs text-slate-500"> · {e.par} · {new Date(e.le).toLocaleString("fr-FR")}</span>
                    {e.detail && <div className="text-slate-600">{e.detail}</div>}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
