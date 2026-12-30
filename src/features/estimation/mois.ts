// src/features/estimation/mois.ts
export const nomMois = (mois: number) => new Date(2024, mois - 1, 1).toLocaleString("fr-FR", { month: "long" });
/** « de novembre 2026 », « d'octobre 2026 » ; mois écrit AAAA-MM. */
export const deMois = (c: string) => { const m = nomMois(Number(c.slice(5))); return `${/^[aeiouy]/.test(m) ? "d'" : "de "}${m} ${c.slice(0, 4)}`; };
