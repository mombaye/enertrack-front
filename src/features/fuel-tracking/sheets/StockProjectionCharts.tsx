// src/features/fuel-tracking/sheets/StockProjectionCharts.tsx
// Courbes d'évolution de « Stocks projetés » : graphe ligne/barres avec survol, évolution d'une portée (parc, région)
// et fiche d'un site (41 jours passés + 30 jours projetés). SVG simple, sans dépendance.

import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { getStockProjectionSite, type ProjectionEvolution } from "@/services/fuelTracking";
import { ErrorState, Modal, Skeleton } from "../ui";
import { FT } from "../theme";
import { Explicable } from "./StockProjectionAide";

const n0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const n1 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
const dm = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
const dmy = (s: string | null | undefined) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : null);

export type Serie = { nom: string; couleur: string; valeurs: (number | null)[]; type: "ligne" | "barre"; axe?: "g" | "d"; unite?: string; pointille?: boolean };

/** Graphe ligne + barres, deux axes, info-bulle au survol, repère optionnel (jour cliqué) et ligne de seuil. */
export function Courbes({ titre, labels, series, repere, seuil, hauteur = 210 }: {
  titre?: ReactNode; labels: string[]; series: Serie[]; repere?: number; seuil?: { valeur: number; libelle: string }; hauteur?: number;
}) {
  const [survol, setSurvol] = useState<number | null>(null);
  const W = 760, H = hauteur, PG = 52, PD = 46, PH = 10, PB = 24;
  const n = Math.max(1, labels.length);
  const bande = (W - PG - PD) / n;
  const x = (i: number) => PG + bande * (i + 0.5);
  const maxAxe = (axe: "g" | "d") => {
    const v = series.filter((s) => (s.axe ?? "g") === axe).flatMap((s) => s.valeurs).filter((v): v is number => v !== null);
    const extra = axe === "g" && seuil ? [seuil.valeur] : [];
    return Math.max(1, ...v, ...extra) * 1.08;
  };
  const mg = maxAxe("g"), md = maxAxe("d");
  const y = (v: number, axe: "g" | "d" = "g") => PH + (H - PH - PB) * (1 - v / (axe === "g" ? mg : md));
  const barres = series.filter((s) => s.type === "barre");
  const lb = (bande * 0.72) / Math.max(1, barres.length);
  const aDroite = series.some((s) => s.axe === "d");
  const pas = Math.max(1, Math.ceil(n / 10));
  return (
    <div style={{ position: "relative" }}>
      {titre && <div style={{ fontSize: 12, fontWeight: 800, color: FT.navy, marginBottom: 6 }}>{titre}</div>}
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={typeof titre === "string" ? titre : "courbe"} style={{ display: "block" }}
           onMouseLeave={() => setSurvol(null)}>
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <line x1={PG} x2={W - PD} y1={PH + (H - PH - PB) * t} y2={PH + (H - PH - PB) * t} stroke={FT.border} strokeWidth={1} />
            <text x={PG - 6} y={PH + (H - PH - PB) * t + 4} fontSize={10} textAnchor="end" fill={FT.textSub}>{n0.format(mg * (1 - t))}</text>
            {aDroite && <text x={W - PD + 6} y={PH + (H - PH - PB) * t + 4} fontSize={10} fill={FT.textSub}>{n1.format(md * (1 - t))}</text>}
          </g>
        ))}
        {repere !== undefined && repere >= 0 && <rect x={PG + bande * repere} y={PH} width={bande} height={H - PH - PB} fill={FT.navy} opacity={0.1} />}
        {survol !== null && <rect x={PG + bande * survol} y={PH} width={bande} height={H - PH - PB} fill={FT.slate} opacity={0.08} />}
        {barres.map((s, bi) => s.valeurs.map((v, i) => v === null || v === 0 ? null : (
          <rect key={`${s.nom}${i}`} x={PG + bande * i + bande * 0.14 + bi * lb} width={Math.max(1, lb - 1)} y={y(Math.max(0, v), s.axe)}
                height={Math.max(0, H - PB - y(Math.max(0, v), s.axe))} fill={s.couleur} rx={1.5} />
        )))}
        {seuil && <g>
          <line x1={PG} x2={W - PD} y1={y(seuil.valeur)} y2={y(seuil.valeur)} stroke={FT.red} strokeDasharray="5 4" strokeWidth={1.5} />
          <text x={W - PD - 4} y={y(seuil.valeur) - 4} fontSize={10.5} textAnchor="end" fill={FT.red}>{seuil.libelle}</text>
        </g>}
        {series.filter((s) => s.type === "ligne").map((s) => {
          const segs: string[][] = [[]];
          s.valeurs.forEach((v, i) => { if (v === null) segs.push([]); else segs[segs.length - 1].push(`${x(i)},${y(v, s.axe)}`); });
          return (
            <g key={s.nom}>
              {segs.filter((g) => g.length).map((g, k) => <polyline key={k} points={g.join(" ")} fill="none" stroke={s.couleur} strokeWidth={2.2} strokeDasharray={s.pointille ? "6 4" : undefined} />)}
              {s.valeurs.map((v, i) => v === null ? null : <circle key={i} cx={x(i)} cy={y(v, s.axe)} r={survol === i ? 4 : 2} fill={s.couleur} />)}
            </g>
          );
        })}
        {labels.map((l, i) => (i % pas === 0 || i === n - 1) && (
          <text key={l + i} x={x(i)} y={H - 7} fontSize={10} textAnchor="middle" fill={FT.textSub}>{dm(l)}</text>
        ))}
        {labels.map((_, i) => <rect key={`h${i}`} x={PG + bande * i} y={PH} width={bande} height={H - PH - PB} fill="transparent" onMouseEnter={() => setSurvol(i)} />)}
      </svg>
      {survol !== null && (
        <div style={{ position: "absolute", top: 18, left: `${Math.min(70, Math.max(2, ((PG + bande * survol) / W) * 100 + 2))}%`, background: FT.card, border: `1px solid ${FT.border}`,
                      borderRadius: 8, boxShadow: FT.shadow, padding: "8px 10px", fontSize: 12, pointerEvents: "none", zIndex: 2, minWidth: 170 }}>
          <div style={{ fontWeight: 800, marginBottom: 4 }}>{dmy(labels[survol])}</div>
          {series.map((s) => (
            <div key={s.nom} style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
              <span><i style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, background: s.couleur, marginRight: 5 }} />{s.nom}</span>
              <b>{s.valeurs[survol] === null ? "n.d." : `${(s.unite === "h" ? n1 : n0).format(s.valeurs[survol]!)}${s.unite ? ` ${s.unite}` : ""}`}</b>
            </div>
          ))}
        </div>
      )}
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 11.5, color: FT.textMid, marginTop: 4 }}>
        {series.map((s) => (
          <span key={s.nom}><i style={{ display: "inline-block", width: s.type === "ligne" ? 14 : 10, height: s.type === "ligne" ? 3 : 10, background: s.couleur, borderRadius: 2, verticalAlign: "middle", marginRight: 5 }} />
            {s.nom}{s.axe === "d" ? " (axe de droite)" : ""}</span>
        ))}
      </div>
    </div>
  );
}

/** Évolution d'une portée cliquée (parc ou région) : 41 jours passés et 30 jours projetés, avec le jour cliqué repéré. */
export function Evolution({ e, jour, portee }: { e: ProjectionEvolution; jour?: string; portee: string }) {
  const h = e.historique, p = e.projection;
  const ih = jour ? h.findIndex((x) => x.date === jour) : -1;
  const ip = jour ? p.findIndex((x) => x.date === jour) : -1;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(420px, 1fr))", gap: 16, marginBottom: 14 }}>
      <div style={{ border: `1px solid ${FT.border}`, borderRadius: 10, padding: 12 }}>
        <Courbes titre={`Évolution des 41 derniers jours — ${portee}`} labels={h.map((x) => x.date)} repere={ih}
                 series={[
                   { nom: "Conso", couleur: FT.blue, type: "barre", valeurs: h.map((x) => x.conso_l), unite: "L" },
                   { nom: "Livraisons", couleur: FT.green, type: "barre", valeurs: h.map((x) => x.eydon_l + x.total_l), unite: "L" },
                   { nom: "Stock calculé", couleur: FT.navy, type: "ligne", axe: "d", valeurs: h.map((x) => x.stock_l), unite: "L" },
                 ]} />
      </div>
      <div style={{ border: `1px solid ${FT.border}`, borderRadius: 10, padding: 12 }}>
        <Courbes titre={`Projection sur 30 jours sans livraison — ${portee}`} labels={p.map((x) => x.date)} repere={ip}
                 series={[
                   { nom: "Stock projeté", couleur: FT.blue, type: "ligne", valeurs: p.map((x) => x.stock_l), unite: "L" },
                   { nom: "Sites sous le seuil", couleur: FT.orange, type: "barre", axe: "d", valeurs: p.map((x) => x.sous_seuil) },
                   { nom: "Sites à sec", couleur: FT.red, type: "barre", axe: "d", valeurs: p.map((x) => x.a_sec) },
                 ]} />
      </div>
    </div>
  );
}

// ─── Fiche site ─────────────────────────────────────────────────────────────

function Champ({ label, valeur, aide }: { label: string; valeur: ReactNode; aide?: string }) {
  return (
    <div style={{ background: FT.slateL, borderRadius: 10, padding: "8px 12px" }}>
      <div style={{ fontSize: 10.5, fontWeight: 800, color: FT.textSub, letterSpacing: ".03em" }}><Explicable label={aide ?? label} valeur={valeur}>{label.toUpperCase()}</Explicable></div>
      <div style={{ fontSize: 15, fontWeight: 800, color: FT.text, marginTop: 2 }}>{valeur}</div>
    </div>
  );
}

const nd = <span style={{ color: FT.textSub }}>n.d.</span>;
const L = (v: number | null | undefined) => (v === null || v === undefined ? nd : `${n0.format(v)} L`);

export function FicheSite({ siteId, onClose }: { siteId: string; onClose: () => void }) {
  const q = useQuery({ queryKey: ["stock-projection-site", siteId], queryFn: () => getStockProjectionSite(siteId) });
  const f = q.data;
  return (
    <Modal title={f ? `${f.site_id} · ${f.site_name ?? ""} — ${f.region ?? "Sans région"}` : siteId} onClose={onClose} maxWidth={1100}>
      {q.isError ? <ErrorState title="Site introuvable" subtitle="Ce site n'est pas dans la projection." /> : !f ? <Skeleton h={420} /> : (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ fontSize: 12, color: FT.textSub }}>Cliquer sur un intitulé pour son explication · données au {dmy(f.date_donnees)}</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8 }}>
            <Champ label="Stock" valeur={L(f.stock_l)} />
            <Champ label="Seuil" valeur={L(f.seuil_l)} />
            <Champ label="Conso journalière" aide="conso journalière" valeur={f.conso_retenue_l_j === null ? nd : `${n1.format(f.conso_retenue_l_j)} L/j`} />
            <Champ label="Autonomie" valeur={f.autonomie_j === null ? nd : `${n1.format(f.autonomie_j)} j`} />
            <Champ label="Date limite" valeur={f.date_limite_commande ? (f.date_limite_commande < f.date_donnees ? <span style={{ color: FT.red }}>dépassée</span> : dmy(f.date_limite_commande)) : nd} />
            <Champ label="Rupture" valeur={(f.stock_l ?? 1) <= 0 ? <span style={{ color: FT.red }}>à sec</span> : f.date_rupture ? dmy(f.date_rupture) : "> 1 an"} />
            <Champ label="À commander" valeur={L(f.quantite_a_commander_l)} />
            <Champ label="Priorité" valeur={f.priorite ?? nd} />
            <Champ label="Mesure" valeur={f.mesure ?? nd} />
            <Champ label="Cuve" valeur={L(f.capacite_l)} />
            <Champ label="CPH" valeur={f.cph_l_h === null ? nd : `${n1.format(f.cph_l_h)} L/h`} />
            <Champ label="Rh retenu" aide="rh" valeur={f.rh_7j === null ? nd : `${n1.format(f.rh_7j)} h/j`} />
            <Champ label="Statut GE" valeur={f.statut_ge ?? nd} />
            <Champ label="Stock de départ" valeur={f.ancre_date && f.ancre_stock_l !== null ? `${n0.format(f.ancre_stock_l)} L le ${dmy(f.ancre_date)}` : nd} />
          </div>
          <div style={{ border: `1px solid ${FT.border}`, borderRadius: 10, padding: 12 }}>
            <Courbes titre="41 derniers jours : stock, consommation et livraisons" labels={f.historique.map((x) => x.date)} hauteur={230}
                     series={[
                       { nom: "Stock fin de journée", couleur: FT.navy, type: "ligne", valeurs: f.historique.map((x) => x.stock_l), unite: "L" },
                       { nom: "Conso", couleur: FT.blue, type: "barre", valeurs: f.historique.map((x) => x.conso_l), unite: "L" },
                       { nom: "Livré EYDON", couleur: FT.green, type: "barre", valeurs: f.historique.map((x) => x.eydon_l), unite: "L" },
                       { nom: "Livré TOTAL", couleur: FT.cyan, type: "barre", valeurs: f.historique.map((x) => x.total_l), unite: "L" },
                       { nom: "Rh", couleur: FT.orange, type: "ligne", axe: "d", valeurs: f.historique.map((x) => x.rh), unite: "h", pointille: true },
                     ]}
                     seuil={f.seuil_l ? { valeur: f.seuil_l, libelle: `seuil ${n0.format(f.seuil_l)} L` } : undefined} />
          </div>
          <div style={{ border: `1px solid ${FT.border}`, borderRadius: 10, padding: 12 }}>
            {f.stock_l === null ? (
              <div style={{ fontSize: 13, color: FT.textMid }}>Pas de projection : aucun relevé de stock pour ce site (stock inconnu). Renseigner un relevé dans « Relevés de stock ».</div>
            ) : (
              <Courbes titre="30 prochains jours sans livraison : stock projeté" labels={f.projection.map((x) => x.date)} hauteur={200}
                       series={[{ nom: "Stock projeté", couleur: FT.blue, type: "ligne", valeurs: f.projection.map((x) => x.stock_l), unite: "L" }]}
                       seuil={f.seuil_l ? { valeur: f.seuil_l, libelle: `seuil ${n0.format(f.seuil_l)} L` } : undefined} />
            )}
          </div>
          {f.historique.some((x) => x.eydon_l || x.total_l || x.ponction_l || (x.ecart_l ?? 0) < -50) && (
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: FT.navy, marginBottom: 6 }}>MOUVEMENTS DE LA FENÊTRE</div>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                <thead><tr>{["Date", "Livré EYDON [L]", "Livré TOTAL [L]", "Ponction [L]", "Conso [L]", "Stock fin de journée [L]", "Écart fuel/vols [L]"].map((h) => (
                  <th key={h} scope="col" style={{ textAlign: "center", padding: "6px 8px", background: FT.slateL, fontSize: 10.5 }}><Explicable label={h} /></th>
                ))}</tr></thead>
                <tbody>
                  {f.historique.filter((x) => x.eydon_l || x.total_l || x.ponction_l || (x.ecart_l ?? 0) < -50).reverse().map((x) => (
                    <tr key={x.date}>
                      <td style={{ padding: "6px 8px", textAlign: "center", borderBottom: `1px solid ${FT.border}` }}>{dmy(x.date)}</td>
                      <td style={{ padding: "6px 8px", textAlign: "center", borderBottom: `1px solid ${FT.border}`, color: x.eydon_l ? FT.green : FT.textSub }}>{n0.format(x.eydon_l)}</td>
                      <td style={{ padding: "6px 8px", textAlign: "center", borderBottom: `1px solid ${FT.border}`, color: x.total_l ? FT.green : FT.textSub }}>{n0.format(x.total_l)}</td>
                      <td style={{ padding: "6px 8px", textAlign: "center", borderBottom: `1px solid ${FT.border}` }}>{n0.format(x.ponction_l)}</td>
                      <td style={{ padding: "6px 8px", textAlign: "center", borderBottom: `1px solid ${FT.border}` }}>{x.conso_l === null ? "n.d." : n0.format(x.conso_l)}</td>
                      <td style={{ padding: "6px 8px", textAlign: "center", borderBottom: `1px solid ${FT.border}`, fontWeight: 700 }}>{x.stock_l === null ? "n.d." : n0.format(x.stock_l)}</td>
                      <td style={{ padding: "6px 8px", textAlign: "center", borderBottom: `1px solid ${FT.border}`, color: (x.ecart_l ?? 0) < -50 ? FT.red : undefined }}>{x.ecart_l === null ? "·" : n0.format(x.ecart_l)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
