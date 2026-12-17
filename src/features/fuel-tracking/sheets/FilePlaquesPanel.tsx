// Lot R3 (addendum PO-1 § 3.1, 17/12/2026) : file de validation des modèles par plaque. Une ligne par plaque lue (libellé +
// kVA) → courbes candidates, avec le nombre de sites et d'heures concernés ; tri : sites puis heures, décroissants.
// Une validation s'applique à TOUS les sites qui portent la plaque ; elle est journalisée et réversible (bouton « Annuler »).
// Les droits sont contrôlés côté serveur (Energy Desk Manager local, admin) ; ici, les boutons n'apparaissent que si permis.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ListChecks } from "lucide-react";
import { annulerCphMapping, getCphFilePlaques, validateCphMapping, type CphFilePlaque } from "@/services/fuelTracking";
import { FT } from "../theme";

function erreur(e: unknown): string {
  const d = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
  return d || (e instanceof Error ? e.message : "Erreur inconnue");
}

const nf = (n: number | null | undefined, d = 0) => (n == null ? "—" : n.toLocaleString("fr-FR", { maximumFractionDigits: d }));
const VALIDES = new Set(["VALIDE_MANUELLEMENT", "REJETE"]);

function Ligne({ l, peut, onChanged }: { l: CphFilePlaque; peut: boolean; onChanged: () => void }) {
  const [courbe, setCourbe] = useState(l.candidates.length === 1 ? l.candidates[0].curve_id : "");
  const [motif, setMotif] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const valider = useMutation({
    mutationFn: () => validateCphMapping(l.id, courbe, motif),
    onSuccess: (r: { sites_touches?: string[] }) => { setMsg(`Validé : ${r.sites_touches?.length ?? 0} site(s) mis à jour.`); setMotif(""); onChanged(); },
    onError: (e) => setMsg(erreur(e)),
  });
  const annuler = useMutation({
    mutationFn: () => annulerCphMapping(l.id, motif),
    onSuccess: (r: { sites_touches?: string[] }) => { setMsg(`Annulé : ${r.sites_touches?.length ?? 0} site(s) repassent « à valider ».`); setMotif(""); onChanged(); },
    onError: (e) => setMsg(erreur(e)),
  });
  const td = { padding: "7px 8px", borderTop: `1px solid ${FT.border}`, verticalAlign: "top" as const };
  return (
    <tr>
      <td style={td}><b>{l.plaque}</b>{l.kva != null && <span style={{ color: FT.textSub }}> · {nf(l.kva)} kVA</span>}</td>
      <td style={td}>{l.statut_libelle}{l.valide_par && <div style={{ fontSize: 11, color: FT.textSub }}>{l.valide_par}{l.valide_le ? `, ${new Date(l.valide_le).toLocaleDateString("fr-FR")}` : ""}</div>}</td>
      <td style={td}>{l.candidates.length === 0 ? <span style={{ color: FT.orange }}>aucune courbe candidate</span> : l.candidates.map((c) => c.modele || c.curve_id).join(" · ")}</td>
      <td style={{ ...td, textAlign: "right", fontVariantNumeric: "tabular-nums" }} title={l.sites.join(", ")}>{nf(l.nb_sites)}</td>
      <td style={{ ...td, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{nf(l.heures, 1)}</td>
      <td style={td}>
        {peut ? (
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap", alignItems: "center" }}>
            {!VALIDES.has(l.statut) && l.candidates.length > 0 && (
              <select aria-label={`Courbe pour ${l.plaque}`} value={courbe} onChange={(e) => setCourbe(e.target.value)} style={{ fontSize: 12, padding: "2px 4px" }}>
                <option value="">Courbe…</option>
                {l.candidates.map((c) => <option key={c.curve_id} value={c.curve_id}>{c.modele || c.curve_id}</option>)}
              </select>
            )}
            <input aria-label={`Motif pour ${l.plaque}`} value={motif} onChange={(e) => setMotif(e.target.value)} placeholder="motif (photo plaque…)" style={{ fontSize: 12, padding: "2px 4px", width: 150 }} />
            {!VALIDES.has(l.statut) && l.candidates.length > 0 && (
              <button type="button" disabled={!courbe || !motif.trim() || valider.isPending} onClick={() => valider.mutate()}
                style={{ fontSize: 12, fontWeight: 700, padding: "3px 9px", borderRadius: 6, border: "none", background: FT.blue, color: "#fff", cursor: "pointer", opacity: !courbe || !motif.trim() ? 0.4 : 1 }}>
                Valider pour {l.nb_sites} site{l.nb_sites > 1 ? "s" : ""}
              </button>
            )}
            {(VALIDES.has(l.statut) || l.courbe_validee) && (
              <button type="button" disabled={!motif.trim() || annuler.isPending} onClick={() => annuler.mutate()}
                style={{ fontSize: 12, fontWeight: 700, padding: "3px 9px", borderRadius: 6, border: `1px solid ${FT.borderStrong}`, background: FT.card, cursor: "pointer", opacity: !motif.trim() ? 0.4 : 1 }}>
                Annuler
              </button>
            )}
          </div>
        ) : <span style={{ fontSize: 11.5, color: FT.textSub }}>Lecture seule</span>}
        {msg && <div role="status" style={{ fontSize: 11.5, color: FT.textMid, marginTop: 4 }}>{msg}</div>}
      </td>
    </tr>
  );
}

export function FilePlaquesPanel({ start, end }: { start: string; end: string }) {
  const qc = useQueryClient();
  const [tous, setTous] = useState(false);
  const q = useQuery({ queryKey: ["cph-file-plaques", start, end, tous], queryFn: () => getCphFilePlaques({ start, end, tous }), enabled: !!start && !!end });
  const onChanged = () => {
    qc.invalidateQueries({ queryKey: ["cph-file-plaques"] });
    qc.invalidateQueries({ queryKey: ["cph-period"] });
    qc.invalidateQueries({ queryKey: ["cph-referentiel"] });
    qc.invalidateQueries({ queryKey: ["referentiel-ge"] });
  };
  const d = q.data;
  const th = { padding: "7px 8px", textAlign: "left" as const, fontSize: 10.5, fontWeight: 800, color: FT.textSub, textTransform: "uppercase" as const, letterSpacing: ".04em" };
  return (
    <details style={{ background: FT.card, borderRadius: FT.radius, border: `1px solid ${FT.border}`, boxShadow: FT.shadow, padding: 14 }}>
      <summary style={{ cursor: "pointer", display: "flex", alignItems: "center", gap: 8, fontSize: 14, fontWeight: 800, color: FT.text }}>
        <ListChecks size={16} color={FT.blue} aria-hidden />
        File de validation des modèles par plaque
        {d && <span style={{ fontWeight: 600, color: FT.textMid, fontSize: 12.5 }}>— {nf(d.a_valider)} plaque(s) à valider · {nf(d.sites_concernes)} site(s)</span>}
      </summary>
      <p style={{ fontSize: 12, color: FT.textMid, margin: "8px 0" }}>
        Une validation s'applique à tous les sites qui portent la même plaque ; elle est journalisée et réversible. Ordre : sites puis heures de marche
        de la période, décroissants.
      </p>
      <label style={{ fontSize: 12, color: FT.textMid, display: "inline-flex", gap: 6, alignItems: "center", marginBottom: 8 }}>
        <input type="checkbox" checked={tous} onChange={(e) => setTous(e.target.checked)} /> Afficher aussi les plaques validées ou rejetées
      </label>
      {q.isLoading && <div style={{ fontSize: 12.5, color: FT.textSub }}>Chargement…</div>}
      {q.isError && <div role="alert" style={{ fontSize: 12.5, color: FT.red }}>File non lue : {erreur(q.error)}</div>}
      {d && d.lignes.length === 0 && <div style={{ fontSize: 12.5, color: FT.textSub }}>Aucune plaque à valider.</div>}
      {d && d.lignes.length > 0 && (
        <div style={{ overflowX: "auto", maxHeight: 520 }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
            <thead><tr>
              <th style={th}>Plaque lue</th><th style={th}>Statut</th><th style={th}>Courbes candidates</th>
              <th style={{ ...th, textAlign: "right" }}>Sites</th><th style={{ ...th, textAlign: "right" }}>Heures</th><th style={th}>Action</th>
            </tr></thead>
            <tbody>{d.lignes.map((l) => <Ligne key={l.id} l={l} peut={d.can_validate} onChanged={onChanged} />)}</tbody>
          </table>
        </div>
      )}
    </details>
  );
}
