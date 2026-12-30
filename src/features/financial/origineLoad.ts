// D'où vient le load d'un site quand celui du mois n'est pas encore importé (serveur : financial/services/loads.py).
import { nomMois } from "@/features/estimation/mois";

export type OrigineLoad = "MOIS" | "REFERENTIEL" | "MESURE" | "DERNIER_CONNU" | "FACTURE";

const court = (m: string) => `${nomMois(Number(m.slice(5, 7)))} ${m.slice(0, 4)}`;
export const loadProvisoire = (o?: string | null) => o === "MESURE" || o === "DERNIER_CONNU" || o === "FACTURE";

/** Mention courte sous le load ou la cible ; null si le load est confirmé. */
export function mentionLoad(origine?: string | null, mois?: string | null): string | null {
  if (origine === "MESURE") return "load mesuré";
  if (origine === "DERNIER_CONNU") return mois ? `load : ${court(mois)}` : "dernier load connu";
  return origine === "FACTURE" ? "puissance facturée" : null;
}

/** Explication complète ; undefined si le load est confirmé. */
export function phraseLoad(origine?: string | null, mois?: string | null): string | undefined {
  if (!loadProvisoire(origine)) return undefined;
  const regle = origine === "MESURE" ? "le load mesuré sur le site pendant le mois (données du Fuel), arrondi aux 500 W au-dessus, faute de load importé sur 12 mois"
    : origine === "DERNIER_CONNU" ? `le dernier load importé${mois ? ` (${court(mois)})` : ""}` : `la puissance de la facture Aktivco${mois ? ` (${court(mois)})` : ""}, faute de load importé ou mesuré`;
  return `Le load de ce mois n'est pas encore importé : le calcul utilise ${regle}. La valeur sera mise à jour avec le load du mois.`;
}
