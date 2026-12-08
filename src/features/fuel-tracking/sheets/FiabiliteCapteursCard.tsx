// src/features/fuel-tracking/sheets/FiabiliteCapteursCard.tsx
// Rubrique « Configuration » : import du fichier « Fiabilité capteurs » du Fuel Manager (Site Id, Site name, fuel sensor fiable
// Oui/Non, débitmètre fiable Oui/Non). Règle du 02/12/2026 : le Fuel Sensor n'est retenu pour les stocks et le compteur que si son
// statut est « Oui », sinon relevé ENOC, sinon relevé de terrain. Le dernier fichier importé fait foi.

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Gauge, FileUp } from "lucide-react";
import { getStockImports, uploadStockImport } from "@/services/fuelTracking";
import { Card, SheetTitle } from "../ui";
import { FT } from "../theme";
import { actionBtn, fmtDateTime, tdStyle, thStyle } from "./stockRegistryUi";

const STATUS: Record<string, { label: string; color: string }> = {
  ACCEPTED: { label: "Importé", color: FT.green },
  VALIDATION_REQUIRED: { label: "Importé (avertissements)", color: FT.orange },
  PROCESSING: { label: "En cours", color: FT.blue },
  RECEIVED: { label: "Reçu", color: FT.blue },
  REJECTED: { label: "Rejeté", color: FT.red },
  FAILED: { label: "Échec", color: FT.red },
};

function errorText(e: unknown) {
  const r = (e as { response?: { status?: number; data?: { detail?: string } } })?.response;
  if (r?.status === 403) return "Import réservé aux rôles admin et manager.";
  return r?.data?.detail ?? "Import impossible.";
}

export function FiabiliteCapteursCard() {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const lots = useQuery({ queryKey: ["stock-imports", "FIABILITE_CAPTEURS"], queryFn: () => getStockImports({ source_type: "FIABILITE_CAPTEURS", limit: 5 }) });
  const send = useMutation({
    mutationFn: (f: File) => uploadStockImport(f, "FIABILITE_CAPTEURS"),
    onSuccess: () => {
      setFile(null);
      if (input.current) input.current.value = "";
      qc.invalidateQueries({ queryKey: ["stock-imports"] });
      qc.invalidateQueries({ queryKey: ["consommations"] });   // le Suivi Conso relit les statuts (stock retenu)
    },
  });
  const last = send.data;
  const stats = (last?.summary ?? {}) as { stats?: Record<string, number> } & Record<string, unknown>;
  const s = (stats.stats ?? stats) as Record<string, number>;

  return (
    <Card>
      <SheetTitle
        icon={<Gauge size={17} />}
        title="Configuration — Fiabilité des capteurs (Fuel Sensor, débitmètre)"
        subtitle="Fichier du Fuel Manager (ex. « ESCO_SN_Fuel_Sensor_Level_Status ») : Site ID, Site Name, « Données Fuel Sensor Fiables » (OUI / NON / NON INSTALLE), et si présents niveau, dernière donnée reçue et statut du débitmètre (Oui/Non). Le statut s'affiche dans le Suivi Conso (colonne « Données Fuel Sensor fiables »). Règle du 02/12/2026 : pour les stocks initial et final et le compteur, le Fuel Sensor (Snowflake) n'est retenu que si son statut est « Oui » ; sinon relevé ENOC, sinon relevé de terrain. Sans fichier, aucun Fuel Sensor n'est retenu. Le dernier fichier importé remplace le précédent ; une valeur autre que Oui / Non est rejetée."
      />
      <div style={{ marginTop: 16, display: "grid", gap: 12 }}>
        <label htmlFor="fiab-capteurs-file" style={{ position: "relative", display: "flex", alignItems: "center", gap: 12, padding: "16px", borderRadius: FT.radius,
          border: `1.5px dashed ${FT.borderStrong}`, background: FT.cardAlt, cursor: "pointer" }}>
          <FileUp size={22} color={FT.navy} />
          <span style={{ fontSize: 13.5, color: FT.text }}>{file ? <strong>{file.name}</strong> : <>Choisir le fichier Fiabilité capteurs (.xlsx, .xlsm)</>}</span>
          <input id="fiab-capteurs-file" ref={input} type="file" accept=".xlsx,.xlsm" aria-label="Fichier Fiabilité capteurs à importer"
            onChange={(e) => { setFile(e.target.files?.[0] ?? null); send.reset(); }}
            style={{ position: "absolute", width: 1, height: 1, padding: 0, margin: -1, overflow: "hidden", clip: "rect(0 0 0 0)", border: 0 }} />
        </label>
        <div>
          <button type="button" style={{ ...actionBtn(), opacity: !file || send.isPending ? 0.55 : 1 }} disabled={!file || send.isPending}
            onClick={() => file && send.mutate(file)}>
            {send.isPending ? "Import en cours…" : "Importer la fiabilité des capteurs"}
          </button>
        </div>
        {send.isError && <div role="alert" style={{ color: FT.red, fontSize: 13 }}>{errorText(send.error)}</div>}
        {last && (
          <div role="status" style={{ fontSize: 13, color: STATUS[last.status]?.color ?? FT.text }}>
            {STATUS[last.status]?.label ?? last.status} : {last.rows_total} ligne(s) lue(s)
            {typeof s.fuel_sensor_oui === "number" ? ` — Fuel Sensor : ${s.fuel_sensor_oui} OUI, ${s.fuel_sensor_non - (s.fuel_sensor_non_installe ?? 0)} NON, ${s.fuel_sensor_non_installe ?? 0} NON INSTALLÉ, ${s.fuel_sensor_vide} vide(s)` : ""}
            {typeof s.debitmetre_oui === "number" && (s.debitmetre_oui + s.debitmetre_non) > 0 ? ` — débitmètre : ${s.debitmetre_oui} Oui, ${s.debitmetre_non} Non, ${s.debitmetre_vide} vide(s)` : ""}
            {last.rows_rejected ? `, ${last.rows_rejected} ligne(s) rejetée(s) (valeur autre que Oui / Non)` : ""}
            {last.rows_warning ? `, ${last.rows_warning} avertissement(s) (site inconnu ou doublon)` : ""}.
            {last.status_message ? ` ${last.status_message}` : ""}
          </div>
        )}
        {(lots.data?.data ?? []).length > 0 && (
          <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 12.5 }}>
            <thead><tr>{["Fichier", "Reçu le", "Statut", "Lignes", "Rejetées", "Avertissements"].map((h) => <th key={h} style={thStyle}>{h}</th>)}</tr></thead>
            <tbody>
              {lots.data!.data.map((b, i) => (
                <tr key={b.id}>
                  <td style={tdStyle}>{b.file_name}{i === 0 && <span style={{ color: FT.green, marginLeft: 6, fontWeight: 700 }}>· en vigueur</span>}</td>
                  <td style={tdStyle}>{fmtDateTime(b.received_at)}</td>
                  <td style={{ ...tdStyle, color: STATUS[b.status]?.color }}>{STATUS[b.status]?.label ?? b.status}</td>
                  <td style={tdStyle}>{b.rows_total}</td>
                  <td style={tdStyle}>{b.rows_rejected}</td>
                  <td style={tdStyle}>{b.rows_warning}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Card>
  );
}
