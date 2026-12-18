// src/features/fuel-tracking/sheets/StockProjectionAide.tsx
// Suivis Stock « Stocks projetés » : explication simple de chaque indicateur et de chaque champ, ouverte au clic
// (cartes KPI, en-têtes de colonnes, champs de la fiche site). Les textes reprennent les règles du calcul
// (fuel_tracking/services/stock_projection.py) avec les paramètres réellement appliqués.

import { createContext, useContext, useState, type CSSProperties, type ReactNode } from "react";
import { Info } from "lucide-react";
import type { ProjectionParametres } from "@/services/fuelTracking";
import { Modal } from "../ui";
import { FT } from "../theme";

export type Aide = { titre: string; bref: string; calcul: string; source: string; lecture?: string };

const PARAMS_FICHIER: ProjectionParametres = {
  seuil_jours: 7, seuil_min_l: 200, delai_j: 5, commande_max_j: 30, fraicheur_j: 15, tolerance_target: 0.2, jours_fms_min: 7, jours_derive: 7,
};

/** Textes d'aide, avec les paramètres réellement appliqués par le calcul. */
export function aides(p: ProjectionParametres = PARAMS_FICHIER): Record<string, Aide> {
  const tol = Math.round(p.tolerance_target * 100);
  return {
    // ── Indicateurs du tableau de bord
    "sites suivis": {
      titre: "Sites suivis",
      bref: "Nombre de sites pris en compte par la projection : sites avec un groupe électrogène (GE) et cuves sans GE.",
      calcul: "Tous les sites présents dans le moteur de consommation (CPH) sur la fenêtre des 41 derniers jours. « Stocks inconnus » = sites sans aucun relevé de stock : ils sont listés mais jamais comptés à 0 L.",
      source: "Base GE / référentiel des sites, données FMS (temps de marche).",
    },
    "stock du parc": {
      titre: "Stock du parc",
      bref: "Total des litres présents dans les cuves des sites dont le stock est connu, à la date des données.",
      calcul: "Somme du stock de chaque site. Le stock d'un site part de son dernier relevé, puis on ajoute chaque jour les livraisons et on retire la consommation. La valeur en FCFA = litres × prix du litre.",
      source: "Relevés de stock validés et bilans, tickets ENOC (livraisons), consommation calculée.",
    },
    "immédiat": {
      titre: "Immédiat",
      bref: "Sites à ravitailler tout de suite : leur stock est déjà sous le seuil, ou le délai de livraison ne laisse plus de marge.",
      calcul: `Marge avant commande = jours avant le seuil − délai de livraison (${p.delai_j} j). Marge ≤ 0 → « Immédiat ». « Stock nul » = sites dont la cuve est vide d'après le calcul.`,
      source: "Calcul de la projection, site par site.",
      lecture: "Ce sont les sites à mettre en tête de la prochaine tournée.",
    },
    "sous 7 jours": {
      titre: "Sous 7 jours",
      bref: "Sites qui devront être commandés dans les 7 prochains jours (après les « Immédiat »).",
      calcul: "Marge avant commande comprise entre 0 et 7 jours : « Sous 3 j » (≤ 3) et « Sous 7 j » (≤ 7).",
      source: "Calcul de la projection, site par site.",
    },
    "à sec sous 7 j": {
      titre: "À sec sous 7 jours",
      bref: "Sites dont la cuve serait vide d'ici 7 jours si aucune livraison n'arrive.",
      calcul: "Date de rupture = date des données + stock ÷ consommation journalière. Compté si cette date tombe dans les 7 jours (et dans les 14 jours pour le second chiffre).",
      source: "Calcul de la projection, site par site.",
    },
    "à confirmer": {
      titre: "Mesures à confirmer",
      bref: "Sites prioritaires dont le stock repose sur une mesure peu sûre : il faut faire vérifier le niveau sur place avant d'envoyer le camion.",
      calcul: `Une mesure est « à confirmer » si le dernier relevé a plus de ${p.fraicheur_j} jours, ou si le calcul jour par jour est passé sous zéro (signe d'un relevé ou d'une livraison manquants).`,
      source: "Date du dernier relevé de stock, grille de stock jour par jour.",
    },
    "stock à j+30": {
      titre: "Stock à J+30",
      bref: "Ce qu'il resterait dans les cuves du parc dans 30 jours sans aucune nouvelle livraison.",
      calcul: "Pour chaque site : stock d'aujourd'hui − 30 × consommation journalière retenue (jamais sous 0). Le pourcentage compare au stock d'aujourd'hui.",
      source: "Calcul de la projection.",
    },
    // ── Champs des tableaux et de la fiche site
    "stock": {
      titre: "Stock",
      bref: "Litres estimés dans la cuve du site à la date des données.",
      calcul: "Dernier relevé de stock, puis chaque jour : + livraisons EYDON + carte Total + ponctions − consommation (jamais sous 0). Recalé sur la jauge relevée après chaque ravitaillement.",
      source: "Relevés de stock validés, bilans, tickets ENOC.",
      lecture: "« n.d. » = aucun relevé : le stock n'est pas connu, il n'est pas compté à 0.",
    },
    "seuil": {
      titre: "Seuil de ravitaillement",
      bref: "Niveau en dessous duquel le site doit être ravitaillé.",
      calcul: `${p.seuil_jours} jours d'autonomie × consommation journalière retenue, avec un minimum de ${p.seuil_min_l} L.`,
      source: "Paramètres du fichier de projection ESCO.",
    },
    "autonomie": {
      titre: "Autonomie",
      bref: "Nombre de jours que le site peut tenir avec son stock actuel, sans livraison.",
      calcul: "Stock ÷ consommation journalière retenue.",
      source: "Calcul de la projection.",
    },
    "conso": {
      titre: "Consommation journalière retenue",
      bref: "Litres que le site consomme par jour, utilisés pour toute la projection.",
      calcul: "Heures de marche moyennes du GE sur les 7 derniers jours × CPH (litres par heure) du site. Si le temps de marche manque : consommation du dernier bilan de stock.",
      source: "FMS (heures de marche), moteur CPH, bilans de stock.",
    },
    "date limite": {
      titre: "Date limite de commande",
      bref: "Dernier jour pour passer commande afin que la livraison arrive avant que le site passe sous son seuil.",
      calcul: `Date de passage sous le seuil − délai de livraison (${p.delai_j} jours). « dépassée » = cette date est déjà passée.`,
      source: "Calcul de la projection.",
    },
    "rupture": {
      titre: "Rupture projetée",
      bref: "Jour où la cuve serait vide si rien n'est livré.",
      calcul: "Date des données + partie entière de (stock ÷ consommation journalière). « à sec » = déjà vide ; « > 1 an » = consommation très faible.",
      source: "Calcul de la projection.",
    },
    "à commander": {
      titre: "Quantité à commander",
      bref: "Litres à livrer au site.",
      calcul: `Au plus ${p.commande_max_j} jours de consommation, sans dépasser la place libre dans la cuve (capacité − stock).`,
      source: "Capacité de cuve (Base cuves), calcul de la projection.",
      lecture: "« n.d. » = capacité de cuve inconnue : à renseigner dans « Cuves à traiter ».",
    },
    "priorité": {
      titre: "Priorité de ravitaillement",
      bref: "Ordre dans lequel les sites doivent être ravitaillés.",
      calcul: `Marge avant commande (jours avant le seuil − ${p.delai_j} j de délai) : 1 Immédiat (≤ 0), 2 sous 3 j, 3 sous 7 j, 4 sous 14 j, 5 au-delà, 6 sans consommation, « n.d. » stock inconnu.`,
      source: "Calcul de la projection.",
    },
    "mesure": {
      titre: "Mesure du stock",
      bref: "Fiabilité du stock affiché.",
      calcul: `« Fiable » : relevé de moins de ${p.fraicheur_j} jours et calcul jamais passé sous zéro. « À confirmer » : sinon. « Stock inconnu » : aucun relevé.`,
      source: "Relevés de stock, grille jour par jour.",
      lecture: "● fiable · ○ à confirmer.",
    },
    "marge": {
      titre: "Marge avant commande",
      bref: "Nombre de jours qui restent avant de devoir commander.",
      calcul: `Jours avant le seuil − délai de livraison (${p.delai_j} j). Négatif = en retard.`,
      source: "Calcul de la projection.",
    },
    "jours avant le seuil": {
      titre: "Jours avant le seuil",
      bref: "Combien de jours avant que le stock passe sous le seuil.",
      calcul: "(Stock − seuil) ÷ consommation journalière ; 0 si le stock est déjà sous le seuil.",
      source: "Calcul de la projection.",
    },
    "passage sous le seuil": {
      titre: "Date de passage sous le seuil",
      bref: "Jour où le stock projeté descend sous le seuil.",
      calcul: "Date des données + jours avant le seuil.",
      source: "Calcul de la projection.",
    },
    "rh": {
      titre: "Rh — heures de marche du GE",
      bref: "Nombre d'heures où le groupe électrogène a tourné dans la journée.",
      calcul: "Différence du compteur d'heures FMS entre deux jours ; à défaut le % de marche du jour × 24 ; sinon pas de valeur (« · »).",
      source: "FMS (Snowflake).",
    },
    "cph": {
      titre: "CPH",
      bref: "Consommation du GE en litres par heure de marche.",
      calcul: "Valeur du moteur CPH d'EnerTrack ; à défaut la CPH du fichier Base GE.",
      source: "Moteur CPH, Base GE.",
    },
    "statut ge": {
      titre: "Statut de fonctionnement du GE",
      bref: "Le GE tourne-t-il comme prévu ?",
      calcul: `Rh cible = target mensuel ÷ 30,5 ÷ CPH. « Critique » : Rh moyen des 41 jours au-delà du Rh cible + ${tol} %. « À surveiller » : pas de cible, ou au moins ${p.jours_derive} jours au-delà de cette limite. Sinon « OK ». Moins de ${p.jours_fms_min} jours de données : « Données insuffisantes ».`,
      source: "FMS, targets fuel des sites.",
    },
    "statut consommation": {
      titre: "Statut de consommation",
      bref: "La consommation retenue est-elle cohérente avec la cible du site ?",
      calcul: `Limite = target journalier + ${tol} %. « Critique » : conso moyenne des 41 jours au-delà. « À surveiller » : conso retenue au-delà, au moins ${p.jours_derive} jours au-delà, ou pas de target. « Sans CPH » si la CPH manque.`,
      source: "Moteur CPH, targets fuel.",
    },
    "target rh": {
      titre: "Rh cible",
      bref: "Heures de marche par jour attendues pour respecter le target fuel du site.",
      calcul: "Target mensuel (L) ÷ 30,5 jours ÷ CPH (L/h).",
      source: "Targets fuel, moteur CPH.",
    },
    "tendance": {
      titre: "Tendance 7 jours",
      bref: "Le GE tourne-t-il plus ou moins ces 7 derniers jours qu'en moyenne ?",
      calcul: "Rh moyen des 7 derniers jours ÷ Rh moyen de la fenêtre de 41 jours − 1.",
      source: "FMS.",
    },
    "livré eydon": {
      titre: "Livré EYDON",
      bref: "Litres livrés par camion (EYDON).",
      calcul: "Quantité réelle du ticket ENOC (à défaut la quantité approuvée), au jour de l'opération.",
      source: "Tickets ENOC qualifiés « Truck ».",
    },
    "livré total": {
      titre: "Livré TOTAL",
      bref: "Litres achetés avec la carte carburant Total.",
      calcul: "Quantité du ticket ENOC « carte Total », au jour de l'opération.",
      source: "Tickets ENOC qualifiés « carte Total ».",
    },
    "ponction": {
      titre: "Ponction",
      bref: "Carburant retiré d'une cuve pour un autre site (négatif) ou reçu d'un autre site (positif).",
      calcul: "Quantité du ticket ENOC de ponction, retirée au site source et ajoutée au site destination.",
      source: "Tickets ENOC qualifiés « ponction ».",
    },
    "écart": {
      titre: "Écart fuel / vols",
      bref: "Différence entre la jauge relevée avant un ravitaillement et le stock attendu par le calcul.",
      calcul: "Jauge avant ravitaillement − (stock de la veille − consommation du jour). Un écart sous −50 L est signalé : fuite, vol ou erreur de relevé possibles.",
      source: "Jauges des tickets ENOC, grille de stock.",
    },
    "stock fin de journée": {
      titre: "Stock en fin de journée",
      bref: "Stock calculé à la fin de chaque jour passé.",
      calcul: "Stock de la veille + livraisons − consommation du jour, recalé sur la jauge après ravitaillement.",
      source: "Relevés, tickets ENOC, consommation calculée.",
    },
    "stock de départ": {
      titre: "Stock de départ",
      bref: "Relevé utilisé comme point de départ du calcul.",
      calcul: "Le plus récent entre le relevé validé du registre de stock et le stock final du dernier bilan.",
      source: "Registre stock, bilans de stock.",
    },
    "actualisation": {
      titre: "Statut d'actualisation",
      bref: "Le stock a-t-il été mesuré récemment ?",
      calcul: `« Actualisé » : relevé de moins de ${p.fraicheur_j} jours ; « À rafraîchir » : plus ancien ; « Non renseigné » : aucun relevé.`,
      source: "Date du dernier relevé.",
    },
    "alerte": {
      titre: "Alerte autonomie",
      bref: "« À ravitailler » si le stock est déjà sous le seuil.",
      calcul: "Stock < seuil de ravitaillement.",
      source: "Calcul de la projection.",
    },
    "cuve": {
      titre: "Capacité de la cuve",
      bref: "Volume maximal de la cuve du site.",
      calcul: "Dernier fichier Base cuves ; à défaut, données précédentes. Sert à plafonner la quantité à commander.",
      source: "Base cuves (Configuration / Cuves à traiter).",
    },
    "jours avec donnée fms": {
      titre: "Jours avec donnée FMS",
      bref: "Nombre de jours de la fenêtre où l'on a un temps de marche du GE.",
      calcul: `Jours avec une valeur Rh sur les 41 jours. Moins de ${p.jours_fms_min} → « Données insuffisantes ».`,
      source: "FMS.",
    },
    "fuel target": {
      titre: "Fuel target",
      bref: "Litres prévus par mois pour le site.",
      calcul: "Target mensuel actif du site.",
      source: "Targets fuel (KPIs par site, New Target, abaque).",
    },
  };
}

/** Retrouve l'aide d'un libellé (KPI, en-tête de colonne…), unités et précisions ignorées. */
const ALIAS: [RegExp, string][] = [
  [/^sites suivis/, "sites suivis"], [/^stock du parc/, "stock du parc"], [/^immédiat/, "immédiat"], [/^sous 7 jours/, "sous 7 jours"],
  [/^à sec/, "à sec sous 7 j"], [/^à confirmer|^mesure à confirmer/, "à confirmer"], [/^stock à j\+30/, "stock à j+30"],
  [/^stock fin de journée/, "stock fin de journée"], [/^stock de départ/, "stock de départ"],
  [/^stock (retenu|aujourd|le |ce jour)|^stock$/, "stock"], [/^seuil/, "seuil"], [/^auton/, "autonomie"],
  [/^conso (journalière|\[l\/j\])|^conso journ/, "conso"], [/^date limite/, "date limite"], [/^rupture/, "rupture"], [/^date de rupture/, "rupture"],
  [/^(quantité )?à commander/, "à commander"], [/^priorité/, "priorité"], [/^mes(\.|ure)/, "mesure"], [/^marge/, "marge"],
  [/^jours avant le seuil/, "jours avant le seuil"], [/passage sous le seuil/, "passage sous le seuil"], [/^rh (moyen|retenu)|^rh \[|^rh$|^rh moyen par ge/, "rh"],
  [/^cph/, "cph"], [/^statut (fonctionnement )?ge|^statut fonctionnement/, "statut ge"], [/^statut consommation/, "statut consommation"],
  [/^target rh/, "target rh"], [/^tendance/, "tendance"], [/^livré eydon/, "livré eydon"], [/^livré total/, "livré total"],
  [/^ponction/, "ponction"], [/^(total )?écart/, "écart"], [/^écarts/, "écart"], [/^statut d'actualisation/, "actualisation"],
  [/^alerte/, "alerte"], [/^cuve/, "cuve"], [/^jours avec donnée fms/, "jours avec donnée fms"], [/^fuel target/, "fuel target"],
  [/^conso$|^conso du parc/, "conso"],
];
export function cleAide(label: string): string | null {
  const t = label.toLowerCase().replace(/\s*\[[^\]]*\]/g, "").trim();
  for (const [re, k] of ALIAS) if (re.test(t)) return k;
  return null;
}

// ─── Contexte : ouvrir l'explication depuis n'importe quel composant ────────
type Ouvrir = (label: string, valeur?: ReactNode) => void;
const AideCtx = createContext<{ ouvrir: Ouvrir; params?: ProjectionParametres }>({ ouvrir: () => undefined });
export const useAide = () => useContext(AideCtx);

export function AideProvider({ params, children }: { params?: ProjectionParametres; children: ReactNode }) {
  const [ouvert, setOuvert] = useState<{ label: string; valeur?: ReactNode } | null>(null);
  const a = ouvert ? aides(params)[cleAide(ouvert.label) ?? ""] : null;
  return (
    <AideCtx.Provider value={{ ouvrir: (label, valeur) => setOuvert({ label, valeur }), params }}>
      {children}
      {ouvert && (
        <Modal title={a?.titre ?? ouvert.label} onClose={() => setOuvert(null)} maxWidth={520}>
          {ouvert.valeur !== undefined && (
            <div style={{ background: FT.blueL, borderRadius: 10, padding: "10px 14px", marginBottom: 14 }}>
              <div style={{ fontSize: 10.5, fontWeight: 800, color: FT.textSub }}>VALEUR AFFICHÉE</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: FT.navy }}>{ouvert.valeur}</div>
            </div>
          )}
          {a ? (
            <div style={{ display: "grid", gap: 12, fontSize: 13.5, color: FT.text, lineHeight: 1.5 }}>
              <div style={{ fontSize: 14.5 }}>{a.bref}</div>
              <Bloc titre="Comment c'est calculé">{a.calcul}</Bloc>
              {a.lecture && <Bloc titre="Comment le lire">{a.lecture}</Bloc>}
              <Bloc titre="D'où viennent les données">{a.source}</Bloc>
            </div>
          ) : <div style={{ fontSize: 13, color: FT.textMid }}>Pas d'explication pour ce champ.</div>}
        </Modal>
      )}
    </AideCtx.Provider>
  );
}

function Bloc({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <div>
      <div style={{ fontSize: 11, fontWeight: 800, color: FT.textSub, letterSpacing: ".04em", textTransform: "uppercase", marginBottom: 3 }}>{titre}</div>
      <div style={{ color: FT.textMid }}>{children}</div>
    </div>
  );
}

/** Libellé cliquable (ⓘ) qui ouvre l'explication ; libellé simple s'il n'y a pas d'aide. */
export function Explicable({ label, valeur, children, style }: { label: string; valeur?: ReactNode; children?: ReactNode; style?: CSSProperties }) {
  const { ouvrir } = useAide();
  if (!cleAide(label)) return <>{children ?? label}</>;
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); ouvrir(label, valeur); }} title="Cliquer pour l'explication"
            style={{ all: "unset", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4, ...style }}
            className="sp-click">
      {children ?? label}
      <Info size={11} aria-label="explication" style={{ opacity: 0.55, flexShrink: 0 }} />
    </button>
  );
}

/** En-tête de colonne avec explication au clic. */
export function Th({ label, style }: { label: string; style: CSSProperties }) {
  return <th scope="col" style={style}><Explicable label={label} /></th>;
}
