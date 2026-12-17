// Référentiel unique des sites et des GE (addendum PO-1, lot R2, 17/12/2026) : statut GE par site, liste « À corriger »
// (contrôles de cohérence § 2.3), fiche GE d'un site et correction manuelle tracée (admin / manager, contrôlé côté serveur).
// Affiché dans Carburant → Configuration, à côté des fichiers dont il est tiré (Base GE, clôture, Fiabilité capteurs, Base
// cuves) et recalculé après chaque import ; Gestion des sites n'en montre que la colonne « Statut GE ».
import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2, RefreshCw } from "lucide-react";
import { toast } from "react-toastify";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import {
  STATUT_GE_LABELS,
  corrigerStatutGe,
  fetchReferentielGe,
  fetchReferentielSite,
  recalculerReferentielGe,
  type StatutGe, saisirPuissanceGe, type ReferentielGenset } from "./api";

const TONE: Record<string, string> = {
  GE_FIXE: "border-emerald-200 bg-emerald-50 text-emerald-700",
  SANS_GE: "border-slate-200 bg-slate-100 text-slate-600",
  GE_MOBILE: "border-amber-200 bg-amber-50 text-amber-700",
};
const VALIDATION: Record<string, string> = { AUTO: "Auto", A_VALIDER: "À valider", VALIDE: "Validé", REJETE: "Rejeté" };

function apiError(e: unknown) {
  const err = e as { response?: { data?: { detail?: string } }; message?: string };
  return err?.response?.data?.detail ?? err?.message ?? "Erreur inconnue";
}

export function StatutGeBadge({ statut, nb, manuel }: { statut: StatutGe | null | undefined; nb?: number | null; manuel?: boolean }) {
  if (!statut) return <span className="text-xs font-semibold text-slate-400" title="Aucune source ne renseigne ce site">Non renseigné</span>;
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${TONE[statut]}`}
      title={manuel ? "Correction manuelle" : undefined}>
      {STATUT_GE_LABELS[statut]}{statut === "GE_FIXE" && nb ? ` · ${nb}` : ""}{manuel ? " ✎" : ""}
    </span>
  );
}

export function ReferentielGePanel({ onOpenSite }: { onOpenSite: (siteId: string) => void }) {
  const qc = useQueryClient();
  const [code, setCode] = useState("");
  const q = useQuery({ queryKey: ["referentiel-ge", code], queryFn: () => fetchReferentielGe(code ? { code } : {}), placeholderData: keepPreviousData });
  const recalc = useMutation({
    mutationFn: () => recalculerReferentielGe(),
    onSuccess: (r: { a_corriger: number; mois: string }) => {
      toast.success(`Référentiel recalculé (${r.mois}) : ${r.a_corriger} point(s) à corriger.`);
      qc.invalidateQueries({ queryKey: ["referentiel-ge"] });
      qc.invalidateQueries({ queryKey: ["sites"] });
    },
    onError: (e) => toast.error(apiError(e)),
  });
  const d = q.data;

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="referentiel-ge-titre">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="referentiel-ge-titre" className="text-base font-bold text-slate-900">Référentiel GE et liste « À corriger »</h2>
          <p className="mt-1 text-xs text-slate-500">
            Statut GE de chaque site tiré des fichiers de cette page : Base GE, puis clôture (« sans GE et sans cuve ») ; fichier Stan
            et Snowflake seulement pour un site absent de ces fichiers. Une correction manuelle l'emporte. Recalculé après chaque import.
            {d?.calcule && <> Dernier calcul : {d.mois} — {d.calcule_le ? new Date(d.calcule_le).toLocaleString("fr-FR") : "n.d."} ({d.calcule_par}).</>}
          </p>
        </div>
        {d?.peut_corriger && (
          <button type="button" onClick={() => recalc.mutate()} disabled={recalc.isPending}
            className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60">
            {recalc.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Recalculer
          </button>
        )}
      </div>

      {q.isLoading && <div className="mt-4 text-sm text-slate-500"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Chargement…</div>}
      {q.isError && <div className="mt-4 text-sm text-rose-700">Impossible de charger le référentiel : {apiError(q.error)}</div>}
      {d && !d.calcule && <div className="mt-4 text-sm text-slate-600">{d.detail}</div>}

      {d?.calcule && (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-5">
            {([["GE fixe", d.statuts?.GE_FIXE], ["Sans GE", d.statuts?.SANS_GE], ["GE mobile ponctuel", d.statuts?.GE_MOBILE],
               ["Non renseignés", d.non_renseignes], ["GE à valider", d.ge_par_statut?.A_VALIDER]] as Array<[string, number | undefined]>).map(([l, v]) => (
              <div key={l} className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{l}</div>
                <div className="text-xl font-bold text-slate-900">{v == null ? "n.d." : v.toLocaleString("fr-FR")}</div>
              </div>
            ))}
          </div>
          {!!d.sources_absentes?.length && (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              <AlertTriangle className="h-4 w-4" /> Sources non lues au dernier calcul : {d.sources_absentes.join(", ")}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Filtrer la liste À corriger">
            <button type="button" onClick={() => setCode("")} aria-pressed={!code}
              className={`rounded-full border px-3 py-1 text-xs font-semibold ${!code ? "border-slate-800 bg-slate-800 text-white" : "border-slate-200 bg-white text-slate-700"}`}>
              Tout ({d.a_corriger ?? 0})
            </button>
            {Object.entries(d.controles).filter(([k]) => d.par_code?.[k]).map(([k, lib]) => (
              <button key={k} type="button" onClick={() => setCode(k)} aria-pressed={code === k}
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${code === k ? "border-slate-800 bg-slate-800 text-white" : "border-slate-200 bg-white text-slate-700"}`}>
                {lib} ({d.par_code?.[k]})
              </button>
            ))}
          </div>

          <div className="mt-3 max-h-80 overflow-auto rounded-2xl border border-slate-200">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-100">
                <tr>{["Contrôle", "Site", "Détail"].map((h) => <th key={h} className="px-3 py-2 text-left text-xs font-bold uppercase text-slate-600">{h}</th>)}</tr>
              </thead>
              <tbody>
                {d.issues.length === 0 && <tr><td colSpan={3} className="px-3 py-6 text-center text-slate-500">Rien à corriger.</td></tr>}
                {d.issues.map((i, n) => (
                  <tr key={`${i.code}-${i.site_id}-${n}`} className="border-t border-slate-200">
                    <td className="px-3 py-2 text-slate-700">{i.libelle}</td>
                    <td className="px-3 py-2">
                      {i.site_id ? (
                        <button type="button" onClick={() => onOpenSite(i.site_id!)} className="font-semibold text-blue-700 hover:underline">{i.site_id}</button>
                      ) : "—"}
                    </td>
                    <td className="px-3 py-2 text-slate-600">{i.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {(d.issues_total ?? 0) > d.issues.length && (
            <div className="mt-2 text-xs text-slate-500">{d.issues.length} affichés sur {d.issues_total}.</div>
          )}
        </>
      )}
    </section>
  );
}

function PuissanceGe({ g, siteId, peut }: { g: ReferentielGenset; siteId: string; peut: boolean }) {
  const qc = useQueryClient();
  const [ouvert, setOuvert] = useState(false);
  const [kw, setKw] = useState("");
  const [motif, setMotif] = useState("");
  const m = useMutation({
    mutationFn: (annuler: boolean) => saisirPuissanceGe(g.ge_id, annuler ? { annuler: true, motif } : { puissance_kw: kw, motif }),
    onSuccess: () => {
      toast.success("Puissance du GE enregistrée.");
      setOuvert(false); setKw(""); setMotif("");
      qc.invalidateQueries({ queryKey: ["referentiel-ge-site", siteId] });
    },
    onError: (e) => toast.error(apiError(e)),
  });
  const valeur = g.puissance_saisie_kw != null
    ? <span title={`${g.puissance_saisie_motif ?? ""} — ${g.puissance_saisie_par ?? "n.d."}, ${g.puissance_saisie_le ? new Date(g.puissance_saisie_le).toLocaleString("fr-FR") : "n.d."}`}>{g.puissance_saisie_kw.toLocaleString("fr-FR")} kW (saisie)</span>
    : <span className="text-slate-400">—</span>;
  if (!peut || !g.actif) return valeur;
  if (!ouvert) {
    return <span className="inline-flex items-center gap-2">{valeur}
      <button type="button" className="text-xs font-semibold text-blue-700 underline" onClick={() => setOuvert(true)}>{g.puissance_saisie_kw != null ? "Modifier" : "Saisir"}</button></span>;
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <input aria-label={`Puissance du GE${g.numero} en kW`} value={kw} onChange={(e) => setKw(e.target.value)} placeholder="kW" className="w-16 rounded border px-1 py-0.5" inputMode="decimal" />
      <input aria-label="Motif de la saisie" value={motif} onChange={(e) => setMotif(e.target.value)} placeholder="motif (mesure, plaque…)" className="w-40 rounded border px-1 py-0.5" />
      <button type="button" disabled={!kw || !motif.trim() || m.isPending} onClick={() => m.mutate(false)} className="rounded bg-blue-700 px-2 py-0.5 text-white disabled:opacity-40">OK</button>
      {g.puissance_saisie_kw != null && <button type="button" disabled={!motif.trim() || m.isPending} onClick={() => m.mutate(true)} className="rounded border px-2 py-0.5 disabled:opacity-40">Retirer</button>}
      <button type="button" onClick={() => setOuvert(false)} className="px-1 text-slate-500">Annuler</button>
    </span>
  );
}

export function ReferentielSiteDialog({ siteId, peutCorriger, peutSaisirPuissance = false, onClose }: { siteId: string | null; peutCorriger: boolean; peutSaisirPuissance?: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["referentiel-ge-site", siteId], queryFn: () => fetchReferentielSite(siteId!), enabled: !!siteId });
  const [statut, setStatut] = useState<string>("");
  const [motif, setMotif] = useState("");
  const m = useMutation({
    mutationFn: (body: { statut_ge?: StatutGe | null; motif?: string; annuler?: boolean }) => corrigerStatutGe(siteId!, body),
    onSuccess: () => {
      toast.success("Statut GE enregistré.");
      setMotif("");
      qc.invalidateQueries({ queryKey: ["referentiel-ge-site", siteId] });
      qc.invalidateQueries({ queryKey: ["sites"] });
    },
    onError: (e) => toast.error(apiError(e)),
  });
  const s = q.data;

  return (
    <Dialog open={!!siteId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-4xl">
        <DialogTitle>Référentiel GE — {siteId}</DialogTitle>
        {q.isLoading && <div className="text-sm text-slate-500"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Chargement…</div>}
        {q.isError && <div className="text-sm text-rose-700">{apiError(q.error)}</div>}
        {s && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center gap-3">
              <StatutGeBadge statut={s.statut_ge} nb={s.nb_ge} manuel={s.manuel} />
              <span className="text-slate-600">Source : {s.source ?? "n.d."}</span>
              <span className="text-slate-400">Mis à jour {s.maj_le ? new Date(s.maj_le).toLocaleString("fr-FR") : "n.d."} par {s.maj_par ?? "n.d."}</span>
            </div>
            {s.motif && <div className="rounded-xl bg-slate-50 px-3 py-2 text-slate-600">{s.motif}</div>}

            <div>
              <div className="mb-1 font-bold text-slate-800">GE ({s.ge.filter((g) => g.actif).length})</div>
              <table className="w-full text-xs">
                <thead className="bg-slate-100"><tr>{["N°", "Fabricant", "Plaque lue", "Source", "Modèle validé", "Courbe CPH", "kVA", "PRP kW", "Validation", "Puissance saisie"].map((h) => <th key={h} className="px-2 py-1 text-left">{h}</th>)}</tr></thead>
                <tbody>
                  {s.ge.length === 0 && <tr><td colSpan={10} className="px-2 py-3 text-center text-slate-500">Aucun GE au référentiel.</td></tr>}
                  {s.ge.map((g) => (
                    <tr key={g.ge_id} className={`border-t border-slate-200 ${g.actif ? "" : "opacity-50"}`}>
                      <td className="px-2 py-1">{g.numero}</td>
                      <td className="px-2 py-1">{g.fabricant ?? "n.d."}</td>
                      <td className="px-2 py-1">{g.plaque_lue ?? "n.d."}</td>
                      <td className="px-2 py-1">{g.plaque_source ?? "n.d."}</td>
                      <td className="px-2 py-1">{g.modele_valide ?? "—"}</td>
                      <td className="px-2 py-1">{g.courbe_cph_id ?? "—"}</td>
                      <td className="px-2 py-1">{g.kva ?? "n.d."}</td>
                      <td className="px-2 py-1">{g.prp_kw ?? "n.d."}</td>
                      <td className="px-2 py-1" title={g.statut_motif ?? undefined}>{VALIDATION[g.statut_validation]}{g.valide_par ? ` (${g.valide_par})` : ""}{g.actif ? "" : " · inactif"}</td>
                      <td className="px-2 py-1"><PuissanceGe g={g} siteId={s.site_id} peut={peutSaisirPuissance} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              <div className="mb-1 font-bold text-slate-800">Cuves ({s.cuves.length})</div>
              {s.cuves.length === 0 ? <div className="text-slate-500">Aucune cuve active au registre.</div> : (
                <table className="w-full text-xs">
                  <thead className="bg-slate-100"><tr>{["Cuve", "Capacité (L)", "Modèle", "Validation", "Fuel Sensor"].map((h) => <th key={h} className="px-2 py-1 text-left">{h}</th>)}</tr></thead>
                  <tbody>
                    {s.cuves.map((c) => (
                      <tr key={c.tank_id} className="border-t border-slate-200">
                        <td className="px-2 py-1">{c.tank_id}</td>
                        <td className="px-2 py-1">{c.capacite_l ?? "n.d."}</td>
                        <td className="px-2 py-1">{c.modele ?? "n.d."}</td>
                        <td className="px-2 py-1">{c.validation}</td>
                        <td className="px-2 py-1">{c.fuel_sensor ? c.fuel_sensor.replace("_", " ") : "non renseigné"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {s.a_corriger.length > 0 && (
              <div>
                <div className="mb-1 font-bold text-slate-800">À corriger</div>
                <ul className="list-disc pl-5 text-slate-700">{s.a_corriger.map((i, n) => <li key={n}>{i.libelle} : {i.detail}</li>)}</ul>
              </div>
            )}

            {peutCorriger && (
              <div className="rounded-2xl border border-slate-200 p-3">
                <div className="mb-2 font-bold text-slate-800">Corriger le statut GE</div>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="text-xs text-slate-600">Statut
                    <select value={statut} onChange={(e) => setStatut(e.target.value)} className="mt-1 block rounded-xl border border-slate-200 px-3 py-2 text-sm">
                      <option value="">— choisir —</option>
                      {(Object.keys(STATUT_GE_LABELS) as StatutGe[]).map((k) => <option key={k} value={k}>{STATUT_GE_LABELS[k]}</option>)}
                      <option value="NULL">Non renseigné</option>
                    </select>
                  </label>
                  <label className="flex-1 text-xs text-slate-600">Motif (obligatoire)
                    <input value={motif} onChange={(e) => setMotif(e.target.value)} placeholder="ex. GE constaté sur site le 12/12"
                      className="mt-1 block w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
                  </label>
                  <button type="button" disabled={!statut || !motif.trim() || m.isPending}
                    onClick={() => m.mutate({ statut_ge: statut === "NULL" ? null : (statut as StatutGe), motif: motif.trim() })}
                    className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Enregistrer</button>
                  {s.manuel && (
                    <button type="button" disabled={m.isPending} onClick={() => m.mutate({ annuler: true })}
                      className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700">Revenir au calcul automatique</button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Panneau + fiche d'un site, pour la rubrique Configuration du module Carburant. */
export function ReferentielGeSection() {
  const [site, setSite] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["referentiel-ge", ""], queryFn: () => fetchReferentielGe() });
  return (
    <>
      <ReferentielGePanel onOpenSite={setSite} />
      <ReferentielSiteDialog siteId={site} peutCorriger={!!q.data?.peut_corriger} peutSaisirPuissance={!!q.data?.peut_saisir_puissance} onClose={() => setSite(null)} />
    </>
  );
}
