// Rubrique « Base complète » (21/12/2026) : la base de sites unique GRID + Carburant ; export Excel et import en mise à jour seule.
// À gauche, la synthèse (chaque ligne filtre le tableau) ; à droite, le tableau de tous les sites avec leurs données Gestion des
// sites, Configuration Fuel et Pilotage GRID (pagination et tri côté serveur). Un clic sur un site ouvre sa fiche complète.
// Valeur absente : « — » (jamais 0). Les valeurs sont tenues à jour par la synchro de nuit (sync_referentiel_sites).
import { useEffect, useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Database, Download, Loader2, RotateCcw, Search, Upload } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { StatutGeBadge } from "../admin/ReferentielGePanel";
import { STATUT_GE_LABELS, type StatutGe } from "../admin/api";
import { exporterBase, fetchBaseSites, fetchBaseSynthese, fetchFicheSite, type Filtres, type SiteBase } from "./api";
import ImportDialog from "./ImportDialog";
import { useAuth } from "@/auth/AuthContext";

const TAILLES = [25, 50, 100, 200, 500];   // lignes par page au choix (le serveur plafonne à 500)
const nf = (v: number | null | undefined, d = 0) =>
  v === null || v === undefined ? null : v.toLocaleString("fr-FR", { maximumFractionDigits: d });
const dateFr = (s: string | null | undefined) => (s ? new Date(s).toLocaleDateString("fr-FR") : null);
const errMsg = (e: unknown) => (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "Erreur de chargement.";

function Vide() {
  return <span className="text-slate-300" title="Non renseigné">—</span>;
}
function V({ v }: { v: string | number | null | undefined }) {
  return v === null || v === undefined || v === "" ? <Vide /> : <>{v}</>;
}

const ORIGINE: Record<string, string> = { "": "Gestion des sites", FUEL: "Créé depuis le Fuel", PILOTAGE_GRID: "Créé depuis le Pilotage GRID" };
const SCOPE: Record<string, string> = { IN_SCOPE: "In scope", OUT_OF_SCOPE: "Out of scope", UNKNOWN: "Inconnu" };
const SENSOR: Record<string, string> = { OUI: "Oui", NON: "Non", NON_INSTALLE: "Non installé" };

// Parties du tableau (mêmes parties que l'export Excel), chacune avec sa couleur, comme dans Suivi Conso.
const PARTIES = ["Identification", "Inventaire (Base GE)", "Gestion des sites", "Facturation & contrat", "GE & énergie",
  "Cuves & carburant", "Pilotage GRID"] as const;
type Partie = (typeof PARTIES)[number];
const COULEUR: Record<Partie, string> = {
  Identification: "bg-blue-900", "Inventaire (Base GE)": "bg-teal-700", "Gestion des sites": "bg-slate-700",
  "Facturation & contrat": "bg-blue-700", "GE & énergie": "bg-amber-700", "Cuves & carburant": "bg-orange-800", "Pilotage GRID": "bg-emerald-700",
};
const PASTILLE: Record<Partie, string> = {
  Identification: "border-blue-300 bg-blue-50 text-blue-900", "Inventaire (Base GE)": "border-teal-300 bg-teal-50 text-teal-900",
  "Gestion des sites": "border-slate-300 bg-slate-100 text-slate-800",
  "Facturation & contrat": "border-blue-300 bg-blue-50 text-blue-800", "GE & énergie": "border-amber-300 bg-amber-50 text-amber-900",
  "Cuves & carburant": "border-orange-300 bg-orange-50 text-orange-900", "Pilotage GRID": "border-emerald-300 bg-emerald-50 text-emerald-900",
};

type Col = { key: keyof SiteBase; label: string; partie: Partie; tri?: boolean; num?: boolean; rendu?: (s: SiteBase) => React.ReactNode };
const ouiNon = (v: boolean | null) => (v === null || v === undefined ? <Vide /> : v ? "Oui" : "Non");
const I = "Inventaire (Base GE)" as const;
const inv = (key: keyof SiteBase, label: string): Col => ({
  key, label, partie: I,
  rendu: (s) => {
    const v = s[key] as string | number | null;
    if (v === null || v === undefined || v === "") return <Vide />;
    return <span title={s.base_ge_fichier ? `Source : fichier Base GE (${s.base_ge_fichier})` : undefined}>{typeof v === "number" ? v.toLocaleString("fr-FR") : v}</span>;
  },
});

const COLONNES: Col[] = [
  { key: "name", label: "Nom", partie: "Identification", tri: true },
  { key: "zone", label: "Zone", partie: "Identification", tri: true },
  // Bloc INVENTAIRE du Suivi Conso (dernier fichier Base GE de la Configuration Fuel)
  inv("inv_statut_facturation", "Statut Facturation"),
  inv("inv_batch_operationnel", "Batch opérationnel"),
  inv("inv_ville", "Ville"),
  inv("inv_zone_urbain_rural", "Zone (Urbain / Rural)"),
  inv("inv_type_site", "Type de site (Greenfield / Rooftop)"),
  inv("inv_region", "Région O&M"),
  inv("inv_typologie_reelle", "Typologie réelle"),
  inv("inv_typo_simple", "Typo simple"),
  inv("inv_typologie_facturee", "Typologie Facturée"),
  inv("inv_typologie_facturee_standard", "Typologie facturée standard"),
  inv("inv_details_typologie_facturee_standard", "Détails Typologie facturée standard"),
  inv("inv_statut_facture_ge", "Statut Site facturé avec ou sans GE"),
  inv("inv_typologie_cible", "Typologie Cible Contractuelle"),
  inv("inv_puissance_contractuelle", "Puissance contractuelle"),
  inv("inv_indoor_outdoor", "Indoor / Outdoor"),
  inv("inv_on_grid", "On-Grid / Off-Grid"),
  inv("inv_priorite", "Priorité"),
  inv("inv_categorie", "Catégorie"),
  inv("inv_site_class", "Site class"),
  inv("fuel_sensor_fiable", "Données Fuel Sensor fiables (Fuel Manager)"),
  // Gestion des sites
  { key: "billing_typology", label: "Typologie facturée", partie: "Gestion des sites", tri: true },
  { key: "installed_typology", label: "Typologie installée", partie: "Gestion des sites", tri: true },
  { key: "ordered_typology", label: "Typologie contractuelle", partie: "Gestion des sites", tri: true },
  { key: "site_type", label: "Type", partie: "Gestion des sites", tri: true },
  { key: "installed_site_type", label: "Type installé", partie: "Gestion des sites", tri: true },
  { key: "ordered_site_type", label: "Type contractuel", partie: "Gestion des sites", tri: true },
  { key: "configuration", label: "Configuration", partie: "Gestion des sites", tri: true },
  { key: "load_band", label: "Bande de load", partie: "Gestion des sites", tri: true },
  { key: "analysis_load", label: "Load d'analyse (W)", partie: "Gestion des sites", tri: true, num: true, rendu: (s) => <V v={nf(s.analysis_load)} /> },
  { key: "batch_operational", label: "Batch opérationnel", partie: "Gestion des sites", tri: true },
  { key: "modernized", label: "Modernisé", partie: "Gestion des sites", tri: true, rendu: (s) => ouiNon(s.modernized) },
  { key: "transformer_capacity", label: "Capacité transfo", partie: "Gestion des sites", tri: true, num: true, rendu: (s) => <V v={nf(s.transformer_capacity)} /> },
  { key: "indoor_billed_outdoor", label: "Indoor facturé Outdoor", partie: "Gestion des sites", rendu: (s) => ouiNon(s.indoor_billed_outdoor) },
  { key: "not_yet_solarized", label: "Pas encore solarisé", partie: "Gestion des sites", rendu: (s) => ouiNon(s.not_yet_solarized) },
  { key: "solarization_date", label: "Date de solarisation", partie: "Gestion des sites", tri: true, rendu: (s) => <V v={dateFr(s.solarization_date)} /> },
  { key: "target_mapping_key", label: "Clé de target", partie: "Gestion des sites", tri: true },
  { key: "load_comment_category", label: "Catégorie commentaire load", partie: "Gestion des sites", tri: true },
  { key: "energy_desk_comment", label: "Commentaire Energy Desk", partie: "Gestion des sites",
    rendu: (s) => (s.energy_desk_comment ? <span className="block max-w-[260px] truncate" title={s.energy_desk_comment}>{s.energy_desk_comment}</span> : <Vide />) },
  // Facturation & contrat
  { key: "contract_number", label: "Contrat", partie: "Facturation & contrat", tri: true },
  { key: "meter_number", label: "Compteur", partie: "Facturation & contrat", tri: true },
  { key: "meter_status", label: "Statut compteur", partie: "Facturation & contrat", tri: true },
  { key: "invoice_payment", label: "Paiement facture", partie: "Facturation & contrat" },
  { key: "grid_fee", label: "Redevance Grid", partie: "Facturation & contrat", rendu: (s) => ouiNon(s.grid_fee) },
  { key: "scope_status", label: "Scope", partie: "Facturation & contrat", tri: true, rendu: (s) => (s.scope_status ? SCOPE[s.scope_status] : <Vide />) },
  // GE & énergie
  { key: "statut_ge", label: "Statut GE", partie: "GE & énergie", tri: true, rendu: (s) => <StatutGeBadge statut={s.statut_ge} nb={s.nb_ge} /> },
  { key: "ge_type", label: "Type de GE", partie: "GE & énergie" },
  { key: "ge_fabricant", label: "Fabricant GE", partie: "GE & énergie" },
  { key: "ge_puissance_kva", label: "Puissance GE (kVA)", partie: "GE & énergie", num: true, rendu: (s) => <V v={nf(s.ge_puissance_kva, 1)} /> },
  { key: "batterie_ah", label: "Batterie (Ah)", partie: "GE & énergie", num: true, rendu: (s) => <V v={nf(s.batterie_ah)} /> },
  { key: "raccordement_grid", label: "Raccordement réseau", partie: "GE & énergie", tri: true },
  // Cuves & carburant
  { key: "nb_cuves", label: "Cuves", partie: "Cuves & carburant", tri: true, num: true },
  { key: "capacite_cuves_l", label: "Capacité (L)", partie: "Cuves & carburant", tri: true, num: true, rendu: (s) => <V v={nf(s.capacite_cuves_l)} /> },
  { key: "fuel_sensor", label: "Fuel Sensor", partie: "Cuves & carburant", rendu: (s) => <V v={SENSOR[s.fuel_sensor] ?? s.fuel_sensor} /> },
  { key: "gardiennage", label: "Gardiennage", partie: "Cuves & carburant", tri: true },
  // Pilotage GRID
  { key: "tarif_senelec", label: "Tarif", partie: "Pilotage GRID", tri: true },
  { key: "tension", label: "Tension", partie: "Pilotage GRID", tri: true },
  { key: "puissance_souscrite_kw", label: "Puissance (kW)", partie: "Pilotage GRID", tri: true, num: true, rendu: (s) => <V v={nf(s.puissance_souscrite_kw, 1)} /> },
  { key: "porteur_facture", label: "Porteur", partie: "Pilotage GRID", tri: true },
  { key: "pg_region", label: "Région", partie: "Pilotage GRID", tri: true },
  { key: "pg_contrat", label: "Contrat (Pilotage)", partie: "Pilotage GRID", tri: true },
  { key: "pg_changement_contrat", label: "Changement de contrat", partie: "Pilotage GRID", rendu: (s) => ouiNon(s.pg_changement_contrat) },
  { key: "pg_derniere_facture", label: "Dernière facture", partie: "Pilotage GRID", tri: true, rendu: (s) => <V v={dateFr(s.pg_derniere_facture)} /> },
  { key: "pg_mois_complet", label: "Dernier mois complet", partie: "Pilotage GRID", tri: true },
  { key: "pg_kwh_dernier_mois", label: "kWh de ce mois", partie: "Pilotage GRID", tri: true, num: true, rendu: (s) => <V v={nf(s.pg_kwh_dernier_mois)} /> },
  { key: "pg_ht_dernier_mois", label: "HT de ce mois (F)", partie: "Pilotage GRID", tri: true, num: true, rendu: (s) => <V v={nf(s.pg_ht_dernier_mois)} /> },
  { key: "pg_ttc_dernier_mois", label: "TTC de ce mois (F)", partie: "Pilotage GRID", tri: true, num: true, rendu: (s) => <V v={nf(s.pg_ttc_dernier_mois)} /> },
  { key: "pg_ttc_moyen_12m", label: "TTC moyen 12 mois (F)", partie: "Pilotage GRID", tri: true, num: true, rendu: (s) => <V v={nf(s.pg_ttc_moyen_12m)} /> },
];

/** Bloc de la synthèse : chaque valeur filtre le tableau (clic à nouveau = retirer le filtre). */
function Bloc({ titre, data, filtre, actif, onFiltre, libelle }: {
  titre: string; data: Record<string, number> | undefined; filtre: string; actif: string; onFiltre: (f: string, v: string) => void;
  libelle?: (k: string) => string;
}) {
  const lignes = Object.entries(data ?? {});
  if (!lignes.length) return null;
  const max = Math.max(...lignes.map(([, n]) => n));
  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
      <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">{titre}</p>
      <ul className="max-h-[132px] space-y-0.5 overflow-y-auto">
        {lignes.map(([k, n]) => {
          const val = k === "Non renseigné" ? "none" : k;
          const on = actif === val;
          return (
            <li key={k}>
              <button type="button" onClick={() => onFiltre(filtre, on ? "all" : val)} aria-pressed={on}
                className={`group relative w-full overflow-hidden rounded-lg px-2 py-1 text-left text-xs transition ${on ? "ring-2 ring-blue-500" : "hover:bg-slate-50"}`}>
                <span className="absolute inset-y-0 left-0 bg-blue-100/70" style={{ width: `${(n / max) * 100}%` }} aria-hidden />
                <span className="relative flex justify-between gap-2">
                  <span className={`truncate ${k === "Non renseigné" ? "italic text-slate-400" : "font-medium text-slate-700"}`}>{libelle ? libelle(k) : k}</span>
                  <span className="font-semibold tabular-nums text-slate-900">{n.toLocaleString("fr-FR")}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function FicheDialog({ siteId, onClose }: { siteId: string | null; onClose: () => void }) {
  const q = useQuery({ queryKey: ["base-complete", "fiche", siteId], queryFn: () => fetchFicheSite(siteId!), enabled: !!siteId });
  const f = q.data;
  const src = (c: string) => f?.sources?.[c]?.source;
  const Ligne = ({ label, v, champ }: { label: string; v: React.ReactNode; champ?: string }) => (
    <div className="flex justify-between gap-3 border-b border-slate-100 py-1.5 text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="text-right font-medium text-slate-900">
        {v === null || v === undefined || v === "" ? <Vide /> : v}
        {champ && src(champ) && <span className="ml-1.5 text-[10px] font-normal text-slate-400" title={`Mis à jour le ${f?.sources[champ].date}`}>· {src(champ)}</span>}
      </span>
    </div>
  );
  return (
    <Dialog open={!!siteId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-5xl overflow-y-auto">
        <DialogTitle>Fiche site — {siteId}{f?.name ? ` · ${f.name}` : ""}</DialogTitle>
        {q.isLoading && <p className="text-sm text-slate-500"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Chargement…</p>}
        {q.isError && <p className="text-sm text-rose-700">{errMsg(q.error)}</p>}
        {f && (
          <div className="space-y-5">
            {f.referentiel_a_valider && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                Site créé automatiquement ({ORIGINE[f.referentiel_origine] ?? f.referentiel_origine}) : à valider dans Gestion des sites.
              </p>
            )}
            <div className="grid gap-5 md:grid-cols-3">
              <section>
                <h3 className="mb-1 text-sm font-bold text-blue-900">Site (Gestion des sites)</h3>
                <Ligne label="Nom" v={f.name} champ="name" />
                <Ligne label="Zone" v={f.zone} champ="zone" />
                <Ligne label="Typologie facturée" v={f.billing_typology} champ="billing_typology" />
                <Ligne label="Typologie installée" v={f.installed_typology} />
                <Ligne label="Typologie contractuelle" v={f.ordered_typology} />
                <Ligne label="Type / configuration" v={[f.site_type, f.configuration].filter(Boolean).join(" · ")} />
                <Ligne label="Load (bande)" v={f.load_band} />
                <Ligne label="Contrat" v={f.contract_number} champ="contract_number" />
                <Ligne label="Compteur" v={f.meter_number} />
                <Ligne label="Paiement facture" v={f.invoice_payment} />
                <Ligne label="Redevance Grid" v={f.grid_fee === null ? null : f.grid_fee ? "Oui" : "Non"} />
                <Ligne label="Scope" v={f.scope_status ? SCOPE[f.scope_status] : null} />
              </section>
              <section>
                <h3 className="mb-1 text-sm font-bold text-amber-900">Carburant (Configuration Fuel)</h3>
                <Ligne label="Statut GE" v={<StatutGeBadge statut={f.statut_ge} nb={f.nb_ge} />} />
                <Ligne label="Source du statut GE" v={f.statut_ge_source} />
                <Ligne label="Raccordement réseau" v={f.raccordement_grid} champ="raccordement_grid" />
                <Ligne label="Cuves" v={f.nb_cuves} champ="nb_cuves" />
                <Ligne label="Capacité des cuves (L)" v={nf(f.capacite_cuves_l)} champ="capacite_cuves_l" />
                <Ligne label="Fuel Sensor" v={SENSOR[f.fuel_sensor] ?? f.fuel_sensor} champ="fuel_sensor" />
                <Ligne label="Gardiennage" v={f.gardiennage} champ="gardiennage" />
              </section>
              <section>
                <h3 className="mb-1 text-sm font-bold text-emerald-900">Pilotage GRID</h3>
                {!f.pilotage ? <p className="text-sm text-slate-500">Site absent du Pilotage GRID.</p> : (
                  <>
                    <Ligne label="Tarif" v={f.tarif_senelec} champ="tarif_senelec" />
                    <Ligne label="Tension" v={f.tension} champ="tension" />
                    <Ligne label="Puissance souscrite (kW)" v={nf(f.puissance_souscrite_kw, 1)} champ="puissance_souscrite_kw" />
                    <Ligne label="Porteur" v={f.porteur_facture} champ="porteur_facture" />
                    <Ligne label="Contrat (Pilotage)" v={f.pilotage.contrat} />
                    <Ligne label="Dernière facture" v={dateFr(f.pilotage.derniere_facture)} />
                    <Ligne label="Changement de contrat" v={f.pilotage.changement_contrat ? "Oui" : "Non"} />
                  </>
                )}
              </section>
            </div>

            <section>
              <h3 className="mb-1 text-sm font-bold text-teal-900">
                Inventaire (fichier Base GE{f.base_ge_fichier ? ` : ${f.base_ge_fichier}` : ""}) et GE
              </h3>
              {!f.base_ge_fichier ? <p className="text-sm text-slate-500">Site absent du dernier fichier Base GE (Configuration Fuel).</p> : (
                <div className="grid gap-x-6 md:grid-cols-3">
                  {COLONNES.filter((c) => c.partie === I).map((c) => (
                    <Ligne key={String(c.key)} label={c.label} v={c.rendu ? c.rendu(f) : (f[c.key] as string)} />
                  ))}
                  <Ligne label="Type de GE" v={f.ge_type} />
                  <Ligne label="Fabricant GE" v={f.ge_fabricant} />
                  <Ligne label="Puissance GE (kVA)" v={nf(f.ge_puissance_kva, 1)} />
                  <Ligne label="Batterie (Ah)" v={nf(f.batterie_ah)} />
                </div>
              )}
            </section>

            {f.contrats.length > 0 && (
              <section>
                <h3 className="mb-1 text-sm font-bold text-slate-800">Contrats liés (facturation)</h3>
                <p className="text-sm text-slate-700">{f.contrats.map((c) => c.numero_compte_contrat).join(" · ")}</p>
              </section>
            )}

            {f.pilotage && f.pilotage.mois.length > 0 && (
              <section>
                <h3 className="mb-1 text-sm font-bold text-slate-800">Factures mensuelles (Pilotage GRID, 24 derniers mois)</h3>
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-slate-500">
                      <tr>{["Mois", "HT (F)", "TTC (F)", "K1 (kWh)", "K2 (kWh)", "Jours"].map((h) => <th key={h} scope="col" className="px-2 py-1.5 text-right first:text-left">{h}</th>)}</tr>
                    </thead>
                    <tbody>
                      {f.pilotage.mois.map((m) => (
                        <tr key={m.month} className="border-t border-slate-100">
                          <td className="px-2 py-1">{m.month}</td>
                          {[m.ht, m.ttc, m.k1, m.k2, m.jours].map((x, i) => <td key={i} className="px-2 py-1 text-right tabular-nums">{x.toLocaleString("fr-FR")}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">Jeu de données importé dans le Pilotage GRID, pas encore relié aux factures en base.</p>
              </section>
            )}

            <section>
              <h3 className="mb-1 text-sm font-bold text-slate-800">Historique de la synchro</h3>
              {f.journal.length === 0 ? <p className="text-sm text-slate-500">Aucune valeur écrite par la synchro pour ce site.</p> : (
                <ul className="space-y-0.5 text-xs text-slate-600">
                  {f.journal.map((j, i) => (
                    <li key={i}>{dateFr(j.cree_le)} · <strong>{j.champ}</strong> : {j.ancien || "(vide)"} → {j.nouveau || "(vide)"} <span className="text-slate-400">[{j.source}]</span></li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function BaseCompletePage() {
  const [recherche, setRecherche] = useState("");
  const [search, setSearch] = useState("");
  const [filtres, setFiltres] = useState<Filtres>({});
  const [page, setPage] = useState(1);
  const [ordering, setOrdering] = useState("site_id");
  const [taille, setTaille] = useState(50);
  const [repartitions, setRepartitions] = useState(false);
  const [fiche, setFiche] = useState<string | null>(null);
  const [masquees, setMasquees] = useState<Partie[]>([]);
  const [export_, setExport] = useState<{ enCours: boolean; erreur: string | null }>({ enCours: false, erreur: null });
  const [importOuvert, setImportOuvert] = useState(false);
  const { user } = useAuth();
  const estAdmin = user?.role === "admin";
  const colonnes = COLONNES.filter((c) => !masquees.includes(c.partie));
  const partiesVisibles = PARTIES.filter((p) => !masquees.includes(p));
  const basculer = (p: Partie) => setMasquees((m) => (m.includes(p) ? m.filter((x) => x !== p) : [...m, p]));

  useEffect(() => {
    const t = setTimeout(() => setSearch(recherche.trim()), 300);
    return () => clearTimeout(t);
  }, [recherche]);
  const f = useMemo(() => ({ ...filtres, search }), [filtres, search]);
  useEffect(() => setPage(1), [f, ordering, taille]);
  const exporter = async () => {
    setExport({ enCours: true, erreur: null });
    try {
      await exporterBase({ ...f, ordering });
      setExport({ enCours: false, erreur: null });
    } catch {
      setExport({ enCours: false, erreur: "L'export a échoué. Réessayez." });
    }
  };

  const synthQ = useQuery({ queryKey: ["base-complete", "synthese", f], queryFn: () => fetchBaseSynthese(f), placeholderData: keepPreviousData, staleTime: 30_000 });
  const pageQ = useQuery({ queryKey: ["base-complete", "sites", f, page, ordering, taille], placeholderData: keepPreviousData, staleTime: 30_000,
    queryFn: () => fetchBaseSites({ ...f, page, page_size: taille, ordering }) });
  const s = synthQ.data;
  const total = pageQ.data?.count ?? 0;
  const pages = Math.max(1, Math.ceil(total / taille));
  const filtrer = (k: string, v: string) => setFiltres((x) => ({ ...x, [k]: v }));
  const nbFiltres = Object.values(filtres).filter((v) => v && v !== "all").length + (search ? 1 : 0);
  const trier = (k: string) => setOrdering((o) => (o === k ? `-${k}` : k));
  const pgMois = pageQ.data?.results[0]?.pg_mois;

  const select = (k: string, label: string, options: [string, string][]) => (
    <select aria-label={label} value={filtres[k] ?? "all"} onChange={(e) => filtrer(k, e.target.value)}
      className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-2 text-sm outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-100">
      <option value="all">{label} : tous</option>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );

  return (
    <div className="min-h-full bg-slate-50">
      <div className="mx-auto max-w-[2400px] space-y-4 px-4 py-4 md:px-6">
        {/* En-tête réduit */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl bg-gradient-to-r from-blue-950 via-blue-900 to-indigo-900 px-5 py-3 text-white shadow-lg">
          <Database className="h-5 w-5 text-blue-200" aria-hidden />
          <h1 className="text-xl font-extrabold tracking-tight">Base complète</h1>
          <p className="min-w-0 flex-1 text-xs text-blue-100/85">
            Base de sites unique GRID + Carburant : Gestion des sites + Configuration Fuel + Pilotage GRID, mise à jour chaque nuit.
          </p>
          {s?.derniere_synchro && (
            <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs text-blue-100">
              Dernière synchro : {new Date(s.derniere_synchro.cree_le).toLocaleString("fr-FR")}
            </span>
          )}
        </div>

        {/* KPIs de synthèse (cliquables = filtres) */}
        <section aria-label="Synthèse de la base" className="space-y-3">
          {synthQ.isError && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{errMsg(synthQ.error)}</p>}
          {!s && synthQ.isLoading && <p className="text-sm text-slate-500"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Chargement de la synthèse…</p>}
          {s && (
            <>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                {([
                  ["Sites", s.total.toLocaleString("fr-FR"), null, ""],
                  ["À valider", s.a_valider.toLocaleString("fr-FR"), "a_valider", s.a_valider > 0 ? "text-amber-700" : ""],
                  ["Avec cuves", s.avec_cuves.toLocaleString("fr-FR"), "avec_cuves", ""],
                  ["Capacité totale des cuves", s.capacite_totale_l === null ? "—" : `${nf(s.capacite_totale_l)} L`, null, ""],
                  ["Avec données Pilotage", s.avec_pilotage.toLocaleString("fr-FR"), "avec_pilotage", ""],
                  ["Avec contrat", s.avec_contrat.toLocaleString("fr-FR"), null, ""],
                ] as [string, string, string | null, string][]).map(([l, v, k, c]) => {
                  const on = !!k && filtres[k] === "1";
                  return (
                    <button key={l} type="button" disabled={!k} aria-pressed={k ? on : undefined}
                      onClick={() => k && filtrer(k, on ? "all" : "1")}
                      className={`rounded-2xl border bg-white p-3 text-left shadow-sm transition ${on ? "border-blue-500 ring-2 ring-blue-200" : "border-slate-200 enabled:hover:border-blue-300"} disabled:cursor-default`}>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{l}</p>
                      <p className={`mt-0.5 text-2xl font-bold tabular-nums ${c || "text-slate-900"}`}>{v}</p>
                      {k && <p className="text-[10px] text-slate-400">{on ? "Filtre actif · cliquer pour retirer" : "Cliquer pour filtrer"}</p>}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setRepartitions((x) => !x)} aria-expanded={repartitions}
                  className="text-xs font-semibold text-blue-700 hover:underline">
                  {repartitions ? "Masquer les répartitions" : "Afficher les répartitions (GE, raccordement, tarif, porteur…)"}
                </button>
                {synthQ.isFetching && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />}
              </div>
              {repartitions && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <Bloc titre="Statut GE" data={s.par_statut_ge} filtre="statut_ge" actif={filtres.statut_ge ?? "all"} onFiltre={filtrer}
                    libelle={(k) => STATUT_GE_LABELS[k as StatutGe] ?? k} />
                  <Bloc titre="Raccordement réseau" data={s.par_raccordement} filtre="raccordement" actif={filtres.raccordement ?? "all"} onFiltre={filtrer} />
                  <Bloc titre="Tarif Senelec" data={s.par_tarif} filtre="tarif" actif={filtres.tarif ?? "all"} onFiltre={filtrer} />
                  <Bloc titre="Porteur de la facture" data={s.par_porteur} filtre="porteur" actif={filtres.porteur ?? "all"} onFiltre={filtrer} />
                  <Bloc titre="Fuel Sensor" data={s.par_fuel_sensor} filtre="fuel_sensor" actif={filtres.fuel_sensor ?? "all"} onFiltre={filtrer}
                    libelle={(k) => SENSOR[k] ?? k} />
                  <Bloc titre="Gardiennage" data={s.par_gardiennage} filtre="gardiennage" actif={filtres.gardiennage ?? "all"} onFiltre={filtrer} />
                  <Bloc titre="Scope" data={s.par_scope} filtre="scope" actif={filtres.scope ?? "all"} onFiltre={filtrer} libelle={(k) => SCOPE[k] ?? k} />
                  <Bloc titre="Origine" data={s.par_origine} filtre="origine" actif={filtres.origine ?? "all"} onFiltre={filtrer}
                    libelle={(k) => (k === "Gestion des sites" ? k : ORIGINE[k] ?? k)} />
                </div>
              )}
            </>
          )}
        </section>

        {/* Tableau pleine largeur */}
          <section className="min-w-0 space-y-3 rounded-[22px] border border-slate-200 bg-white p-4 shadow-sm" aria-label="Liste des sites">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[240px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input value={recherche} onChange={(e) => setRecherche(e.target.value)} aria-label="Rechercher un site"
                  placeholder="Code site, nom, contrat, compteur…"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-100" />
              </div>
              {select("zone", "Zone", (s?.zones ?? []).map((z) => [z, z]))}
              {select("statut_ge", "GE", [["GE_FIXE", "GE fixe"], ["SANS_GE", "Sans GE"], ["GE_MOBILE", "GE mobile"], ["none", "Non renseigné"]])}
              {select("tarif", "Tarif", (s?.tarifs ?? []).map((t) => [t, t]))}
              {select("porteur", "Porteur", (s?.porteurs ?? []).map((t) => [t, t]))}
              {nbFiltres > 0 && (
                <button type="button" onClick={() => { setFiltres({}); setRecherche(""); }}
                  className="inline-flex h-10 items-center gap-1 rounded-xl border border-slate-200 px-3 text-sm text-slate-600 hover:bg-slate-50">
                  <RotateCcw className="h-4 w-4" /> Effacer les filtres ({nbFiltres})
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Parties affichées dans le tableau">
              <span className="text-xs font-semibold text-slate-500">Parties :</span>
              {PARTIES.map((p) => {
                const on = !masquees.includes(p);
                return (
                  <button key={p} type="button" aria-pressed={on} onClick={() => basculer(p)}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${on ? PASTILLE[p] : "border-slate-200 bg-white text-slate-400 line-through"}`}>
                    {p} <span className="font-normal opacity-70">({COLONNES.filter((c) => c.partie === p).length})</span>
                  </button>
                );
              })}
              <div className="ml-auto flex gap-2">
                <button type="button" onClick={exporter} disabled={export_.enCours || total === 0}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-blue-700 px-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                  title="Le tableau filtré, toutes les colonnes, en Excel">
                  {export_.enCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Exporter en Excel
                </button>
                {estAdmin && (
                  <button type="button" onClick={() => setImportOuvert(true)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 text-sm font-semibold text-blue-800 hover:bg-blue-100"
                    title="Réimporter le fichier exporté après modification (mise à jour seule)">
                    <Upload className="h-4 w-4" /> Importer une mise à jour
                  </button>
                )}
              </div>
            </div>
            {export_.erreur && <p className="rounded-xl bg-rose-50 p-2 text-sm text-rose-700" role="alert">{export_.erreur}</p>}

            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{total.toLocaleString("fr-FR")} site(s){pgMois ? ` · Pilotage GRID : jeu jusqu'à ${pgMois} ; TTC sur les mois complets du site (≥ 28 jours facturés)` : ""}</span>
              {pageQ.isFetching && <Loader2 className="h-4 w-4 animate-spin" />}
            </div>

            {pageQ.isError && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{errMsg(pageQ.error)}</p>}
            {pageQ.isLoading && <p className="p-6 text-center text-sm text-slate-500"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Chargement des sites…</p>}
            {pageQ.data && total === 0 && <p className="p-6 text-center text-sm text-slate-500">Aucun site ne correspond aux filtres.</p>}

            {pageQ.data && total > 0 && (
              <div className="max-h-[calc(100vh-150px)] min-h-[420px] overflow-auto rounded-xl border border-slate-200">
                <table className="min-w-max text-xs">
                  <thead className="sticky top-0 z-10">
                    <tr>
                      <th className="sticky left-0 z-20 border-r border-white/20 bg-blue-950 px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white/85">Site</th>
                      {partiesVisibles.map((g) => (
                        <th key={g} scope="colgroup" colSpan={colonnes.filter((c) => c.partie === g).length}
                          className={`border-r border-white/20 px-2 py-1.5 text-center text-[10px] font-bold uppercase tracking-wider text-white/90 ${COULEUR[g]}`}>
                          {g}
                        </th>
                      ))}
                    </tr>
                    <tr className="bg-slate-50 text-slate-600">
                      {[{ key: "site_id", label: "Code site", tri: true, num: false } as Pick<Col, "label" | "tri" | "num"> & { key: string }, ...colonnes].map((c, i) => {
                        const k = String(c.key);
                        const sens = ordering === k ? "ascending" : ordering === `-${k}` ? "descending" : "none";
                        return (
                          <th key={k} scope="col" aria-sort={c.tri ? sens : undefined}
                            className={`whitespace-nowrap border-b border-slate-200 bg-slate-50 px-2 py-2 font-semibold ${c.num ? "text-right" : "text-left"} ${i === 0 ? "sticky left-0 z-20" : ""}`}>
                            {c.tri ? (
                              <button type="button" onClick={() => trier(k)} className="inline-flex items-center gap-1 hover:text-blue-700">
                                {c.label}
                                {sens === "ascending" && <ArrowUp className="h-3 w-3" />}
                                {sens === "descending" && <ArrowDown className="h-3 w-3" />}
                              </button>
                            ) : c.label}
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {pageQ.data.results.map((site) => (
                      <tr key={site.site_id} className="border-t border-slate-100 hover:bg-blue-50/40">
                        <td className="sticky left-0 z-[1] whitespace-nowrap bg-white px-2 py-1.5 font-semibold">
                          <button type="button" onClick={() => setFiche(site.site_id)} className="text-blue-800 underline-offset-2 hover:underline"
                            title="Ouvrir la fiche complète">{site.site_id}</button>
                          {site.referentiel_a_valider && (
                            <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800"
                              title={ORIGINE[site.referentiel_origine]}>à valider</span>
                          )}
                        </td>
                        {colonnes.map((c, i) => (
                          <td key={String(c.key)} className={`whitespace-nowrap px-2 py-1.5 ${c.num ? "text-right tabular-nums" : ""} ${i > 0 && colonnes[i - 1].partie !== c.partie ? "border-l border-slate-200" : ""}`}>
                            {c.rendu ? c.rendu(site) : <V v={site[c.key] as string | number | null} />}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {pageQ.data && total > 0 && (
              <nav className="flex flex-wrap items-center justify-end gap-2 text-sm" aria-label="Pagination">
                <label className="mr-auto flex items-center gap-2 text-slate-600">
                  Lignes par page
                  <select value={taille} onChange={(e) => setTaille(Number(e.target.value))}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2 outline-none focus:ring-4 focus:ring-blue-100">
                    {TAILLES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <span className="text-slate-400">
                    {((page - 1) * taille + 1).toLocaleString("fr-FR")}–{Math.min(page * taille, total).toLocaleString("fr-FR")} sur {total.toLocaleString("fr-FR")}
                  </span>
                </label>
                <button type="button" disabled={page <= 1} onClick={() => setPage(1)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 disabled:opacity-40" aria-label="Première page">«</button>
                <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40">Précédent</button>
                <span className="text-slate-600">Page {page} / {pages}</span>
                <button type="button" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40">Suivant</button>
                <button type="button" disabled={page >= pages} onClick={() => setPage(pages)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 disabled:opacity-40" aria-label="Dernière page">»</button>
              </nav>
            )}
          </section>
      </div>
      <FicheDialog siteId={fiche} onClose={() => setFiche(null)} />
      {importOuvert && <ImportDialog onClose={() => setImportOuvert(false)} />}
    </div>
  );
}
