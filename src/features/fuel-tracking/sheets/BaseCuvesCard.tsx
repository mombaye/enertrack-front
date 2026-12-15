// src/features/fuel-tracking/sheets/BaseCuvesCard.tsx
// Rubrique « Configuration » : import du fichier « Base cuves » (Base GE VF7, onglet Liste, blocs Dimension Cuve #1 / #2).
// Le dernier fichier fait foi pour les cuves qu'il décrit ; un site sans cuve dans le fichier garde ses anciennes cuves
// (décision du 15/12/2026). Même import que le type BASE_CUVES de Suivis Stock > Imports stock.

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Cylinder, FileUp } from "lucide-react";
import { getStockImports, relaunchStockImport, uploadStockImport } from "@/services/fuelTracking";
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
  if (r?.status === 403) return "Import et relance réservés aux rôles admin et manager.";
  return r?.data?.detail ?? "Opération impossible.";
}

export function BaseCuvesCard() {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const lots = useQuery({ queryKey: ["stock-imports", "BASE_CUVES"], queryFn: () => getStockImports({ source_type: "BASE_CUVES", limit: 5 }) });
  const send = useMutation({
    mutationFn: (f: File) => uploadStockImport(f, "BASE_CUVES"),
    onSuccess: () => {
      setFile(null);
      if (input.current) input.current.value = "";
      qc.invalidateQueries({ queryKey: ["stock-imports"] });
      qc.invalidateQueries({ queryKey: ["stock-registry"] });   // cuves et relevés reconvertis
      qc.invalidateQueries({ queryKey: ["consommations"] });
    },
  });
  // Relance tracée d'un lot (copie archivée retraitée avec le code en vigueur) : même effet qu'un réimport, sans doublon refusé
  const relaunch = useMutation({
    mutationFn: (id: number) => relaunchStockImport(id, "Relance depuis Configuration (Base cuves)"),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["stock-imports"] });
      qc.invalidateQueries({ queryKey: ["stock-registry"] });
      qc.invalidateQueries({ queryKey: ["consommations"] });
    },
  });
  const last = relaunch.data ?? send.data;
  const lotsData = lots.data?.data ?? [];
  const enVigueur = lotsData.find((b) => b.status !== "REJECTED" && b.status !== "FAILED")?.id;
  const stats = (last?.summary ?? {}) as { stats?: Record<string, number> } & Record<string, unknown>;
  const s = (stats.stats ?? stats) as Record<string, number>;

  return (
    <Card>
      <SheetTitle
        icon={<Cylinder size={17} />}
        title="Configuration — Base cuves (dimensions des cuves par site)"
        subtitle="Importer le fichier Base GE à jour (onglet « Liste », blocs « Dimension Cuve #1 » et « Dimension Cuve #2 ») : forme et cotes de chaque cuve servent à convertir les relevés en cm en litres. Le dernier fichier fait foi pour les cuves qu'il décrit ; un site sans cuve dans le fichier garde ses anciennes cuves ; une cuve corrigée à la main dans « Cuves à traiter » n'est jamais modifiée. Les relevés des sites modifiés sont reconvertis après l'import."
      />
      <div style={{ marginTop: 16, display: "grid", gap: 12 }}>
        <label htmlFor="base-cuves-file" style={{ position: "relative", display: "flex", alignItems: "center", gap: 12, padding: "16px", borderRadius: FT.radius,
          border: `1.5px dashed ${FT.borderStrong}`, background: FT.cardAlt, cursor: "pointer" }}>
          <FileUp size={22} color={FT.navy} />
          <span style={{ fontSize: 13.5, color: FT.text }}>{file ? <strong>{file.name}</strong> : <>Choisir le fichier Base GE à jour pour les cuves (.xlsx, .xlsm)</>}</span>
          <input id="base-cuves-file" ref={input} type="file" accept=".xlsx,.xlsm" aria-label="Fichier Base cuves à importer"
            onChange={(e) => { setFile(e.target.files?.[0] ?? null); send.reset(); relaunch.reset(); }}
            style={{ position: "absolute", width: 1, height: 1, padding: 0, margin: -1, overflow: "hidden", clip: "rect(0 0 0 0)", border: 0 }} />
        </label>
        <div>
          <button type="button" style={{ ...actionBtn("blue", !file || send.isPending), padding: "7px 14px", fontSize: 13 }} disabled={!file || send.isPending}
            onClick={() => { relaunch.reset(); if (file) send.mutate(file); }}>
            {send.isPending ? "Import en cours…" : "Importer les cuves"}
          </button>
        </div>
        {send.isError && <div role="alert" style={{ color: FT.red, fontSize: 13 }}>{errorText(send.error)}</div>}
        {relaunch.isError && <div role="alert" style={{ color: FT.red, fontSize: 13 }}>{errorText(relaunch.error)}</div>}
        {last && (
          <div role="status" style={{ fontSize: 13, color: STATUS[last.status]?.color ?? FT.text }}>
            {STATUS[last.status]?.label ?? last.status} : {last.rows_total} ligne(s) lue(s)
            {typeof s.sites_avec_cuve === "number" ? `, ${s.sites_avec_cuve} site(s) avec cuve décrite` : ""}
            {typeof s.cuves_creees === "number" ? ` — cuves créées ${s.cuves_creees}, mises à jour ${s.cuves_mises_a_jour ?? 0}, désactivées ${s.cuves_desactivees ?? 0}` : ""}
            {s.sites_sans_cuve_gardes ? `, ${s.sites_sans_cuve_gardes} site(s) sans cuve dans le fichier (anciennes cuves gardées)` : ""}
            {s.ecarts_cuve_validee_humain ? `, ${s.ecarts_cuve_validee_humain} cuve(s) corrigée(s) à la main non modifiée(s)` : ""}
            {typeof s["relevés_reconvertis"] === "number" ? `, ${s["relevés_reconvertis"]} relevé(s) reconverti(s)` : ""}
            {last.rows_warning ? `, ${last.rows_warning} avertissement(s) (site inconnu, doublon, écart avec une cuve corrigée)` : ""}.
            {last.status_message ? ` ${last.status_message}` : ""}
          </div>
        )}
        {lotsData.length > 0 && (
          <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 12.5 }}>
            <thead><tr>{["Fichier", "Reçu le", "Statut", "Lignes", "Avertissements", "Action"].map((h) => <th key={h} style={thStyle}>{h}</th>)}</tr></thead>
            <tbody>
              {lotsData.map((b) => (
                <tr key={b.id}>
                  <td style={tdStyle}>{b.file_name}{b.id === enVigueur && <span style={{ color: FT.green, marginLeft: 6, fontWeight: 700 }}>· en vigueur</span>}</td>
                  <td style={tdStyle}>{fmtDateTime(b.received_at)}</td>
                  <td style={{ ...tdStyle, color: STATUS[b.status]?.color }}>{STATUS[b.status]?.label ?? b.status}</td>
                  <td style={tdStyle}>{b.rows_total}</td>
                  <td style={tdStyle}>{b.rows_warning}</td>
                  <td style={tdStyle}>
                    {b.status !== "REJECTED" && b.status !== "FAILED" && (
                      <button type="button" style={{ ...actionBtn("orange", relaunch.isPending), opacity: relaunch.isPending ? 0.55 : 1 }}
                        disabled={relaunch.isPending || send.isPending} aria-label={`Relancer le fichier ${b.file_name}`}
                        title="Retraite la copie archivée de ce fichier avec les règles en vigueur (aucun réimport nécessaire)"
                        onClick={() => {
                          if (window.confirm(`Relancer le traitement de « ${b.file_name} » ? Le fichier archivé est relu avec les règles en vigueur et devient le fichier en vigueur.`)) {
                            send.reset();
                            relaunch.mutate(b.id);
                          }
                        }}>
                        {relaunch.isPending && relaunch.variables === b.id ? "Relance…" : "Relancer"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Card>
  );
}
