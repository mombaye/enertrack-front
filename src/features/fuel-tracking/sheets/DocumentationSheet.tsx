// src/features/fuel-tracking/sheets/DocumentationSheet.tsx
// Rubrique « Documentation » du Suivi Carburant : d'où viennent les données, comment elles sont traitées, où elles s'affichent.
// En tête : chaîne des données et « qui alimente quoi », avec l'état réel des sources (DocSources, GET /sources/) ;
// en dessous, les règles décrites de façon statique. Un seul design pour toute la page (demande du 24/12/2026) : celui de
// DocSources (cartes, titres en capitales, pastilles d'état, flèches).
import type { CSSProperties, ReactNode } from "react";
import {
  ArrowDown, Calculator, CheckCircle2, Database, FileSpreadsheet, Fuel, Gauge, LayoutDashboard,
  RefreshCw, Settings2, ShieldCheck, Truck, Upload, AlertTriangle, XCircle, Cpu, Target, CalendarRange,
} from "lucide-react";
import { FT } from "../theme";
import { COULEUR, DocSources, Fleche, carte, surTitre, type Etat } from "./DocSources";

const Code = ({ children, clair = false }: { children: ReactNode; clair?: boolean }) => (
  <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: ".03em", borderRadius: 5, padding: "2px 6px", whiteSpace: "nowrap",
    background: clair ? FT.cardAlt : FT.navy, color: clair ? FT.textMid : "#fff" }}>{children}</span>
);

const Pastille = ({ etat, children, retour = false }: { etat: Etat; children: ReactNode; retour?: boolean }) => {
  const c = COULEUR[etat];
  return <span style={{ display: "inline-block", fontSize: 11, fontWeight: 800, color: c.fg, border: `1px solid ${c.bd}`, background: etat === "ok" ? FT.card : c.bg,
    borderRadius: retour ? 8 : 999, padding: "2px 10px", whiteSpace: retour ? "normal" : "nowrap", lineHeight: 1.4 }}>{children}</span>;
};

const Icone = ({ children }: { children: ReactNode }) => (
  <span style={{ width: 38, height: 38, borderRadius: 10, background: FT.cardAlt, display: "grid", placeItems: "center", color: FT.textMid, flex: "0 0 38px" }}>
    <span style={{ display: "inline-flex", width: 18, height: 18 }}>{children}</span>
  </span>
);

function Section({ n, title, sub, children }: { n: number; title: string; sub: string; children: ReactNode }) {
  return (
    <section aria-label={title} style={{ ...carte, marginBottom: 18 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 18 }}>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <span style={{ width: 28, height: 28, borderRadius: 28, background: FT.navy, color: "#fff", display: "grid", placeItems: "center", fontWeight: 800, fontSize: 13 }}>{n}</span>
          <h2 style={{ margin: 0, fontSize: 14, fontWeight: 800, letterSpacing: ".04em", color: FT.text, textTransform: "uppercase" }}>{title}</h2>
        </div>
        <p style={{ margin: 0, fontSize: 12.5, color: FT.textMid }}>{sub}</p>
      </div>
      {children}
    </section>
  );
}

/** Carte d'un élément : même gabarit que les cartes « Systèmes sources ». */
function Node({ icon, title, lines, code }: { icon: ReactNode; title: string; lines: string[]; code?: string }) {
  return (
    <div style={{ display: "flex", gap: 12, alignItems: "flex-start", padding: "12px 14px", borderRadius: 12, border: `1px solid ${FT.border}`,
      background: FT.card, boxShadow: "0 1px 2px rgba(16,24,40,.04)" }}>
      <Icone>{icon}</Icone>
      <div style={{ display: "grid", gap: 5, minWidth: 0 }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 14, fontWeight: 800, color: FT.text }}>{title}</span>{code && <Code>{code}</Code>}
        </div>
        <ul style={{ margin: 0, paddingLeft: 16, fontSize: 12.5, color: FT.textMid, lineHeight: 1.5 }}>
          {lines.map((l) => <li key={l}>{l}</li>)}
        </ul>
      </div>
    </div>
  );
}

function Column({ n, label, children }: { n: number; label: string; children: ReactNode }) {
  return (
    <div style={{ flex: "1 1 0", minWidth: 0, display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <span style={{ width: 24, height: 24, borderRadius: 24, background: FT.navy, color: "#fff", display: "grid", placeItems: "center", fontWeight: 800, fontSize: 12 }}>{n}</span>
        <span style={surTitre}>{label}</span>
      </div>
      {children}
    </div>
  );
}

function FlowOverview() {
  return (
    <div className="doc-flux" style={{ display: "flex", gap: 8, alignItems: "stretch" }}>
      <Column n={1} label="Sources d'entrée">
        <Node code="FICHIER" icon={<FileSpreadsheet />} title="Fichier Closing (mensuel)" lines={["Stocks initial / final par site (SEULES données reprises)", "Consommation Ops : affichée pour contrôle", "Onglet GENSET DB (abaque CPH)"]} />
        <Node code="FICHIER" icon={<FileSpreadsheet />} title="Fichier Output App Fuel (Ops)" lines={["Stock initial (col. O) et final (AM / AQ / AR) : SEULES données reprises", "Source du stock : technicien, gardien, estimation Energy Desk", "Totaux de mouvements du fichier : non utilisés"]} />
        <Node code="ENOC" icon={<Truck />} title="ENOC (MongoDB, lecture seule)" lines={["Livraisons, ponctions, rajouts, retraits", "Niveaux avant / après ravitaillement", "Relevés terrain et gardiennage"]} />
        <Node code="SNOW" icon={<Database />} title="Snowflake (lecture seule)" lines={["Temps de marche GE, puissance", "Conso instrumentée (capteurs)", "Capacité des cuves"]} />
      </Column>
      <Fleche etat="ok" />
      <Column n={2} label="Traitement EnerTrack">
        <Node icon={<Upload />} title="Import (rubrique Configuration)" lines={["Format détecté automatiquement", "Mois déclaré + contrôle des dates", "Doublons refusés, fichier retirable"]} />
        <Node icon={<Gauge />} title="Choix des stocks" lines={["Stock initial et stock final selon le mois (voir section 2)", "Relevé le plus récent dans la tolérance", "Estimation = toujours « avec réserve »"]} />
        <Node icon={<Calculator />} title="Bilan de stock par site" lines={["Formule unique (voir section 3)", "Score de confiance sur 100", "Arrondi ≤ 1 L ramené à 0 L"]} />
        <Node icon={<Cpu />} title="Références de contrôle" lines={["Conso théorique CPH (abaque GENSET DB)", "Conso Closing / Ops", "Conso instrumentée Snowflake"]} />
      </Column>
      <Fleche etat="ok" />
      <Column n={3} label="Sorties (écrans)">
        <Node icon={<Fuel />} title="Suivis Consommations" lines={["Variation de stock par site", "Écarts vs Closing, CPH, instrumentée, target", "Statut du bilan"]} />
        <Node icon={<ShieldCheck />} title="Certification Fuel Manager" lines={["Bilan « Prêt à certifier » → certifié", "Historique non modifiable"]} />
        <Node icon={<LayoutDashboard />} title="Dashboard / Stock / Commandes" lines={["Stock final = base de la commande", "Conso / jour = besoin estimé", "Santé des données"]} />
      </Column>
    </div>
  );
}

type Cell = { text: string; src: string; code: string };
const MONTHS: Array<{ mois: string; mode: string; ini: Cell; mv: Cell; fin: Cell; result: string }> = [
  { mois: "Septembre 2026", mode: "Mois CALCULÉ (stocks du fichier)",
    ini: { text: "Stock initial de la ligne du Closing", src: "Closing sept.", code: "FICHIER" }, mv: { text: "Mouvements qualifiés", src: "ENOC", code: "ENOC" },
    fin: { text: "Stock final de la ligne du Closing", src: "Closing sept.", code: "FICHIER" }, result: "Calculé par EnerTrack · conso du Closing affichée pour contrôle" },
  { mois: "Octobre 2026", mode: "Mois CALCULÉ (stocks du fichier)",
    ini: { text: "Stock initial du fichier", src: "Closing / Output col. O", code: "FICHIER" }, mv: { text: "Mouvements qualifiés", src: "ENOC", code: "ENOC" },
    fin: { text: "Stock retenu par Ops (relevé dans le mois)", src: "Output col. AM / AQ / AR", code: "FICHIER" }, result: "Calculé par EnerTrack · avec réserve si estimation ou relevé ancien" },
  { mois: "Novembre 2026 et suivants", mode: "Mois CALCULÉ (application)",
    ini: { text: "Stock final du mois précédent", src: "EnerTrack", code: "ENERTRACK" }, mv: { text: "Mouvements qualifiés", src: "ENOC", code: "ENOC" },
    fin: { text: "Relevé le plus récent", src: "ENOC terrain / gardiennage / ravitaillement", code: "ENOC" }, result: "Calculé par EnerTrack · chaînage mois après mois" },
];

function Chip({ c }: { c: Cell }) {
  return (
    <div style={{ border: `1px solid ${FT.border}`, borderRadius: 12, padding: "10px 12px", height: "100%", display: "grid", gap: 6, alignContent: "start", background: FT.card }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: FT.text }}>{c.text}</div>
      <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}><Code>{c.code}</Code><span style={{ fontSize: 11.5, color: FT.textMid }}>{c.src}</span></div>
    </div>
  );
}

function MonthRules() {
  const head: CSSProperties = { ...surTitre, padding: "0 4px 4px" };
  return (
    <div style={{ overflowX: "auto" }}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(170px, 1fr) repeat(3, minmax(150px, 1fr)) minmax(170px, 1.1fr)", gap: 10, minWidth: 860 }}>
        <div style={head}>Mois</div><div style={head}>Stock initial</div><div style={head}>Mouvements</div><div style={head}>Stock final</div><div style={head}>Résultat</div>
        {MONTHS.map((m) => [
          <div key={m.mois + "a"} style={{ border: `2px solid ${COULEUR.ok.bd}`, borderRadius: 12, padding: "10px 12px", display: "grid", gap: 6, alignContent: "start" }}>
            <div style={{ fontWeight: 800, fontSize: 13.5, color: FT.text, display: "flex", gap: 6, alignItems: "center" }}><CalendarRange size={15} />{m.mois}</div>
            <div><Pastille etat="ok" retour>{m.mode.toUpperCase()}</Pastille></div>
          </div>,
          <Chip key={m.mois + "b"} c={m.ini} />, <Chip key={m.mois + "c"} c={m.mv} />, <Chip key={m.mois + "d"} c={m.fin} />,
          <div key={m.mois + "e"} style={{ fontSize: 12.5, color: FT.textMid, padding: "10px 12px", border: `1px solid ${FT.border}`, borderRadius: 12, background: FT.cardAlt }}>{m.result}</div>,
        ])}
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 14, fontSize: 12.5, color: FT.textMid, flexWrap: "wrap" }}>
        <RefreshCw size={14} /> Chaînage : le stock final d'un mois devient le stock initial du mois suivant (septembre → octobre → novembre …).
      </div>
    </div>
  );
}

function Formula() {
  const terme = (label: string, code: string, sign?: string) => (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      {sign && <span style={{ fontSize: 22, fontWeight: 800, color: FT.textSub }}>{sign}</span>}
      <span style={{ display: "grid", gap: 4, border: `1px solid ${FT.border}`, borderRadius: 12, padding: "8px 12px", background: FT.card }}>
        <Code clair>{code}</Code><span style={{ fontWeight: 700, fontSize: 13, color: FT.text }}>{label}</span>
      </span>
    </div>
  );
  const issue = (etat: Etat, badge: string, icon: ReactNode, title: string, lines: string[]) => (
    <div style={{ padding: "12px 14px", borderRadius: 12, border: `1px solid ${etat === "ok" ? FT.border : COULEUR[etat].bd}`,
      background: etat === "partiel" ? "#FFFCF6" : etat === "erreur" ? "#FFFBFB" : FT.card, display: "grid", gap: 6 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <span style={{ display: "inline-flex", width: 16, height: 16, color: COULEUR[etat].fg }}>{icon}</span>
        <span style={{ fontSize: 14, fontWeight: 800, color: FT.text, flex: 1 }}>{title}</span><Pastille etat={etat}>{badge}</Pastille>
      </div>
      <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: FT.textMid, lineHeight: 1.5 }}>{lines.map((l) => <li key={l}>{l}</li>)}</ul>
    </div>
  );
  return (
    <div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        {terme("Stock initial", "STOCK")}
        {terme("Livraisons (Eydon + Carte Total)", "ENTRÉE", "+")}
        {terme("Rajouts / ponctions entrantes", "ENTRÉE", "+")}
        {terme("Retraits / ponctions sortantes", "SORTIE", "−")}
        {terme("Vols", "PERTE", "−")}
        {terme("Vidanges / fuites", "PERTE", "−")}
        {terme("Stock final", "STOCK", "−")}
        <span style={{ fontSize: 22, fontWeight: 800, color: FT.textSub }}>=</span>
        <span style={{ background: FT.navy, color: "#fff", borderRadius: 12, padding: "12px 16px", fontWeight: 800, fontSize: 14 }}>Variation de stock (L)</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 10, marginTop: 16 }}>
        {issue("ok", "CONSOMMATION", <CheckCircle2 />, "Variation ≥ 0", ["C'est la consommation du site sur la période", "Comparée au Closing, à la CPH et à l'instrumentée"])}
        {issue("erreur", "ANOMALIE", <AlertTriangle />, "Variation < 0 (au-delà de −1 L)", ["Anomalie : mouvement manquant ou relevé faux", "Jamais certifiable, à corriger à la source"])}
        {issue("inactif", "NON CALCULABLE", <XCircle />, "Stock manquant", ["Pas de stock initial ou final exploitable", "Bilan « non calculable » (jamais 0 L inventé)"])}
      </div>
    </div>
  );
}

const STATUS: Array<{ label: string; etat: Etat; text: string }> = [
  { label: "Prêt à certifier", etat: "ok", text: "Score ≥ 80, aucun point de réserve : le Fuel Manager peut certifier." },
  { label: "Estimation avec réserve", etat: "partiel", text: "Score 50–79, stock estimé ou relevé hors borne : à lire avec prudence." },
  { label: "Variation calculée (à contrôler)", etat: "erreur", text: "Variation négative : anomalie visible, jamais certifiable." },
  { label: "Non calculable", etat: "inactif", text: "Stock manquant, trop ancien ou score < 50 : aucune valeur affichée." },
  { label: "Réelle certifiée", etat: "ok", text: "Validée explicitement par le Fuel Manager." },
];

function Statuses() {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 10 }}>
      {STATUS.map((s) => (
        <div key={s.label} style={{ display: "grid", gap: 7, padding: "12px 14px", borderRadius: 12,
          border: `1px solid ${s.etat === "ok" ? FT.border : COULEUR[s.etat].bd}`, background: s.etat === "partiel" ? "#FFFCF6" : FT.card }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: 14, fontWeight: 800, color: FT.text }}>{s.label}</span>
            <span style={{ width: 10, height: 10, borderRadius: 10, background: COULEUR[s.etat].fg, flex: "0 0 10px" }} aria-hidden />
          </div>
          <span style={{ fontSize: 12.5, color: FT.textMid }}>{s.text}</span>
        </div>
      ))}
    </div>
  );
}

const STEPS: Array<{ icon: ReactNode; title: string; text: string }> = [
  { icon: <Settings2 />, title: "Configuration", text: "Choisir le fichier (Closing ou Output App Fuel) et le mois qu'il couvre." },
  { icon: <Upload />, title: "Import", text: "Lecture, contrôle des sites, des dates et des capacités ; doublons refusés." },
  { icon: <RefreshCw />, title: "Recalcul immédiat", text: "Bilans du mois couvert et du suivant recalculés, sans attendre la nuit." },
  { icon: <Fuel />, title: "Suivis Consommations", text: "Résultats visibles par site, avec statut et écarts." },
  { icon: <Target />, title: "Contrôle & certification", text: "Audit des écarts, correction à la source, certification Fuel Manager." },
];

/** Même gabarit que la chaîne des données en tête de page : cartes numérotées reliées par des flèches. */
function ImportSteps() {
  return (
    <div className="doc-pipe" style={{ display: "flex", alignItems: "stretch", gap: 6 }}>
      {STEPS.map((s, i) => (
        <div key={s.title} style={{ display: "contents" }}>
          <div style={{ flex: "1 1 0", minWidth: 0, border: `2px solid ${COULEUR.ok.bd}`, borderRadius: 14, padding: "16px 12px",
            textAlign: "center", display: "grid", justifyItems: "center", alignContent: "start", gap: 8 }}>
            <span style={{ width: 42, height: 42, borderRadius: 42, background: FT.navy, color: "#fff", display: "grid", placeItems: "center", fontWeight: 800, fontSize: 17 }}>{i + 1}</span>
            <span style={{ display: "inline-flex", width: 18, height: 18, color: FT.textMid }}>{s.icon}</span>
            <div style={{ fontSize: 14.5, fontWeight: 800, color: FT.text }}>{s.title}</div>
            <div style={{ fontSize: 12.5, color: FT.textMid, lineHeight: 1.45 }}>{s.text}</div>
          </div>
          {i < STEPS.length - 1 && <Fleche etat="ok" />}
        </div>
      ))}
    </div>
  );
}

export function DocumentationSheet() {
  return (
    <div style={{ maxWidth: 1280, margin: "0 auto" }}>
      <style>{"@media (max-width: 900px){ .doc-flux{ flex-direction: column } .doc-flux .doc-pipe-fleche{ transform: rotate(90deg) } }"}</style>
      <div style={{ ...carte, padding: "16px 22px", marginBottom: 18, background: FT.headerGrad, color: FT.textOnDark, border: "none" }}>
        <div style={{ fontSize: 20, fontWeight: 800 }}>Documentation — Suivi Carburant</div>
        <div style={{ fontSize: 13, color: FT.textOnDarkSub, marginTop: 4 }}>
          D'où viennent les données, comment EnerTrack les traite et où les retrouver. Règles en vigueur : bilan-v3-mvp.
        </div>
      </div>
      <DocSources />
      <Section n={1} title="Vue d'ensemble : des sources aux écrans" sub="Chaque donnée affichée vient d'une source identifiée ; ENOC et Snowflake sont lus, jamais modifiés.">
        <FlowOverview />
      </Section>
      <Section n={2} title="Quelle source pour quel mois ?" sub="Le stock initial, les mouvements et le stock final ne viennent pas de la même source selon le mois.">
        <MonthRules />
      </Section>
      <Section n={3} title="Le calcul du bilan de stock" sub="Une seule formule, appliquée site par site sur la période exacte.">
        <Formula />
      </Section>
      <Section n={4} title="Lire le statut d'un bilan" sub="Le statut indique le niveau de confiance de la valeur affichée.">
        <Statuses />
      </Section>
      <Section n={5} title="Du fichier importé au résultat" sub="Ce qui se passe quand un fichier est importé dans la rubrique Configuration.">
        <ImportSteps />
        <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 14, fontSize: 12.5, color: FT.textMid }}>
          <ArrowDown size={14} /> Retirer un fichier supprime ses données et recalcule les mois concernés.
        </div>
      </Section>
    </div>
  );
}
