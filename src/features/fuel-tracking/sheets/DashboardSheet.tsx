// src/features/fuel-tracking/sheets/DashboardSheet.tsx
// Dashboard FUEL (refait le 22/12/2026) : une synthèse par écran, alimentée par les MÊMES requêtes que les écrans
// (Suivi Conso Fuel, Suivi Stock Fuel, Commande Fuel — cycle du mois en cours), chacune avec un bouton « Ouvrir » ;
// puis les graphiques de conso (couverture, top sites, détection GE) et la commande par catégorie (cycle, mois vs M-1).
// Retirés à la demande : le bloc « Variation de stock · Closing · instrumentée · CPH · certifiée » et les anneaux de synthèse.

import type { ReactNode } from "react";
import {
  Bar,
  BarChart,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Calculator, Droplets, Fuel, Gauge, LayoutGrid, TrendingUp, Warehouse } from "lucide-react";

import { useQuery } from "@tanstack/react-query";
import { getCommandeCycle, type CommandeCycle, type FuelConsommationDashboard, type FuelConsommationResponse, type FuelStockResponse } from "@/services/fuelTracking";
import { Card, EmptyState, ErrorState, SheetTitle, Skeleton } from "../ui";
import { FT } from "../theme";
import { PerimetreGeLine } from "./PerimetreGeLine";
import { fmt, monthLabel } from "../helpers";
import { DETECTION_LABELS } from "./ConsommationSheet";

function ConsommationSection({ data }: { data: FuelConsommationDashboard }) {
  const multiMonth = data.months.length > 1;
  const first = data.months[0];
  const last = data.months[data.months.length - 1];
  const lastStats = data.monthly[data.monthly.length - 1];

  const scopeLabel = multiMonth ? `${monthLabel(first)} → ${monthLabel(last)}` : monthLabel(first);

  // "Aucune donnée" = ni Conso estimée ni Conso mesurée vue renseignées
  // (Running Time n'entre plus dans ce critère, demande explicite 2026-08)
  // — même définition que le filtre "Avec GE mais aucune donnée" de Suivis
  // Consommation (nb_sites_incomplet vient du backend avec exactement
  // cette même logique, voir _month_stats).
  const nbIncomplet = lastStats?.nb_sites_incomplet ?? 0;
  const nbComplet = Math.max(0, (lastStats?.nb_sites_ge ?? 0) - nbIncomplet);
  const totalGe = nbComplet + nbIncomplet;
  const coverageData = [
    { name: "Au moins une donnée disponible", value: nbComplet, pct: totalGe > 0 ? Math.round((nbComplet / totalGe) * 100) : 0, color: FT.green },
    { name: "Aucune donnée disponible", value: nbIncomplet, pct: totalGe > 0 ? Math.round((nbIncomplet / totalGe) * 100) : 0, color: FT.orange },
  ];

  return (
    <>
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "stretch" }}>
        <Card padded={false} style={{ flex: "1 1 380px" }}>
          <div style={{ padding: "16px 18px 4px" }}>
            <SheetTitle
              icon={<Gauge size={16} />}
              title="Couverture des sites"
              subtitle={`Sur les ${fmt.format(lastStats.nb_sites_ge)} sites GE de ${monthLabel(last)} : combien n'ont NI Conso estimée NI Conso mesurée vue renseignées (voir Suivis Consommation, colonne Commentaire pour le détail par site).`}
            />
          </div>
          <div style={{ padding: "8px 18px 20px", display: "flex", alignItems: "center", gap: 24, flexWrap: "wrap" }}>
            <div style={{ width: 200, height: 200, flexShrink: 0 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={coverageData} dataKey="value" nameKey="name" innerRadius={58} outerRadius={92} paddingAngle={2} strokeWidth={0}>
                    {coverageData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value, name) => [`${fmt.format(Number(value))} site(s)`, name]} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div style={{ display: "grid", gap: 12 }}>
              {coverageData.map((d) => (
                <div key={d.name} style={{ display: "flex", alignItems: "center", gap: 9 }}>
                  <span style={{ width: 11, height: 11, borderRadius: 999, background: d.color, flexShrink: 0 }} />
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 800, color: FT.text, fontFamily: "ui-monospace, Menlo, monospace" }}>
                      {fmt.format(d.value)} <span style={{ fontSize: 11, fontWeight: 700, color: FT.textSub }}>({d.pct}%)</span>
                    </div>
                    <div style={{ fontSize: 11.5, color: FT.textSub }}>{d.name}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card padded={false} style={{ flex: "1 1 460px" }}>
          <div style={{ padding: "16px 18px 4px" }}>
            <SheetTitle
              icon={<TrendingUp size={16} />}
              title="Top 20 sites — conso mesurée cumulée"
              subtitle={`Somme de la conso mesurée — ${scopeLabel}.`}
            />
          </div>
          <div style={{ padding: "6px 0 12px" }}>
            {data.top_sites.length === 0 ? (
              <div style={{ padding: "24px 18px" }}>
                <EmptyState icon={<Droplets size={18} />} title="Aucun site avec conso mesurée sur la période" />
              </div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr>
                      <th style={topTh}>#</th>
                      <th style={topTh}>Site ID</th>
                      <th style={topTh}>Nom du site</th>
                      <th style={topTh}>Conso mesurée cumulée (L)</th>
                      <th style={topTh}>Nb mois avec donnée</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.top_sites.map((s, i) => (
                      <tr key={s.site_id} style={{ background: i % 2 === 0 ? "#fff" : FT.cardAlt }}>
                        <td style={topTd}>{i + 1}</td>
                        <td style={{ ...topTd, fontWeight: 800, fontFamily: "ui-monospace, Menlo, monospace" }}>{s.site_id}</td>
                        <td style={topTd}>{s.site_name || "—"}</td>
                        <td style={{ ...topTd, fontFamily: "ui-monospace, Menlo, monospace", fontWeight: 700 }}>{fmt.format(s.total_conso_l)}</td>
                        <td style={topTd}>{s.nb_mois_avec_conso}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </Card>
      </div>

      <GeDetectionSummary detection={data.ge_detection} />
    </>
  );
}

function StaticDonut({ title, segments }: { title: string; segments: Array<{ label: string; value: number; color: string }> }) {
  const total = segments.reduce((a, s) => a + s.value, 0);
  return (
    <div style={{ flex: "1 1 240px", minWidth: 220 }}>
      <div style={{ fontSize: 11, fontWeight: 800, color: FT.textSub, textTransform: "uppercase", letterSpacing: ".04em", marginBottom: 10 }}>
        {title}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
        <div style={{ width: 120, height: 120, flexShrink: 0 }}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={segments} dataKey="value" nameKey="label" innerRadius={34} outerRadius={56} paddingAngle={2} strokeWidth={0}>
                {segments.map((s) => (
                  <Cell key={s.label} fill={s.color} />
                ))}
              </Pie>
              <Tooltip formatter={(value, _name, entry) => [`${fmt.format(Number(value))} site(s)`, entry?.payload?.label]} />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div style={{ display: "grid", gap: 6, flex: 1, minWidth: 120 }}>
          {segments.map((s) => (
            <div key={s.label} style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <span style={{ width: 9, height: 9, borderRadius: 999, background: s.color, flexShrink: 0 }} />
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 800, color: FT.text, fontFamily: "ui-monospace, Menlo, monospace" }}>
                  {fmt.format(s.value)} <span style={{ fontSize: 10, fontWeight: 700, color: FT.textSub }}>({total > 0 ? Math.round((s.value / total) * 100) : 0}%)</span>
                </div>
                <div style={{ fontSize: 10.5, color: FT.textSub }}>{s.label}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function StaticBarChart({
  title,
  bars,
  height = 132,
  unit = "site(s)",
  minWidth = 240,
}: {
  title: string;
  bars: Array<{ label: string; value: number; color: string }>;
  height?: number;
  unit?: string;
  minWidth?: number;
}) {
  return (
    <div style={{ flex: "1 1 260px", minWidth }}>
      <div style={{ fontSize: 11, fontWeight: 800, color: FT.textSub, textTransform: "uppercase", letterSpacing: ".04em", marginBottom: 10 }}>
        {title}
      </div>
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={bars} layout="vertical" margin={{ top: 2, right: 16, bottom: 2, left: 0 }}>
            <XAxis type="number" hide />
            <YAxis type="category" dataKey="label" width={150} tick={{ fontSize: 10.5, fill: FT.textMid }} axisLine={false} tickLine={false} />
            <Tooltip formatter={(value) => [`${fmt.format(Number(value))} ${unit}`, ""]} cursor={{ fill: FT.slateL }} />
            <Bar dataKey="value" radius={[0, 5, 5, 0]} barSize={18} label={{ position: "right", fontSize: 11, fontWeight: 800, fill: FT.text, formatter: (v: any) => fmt.format(Number(v)) }}>
              {bars.map((b) => (
                <Cell key={b.label} fill={b.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

const BAR_PALETTE = [FT.blue, FT.green, FT.gold, FT.cyan, FT.violet, FT.orange, FT.red, FT.slate];

function GeDetectionSummary({ detection }: { detection: FuelConsommationDashboard["ge_detection"] }) {
  if (!detection) return null;
  return (
    <Card style={{ padding: 16 }}>
      <div style={{ fontSize: 12.5, fontWeight: 800, color: FT.text, marginBottom: 4 }}>
        Détection GE — Snowflake / ENOC seuls (audit, avant correction Typo simple)
      </div>
      <div style={{ fontSize: 11, color: FT.textSub, marginBottom: 14 }}>
        Détail par site disponible sur l'onglet Suivis Consommations (mêmes graphes, cliquables pour filtrer le tableau).
      </div>
      <div style={{ display: "flex", gap: 24, flexWrap: "wrap", marginBottom: 14 }}>
        <StaticDonut
          title={`Couverture GE — réseau (${fmt.format(detection.total_sites)} sites)`}
          segments={[
            { label: DETECTION_LABELS.avec_ge, value: detection.avec_ge, color: FT.blue },
            { label: DETECTION_LABELS.sans_ge, value: detection.sans_ge, color: FT.slate },
          ]}
        />
        <StaticDonut
          title={`Avec GE, par source (${fmt.format(detection.avec_ge)} sites)`}
          segments={[
            { label: DETECTION_LABELS.vus_seulement_enoc, value: detection.vus_seulement_enoc, color: FT.gold },
            { label: DETECTION_LABELS.vus_seulement_snowflake, value: detection.vus_seulement_snowflake, color: FT.cyan },
            { label: DETECTION_LABELS.vus_par_les_deux, value: detection.vus_par_les_deux, color: FT.green },
          ]}
        />
      </div>
      <div style={{ borderTop: `1px solid ${FT.border}`, paddingTop: 14, display: "flex", gap: 24, flexWrap: "wrap", alignItems: "flex-start" }}>
        <StaticDonut
          title={`Sites du fichier — vs avis Snowflake/ENOC (${fmt.format(detection.sites_dans_fichier)} sites)`}
          segments={[
            { label: DETECTION_LABELS.dans_fichier_et_ge, value: detection.dans_fichier_et_ge, color: FT.green },
            { label: DETECTION_LABELS.dans_fichier_sans_ge, value: detection.dans_fichier_sans_ge, color: FT.orange },
          ]}
        />
        <StaticBarChart
          title="Totaux bruts (catégories non exclusives)"
          bars={[
            { label: DETECTION_LABELS.ge_hors_fichier, value: detection.ge_hors_fichier, color: FT.red },
            { label: DETECTION_LABELS.avec_ge_snowflake, value: detection.avec_ge_snowflake, color: FT.cyan },
            { label: DETECTION_LABELS.avec_ge_enoc, value: detection.avec_ge_enoc, color: FT.gold },
          ]}
        />
      </div>
    </Card>
  );
}

type OngletFuel = "CONSOMMATION" | "STOCK" | "COMMANDE" | "ESTIMATION";

const moisCourant = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const litres = (v: number | null | undefined) => (v == null ? "—" : `${fmt.format(Math.round(v))} L`);

/** Bloc de synthèse d'un écran (mêmes chiffres que l'écran, même requête) + bouton pour l'ouvrir. */
function Bloc({ titre, sousTitre, icon, onOpen, children, etat }: {
  titre: string; sousTitre: string; icon: ReactNode; onOpen?: () => void; children?: ReactNode;
  etat?: "chargement" | "erreur" | "vide"; }) {
  return (
    <Card padded={false} style={{ flex: "1 1 340px", padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "flex-start" }}>
        <SheetTitle icon={icon} title={titre} subtitle={sousTitre} />
        {onOpen && <button type="button" onClick={onOpen} style={{ fontSize: 12, fontWeight: 800, padding: "6px 11px", borderRadius: 8,
          border: `1px solid ${FT.border}`, background: FT.card, cursor: "pointer", whiteSpace: "nowrap" }}>Ouvrir</button>}
      </div>
      {etat === "chargement" && <Skeleton h={120} />}
      {etat === "erreur" && <ErrorState />}
      {etat !== "chargement" && etat !== "erreur" && children}
    </Card>
  );
}

function Chiffre({ label, valeur, sous, ton }: { label: string; valeur: string; sous?: string; ton?: string }) {
  return (
    <div style={{ borderLeft: `3px solid ${ton ?? FT.blue}`, paddingLeft: 10 }}>
      <div style={{ fontSize: 10, fontWeight: 800, color: FT.textSub, textTransform: "uppercase" }}>{label}</div>
      <div style={{ fontSize: 19, fontWeight: 800, color: FT.text, fontVariantNumeric: "tabular-nums" }}>{valeur}</div>
      {sous && <div style={{ fontSize: 11, color: FT.textMid }}>{sous}</div>}
    </div>
  );
}

const grille = { display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 } as const;

/** Suivi Conso Fuel : indicateurs du mois affichés en tête de l'écran (même requête). */
function BlocConso({ data, loading, isError, onOpen }: { data?: FuelConsommationResponse; loading: boolean; isError: boolean; onOpen?: () => void }) {
  const k = data?.kpis;
  return (
    <Bloc titre="Suivi Conso Fuel" sousTitre={data?.month_year ? `Mois ${monthLabel(data.month_year)}` : "Dernier mois synchronisé"} icon={<Droplets size={16} />}
      onOpen={onOpen} etat={loading ? "chargement" : isError && !data ? "erreur" : undefined}>
      {!k ? <EmptyState icon={<Droplets size={18} />} title="Aucune donnée" subtitle="La synchro Consommation n'a pas encore tourné pour ce mois." /> : (
        <div style={grille}>
          <Chiffre label="Sites GE validés Stan" valeur={fmt.format(k.sites_ge_valides_stan)} />
          <Chiffre label="Sites avec conso mesurée" valeur={fmt.format(k.sites_avec_conso)} sous="chute de niveau détectée" ton={FT.green} />
          <Chiffre label="Sites avec relevés bruts" valeur={fmt.format(k.sites_avec_donnees_brutes)} ton={FT.cyan} />
          <Chiffre label="Conso mesurée totale" valeur={litres(k.total_conso_snowflake_l)} sous="capteurs Snowflake" ton={FT.textSub} />
        </div>
      )}
    </Bloc>
  );
}

/** Suivi Stock Fuel : indicateurs de l'écran Stock (stock actuel par site, même requête). */
function BlocStock({ data, loading, isError, onOpen }: { data?: FuelStockResponse; loading: boolean; isError: boolean; onOpen?: () => void }) {
  const k = data?.kpis;
  const couv = k && k.sites_avec_ge > 0 ? Math.round((100 * k.sites_avec_stock_snowflake) / k.sites_avec_ge) : null;
  return (
    <Bloc titre="Suivi Stock Fuel" sousTitre="Stock actuel des cuves (Snowflake + ENOC)" icon={<Warehouse size={16} />}
      onOpen={onOpen} etat={loading ? "chargement" : isError && !data ? "erreur" : undefined}>
      {!k ? <EmptyState icon={<Warehouse size={18} />} title="Aucune donnée" subtitle="La synchro Stock n'a pas encore tourné." /> : (
        <div style={grille}>
          <Chiffre label="Sites avec GE" valeur={fmt.format(k.sites_avec_ge)} ton={FT.gold} />
          <Chiffre label="Stock connu (Snowflake)" valeur={`${fmt.format(k.sites_avec_stock_snowflake)} / ${fmt.format(k.sites_avec_ge)}`}
            sous={couv == null ? undefined : `${couv} % de couverture`} />
          <Chiffre label="Stock connu (ENOC)" valeur={fmt.format(k.sites_avec_stock_enoc)} sous="relevés historiques" ton={FT.green} />
          <Chiffre label="Stock critique / alerte" valeur={`${fmt.format(k.sites_stock_critique)} / ${fmt.format(k.sites_stock_alerte)}`}
            sous={`${fmt.format(k.sites_sans_aucun_stock)} site(s) sans aucun stock connu`} ton={k.sites_stock_critique > 0 ? FT.red : FT.textSub} />
        </div>
      )}
    </Bloc>
  );
}

/** Commande Fuel : cycle de commande du mois en cours (même requête que l'écran, une ligne suffit). */
function BlocCommande({ cycle, loading, isError, onOpen }: { cycle?: CommandeCycle; loading: boolean; isError: boolean; onOpen?: () => void }) {
  const k = cycle?.kpis;
  const etape = cycle?.etapes.find((e) => e.statut !== "FAIT");
  return (
    <Bloc titre="Commande Fuel" sousTitre={`Cycle de commande ${monthLabel(cycle?.mois ?? moisCourant())}`} icon={<Fuel size={16} />}
      onOpen={onOpen} etat={loading ? "chargement" : isError && !cycle ? "erreur" : undefined}>
      {!cycle?.existe || !k ? <EmptyState icon={<Calculator size={18} />} title="Besoin non calculé" subtitle="Lancez « Calculer le besoin » dans Commande Fuel." /> : (
        <>
          <div style={grille}>
            <Chiffre label="Commande avec marge" valeur={litres(k.besoin_total_l)} sous={`${fmt.format(k.sites)} sites calculés`} />
            <Chiffre label="Commande sans marge" valeur={litres(k.sans_marge_total_l)} ton={FT.gold} />
            <Chiffre label="Quantité validée" valeur={litres(k.quantite_validee_total_l)} sous={`Réf. Ops ${litres(k.ref_ops_total_l)}`} ton={FT.green} />
            <Chiffre label="Lignes à justifier" valeur={fmt.format(k.bloquants)} ton={k.bloquants > 0 ? FT.orange : FT.textSub}
              sous={k.livre_total_l != null ? `Livré ENOC ${litres(k.livre_total_l)}` : undefined} />
          </div>
          <div style={{ fontSize: 12, color: FT.textMid }}>
            Étape : <b>{etape ? etape.libelle : "cycle terminé"}</b>{cycle.gelee ? " · commande gelée" : ""}
          </div>
        </>
      )}
    </Bloc>
  );
}

/** Synthèse par catégorie / batch du cycle de commande (mois vs M-1), en barres. */
function CommandeCycleGraph({ cycle }: { cycle?: CommandeCycle }) {
  const rows = (cycle?.synthese?.categorie ?? []).filter((r) => !r.is_total_row && (r.total_l || r.total_prev_l));
  if (!cycle?.existe || rows.length === 0) return null;
  const cour = monthLabel(cycle.mois), prev = monthLabel(cycle.synthese?.mois_prev ?? null);
  const bars = rows.map((r) => ({ label: r.label, [cour]: r.total_l, [prev]: r.total_prev_l }));
  return (
    <Card padded={false} style={{ padding: 16 }}>
      <SheetTitle icon={<TrendingUp size={16} />} title="Commande par catégorie / batch" subtitle={`Commande calculée ${cour} face à ${prev} (cycle de commande)`} />
      <div style={{ height: 260, marginTop: 8 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={bars} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <XAxis dataKey="label" tick={{ fontSize: 11 }} interval={0} />
            <YAxis tick={{ fontSize: 11 }} tickFormatter={(v: number) => fmt.format(v)} />
            <Tooltip formatter={(v: number) => `${fmt.format(v)} L`} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey={prev} fill={FT.slate} radius={[4, 4, 0, 0]} />
            <Bar dataKey={cour} fill={FT.blue} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

export function DashboardSheet({
  data,
  loading,
  isError = false,
  consoData,
  consoLoading = false,
  consoError = false,
  stockData,
  stockLoading = false,
  stockError = false,
  onNavigateTab,
}: {
  data: FuelConsommationDashboard | undefined;
  loading: boolean;
  /** Requête du tableau de bord en erreur : état d'erreur affiché avant l'état vide. */
  isError?: boolean;
  consoData?: FuelConsommationResponse;
  consoLoading?: boolean;
  consoError?: boolean;
  stockData?: FuelStockResponse;
  stockLoading?: boolean;
  stockError?: boolean;
  onNavigateTab?: (tab: OngletFuel) => void;
}) {
  // Données « temps réel » : mêmes requêtes que les écrans, rafraîchies toutes les 5 min tant que le Dashboard est ouvert.
  const cycleQ = useQuery({ queryKey: ["commande-cycle", moisCourant(), { page: 1 }], queryFn: () => getCommandeCycle({ mois: moisCourant(), limit: 1 }),
    refetchInterval: 300_000, staleTime: 60_000 });
  const ouvrir = (t: OngletFuel) => (onNavigateTab ? () => onNavigateTab(t) : undefined);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <PerimetreGeLine p={stockData?.perimetre_ge ?? data?.perimetre_ge} />
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "stretch" }}>
        <BlocConso data={consoData} loading={consoLoading} isError={consoError} onOpen={ouvrir("CONSOMMATION")} />
        <BlocStock data={stockData} loading={stockLoading} isError={stockError} onOpen={ouvrir("STOCK")} />
        <BlocCommande cycle={cycleQ.data} loading={cycleQ.isLoading} isError={cycleQ.isError} onOpen={ouvrir("COMMANDE")} />
      </div>
      {loading ? <Card><Skeleton h={320} /></Card>
        : isError && !data ? <Card><ErrorState /></Card>
        : data && data.months.length > 0 ? <ConsommationSection data={data} />
        : <Card><EmptyState icon={<Droplets size={20} />} title="Aucune conso mensuelle" subtitle="Les graphiques de conso s'alimentent dès que la synchro Consommation (Snowflake + ENOC) a tourné au moins un mois." /></Card>}
      <CommandeCycleGraph cycle={cycleQ.data} />
    </div>
  );
}

const topTh = {
  fontSize: 10.5,
  fontWeight: 800,
  textTransform: "uppercase" as const,
  letterSpacing: ".04em",
  color: FT.textSub,
  textAlign: "left" as const,
  padding: "8px 18px",
  borderBottom: `1px solid ${FT.borderStrong}`,
};

const topTd = {
  fontSize: 12.5,
  padding: "8px 18px",
  borderBottom: `1px solid ${FT.border}`,
};
