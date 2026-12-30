// src/features/estimation/MethodeCalculTab.tsx
// Onglet « Méthode calcul conso » : le calcul en vigueur, le nouveau, ce qui change, puis la proposition et ses raisons, pour que le
// Grid Manager puisse les relire. Textes et seuils : nouveauCalcul.ts. Tous les nombres viennent du serveur ; absents, ils ne sont pas cités.
import type { CSSProperties, ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchJustesse, fetchNouveauCalcul, type EstimationBatch, type JustesseMois } from "@/features/estimation/api";
import { nf0, pct } from "@/features/estimation/calculTexte";
import { libelleLot } from "@/features/estimation/LotsEstimation";
import { DIFFERENCES, SEUILS, bilanJustesse, calculEnVigueur, nouveauCalcul, type EtapeAlgo } from "@/features/estimation/nouveauCalcul";

const cadre: CSSProperties = { border: "1px solid #e2e8f0", borderRadius: 10, background: "white" };
const th: CSSProperties = { padding: "9px 12px", textAlign: "left", fontSize: 11.5, fontWeight: 700, color: "#475569", background: "#f8fafc", borderBottom: "1px solid #e2e8f0" };
const td: CSSProperties = { padding: "9px 12px", fontSize: 12.5, color: "#334155", borderBottom: "1px solid #f1f5f9", verticalAlign: "top", lineHeight: 1.5 };
const nombre: CSSProperties = { textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" };
const texte: CSSProperties = { margin: 0, fontSize: 13, color: "#334155", lineHeight: 1.55 };
const titre: CSSProperties = { margin: "0 0 8px", fontSize: 15, fontWeight: 700, color: "#0f172a" };
const sites = (n: number) => `${nf0.format(n)} site${n > 1 ? "s" : ""}`;

function Algo({ nom, usage, idee, etapes, compte }: { nom: string; usage: string; idee: string; etapes: EtapeAlgo[]; compte: ((e: EtapeAlgo) => number) | null }) {
  return (
    <section aria-label={nom} style={{ ...cadre, padding: "14px 16px" }}>
      <h3 style={{ ...titre, margin: 0 }}>{nom}</h3>
      <p style={{ margin: "2px 0 8px", fontSize: 12, color: "#64748b" }}>{usage}</p>
      <p style={{ ...texte, margin: "0 0 8px", color: "#0f172a" }}>{idee}</p>
      <ol style={{ margin: 0, padding: 0, listStyle: "none" }}>
        {etapes.map((e, i) => (
          <li key={e.nom} style={{ display: "grid", gridTemplateColumns: "18px 1fr auto", gap: 8, padding: "9px 0", borderTop: "1px solid #f1f5f9", fontSize: 12.5, lineHeight: 1.5 }}>
            <span style={{ color: "#64748b", fontVariantNumeric: "tabular-nums" }}>{i + 1}</span>
            <span><b style={{ color: "#0f172a" }}>{e.nom}</b><span style={{ display: "block", color: "#475569" }}>{e.si}</span><span style={{ display: "block", color: "#0f172a" }}>{e.alors}</span></span>
            {compte && <span style={{ whiteSpace: "nowrap", color: "#64748b", fontVariantNumeric: "tabular-nums" }}>{sites(compte(e))}</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}

function Liste({ nom, lignes }: { nom: string; lignes: ReactNode[] }) {
  return (
    <div>
      <h4 style={{ margin: "0 0 6px", fontSize: 13, fontWeight: 700, color: "#0f172a" }}>{nom}</h4>
      <ul style={{ ...texte, paddingLeft: 18, listStyle: "disc" }}>{lignes.map((l, i) => <li key={i} style={{ marginTop: i ? 6 : 0 }}>{l}</li>)}</ul>
    </div>
  );
}

function ResultatsParMois({ mois }: { mois: JustesseMois[] }) {
  const ancien = mois.some(m => !m.version_actuelle);
  const val = (m: JustesseMois, quoi: "actuel" | "nouveau", autre: "actuel" | "nouveau") => {
    const v = m[quoi].part_10pct, w = m[autre].part_10pct;
    return <td style={{ ...td, ...nombre, fontWeight: v != null && w != null && v > w ? 700 : 400, color: "#0f172a" }}>{v == null ? "n.d." : pct(v)}</td>;
  };
  return (
    <div>
      <div style={{ ...cadre, overflowX: "auto" }}>
        <table aria-label="Résultats par mois" style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th style={th}>Mois</th>{["Sites facturés", "Calcul en vigueur", "Nouveau calcul"].map(h => <th key={h} style={{ ...th, textAlign: "right" }}>{h}</th>)}</tr></thead>
          <tbody>{mois.map(m => (
            <tr key={`${m.year}-${m.month}`}>
              <td style={{ ...td, whiteSpace: "nowrap" }}>{libelleLot(m)}{!m.version_actuelle && " *"}</td>
              <td style={{ ...td, ...nombre }}>{m.nouveau.nb_sites ? nf0.format(m.nouveau.nb_sites) : "aucun"}</td>
              {val(m, "actuel", "nouveau")}{val(m, "nouveau", "actuel")}
            </tr>))}</tbody>
        </table>
      </div>
      <p style={{ ...texte, marginTop: 6, fontSize: 12, color: "#64748b" }}>Part des sites à ±10 % de leur facture certifiée, sur les mêmes sites.{ancien && " * Mois estimé avec un calcul plus ancien que la version en vigueur : à titre indicatif."}</p>
    </div>
  );
}

export default function MethodeCalculTab({ batch }: { batch: EstimationBatch }) {
  const q = useQuery({ queryKey: ["estimation-nouveau-calcul", batch.id, batch.finished_at], queryFn: () => fetchNouveauCalcul(batch.id), staleTime: 5 * 60 * 1000 });
  const j = useQuery({ queryKey: ["estimation-justesse"], queryFn: fetchJustesse, staleTime: 5 * 60 * 1000 });
  const d = q.data?.disponible ? q.data : undefined, mois = libelleLot(batch), s = { ...SEUILS, ...q.data?.seuils };
  const compter = (champ: "etape_actuelle" | "etape") => d ? (e: EtapeAlgo) => d.sites.filter(x => e.codes.includes(x[champ] || "NC")).length : null;
  const recuperes = d && batch.version_algo ? d.sites.filter(x => x.etape_actuelle === "2a" && (x.etape === "M1" || x.etape === "M2")).length : 0;
  const bilan = bilanJustesse(j.data ?? []);
  const confirme = !bilan || bilan.nouveau > bilan.actuel;

  return (
    <div style={{ padding: "16px 18px 20px", display: "grid", gap: 18 }}>
      <p style={texte}>Pour chaque site, les cas sont essayés dans l'ordre. Le premier qui convient donne la consommation du mois.{d && ` Nombre de sites : ${mois}.`}
        {d && !batch.version_algo && " Ce mois a été estimé avec un calcul plus ancien : le nombre de sites par cas manque pour le calcul en vigueur."}</p>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", gap: 14 }}>
        <Algo nom="Calcul en vigueur" usage={`${batch.version_algo ? `Version ${batch.version_algo}. ` : ""}Il sert à la provision.`} compte={batch.version_algo ? compter("etape_actuelle") : null} {...calculEnVigueur(s)} />
        <Algo nom="Nouveau calcul" usage={`${q.data?.version ? `Version ${q.data.version}. ` : ""}Il sert seulement à comparer.`} compte={compter("etape")} {...nouveauCalcul(s)} />
      </div>

      <section aria-label="Ce qui change entre les deux">
        <h3 style={titre}>Ce qui change entre les deux</h3>
        <div style={{ ...cadre, overflowX: "auto" }}>
          <table aria-label="Ce qui change" style={{ width: "100%", borderCollapse: "collapse", minWidth: 620 }}>
            <thead><tr><th style={{ ...th, width: "24%" }}>Sujet</th><th style={th}>Calcul en vigueur</th><th style={th}>Nouveau calcul</th></tr></thead>
            <tbody>{DIFFERENCES(s).map(l => <tr key={l.sujet}><td style={{ ...td, fontWeight: 700, color: "#0f172a" }}>{l.sujet}</td><td style={td}>{l.avant}</td><td style={td}>{l.apres}</td></tr>)}</tbody>
          </table>
        </div>
      </section>

      <section aria-label="Calcul proposé" style={{ ...cadre, padding: "16px 18px", background: "#f8fafc" }}>
        <h3 style={titre}>{confirme ? "Calcul proposé : le nouveau" : "Calcul proposé : à revoir"}</h3>
        <p style={{ ...texte, color: "#0f172a" }}>{confirme
          ? <>Nous proposons de passer au <b>nouveau calcul</b> pour les sites qui ont une facture, et de garder le <b>calcul en vigueur</b> pour les sites sans facture.</>
          : "Sur les derniers mois facturés, le nouveau calcul n'est pas plus juste que le calcul en vigueur. Il ne faut pas basculer avant d'avoir compris pourquoi."}</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 360px), 1fr))", gap: 20, marginTop: 14 }}>
          <div style={{ display: "grid", gap: 14, alignContent: "start" }}>
            {confirme && <Liste nom="Pourquoi ce choix" lignes={[
              bilan ? <><b>Il est plus juste.</b> {bilan.periode}, {pct(bilan.nouveau)} des sites tombent à ±10 % de leur facture, contre {pct(bilan.actuel)} avec le calcul en vigueur.</>
                : <><b>Il est fait pour être plus juste.</b> Les résultats par mois ne sont pas disponibles pour le chiffrer ici.</>,
              <><b>Il récupère des compteurs.</b> Un compteur qui se trompe toujours du même pourcentage est corrigé, pas écarté.{recuperes > 0 && ` En ${mois}, ${sites(recuperes)} ${recuperes > 1 ? "sont" : "est"} dans ce cas.`}</>,
              <><b>Il suit mieux les changements.</b> La dernière facture est plus proche du mois à estimer que la moyenne des trois dernières.</>,
              <><b>Sa note de confiance se vérifie.</b> Elle donne la part de sites réellement tombés justes.</>,
            ]} />}
            <Liste nom="Ses limites" lignes={[
              <>Il a besoin de la facture du mois précédent. Sans elle, la justesse attendue baisse d'environ {nf0.format(Math.abs(s.malus_facture))} points.</>,
              <>Si Senelec facture mal un mois, l'estimation suivante peut reprendre l'erreur. C'est arrivé en janvier 2026.</>,
              <>Il ne donne pas de valeur à un site sans facture.</>,
            ]} />
          </div>
          {j.isLoading ? <p style={texte}>Chargement des résultats par mois…</p>
            : j.data?.length ? <ResultatsParMois mois={j.data} />
            : <p style={texte}>{j.isError ? "Résultats par mois indisponibles : le serveur n'a pas répondu." : "Aucun mois n'a encore le nouveau calcul."}</p>}
        </div>
        <p style={{ ...texte, marginTop: 14 }}>La provision ne change pas tant que le Grid Manager n'a pas donné son accord.</p>
      </section>
    </div>
  );
}
