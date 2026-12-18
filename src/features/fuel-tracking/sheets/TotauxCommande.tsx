// Lot R4 § 4.3 (addendum PO-1) : totaux de la commande Ops, mêmes chiffres sur le Dashboard et l'écran Commandes.
// total du fichier = commandes des sites + lignes sans site (plafond cartes, rattrapage) ; CHECK = 0. Tout vient de l'API.
import { FT } from "../theme";
import type { FuelCommandeTotaux } from "@/services/fuelTracking";

const fmt = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const L = (v: number | null | undefined) => (v == null ? "—" : `${fmt.format(v)} L`);

export function TotauxCommande({ t }: { t: FuelCommandeTotaux | null | undefined }) {
  if (!t) return null;
  const tone = t.statut === "BOUCLE" ? { bg: FT.greenL, txt: "le total boucle" } : t.statut === "NON_BOUCLE" ? { bg: FT.redL, txt: "le total ne boucle pas" } : { bg: FT.cardAlt, txt: "contrôle non calculable" };
  return (
    <div role="note" aria-label="Totaux de la commande" style={{ fontSize: 12.5, color: FT.textMid, padding: "8px 12px", borderRadius: 10, background: tone.bg, border: `1px solid ${FT.border}`, marginBottom: 10 }}>
      <b>Total commande {L(t.total_fichier_l)}</b> = {L(t.sites_l)} sur {fmt.format(t.nb_sites)} sites
      {t.sans_site.map((s) => <span key={s.label}> + {L(s.total_l)} « {s.label} » <i>({s.motif})</i></span>)}
      {" — "}CHECK = {L(t.check_l)} : {tone.txt}.{t.motif ? ` ${t.motif}.` : ""}
      {t.ecart_total_sites_l != null && Math.abs(t.ecart_total_sites_l) > 0.5 && ` Ligne « TOTAL SITES » du fichier : ${L(t.total_sites_fichier_l)}, écart ${L(t.ecart_total_sites_l)} avec la somme des sites.`}
    </div>
  );
}
