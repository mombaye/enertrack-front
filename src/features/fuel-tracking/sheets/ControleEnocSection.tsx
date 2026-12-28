// Onglet « Contrôle des données ENOC » (P1-9, 28/12/2026) : la liste des anomalies à corriger dans ENOC, avant la clôture.
// Filtres et pages côté serveur ; export Excel avec les mêmes filtres.
import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getControleEnoc, telechargerControleEnoc, type FiltresControle } from "@/services/fuelTracking";
import { FT } from "../theme";
import { card, fr, moisLib } from "./SuivisConsoVues";
import { Pages, champ, jj, num, petit, td, th, thR } from "./CloturePanneaux";

const nb = (n: number) => n.toLocaleString("fr-FR");

export function ControleEnocSection({ mois }: { mois: string | null }) {
  const [f, setF] = useState<Omit<FiltresControle, "mois" | "page">>({});
  const [saisie, setSaisie] = useState("");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const filtres: FiltresControle = { mois: mois ?? "", ...f, page };
  const q = useQuery({ queryKey: ["fuel-controle-enoc", filtres], queryFn: () => getControleEnoc(filtres), enabled: !!mois, staleTime: 60_000, retry: false, placeholderData: keepPreviousData });
  if (!mois) return <div style={card}>Choisir une période.</div>;
  const set = (x: Partial<typeof f>) => { setF({ ...f, ...x }); setPage(1); };
  const d = q.data;
  const exporter = async () => { setBusy(true); setErr(null); try { await telechargerControleEnoc(filtres); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  return (
    <section aria-label="Contrôle des données ENOC" style={{ ...card, display: "grid", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "flex-start" }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 800 }}>Contrôle des données ENOC, {moisLib(mois) ?? mois}</div>
          <div style={{ fontSize: 12, color: FT.textSub, marginTop: 2 }}>Anomalies à corriger dans ENOC avant la clôture{d ? ` · du ${jj(d.du)} au ${jj(d.au)}` : ""}.</div>
        </div>
        <button type="button" disabled={busy || !d} onClick={() => void exporter()} style={petit(true, !busy && !!d)}>{busy ? "Préparation…" : "Exporter vers Excel"}</button>
      </div>
      {q.isLoading && <div role="status" style={{ fontSize: 12.5, color: FT.textSub }}>Contrôle en cours…</div>}
      {q.isError && <div role="alert" style={{ fontSize: 12.5, color: FT.red }}>Contrôle indisponible (erreur serveur).</div>}
      {d && (
        <>
          {d.avertissements.map((a) => <div key={a} role="note" style={{ fontSize: 12.5, background: FT.orangeL, padding: 8, borderRadius: 8 }}>{a}</div>)}
          <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))" }}>
            {d.par_type.map((x) => (
              <button key={x.type} type="button" aria-pressed={f.type === x.type} onClick={() => set({ type: f.type === x.type ? undefined : x.type })}
                style={{ textAlign: "left", cursor: "pointer", padding: "10px 12px", borderRadius: 10, background: f.type === x.type ? FT.blueL : FT.card, border: `1px solid ${f.type === x.type ? FT.blue : FT.border}` }}>
                <div style={{ fontSize: 19, fontWeight: 800, color: x.nombre ? FT.navy : FT.textSub, fontVariantNumeric: "tabular-nums" }}>{nb(x.nombre)}</div>
                <div style={{ fontSize: 12, color: FT.text }}>{x.libelle}</div>
                <div style={{ fontSize: 11.5, color: FT.textSub }}>{nb(x.sites)} site(s){x.litres ? ` · ${fr(x.litres)}` : ""}</div>
              </button>))}
          </div>
          {!!d.notes?.length && <ul aria-label="Règles de comptage" style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: FT.textSub, display: "grid", gap: 2 }}>{d.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
          <div style={{ fontSize: 12.5, color: FT.textMid }}>Ponctions du mois : {fr(d.ponctions.ajoutes_l)} ajoutés pour {fr(d.ponctions.retires_l)} retirés.</div>
          <form onSubmit={(e) => { e.preventDefault(); set({ q: saisie.trim() || undefined }); }} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <select aria-label="Type d'anomalie" value={f.type ?? ""} onChange={(e) => set({ type: e.target.value || undefined })} style={champ}>
              <option value="">Tous les types</option>{d.par_type.map((x) => <option key={x.type} value={x.type}>{x.libelle}</option>)}</select>
            <select aria-label="Région" value={f.region ?? ""} onChange={(e) => set({ region: e.target.value || undefined })} style={champ}>
              <option value="">Toutes les régions</option>{d.regions.map((x) => <option key={x}>{x}</option>)}</select>
            <select aria-label="Technicien" value={f.technicien ?? ""} onChange={(e) => set({ technicien: e.target.value || undefined })} style={champ}>
              <option value="">Tous les techniciens</option>{d.techniciens.map((x) => <option key={x}>{x}</option>)}</select>
            <input aria-label="Rechercher un site ou une demande" placeholder="Site ou n° de demande" value={saisie} onChange={(e) => setSaisie(e.target.value)} style={champ} />
            <button type="submit" style={petit()}>Rechercher</button>
            <span style={{ marginLeft: "auto", fontSize: 12.5, color: FT.textMid }}>{nb(d.total)} ligne(s)</span>
          </form>
          {!d.lignes.length ? <div style={{ fontSize: 12.5, color: FT.textSub }}>Aucune anomalie avec ces filtres.</div> : (
            <div style={{ overflowX: "auto", opacity: q.isFetching ? 0.6 : 1 }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead><tr><th style={th}>Anomalie</th><th style={th}>Site</th><th style={th}>N° de demande</th><th style={th}>Date</th><th style={th}>Type</th><th style={th}>Technicien</th>
                  <th style={thR}>Avant</th><th style={thR}>Quantité</th><th style={thR}>Après</th><th style={th}>Motif</th></tr></thead>
                <tbody>{d.lignes.map((x, k) => (
                  <tr key={`${x.type}-${x.site_id}-${x.ref}-${k}`}>
                    <td style={td}>{x.type_libelle}</td><td style={td}><b>{x.site_id}</b><div style={{ fontSize: 11.5, color: FT.textSub }}>{[x.site_name, x.region].filter(Boolean).join(" · ")}</div></td>
                    <td style={{ ...td, whiteSpace: "nowrap" }}>{x.ref ?? "—"}</td><td style={td}>{x.jour ? jj(x.jour) : "—"}</td><td style={td}>{x.nature ?? "—"}</td><td style={td}>{x.technicien ?? "—"}</td>
                    <td style={num}>{x.avant_l == null ? "—" : fr(x.avant_l)}</td><td style={num}>{x.quantite_l == null ? "—" : fr(x.quantite_l)}</td><td style={num}>{x.apres_l == null ? "—" : fr(x.apres_l)}</td>
                    <td style={{ ...td, minWidth: 240 }}>{x.motif}{x.valeur ? <div style={{ fontSize: 11.5, color: FT.textSub }}>{String(x.valeur)}</div> : null}</td>
                  </tr>))}</tbody>
              </table>
            </div>)}
          <Pages page={page} total={d.total} limite={d.limite} onPage={setPage} charge={q.isFetching} />
        </>
      )}
      {err && <div role="alert" style={{ fontSize: 12.5, color: FT.red }}>{err}</div>}
    </section>
  );
}
