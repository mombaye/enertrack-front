// src/features/fuel-tracking/sheets/stockFinal.tsx
// F8 (note de l'Energy Desk du 31/12/2026) : ce que montrent les colonnes regroupées du bloc « Stock final » et les cartes du téléphone.
// Mêmes valeurs que les colonnes détaillées, seulement écrites ensemble ; aucun calcul.
import type { ReactNode } from "react";
import type { CertificationFuelSensor, ConsoRow } from "@/services/fuelTracking";

const GRIS = "#94A0B4", DISCRET = "#5B6577";
const jma = (d: string) => d.slice(0, 10).split("-").reverse().join("/");
const L = (v: number) => `${v.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} L`;
const nd = (motif?: string | null) => <span style={{ color: GRIS }} title={motif ?? undefined}>n.d.</span>;
const dessous = (x: ReactNode, c = DISCRET, cle?: string) => <span key={cle} style={{ display: "block", fontSize: 11, color: c, whiteSpace: "normal", lineHeight: 1.3 }}>{x}</span>;
const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** « Non fiable », jamais « Non certifié » : ce statut est celui du capteur, pas la certification du site. */
export const libelleCapteur = (c: CertificationFuelSensor | null | undefined) => (c?.code === "NON_CERTIFIE" ? "Non fiable" : c?.libelle ?? null);

export function dernierReleveReel(r: ConsoRow) {
  const d = r.dernier_releve;
  if (!d?.date) return nd(d?.motif);
  return <span title={d.ref ? `Référence : ${d.ref}` : undefined}>{jma(d.date)} · <b>{d.quantite_l == null ? "n.d." : L(d.quantite_l)}</b>
    {d.source && dessous(d.source)}{d.mention && dessous(d.mention, "#8A5A00")}</span>;
}

/** Pourquoi la période est ouverte, et ce qu'il reste à faire. Une période fermée ou un site hors bilan n'attend aucun relevé. */
export function pourquoiEtAction(r: ConsoRow): { pourquoi: string | null; action: string | null; urgent: boolean; motif: string | null } {
  const f = r.fin_periode, d = r.dernier_releve, motif = f?.motif ?? d?.motif ?? null;
  if (f?.niveau === "hors") return { pourquoi: "Site boosté par GE mobile, suivi à part", action: null, urgent: false, motif };
  if (f?.niveau === "vert") return { pourquoi: "Période fermée", action: null, urgent: false, motif };
  const action = r.stock?.action && r.stock.action !== "Aucune action" && r.stock.action !== "—" ? r.stock.action : null;
  const texte = d?.date ? d.remarque : f?.etat ?? null;
  return { pourquoi: texte ? majuscule(texte) : null, action, urgent: f?.niveau === "rouge", motif };
}
export function cellulePourquoi(r: ConsoRow) {
  const x = pourquoiEtAction(r);
  if (!x.pourquoi && !x.action) return nd(x.motif);
  return <span title={x.motif ?? undefined} style={{ display: "block", whiteSpace: "normal", lineHeight: 1.3, ...(x.action ? {} : { color: DISCRET }) }}>{x.pourquoi}
    {x.action && <b style={{ display: "block", fontSize: 11, color: x.urgent ? "#A32020" : "#8A4B00" }}>{x.action}</b>}</span>;
}

/** Relevés du site qui ne sont pas le stock retenu : terrain, gardiennage, Fuel Sensor. */
function autres(r: ConsoRow): Array<{ nom: string; texte: string; sous: string | null }> {
  const b = r.stock_final_terrain, d = r.dernier_releve, s = r.stock_final_sources, out: ReturnType<typeof autres> = [];
  const retenu = b?.retenue_l;
  if (b?.terrain_l != null && b.terrain_l !== retenu) out.push({ nom: "Terrain", texte: L(b.terrain_l), sous: null });
  if (b?.gardiennage_l != null && b.gardiennage_l !== retenu) out.push({ nom: "Gardiennage / ENOC", texte: L(b.gardiennage_l), sous: null });
  const niveau = d?.fms_l ?? b?.fms_l;
  if (niveau != null) out.push({ nom: "Fuel Sensor", texte: `${d?.fms_l != null && d.fms_date ? `${jma(d.fms_date)} · ` : ""}${L(niveau)}`,
    sous: [s?.fms_fiabilite_pct != null ? `${s.fms_fiabilite_pct.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %` : null, libelleCapteur(s?.fms_fiabilite?.certification)?.toLowerCase()].filter(Boolean).join(" · ") || null });
  return out;
}
export const autresTexte = (r: ConsoRow) => autres(r).map((x) => `${x.nom} : ${x.texte}`).join(" ; ") || null;
export function autresSources(r: ConsoRow) {
  const x = autres(r);
  return x.length ? <>{x.map((a) => <span key={a.nom} style={{ display: "block" }}>{a.nom} · {a.texte}{a.sous && dessous(a.sous)}</span>)}</>
    : <span style={{ color: GRIS }} title="Ni relevé de terrain, ni gardiennage, ni Fuel Sensor en plus du stock retenu">aucune</span>;
}
