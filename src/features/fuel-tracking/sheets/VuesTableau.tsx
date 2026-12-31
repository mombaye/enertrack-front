// src/features/fuel-tracking/sheets/VuesTableau.tsx
// F11 (note de l'Energy Desk du 31/12/2026) : vues du tableau « Sites à traiter ». Les vues prêtes viennent du serveur ; celles de l'utilisateur
// y sont gardées, pour lui seul. Une vue remet les filtres, le tri, les blocs et la recherche ; les chiffres sont toujours relus.
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark } from "lucide-react";
import { enregistrerVueTableau, getVuesTableau, supprimerVueTableau, type EtatVueTableau } from "@/services/fuelTracking";
import { FT } from "../theme";
import { Modal } from "../ui";
import { actionBtn } from "./stockRegistryUi";

const trie = (l: string[] | undefined) => [...(l ?? [])].sort();
/** Deux vues montrent-elles la même chose ? Un réglage absent vaut « aucun » ; le détail du stock final ne compte que si la vue le fixe. */
export function memeVue(vue: EtatVueTableau, ecran: EtatVueTableau): boolean {
  const cle = (e: EtatVueTableau) => JSON.stringify([
    Object.entries(e.filtres_colonnes ?? {}).map(([k, v]) => [k, trie(v)]).sort((a, b) => (a[0] < b[0] ? -1 : 1)), e.tri_colonne || null, trie(e.blocs_replies),
    ...(["statut_bilan", "zone", "type_site", "site", "type_ge", "fabricant_ge", "typologie", "typologie_energie"] as const).map((k) => e[k] || null)]);
  return cle(vue) === cle(ecran) && (vue.final_detaille === undefined || vue.final_detaille === !!ecran.final_detaille);
}
const erreur = (e: unknown) => (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Le serveur n'a pas répondu. Réessayez.";

export function VuesTableau({ ecran, onOuvrir, style }: { ecran: EtatVueTableau; onOuvrir: (e: EtatVueTableau) => void; style?: CSSProperties }) {
  const qc = useQueryClient();
  const [ouvert, setOuvert] = useState(false);
  const [saisie, setSaisie] = useState(false);
  const [nom, setNom] = useState("");
  const [aSupprimer, setASupprimer] = useState<number | null>(null);
  const zone = useRef<HTMLDivElement>(null);
  const q = useQuery({ queryKey: ["fuel-vues-tableau"], queryFn: getVuesTableau, staleTime: 5 * 60_000, retry: 1 });
  const relire = () => qc.invalidateQueries({ queryKey: ["fuel-vues-tableau"] });
  const garder = useMutation({ mutationFn: () => enregistrerVueTableau(nom.trim(), ecran), onSuccess: () => { setSaisie(false); setNom(""); void relire(); } });
  const retirer = useMutation({ mutationFn: supprimerVueTableau, onSuccess: () => { setASupprimer(null); void relire(); } });
  useEffect(() => {
    if (!ouvert) return;
    const dehors = (e: MouseEvent) => { if (!zone.current?.contains(e.target as Node)) setOuvert(false); };
    const echap = (e: KeyboardEvent) => { if (e.key === "Escape") setOuvert(false); };
    document.addEventListener("mousedown", dehors); document.addEventListener("keydown", echap);
    return () => { document.removeEventListener("mousedown", dehors); document.removeEventListener("keydown", echap); };
  }, [ouvert]);
  const siennes = q.data?.personnelles ?? [], pretes = q.data?.pretes ?? [];
  const active = [...siennes, ...pretes].find((v) => memeVue(v.etat, ecran));
  const remplace = siennes.some((v) => v.nom.toLowerCase() === nom.trim().toLowerCase());
  const ligne = (actif: boolean): CSSProperties => ({ display: "block", width: "100%", textAlign: "left", padding: "8px 12px", borderRadius: 8, border: "none", background: actif ? FT.slateL : "none", fontSize: 13, fontWeight: actif ? 800 : 600, color: FT.text, cursor: "pointer" });
  const titre: CSSProperties = { padding: "8px 12px 4px", fontSize: 11, fontWeight: 800, color: FT.textSub };
  const choisir = (e: EtatVueTableau) => { setOuvert(false); onOuvrir(e); };
  return (
    <div ref={zone} style={{ position: "relative" }}>
      <button type="button" aria-haspopup="dialog" aria-expanded={ouvert} onClick={() => { setASupprimer(null); setOuvert((o) => !o); }} style={{ ...style, display: "inline-flex", alignItems: "center", gap: 7 }}>
        <Bookmark size={15} aria-hidden /> {active ? `Vue : ${active.nom}` : "Vues"}</button>
      {ouvert && (
        <div role="dialog" aria-label="Vues du tableau" style={{ position: "absolute", left: 0, top: 44, zIndex: 20, width: 300, maxWidth: "calc(100vw - 48px)", maxHeight: 420, overflow: "auto", background: FT.card, border: `1px solid ${FT.border}`, borderRadius: 12, boxShadow: "0 12px 28px rgba(15,23,42,.14)", padding: 6 }}>
          {q.isLoading && <div role="status" style={titre}>Chargement des vues…</div>}
          {q.isError && <div role="alert" style={{ padding: "8px 12px", fontSize: 12.5, color: FT.red }}>Vues indisponibles. <button type="button" onClick={() => void q.refetch()} style={{ border: "none", background: "none", padding: 0, color: "inherit", fontWeight: 700, textDecoration: "underline", cursor: "pointer" }}>Réessayer</button></div>}
          {pretes.length > 0 && <div style={titre}>Prêtes à l'emploi</div>}
          {pretes.map((v) => <button key={v.cle} type="button" title={v.aide} aria-pressed={active === v} onClick={() => choisir(v.etat)} style={ligne(active === v)}>{v.nom}</button>)}
          {q.data && <div style={titre}>Mes vues</div>}
          {q.data && siennes.length === 0 && <div style={{ padding: "2px 12px 8px", fontSize: 12.5, color: FT.textMid }}>Aucune pour l'instant.</div>}
          {siennes.map((v) => (aSupprimer === v.id
            ? <div key={v.id} role="group" aria-label={`Supprimer la vue ${v.nom}`} style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", padding: "6px 12px", fontSize: 12.5 }}>Supprimer « {v.nom} » ?
              <button type="button" disabled={retirer.isPending} onClick={() => retirer.mutate(v.id)} style={actionBtn("red", retirer.isPending)}>Supprimer</button>
              <button type="button" onClick={() => setASupprimer(null)} style={actionBtn("slate")}>Garder</button></div>
            : <div key={v.id} style={{ display: "flex", alignItems: "center" }}>
              <button type="button" aria-pressed={active === v} onClick={() => choisir(v.etat)} style={{ ...ligne(active === v), flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{v.nom}</button>
              <button type="button" aria-label={`Supprimer la vue ${v.nom}`} title="Supprimer" onClick={() => setASupprimer(v.id)} style={{ border: "none", background: "none", color: FT.textSub, fontSize: 16, padding: "4px 10px", cursor: "pointer" }}>×</button></div>))}
          {retirer.isError && <div role="alert" style={{ padding: "4px 12px", fontSize: 12, color: FT.red }}>{erreur(retirer.error)}</div>}
          {q.data && <div style={{ borderTop: `1px solid ${FT.border}`, marginTop: 6, paddingTop: 6 }}>
            <button type="button" onClick={() => { garder.reset(); setOuvert(false); setSaisie(true); }} style={{ ...ligne(false), color: FT.blue }}>Enregistrer la vue affichée</button></div>}
        </div>
      )}
      {saisie && (
        <Modal title="Enregistrer la vue affichée" onClose={() => setSaisie(false)}>
          <form onSubmit={(e) => { e.preventDefault(); if (nom.trim() && !garder.isPending) garder.mutate(); }} style={{ display: "grid", gap: 12 }}>
            <label style={{ display: "grid", gap: 5, fontSize: 12.5, fontWeight: 700, color: FT.text }}>Nom de la vue
              <input autoFocus value={nom} maxLength={80} onChange={(e) => setNom(e.target.value)} style={{ height: 38, border: `1px solid ${FT.border}`, borderRadius: 10, padding: "0 10px", fontSize: 13, color: FT.text, background: FT.card }} /></label>
            <p style={{ margin: 0, fontSize: 12.5, color: FT.textMid, lineHeight: 1.5 }}>La vue garde les filtres, le tri, les blocs ouverts, la zone, le statut et la recherche. Vous seul la voyez.</p>
            {remplace && <p role="status" style={{ margin: 0, fontSize: 12.5, color: FT.orange, fontWeight: 700 }}>Vous avez déjà une vue de ce nom : elle sera remplacée.</p>}
            {garder.isError && <p role="alert" style={{ margin: 0, fontSize: 12.5, color: FT.red }}>{erreur(garder.error)}</p>}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" onClick={() => setSaisie(false)} style={actionBtn("slate")}>Annuler</button>
              <button type="submit" disabled={!nom.trim() || garder.isPending} style={actionBtn("blue", !nom.trim() || garder.isPending)}>{remplace ? "Remplacer" : "Enregistrer"}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
