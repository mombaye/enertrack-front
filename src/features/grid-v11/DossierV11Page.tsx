// src/features/grid-v11/DossierV11Page.tsx
// « Dossier GRID v1.1 » : synthèse, exigences & décisions, changements apportés.
// Les fonctionnalités restent dans leurs écrans (Estimation, Certification, Config Sonatel) :
// cette page n'en recopie aucune, elle y renvoie.
import { useMemo, useState } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ListChecks } from "lucide-react";
import { fetchBatches, fetchControle, type EstimationBatch } from "@/features/estimation/api";
import { getCertBatchControles, listCertBatches, type CertificationBatch } from "@/services/certification";
import { A_CONFIRMER, CHANGEMENTS, DECISIONS, ETAT_STYLE, EXIGENCES, LIENS, type Etat, type Lien } from "./contenu";
import { asList, card, Erreur, Info, Kpi, moisLabel, pct, select, td, th } from "./ui";

export const DOSSIER_SECTIONS = [
  { slug: "synthese", label: "Synthèse" },
  { slug: "exigences", label: "Exigences & décisions" },
  { slug: "changements", label: "Changements apportés" },
] as const;

const BASE = "/dossier-grid-v11";

const estLabel = (b: EstimationBatch) => `${moisLabel(b.year, b.month)} — lot #${b.id}${b.version_algo ? ` (algo ${b.version_algo})` : ""}`;
const certLabel = (b: CertificationBatch) => `${moisLabel(b.echeance_year, b.echeance_month)} — campagne #${b.id}`;

function Voir({ lien }: { lien?: Lien }) {
  if (!lien) return null;
  const l = LIENS[lien];
  return <Link to={l.to} title={l.label} style={{ color: "#1d4ed8", fontWeight: 700 }}>Voir →</Link>;
}

// ─── Synthèse ─────────────────────────────────────────────────────────────────
function Synthese() {
  const estQ = useQuery({ queryKey: ["dossier-est-batches"], queryFn: fetchBatches });
  const certQ = useQuery({ queryKey: ["dossier-cert-batches"], queryFn: () => listCertBatches() });
  const lastEst = useMemo(() => asList<EstimationBatch>(estQ.data).find((b) => b.status === "DONE"), [estQ.data]);
  const lastCert = useMemo(() => asList<CertificationBatch>(certQ.data).find((b) => b.status === "DONE"), [certQ.data]);
  const controleQ = useQuery({ queryKey: ["estimation-controle", lastEst?.id], queryFn: () => fetchControle(lastEst!.id), enabled: !!lastEst });
  const ctrlQ = useQuery({ queryKey: ["cert-controles", lastCert?.id], queryFn: () => getCertBatchControles(lastCert!.id), enabled: !!lastCert });
  const c15 = asList<{ code: string; ko: number }>(ctrlQ.data?.par_code).find((l) => l.code === "C15");
  const nb = (e: Etat) => EXIGENCES.filter((x) => x.etat === e).length;
  const loading = estQ.isLoading || certQ.isLoading;

  return (
    <div style={{ display: "grid", gap: 14 }}>
      {(estQ.isError || certQ.isError) && <Erreur>Impossible de charger les lots de provision ou de certification.</Erreur>}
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
              {lastEst.repartition_etapes && typeof lastEst.repartition_etapes === "object" && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
                  {Object.entries(lastEst.repartition_etapes).map(([k, v]) => (
                    <span key={k} style={{ fontSize: 11.5, padding: "2px 8px", borderRadius: 99, background: "#f1f5f9" }}>Étape {k} : <strong>{v}</strong></span>
                  ))}
                </div>
              )}
              <div style={{ marginTop: 10, fontSize: 12 }}><Voir lien="coefficients" /> <span style={{ color: "#64748b" }}>Coefficients dans l'écran Estimation</span></div>
            </>
          )}
        </div>
        <div style={card}>
          <div style={{ fontWeight: 800, marginBottom: 10 }}>Contrôle a posteriori (ES-11)</div>
          {!lastEst ? <Info>—</Info> : controleQ.isLoading ? <Info>Chargement…</Info> : !controleQ.data?.global ? <Info>Contrôle indisponible.</Info>
            : controleQ.data.global.nb_sites === 0 ? <Info>Aucune facture certifiée pour {moisLabel(lastEst.year, lastEst.month)} : non calculable pour l'instant.</Info> : (
              <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
                <Kpi label="Sites comparés" value={controleQ.data.global.nb_sites} />
                <Kpi label="Biais" value={pct(controleQ.data.global.biais, true)} />
                <Kpi label="À ±10 %" value={pct(controleQ.data.global.part_10pct)} />
                <Kpi label="C25" value={controleQ.data.c25?.conforme == null ? "—" : controleQ.data.c25.conforme ? "Conforme" : "Hors ±1 %"}
                  color={controleQ.data.c25?.conforme === false ? "#dc2626" : "#059669"} />
              </div>
            )}
          {lastEst && <div style={{ marginTop: 10, fontSize: 12 }}><Voir lien="controle-a-posteriori" /></div>}
        </div>
        <div style={card}>
          <div style={{ fontWeight: 800, marginBottom: 10 }}>Contrôles certification {lastCert && <span style={{ color: "#64748b", fontWeight: 600 }}>· {certLabel(lastCert)}</span>}</div>
          {loading ? <Info>Chargement…</Info> : !lastCert ? <Info>Aucune campagne terminée.</Info> : ctrlQ.isLoading ? <Info>Chargement…</Info> : !ctrlQ.data ? <Info>Synthèse indisponible.</Info> : (
            <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
              <Kpi label="Factures contrôlées" value={ctrlQ.data.nb_controles} />
              <Kpi label="Avec anomalie" value={ctrlQ.data.nb_avec_anomalie} color={ctrlQ.data.nb_avec_anomalie ? "#d97706" : undefined} />
              <Kpi label="C15 bloquant" value={c15 ? c15.ko : "—"} color={c15?.ko ? "#dc2626" : undefined} />
              <Kpi label="Couverture" value={pct(ctrlQ.data.taux_couverture)} />
            </div>
          )}
          {lastCert && <div style={{ marginTop: 10, fontSize: 12 }}><Voir lien="controles-certification" /></div>}
        </div>
      </div>

      <div style={card}>
        <div style={{ fontWeight: 800, marginBottom: 10 }}>Exigences du dossier Améliorations v1.1 ({EXIGENCES.length})</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {(Object.keys(ETAT_STYLE) as Etat[]).map((e) => (
            <Link key={e} to={`${BASE}/exigences?etat=${e}`} style={{ textDecoration: "none", padding: "8px 14px", borderRadius: 10, background: ETAT_STYLE[e].bg, color: ETAT_STYLE[e].color, fontWeight: 800, fontSize: 13 }}>
              {nb(e)} {ETAT_STYLE[e].label.toLowerCase()}
            </Link>
          ))}
        </div>
        <div style={{ fontSize: 12, color: "#64748b", marginTop: 10 }}>
          Décisions : {DECISIONS.filter((d) => d.etat === "VALIDEE").length} validées, {DECISIONS.filter((d) => d.etat === "EN_ATTENTE").length} en attente ({DECISIONS.filter((d) => d.etat === "EN_ATTENTE").map((d) => d.id).join(", ")}).
          {" "}<Link to={`${BASE}/changements`} style={{ color: "#1d4ed8", fontWeight: 700 }}>{CHANGEMENTS.length} changements apportés →</Link>
        </div>
      </div>
    </div>
  );
}

// ─── Exigences & décisions ─────────────────────────────────────────────────────
function Exigences() {
  const [params, setParams] = useSearchParams();
  const etat = (params.get("etat") || "") as Etat | "";
  const [famille, setFamille] = useState("");
  const familles = Array.from(new Set(EXIGENCES.map((x) => x.famille)));
  const rows = EXIGENCES.filter((x) => (!etat || x.etat === etat) && (!famille || x.famille === famille));
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div style={card}>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 10 }}>
          <div style={{ fontWeight: 800 }}>Exigences du dossier v1.1 ({rows.length}/{EXIGENCES.length})</div>
          <select aria-label="Filtrer par état" value={etat} style={select}
            onChange={(e) => { const p = new URLSearchParams(params); if (e.target.value) p.set("etat", e.target.value); else p.delete("etat"); setParams(p); }}>
            <option value="">Tous les états</option>
            {(Object.keys(ETAT_STYLE) as Etat[]).map((e) => <option key={e} value={e}>{ETAT_STYLE[e].label}</option>)}
          </select>
          <select aria-label="Filtrer par famille" value={famille} onChange={(e) => setFamille(e.target.value)} style={select}>
            <option value="">Toutes les familles</option>
            {familles.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr style={{ background: "#f8faff" }}>{["Réf.", "Exigence", "Famille", "État", "Détail", "Où"].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
            <tbody>
              {rows.map((x) => (
                <tr key={x.id}>
                  <td style={{ ...td, fontWeight: 700, whiteSpace: "nowrap" }}>{x.id}</td>
                  <td style={td}>{x.titre}</td>
                  <td style={{ ...td, whiteSpace: "nowrap", color: "#475569" }}>{x.famille}</td>
                  <td style={td}><span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 99, whiteSpace: "nowrap", color: ETAT_STYLE[x.etat].color, background: ETAT_STYLE[x.etat].bg }}>{ETAT_STYLE[x.etat].label}</span></td>
                  <td style={{ ...td, color: "#475569" }}>{x.detail || "—"}</td>
                  <td style={{ ...td, whiteSpace: "nowrap" }}><Voir lien={x.lien} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div style={card}>
        <div style={{ fontWeight: 800, marginBottom: 10 }}>Décisions du dossier</div>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr style={{ background: "#f8faff" }}>{["Décision", "Objet", "État", "Retenu / impact"].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
          <tbody>
            {DECISIONS.map((d) => (
              <tr key={d.id}>
                <td style={{ ...td, fontWeight: 700 }}>{d.id}</td>
                <td style={td}>{d.objet}</td>
                <td style={td}><span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 99, color: d.etat === "VALIDEE" ? "#059669" : "#d97706", background: d.etat === "VALIDEE" ? "#f0fdf4" : "#fffbeb" }}>{d.etat === "VALIDEE" ? "Validée" : "En attente"}</span></td>
                <td style={{ ...td, color: "#475569" }}>{d.retenu}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={card}>
        <div style={{ fontWeight: 800, marginBottom: 8 }}>Choix à confirmer</div>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: "#475569", display: "grid", gap: 4 }}>
          {A_CONFIRMER.map((t) => <li key={t}>{t}</li>)}
        </ul>
      </div>
    </div>
  );
}

// ─── Changements apportés ─────────────────────────────────────────────────────
function Changements() {
  const parties = ["Facturation", "Certification", "Provision", "Interface"] as const;
  return (
    <div style={{ display: "grid", gap: 14 }}>
      {parties.map((p) => (
        <div key={p} style={card}>
          <div style={{ fontWeight: 800, marginBottom: 10 }}>{p} ({CHANGEMENTS.filter((c) => c.partie === p).length})</div>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr style={{ background: "#f8faff" }}>{["Lot", "Changement", "Détail", "Où"].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
            <tbody>
              {CHANGEMENTS.filter((c) => c.partie === p).map((c) => (
                <tr key={c.titre}>
                  <td style={{ ...td, whiteSpace: "nowrap", color: "#64748b" }}>{c.lot}</td>
                  <td style={{ ...td, fontWeight: 700 }}>{c.titre}</td>
                  <td style={{ ...td, color: "#475569" }}>{c.detail}</td>
                  <td style={{ ...td, whiteSpace: "nowrap" }}><Voir lien={c.lien} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

export default function DossierV11Page() {
  const { section: slug } = useParams();
  const section = DOSSIER_SECTIONS.find((s) => s.slug === slug);
  if (!section) return <Navigate to={`${BASE}/synthese`} replace />;

  const content = section.slug === "synthese" ? <Synthese /> : section.slug === "exigences" ? <Exigences /> : <Changements />;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <ListChecks size={18} color="#1E5B8E" aria-hidden />
        <h1 style={{ margin: 0, fontSize: 18, fontWeight: 900, color: "#16262E" }}>Dossier GRID v1.1 — {section.label}</h1>
      </div>
      <nav aria-label="Sections du dossier" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {DOSSIER_SECTIONS.map((s) => (
          <Link key={s.slug} to={`${BASE}/${s.slug}`} aria-current={s.slug === section.slug ? "page" : undefined}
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
