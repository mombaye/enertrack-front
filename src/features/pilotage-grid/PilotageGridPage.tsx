// Pilotage Grid — la partie choisie dans la barre latérale s'affiche à droite. Sections natives (React + calculs serveur) ; les autres
// utilisent provisoirement l'interface d'origine alimentée par la base.
import { useCallback, useMemo, useState } from "react";
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { fusionDe } from "@/layouts/fusions";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Upload } from "lucide-react";
import { FT } from "@/features/fuel-tracking/theme";
import { GLOBAL_STYLES } from "@/features/fuel-tracking/ui";
import { exportPgBase, getPgFacets, listPgDatasets, pgApiError, type PgFilterState } from "@/services/pilotageGrid";
import { LegacyFrame } from "./LegacyFrame";
import { PgFilterBar } from "./PgFilterBar";
import { PilotageImportModal } from "./PilotageImportModal";
import { StateBox } from "./PgUi";
import { DATASET_KEYS, DATASET_LABELS, PG_SECTIONS, type PgDatasetKey } from "./sections";
import { PaiementsSection } from "./sections/PaiementsSection";
import { SyntheseSection } from "./sections/SyntheseSection";
import { NonParvenuesSection } from "./sections/NonParvenuesSection";
import { EfficaciteSection } from "./sections/EfficaciteSection";
import { ChangementsTarifSection } from "./sections/ChangementsTarifSection";
import FicheSite360 from "@/features/fiche-site-360/FicheSite360";

const btn = { display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 12px", borderRadius: 9, border: `1px solid ${FT.border}`, background: FT.card, fontSize: 12.5, fontWeight: 800, color: FT.navy, cursor: "pointer" } as const;
// Boutons du bandeau (sur fond bleu) : contour blanc, et blanc plein pour l'action principale.
const btnClair = { ...btn, height: 38, padding: "0 14px", border: "1px solid rgba(255,255,255,.55)", background: "transparent", color: "#fff" } as const;
const btnPlein = { ...btn, height: 38, padding: "0 16px", border: "none", background: "#fff", color: FT.navy } as const;
const FILTER_KEYS: Array<keyof PgFilterState> = ["region", "porteur", "tarif", "tension", "from", "to"];
// Parties où la barre de filtres s'applique (comme dans l'interface d'origine).
const WITH_FILTERS = new Set(["syn", "pay", "sit", "fic", "gap", "ctr"]);

export default function PilotageGridPage() {
  const { section: slug } = useParams();
  const section = PG_SECTIONS.find((s) => s.slug === slug);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  // Page affichée sous un bandeau de fusion (ex. « Tarifs, puissance & pénalités ») : pas de second bandeau bleu.
  const dansFusion = !!fusionDe(useLocation().pathname);
  const [modal, setModal] = useState<PgDatasetKey | null>(null);
  const [exportMsg, setExportMsg] = useState<string | null>(null);

  const metaQ = useQuery({ queryKey: ["pg-datasets"], queryFn: listPgDatasets, staleTime: 30_000 });
  const metas = metaQ.data?.datasets ?? [];
  const missing = DATASET_KEYS.filter((k) => metaQ.data && !metas.find((m) => m.key === k)?.disponible);
  const facetsQ = useQuery({ queryKey: ["pg-facets", metas.map((m) => m.version).join(".")], queryFn: getPgFacets, enabled: !!metaQ.data && missing.length === 0, staleTime: 60_000 });

  const filters: PgFilterState = useMemo(() => Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) ?? undefined])) as PgFilterState, [params]);
  const setFilters = useCallback((v: PgFilterState) => {
    const next = new URLSearchParams(params);
    FILTER_KEYS.forEach((k) => (v[k] ? next.set(k, v[k] as string) : next.delete(k)));
    setParams(next, { replace: true });
  }, [params, setParams]);

  const lastUpdate = useMemo(() => {
    const dates = metas.filter((m) => m.disponible && m.created_at).map((m) => m.created_at as string).sort();
    return dates.length ? new Date(dates[dates.length - 1]).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" }) : null;
  }, [metas]);

  if (!section) return <Navigate to="/pilotage-grid/synthese" replace />;

  const openSite = (siteKey: string) => navigate(`/pilotage-grid/fiche-site?site=${encodeURIComponent(siteKey)}`);
  const refreshAll = () => { qc.invalidateQueries(); };
  const ready = !!metaQ.data && missing.length === 0;

  // Fiche site 360 (retours CG, lot 2) : vue par défaut de « Fiche site » ; la fiche GRID d'origine (cos φ, bonus/malus) reste
  // accessible par « Fiche GRID détaillée » (?vue=detail).
  const vue360 = section.tab === "fic" && params.get("vue") !== "detail";
  if (vue360) {
    return <FicheSite360 siteId={params.get("site")} onChoisir={(id) => setParams({ site: id })} onListe={() => setParams({})} />;
  }

  let content;
  if (!ready) content = null;
  else if (section.tab === "syn") content = <SyntheseSection filters={filters} onOpenSite={openSite} />;
  else if (section.tab === "pay") content = <PaiementsSection filters={filters} onOpenSite={openSite} />;
  // Lot 3 (23/12/2026) : portées en React au design Fuel, mêmes calculs que l'interface d'origine.
  else if (section.tab === "gap") content = <NonParvenuesSection filters={filters} onOpenSite={openSite} />;
  else if (section.tab === "eff") content = <EfficaciteSection onOpenSite={openSite} />;
  else if (section.tab === "tar") content = <ChangementsTarifSection onOpenSite={openSite} />;
  else content = <LegacyFrame key={metas.map((m) => `${m.key}:${m.version}`).join("|")} metas={metas} tab={section.tab} siteKey={params.get("site")} />;

  const native = ["syn", "pay", "gap", "eff", "tar"].includes(section.tab);

  return (
    <div className="fuelbook" style={{ display: "flex", flexDirection: "column", minHeight: "calc(100vh - 40px)", gap: 12 }}>
      <style>{GLOBAL_STYLES}</style>
      {/* En-tête au design du module Fuel (23/12/2026) : bandeau dégradé « ESCO SN · … », mêmes boutons qu'avant. */}
      <div style={dansFusion
        ? { background: FT.card, border: `1px solid ${FT.border}`, boxShadow: FT.shadow, borderRadius: FT.radius, padding: "10px 14px", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }
        : { background: FT.headerGrad, color: FT.textOnDark, borderRadius: FT.radius, padding: "16px 20px", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 320px", minWidth: 0 }}>
          {dansFusion
            ? <h2 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: FT.text }}>{section.label}</h2>
            : <h1 style={{ margin: 0, fontSize: 19, fontWeight: 800, letterSpacing: "-.01em", color: "#fff" }}>ESCO SN · {section.label}</h1>}
          <div style={{ fontSize: 12.5, color: dansFusion ? FT.textMid : FT.textOnDarkSub, marginTop: 4 }}>
            Pilotage GRID · {metaQ.isLoading ? "chargement…" : lastUpdate ? `données en base, dernière mise à jour : ${lastUpdate}` : "aucune donnée en base"}
          </div>
        </div>
        <button type="button" style={dansFusion ? { ...btn, height: 34 } : btnClair} onClick={() => setModal(section.datasets[0])} title="Importer un fichier pour mettre à jour les données, voir l'historique">
          <Upload size={15} aria-hidden /> Importer / mettre à jour
        </button>
        <button type="button" style={dansFusion ? { ...btn, height: 34, background: FT.navy, color: "#fff", border: "none" } : btnPlein} disabled={!metas.some((m) => m.disponible)} title="Télécharger toute la base utilisée (zip JSON + manifeste)"
          onClick={() => exportPgBase().then((n) => setExportMsg(`${n} téléchargé.`)).catch((e) => setExportMsg(pgApiError(e)))}>
          <Download size={15} aria-hidden /> Exporter la base
        </button>
      </div>
      {exportMsg && <div role="status" style={{ fontSize: 12, color: FT.textMid }}>{exportMsg}</div>}
      {metaQ.isError && <StateBox kind="error">Impossible de charger l'état des données ({pgApiError(metaQ.error)}).</StateBox>}

      {missing.length > 0 && (
        <div role="alert" style={{ padding: 14, borderRadius: FT.radius, background: FT.orangeL, border: `1px solid ${FT.orange}55`, color: FT.text, display: "grid", gap: 8 }}>
          <strong>Données initiales à importer</strong>
          <span style={{ fontSize: 13 }}>Jeux absents de la base : {missing.map((k) => DATASET_LABELS[k]).join(" · ")}.</span>
          {metaQ.data?.can_import
            ? <button type="button" style={{ ...btn, justifySelf: "start" }} onClick={() => setModal(missing[0])}><Upload size={14} aria-hidden /> Importer le fichier initial</button>
            : <span style={{ fontSize: 12.5 }}>Demandez à un admin ou manager d'importer les fichiers initiaux.</span>}
        </div>
      )}

      {section.tab === "fic" && (
        <button type="button" style={{ ...btn, alignSelf: "flex-start" }}
          onClick={() => { const n = new URLSearchParams(params); n.delete("vue"); setParams(n); }}>← Fiche site 360 (GRID + Fuel)</button>
      )}
      {ready && native && WITH_FILTERS.has(section.tab) && <PgFilterBar facets={facetsQ.data} value={filters} onChange={setFilters} />}
      {content}

      {modal && <PilotageImportModal metas={metas} canImport={!!metaQ.data?.can_import} defaultKey={modal} onClose={() => setModal(null)} onChanged={refreshAll} />}
    </div>
  );
}
