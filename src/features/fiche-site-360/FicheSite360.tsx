// Fiche site 360 (retours CG, lot 2 — 22/12/2026) : un site, toutes ses données GRID + Fuel au même endroit, avec un bouton
// Tout / GRID / Fuel. Rien n'est recalculé : chaque bloc lit une API qui existe déjà (base complète, évaluation financière,
// stock projeté, contrôle CPH, tickets ESCO). Une donnée absente s'affiche « non disponible », jamais 0.
// Compte de résultat : marge GRID seule (redevance − facture Sénélec HT), comme l'accueil Pilotage ESCO (décision du 21/12) ;
// le carburant est montré en litres, à part, jamais soustrait ; l'O&M n'a pas de source.
import { useState, type CSSProperties, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Fuel, Zap } from "lucide-react";
import { FT } from "@/features/fuel-tracking/theme";
import { GLOBAL_STYLES, Skeleton } from "@/features/fuel-tracking/ui";
import { tdCompact, thCompact } from "@/features/fuel-tracking/sheets/SuivisConsoVues";
import { fetchFicheSite, type FicheSite } from "@/features/sites/base/api";
import { STATUT_GE_LABELS } from "@/features/sites/admin/api";
import { fetchEvaluationDetail, type EvaluationDetail } from "@/features/financial/api";
import { getCphSiteDetail, getStockProjectionSite } from "@/services/fuelTracking";
import { fetchHistoriqueSite, fetchTickets, type HistoriqueSite } from "@/features/pilotage-esco/api";
import { OuvrirTicket } from "@/features/pilotage-esco/OuvrirTicket";
import { btnEntete, btnEntetePlein } from "@/components/EnTetePage";
import { RechercheSite } from "@/components/RechercheSite";
import { ListeSites } from "./ListeSites";
import { CarteKpi } from "../../components/CarteKpi";

type Focus = "TOUT" | "GRID" | "FUEL";

const nf = (v: number) => v.toLocaleString("fr-FR", { maximumFractionDigits: 0 });
const num = (v: string | number | null | undefined) => (v == null || v === "" ? null : Number(v));
const fcfa = (v: string | number | null | undefined) => { const n = num(v); return n == null || Number.isNaN(n) ? null : `${nf(n)} F`; };
const litres = (v: number | null | undefined) => (v == null ? null : `${nf(v)} L`);
const ND = "non disponible";
const moisFr = (p: string) => { const [a, m] = p.split("-").map(Number); return new Date(a, (m || 1) - 1, 1).toLocaleDateString("fr-FR", { month: "short", year: "numeric" }); };
const jour = (d: Date) => d.toISOString().slice(0, 10);

export default function FicheSite360({ siteId, onChoisir, onListe }: { siteId: string | null; onChoisir: (id: string) => void; onListe?: () => void }) {
  const [focus, setFocus] = useState<Focus>("TOUT");
  const grid = focus !== "FUEL", fuel = focus !== "GRID";
  const annee = new Date().getFullYear();
  const fin = new Date(); fin.setDate(fin.getDate() - 1);
  const debut = new Date(fin); debut.setDate(debut.getDate() - 29);

  const base = useQuery({ queryKey: ["fiche360-base", siteId], queryFn: () => fetchFicheSite(siteId!), enabled: !!siteId, retry: false });
  const marge = useQuery({ queryKey: ["fiche360-marge", siteId, annee], queryFn: () => fetchEvaluationDetail(siteId!, { year: annee, month_start: 1, month_end: 12 }), enabled: !!siteId && grid, retry: false });
  const stock = useQuery({ queryKey: ["fiche360-stock", siteId], queryFn: () => getStockProjectionSite(siteId!), enabled: !!siteId && fuel, retry: false });
  const cph = useQuery({ queryKey: ["fiche360-cph", siteId, jour(debut)], queryFn: () => getCphSiteDetail(siteId!, { start: jour(debut), end: jour(fin) }), enabled: !!siteId && fuel, retry: false });
  const tickets = useQuery({ queryKey: ["fiche360-tickets", siteId], queryFn: () => fetchTickets({ statut: "", source: "", role: "", q: siteId!, mes_tickets: false, tri: "" }, 1, 20), enabled: !!siteId, retry: false });

  const histo = useQuery({ queryKey: ["fiche360-historique", siteId], queryFn: () => fetchHistoriqueSite(siteId!), enabled: !!siteId, retry: false });

  const b = base.data;
  return (
    <div className="fuelbook" style={{ display: "grid", gap: 14 }}>
      <style>{GLOBAL_STYLES + "@media (max-width: 1100px) { .f360-deux { grid-template-columns: 1fr !important; } .f360-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; } }"}</style>

      <header style={{ background: FT.headerGrad, color: FT.textOnDark, borderRadius: FT.radius, padding: "16px 20px", display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 320px", minWidth: 0 }}>
          <h1 style={{ margin: 0, fontSize: 19, fontWeight: 800, letterSpacing: "-.01em", color: "#fff" }}>
            ESCO SN · Fiche site 360{b ? ` — ${b.site_id}` : ""}{b?.name ? <span style={{ fontWeight: 600, color: FT.textOnDarkSub }}> · {b.name}</span> : null}
          </h1>
          <div style={{ fontSize: 12.5, color: FT.textOnDarkSub, marginTop: 4 }}>
            {b ? [b.zone ?? b.inv_region, b.inv_typologie_reelle ?? b.installed_typology, b.raccordement_grid, b.statut_ge ? STATUT_GE_LABELS[b.statut_ge] : null].filter(Boolean).join(" · ")
               : "GRID, carburant, groupe électrogène et solaire d'un site, au même endroit"}
          </div>
        </div>
        {siteId && onListe && <button type="button" onClick={onListe} style={{ ...btnEntete, height: 34 }}>← Tous les sites</button>}
        <RechercheSite valeur={siteId} onChoisir={onChoisir} />
        {b && <OuvrirTicket style={{ ...btnEntetePlein, height: 34 }} pre={{ site_code: b.site_id }} />}
        <div role="radiogroup" aria-label="Focus de la fiche" style={{ display: "inline-flex", padding: 3, borderRadius: 11, background: "rgba(255,255,255,.12)", border: "1px solid rgba(255,255,255,.2)" }}>
          {([["TOUT", "Tout", null], ["GRID", "GRID", <Zap key="z" size={13} />], ["FUEL", "Fuel", <Fuel key="f" size={13} />]] as const).map(([v, l, ic]) => (
            <button key={v} role="radio" aria-checked={focus === v} onClick={() => setFocus(v)}
              style={{ display: "inline-flex", alignItems: "center", gap: 5, height: 28, padding: "0 12px", borderRadius: 8, border: "none", fontSize: 12.5, fontWeight: 800, cursor: "pointer",
                       background: focus === v ? "#fff" : "transparent", color: focus === v ? FT.navy : "#fff" }}>{ic}{l}</button>
          ))}
        </div>
      </header>

      {!siteId && <ListeSites onChoisir={onChoisir} />}
      {siteId && base.isLoading && <div style={{ display: "grid", gap: 12 }}><Skeleton h={110} /><Skeleton h={260} /></div>}
      {siteId && base.isError && <Vide alerte texte={`Site ${siteId} introuvable dans la base des sites.`} />}

      {b && (
        <div className="ft-fade" style={{ display: "grid", gap: 14 }}>
          <Resultat b={b} m={marge.data} mChargement={marge.isLoading} grid={grid} fuel={fuel} stock={stock.data} cph={cph.data} />
          <div className="f360-deux" style={{ display: "grid", gap: 14, gridTemplateColumns: grid && fuel ? "1fr 1fr" : "1fr" }}>
            {grid && <BlocGrid b={b} m={marge.data} chargement={marge.isLoading} erreur={marge.isError} />}
            {fuel && <BlocFuel b={b} stock={stock.data} stockErreur={stock.isError} cph={cph.data} cphErreur={cph.isError} chargement={stock.isLoading || cph.isLoading} />}
          </div>
          <BlocHistorique h={histo.data} marges={marge.data?.history} erreur={histo.isError} chargement={histo.isLoading} grid={grid} fuel={fuel} />
          <BlocTickets siteId={b.site_id} grid={grid} fuel={fuel} t={tickets.data?.results} erreur={tickets.isError} chargement={tickets.isLoading} />
        </div>
      )}
    </div>
  );
}

// ── Compte de résultat (indicateurs) ────────────────────────────────────────────────────────────────────────────────────
function Resultat({ b, m, mChargement, grid, fuel, stock, cph }: {
  b: FicheSite; m?: EvaluationDetail; mChargement: boolean; grid: boolean; fuel: boolean;
  stock?: Awaited<ReturnType<typeof getStockProjectionSite>>; cph?: Awaited<ReturnType<typeof getCphSiteDetail>>;
}) {
  const mois = (m?.history ?? []).filter((h) => h.redevance != null && h.montant_htva != null);
  const redev = mois.reduce((s, h) => s + Number(h.redevance), 0), sene = mois.reduce((s, h) => s + Number(h.montant_htva), 0);
  const nok = mois.filter((h) => h.marge_statut === "NOK").length;
  const conso30 = sommeHisto(stock, "conso_l");
  const sansGe = b.statut_ge === "SANS_GE";
  const attente = mChargement ? "…" : null;
  return (
    // Lignes régulières : Tout = 2 lignes de 3, GRID = 4 cartes, Fuel = 3 cartes (2 colonnes sur écran moyen).
    <section aria-label="Compte de résultat du site" className="f360-kpis"
      style={{ display: "grid", gap: 12, gridTemplateColumns: `repeat(${grid && fuel ? 3 : grid ? 4 : 3}, minmax(0, 1fr))` }}>
      {grid && <Kpi label={`Marge GRID ${m?.period.year ?? ""}`} ton={redev - sene < 0 ? FT.red : FT.green}
        valeur={attente ?? (mois.length ? fcfa(redev - sene) : null)} raison="Aucune évaluation financière pour ce site cette année."
        sous={mois.length ? `Redevance ${fcfa(redev)} − Sénélec HT ${fcfa(sene)} · ${mois.length} mois` : undefined} />}
      {grid && <Kpi label="Mois en marge négative" ton={nok ? FT.red : FT.text} valeur={attente ?? (mois.length ? `${nok} / ${mois.length}` : null)}
        raison="Aucune évaluation financière." sous={m?.current?.recurrence_type === "critique" ? "récurrence critique (≥ 6 mois)" : m?.current?.marge_statut ? `dernier mois : ${m.current.marge_statut}` : undefined} />}
      {grid && <Kpi label="Facture Sénélec TTC (dernier mois complet)" valeur={fcfa(b.pg_ttc_dernier_mois)} raison="Aucune facture complète dans Pilotage GRID."
        sous={b.pg_ttc_moyen_12m != null ? `moyenne 12 mois ${fcfa(b.pg_ttc_moyen_12m)}${b.pg_mois_complet ? ` · ${moisFr(b.pg_mois_complet)}` : ""}` : undefined} />}
      {fuel && <Kpi label="Carburant consommé (30 j)" valeur={sansGe ? "sans GE" : litres(conso30)} raison="Aucune consommation mesurée sur 30 jours."
        sous={sansGe ? "site sans groupe : pas de carburant" : "coût carburant non soustrait de la marge"} />}
      {fuel && <Kpi label="CPH moyen (30 j)" valeur={sansGe ? "sans GE" : cph?.cph_moy_l_h != null ? `${cph.cph_moy_l_h.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} L/h` : null}
        raison="CPH non calculé sur la période." sous={cph?.runtime_total_h != null ? `${nf(cph.runtime_total_h)} h de marche GE` : undefined} />}
      <Kpi label="Marge carburant · Coût O&M" valeur={null} raison="Pas de redevance carburant en FCFA ni de coût O&M par site dans la plateforme." />
    </section>
  );
}

function sommeHisto(stock: { historique?: { conso_l: number | null }[] } | undefined, champ: "conso_l") {
  const h = (stock?.historique ?? []).slice(-30).map((r) => r[champ]).filter((v): v is number => v != null);
  return h.length ? h.reduce((s, v) => s + v, 0) : null;
}

// ── GRID ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
function BlocGrid({ b, m, chargement, erreur }: { b: FicheSite; m?: EvaluationDetail; chargement: boolean; erreur: boolean }) {
  const p = b.pilotage;
  const hist = (m?.history ?? []).slice(-6);
  return (
    <Carte titre="GRID · Électricité Sénélec" icone={<Zap size={15} />} couleur="#0EA5E9"
      lien={{ to: `/pilotage-grid/fiche-site?site=${encodeURIComponent(b.site_id)}&vue=detail`, label: "Fiche GRID détaillée (cos φ, bonus/malus) →" }}>
      <Infos lignes={[
        ["Contrat", b.contract_number ?? (p?.contrat != null ? String(p.contrat) : null)],
        ["Tarif · Tension", [b.tarif_senelec || p?.tarif, b.tension || p?.tension].filter(Boolean).join(" · ") || null],
        ["Puissance souscrite", b.puissance_souscrite_kw != null ? `${nf(b.puissance_souscrite_kw)} kW` : p?.puissance_kw != null ? `${nf(p.puissance_kw)} kW` : null],
        ["Porteur facture", b.porteur_facture || p?.porteur || null],
        ["Compteur", b.meter_number],
        ["Dernière facture", p?.derniere_facture ?? b.pg_derniere_facture],
      ]} />
      <SousTitre>Redevance et facture Sénélec — 6 derniers mois</SousTitre>
      {chargement ? <Skeleton h={120} /> : erreur || hist.length === 0 ? <Nd raison="Aucune évaluation financière pour ce site cette année." /> : (
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr>{["Mois", "Redevance", "Sénélec HT", "Marge", "Statut"].map((h) => <th key={h} style={thCompact}>{h}</th>)}</tr></thead>
          <tbody>
            {hist.map((h, i) => (
              <tr key={h.period} style={{ background: i % 2 ? FT.cardAlt : "#fff" }}>
                <td style={tdCompact}>{moisFr(h.period)}</td>
                <td style={tdCompact}>{fcfa(h.redevance) ?? "n.d."}</td>
                <td style={tdCompact}>{fcfa(h.montant_htva) ?? "n.d."}</td>
                <td style={{ ...tdCompact, fontWeight: 800, color: num(h.marge) != null && Number(h.marge) < 0 ? FT.red : FT.text }}>{fcfa(h.marge) ?? "n.d."}</td>
                <td style={tdCompact}>{h.marge_statut ? <Pastille ok={h.marge_statut === "OK"}>{h.marge_statut}</Pastille> : "n.d."}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <SousTitre>Solaire</SousTitre>
      <Infos lignes={[["Solarisation", b.solarization_date ? `solarisé le ${new Date(b.solarization_date).toLocaleDateString("fr-FR")}` : b.not_yet_solarized ? "pas encore solarisé" : null]]} />
    </Carte>
  );
}

// ── Fuel ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
function BlocFuel({ b, stock, stockErreur, cph, cphErreur, chargement }: {
  b: FicheSite; stock?: Awaited<ReturnType<typeof getStockProjectionSite>>; stockErreur: boolean;
  cph?: Awaited<ReturnType<typeof getCphSiteDetail>>; cphErreur: boolean; chargement: boolean;
}) {
  const h = stock?.historique ?? [];
  const dernier = [...h].reverse().find((r) => r.stock_l != null);
  const livre30 = h.slice(-30).reduce((s, r) => s + (r.total_l ?? 0), 0);
  const j7 = stock?.projection?.[6]?.stock_l ?? null;
  return (
    <Carte titre="Fuel · Groupe électrogène et carburant" icone={<Fuel size={15} />} couleur="#F59E0B"
      lien={{ to: "/modules/suivi-carburant/stock", label: "Suivi Stock Fuel →" }}>
      <Infos lignes={[
        ["Statut GE", b.statut_ge ? STATUT_GE_LABELS[b.statut_ge] : null],
        ["Groupe", [b.ge_fabricant, b.ge_type, b.ge_puissance_kva != null ? `${nf(b.ge_puissance_kva)} kVA` : null].filter(Boolean).join(" · ") || null],
        ["Cuves", b.nb_cuves != null ? `${b.nb_cuves} cuve(s)${b.capacite_cuves_l != null ? ` · ${nf(b.capacite_cuves_l)} L` : ""}` : null],
        ["Capteur de niveau", [b.fuel_sensor, b.fuel_sensor_fiable].filter(Boolean).join(" · ") || null],
        ["Batteries", b.batterie_ah != null ? `${nf(b.batterie_ah)} Ah` : null],
      ]} />
      <SousTitre>Stock et consommation</SousTitre>
      {chargement ? <Skeleton h={90} /> : b.statut_ge === "SANS_GE" ? <Nd raison="Site sans groupe électrogène : pas de suivi carburant." /> : (
        <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))" }}>
          <Mini label="Stock connu" valeur={stockErreur ? null : litres(dernier?.stock_l)} sous={dernier ? `au ${new Date(dernier.date).toLocaleDateString("fr-FR")}` : undefined} />
          <Mini label="Livré (30 j)" valeur={stockErreur || h.length === 0 ? null : litres(livre30)} />
          <Mini label="Stock projeté J+7" valeur={stockErreur ? null : litres(j7)} alerte={j7 != null && j7 <= 0} />
          <Mini label="Heures de marche (30 j)" valeur={cphErreur || cph?.runtime_total_h == null ? null : `${nf(cph.runtime_total_h)} h`} />
        </div>
      )}
      {cph?.cph_status && <div style={{ fontSize: 12, color: FT.textMid, marginTop: 8 }}>Contrôle CPH : <b>{String(cph.cph_status)}</b>{cph.data_issue ? ` · ${cph.data_issue}` : ""}</div>}
    </Carte>
  );
}

// ── Tickets ESCO du site ─────────────────────────────────────────────────────────────────────────────────────────────────
function BlocHistorique({ h, marges, erreur, chargement, grid, fuel }: { h?: HistoriqueSite; marges?: EvaluationDetail["history"]; erreur: boolean; chargement: boolean; grid: boolean; fuel: boolean }) {
  const l = h?.lignes ?? [], kwh = (v: number | null) => (v == null ? "n.d." : nf(v));
  const d1 = (v: number | null, u: string) => (v == null ? null : `${v.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} ${u}`);
  const der = l.find((x) => x.facturee_kwh != null);
  const res = l.find((x) => x.grid_dispo_h_jour != null);
  const tetes = ["Mois", ...(grid ? ["Facturé (kWh)", "Mesuré Snowflake (kWh)", "Écart", "Réseau (h/jour)", "Coupures"] : []), "Solaire / cible (kWh)", ...(fuel ? ["GE (L)"] : []), ...(grid ? ["Coût du kWh", "Marge GRID", "Certification"] : [])];
  return (
    <Carte titre="Historique 6 mois — grid, solaire, carburant">
      {chargement ? <Skeleton h={160} /> : erreur ? <Nd raison="Historique non accessible." /> : l.length === 0 ? <Nd raison="Aucune consommation sur les 12 derniers mois." /> : (
        <>
          {grid && (
            <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", marginBottom: 12 }}>
              <Mini label="Énergie facturée" valeur={der ? `${nf(der.facturee_kwh!)} kWh` : null} sous={der ? moisFr(der.periode) : undefined} />
              <Mini label="Part solaire" valeur={d1(der?.part_solaire_pct ?? null, "%")} sous="solaire ÷ (solaire + facturé), hors groupe" />
              <Mini label="Coût Sénélec du kWh" valeur={d1(der?.cout_kwh ?? null, "F")} sous="facture HT ÷ kWh facturés, hors carburant et O&M" />
              <Mini label="Réseau disponible" valeur={d1(res?.grid_dispo_h_jour ?? null, "h/jour")} sous={res ? `${moisFr(res.periode)} · ${res.grid_coupures == null ? "coupures n.d." : `${nf(res.grid_coupures)} coupure${res.grid_coupures > 1 ? "s" : ""}`}` : l[0]?.grid_motif ?? undefined} />
            </div>
          )}
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr>{tetes.map((x) => <th key={x} style={thCompact}>{x}</th>)}</tr></thead>
              <tbody>
                {l.map((x, i) => {
                  const m = marges?.find((y) => y.period === x.periode)?.marge;
                  return (
                    <tr key={x.periode} style={{ background: i % 2 ? FT.cardAlt : "#fff" }}>
                      <td style={{ ...tdCompact, fontWeight: 700 }}>{moisFr(x.periode)}</td>
                      {grid && <><td style={tdCompact}>{kwh(x.facturee_kwh)}</td><td style={tdCompact} title={x.mesure_motif ?? (x.mesure_source === "ACM" ? "Compteur AC : pas de mesure Grid ce mois" : undefined)}>{kwh(x.efms_kwh)}{x.mesure_source === "ACM" ? " · ACM" : ""}</td><td style={tdCompact}>{d1(x.ecart_pct, "%") ?? "n.d."}</td>
                        <td style={tdCompact} title={x.grid_motif ?? undefined}>{d1(x.grid_dispo_h_jour ?? null, "h") ?? "n.d."}</td><td style={tdCompact} title={x.grid_motif ?? undefined}>{kwh(x.grid_coupures ?? null)}</td></>}
                      <td style={tdCompact} title={x.solaire_motif ?? undefined}>{kwh(x.solaire_kwh)} / {kwh(x.solaire_cible_kwh)}</td>
                      {fuel && <td style={tdCompact}>{kwh(x.litres_ge)}</td>}
                      {grid && <><td style={tdCompact}>{d1(x.cout_kwh, "F") ?? "n.d."}</td><td style={{ ...tdCompact, fontWeight: 800, color: Number(m) < 0 ? FT.red : FT.text }}>{fcfa(m) ?? "n.d."}</td><td style={tdCompact}>{x.certification ?? "n.d."}</td></>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Carte>
  );
}

function BlocTickets({ siteId, grid, fuel, t, erreur, chargement }: { siteId: string; grid: boolean; fuel: boolean; t?: { id: number; source: string; reference: string; site_code: string; probleme: string; montant_en_jeu: number | null; statut_libelle: string; statut: string; en_retard: boolean; echeance: string | null }[]; erreur: boolean; chargement: boolean }) {
  const lignes = (t ?? []).filter((x) => x.site_code === siteId && (x.source?.startsWith("FUEL_") ? fuel : grid));
  return (
    <Carte titre="Actions — tickets ESCO du site" lien={{ to: "/pilotage-esco", label: "Pilotage ESCO →" }}>
      {chargement ? <Skeleton h={60} /> : erreur ? <Nd raison="Tickets non accessibles." /> : lignes.length === 0 ? (
        <div style={{ fontSize: 13, color: FT.textMid }}>{grid ? "Aucun ticket pour ce site." : "Aucun ticket carburant pour ce site."}</div>
      ) : (
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr>{["Ticket", "Problème", "FCFA en jeu", "Échéance", "Statut"].map((h) => <th key={h} style={{ ...thCompact, textAlign: h === "Problème" ? "left" : "center" }}>{h}</th>)}</tr></thead>
          <tbody>
            {lignes.map((x, i) => (
              <tr key={x.id} style={{ background: i % 2 ? FT.cardAlt : "#fff" }}>
                <td style={tdCompact}>{x.reference}</td>
                <td style={{ ...tdCompact, textAlign: "left" }}>{x.probleme}</td>
                <td style={{ ...tdCompact, fontWeight: 800 }}>{fcfa(x.montant_en_jeu) ?? "n.d."}</td>
                <td style={{ ...tdCompact, color: x.en_retard ? FT.red : FT.text }}>{x.echeance ? new Date(x.echeance).toLocaleDateString("fr-FR") : "—"}{x.en_retard ? " · dépassée" : ""}</td>
                <td style={tdCompact}><Pastille ok={x.statut === "CLOS"}>{x.statut_libelle}</Pastille></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Carte>
  );
}

// ── Éléments ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const carte: CSSProperties = { background: FT.card, border: FT.borderCrisp, borderRadius: FT.radius, boxShadow: FT.shadow, padding: "16px 18px" };

function Carte({ titre, icone, couleur, lien, children }: { titre: string; icone?: ReactNode; couleur?: string; lien?: { to: string; label: string }; children: ReactNode }) {
  return (
    <section aria-label={titre} style={{ ...carte, borderTop: couleur ? `4px solid ${couleur}` : carte.border as string }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
        {icone && <span style={{ color: couleur, display: "inline-flex" }}>{icone}</span>}
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: FT.text }}>{titre}</h2>
        {lien && <Link to={lien.to} style={{ marginLeft: "auto", fontSize: 12, fontWeight: 800, color: FT.navy, textDecoration: "none" }}>{lien.label}</Link>}
      </div>
      {children}
    </section>
  );
}

function Kpi({ label, valeur, raison, sous, ton }: { label: string; valeur: string | null; raison: string; sous?: string; ton?: string }) {
  return <CarteKpi label={label} valeur={valeur ?? ND} sous={valeur == null ? raison : sous} ton={ton} />;
}

function Mini({ label, valeur, sous, alerte }: { label: string; valeur: string | null; sous?: string; alerte?: boolean }) {
  return (
    <div style={{ padding: "10px 12px", borderRadius: 10, background: alerte ? FT.redL : FT.cardAlt, border: `1px solid ${FT.border}` }}>
      <div style={{ fontSize: 10.5, fontWeight: 800, color: FT.textSub, letterSpacing: ".04em", textTransform: "uppercase" }}>{label}</div>
      <div style={{ fontSize: 17, fontWeight: 800, color: valeur == null ? "#94A3B8" : alerte ? FT.red : FT.text, marginTop: 3 }}>{valeur ?? ND}</div>
      {sous && <div style={{ fontSize: 11, color: FT.textMid }}>{sous}</div>}
    </div>
  );
}

function Infos({ lignes }: { lignes: [string, string | null | undefined][] }) {
  return (
    <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "max-content 1fr", gap: "6px 14px", fontSize: 13 }}>
      {lignes.map(([k, v]) => (
        <div key={k} style={{ display: "contents" }}>
          <dt style={{ color: FT.textMid }}>{k}</dt>
          <dd style={{ margin: 0, fontWeight: 700, color: v ? FT.text : "#94A3B8" }}>{v || ND}</dd>
        </div>
      ))}
    </dl>
  );
}

function SousTitre({ children }: { children: ReactNode }) {
  return <div style={{ fontSize: 11, fontWeight: 800, color: FT.textSub, letterSpacing: ".05em", textTransform: "uppercase", margin: "16px 0 8px" }}>{children}</div>;
}

function Nd({ raison }: { raison: string }) {
  return <div style={{ fontSize: 13, color: FT.textMid }}><b style={{ color: "#94A3B8" }}>{ND}</b> — {raison}</div>;
}

function Pastille({ ok, children }: { ok: boolean; children: ReactNode }) {
  return <span style={{ fontSize: 11, fontWeight: 800, padding: "2px 9px", borderRadius: 999, background: ok ? FT.greenL : FT.redL, color: ok ? FT.green : FT.red }}>{children}</span>;
}

function Vide({ texte, alerte }: { texte: string; alerte?: boolean }) {
  return <div style={{ ...carte, textAlign: "center", padding: "40px 20px", color: alerte ? FT.red : FT.textMid, background: alerte ? FT.redL : FT.card, fontSize: 13.5 }}>{texte}</div>;
}
