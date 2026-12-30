// src/features/fuel-tracking/sheets/TargetsFuelGridCard.tsx
// Rubrique « Configuration » : import du fichier « ESCO Senegal — Fuel & Grid Targets » (onglets Akt Inv. Senegal, KPIs par
// site, Senegal grid&fuel). Le target fuel mensuel de chaque site est calculé à l'import et repris dans le Suivi Carburant
// (bloc « Vs TARGET », après Snowflake). Liste par site : typologie et puissance facturées, redevance fuel, target calculé.

import { useEffect, useRef, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileUp, Target } from "lucide-react";
import { getTargetsCalc, uploadStockImport, type TargetCalcSite, type TargetCalcStatut } from "@/services/fuelTracking";
import { Card, Pager, SheetTitle } from "../ui";
import { FT } from "../theme";
import { actionBtn, Dash, fmtDateTime, Num, tdStyle, thStyle } from "./stockRegistryUi";

const STATUT: Record<TargetCalcStatut, { label: string; color: string; bg: string }> = {
  target: { label: "Target calculé", color: FT.green, bg: "rgba(22,163,74,.10)" },
  non_facturee: { label: "Pas de target (redevance 0, hors KPIs / New Target)", color: FT.textMid, bg: FT.slateL },
  non_calculable: { label: "Non calculable", color: FT.orange, bg: "rgba(234,88,12,.10)" },
};

const IMPORT_STATUS: Record<string, { label: string; color: string }> = {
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

const fmtDay = (v: string | null | undefined) => (v ? new Date(`${v.slice(0, 10)}T00:00:00`).toLocaleDateString("fr-FR") : null);

function Methode({ s }: { s: TargetCalcSite }) {
  if (!s.methode) return <Dash reason={s.motif} />;
  return <span title={s.methode}>{s.methode.startsWith("New Target") ? "New Target Senegal" : s.methode.startsWith("KPIs") ? "KPIs par site" : "Abaque"}</span>;
}

export function TargetsFuelGridCard() {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [q, setQ] = useState("");
  const [qDebounced, setQDebounced] = useState("");
  const [filtre, setFiltre] = useState<"tous" | TargetCalcStatut>("tous");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => { setQDebounced(q.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const list = useQuery({
    queryKey: ["targets-calcules", qDebounced, filtre, page],
    queryFn: () => getTargetsCalc({ q: qDebounced || undefined, filtre, page, limit: 50 }),
    placeholderData: keepPreviousData,
  });
  const send = useMutation({
    mutationFn: (f: File) => uploadStockImport(f, "TARGET_FUEL"),
    onSuccess: () => {
      setFile(null);
      if (input.current) input.current.value = "";
      setPage(1);
      qc.invalidateQueries({ queryKey: ["targets-calcules"] });
      qc.invalidateQueries({ queryKey: ["stock-imports"] });
      qc.invalidateQueries({ queryKey: ["consommations"] });   // le Suivi Carburant relit le target
    },
  });
  const last = send.data;
  const f = list.data?.fichier ?? null;
  const rows = list.data?.data ?? [];

  return (
    <Card>
      <SheetTitle
        icon={<Target size={17} />}
        title="Configuration — Targets Fuel & Grid (target fuel par site)"
        subtitle="Importer le fichier « ESCO Senegal — Fuel & Grid Targets » (onglets Akt Inv. Senegal, KPIs par site, Senegal grid&fuel, New Target Senegal). Target annuel ÷ 12, dans cet ordre : 1. onglet « KPIs par site », 2. onglet « New Target Senegal » (ces deux onglets quelle que soit la redevance fuel), 3. abaque si la « Redevance Fuel facturée » est « Oui ». Redevance « 0 » hors KPIs / New Target : pas de target. Même résultat que la colonne « Reference Monthly Fuel Targets » du closing. Repris dans le Suivi Carburant, bloc « Vs TARGET » (KPIs / New Target en premier, puis Snowflake). Le fichier le plus récent (Date Facture) fait foi."
      />
      <div style={{ marginTop: 16, display: "grid", gap: 12 }}>
        <label htmlFor="targets-file" style={{ position: "relative", display: "flex", alignItems: "center", gap: 12, padding: "16px", borderRadius: FT.radius,
          border: `1.5px dashed ${FT.borderStrong}`, background: FT.cardAlt, cursor: "pointer" }}>
          <FileUp size={22} color={FT.navy} />
          <span style={{ fontSize: 13.5, color: FT.text }}>{file ? <strong>{file.name}</strong> : <>Choisir le fichier Fuel &amp; Grid Targets (.xlsx, .xlsm, .xlsb)</>}</span>
          <input id="targets-file" ref={input} type="file" accept=".xlsx,.xlsm,.xlsb" aria-label="Fichier Fuel & Grid Targets à importer"
            onChange={(e) => { setFile(e.target.files?.[0] ?? null); send.reset(); }}
            style={{ position: "absolute", width: 1, height: 1, padding: 0, margin: -1, overflow: "hidden", clip: "rect(0 0 0 0)", border: 0 }} />
        </label>
        <div>
          <button type="button" style={{ ...actionBtn(), opacity: !file || send.isPending ? 0.55 : 1 }} disabled={!file || send.isPending}
            onClick={() => file && send.mutate(file)}>
            {send.isPending ? "Import en cours…" : "Importer le fichier de targets"}
          </button>
        </div>
        {send.isError && <div role="alert" style={{ color: FT.red, fontSize: 13 }}>{errorText(send.error)}</div>}
        {last?.summary?.archive_remise === true ? <div role="status" style={{ fontSize: 13, color: FT.green }}>{last.status_message}</div> : last && (
          <div role="status" style={{ fontSize: 13, color: IMPORT_STATUS[last.status]?.color ?? FT.text }}>
            {IMPORT_STATUS[last.status]?.label ?? last.status} : {last.rows_total} site(s) lu(s).
            {last.status_message ? ` ${last.status_message}` : ""}
          </div>
        )}

        {list.isError && <div role="alert" style={{ color: FT.red, fontSize: 13 }}>Liste des targets indisponible.</div>}
        {list.isSuccess && !f && (
          <div style={{ fontSize: 13, color: FT.textMid }}>Aucun fichier de targets importé : le bloc « Vs TARGET » utilise Snowflake, sinon le fichier de clôture.</div>
        )}
        {f && (
          <>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 18px", fontSize: 12.5, color: FT.textMid }}>
              <span>En vigueur : <strong style={{ color: FT.text }}>{f.file_name}</strong></span>
              <span>Date facture : <strong style={{ color: FT.text }}>{fmtDay(f.date_facture) ?? "—"}</strong></span>
              <span>Importé le {fmtDateTime(f.received_at, true)}</span>
              <span>{f.sites ?? 0} sites · <strong style={{ color: FT.green }}>{(f.targets_new ?? 0) + (f.targets_kpis ?? 0) + (f.targets_abaque ?? 0)}</strong> targets calculés
                ({f.targets_kpis ?? 0} KPIs{f.targets_kpis_sans_redevance ? ` dont ${f.targets_kpis_sans_redevance} sans redevance fuel` : ""}, {f.targets_new ?? 0} New Target{f.targets_new_sans_redevance ? ` dont ${f.targets_new_sans_redevance} sans redevance fuel` : ""}, {f.targets_abaque ?? 0} abaque) · {f.redevance_non_facturee ?? 0} redevance 0 hors KPIs / New Target
                {f.onglet_new_target === false ? <> · <strong style={{ color: FT.orange }}>onglet « New Target Senegal » absent</strong></> : null}
                {f.non_calculables ? <> · <strong style={{ color: FT.orange }}>{f.non_calculables}</strong> non calculable(s)</> : null}
                {f.sites_inconnus ? ` · ${f.sites_inconnus} site(s) inconnu(s) de Gestion des sites` : ""}</span>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un site…" aria-label="Rechercher un site"
                style={{ padding: "7px 10px", borderRadius: FT.radiusSm, border: `1px solid ${FT.borderStrong}`, fontSize: 13, minWidth: 200 }} />
              <select value={filtre} onChange={(e) => { setFiltre(e.target.value as typeof filtre); setPage(1); }} aria-label="Filtrer par statut"
                style={{ padding: "7px 10px", borderRadius: FT.radiusSm, border: `1px solid ${FT.borderStrong}`, fontSize: 13 }}>
                <option value="tous">Tous les sites</option>
                <option value="target">Target calculé</option>
                <option value="non_facturee">Pas de target (redevance 0)</option>
                <option value="non_calculable">Non calculable</option>
              </select>
              <span style={{ fontSize: 12, color: FT.textSub }}>{list.data?.pagination.total ?? 0} site(s)</span>
            </div>
            <div style={{ overflowX: "auto", maxHeight: 520, border: `1px solid ${FT.border}`, borderRadius: FT.radiusSm }}>
              <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 12.5 }}>
                <thead>
                  <tr>
                    {["Site ID", "Typologie facturée", "Puissance facturée", "Redevance Fuel facturée", "Statut", "Méthode", "Target annuel [L/an]", "Target mensuel [L/mois]", "Motif / alertes"]
                      .map((h) => <th key={h} style={thStyle}>{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((s) => {
                    const st = STATUT[s.statut];
                    const note = [s.statut === "target" ? null : s.motif, ...s.alertes].filter(Boolean).join(" · ");
                    return (
                      <tr key={s.site_id_fichier}>
                        <td style={{ ...tdStyle, fontWeight: 700, whiteSpace: "nowrap" }} title={s.site_connu ? undefined : "Site absent de Gestion des sites"}>
                          {s.site_id}{!s.site_connu && <span style={{ color: FT.orange }}> *</span>}
                        </td>
                        <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>{s.typologie_facturee ?? <Dash reason="Typologie facturée vide dans le fichier" />}</td>
                        <td style={tdStyle}><Num value={s.puissance_facturee} reason="Puissance facturée vide dans le fichier" /></td>
                        <td style={tdStyle}>{s.redevance_fuel ?? <Dash reason="Case vide dans le fichier" />}</td>
                        <td style={tdStyle}>
                          <span style={{ display: "inline-block", padding: "2px 8px", borderRadius: 999, fontSize: 11.5, fontWeight: 700, color: st.color, background: st.bg, whiteSpace: "nowrap" }}>{st.label}</span>
                        </td>
                        <td style={tdStyle}><Methode s={s} /></td>
                        <td style={tdStyle}><Num value={s.target_annuel_l} reason={s.motif} /></td>
                        <td style={tdStyle}><Num value={s.target_mensuel_l} digits={2} reason={s.motif} /></td>
                        <td style={{ ...tdStyle, textAlign: "left", color: FT.textMid, fontSize: 12, minWidth: 220 }}>{note || <Dash />}</td>
                      </tr>
                    );
                  })}
                  {rows.length === 0 && (
                    <tr><td colSpan={9} style={{ ...tdStyle, color: FT.textSub }}>{list.isFetching ? "Chargement…" : "Aucun site ne correspond."}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            {list.data && list.data.pagination.totalPages > 1 && (
              <Pager page={list.data.pagination.page} totalPages={list.data.pagination.totalPages} hasPrev={list.data.pagination.hasPrev}
                hasNext={list.data.pagination.hasNext} onPrev={() => setPage((p) => Math.max(1, p - 1))} onNext={() => setPage((p) => p + 1)} />
            )}
          </>
        )}
      </div>
    </Card>
  );
}
