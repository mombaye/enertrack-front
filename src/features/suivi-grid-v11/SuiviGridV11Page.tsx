// src/features/suivi-grid-v11/SuiviGridV11Page.tsx
// Rubrique « Suivi GRID v1.1 » : tout le travail du dossier Améliorations v1.1 au même endroit.
// Les écrans Provision et Certification sont repris tels quels (aucune copie de logique).
import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ListChecks } from "lucide-react";
import EstimationPage, { ControleTab } from "@/features/estimation/EstimationPage";
import CertificationPage from "@/features/certification/CertificationPage";
import { fetchBatches, fetchControle, type EstimationBatch } from "@/features/estimation/api";
import { getCertBatchControles, listCertBatches, type CertificationBatch } from "@/services/certification";

export const SGV_SECTIONS = [
  { slug: "synthese", label: "Synthèse" },
  { slug: "provision", label: "Provision" },
  { slug: "controle-a-posteriori", label: "Contrôle a posteriori" },
  { slug: "controles-certification", label: "Contrôles certification" },
  { slug: "certification", label: "Certification" },
] as const;

const BASE = "/suivi-grid-v11";
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const moisLabel = (y?: number | null, m?: number | null) => (y && m ? `${MOIS[m - 1]} ${y}` : "—");
const pct = (v: number | null | undefined, signe = false) =>
  v == null ? "—" : `${signe && v > 0 ? "+" : ""}${(v * 100).toFixed(1)} %`;

// ─── Exigences du dossier v1.1 traitées dans EnerTrack ─────────────────────────
type Etat = "FAIT" | "PARTIEL" | "BLOQUE";
const EXIGENCES: { id: string; titre: string; partie: string; etat: Etat; detail: string; lien?: string }[] = [
  { id: "TR-02 · TR-03", titre: "Moteur tarifaire SENELEC unique, paramètres datés", partie: "Facturation", etat: "FAIT", detail: "Un seul calcul pour l'estimation et la certification ; tarifs et seuils modifiables dans l'admin (Grid parameters)." },
  { id: "CE-07 · CE-08 · CE-09", titre: "Majoration, seuil de variation, écart de mesure borné", partie: "Certification", etat: "FAIT", detail: "Certification si |ratio − 1| ≤ 5 %, « Analyses à faire » jusqu'à 50 %, au-delà « Mesure à vérifier ».", lien: "certification" },
  { id: "ES-01 → ES-10", titre: "Cascade d'estimation, confiance A/B/C, indicateurs, K et S", partie: "Provision", etat: "FAIT", detail: "Étapes 0/1/2a/3/2b/4/NC, garde-fous compteur à zéro, pic, couverture partielle.", lien: "provision" },
  { id: "ES-13", titre: "K propre au site", partie: "Provision", etat: "FAIT", detail: "Médiane facture / FMS des 3 dernières factures, bornée entre le K réseau et 1,25." },
  { id: "ES-14", titre: "Conso théorique hiérarchisée × F", partie: "Provision", etat: "PARTIEL", detail: "ACM, PwC/PwM, load proposé, load M−1, cible. Rang 2 (load AC) sauté : donnée absente (DA-17)." },
  { id: "ES-15", titre: "Signal THEO_GAP", partie: "Provision", etat: "FAIT", detail: "Écart mesure / théorique > 40 % : signal seulement, la mesure est gardée." },
  { id: "ES-11 · C25", titre: "Contrôle a posteriori de la provision", partie: "Provision", etat: "FAIT", detail: "Comparaison aux factures certifiées : biais, écart médian, part à ±10 %, C25 à ±1 %.", lien: "controle-a-posteriori" },
  { id: "CE-30 · C27", titre: "Concordance FMS / SENELEC", partie: "Provision + Certification", etat: "FAIT", detail: "Sous-mesure > +15 %, sur-mesure < −10 %, _PERSISTENT sur 2 périodes.", lien: "controles-certification" },
  { id: "CE-20", titre: "C01 unicité, C03 complétude, C04 durée", partie: "Certification", etat: "PARTIEL", detail: "C02 attend la décision TVA (D2), C05 les pièces typées (TR-05).", lien: "controles-certification" },
  { id: "CE-21 · C08", titre: "Continuité du calendrier de facturation", partie: "Certification", etat: "FAIT", detail: "Trou chiffré en jours et en FCFA HT.", lien: "controles-certification" },
  { id: "CE-24 · C15 · C16", titre: "Borne physique et facteur de charge", partie: "Certification", etat: "FAIT", detail: "C15 bloquant : une facture certifiée passe en revue. C16 = signal.", lien: "controles-certification" },
  { id: "CE-27 · C22", titre: "Conformité contractuelle", partie: "Certification", etat: "PARTIEL", detail: "PS contrôlée. Code tarif et comptage : donnée absente (DA-05).", lien: "controles-certification" },
  { id: "CE-26 · C02", titre: "Base de TVA et TTC", partie: "Certification", etat: "BLOQUE", detail: "Décision D2 (TVA) à prendre." },
  { id: "CE-04 · CE-05 · C05", titre: "Factures groupées, notes de crédit, pièces typées", partie: "Certification", etat: "BLOQUE", detail: "Chantier TR-05 + données DA-06 / DA-08." },
  { id: "CE-22 · C13", titre: "Encadrement par l'index PM", partie: "Certification", etat: "BLOQUE", detail: "Relevé PM absent (DA-11)." },
  { id: "CE-14 · CE-15", titre: "Statut dérivé des contrôles, décision contrepassable", partie: "Certification", etat: "BLOQUE", detail: "Décision D4 à prendre." },
  { id: "ES-16", titre: "Périodes FMS alignées sur la facture", partie: "Provision", etat: "BLOQUE", detail: "Dates de période FMS absentes (DA-18)." },
  { id: "ES-05 (suite)", titre: "Étape 5 et prorata de mise en service", partie: "Provision", etat: "BLOQUE", detail: "Montants fournisseurs tiers et dates de mise en service absents (DA-09)." },
];
const ETAT_STYLE: Record<Etat, { label: string; color: string; bg: string }> = {
  FAIT: { label: "Fait", color: "#059669", bg: "#f0fdf4" },
  PARTIEL: { label: "Partiel", color: "#d97706", bg: "#fffbeb" },
  BLOQUE: { label: "Bloqué", color: "#dc2626", bg: "#fef2f2" },
};

// ─── Petits éléments d'interface ───────────────────────────────────────────────
const card: React.CSSProperties = { background: "#fff", border: "1px solid rgba(30,58,138,.10)", borderRadius: 12, padding: 16 };
const th: React.CSSProperties = { padding: "9px 12px", textAlign: "left", fontSize: 10.5, fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: ".06em" };
const td: React.CSSProperties = { padding: "8px 12px", fontSize: 12, borderBottom: "1px solid rgba(30,58,138,.05)", verticalAlign: "top" };
const Info = ({ children }: { children: React.ReactNode }) => (
  <div style={{ padding: 24, textAlign: "center", color: "#94a3b8", fontSize: 13 }}>{children}</div>
);
function Kpi({ label, value, color = "#0f172a" }: { label: string; value: React.ReactNode; color?: string }) {
  return (
    <div style={{ minWidth: 110 }}>
      <div style={{ fontSize: 10.5, color: "#64748b", fontWeight: 700, textTransform: "uppercase", letterSpacing: ".05em" }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 800, color }}>{value}</div>
    </div>
  );
}

function useBatches() {
  const estQ = useQuery({ queryKey: ["sgv-est-batches"], queryFn: fetchBatches });
  const certQ = useQuery({ queryKey: ["sgv-cert-batches"], queryFn: () => listCertBatches() });
  const est = useMemo(() => (estQ.data?.results ?? []).filter((b) => b.status === "DONE"), [estQ.data]);
  const cert = useMemo(() => (certQ.data ?? []).filter((b) => b.status === "DONE"), [certQ.data]);
  return { est, cert, loading: estQ.isLoading || certQ.isLoading, error: estQ.isError || certQ.isError };
}

function BatchSelect<T extends { id: number }>({ items, value, onChange, label }: {
  items: T[]; value: number | null; onChange: (id: number) => void; label: (b: T) => string;
}) {
  return (
    <select value={value ?? ""} onChange={(e) => onChange(Number(e.target.value))}
      style={{ padding: "6px 10px", borderRadius: 8, border: "1px solid rgba(30,58,138,.2)", fontSize: 12.5 }}>
      {items.map((b) => <option key={b.id} value={b.id}>{label(b)}</option>)}
    </select>
  );
}

const estLabel = (b: EstimationBatch) => `${moisLabel(b.year, b.month)} — lot #${b.id}${b.version_algo ? ` (algo ${b.version_algo})` : ""}`;
const certLabel = (b: CertificationBatch) => `${moisLabel(b.echeance_year, b.echeance_month)} — campagne #${b.id}`;

// ─── Synthèse ─────────────────────────────────────────────────────────────────
function Synthese() {
  const { est, cert, loading, error } = useBatches();
  const lastEst = est[0];
  const lastCert = cert[0];
  const controleQ = useQuery({ queryKey: ["sgv-controle", lastEst?.id], queryFn: () => fetchControle(lastEst!.id), enabled: !!lastEst });
  const ctrlQ = useQuery({ queryKey: ["sgv-cert-ctrl", lastCert?.id], queryFn: () => getCertBatchControles(lastCert!.id), enabled: !!lastCert });
  const c15 = ctrlQ.data?.par_code.find((l) => l.code === "C15");
  const nb = (e: Etat) => EXIGENCES.filter((x) => x.etat === e).length;

  return (
    <div style={{ display: "grid", gap: 14 }}>
      {error && <div role="alert" style={{ ...card, color: "#dc2626" }}>Impossible de charger les lots de provision ou de certification.</div>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 14 }}>
        <div style={card}>
          <div style={{ fontWeight: 800, marginBottom: 10 }}>Dernière provision {lastEst && <span style={{ color: "#64748b", fontWeight: 600 }}>· {estLabel(lastEst)}</span>}</div>
          {loading ? <Info>Chargement…</Info> : !lastEst ? <Info>Aucune provision terminée.</Info> : (
            <>
              <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
                <Kpi label="Sites" value={lastEst.total} />
                <Kpi label="NC" value={lastEst.count_nc} color={lastEst.count_nc ? "#dc2626" : undefined} />
                <Kpi label="K réseau" value={lastEst.k_reseau ?? "—"} />
                <Kpi label="S saison" value={lastEst.s_saison ?? "—"} />
              </div>
              <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 8 }}>
                K {lastEst.k_origine || "—"}{lastEst.k_nb_sites != null ? ` (${lastEst.k_nb_sites} sites)` : ""} · S {lastEst.s_origine || "—"}
                {lastEst.fms_erreur ? <span style={{ color: "#dc2626" }}> · Lecture FMS en erreur</span> : null}
              </div>
              {lastEst.repartition_etapes && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
                  {Object.entries(lastEst.repartition_etapes).map(([k, v]) => (
                    <span key={k} style={{ fontSize: 11.5, padding: "2px 8px", borderRadius: 99, background: "#f1f5f9" }}>Étape {k} : <strong>{v}</strong></span>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
        <div style={card}>
          <div style={{ fontWeight: 800, marginBottom: 10 }}>Contrôle a posteriori (ES-11)</div>
          {!lastEst ? <Info>—</Info> : controleQ.isLoading ? <Info>Chargement…</Info> : !controleQ.data ? <Info>Contrôle indisponible.</Info>
            : controleQ.data.global.nb_sites === 0 ? <Info>Aucune facture certifiée pour {moisLabel(lastEst.year, lastEst.month)} : non calculable pour l'instant.</Info> : (
              <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
                <Kpi label="Sites comparés" value={controleQ.data.global.nb_sites} />
                <Kpi label="Biais" value={pct(controleQ.data.global.biais, true)} />
                <Kpi label="À ±10 %" value={pct(controleQ.data.global.part_10pct)} />
                <Kpi label="C25" value={controleQ.data.c25.conforme == null ? "—" : controleQ.data.c25.conforme ? "Conforme" : "Hors ±1 %"}
                  color={controleQ.data.c25.conforme === false ? "#dc2626" : "#059669"} />
              </div>
            )}
        </div>
        <div style={card}>
          <div style={{ fontWeight: 800, marginBottom: 10 }}>Contrôles certification {lastCert && <span style={{ color: "#64748b", fontWeight: 600 }}>· {certLabel(lastCert)}</span>}</div>
          {loading ? <Info>Chargement…</Info> : !lastCert ? <Info>Aucune campagne terminée.</Info> : ctrlQ.isLoading ? <Info>Chargement…</Info> : !ctrlQ.data ? <Info>Synthèse indisponible.</Info> : (
            <>
              <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
                <Kpi label="Factures contrôlées" value={ctrlQ.data.nb_controles} />
                <Kpi label="Avec anomalie" value={ctrlQ.data.nb_avec_anomalie} color={ctrlQ.data.nb_avec_anomalie ? "#d97706" : undefined} />
                <Kpi label="C15 bloquant" value={c15?.ko ?? 0} color={c15?.ko ? "#dc2626" : undefined} />
              </div>
              {ctrlQ.data.nb_non_controles > 0 && (
                <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 8 }}>{ctrlQ.data.nb_non_controles} factures certifiées avant la v1.1 : sans contrôles (relancer la campagne pour les évaluer).</div>
              )}
            </>
          )}
        </div>
      </div>

      <div style={card}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap", marginBottom: 10 }}>
          <div style={{ fontWeight: 800 }}>Exigences du dossier Améliorations v1.1</div>
          <span style={{ fontSize: 12, color: "#64748b" }}>{nb("FAIT")} faites · {nb("PARTIEL")} partielles · {nb("BLOQUE")} bloquées</span>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr style={{ background: "#f8faff" }}>{["Réf.", "Exigence", "Partie", "État", "Détail", ""].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
            <tbody>
              {EXIGENCES.map((x) => (
                <tr key={x.id}>
                  <td style={{ ...td, fontWeight: 700, whiteSpace: "nowrap" }}>{x.id}</td>
                  <td style={td}>{x.titre}</td>
                  <td style={{ ...td, whiteSpace: "nowrap" }}>{x.partie}</td>
                  <td style={td}><span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 99, color: ETAT_STYLE[x.etat].color, background: ETAT_STYLE[x.etat].bg }}>{ETAT_STYLE[x.etat].label}</span></td>
                  <td style={{ ...td, color: "#475569" }}>{x.detail}</td>
                  <td style={{ ...td, whiteSpace: "nowrap" }}>{x.lien && <Link to={`${BASE}/${x.lien}`} style={{ color: "#1d4ed8", fontWeight: 700 }}>Voir →</Link>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ─── Contrôle a posteriori ─────────────────────────────────────────────────────
function ControleAPosteriori() {
  const { est, loading } = useBatches();
  const [id, setId] = useState<number | null>(null);
  useEffect(() => { if (id == null && est[0]) setId(est[0].id); }, [est, id]);
  const q = useQuery({ queryKey: ["sgv-controle", id], queryFn: () => fetchControle(id!), enabled: id != null });
  if (loading) return <Info>Chargement…</Info>;
  if (!est.length) return <Info>Aucune provision terminée.</Info>;
  return (
    <div style={card}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 6 }}>
        <span style={{ fontSize: 12.5, fontWeight: 700 }}>Provision :</span>
        <BatchSelect items={est} value={id} onChange={setId} label={estLabel} />
      </div>
      <ControleTab data={q.data ?? null} isLoading={q.isLoading} />
    </div>
  );
}

// ─── Contrôles de certification (C01…C27) ──────────────────────────────────────
function ControlesCertification() {
  const { cert, loading } = useBatches();
  const [id, setId] = useState<number | null>(null);
  const [code, setCode] = useState("");
  useEffect(() => { if (id == null && cert[0]) setId(cert[0].id); }, [cert, id]);
  const q = useQuery({ queryKey: ["sgv-cert-ctrl", id], queryFn: () => getCertBatchControles(id!), enabled: id != null });
  if (loading) return <Info>Chargement…</Info>;
  if (!cert.length) return <Info>Aucune campagne de certification terminée.</Info>;
  const d = q.data;
  const anomalies = (d?.anomalies ?? []).filter((a) => !code || a.code === code);
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div style={{ ...card, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <span style={{ fontSize: 12.5, fontWeight: 700 }}>Campagne :</span>
        <BatchSelect items={cert} value={id} onChange={(v) => { setId(v); setCode(""); }} label={certLabel} />
        {d && <span style={{ fontSize: 12, color: "#64748b" }}>
          {d.nb_controles} factures contrôlées sur {d.nb_resultats} · {d.nb_avec_anomalie} avec au moins une anomalie
          {d.nb_non_controles > 0 ? ` · ${d.nb_non_controles} certifiées avant la v1.1 (sans contrôles)` : ""}
        </span>}
      </div>
      {q.isLoading ? <Info>Chargement…</Info> : q.isError || !d ? <Info>Synthèse indisponible.</Info> : (
        <>
          <div style={card}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr style={{ background: "#f8faff" }}>{["Contrôle", "Libellé", "OK", "KO", "Non évaluable", ""].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
              <tbody>
                {d.par_code.map((l) => (
                  <tr key={l.code} style={{ background: code === l.code ? "#eff6ff" : undefined }}>
                    <td style={{ ...td, fontWeight: 700 }}>{l.code}</td>
                    <td style={td}>{l.libelle}</td>
                    <td style={{ ...td, color: "#059669" }}>{l.ok}</td>
                    <td style={{ ...td, color: l.ko ? "#dc2626" : undefined, fontWeight: l.ko ? 700 : 400 }}>{l.ko}</td>
                    <td style={{ ...td, color: "#64748b" }}>{l.non_evaluable}</td>
                    <td style={td}>{l.ko > 0 && (
                      <button type="button" onClick={() => setCode(code === l.code ? "" : l.code)}
                        style={{ fontSize: 11.5, border: "none", background: "none", color: "#1d4ed8", fontWeight: 700, cursor: "pointer" }}>
                        {code === l.code ? "Tout voir" : "Filtrer"}
                      </button>)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 8 }}>« Non évaluable » = donnée absente : jamais compté comme OK. Seul C15 change le statut de la facture.</div>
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
        </>
      )}
    </div>
  );
}

export default function SuiviGridV11Page() {
  const { section: slug } = useParams();
  const section = SGV_SECTIONS.find((s) => s.slug === slug);
  if (!section) return <Navigate to={`${BASE}/synthese`} replace />;

  let content: React.ReactNode;
  if (section.slug === "synthese") content = <Synthese />;
  else if (section.slug === "provision") content = <EstimationPage />;
  else if (section.slug === "controle-a-posteriori") content = <ControleAPosteriori />;
  else if (section.slug === "controles-certification") content = <ControlesCertification />;
  else content = <CertificationPage />;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <ListChecks size={18} color="#1E5B8E" aria-hidden />
        <h1 style={{ margin: 0, fontSize: 18, fontWeight: 900, color: "#16262E" }}>Suivi GRID v1.1 — {section.label}</h1>
      </div>
      <nav style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {SGV_SECTIONS.map((s) => (
          <Link key={s.slug} to={`${BASE}/${s.slug}`}
            style={{ padding: "6px 12px", borderRadius: 99, fontSize: 12.5, fontWeight: 700, textDecoration: "none",
              background: s.slug === section.slug ? "#1e3a8a" : "#eef2ff", color: s.slug === section.slug ? "#fff" : "#1e3a8a" }}>
            {s.label}
          </Link>
        ))}
      </nav>
      {content}
    </div>
  );
}
