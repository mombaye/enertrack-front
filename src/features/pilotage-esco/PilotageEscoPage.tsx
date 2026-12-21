// Accueil « Pilotage ESCO » (MVP0, retours CG du 21/12/2026) : agrège les chiffres déjà calculés par la plateforme,
// sans nouveau calcul. Un bloc sans source s'affiche « non disponible » avec sa raison. La bascule GRID / Fuel de
// l'en-tête filtre les blocs.
import { useState } from "react";
import { Link } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AlertTriangle, CircleCheck, CircleHelp, Clock, Gauge, Loader2, Search } from "lucide-react";
import { BasculeFocus, useFocus } from "@/layouts/focus";
import { fetchAccueil, fetchTickets, type Accueil, type FiltresTickets, type NonDispo, type SourceFraicheur, type Ticket } from "./api";
import TicketDialog from "./TicketDialog";

const nf0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

export function fcfa(v: number | null | undefined): string {
  if (v == null) return "n.d.";
  const a = Math.abs(v);
  if (a >= 1e9) return `${nf1.format(v / 1e9)} Md`;
  if (a >= 1e6) return `${nf1.format(v / 1e6)} M`;
  if (a >= 1e3) return `${nf0.format(v / 1e3)} k`;
  return nf0.format(v);
}
export const fcfaPlein = (v: number | null | undefined) => (v == null ? "n.d." : `${nf0.format(v)} F`);
const dateFr = (d: string | null | undefined) => (d ? new Date(d).toLocaleDateString("fr-FR") : "—");
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const moisFr = (p: string | null | undefined) => (p ? `${MOIS[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}` : "");

function estNd<T extends object>(b: T | NonDispo): b is NonDispo {
  return (b as NonDispo).disponible === false;
}

// ── Bandeau de fraîcheur ────────────────────────────────────────────────────────────────────────────────────────────────
const ETAT: Record<SourceFraicheur["etat"], { cls: string; label: string; icon: React.ReactNode }> = {
  A_JOUR: { cls: "border-emerald-200 bg-emerald-50 text-emerald-800", label: "à jour", icon: <CircleCheck size={13} /> },
  EN_RETARD: { cls: "border-amber-300 bg-amber-50 text-amber-900", label: "retard", icon: <Clock size={13} /> },
  JAMAIS: { cls: "border-slate-300 bg-slate-100 text-slate-600", label: "aucune donnée", icon: <CircleHelp size={13} /> },
};

function Fraicheur({ sources }: { sources: SourceFraicheur[] }) {
  return (
    <div className="flex flex-wrap gap-2" aria-label="Fraîcheur des sources">
      {sources.map((s) => {
        const e = ETAT[s.etat];
        const quand = s.periode ? moisFr(s.periode) : s.derniere_date ? dateFr(s.derniere_date) : null;
        return (
          <span key={s.cle} className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${e.cls}`}
            title={`${s.libelle} — ${e.label}${s.derniere_date ? ` · dernière donnée le ${dateFr(s.derniere_date)}` : ""}${s.detail ? ` · ${s.detail}` : ""}`}>
            {e.icon}<b className="font-semibold">{s.libelle}</b>{quand && <span>· {quand}</span>}
            {s.etat !== "A_JOUR" && <span>({e.label})</span>}
          </span>
        );
      })}
    </div>
  );
}

// ── Cartes ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
function Carte({ titre, valeur, sous, ton = "neutre", nd, lien }: {
  titre: string; valeur?: string; sous?: React.ReactNode; ton?: "neutre" | "rouge" | "vert"; nd?: string; lien?: string;
}) {
  const couleur = ton === "rouge" ? "text-rose-700" : ton === "vert" ? "text-emerald-700" : "text-slate-900";
  const corps = (
    <div className="h-full rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md">
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{titre}</div>
      {nd ? (
        <>
          <div className="mt-2 text-lg font-semibold text-slate-400">non disponible</div>
          <div className="mt-1 text-xs text-slate-500">{nd}</div>
        </>
      ) : (
        <>
          <div className={`mt-1 text-2xl font-bold ${couleur}`} style={{ fontFamily: "Outfit, sans-serif" }}>{valeur}</div>
          {sous && <div className="mt-1 text-xs leading-snug text-slate-500">{sous}</div>}
        </>
      )}
    </div>
  );
  return lien ? <Link to={lien} className="block h-full focus-visible:outline focus-visible:outline-2">{corps}</Link> : corps;
}

function Cartes({ d, focus }: { d: Accueil; focus: string }) {
  const grid = focus !== "FUEL", fuel = focus !== "GRID";
  const m = d.marge, c = d.certification, cf = d.cout_carburant, r = d.recupere;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {grid && (estNd(m)
        ? <Carte titre="Marge ESCO nette (GRID)" nd={m.raison} />
        : <Carte titre={`Marge ESCO nette · ${moisFr(m.periode)}`} valeur={`${fcfa(m.marge_grid)} F`} ton={(m.marge_grid ?? 0) < 0 ? "rouge" : "vert"}
            lien="/modules/dashboard-marge"
            sous={<>Redevance {fcfa(m.redevance_grid)} − Sénélec HT {fcfa(m.cout_grid_ht)}<br />GRID seul : carburant et O&amp;M non disponibles</>} />)}
      {grid && !estNd(m) && (
        <Carte titre="Sites en marge négative" valeur={nf0.format(m.nb_sites_nok)} ton={m.nb_sites_nok ? "rouge" : "neutre"} lien="/modules/dashboard-marge"
          sous={<>sur {nf0.format(m.nb_sites)} sites évalués · perte {fcfa(m.perte_sites_nok == null ? null : Math.abs(m.perte_sites_nok))} F{m.nb_nok_critiques ? ` · ${m.nb_nok_critiques} critiques (≥ 6 mois)` : ""}</>} />
      )}
      {grid && (
        <Carte titre="FCFA en jeu" valeur={`${fcfa(d.en_jeu.montant)} F`}
          sous={<>{nf0.format(d.en_jeu.nb)} ticket{d.en_jeu.nb > 1 ? "s" : ""} ouvert{d.en_jeu.nb > 1 ? "s" : ""}{d.en_jeu.nb_en_retard ? <> · <b className="text-rose-700">{d.en_jeu.nb_en_retard} en retard</b></> : ""}</>} />
      )}
      {grid && (estNd(r)
        ? <Carte titre="Récupéré / économisé" nd={r.raison} />
        : <Carte titre={`Récupéré / économisé ${r.annee}`} valeur={`${fcfa(r.montant)} F`} ton="vert" sous={`${r.nb_tickets} ticket${r.nb_tickets > 1 ? "s" : ""} clos avec gain validé`} />)}
      {grid && (estNd(c)
        ? <Carte titre="Certifié par mesure" nd={c.raison} />
        : <Carte titre="Certifié par mesure" valeur={`${nf1.format(c.taux_mesure)} %`} lien="/certification"
            sous={<>{nf0.format(c.nb_factures)} factures, campagne du {dateFr(c.date)} · FMS ou ACM ; historique : {nf1.format(c.taux_historique)} %</>} />)}
      {fuel && (estNd(cf)
        ? <Carte titre="Coût carburant estimé" nd={cf.raison} />
        : <Carte titre={`Coût carburant estimé · ${moisFr(cf.periode)}`} valeur={`${fcfa(cf.montant_estime)} F`} lien="/modules/suivi-carburant/consommations"
            sous={<>{nf0.format(cf.litres_mesures)} L mesurés sur {nf0.format(cf.nb_sites)} sites × {nf0.format(cf.prix_litre)} F/L · indicatif, non soustrait de la marge</>} />)}
      {fuel && <Carte titre="Marge carburant" nd={estNd(m) ? "Pas de redevance carburant en FCFA dans la plateforme." : m.carburant.raison} />}
      {fuel && <Carte titre="Coût O&M" nd={estNd(m) ? "Aucun coût O&M enregistré." : m.om.raison} />}
    </div>
  );
}

// ── Tableau des tickets ─────────────────────────────────────────────────────────────────────────────────────────────────
const STATUT_CLS: Record<string, string> = {
  OUVERT: "bg-sky-50 text-sky-800 border-sky-200", EN_COURS: "bg-violet-50 text-violet-800 border-violet-200",
  CLOS: "bg-slate-100 text-slate-600 border-slate-200",
};

function TableTickets({ lignes, onOuvrir, vide }: { lignes: Ticket[]; onOuvrir: (id: number) => void; vide: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
            <th className="px-3 py-2">Site</th><th className="px-3 py-2">Problème détecté</th>
            <th className="px-3 py-2 text-right">FCFA en jeu</th><th className="px-3 py-2">Responsable</th>
            <th className="px-3 py-2">Échéance</th><th className="px-3 py-2">Statut</th>
          </tr>
        </thead>
        <tbody>
          {lignes.length === 0 && <tr><td colSpan={6} className="px-3 py-6 text-center text-slate-500">{vide}</td></tr>}
          {lignes.map((t) => (
            <tr key={t.id} tabIndex={0} onClick={() => onOuvrir(t.id)} onKeyDown={(e) => e.key === "Enter" && onOuvrir(t.id)}
              className="cursor-pointer border-b border-slate-100 hover:bg-slate-50 focus-visible:bg-sky-50 focus-visible:outline-none">
              <td className="px-3 py-2 align-top"><b>{t.site_code}</b><div className="text-xs text-slate-500">{t.site_nom}</div></td>
              <td className="px-3 py-2 align-top"><div className="max-w-xl">{t.probleme}</div>
                <div className="text-xs text-slate-400">{t.reference} · {t.source_libelle}</div></td>
              <td className="px-3 py-2 text-right align-top font-semibold tabular-nums" title={t.montant_libelle}>{fcfaPlein(t.montant_en_jeu)}</td>
              <td className="px-3 py-2 align-top">{t.responsable_role_libelle}<div className="text-xs text-slate-500">{t.responsable?.nom ?? "non affecté"}</div></td>
              <td className={`px-3 py-2 align-top ${t.en_retard ? "font-semibold text-rose-700" : ""}`}>
                {dateFr(t.echeance)}{t.en_retard && <div className="text-xs">dépassée</div>}</td>
              <td className="px-3 py-2 align-top">
                <span className={`inline-block rounded-full border px-2 py-0.5 text-xs font-medium ${STATUT_CLS[t.statut]}`}>{t.statut_libelle}</span>
                {t.cloture_libelle && <div className="mt-0.5 text-xs text-slate-500">{t.cloture_libelle}</div>}
                {t.gain_valide != null && <div className="text-xs text-emerald-700">gain {fcfaPlein(t.gain_valide)}</div>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const FILTRES0: FiltresTickets = { statut: "ouverts", source: "", role: "", q: "", mes_tickets: false, tri: "montant" };

function TousLesTickets({ onOuvrir }: { onOuvrir: (id: number) => void }) {
  const [f, setF] = useState(FILTRES0);
  const [page, setPage] = useState(1);
  const taille = 25;
  const q = useQuery({ queryKey: ["esco", "tickets", f, page], queryFn: () => fetchTickets(f, page, taille), placeholderData: keepPreviousData });
  const maj = (p: Partial<FiltresTickets>) => { setF((x) => ({ ...x, ...p })); setPage(1); };
  const sel = "rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm";
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-base font-semibold text-slate-900">Tous les tickets</h2>
        <label className="relative">
          <span className="sr-only">Rechercher</span>
          <Search size={14} className="absolute left-2 top-2.5 text-slate-400" />
          <input value={f.q} onChange={(e) => maj({ q: e.target.value })} placeholder="Site, référence, problème…" className={`${sel} pl-7`} />
        </label>
        <select aria-label="Statut" value={f.statut} onChange={(e) => maj({ statut: e.target.value })} className={sel}>
          <option value="ouverts">Ouverts et en cours</option><option value="OUVERT">Ouverts</option>
          <option value="EN_COURS">En cours</option><option value="CLOS">Clos</option><option value="tous">Tous</option>
        </select>
        <select aria-label="Source" value={f.source} onChange={(e) => maj({ source: e.target.value })} className={sel}>
          <option value="">Toutes les sources</option>
          {q.data?.sources.map((s) => <option key={s.valeur} value={s.valeur}>{s.libelle}</option>)}
        </select>
        <select aria-label="Rôle responsable" value={f.role} onChange={(e) => maj({ role: e.target.value })} className={sel}>
          <option value="">Tous les rôles</option>
          {q.data?.roles.map((r) => <option key={r.valeur} value={r.valeur}>{r.libelle}</option>)}
        </select>
        <select aria-label="Tri" value={f.tri} onChange={(e) => maj({ tri: e.target.value })} className={sel}>
          <option value="montant">FCFA en jeu</option><option value="echeance">Échéance</option><option value="recent">Plus récents</option>
        </select>
        <label className="inline-flex items-center gap-1.5 text-sm text-slate-700">
          <input type="checkbox" checked={f.mes_tickets} onChange={(e) => maj({ mes_tickets: e.target.checked })} />Mes tickets
        </label>
      </div>
      {q.isError ? <p className="py-6 text-center text-rose-700">Impossible de charger les tickets.</p>
        : !q.data ? <p className="flex items-center justify-center gap-2 py-6 text-slate-500"><Loader2 className="animate-spin" size={16} />Chargement…</p>
        : <>
            <TableTickets lignes={q.data.results} onOuvrir={onOuvrir} vide="Aucun ticket ne correspond à ces filtres." />
            <div className="mt-3 flex items-center justify-between text-sm text-slate-600">
              <span>{nf0.format(q.data.count)} tickets{q.isFetching && " · mise à jour…"}</span>
              <div className="flex items-center gap-2">
                <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-lg border px-3 py-1 disabled:opacity-40">Précédent</button>
                <span>Page {q.data.page} / {q.data.pages}</span>
                <button type="button" disabled={page >= q.data.pages} onClick={() => setPage(page + 1)} className="rounded-lg border px-3 py-1 disabled:opacity-40">Suivant</button>
              </div>
            </div>
          </>}
    </section>
  );
}

// ── Page ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export default function PilotageEscoPage() {
  const focus = useFocus();
  const q = useQuery({ queryKey: ["esco", "accueil"], queryFn: fetchAccueil, refetchInterval: 5 * 60_000 });
  const [ouvert, setOuvert] = useState<number | null>(null);
  const d = q.data;

  return (
    <div className="mx-auto max-w-[1600px] space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900" style={{ fontFamily: "Outfit, sans-serif" }}>
            <Gauge className="text-[#003c71]" /> Pilotage ESCO
            {focus !== "TOUT" && <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-semibold text-white">focus {focus === "GRID" ? "GRID" : "Fuel"}</span>}
          </h1>
          <p className="text-sm text-slate-500">MVP0 : chiffres déjà calculés par la plateforme, sans nouveau calcul. « non disponible » = pas encore de source.</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <BasculeFocus />
          {d && <span className="text-xs text-slate-400">Mis à jour le {new Date(d.genere_le).toLocaleString("fr-FR")}</span>}
        </div>
      </header>

      {q.isError && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-800">
          <AlertTriangle size={18} /> Impossible de charger le pilotage. Réessayez dans un instant.
        </div>
      )}
      {q.isLoading && <p className="flex items-center gap-2 text-slate-500"><Loader2 className="animate-spin" size={16} />Chargement du pilotage…</p>}

      {d && (
        <>
          <Fraicheur sources={d.fraicheur.sources.filter((s) => focus === "TOUT"
            || (focus === "FUEL" ? s.cle.startsWith("fuel_") || s.cle === "closing_carburant"
              : !s.cle.startsWith("fuel_") && s.cle !== "closing_carburant"))} />
          <Cartes d={d} focus={focus} />

          {focus === "FUEL" ? (
            <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-sm text-slate-600">
              <b className="text-slate-800">Tickets carburant :</b> le moteur de tickets démarre en MVP0 sur deux sources GRID
              (marge négative et certification). Les anomalies carburant (bilan, commandes, validation conso) le rejoindront en MVP1.
            </section>
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_340px]">
              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <h2 className="text-base font-semibold text-slate-900">Argent en jeu — actions prioritaires</h2>
                <p className="mb-2 text-xs text-slate-500">{d.en_jeu.note}</p>
                <TableTickets lignes={d.actions} onOuvrir={setOuvert} vide="Aucun ticket ouvert. Les tickets sont créés chaque nuit après le recalcul de la marge." />
              </section>
              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <h2 className="mb-3 text-base font-semibold text-slate-900">Leviers identifiés</h2>
                <ul className="space-y-3">
                  {d.leviers.map((l) => (
                    <li key={l.cle}>
                      <Link to={l.lien ?? "#"} className="block rounded-xl border border-slate-100 p-3 hover:border-slate-300">
                        <div className="text-sm font-semibold text-slate-800">{l.libelle}</div>
                        {l.disponible ? (
                          <div className="text-sm text-slate-600"><b className="text-lg text-slate-900">{fcfa(l.montant)} F</b>
                            {l.nb_sites != null && <> · {nf0.format(l.nb_sites)} sites</>}<div className="text-xs text-slate-500">{l.unite}</div></div>
                        ) : <div className="text-sm text-slate-400">non disponible<div className="text-xs">{l.raison}</div></div>}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          )}
          {focus !== "FUEL" && <TousLesTickets onOuvrir={setOuvert} />}
        </>
      )}
      <TicketDialog id={ouvert} onClose={() => setOuvert(null)} />
    </div>
  );
}
