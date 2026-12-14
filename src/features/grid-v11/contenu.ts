// src/features/grid-v11/contenu.ts
// Contenu de référence du « Dossier GRID v1.1 » : exigences du dossier Améliorations v1.1,
// décisions et journal des changements livrés (état au 14/12/2026).
// À mettre à jour à chaque lot livré ou décision prise.

export type Etat = "FAIT" | "PARTIEL" | "BLOQUE" | "NON_TRAITE" | "HORS_DEV";
export type Famille = "Socle commun (TR)" | "Harmonisation (HA)" | "Certification (CE)" | "Estimation / Provision (ES)" | "Preuve (QA)";
/** Écran où se trouve la fonctionnalité (chaque fonction reste à sa place dans l'application). */
export type Lien = "parametres" | "provision" | "coefficients" | "controle-a-posteriori" | "certification" | "controles-certification";
export const LIENS: Record<Lien, { to: string; label: string }> = {
  parametres: { to: "/billing/sonatel/config/grid-parameters", label: "Config Sonatel → Paramètres SENELEC" },
  provision: { to: "/modules/estimation", label: "Estimation" },
  coefficients: { to: "/modules/estimation?onglet=coefficients", label: "Estimation → Coefficients K · S · F" },
  "controle-a-posteriori": { to: "/modules/estimation?onglet=controle", label: "Estimation → Contrôle a posteriori" },
  certification: { to: "/certification", label: "Certification" },
  "controles-certification": { to: "/certification#controles", label: "Certification → Contrôles C01…C27" },
};
export type Exigence = { id: string; titre: string; famille: Famille; etat: Etat; detail: string; lien?: Lien };

export const ETAT_STYLE: Record<Etat, { label: string; color: string; bg: string }> = {
  FAIT: { label: "Fait", color: "#059669", bg: "#f0fdf4" },
  PARTIEL: { label: "Partiel", color: "#d97706", bg: "#fffbeb" },
  BLOQUE: { label: "Bloqué", color: "#dc2626", bg: "#fef2f2" },
  NON_TRAITE: { label: "Non traité", color: "#64748b", bg: "#f1f5f9" },
  HORS_DEV: { label: "Hors développement", color: "#7c3aed", bg: "#faf5ff" },
};

const TR: Famille = "Socle commun (TR)", HA: Famille = "Harmonisation (HA)", CE: Famille = "Certification (CE)",
  ES: Famille = "Estimation / Provision (ES)", QA: Famille = "Preuve (QA)";

export const EXIGENCES: Exigence[] = [
  { id: "TR-01", famille: TR, titre: "Référentiel horodaté site / police / compteur", etat: "BLOQUE", detail: "Gros chantier ; données DA-04 et DA-05 attendues." },
  { id: "TR-02", famille: TR, titre: "Paramètres datés, aucun seuil en dur", etat: "FAIT", detail: "Table GridParameter : une nouvelle valeur = une nouvelle ligne datée.", lien: "parametres" },
  { id: "TR-03", famille: TR, titre: "Moteur tarifaire SENELEC unique", etat: "FAIT", detail: "Un seul calcul, partagé par la provision et la certification." },
  { id: "TR-04", famille: TR, titre: "Table des mesures indépendantes", etat: "NON_TRAITE", detail: "Gros chantier : le FMS est lu directement dans Snowflake." },
  { id: "TR-05", famille: TR, titre: "Pièces typées, poste par poste", etat: "BLOQUE", detail: "Gros chantier + données DA-06 / DA-08 ; H2 absent." },
  { id: "TR-06", famille: TR, titre: "Journal de calcul", etat: "NON_TRAITE", detail: "Prévu après TR-02." },
  { id: "TR-07", famille: TR, titre: "Écran d'administration des paramètres", etat: "PARTIEL", detail: "Saisie dans l'admin Django (ajout seul) ; consultation dans Config Sonatel.", lien: "parametres" },
  { id: "TR-08", famille: TR, titre: "Exports poste par poste", etat: "NON_TRAITE", detail: "Seuls les exports d'écran existent." },
  { id: "TR-09", famille: TR, titre: "Référentiel enrichi (indoor, PwC, PwM, AC)", etat: "BLOQUE", detail: "Disponibilité réseau et périodes FMS absentes (DA-14 à DA-19)." },

  { id: "HA-01", famille: HA, titre: "Redevance BT proratisée", etat: "FAIT", detail: "Paramètre REDEVANCE_MENSUELLE ; valeurs à confirmer (DA-01).", lien: "parametres" },
  { id: "HA-02", famille: HA, titre: "Assiette cos φ et TCO incluant la pénalité", etat: "FAIT", detail: "Moteur unique : cos φ et TCO calculés sur K1 + K2 + prime fixe + pénalité (vérifié par test)." },
  { id: "HA-03", famille: HA, titre: "Pertes transformateur : lecture et table", etat: "BLOQUE", detail: "Table de référence attendue (DA-03). Palier 630 kVA corrigé à 1,30." },
  { id: "HA-04", famille: HA, titre: "Grille tarifaire unique datée", etat: "BLOQUE", detail: "Historique des grilles attendu (DA-02)." },
  { id: "HA-05", famille: HA, titre: "Tranches BT tronquées", etat: "FAIT", detail: "Tranches proratisées et tronquées, double comptage supprimé." },
  { id: "HA-06", famille: HA, titre: "TVA", etat: "BLOQUE", detail: "Décision D2." },

  { id: "CE-01", famille: CE, titre: "Prime fixe × PS", etat: "FAIT", detail: "Prouvé par test." },
  { id: "CE-02", famille: CE, titre: "Moteur clients généraux BT", etat: "BLOQUE", detail: "Décisions D2 (TVA) et D3 (périmètre BT)." },
  { id: "CE-03", famille: CE, titre: "Chevauchement de périodes par intersection", etat: "FAIT", detail: "Intersection d'intervalles ; l'égalité de bornes n'est pas un doublon, une période identique l'est." },
  { id: "CE-04", famille: CE, titre: "Factures groupées", etat: "BLOQUE", detail: "Pièces typées (TR-05) et donnée DA-06." },
  { id: "CE-05", famille: CE, titre: "Notes de crédit", etat: "BLOQUE", detail: "Pièces typées (TR-05)." },
  { id: "CE-06", famille: CE, titre: "Tables de référence", etat: "FAIT", detail: "Dans GridParameter, avec la source de chaque valeur.", lien: "parametres" },
  { id: "CE-07", famille: CE, titre: "Majoration avec rappels", etat: "FAIT", detail: "Rappels inclus, H1 corrigé." },
  { id: "CE-08", famille: CE, titre: "Seuil de variation paramétrable", etat: "FAIT", detail: "Paramètre SEUIL_VARIATION_MONTANT_PCT ; valeur 7 % à confirmer (D1).", lien: "parametres" },
  { id: "CE-09", famille: CE, titre: "Écart de mesure borné des deux côtés", etat: "FAIT", detail: "|ratio − 1| ≤ 5 % certifié ; ≤ 50 % analyses à faire ; au-delà mesure à vérifier.", lien: "certification" },
  { id: "CE-10", famille: CE, titre: "Repli ACM en puissance active", etat: "BLOQUE", detail: "U, I et cos φ par phase à confirmer dans Snowflake." },
  { id: "CE-11", famille: CE, titre: "Tarif à la date de la période", etat: "PARTIEL", detail: "Sélection faite ; prorata à cheval sur deux grilles attend DA-02." },
  { id: "CE-12", famille: CE, titre: "Pertes retirées avant recoupement FMS", etat: "FAIT", detail: "Majoration retirée de la conso facturée quand la facture prouve qu'elle y est incluse ; clim de baie : DA-12.", lien: "certification" },
  { id: "CE-13", famille: CE, titre: "TCO selon la tension", etat: "BLOQUE", detail: "Tension par police attendue (DA-05)." },
  { id: "CE-14", famille: CE, titre: "Statut dérivé des résultats de contrôle", etat: "BLOQUE", detail: "Gros chantier, lié à la décision D4." },
  { id: "CE-15", famille: CE, titre: "Décision contrepassable", etat: "BLOQUE", detail: "Décision D4." },
  { id: "CE-16", famille: CE, titre: "Plausibilité de la Pmax (C17)", etat: "BLOQUE", detail: "Relevés U/I attendus (DA-04)." },
  { id: "CE-17", famille: CE, titre: "Chaînage de tous les index", etat: "PARTIEL", detail: "K1, K2, réactif et H1 chaînés, index décroissant signalé. H2 non importé (TR-05) ; signal non bloquant tant que D4 n'est pas tranchée.", lien: "certification" },
  { id: "CE-18", famille: CE, titre: "Recalcul du cos φ", etat: "NON_TRAITE", detail: "Après import de H2." },
  { id: "CE-19", famille: CE, titre: "Seuils de monitoring 45/90 jours", etat: "PARTIEL", detail: "Un seul seuil paramétré pour l'instant.", lien: "parametres" },
  { id: "CE-20", famille: CE, titre: "Couche 0 : C01 à C05", etat: "PARTIEL", detail: "C01, C03, C04 faits. C02 attend D2 (TVA), C05 attend TR-05.", lien: "controles-certification" },
  { id: "CE-21", famille: CE, titre: "Continuité du calendrier (C08)", etat: "FAIT", detail: "Trou chiffré en jours et en FCFA HT.", lien: "controles-certification" },
  { id: "CE-22", famille: CE, titre: "Encadrement par l'index PM (C13)", etat: "BLOQUE", detail: "Relevé PM absent (DA-11)." },
  { id: "CE-23", famille: CE, titre: "Bouclage annuel et factures estimées", etat: "NON_TRAITE", detail: "Seul l'indicateur facture estimée existe." },
  { id: "CE-24", famille: CE, titre: "Borne physique (C15) et facteur de charge (C16)", etat: "FAIT", detail: "C15 bloquant : la facture repasse en revue. C16 = signal.", lien: "controles-certification" },
  { id: "CE-25", famille: CE, titre: "Bilan énergétique du site", etat: "BLOQUE", detail: "Donnée DA-12." },
  { id: "CE-26", famille: CE, titre: "Base de TVA et TTC", etat: "BLOQUE", detail: "Décision D2." },
  { id: "CE-27", famille: CE, titre: "Conformité contractuelle (C22)", etat: "PARTIEL", detail: "PS contrôlée ; code tarif et comptage attendent DA-05.", lien: "controles-certification" },
  { id: "CE-28", famille: CE, titre: "Bouclage du lot (C24 à C26)", etat: "PARTIEL", detail: "C24 (monitoring) et C25 (contrôle a posteriori) en place.", lien: "controle-a-posteriori" },
  { id: "CE-29", famille: CE, titre: "Taux de couverture", etat: "FAIT", detail: "Couverture (contrôles évaluables) publiée à côté de la conformité, par campagne et par contrôle.", lien: "controles-certification" },
  { id: "CE-30", famille: CE, titre: "Concordance FMS / SENELEC (C27)", etat: "FAIT", detail: "+15 % / −10 %, persistance sur 2 périodes. Alignement des périodes : DA-18.", lien: "controles-certification" },

  { id: "ES-01", famille: ES, titre: "Mesure ramenée au mois", etat: "FAIT", detail: "Compteur grid FMS ramené au nombre de jours du mois.", lien: "provision" },
  { id: "ES-02", famille: ES, titre: "Garde-fous compteur à zéro et pic", etat: "FAIT", detail: "Indicateurs ZERO_METER et SPIKE.", lien: "provision" },
  { id: "ES-02 bis", famille: ES, titre: "Fiabilité Grid", etat: "FAIT", detail: "Remplacée par la confiance A/B/C de la cascade." },
  { id: "ES-03", famille: ES, titre: "Périmètre explicite", etat: "PARTIEL", detail: "Étape 0 hors périmètre ; étape 5 (tiers) sans montants." },
  { id: "ES-04", famille: ES, titre: "Historique sur 3 mois × S", etat: "FAIT", detail: "Étapes 2a et 2b." },
  { id: "ES-05", famille: ES, titre: "Cascade et confiance A/B/C", etat: "PARTIEL", detail: "Étapes 0/1/2a/3/2b/4/NC en place. Étape 5 et prorata de mise en service : DA-09.", lien: "provision" },
  { id: "ES-06", famille: ES, titre: "Coefficient K réseau", etat: "FAIT", detail: "Calibré chaque mois.", lien: "coefficients" },
  { id: "ES-07", famille: ES, titre: "Coefficient saisonnier S", etat: "FAIT", detail: "Calibré chaque mois.", lien: "coefficients" },
  { id: "ES-08", famille: ES, titre: "Coût complet par le moteur commun", etat: "PARTIEL", detail: "Moteur unique en place ; TVA attend D2." },
  { id: "ES-09", famille: ES, titre: "Part K2", etat: "FAIT", detail: "Dernière facture K1/K2 du site, sinon 17 % par défaut.", lien: "parametres" },
  { id: "ES-10", famille: ES, titre: "Indicateurs et confiance", etat: "FAIT", detail: "", lien: "provision" },
  { id: "ES-11", famille: ES, titre: "Contrôle a posteriori", etat: "FAIT", detail: "Biais, écart médian, part à ±10 %, C25 à ±1 %.", lien: "controle-a-posteriori" },
  { id: "ES-12", famille: ES, titre: "Restitutions", etat: "FAIT", detail: "API, écran Provision, export enrichi.", lien: "provision" },
  { id: "ES-13", famille: ES, titre: "K propre au site", etat: "FAIT", detail: "Médiane des 3 dernières factures, entre K réseau et 1,25.", lien: "coefficients" },
  { id: "ES-14", famille: ES, titre: "Conso théorique hiérarchisée × F", etat: "PARTIEL", detail: "ACM, PwC/PwM, load proposé, load M−1, cible. Load AC absent (DA-17).", lien: "coefficients" },
  { id: "ES-15", famille: ES, titre: "Signal THEO_GAP", etat: "FAIT", detail: "Écart > 40 % : signal seulement.", lien: "provision" },
  { id: "ES-16", famille: ES, titre: "Périodes FMS alignées", etat: "BLOQUE", detail: "Dates de période FMS absentes (DA-18)." },
  { id: "ES-17", famille: ES, titre: "Colonnes de traçabilité v1.1", etat: "PARTIEL", detail: "Colonnes en place ; fichier de recette absent du dossier." },

  { id: "QA-01", famille: QA, titre: "Banc de 7 factures", etat: "BLOQUE", detail: "Entrées détaillées absentes du dossier." },
  { id: "QA-02", famille: QA, titre: "20 mutations", etat: "NON_TRAITE", detail: "Dépend de CE-14." },
  { id: "QA-03", famille: QA, titre: "30 cas d'estimation", etat: "BLOQUE", detail: "recette_input.csv et enertrack_ref.py absents." },
  { id: "QA-04", famille: QA, titre: "Cibles métier", etat: "PARTIEL", detail: "Mesurables dans le contrôle a posteriori.", lien: "controle-a-posteriori" },
  { id: "QA-05 → 07", famille: QA, titre: "Exploitation métier (2 mois en parallèle)", etat: "HORS_DEV", detail: "Côté métier (DA-07)." },
  { id: "QA-08", famille: QA, titre: "Rétro-test mensuel", etat: "NON_TRAITE", detail: "Possible à partir du contrôle a posteriori." },
];

export const DECISIONS: { id: string; objet: string; etat: "VALIDEE" | "EN_ATTENTE"; retenu: string }[] = [
  { id: "D1", objet: "Seuil de variation du montant", etat: "EN_ATTENTE", retenu: "7 % en place (paramètre), 5 % proposé par le dossier." },
  { id: "D2", objet: "TVA dans le périmètre", etat: "EN_ATTENTE", retenu: "Bloque C02, CE-26, HA-06 et le coût TTC." },
  { id: "D3", objet: "Clients généraux BT", etat: "EN_ATTENTE", retenu: "Bloque CE-02." },
  { id: "D4", objet: "Décision manuelle contrepassable", etat: "EN_ATTENTE", retenu: "Bloque CE-14 et CE-15." },
  { id: "D5", objet: "Seuils C27", etat: "VALIDEE", retenu: "+15 % sous-mesure / −10 % sur-mesure (09/12/2026)." },
  { id: "D6", objet: "Plancher du K du site", etat: "VALIDEE", retenu: "K réseau (09/12/2026)." },
  { id: "D7", objet: "Facteur F", etat: "VALIDEE", retenu: "F calibré par source et typologie (09/12/2026)." },
  { id: "D8", objet: "Cible Aktivco", etat: "VALIDEE", retenu: "En dernier recours à l'étape 4 (09/12/2026)." },
];

export const A_CONFIRMER: string[] = [
  "Typologie utilisée pour F : typologie installée du site (installed_typology, sinon billing_typology).",
  "F_MIN_SITES = 30 sites par groupe (non fixé par le dossier, modifiable dans les paramètres).",
  "Sous ce seuil, F = 1,00 et le site est marqué F_DEFAULT.",
];

export type Changement = { partie: "Facturation" | "Provision" | "Certification" | "Interface"; lot: string; titre: string; detail: string; lien?: Lien };

export const CHANGEMENTS: Changement[] = [
  { partie: "Facturation", lot: "Lot 1", titre: "Moteur tarifaire SENELEC unique", detail: "Un seul calcul du montant HTVA, partagé par la provision et la certification (billing/senelec_engine.py)." },
  { partie: "Facturation", lot: "Lot 1", titre: "Paramètres SENELEC datés", detail: "Tarifs, taxes, barèmes et seuils sortis du code ; ajout d'une version datée dans l'admin, jamais de modification.", lien: "parametres" },
  { partie: "Facturation", lot: "Lot 1", titre: "Barème cos φ corrigé", detail: "Mesuré sur 1 808 factures réelles : 1,00 → −3,75 %.", lien: "parametres" },
  { partie: "Facturation", lot: "Lot 1", titre: "Pertes transformateur, palier 630 kVA", detail: "βa = 1,30 au lieu de 1,33 ; pas de majoration au-delà de 650 kVA.", lien: "parametres" },
  { partie: "Facturation", lot: "Lot 1", titre: "Tranches BT tronquées et proratisées (HA-05)", detail: "Double comptage K1 + LCTR1 supprimé." },
  { partie: "Facturation", lot: "Lot 1", titre: "Majoration avec rappels (CE-07)", detail: "Rappels inclus, H1 corrigé." },
  { partie: "Facturation", lot: "Lot 2", titre: "Part K2 réelle (ES-09)", detail: "Les MT ne sont plus tout au tarif K1 : part K2 de la dernière facture, sinon 17 %." },
  { partie: "Certification", lot: "Lot 1", titre: "Écart de mesure borné (CE-09)", detail: "|ratio − 1| ≤ 5 % certifié, ≤ 50 % analyses à faire, au-delà mesure à vérifier ; libellés de l'écran alignés.", lien: "certification" },
  { partie: "Certification", lot: "Lot 1", titre: "Seuil de variation paramétrable (CE-08)", detail: "7 % en paramètre, en attente de la décision D1.", lien: "parametres" },
  { partie: "Certification", lot: "Lot 3", titre: "C01, C03, C04 : intégrité de la facture", detail: "Numéro unique, champs obligatoires, durée plausible.", lien: "controles-certification" },
  { partie: "Certification", lot: "Lot 3", titre: "C08 : continuité du calendrier", detail: "Trou chiffré en jours et en FCFA HT.", lien: "controles-certification" },
  { partie: "Certification", lot: "Lot 3", titre: "C15 / C16 : borne physique et facteur de charge", detail: "C15 KO fait repasser une facture certifiée en revue.", lien: "controles-certification" },
  { partie: "Certification", lot: "Lot 3", titre: "C22 : PS facturée = PS du contrat", detail: "Code tarif et comptage en attente (DA-05).", lien: "controles-certification" },
  { partie: "Certification", lot: "Lot 3", titre: "C27 : concordance FMS / SENELEC", detail: "+15 % / −10 %, _PERSISTENT sur 2 factures.", lien: "controles-certification" },
  { partie: "Provision", lot: "Lot 2", titre: "Cascade d'estimation v1.0", detail: "Étapes 0, 1, 2a, 3, 2b, 4, NC ; la source SENELEC circulaire et la règle des 500 kWh sont retirées.", lien: "provision" },
  { partie: "Provision", lot: "Lot 2", titre: "Confiance A/B/C et indicateurs", detail: "Garde-fous compteur à zéro, pic, couverture partielle.", lien: "provision" },
  { partie: "Provision", lot: "Lot 2", titre: "Coefficients K et S calibrés chaque mois", detail: "Valeur par défaut 1,00 tant qu'il n'y a pas assez de sites calibrables.", lien: "coefficients" },
  { partie: "Provision", lot: "Lot 3", titre: "K propre au site (ES-13)", detail: "Médiane facture / FMS des 3 dernières factures, entre K réseau et 1,25.", lien: "coefficients" },
  { partie: "Provision", lot: "Lot 3", titre: "Étape 4 hiérarchisée × F (ES-14)", detail: "ACM, PwC/PwM, load proposé, load M−1, cible ; F par source et typologie.", lien: "coefficients" },
  { partie: "Provision", lot: "Lot 3", titre: "Signal THEO_GAP (ES-15)", detail: "Mesure à plus de 40 % de la théorique : signalée, jamais rejetée.", lien: "provision" },
  { partie: "Provision", lot: "Lot 3", titre: "Contrôle a posteriori (ES-11 / C25)", detail: "Provision comparée aux factures certifiées.", lien: "controle-a-posteriori" },
  { partie: "Interface", lot: "Lot 2", titre: "Écran Provision enrichi", detail: "Colonnes Étape et Confiance, filtres, KPIs Cible / Théorique, export enrichi.", lien: "provision" },
  { partie: "Interface", lot: "Lot 3", titre: "Onglet Contrôle a posteriori", detail: "Dans l'écran Estimation.", lien: "controle-a-posteriori" },
  { partie: "Interface", lot: "Lot 5", titre: "Fonctionnalités v1.1 à leur place", detail: "La rubrique Suivi GRID v1.1, qui répétait Estimation et Certification, est retirée : coefficients dans Estimation, contrôles C01…C27 dans Certification, paramètres SENELEC dans Config Sonatel ; ce dossier garde la synthèse, les exigences et les changements." },
  { partie: "Certification", lot: "Lot 5", titre: "Chevauchement : égalité de bornes exclue (CE-03)", detail: "Une facture qui commence le jour où la précédente finit n'est plus un doublon ; une période identique l'est toujours.", lien: "certification" },
  { partie: "Certification", lot: "Lot 5", titre: "Pertes transformateur retirées avant le recoupement FMS (CE-12)", detail: "La mesure FMS / ACM se compare à la conso facturée sans la majoration, seulement si la facture prouve qu'elle l'inclut.", lien: "certification" },
  { partie: "Certification", lot: "Lot 5", titre: "Chaînage K1, K2, réactif, H1 et index décroissant (CE-17)", detail: "Observation non bloquante sur la facture.", lien: "certification" },
  { partie: "Certification", lot: "Lot 5", titre: "Taux de couverture des contrôles (CE-29)", detail: "Couverture et conformité côte à côte.", lien: "controles-certification" },
];
