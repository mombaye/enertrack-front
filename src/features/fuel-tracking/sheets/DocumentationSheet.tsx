// src/features/fuel-tracking/sheets/DocumentationSheet.tsx
// Rubrique « Documentation » du Suivi Carburant : d'où viennent les données, comment elles sont traitées, où elles s'affichent.
// En tête : chaîne des données et « qui alimente quoi », avec l'état réel des sources (DocSources, GET /sources/) ;
// en dessous, les règles ; leurs paramètres (version, ordre des sources, seuils) sont lus dans le moteur (GET /sources/, regles). Un seul design pour toute la page (demande du 24/12/2026) : celui de
// DocSources (cartes, titres en capitales, pastilles d'état, flèches).
import type { CSSProperties, ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { getSourcesFuel, type ReglesFuel } from "@/services/fuelTracking";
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
        <Node code="FICHIER" icon={<FileSpreadsheet />} title="Clôture de novembre 2026 (import S5)" lines={["Stock figé au 30/11 et relevé de départ de chaque site", "Chiffres reçus par la Finance : verrouillés", "Point de départ de toutes les clôtures suivantes"]} />
        <Node code="FICHIER" icon={<FileSpreadsheet />} title="Fichiers mensuels et Base GE" lines={["Closing / Output App Fuel : stocks des mois jusqu'à octobre", "Onglet GENSET DB (abaque CPH)", "Base GE, Base cuves : puissances et capacités"]} />
        <Node code="ENOC" icon={<Truck />} title="ENOC (MongoDB, lecture seule)" lines={["Livraisons, ponctions, rajouts, retraits", "Relevés de terrain, de gardien et niveaux des tickets", "Vols, vidanges et écarts d'inventaire déclarés"]} />
        <Node code="SNOW" icon={<Database />} title="Snowflake (lecture seule)" lines={["Temps de marche GE, puissance", "Conso instrumentée (capteurs)", "Capacité des cuves"]} />
      </Column>
      <Fleche etat="ok" />
      <Column n={2} label="Traitement EnerTrack">
        <Node icon={<Upload />} title="Import (rubrique Configuration)" lines={["Format détecté automatiquement", "Mois déclaré + contrôle des dates", "Doublons refusés, fichier retirable"]} />
        <Node icon={<Gauge />} title="Choix des stocks" lines={["Départ : stock figé du mois précédent", "Fin : relevé le plus proche du dernier jour (voir section 2)", "Sans relevé : stock estimé, jamais certifié"]} />
        <Node icon={<Calculator />} title="Bilan de stock par site" lines={["Formule unique (voir section 3)", "Le même calcul alimente tous les écrans", "Chaque mouvement porte son numéro de demande ENOC"]} />
        <Node icon={<Cpu />} title="Références de contrôle" lines={["Conso théorique : heures de marche × CPH retenus, la même dans Suivi Conso Fuel et Contrôle CPH", "Abaque jour par jour : contrôle, dans la fiche du site", "Conso instrumentée Snowflake (contrôle)", "Contrôle des données ENOC : anomalies à corriger"]} />
      </Column>
      <Fleche etat="ok" />
      <Column n={3} label="Sorties (écrans)">
        <Node icon={<Fuel />} title="Suivis Consommations" lines={["Conso, stock et livraisons de la période", "Écart mesuré / théorique par site", "Chaîne comptable et envoi à la Finance"]} />
        <Node icon={<ShieldCheck />} title="Certification" lines={["Verdict automatique, entre deux relevés réels", "Validateur : « à qualifier » et « avec réserve »"]} />
        <Node icon={<LayoutDashboard />} title="Dashboard / Stock / Commandes" lines={["Stock final = base de la commande", "Conso / jour = besoin estimé", "Santé des données"]} />
      </Column>
    </div>
  );
}

type Cell = { text: string; src: string; code: string };
const MONTHS: Array<{ mois: string; mode: string; ini: Cell; mv: Cell; fin: Cell; result: string }> = [
  { mois: "Jusqu'à octobre 2026", mode: "Mois CALCULÉ (stocks du fichier)",
    ini: { text: "Stock initial du fichier", src: "Closing / Output App Fuel", code: "FICHIER" }, mv: { text: "Mouvements qualifiés", src: "ENOC", code: "ENOC" },
    fin: { text: "Stock final du fichier", src: "Closing / Output App Fuel", code: "FICHIER" }, result: "Calculé par EnerTrack · conso du fichier affichée pour contrôle" },
  { mois: "Novembre 2026", mode: "Mois CLÔTURÉ (verrouillé)",
    ini: { text: "Stock de fin d'octobre", src: "Clôture Excel", code: "FICHIER" }, mv: { text: "Livraisons de la clôture", src: "Clôture Excel", code: "FICHIER" },
    fin: { text: "Stock de fin reçu par la Finance", src: "Import S5", code: "FICHIER" }, result: "Chiffres verrouillés · recalcul EnerTrack affiché à part, en test" },
  { mois: "Décembre 2026 et suivants", mode: "Mois CALCULÉ (chaînes de stock)",
    ini: { text: "Stock figé du mois précédent", src: "EnerTrack", code: "ENERTRACK" }, mv: { text: "Mouvements à leur date de réalisation", src: "ENOC, avec numéro de demande", code: "ENOC" },
    fin: { text: "Relevé le plus proche du dernier jour, sinon stock estimé", src: "ENOC", code: "ENOC" }, result: "Figé à l'envoi à la Finance ; toute correction tardive passe en régularisation du mois suivant" },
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
        <RefreshCw size={14} /> Chaînage : le stock figé d'un mois est le stock de départ du mois suivant ; un bilan qui ne s'enchaîne pas est refusé.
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
        {terme("Pertes validées (vols, vidanges, fuites)", "PERTE", "−")}
        {terme("Écart d'inventaire", "COMPTES", "−")}
        {terme("Stock final", "STOCK", "−")}
        <span style={{ fontSize: 22, fontWeight: 800, color: FT.textSub }}>=</span>
        <span style={{ background: FT.navy, color: "#fff", borderRadius: 12, padding: "12px 16px", fontWeight: 800, fontSize: 14 }}>Conso déclarée (L)</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 10, marginTop: 16 }}>
        {issue("ok", "MESURÉE", <CheckCircle2 />, "Un relevé réel ferme la période", ["La conso est mesurée par le bilan de stock", "Écart avec la théorique calculé, site certifiable"])}
        {issue("partiel", "ESTIMÉE", <AlertTriangle />, "Aucun relevé de fin", ["Conso estimée = conso théorique", "Écart « non mesurable », jamais certifiée"])}
        {issue("inactif", "NON CALCULABLE", <XCircle />, "Stock ou conso théorique absent", ["Affiché « n.d. » avec le motif", "Jamais 0 L inventé"])}
      </div>
    </div>
  );
}

const STATUS: Array<{ label: string; etat: Etat; text: string }> = [
  { label: "Certifié", etat: "ok", text: "Écart dans le seuil entre deux relevés réels ; ou écart expliqué par une perte validée." },
  { label: "À qualifier", etat: "erreur", text: "Écart hors seuil : le validateur indique la nature (vol, vidange, fuite, erreur de relevé)." },
  { label: "Non certifié · variation négative", etat: "erreur", text: "La cuve finit plus haut que tout ce qui y est entré : livraison absente d'ENOC ou relevé faux." },
  { label: "Avec réserve, à valider", etat: "partiel", text: "Une conversion de cuve est incertaine : le validateur confirme ou refuse." },
  { label: "Période ouverte", etat: "partiel", text: "Aucun relevé réel ne ferme encore la période : stock et conso estimés." },
  { label: "Non certifiable", etat: "inactif", text: "Une borne est une estimation, ou une livraison n'est pas confirmée dans ENOC." },
  { label: "Bilan terrain non calculable", etat: "inactif", text: "Conso théorique ou relevé absent : l'écart ne peut pas être contrôlé, le motif est donné." },
  { label: "Conso non calculable", etat: "inactif", text: "Autre notion : la chaîne comptable n'a pas de stock ou de taux utilisable, la conso du mois est n.d." },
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
  { icon: <Settings2 />, title: "Configuration", text: "Choisir le fichier (Closing, Base GE, Base cuves…) et le mois qu'il couvre." },
  { icon: <Upload />, title: "Import", text: "Lecture, contrôle des sites, des dates et des capacités ; doublons refusés." },
  { icon: <RefreshCw />, title: "Recalcul immédiat", text: "Bilans du mois couvert et du suivant recalculés, sans attendre la nuit." },
  { icon: <Fuel />, title: "Suivis Consommations", text: "Résultats visibles par site, avec statut et écarts." },
  { icon: <Target />, title: "Contrôle & certification", text: "Écarts analysés, saisies corrigées dans ENOC, certification." },
];

const L = (v: number) => v.toLocaleString("fr-FR");
const jour = (iso: string) => iso.split("-").reverse().join("/");

/** Paramètres du calcul, lus dans le moteur : jamais recopiés à la main ici. */
function Regles({ r, chargement }: { r?: ReglesFuel; chargement: boolean }) {
  if (!r) return <div role="status" style={{ fontSize: 12.5, color: FT.textMid }}>{chargement ? "Chargement des règles…" : "Règles en vigueur non disponibles (API à mettre à jour ou injoignable)."}</div>;
  const lignes: Array<[string, string]> = [
    ["Relevé de fin de période", `Le plus proche du dernier jour, entre ${r.fenetre_avant_j} jours avant et ${r.fenetre_apres_j} jours après`],
    ["Plusieurs sources le même jour", r.ordre_sources.map((x, i) => `${i + 1}. ${x.libelle}`).join(" · ")],
    ["Certification", r.seuil_formule ? `Écart d'au plus ${r.seuil_formule.replace(" %", " % de la théorique")}${r.regle_version ? ` (règle ${r.regle_version}${r.regle_du ? `, en vigueur le ${jour(r.regle_du)}` : ""}${r.regle_auteur ? `, décidée par ${r.regle_auteur}` : ""})` : ""}` : `Écart d'au plus ${L(r.seuil_fixe_l)} L ou ${L(r.seuil_pct)} % de la théorique (le plus grand des deux)`],
    ...(r.regle_suivante ? [["Certification, à venir", `À partir du ${jour(r.regle_suivante.du)} : écart d'au plus ${r.regle_suivante.formule.replace(" %", " % de la théorique")} (règle ${r.regle_suivante.version}, décidée par ${r.regle_suivante.auteur})`] as [string, string]] : []),
    ["Ticket validé, non clôturé", `Compté pendant ${r.ticket_valide_age_max_j} jours au plus, marqué « livraison non confirmée »`],
    ["Ticket incohérent", `Refusé comme relevé si niveau avant + quantité ≠ niveau après (tolérance ${L(r.ticket_tolerance_l)} L ou ${L(r.ticket_tolerance_pct)} %) ; la quantité reste comptée`],
    ["Régularisation", `Commentaire obligatoire au-delà de ${L(r.commentaire_regularisation_l)} L`],
    ["Période sans relevé", `Alerte au-delà de ${r.alerte_periode_ouverte_j} jours`],
  ];
  return (
    <dl style={{ margin: 0, display: "grid", gap: 8 }}>
      {lignes.map(([k, v]) => (
        <div key={k} style={{ display: "grid", gridTemplateColumns: "minmax(150px, 240px) 1fr", gap: 14, padding: "10px 14px", border: `1px solid ${FT.border}`, borderRadius: 12 }}>
          <dt style={{ fontSize: 13, fontWeight: 800, color: FT.text }}>{k}</dt><dd style={{ margin: 0, fontSize: 13, color: FT.textMid }}>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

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
  const q = useQuery({ queryKey: ["fuel-sources"], queryFn: getSourcesFuel, staleTime: 60_000 });
  const regles = q.data?.regles;
  return (
    <div style={{ maxWidth: 1280, margin: "0 auto" }}>
      <style>{"@media (max-width: 900px){ .doc-flux{ flex-direction: column } .doc-flux .doc-pipe-fleche{ transform: rotate(90deg) } }"}</style>
      <div style={{ ...carte, padding: "16px 22px", marginBottom: 18, background: FT.headerGrad, color: FT.textOnDark, border: "none" }}>
        <div style={{ fontSize: 20, fontWeight: 800 }}>Documentation — Suivi Carburant</div>
        <div style={{ fontSize: 13, color: FT.textOnDarkSub, marginTop: 4 }}>
          D'où viennent les données, comment EnerTrack les traite et où les retrouver. Règles en vigueur : {regles?.version ?? (q.isLoading ? "…" : "non disponibles")}.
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
      <Section n={5} title="Règles et seuils en vigueur" sub="Valeurs lues directement dans le calcul.">
        <Regles r={regles} chargement={q.isLoading} />
      </Section>
      <Section n={6} title="Du fichier importé au résultat" sub="Ce qui se passe quand un fichier est importé dans la rubrique Configuration.">
        <ImportSteps />
        <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 14, fontSize: 12.5, color: FT.textMid }}>
          <ArrowDown size={14} /> Retirer un fichier supprime ses données et recalcule les mois concernés.
        </div>
      </Section>
    </div>
  );
}
