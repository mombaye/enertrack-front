// src/features/fuel-tracking/sheets/GardiennageCard.tsx
// Rubrique « Configuration » : import des fichiers des sociétés de gardiennage (Loliforce, SCSS). Règle du 09/12/2026 : pour les
// mois sans fichier de clôture (novembre 2026 et après), leurs relevés (niveau de cuve, compteur horaire) comptent pour le stock
// final et s'affichent avec la source « Sociétés de gardiennage ». Les bilans des mois touchés sont recalculés après l'import, et la
// chaîne comptable du mois ouvert (conso déclarée) aussi : l'écran dit si ce calcul est en cours, fait, ou pourquoi il n'a pas eu lieu.

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileUp, ShieldCheck } from "lucide-react";
import { getStockImports, uploadStockImport, type StockImportBatch } from "@/services/fuelTracking";
import { Card, SheetTitle } from "../ui";
import { FT } from "../theme";
import { actionBtn, fmtDateTime, tdStyle, thStyle } from "./stockRegistryUi";

type Provider = "LOLIFORCE" | "SCSS";
const PROVIDERS: Array<{ key: Provider; label: string }> = [
  { key: "LOLIFORCE", label: "Loliforce" },
  { key: "SCSS", label: "SCSS" },
];

const STATUS: Record<string, { label: string; color: string }> = {
  ACCEPTED: { label: "Importé", color: FT.green },
  VALIDATION_REQUIRED: { label: "Importé (avertissements)", color: FT.orange },
  PROCESSING: { label: "En cours", color: FT.blue },
  RECEIVED: { label: "Reçu", color: FT.blue },
  REJECTED: { label: "Rejeté", color: FT.red },
  FAILED: { label: "Échec", color: FT.red },
};

type Recalc = { statut?: string; mois_a_recalculer?: string[]; mois_total?: number; mois_faits?: number; motif?: string };
const recalcOf = (b: StockImportBatch | undefined) => ((b?.summary ?? {}) as { recalcul_bilans?: Recalc }).recalcul_bilans;
const moisFr = (m: string) => m.split("-").reverse().join("/");
type Chaine = { statut?: "EN_ATTENTE" | "EN_COURS" | "TERMINE" | "INCOMPLET" | "ECHEC" | "NON_LANCE"; mois?: string; demande_le?: string; debut?: string; fin?: string; motif?: string | null };
const chaineOf = (b: StockImportBatch | undefined) => ((b?.summary ?? {}) as { chaine_comptable?: Chaine }).chaine_comptable;
const CHAINE_MAX_MS = 2 * 3600_000;   // au-delà, le calcul a été interrompu (serveur redémarré) : jamais « en cours » pour toujours
const chaineEnCours = (c: Chaine | undefined) =>
  (c?.statut === "EN_ATTENTE" || c?.statut === "EN_COURS") && Date.now() - new Date(c.debut ?? c.demande_le ?? 0).getTime() < CHAINE_MAX_MS;

/** « Chaîne comptable de décembre : calculée le 05/01/2027 à 10:42 », ou le motif si elle n'a pas été calculée. */
export function chaineText(c: Chaine | undefined): string | null {
  if (!c?.statut) return null;
  const titre = `Chaîne comptable${c.mois ? ` de ${new Date(`${c.mois}-01T00:00:00`).toLocaleDateString("fr-FR", { month: "long" })}` : ""}`.replace(/ de (?=[ao])/, " d'");
  const motif = c.motif ? ` (${c.motif})` : "";
  if (c.statut === "TERMINE" && c.fin) {
    const d = new Date(c.fin);
    return `${titre} : calculée le ${d.toLocaleDateString("fr-FR")} à ${d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;
  }
  if (c.statut === "INCOMPLET") return `${titre} : calcul incomplet${motif}`;
  if (c.statut === "ECHEC" || c.statut === "NON_LANCE") return `${titre} : pas recalculée${motif}`;
  if (!chaineEnCours(c)) return `${titre} : calcul interrompu, relevés repris au calcul de la nuit`;
  return c.statut === "EN_COURS" ? `${titre} : calcul en cours` : `${titre} : calcul en attente${motif}`;
}

function recalcText(r: Recalc | undefined): string | null {
  if (!r?.statut) return null;
  if (r.statut === "EN_ATTENTE") return `Recalcul des bilans en attente (${(r.mois_a_recalculer ?? []).map(moisFr).join(", ")})`;
  if (r.statut === "EN_COURS") return `Recalcul des bilans en cours (${r.mois_faits ?? 0}/${r.mois_total ?? "?"} mois)`;
  if (r.statut === "TERMINE") return "Bilans recalculés";
  if (r.statut === "ECHEC") return `Échec du recalcul des bilans${r.motif ? ` : ${r.motif}` : ""}`;
  return null;
}

function errorText(e: unknown) {
  const r = (e as { response?: { status?: number; data?: { detail?: string } } })?.response;
  if (r?.status === 403) return "Import réservé aux rôles admin et manager.";
  return r?.data?.detail ?? "Import impossible.";
}

const guess = (name: string): Provider | null => (/scss/i.test(name) ? "SCSS" : /loli/i.test(name) ? "LOLIFORCE" : null);

export function GardiennageCard() {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [provider, setProvider] = useState<Provider>("LOLIFORCE");
  const enCours = (b: StockImportBatch) => ["EN_ATTENTE", "EN_COURS"].includes(recalcOf(b)?.statut ?? "") || chaineEnCours(chaineOf(b));
  const lots = useQuery({
    queryKey: ["stock-imports", "GARDIENNAGE"],
    queryFn: async () => {
      const [a, b] = await Promise.all(PROVIDERS.map((p) => getStockImports({ source_type: p.key, limit: 5 })));
      return [...(a.data ?? []), ...(b.data ?? [])].sort((x, y) => String(y.received_at).localeCompare(String(x.received_at))).slice(0, 8);
    },
    refetchInterval: (q) => ((q.state.data ?? []).some(enCours) ? 10_000 : false),   // suivi du recalcul des bilans
  });
  const send = useMutation({
    mutationFn: (f: File) => uploadStockImport(f, provider),
    onSuccess: () => {
      setFile(null);
      if (input.current) input.current.value = "";
      qc.invalidateQueries({ queryKey: ["stock-imports"] });
    },
  });
  const last = send.data ? (lots.data ?? []).find((b) => b.id === send.data!.id) ?? send.data : undefined;
  const termine = recalcOf(last)?.statut === "TERMINE";
  useEffect(() => {
    if (termine) qc.invalidateQueries({ queryKey: ["consommations"] });   // le Suivi Conso relit les bilans recalculés
  }, [termine, qc]);
  const chaineFaite = chaineOf(last)?.statut === "TERMINE";
  useEffect(() => {
    if (chaineFaite) for (const k of ["consommations", "fuel-chaine", "fuel-bilans-terrain"]) qc.invalidateQueries({ queryKey: [k] });   // écrans de clôture relus
  }, [chaineFaite, qc]);
  const s = ((last?.summary ?? {}) as { stats?: Record<string, unknown> } & Record<string, unknown>);
  const st = (s.stats ?? s) as Record<string, unknown>;

  return (
    <Card>
      <SheetTitle
        icon={<ShieldCheck size={17} />}
        title="Configuration — Relevés des sociétés de gardiennage (Loliforce, SCSS)"
        subtitle="Fichiers des remontées carburant des sociétés de gardiennage : Site ID, relevé en cm ou en litres, compteur horaire, date de relevé (une feuille par zone, blocs « SEMAINE n » acceptés). Règle du 09/12/2026 : pour les mois sans fichier de clôture (novembre 2026 et après), ces relevés comptent pour le stock final, au jour de la Date de Relevé Finale du site, et s'affichent avec la source « Sociétés de gardiennage ». Le même jour, le relevé ENOC le plus récent passe avant. Un relevé en cm n'est converti en litres que si la cuve du site a un abaque validé. Les bilans des mois touchés et la chaîne comptable du mois ouvert (conso déclarée) sont recalculés automatiquement après l'import ; un fichier déjà importé n'est jamais compté deux fois."
      />
      <div style={{ marginTop: 16, display: "grid", gap: 12 }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 13, color: FT.textMid }}>Société :</span>
          {PROVIDERS.map((p) => (
            <button key={p.key} type="button" aria-pressed={provider === p.key} onClick={() => { setProvider(p.key); send.reset(); }}
              style={{ ...actionBtn(provider === p.key ? "blue" : "slate"), fontWeight: provider === p.key ? 700 : 500 }}>
              {p.label}
            </button>
          ))}
        </div>
        <label htmlFor="gardiennage-file" style={{ position: "relative", display: "flex", alignItems: "center", gap: 12, padding: "16px", borderRadius: FT.radius,
          border: `1.5px dashed ${FT.borderStrong}`, background: FT.cardAlt, cursor: "pointer" }}>
          <FileUp size={22} color={FT.navy} />
          <span style={{ fontSize: 13.5, color: FT.text }}>{file ? <strong>{file.name}</strong> : <>Choisir le fichier {PROVIDERS.find((p) => p.key === provider)!.label} (.xlsx, .xlsm, .xlsb)</>}</span>
          <input id="gardiennage-file" ref={input} type="file" accept=".xlsx,.xlsm,.xlsb" aria-label="Fichier de la société de gardiennage à importer"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              setFile(f);
              const g = f ? guess(f.name) : null;
              if (g) setProvider(g);
              send.reset();
            }}
            style={{ position: "absolute", width: 1, height: 1, padding: 0, margin: -1, overflow: "hidden", clip: "rect(0 0 0 0)", border: 0 }} />
        </label>
        <div>
          <button type="button" style={{ ...actionBtn(), opacity: !file || send.isPending ? 0.55 : 1 }} disabled={!file || send.isPending}
            onClick={() => file && send.mutate(file)}>
            {send.isPending ? "Import en cours…" : `Importer le fichier ${PROVIDERS.find((p) => p.key === provider)!.label}`}
          </button>
        </div>
        {send.isError && <div role="alert" style={{ color: FT.red, fontSize: 13 }}>{errorText(send.error)}</div>}
        {last && (
          <div role="status" style={{ fontSize: 13, color: STATUS[last.status]?.color ?? FT.text }}>
            {STATUS[last.status]?.label ?? last.status} : {last.rows_total} ligne(s) lue(s)
            {typeof st.observations_creees === "number" ? `, ${st.observations_creees} relevé(s) enregistré(s)` : ""}
            {last.rows_duplicate ? `, ${last.rows_duplicate} déjà importée(s)` : ""}
            {last.rows_rejected ? `, ${last.rows_rejected} rejetée(s) (site inconnu, date ou niveau illisible)` : ""}
            {last.rows_warning ? `, ${last.rows_warning} avec avertissement(s)` : ""}.
            {last.status_message ? ` ${last.status_message}` : ""}
            {recalcText(recalcOf(last)) ? <div style={{ marginTop: 4, color: FT.textMid }}>{recalcText(recalcOf(last))}</div> : null}
            {chaineText(chaineOf(last)) ? <div style={{ marginTop: 4, color: FT.textMid }}>{chaineText(chaineOf(last))}</div> : null}
          </div>
        )}
        {(lots.data ?? []).length > 0 && (
          <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 12.5 }}>
            <thead><tr>{["Société", "Fichier", "Reçu le", "Statut", "Lignes", "Rejetées", "Avertissements", "Bilans"].map((h) => <th key={h} style={thStyle}>{h}</th>)}</tr></thead>
            <tbody>
              {lots.data!.map((b) => (
                <tr key={b.id}>
                  <td style={tdStyle}>{PROVIDERS.find((p) => p.key === b.source_type)?.label ?? b.source_type}</td>
                  <td style={tdStyle}>{b.file_name}</td>
                  <td style={tdStyle}>{fmtDateTime(b.received_at)}</td>
                  <td style={{ ...tdStyle, color: STATUS[b.status]?.color }}>{STATUS[b.status]?.label ?? b.status}</td>
                  <td style={tdStyle}>{b.rows_total}</td>
                  <td style={tdStyle}>{b.rows_rejected}</td>
                  <td style={tdStyle}>{b.rows_warning}</td>
                  <td style={tdStyle}>{[recalcText(recalcOf(b)), chaineText(chaineOf(b))].filter(Boolean).map((t) => <div key={t}>{t}</div>)}
                    {!recalcOf(b)?.statut && !chaineOf(b)?.statut ? "—" : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Card>
  );
}
