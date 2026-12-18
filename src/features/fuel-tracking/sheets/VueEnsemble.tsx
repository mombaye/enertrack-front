// Vue Analyste — onglet « Vue d'ensemble » (refonte Suivis Consommations, spec v1.0 § 7.1 a ; décision du 17/12/2026 :
// structure et libellés de la maquette, style de l'application). Toutes les valeurs viennent de l'API (bloc vue_ensemble),
// calculées sur les mêmes lignes que le tableau ; null = n.d., jamais 0.
import type { VueEnsembleData, VueIndicateur } from "@/services/fuelTracking";
import { FT } from "../theme";

const nf = (v: number | null | undefined, unite = "L") => (v === null || v === undefined ? "n.d."
  : unite === "%" ? `${Math.round(v).toLocaleString("fr-FR")} %` : `${Math.round(v).toLocaleString("fr-FR")}${unite ? ` ${unite}` : ""}`);
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const moisLib = (m: string) => { const [y, n] = m.split("-").map(Number); return `${MOIS[n - 1]} ${y}`; };
const card = { border: FT.borderCrisp, background: FT.card, borderRadius: 14, boxShadow: FT.shadow, padding: "10px 14px" } as const;
const ETAT: Record<string, { color: string; bg: string; lib: string }> = {
  fait: { color: FT.green, bg: FT.greenL, lib: "fait" }, en_cours: { color: FT.blue, bg: FT.blueL, lib: "en cours" },
  a_venir: { color: FT.textSub, bg: "#F1F3F7", lib: "à venir" },
};

function MiniHisto({ h, unite }: { h: VueIndicateur["historique"]; unite: string }) {
  const vals = h.map((x) => (x.valeur == null ? null : Math.abs(x.valeur)));
  const max = Math.max(1, ...vals.map((v) => v ?? 0));
  return (
    <div aria-hidden style={{ display: "flex", alignItems: "flex-end", gap: 3, height: 26, marginTop: 6 }}>
      {h.map((x, i) => (
        <div key={x.mois} title={`${moisLib(x.mois)} : ${nf(x.valeur, unite)}`}
          style={{ flex: 1, height: x.valeur == null ? 24 : Math.max(3, (24 * (vals[i] ?? 0)) / max), borderRadius: 3,
            background: x.valeur == null ? "transparent" : i === h.length - 1 ? FT.blue : "#B8C7E6",
            border: x.valeur == null ? `1px dashed ${FT.border}` : "none" }} />
      ))}
    </div>
  );
}

function Indicateur({ i, onVole }: { i: VueIndicateur; onVole?: () => void }) {
  const sub: string[] = [];
  if (i.sites != null) sub.push(`${i.sites.toLocaleString("fr-FR")} sites`);
  if (i.ecart_mois_precedent != null) sub.push(`${i.ecart_mois_precedent > 0 ? "▲" : "▼"} ${nf(Math.abs(i.ecart_mois_precedent))} vs mois précédent`);
  if (i.ecart_l != null) sub.push(`écart ${nf(i.ecart_l)}`);
  if (i.precedent != null) sub.push(`mois précédent : ${nf(i.precedent)}`);
  return (
    <div style={{ ...card, padding: "10px 12px", minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span style={{ fontSize: 11.5, fontWeight: 700, color: FT.textMid }}>{i.libelle}</span>
        <span title={i.definition} aria-label={`Définition : ${i.definition}`} tabIndex={0}
          style={{ fontSize: 10, fontWeight: 800, color: FT.textSub, border: `1px solid ${FT.border}`, borderRadius: 999, width: 15, height: 15,
            display: "inline-grid", placeItems: "center", cursor: "help" }}>i</span>
      </div>
      <div style={{ fontSize: 21, fontWeight: 800, color: i.valeur == null ? FT.textSub : FT.navy, fontVariantNumeric: "tabular-nums", marginTop: 2 }}>{nf(i.valeur, i.unite)}</div>
      <div style={{ fontSize: 11, color: FT.textSub, minHeight: 15 }}>{sub.join(" · ")}</div>
      <MiniHisto h={i.historique} unite={i.unite} />
      {onVole && i.cle === "vol_probable_l" && (
        <button type="button" onClick={onVole} style={{ marginTop: 4, fontSize: 11.5, fontWeight: 800, color: FT.blue, background: "none", border: "none", padding: 0, cursor: "pointer" }}>
          voir {i.sites != null ? `les ${i.sites.toLocaleString("fr-FR")} ` : "les "}sites ›
        </button>
      )}
    </div>
  );
}

export function VueEnsemble({ data, onDrill }: { data: VueEnsembleData | null | undefined; onDrill?: (cle: "cert" | "ecart" | "neg" | "ncalc" | "vole") => void }) {
  if (!data) return <div role="status" style={{ ...card, fontSize: 12.5, color: FT.textSub }}>Vue d'ensemble en cours de calcul…</div>;
  const c = data.certification;
  const pct = c.pct_certifies ?? 0;
  const maxBilan = Math.max(1, ...data.bilan.lignes.filter((l) => !l.controle).map((l) => Math.abs(l.valeur ?? 0)));
  const tuile = (lib: string, n: number, detail: string, color: string, cle: "cert" | "ecart" | "neg" | "ncalc") => (
    <button type="button" onClick={onDrill ? () => onDrill(cle) : undefined} title="Sites qui composent le chiffre"
      style={{ textAlign: "left", border: `1px solid ${FT.border}`, borderLeft: `4px solid ${color}`, borderRadius: 10, padding: "8px 10px", background: FT.card, cursor: onDrill ? "pointer" : "default" }}>
      <div style={{ fontSize: 12, fontWeight: 800, color }}>{lib}</div>
      <div style={{ fontSize: 22, fontWeight: 800, color: FT.text, fontVariantNumeric: "tabular-nums" }}>{n.toLocaleString("fr-FR")}</div>
      <div style={{ fontSize: 11, color: FT.textSub }}>{detail}</div>
    </button>
  );
  return (
    <div style={{ display: "grid", gap: 14 }}>
      {/* Bandeau de clôture */}
      <section aria-label={`Clôture de ${moisLib(data.mois)}`} style={card}>
        <div style={{ fontSize: 13, fontWeight: 800, color: FT.text, marginBottom: 8 }}>Clôture de {moisLib(data.mois)}</div>
        <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 8 }}>
          {data.cloture.map((e, n) => {
            const s = ETAT[e.etat] ?? ETAT.a_venir;
            return (
              <li key={e.cle} style={{ border: `1px solid ${FT.border}`, borderRadius: 10, padding: "7px 10px", background: s.bg }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                  <span style={{ fontSize: 12, fontWeight: 800, color: FT.text }}>{n + 1}. {e.libelle}</span>
                  <span style={{ fontSize: 10.5, fontWeight: 800, color: s.color, textTransform: "uppercase" }}>{s.lib}</span>
                </div>
                <div style={{ fontSize: 11.5, color: FT.textMid }}>{e.detail}</div>
              </li>
            );
          })}
        </ol>
      </section>

      {/* 6 indicateurs */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 10 }}>
        {data.indicateurs.map((i) => <Indicateur key={i.cle} i={i} onVole={onDrill ? () => onDrill("vole") : undefined} />)}
      </div>
      <div style={{ fontSize: 11, color: FT.textSub, marginTop: -8 }}>
        Mini-historiques sur 6 mois : barres pleines = mois déjà calculés, pointillés = mois pas encore calculés (n.d.).
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 14, alignItems: "start" }}>
        {/* Certification */}
        <section aria-label={`Certification des ${c.sites} sites`} style={card}>
          <div style={{ fontSize: 13, fontWeight: 800, color: FT.text }}>Certification des {c.sites.toLocaleString("fr-FR")} sites</div>
          <div style={{ fontSize: 11, color: FT.textSub, marginBottom: 8 }}>{c.regle}</div>
          <div style={{ display: "grid", gridTemplateColumns: "96px 1fr", gap: 12, alignItems: "center" }}>
            <div role="img" aria-label={`${pct} % certifiés`}
              style={{ width: 96, height: 96, borderRadius: "50%", display: "grid", placeItems: "center",
                background: `conic-gradient(${FT.green} ${pct * 3.6}deg, #E6EAF2 0deg)` }}>
              <div style={{ width: 70, height: 70, borderRadius: "50%", background: FT.card, display: "grid", placeItems: "center", textAlign: "center" }}>
                <div><div style={{ fontSize: 18, fontWeight: 800, color: FT.text }}>{c.pct_certifies == null ? "n.d." : `${pct} %`}</div>
                  <div style={{ fontSize: 10, color: FT.textSub }}>certifiés</div></div>
              </div>
            </div>
            <div style={{ display: "grid", gap: 6 }}>
              {tuile("✓ Certifiés automatiquement", c.certifies, "règle 1 · avant garde-fou petits sites", FT.green, "cert")}
              {tuile("✕ Non certifiés", c.non_certifies.total, `${c.non_certifies.ecart} écart hors seuil · ${c.non_certifies.variation_negative} variation négative`, FT.red, "ecart")}
              {c.non_certifies.variation_negative > 0 && tuile("✕ dont variation négative", c.non_certifies.variation_negative, "livraison absente d'ENOC ou relevé faux", FT.orange, "neg")}
              {tuile("○ Non calculables", c.non_calculables.total, `${c.non_calculables.sans_theorique} sans théorique · ${c.non_calculables.sans_variation} sans variation`, FT.textSub, "ncalc")}
            </div>
          </div>
          <div style={{ fontSize: 11.5, color: FT.textSub, marginTop: 6 }}>
            dont certifiés manuellement (avec justification) : {c.certifies_manuellement ?? "n.d. — certification manuelle à venir"}
          </div>
        </section>

        {/* Bilan matière */}
        <section aria-label="Bilan matière de la période" style={card}>
          <div style={{ fontSize: 13, fontWeight: 800, color: FT.text }}>Bilan matière de la période</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "6px 0 8px" }}>
            {[["sites facturés", nf(data.bilan.sites_factures, "")], ["sites avec GE", nf(data.bilan.sites_ge, "")],
              ["conso moyenne par site", data.bilan.conso_moyenne_jour_l == null ? "n.d." : `${data.bilan.conso_moyenne_jour_l.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} L/j`]]
              .map(([lib, v]) => (
                <span key={lib} style={{ fontSize: 11.5, padding: "3px 9px", borderRadius: 999, background: FT.blueL, color: FT.navy }}><b>{v}</b> {lib}</span>
              ))}
          </div>
          <table style={{ borderCollapse: "collapse", width: "100%" }}>
            <tbody>
              {data.bilan.lignes.map((l) => (
                <tr key={l.cle} style={{ borderTop: l.total || l.controle ? `1px solid ${FT.border}` : undefined }}>
                  <td style={{ padding: "3px 4px", fontSize: 12, color: FT.text, fontWeight: l.total ? 800 : 500, whiteSpace: "nowrap" }}>
                    <span style={{ display: "inline-block", width: 14, color: FT.textSub }}>{l.signe}</span>{l.libelle}
                  </td>
                  <td style={{ padding: "3px 4px", width: "38%" }}>
                    {!l.controle && l.valeur != null && (
                      <div style={{ height: 8, borderRadius: 4, background: l.total ? FT.navy : l.signe === "−" ? "#F4B6B6" : "#B8C7E6",
                        width: `${(100 * Math.abs(l.valeur)) / maxBilan}%` }} />
                    )}
                  </td>
                  <td style={{ padding: "3px 4px", fontSize: 12, textAlign: "right", fontWeight: 800, fontVariantNumeric: "tabular-nums",
                    color: l.valeur == null ? FT.textSub : l.controle && Math.abs(l.valeur) >= 0.5 ? FT.red : FT.text }}>{nf(l.valeur)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ fontSize: 11, color: FT.textSub, marginTop: 6 }}>{data.bilan.note}</div>
        </section>

        {/* Qualité des données */}
        <section aria-label="Qualité des données" style={card}>
          <div style={{ fontSize: 13, fontWeight: 800, color: FT.text, marginBottom: 6 }}>Qualité des données</div>
          {data.qualite.map((x) => (
            <div key={x.libelle} style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 8, padding: "4px 0", borderBottom: `1px solid ${FT.border}` }}>
              <div>
                <div style={{ fontSize: 12, color: FT.text }}>{x.libelle}</div>
                {x.pct != null && <div style={{ height: 6, borderRadius: 3, background: "#E6EAF2", marginTop: 3 }}>
                  <div style={{ height: 6, borderRadius: 3, width: `${x.pct}%`, background: x.pct >= 80 ? FT.green : x.pct >= 50 ? FT.orange : FT.red }} />
                </div>}
              </div>
              <div style={{ fontSize: 12, fontWeight: 800, color: x.drill ? FT.red : FT.text, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                {x.pct != null ? `${x.sites} / ${x.total} · ${x.pct} %` : `${x.sites} sites`}
              </div>
            </div>
          ))}
          {data.sites_boostes.sites > 0 && <div style={{ fontSize: 11, color: FT.textSub, marginTop: 6 }}>{data.sites_boostes.sites} site(s) sans GE fixe boosté(s) : {data.sites_boostes.note.split(" : ")[1]}</div>}
        </section>
      </div>
    </div>
  );
}
