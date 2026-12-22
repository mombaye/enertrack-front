// Exports Excel du module carburant. Le serveur renvoie du CSV (séparateur « ; ») : on le convertit en .xlsx
// dans le navigateur, sans changer l'API. Les nombres restent des nombres dans Excel, les cellules vides restent vides.
import * as XLSX from "xlsx";

type Cellule = string | number | null | undefined;

/** Lit un CSV « ; » (guillemets doublés, retours à la ligne entre guillemets, BOM ignoré). */
export function lireCsv(texte: string, sep = ";"): string[][] {
  const t = texte.replace(/^\uFEFF/, "");
  const lignes: string[][] = [];
  let ligne: string[] = [], champ = "", guill = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (guill) {
      if (c === '"') { if (t[i + 1] === '"') { champ += '"'; i++; } else guill = false; }
      else champ += c;
    } else if (c === '"') guill = true;
    else if (c === sep) { ligne.push(champ); champ = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      ligne.push(champ); lignes.push(ligne); ligne = []; champ = "";
    } else champ += c;
  }
  if (champ !== "" || ligne.length) { ligne.push(champ); lignes.push(ligne); }
  return lignes;
}

/** « 12.5 » ou « -3 » → nombre ; un identifiant à zéros de tête (« 00123 ») reste du texte. */
function valeur(x: string): string | number | null {
  if (x === "") return null;
  if (/^-?(0|[1-9]\d*)(\.\d+)?$/.test(x)) { const n = Number(x); if (Number.isFinite(n) && Math.abs(n) < 1e15) return n; }
  return x;
}

export function telechargerExcel(nom: string, entetes: string[], lignes: Cellule[][], feuille = "Export") {
  const ws = XLSX.utils.aoa_to_sheet([entetes, ...lignes.map((l) => l.map((v) => (v === undefined ? null : v)))]);
  ws["!cols"] = entetes.map((e, k) => ({ wch: Math.min(45, Math.max(10, e.length + 2, ...lignes.slice(0, 200).map((l) => String(l[k] ?? "").length + 1))) }));
  if (entetes.length) ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: lignes.length, c: entetes.length - 1 } }) };
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, feuille.slice(0, 31));
  XLSX.writeFile(wb, nom.replace(/\.(csv|xlsx)$/i, "") + ".xlsx");
}

/** Convertit le CSV reçu du serveur en fichier Excel et le télécharge. Retourne le nom du fichier. */
export async function csvVersExcel(blob: Blob, nom: string, feuille?: string): Promise<string> {
  const [entetes = [], ...lignes] = lireCsv(await blob.text());
  const fichier = nom.replace(/\.csv$/i, "") + ".xlsx";
  telechargerExcel(fichier, entetes, lignes.map((l) => l.map(valeur)), feuille);
  return fichier;
}
