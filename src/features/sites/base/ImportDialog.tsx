// Import du fichier Excel exporté depuis Base complète, après modification : MISE À JOUR SEULE.
// 1) on envoie le fichier en aperçu (rien n'est écrit) ; 2) l'utilisateur lit les changements ; 3) il valide → écriture.
// Une cellule vide ne change rien, les colonnes grisées sont ignorées, un code site inconnu n'est pas créé.
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, Upload } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { importerBase, type ResultatImport } from "./api";

const errMsg = (e: unknown) => (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "L'import a échoué.";

export default function ImportDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [fichier, setFichier] = useState<File | null>(null);
  const [apercu, setApercu] = useState<ResultatImport | null>(null);
  const [fait, setFait] = useState<ResultatImport | null>(null);
  const voir = useMutation({ mutationFn: (f: File) => importerBase(f, false), onSuccess: setApercu });
  const appliquer = useMutation({
    mutationFn: (f: File) => importerBase(f, true),
    onSuccess: (r) => {
      setFait(r);
      qc.invalidateQueries({ queryKey: ["base-complete"] });
    },
  });
  const occupe = voir.isPending || appliquer.isPending;
  const r = fait ?? apercu;

  return (
    <Dialog open onOpenChange={(o) => !o && !occupe && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogTitle>Importer une mise à jour de la base</DialogTitle>
        <ul className="list-disc space-y-0.5 pl-5 text-sm text-slate-600">
          <li>Utilisez le fichier obtenu par <strong>Exporter en Excel</strong>, modifiez les cellules, puis importez-le ici.</li>
          <li>L'import ne fait que <strong>mettre à jour</strong> : une cellule vide ne change rien, aucune donnée n'est supprimée, aucun site n'est créé.</li>
          <li>Les colonnes grisées (statut GE, cuves, gardiennage, factures du Pilotage GRID) sont ignorées : elles viennent de leur partie.</li>
          <li>Une valeur importée est marquée « corrigée à la main » : la mise à jour automatique de nuit ne l'écrase plus.</li>
        </ul>

        {!fait && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm hover:bg-slate-100">
              <Upload className="h-4 w-4" />
              {fichier ? fichier.name : "Choisir le fichier Excel (.xlsx)"}
              <input type="file" accept=".xlsx" className="sr-only" onChange={(e) => {
                const x = e.target.files?.[0] ?? null;
                setFichier(x); setApercu(null); voir.reset(); appliquer.reset();
                if (x) voir.mutate(x);
              }} />
            </label>
            {voir.isPending && <span className="text-sm text-slate-500"><Loader2 className="mr-1 inline h-4 w-4 animate-spin" />Lecture du fichier…</span>}
          </div>
        )}

        {(voir.isError || appliquer.isError) && (
          <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{errMsg(voir.error ?? appliquer.error)}</p>
        )}

        {r && (
          <div className="space-y-3 text-sm">
            {fait ? (
              <p className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 font-medium text-emerald-800">
                <CheckCircle2 className="h-5 w-5" />
                {fait.applique ? `Mise à jour faite : ${fait.valeurs_modifiees} valeur(s) sur ${fait.sites_modifies} site(s) (lot ${fait.lot}).` : "Aucun changement à écrire."}
              </p>
            ) : (
              <p className="rounded-xl bg-blue-50 p-3 text-blue-900">
                Aperçu ({r.lignes.toLocaleString("fr-FR")} ligne(s) lues) : <strong>{r.valeurs_modifiees}</strong> valeur(s) à mettre à jour sur{" "}
                <strong>{r.sites_modifies}</strong> site(s). Rien n'est encore écrit.
              </p>
            )}
            {Object.keys(r.par_champ).length > 0 && (
              <p className="text-slate-700">Par colonne : {Object.entries(r.par_champ).map(([c, n]) => `${c} (${n})`).join(" · ")}</p>
            )}
            {r.nb_invalides > 0 && (
              <details className="rounded-xl border border-amber-200 bg-amber-50 p-2 text-amber-900" open>
                <summary className="cursor-pointer font-semibold">{r.nb_invalides} valeur(s) invalide(s), ignorée(s)</summary>
                <ul className="mt-1 max-h-32 overflow-auto text-xs">{r.invalides.map((x, i) => <li key={i}>Ligne {x.ligne} · {x.site} : {x.message}</li>)}</ul>
              </details>
            )}
            {r.nb_inconnus > 0 && (
              <details className="rounded-xl border border-amber-200 bg-amber-50 p-2 text-amber-900">
                <summary className="cursor-pointer font-semibold">{r.nb_inconnus} code(s) site inconnu(s), non créé(s) — à créer dans Gestion des sites</summary>
                <p className="mt-1 text-xs">{r.inconnus.join(", ")}</p>
              </details>
            )}
            {Object.keys(r.colonnes_lecture_seule_ignorees).length > 0 && (
              <p className="text-xs text-slate-500">
                Modifications ignorées dans les colonnes grisées : {Object.entries(r.colonnes_lecture_seule_ignorees).map(([c, n]) => `${c} (${n})`).join(" · ")}.
              </p>
            )}
            {r.exemples.length > 0 && (
              <div className="max-h-64 overflow-auto rounded-xl border border-slate-200">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-slate-50 text-slate-500">
                    <tr>{["Site", "Colonne", "Avant", "Après"].map((h) => <th key={h} scope="col" className="px-2 py-1.5 text-left">{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {r.exemples.map((x, i) => (
                      <tr key={i} className="border-t border-slate-100">
                        <td className="px-2 py-1 font-semibold">{x.site}</td><td className="px-2 py-1">{x.champ}</td>
                        <td className="px-2 py-1 text-slate-500">{x.ancien || "(vide)"}</td><td className="px-2 py-1 font-medium">{x.nouveau}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} disabled={occupe} className="rounded-xl border border-slate-200 px-4 py-2 text-sm">
            {fait ? "Fermer" : "Annuler"}
          </button>
          {!fait && (
            <button type="button" disabled={!fichier || !apercu || apercu.valeurs_modifiees === 0 || occupe}
              onClick={() => fichier && appliquer.mutate(fichier)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
              {appliquer.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Appliquer {apercu ? `${apercu.valeurs_modifiees} mise(s) à jour` : ""}
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
