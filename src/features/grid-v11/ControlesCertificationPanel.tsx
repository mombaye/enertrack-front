// src/features/grid-v11/ControlesCertificationPanel.tsx
// Contrôles de certification du dossier v1.1 (C01…C27) d'une campagne, avec le taux de couverture
// publié à côté du taux de conformité (CE-29). Section de l'écran Certification.
import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { getCertBatchControles, type CertControleAnomalie, type CertControleLigne } from "@/services/certification";
import { asList, card, Info, Kpi, pct, td, th } from "./ui";

export default function ControlesCertificationPanel({ batchId }: { batchId: number }) {
  // Ouvert d'office quand on arrive par le lien /certification#controles.
  const { hash } = useLocation();
  const [open, setOpen] = useState(hash === "#controles");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (hash === "#controles") ref.current?.scrollIntoView?.({ block: "start" }); }, [hash]);
  const [code, setCode] = useState("");
  const q = useQuery({ queryKey: ["cert-controles", batchId], queryFn: () => getCertBatchControles(batchId), enabled: open });
  const d = q.data;
  const lignes = asList<CertControleLigne>(d?.par_code);
  const anomalies = asList<CertControleAnomalie>(d?.anomalies).filter((a) => !code || a.code === code);

  return (
    <div id="controles" ref={ref} className="mt-4">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2 hover:text-slate-600">
        {open ? "▾" : "▸"} Contrôles de certification C01…C27 (dossier v1.1)
      </button>
      {open && (q.isLoading ? <Info>Chargement…</Info> : q.isError || !d ? <Info>Synthèse des contrôles indisponible.</Info> : (
        <div style={{ display: "grid", gap: 12 }}>
          <div style={{ ...card, display: "flex", gap: 18, flexWrap: "wrap" }}>
            <Kpi label="Factures contrôlées" value={`${d.nb_controles} / ${d.nb_resultats}`} />
            <Kpi label="Avec anomalie" value={d.nb_avec_anomalie} color={d.nb_avec_anomalie ? "#d97706" : undefined} />
            <Kpi label="Couverture" value={pct(d.taux_couverture)} />
            <Kpi label="Conformité" value={pct(d.taux_conformite)} />
            {d.nb_non_controles > 0 && (
              <div style={{ fontSize: 11.5, color: "#64748b", alignSelf: "center" }}>
                {d.nb_non_controles} factures certifiées avant la v1.1 : sans contrôles (relancer la campagne pour les évaluer).
              </div>
            )}
          </div>
          <div style={{ ...card, overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr style={{ background: "#f8faff" }}>{["Contrôle", "Libellé", "OK", "KO", "Non évaluable", "Couverture", ""].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
              <tbody>
                {lignes.map((l) => (
                  <tr key={l.code} style={{ background: code === l.code ? "#eff6ff" : undefined }}>
                    <td style={{ ...td, fontWeight: 700 }}>{l.code}</td>
                    <td style={td}>{l.libelle}</td>
                    <td style={{ ...td, color: "#059669" }}>{l.ok}</td>
                    <td style={{ ...td, color: l.ko ? "#dc2626" : undefined, fontWeight: l.ko ? 700 : 400 }}>{l.ko}</td>
                    <td style={{ ...td, color: "#64748b" }}>{l.non_evaluable}</td>
                    <td style={td}>{pct(l.taux_couverture)}</td>
                    <td style={td}>{l.ko > 0 && (
                      <button type="button" onClick={() => setCode(code === l.code ? "" : l.code)}
                        style={{ fontSize: 11.5, border: "none", background: "none", color: "#1d4ed8", fontWeight: 700, cursor: "pointer" }}>
                        {code === l.code ? "Tout voir" : "Filtrer"}
                      </button>)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 8 }}>
              « Non évaluable » = donnée absente : jamais compté comme OK. Seul C15 change le statut de la facture.
            </div>
          </div>
          <div style={card}>
            <div style={{ fontWeight: 800, marginBottom: 8 }}>Anomalies {code && `· ${code}`} ({anomalies.length}{d.anomalies_tronquees ? ", liste tronquée" : ""})</div>
            {anomalies.length === 0 ? <Info>Aucune anomalie.</Info> : (
              <div style={{ overflowX: "auto", maxHeight: 520 }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead><tr style={{ background: "#f8faff" }}>{["Contrôle", "Site", "Facture", "Contrat", "Statut", "Message"].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
                  <tbody>
                    {anomalies.map((a, i) => (
                      <tr key={`${a.result_id}-${a.code}-${i}`}>
                        <td style={{ ...td, fontWeight: 700 }}>{a.code}</td>
                        <td style={td}>{a.site_id ?? "—"}</td>
                        <td style={td}>{a.numero_facture}</td>
                        <td style={td}>{a.numero_compte_contrat}</td>
                        <td style={{ ...td, whiteSpace: "nowrap" }}>{a.status}</td>
                        <td style={{ ...td, color: "#475569" }}>{a.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
