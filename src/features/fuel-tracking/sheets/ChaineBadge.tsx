// src/features/fuel-tracking/sheets/ChaineBadge.tsx
// Addendum v1.2.1 § 15.5 : chaque chiffre de stock ou de conso porte le nom de sa chaîne (terrain ou comptable).
import { FT } from "../theme";

export type Chaine = "terrain" | "comptable" | "ecran" | "analyse";

const TEXTE: Record<"terrain" | "comptable" | "analyse", [string, string, string, string]> = {
  comptable: ["Comptable", "Chaîne comptable : stock au 1er et au dernier jour du mois civil, même chiffre que l'export Finance", FT.blue, FT.blueL],
  terrain: ["Terrain", "Chaîne terrain : stocks aux dates des relevés réels (certification)", FT.green, FT.greenL],
  analyse: ["Analyse", "Bilan d'analyse sur une période intermédiaire : sans certification, jamais envoyé à la Finance", FT.orange, FT.orangeL],
};

export function ChaineBadge({ chaine }: { chaine?: Chaine | null }) {
  if (chaine !== "terrain" && chaine !== "comptable" && chaine !== "analyse") return null;
  const [l, t, c, bg] = TEXTE[chaine];
  return (
    <span title={t} style={{ display: "inline-block", fontSize: 10, fontWeight: 800, letterSpacing: ".03em", textTransform: "uppercase", color: c,
      background: bg, borderRadius: 999, padding: "1px 7px", marginLeft: 6, verticalAlign: "middle", whiteSpace: "nowrap" }}>{l}</span>
  );
}
