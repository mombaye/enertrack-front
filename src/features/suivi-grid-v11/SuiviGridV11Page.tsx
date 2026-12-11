// src/features/suivi-grid-v11/SuiviGridV11Page.tsx
// Rubrique « Suivi GRID v1.1 » : tout le travail du dossier Améliorations v1.1 au même endroit.
// Les écrans Provision et Certification sont repris tels quels (aucune copie de logique).
import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ListChecks } from "lucide-react";
import EstimationPage, { ControleTab } from "@/features/estimation/EstimationPage";
import CertificationPage from "@/features/certification/CertificationPage";
import { fetchBatches, fetchControle, type EstimationBatch } from "@/features/estimation/api";
import { getCertBatchControles, listCertBatches, type CertificationBatch } from "@/services/certification";
import { api } from "@/services/api";
import { A_CONFIRMER, CHANGEMENTS, DECISIONS, ETAT_STYLE, EXIGENCES, type Etat } from "./contenu";

export const SGV_SECTIONS = [
  { slug: "synthese", label: "Synthèse" },
  { slug: "exigences", label: "Exigences & décisions" },
  { slug: "changements", label: "Changements apportés" },
  { slug: "parametres", label: "Paramètres SENELEC" },
  { slug: "coefficients", label: "Coefficients K · S · F" },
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

/** Liste d'une réponse API, qu'elle soit un tableau ou paginée ({ count, results }) ; sinon liste vide. */
function asList<T>(d: unknown): T[] {
  if (Array.isArray(d)) return d as T[];
  const r = (d as { results?: unknown } | null | undefined)?.results;
  return Array.isArray(r) ? (r as T[]) : [];
}

function useBatches() {
  const estQ = useQuery({ queryKey: ["sgv-est-batches"], queryFn: fetchBatches });
  const certQ = useQuery({ queryKey: ["sgv-cert-batches"], queryFn: () => listCertBatches() });
  const est = useMemo(() => asList<EstimationBatch>(estQ.data).filter((b) => b.status === "DONE"), [estQ.data]);
  const cert = useMemo(() => asList<CertificationBatch>(certQ.data).filter((b) => b.status === "DONE"), [certQ.data]);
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
  const c15 = asList<{ code: string; ko: number }>(ctrlQ.data?.par_code).find((l) => l.code === "C15");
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
              {lastEst.repartition_etapes && typeof lastEst.repartition_etapes === "object" && (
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
        </div>
        <div style={card}>
          <div style={{ fontWeight: 800, marginBottom: 10 }}>Contrôles certification {lastCert && <span style={{ color: "#64748b", fontWeight: 600 }}>· {certLabel(lastCert)}</span>}</div>
          {loading ? <Info>Chargement…</Info> : !lastCert ? <Info>Aucune campagne terminée.</Info> : ctrlQ.isLoading ? <Info>Chargement…</Info> : !ctrlQ.data ? <Info>Synthèse indisponible.</Info> : (
            <>
              <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
                <Kpi label="Factures contrôlées" value={ctrlQ.data.nb_controles} />
                <Kpi label="Avec anomalie" value={ctrlQ.data.nb_avec_anomalie} color={ctrlQ.data.nb_avec_anomalie ? "#d97706" : undefined} />
                <Kpi label="C15 bloquant" value={c15 ? c15.ko : "—"} color={c15?.ko ? "#dc2626" : undefined} />
              </div>
              {ctrlQ.data.nb_non_controles > 0 && (
                <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 8 }}>{ctrlQ.data.nb_non_controles} factures certifiées avant la v1.1 : sans contrôles (relancer la campagne pour les évaluer).</div>
              )}
            </>
          )}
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
  const sel: React.CSSProperties = { padding: "6px 10px", borderRadius: 8, border: "1px solid rgba(30,58,138,.2)", fontSize: 12.5 };
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div style={card}>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 10 }}>
          <div style={{ fontWeight: 800 }}>Exigences du dossier v1.1 ({rows.length}/{EXIGENCES.length})</div>
          <select aria-label="Filtrer par état" value={etat} style={sel}
            onChange={(e) => { const p = new URLSearchParams(params); if (e.target.value) p.set("etat", e.target.value); else p.delete("etat"); setParams(p); }}>
            <option value="">Tous les états</option>
            {(Object.keys(ETAT_STYLE) as Etat[]).map((e) => <option key={e} value={e}>{ETAT_STYLE[e].label}</option>)}
          </select>
          <select aria-label="Filtrer par famille" value={famille} onChange={(e) => setFamille(e.target.value)} style={sel}>
            <option value="">Toutes les familles</option>
            {familles.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr style={{ background: "#f8faff" }}>{["Réf.", "Exigence", "Famille", "État", "Détail", ""].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
            <tbody>
              {rows.map((x) => (
                <tr key={x.id}>
                  <td style={{ ...td, fontWeight: 700, whiteSpace: "nowrap" }}>{x.id}</td>
                  <td style={td}>{x.titre}</td>
                  <td style={{ ...td, whiteSpace: "nowrap", color: "#475569" }}>{x.famille}</td>
                  <td style={td}><span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 99, whiteSpace: "nowrap", color: ETAT_STYLE[x.etat].color, background: ETAT_STYLE[x.etat].bg }}>{ETAT_STYLE[x.etat].label}</span></td>
                  <td style={{ ...td, color: "#475569" }}>{x.detail || "—"}</td>
                  <td style={{ ...td, whiteSpace: "nowrap" }}>{x.lien && <Link to={`${BASE}/${x.lien}`} style={{ color: "#1d4ed8", fontWeight: 700 }}>Voir →</Link>}</td>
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
            <thead><tr style={{ background: "#f8faff" }}>{["Lot", "Changement", "Détail", ""].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
            <tbody>
              {CHANGEMENTS.filter((c) => c.partie === p).map((c) => (
                <tr key={c.titre}>
                  <td style={{ ...td, whiteSpace: "nowrap", color: "#64748b" }}>{c.lot}</td>
                  <td style={{ ...td, fontWeight: 700 }}>{c.titre}</td>
                  <td style={{ ...td, color: "#475569" }}>{c.detail}</td>
                  <td style={{ ...td, whiteSpace: "nowrap" }}>{c.lien && <Link to={`${BASE}/${c.lien}`} style={{ color: "#1d4ed8", fontWeight: 700 }}>Voir →</Link>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

// ─── Paramètres SENELEC (GridParameter, lecture seule) ─────────────────────────
type GridParam = {
  id: number; cle: string; categorie: string; libelle: string; valeur: unknown;
  date_debut: string; date_fin: string | null; en_vigueur: boolean; source: string; commentaire: string;
};
const fmtValeur = (v: unknown) => {
  if (v == null) return "—";
  if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return String(v);
  const t = JSON.stringify(v);
  return t.length > 160 ? `${t.slice(0, 160)}…` : t;
};
function Parametres() {
  const [tout, setTout] = useState(false);
  const [q, setQ] = useState("");
  const pq = useQuery({
    queryKey: ["sgv-grid-params"],
    queryFn: async () => asList<GridParam>((await api.get("/sonatel-billing/grid-parameters/")).data),
  });
  if (pq.isLoading) return <Info>Chargement…</Info>;
  if (pq.isError || !pq.data) return <div role="alert" style={{ ...card, color: "#dc2626" }}>Impossible de charger les paramètres.</div>;
  const needle = q.trim().toLowerCase();
  const rows = pq.data.filter((p) => (tout || p.en_vigueur) && (!needle || `${p.cle} ${p.libelle}`.toLowerCase().includes(needle)));
  const cats = Array.from(new Set(rows.map((p) => p.categorie)));
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div style={{ ...card, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <input aria-label="Rechercher un paramètre" placeholder="Rechercher (clé ou libellé)…" value={q} onChange={(e) => setQ(e.target.value)}
          style={{ padding: "6px 10px", borderRadius: 8, border: "1px solid rgba(30,58,138,.2)", fontSize: 12.5, minWidth: 240 }} />
        <label style={{ fontSize: 12.5, display: "flex", gap: 6, alignItems: "center" }}>
          <input type="checkbox" checked={tout} onChange={(e) => setTout(e.target.checked)} /> Afficher aussi les anciennes versions
        </label>
        <span style={{ fontSize: 12, color: "#64748b" }}>
          Consultation seule. Pour changer une valeur : admin Django → Billing → Grid parameters, en ajoutant une nouvelle ligne datée.
        </span>
      </div>
      {rows.length === 0 ? <Info>Aucun paramètre.</Info> : cats.map((c) => (
        <div key={c} style={card}>
          <div style={{ fontWeight: 800, marginBottom: 10 }}>{c} ({rows.filter((p) => p.categorie === c).length})</div>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr style={{ background: "#f8faff" }}>{["Clé", "Libellé", "Valeur", "Depuis", "Jusqu'au", "Source"].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
              <tbody>
                {rows.filter((p) => p.categorie === c).map((p) => (
                  <tr key={p.id} style={{ opacity: p.en_vigueur ? 1 : 0.55 }}>
                    <td style={{ ...td, fontWeight: 700, whiteSpace: "nowrap" }}>{p.cle}{!p.en_vigueur && <span style={{ fontWeight: 400, color: "#64748b" }}> (ancienne)</span>}</td>
                    <td style={td}>{p.libelle || "—"}</td>
                    <td style={{ ...td, fontFamily: "ui-monospace, monospace", fontSize: 11.5, maxWidth: 380, wordBreak: "break-word" }} title={JSON.stringify(p.valeur)}>{fmtValeur(p.valeur)}</td>
                    <td style={{ ...td, whiteSpace: "nowrap" }}>{p.date_debut}</td>
                    <td style={{ ...td, whiteSpace: "nowrap" }}>{p.date_fin ?? "en vigueur"}</td>
                    <td style={{ ...td, color: "#475569" }}>{p.source || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Coefficients K · S · F d'une provision ────────────────────────────────────
function Coefficients() {
  const { est, loading } = useBatches();
  const [id, setId] = useState<number | null>(null);
  useEffect(() => { if (id == null && est[0]) setId(est[0].id); }, [est, id]);
  if (loading) return <Info>Chargement…</Info>;
  if (!est.length) return <Info>Aucune provision terminée.</Info>;
  const b = est.find((x) => x.id === id) ?? est[0];
  const f = Object.entries(b.f_facteurs && typeof b.f_facteurs === "object" ? b.f_facteurs : {}).map(([k, v]) => {
    const [val, n] = Array.isArray(v) ? v : [null, null];
    const [source, typo] = k.split("|");
    return { source, typo: typo || "toutes typologies", val, n };
  });
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div style={{ ...card, display: "flex", gap: 10, alignItems: "center" }}>
        <span style={{ fontSize: 12.5, fontWeight: 700 }}>Provision :</span>
        <BatchSelect items={est} value={b.id} onChange={setId} label={estLabel} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 14 }}>
        <div style={card}>
          <div style={{ fontWeight: 800, marginBottom: 8 }}>K réseau (ES-06)</div>
          <Kpi label="Valeur" value={b.k_reseau ?? "—"} />
          <div style={{ fontSize: 12, color: "#64748b", marginTop: 6 }}>Origine : {b.k_origine || "—"}{b.k_nb_sites != null ? ` · ${b.k_nb_sites} sites calibrés` : ""}</div>
          <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 6 }}>Écart facture / FMS du réseau. Chaque site peut avoir son propre K (ES-13), affiché dans la colonne Étape de la Provision, jamais sous le K réseau.</div>
        </div>
        <div style={card}>
          <div style={{ fontWeight: 800, marginBottom: 8 }}>S saisonnier (ES-07)</div>
          <Kpi label="Valeur" value={b.s_saison ?? "—"} />
          <div style={{ fontSize: 12, color: "#64748b", marginTop: 6 }}>Origine : {b.s_origine || "—"}{b.s_nb_sites != null ? ` · ${b.s_nb_sites} sites calibrés` : ""}</div>
          <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 6 }}>Appliqué à l'historique (étapes 2a et 2b).</div>
        </div>
        <div style={card}>
          <div style={{ fontWeight: 800, marginBottom: 8 }}>Versions</div>
          <div style={{ fontSize: 12.5 }}>Algorithme : <strong>{b.version_algo || "— (avant v1.0)"}</strong></div>
          <div style={{ fontSize: 12.5 }}>Moteur tarifaire : <strong>{b.version_moteur || "—"}</strong></div>
          {b.fms_erreur && <div style={{ fontSize: 12, color: "#dc2626", marginTop: 6 }}>Lecture FMS : {b.fms_erreur}</div>}
        </div>
      </div>
      <div style={card}>
        <div style={{ fontWeight: 800, marginBottom: 8 }}>Facteur F de l'étape 4 (ES-14)</div>
        {f.length === 0 ? <Info>Aucun facteur F calibré pour ce lot : F = 1,00 par défaut (indicateur F_DEFAULT).</Info> : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr style={{ background: "#f8faff" }}>{["Source du load", "Typologie", "F", "Sites"].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
            <tbody>
              {f.map((x) => (
                <tr key={`${x.source}|${x.typo}`}>
                  <td style={{ ...td, fontWeight: 700 }}>{x.source}</td>
                  <td style={td}>{x.typo}</td>
                  <td style={td}>{x.val ?? "—"}</td>
                  <td style={td}>{x.n ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 8 }}>Ordre de l'étape 4 : ACM → load PwC / PwM → load proposé → load du mois précédent → cible Aktivco. Load AC sauté : donnée absente (DA-17).</div>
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
  const anomalies = asList<NonNullable<typeof d>["anomalies"][number]>(d?.anomalies).filter((a) => !code || a.code === code);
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
                {asList<NonNullable<typeof d>["par_code"][number]>(d.par_code).map((l) => (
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
  else if (section.slug === "exigences") content = <Exigences />;
  else if (section.slug === "changements") content = <Changements />;
  else if (section.slug === "parametres") content = <Parametres />;
  else if (section.slug === "coefficients") content = <Coefficients />;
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
