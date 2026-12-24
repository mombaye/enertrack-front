// Documentation du Suivi Carburant — vue « chaîne des données » (demande du 24/12/2026, sur le modèle de l'écran
// « Sources de données » du Suivi KPI ESCO) : pipeline en 4 étapes, puis « Qui alimente quoi » (systèmes sources → domaines,
// flèches). Tout état affiché vient de GET /fuel-tracking/sources/ (synchros automatiques, fichiers importés, couverture
// ENOC) : aucune source n'est déclarée « connectée » sans preuve. Le schéma source → domaine est la documentation du module.
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Database, FileSpreadsheet, Snowflake, Truck } from "lucide-react";
import { getSourcesFuel, type SourceFuel, type SourcesFuel } from "@/services/fuelTracking";
import { FT } from "../theme";

export type Etat = "ok" | "partiel" | "erreur" | "inactif";
export const COULEUR: Record<Etat, { fg: string; bg: string; bd: string; libelle: string }> = {
  ok: { fg: FT.navy, bg: "#EEF3FB", bd: "rgba(18,42,82,.35)", libelle: "opérationnel" },
  partiel: { fg: "#D97706", bg: "#FFF8EC", bd: "rgba(217,119,6,.45)", libelle: "partiel" },
  erreur: { fg: "#DC2626", bg: "#FEF2F2", bd: "rgba(220,38,38,.45)", libelle: "en erreur" },
  inactif: { fg: "#94A0B4", bg: "#F5F7FA", bd: "rgba(148,160,180,.45)", libelle: "inactif" },
};
const BADGE: Record<Etat, string> = { ok: "OK", partiel: "PARTIEL", erreur: "EN ERREUR", inactif: "INACTIF" };
const PIPE: Record<Etat, string> = { ok: "OPÉRATIONNEL", partiel: "PARTIEL", erreur: "EN ERREUR", inactif: "INACTIF" };

/** État d'un ensemble de sources : toutes à jour → ok ; aucune jamais reçue → inactif ; aucune à jour → erreur ; sinon partiel. */
function etatDe(src: SourceFuel[]): Etat {
  if (!src.length || src.every((s) => s.statut === "JAMAIS")) return "inactif";
  const ok = src.filter((s) => s.statut === "A_JOUR").length;
  return ok === src.length ? "ok" : ok === 0 ? "erreur" : "partiel";
}
const dateFr = (s: string | null | undefined) => (s ? new Date(s).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "jamais");

// ── Documentation : systèmes sources (clés de /sources/) et domaines du module qu'ils alimentent ──
const SYSTEMES: Array<{ cle: string; libelle: string; icone: ReactNode; cles: string[]; note: string }> = [
  { cle: "fichiers", libelle: "Fichiers Excel déposés", icone: <FileSpreadsheet size={18} />, note: "rubrique Configuration",
    cles: ["CLOSING", "BASE_GE", "BASE_CUVES", "TARGET_FUEL", "TERRAIN_MENSUEL", "LOLIFORCE", "SCSS", "FIABILITE_CAPTEURS", "TANK_MODELS", "HISTORICAL_REFUELING"] },
  { cle: "enoc", libelle: "ENOC (MongoDB)", icone: <Truck size={18} />, note: "lecture seule", cles: ["fuel_enoc"] },
  { cle: "snowflake", libelle: "Snowflake (télémétrie)", icone: <Snowflake size={18} />, note: "lecture seule", cles: ["fuel_conso", "fuel_stock", "fuel_daily_facts"] },
];
const DOMAINES: Array<{ code: string; libelle: string; cles: string[] }> = [
  { code: "STK", libelle: "Stocks et relevés de cuve", cles: ["fuel_enoc", "fuel_stock", "LOLIFORCE", "SCSS", "TERRAIN_MENSUEL", "CLOSING"] },
  { code: "MVT", libelle: "Livraisons, ponctions, vols", cles: ["fuel_enoc", "HISTORICAL_REFUELING"] },
  { code: "CPH", libelle: "Conso théorique (heures GE × CPH)", cles: ["fuel_daily_facts", "BASE_GE"] },
  { code: "INS", libelle: "Conso instrumentée (capteurs)", cles: ["fuel_conso", "FIABILITE_CAPTEURS"] },
  { code: "CUV", libelle: "Cuves et capacités", cles: ["BASE_CUVES", "TANK_MODELS", "fuel_stock"] },
  { code: "TGT", libelle: "Targets fuel", cles: ["TARGET_FUEL"] },
  { code: "FIN", libelle: "Clôture et envoi Finance", cles: ["CLOSING", "fuel_enoc"] },
];
const MANUEL: Array<{ code: string; libelle: string; detail: string }> = [
  { code: "CRT", libelle: "Certification des bilans", detail: "validateur" },
  { code: "REG", libelle: "Commentaires de régularisation", detail: "Fuel Manager" },
  { code: "QLF", libelle: "Qualification des écarts", detail: "Energy Desk" },
];

export const carte: CSSProperties = { background: FT.card, border: FT.borderCrisp, borderRadius: 16, boxShadow: FT.shadow, padding: "18px 22px" };
export const surTitre: CSSProperties = { fontSize: 11.5, fontWeight: 800, letterSpacing: ".08em", color: FT.textMid, textTransform: "uppercase" };

export function Legende() {
  return (
    <div style={{ display: "flex", gap: 22, justifyContent: "center", flexWrap: "wrap", fontSize: 12.5, color: FT.textMid, marginTop: 14 }}>
      {(Object.keys(COULEUR) as Etat[]).map((e) => (
        <span key={e} style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
          <span style={{ width: 9, height: 9, borderRadius: 9, background: COULEUR[e].fg }} />{COULEUR[e].libelle}
        </span>
      ))}
    </div>
  );
}

export function Fleche({ etat }: { etat: Etat }) {
  const c = COULEUR[etat].fg;
  return (
    <svg className="doc-pipe-fleche" width="44" height="14" viewBox="0 0 44 14" aria-hidden style={{ flex: "0 0 44px", alignSelf: "center" }}>
      <line x1="2" y1="7" x2="34" y2="7" stroke={c} strokeWidth="2" strokeDasharray={etat === "ok" ? undefined : "4 4"} />
      <path d="M34 2 L42 7 L34 12 Z" fill={c} />
    </svg>
  );
}

function Pipeline({ d }: { d: SourcesFuel }) {
  const auto = d.sources.filter((s) => s.mode === "Automatique");
  const fichiers = d.sources.filter((s) => s.mode === "Fichier");
  const parSys = SYSTEMES.map((s) => etatDe(d.sources.filter((x) => s.cles.includes(x.cle))));
  const cov = d.closing.couverture_enoc;
  const freq = [...new Set(auto.map((s) => s.frequence))].join(" · ");
  const etapes: Array<{ titre: string; detail: string; etat: Etat }> = [
    { titre: "Lecture des sources", etat: parSys.every((e) => e === "ok") ? "ok" : parSys.every((e) => e === "erreur" || e === "inactif") ? "erreur" : "partiel",
      detail: `${parSys.filter((e) => e === "ok").length} / ${SYSTEMES.length} systèmes à jour · lecture seule` },
    { titre: "Synchronisation", etat: etatDe(auto),
      detail: `${auto.filter((s) => s.statut === "A_JOUR").length} / ${auto.length} synchros à jour${freq ? ` · ${freq}` : ""}` },
    { titre: "Base EnerTrack", etat: etatDe(fichiers),
      detail: `${fichiers.filter((s) => s.statut === "A_JOUR").length} / ${fichiers.length} fichiers de référence à jour · ${d.journal.length} imports récents` },
    { titre: "Calculs et écrans", etat: cov.pct == null ? "inactif" : cov.pct >= cov.seuil_pct ? "ok" : "partiel",
      detail: cov.pct == null ? "couverture des relevés ENOC n.d." :
        `relevés ENOC < ${cov.releve_max_j} j sur ${cov.pct.toLocaleString("fr-FR")} % des sites GE (cible ${cov.seuil_pct} %) · recalcul chaque nuit` },
  ];
  return (
    <section aria-label="Chaîne des données" style={carte}>
      <div className="doc-pipe" style={{ display: "flex", alignItems: "stretch", gap: 6 }}>
        {etapes.map((e, i) => {
          const c = COULEUR[e.etat];
          return (
            <div key={e.titre} style={{ display: "contents" }}>
              <div style={{ flex: "1 1 0", minWidth: 0, background: e.etat === "ok" ? FT.card : c.bg, border: `2px solid ${c.bd}`, borderRadius: 14,
                padding: "16px 14px", textAlign: "center", display: "grid", justifyItems: "center", alignContent: "start", gap: 8 }}>
                <span style={{ width: 46, height: 46, borderRadius: 46, background: e.etat === "ok" ? FT.navy : c.fg, color: "#fff",
                  display: "grid", placeItems: "center", fontWeight: 800, fontSize: 19 }}>{i + 1}</span>
                <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: ".08em", color: c.fg, border: `1px solid ${c.bd}`,
                  borderRadius: 999, padding: "2px 10px", background: FT.card }}>{PIPE[e.etat]}</span>
                <div style={{ fontSize: 15, fontWeight: 800, color: FT.text }}>{e.titre}</div>
                <div style={{ fontSize: 12.5, color: FT.textMid, lineHeight: 1.45 }}>{e.detail}</div>
              </div>
              {i < etapes.length - 1 && <Fleche etat={etapes[i + 1].etat} />}
            </div>
          );
        })}
      </div>
      <Legende />
    </section>
  );
}

type Lien = { sys: string; dom: string; etat: Etat };

function QuiAlimenteQuoi({ d }: { d: SourcesFuel }) {
  const par = useMemo(() => new Map(d.sources.map((s) => [s.cle, s])), [d]);
  const de = useCallback((cles: string[]) => cles.map((k) => par.get(k)).filter(Boolean) as SourceFuel[], [par]);
  const liens: Lien[] = useMemo(() => SYSTEMES.flatMap((s) => DOMAINES.filter((dm) => dm.cles.some((k) => s.cles.includes(k)))
    .map((dm) => ({ sys: s.cle, dom: dm.code, etat: etatDe(de(dm.cles.filter((k) => s.cles.includes(k)))) }))), [de]);
  const [survol, setSurvol] = useState<{ type: "sys" | "dom"; cle: string } | null>(null);
  const [ouvert, setOuvert] = useState<string | null>(null);
  const actif = (l: Lien) => !survol || (survol.type === "sys" ? l.sys === survol.cle : l.dom === survol.cle);
  const allume = (type: "sys" | "dom", cle: string) => !survol || (survol.type === type ? survol.cle === cle
    : liens.some((l) => (type === "sys" ? l.sys === cle && l.dom === survol.cle : l.dom === cle && l.sys === survol.cle)));

  // Positions mesurées des cartes pour tracer les courbes (recalculées au redimensionnement).
  const zone = useRef<HTMLDivElement>(null);
  const refs = useRef(new Map<string, HTMLElement>());
  const [geo, setGeo] = useState<{ w: number; h: number; p: Record<string, { x: number; y: number }> } | null>(null);
  useLayoutEffect(() => {
    const z = zone.current;
    if (!z) return;
    const mesurer = () => {
      const r0 = z.getBoundingClientRect();
      const p: Record<string, { x: number; y: number }> = {};
      refs.current.forEach((el, k) => {
        const r = el.getBoundingClientRect();
        p[k] = { x: (k.startsWith("s:") ? r.right : r.left) - r0.left, y: r.top + r.height / 2 - r0.top };
      });
      setGeo({ w: r0.width, h: r0.height, p });
    };
    mesurer();
    if (typeof ResizeObserver === "undefined") {   // navigateur ancien : mesure au redimensionnement de la fenêtre
      window.addEventListener("resize", mesurer);
      return () => window.removeEventListener("resize", mesurer);
    }
    const ro = new ResizeObserver(mesurer);
    ro.observe(z);
    return () => ro.disconnect();
  }, [ouvert]);

  const sysOuvert = SYSTEMES.find((s) => s.cle === ouvert);
  return (
    <section aria-label="Qui alimente quoi" style={carte}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "baseline" }}>
        <div style={{ fontSize: 14, fontWeight: 800, letterSpacing: ".04em", color: FT.text }}>QUI ALIMENTE QUOI</div>
        <div style={{ fontSize: 12.5, color: FT.textMid }}>Survolez pour suivre les flèches · cliquez sur une source pour l'explorer</div>
      </div>
      <div ref={zone} className="doc-qaq" style={{ position: "relative", display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", columnGap: "14%", marginTop: 18 }}>
        {geo && (
          <svg className="doc-qaq-svg" width={geo.w} height={geo.h} aria-hidden style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "visible" }}>
            <defs>
              {(Object.keys(COULEUR) as Etat[]).map((e) => (
                <marker key={e} id={`doc-fl-${e}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M0 0 L10 5 L0 10 Z" fill={COULEUR[e].fg} />
                </marker>
              ))}
            </defs>
            {liens.map((l) => {
              const a = geo.p[`s:${l.sys}`], b = geo.p[`d:${l.dom}`];
              if (!a || !b) return null;
              const mx = (a.x + b.x) / 2, on = actif(l);
              return (
                <path key={`${l.sys}-${l.dom}`} d={`M${a.x} ${a.y} C${mx} ${a.y}, ${mx} ${b.y}, ${b.x - 4} ${b.y}`} fill="none"
                  stroke={COULEUR[l.etat].fg} strokeWidth={on && survol ? 2.4 : 1.6} strokeDasharray={l.etat === "ok" ? undefined : "5 5"}
                  opacity={on ? 1 : 0.12} markerEnd={`url(#doc-fl-${l.etat})`} style={{ transition: "opacity .15s" }} />
              );
            })}
          </svg>
        )}
        <div style={{ display: "grid", gap: 14, alignContent: "center", position: "relative" }}>
          <div style={surTitre}>Systèmes sources</div>
          {SYSTEMES.map((s) => {
            const src = de(s.cles), e = etatDe(src), c = COULEUR[e];
            const nDom = DOMAINES.filter((dm) => dm.cles.some((k) => s.cles.includes(k))).length;
            const enErreur = src.filter((x) => x.statut !== "A_JOUR");
            const recent = src.map((x) => x.derniere_mise_a_jour).filter(Boolean).sort().pop() ?? null;
            return (
              <button key={s.cle} type="button" ref={(el) => { if (el) refs.current.set(`s:${s.cle}`, el); }} aria-expanded={ouvert === s.cle}
                onMouseEnter={() => setSurvol({ type: "sys", cle: s.cle })} onMouseLeave={() => setSurvol(null)}
                onFocus={() => setSurvol({ type: "sys", cle: s.cle })} onBlur={() => setSurvol(null)}
                onClick={() => setOuvert(ouvert === s.cle ? null : s.cle)}
                style={{ all: "unset", cursor: "pointer", display: "flex", gap: 14, alignItems: "flex-start", padding: "14px 16px", borderRadius: 12,
                  border: `1px solid ${e === "erreur" ? c.bd : FT.border}`, background: e === "erreur" ? "#FFFBFB" : FT.card,
                  boxShadow: ouvert === s.cle ? `0 0 0 2px ${FT.navy}` : "0 1px 2px rgba(16,24,40,.04)", opacity: allume("sys", s.cle) ? 1 : 0.45, transition: "opacity .15s" }}>
                <span style={{ width: 38, height: 38, borderRadius: 10, background: FT.cardAlt, display: "grid", placeItems: "center", color: FT.textMid, flex: "0 0 38px" }}>{s.icone}</span>
                <span style={{ display: "grid", gap: 5, minWidth: 0 }}>
                  <span style={{ fontSize: 15, fontWeight: 800, color: FT.text }}>{s.libelle}</span>
                  <span style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 12.5, color: FT.textMid }}>
                    <span style={{ display: "inline-flex", gap: 6, alignItems: "center", padding: "2px 10px", borderRadius: 999, fontWeight: 700,
                      background: e === "ok" ? "#E7F9F1" : c.bg, color: e === "ok" ? "#0F9D67" : c.fg, border: `1px solid ${e === "ok" ? "rgba(15,157,103,.3)" : c.bd}` }}>
                      <span style={{ width: 7, height: 7, borderRadius: 7, background: "currentColor" }} />
                      {e === "ok" ? "À jour" : e === "partiel" ? "Partiellement à jour" : e === "erreur" ? "En retard" : "Jamais reçue"}
                    </span>
                    {nDom} domaine(s) · {s.note}
                  </span>
                  {e !== "ok" && enErreur.length > 0 && (
                    <span style={{ fontSize: 12, color: e === "erreur" ? c.fg : FT.textMid, fontWeight: e === "erreur" ? 700 : 500 }}>
                      {enErreur.slice(0, 3).map((x) => `${x.libelle.split(" — ")[0]} : ${x.statut === "JAMAIS" ? "jamais reçu" : `dernière mise à jour ${dateFr(x.derniere_mise_a_jour)}`}`).join(" · ")}
                      {enErreur.length > 3 ? ` · +${enErreur.length - 3}` : ""}
                    </span>
                  )}
                  <span style={{ fontSize: 12, color: FT.textSub }}>Dernière donnée reçue : {dateFr(recent)}</span>
                </span>
              </button>
            );
          })}
        </div>
        <div style={{ display: "grid", gap: 10, position: "relative" }}>
          <div style={surTitre}>Domaines alimentés</div>
          {DOMAINES.map((dm) => {
            const src = de(dm.cles), e = etatDe(src), c = COULEUR[e];
            const ok = src.filter((x) => x.statut === "A_JOUR").length;
            const freq = [...new Set(src.filter((x) => x.mode === "Automatique").map((x) => x.frequence))][0] ?? src[0]?.frequence ?? "n.d.";
            return (
              <div key={dm.code} ref={(el) => { if (el) refs.current.set(`d:${dm.code}`, el); }}
                onMouseEnter={() => setSurvol({ type: "dom", cle: dm.code })} onMouseLeave={() => setSurvol(null)}
                style={{ padding: "10px 14px", borderRadius: 12, border: `1px solid ${e === "ok" ? FT.border : c.bd}`, background: e === "partiel" ? "#FFFCF6" : FT.card,
                  opacity: allume("dom", dm.code) ? 1 : 0.45, transition: "opacity .15s", display: "grid", gap: 7 }}>
                <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                  <span style={{ fontSize: 10.5, fontWeight: 800, background: FT.navy, color: "#fff", borderRadius: 5, padding: "2px 6px" }}>{dm.code}</span>
                  <span style={{ fontSize: 14.5, fontWeight: 600, color: FT.text, flex: 1, minWidth: 0 }}>{dm.libelle}</span>
                  <span style={{ fontSize: 11, fontWeight: 800, color: c.fg, border: `1px solid ${c.bd}`, borderRadius: 999, padding: "2px 10px" }}>{BADGE[e]}</span>
                </div>
                <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                  <div role="progressbar" aria-label={`${dm.libelle} : sources à jour`} aria-valuemin={0} aria-valuemax={src.length} aria-valuenow={ok}
                    style={{ flex: 1, height: 5, borderRadius: 5, background: "#E8ECF2", overflow: "hidden" }}>
                    <div style={{ width: `${src.length ? (100 * ok) / src.length : 0}%`, height: "100%", background: FT.navy }} />
                  </div>
                  <span style={{ fontSize: 12, color: FT.textMid, whiteSpace: "nowrap" }}>{ok} / {src.length} sources à jour · {freq}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {sysOuvert && (
        <div style={{ marginTop: 16, border: `1px solid ${FT.border}`, borderRadius: 12, padding: "12px 14px", background: FT.cardAlt }}>
          <div style={{ fontSize: 13.5, fontWeight: 800, marginBottom: 8 }}>{sysOuvert.libelle} — détail</div>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
              <thead><tr>{["Source", "Mode", "Fréquence", "Dernière mise à jour", "État", "Détail"].map((h) =>
                <th key={h} style={{ textAlign: "left", fontSize: 11, color: FT.textSub, textTransform: "uppercase", padding: "4px 8px", borderBottom: `1px solid ${FT.border}` }}>{h}</th>)}</tr></thead>
              <tbody>
                {sysOuvert.cles.map((k) => {
                  const s = par.get(k);
                  const e: Etat = !s || s.statut === "JAMAIS" ? "inactif" : s.statut === "A_JOUR" ? "ok" : "erreur";
                  return (
                    <tr key={k}>
                      <td style={{ padding: "5px 8px", borderBottom: `1px solid ${FT.border}`, fontWeight: 600 }}>{s?.libelle ?? k}</td>
                      <td style={{ padding: "5px 8px", borderBottom: `1px solid ${FT.border}` }}>{s?.mode ?? "n.d."}</td>
                      <td style={{ padding: "5px 8px", borderBottom: `1px solid ${FT.border}` }}>{s?.frequence ?? "n.d."}</td>
                      <td style={{ padding: "5px 8px", borderBottom: `1px solid ${FT.border}`, whiteSpace: "nowrap" }}>{dateFr(s?.derniere_mise_a_jour)}</td>
                      <td style={{ padding: "5px 8px", borderBottom: `1px solid ${FT.border}`, color: COULEUR[e].fg, fontWeight: 700 }}>
                        {!s ? "non exposée" : s.statut === "A_JOUR" ? "à jour" : s.statut === "EN_RETARD" ? "en retard" : "jamais reçue"}</td>
                      <td style={{ padding: "5px 8px", borderBottom: `1px solid ${FT.border}`, color: FT.textMid }}>{s?.detail ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <div style={{ ...surTitre, marginTop: 22 }}>Saisie dans EnerTrack (aucune source)</div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 10 }}>
        {MANUEL.map((m) => (
          <span key={m.code} style={{ display: "inline-flex", gap: 8, alignItems: "center", border: `1px dashed ${FT.border}`, borderRadius: 10, padding: "7px 12px", color: FT.textMid, fontSize: 13.5 }}>
            <span style={{ fontSize: 10.5, fontWeight: 800, background: FT.cardAlt, borderRadius: 5, padding: "2px 6px" }}>{m.code}</span>
            {m.libelle}<span style={{ fontSize: 11.5, color: FT.textSub }}>· {m.detail}</span>
          </span>
        ))}
      </div>
      <Legende />
    </section>
  );
}

export function DocSources() {
  const q = useQuery({ queryKey: ["fuel-sources"], queryFn: getSourcesFuel, staleTime: 60_000, refetchInterval: 5 * 60_000 });
  return (
    <div style={{ display: "grid", gap: 18, marginBottom: 18 }}>
      <style>{`@media (max-width: 900px){
        .doc-pipe{ flex-direction: column } .doc-pipe-fleche{ transform: rotate(90deg); align-self: center !important }
        .doc-qaq{ grid-template-columns: 1fr !important; row-gap: 18px } .doc-qaq-svg{ display: none } }`}</style>
      {q.isLoading && <div style={carte}><span style={{ fontSize: 13, color: FT.textSub }}>État des sources : chargement…</span></div>}
      {q.isError && <div role="alert" style={{ ...carte, color: "#DC2626", fontSize: 13 }}>État des sources indisponible (erreur serveur) : la documentation ci-dessous reste valable.</div>}
      {q.data && (
        <>
          <Pipeline d={q.data} />
          <QuiAlimenteQuoi d={q.data} />
          <div style={{ fontSize: 11.5, color: FT.textSub, textAlign: "right", marginTop: -8 }}>
            <Database size={12} style={{ verticalAlign: "-2px" }} /> État lu le {dateFr(q.data.genere_le)} · alerte au-delà de {q.data.alerte_jours} jours sans mise à jour (fichiers)
          </div>
        </>
      )}
    </div>
  );
}
