// « Anomalies & tickets » en 4 colonnes (maquette ESCO) : À qualifier → En cours → Réclamé à Sénélec → Clos.
// Chaque colonne charge ses 20 premiers tickets (serveur) ; « Voir plus » en ajoute 20.
import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { FT } from "@/features/fuel-tracking/theme";
import { smallBtn } from "@/features/pilotage-grid/PgUi";
import { money } from "@/features/pilotage-grid/format";
import { fetchColonne, type Colonne, type FiltresTickets, type SyntheseTickets } from "./api";

const TON: Record<Colonne, string> = { A_QUALIFIER: FT.blue, EN_COURS: FT.violet, RECLAME: FT.orange, CLOS: FT.green };

export function TableauColonnes({ f, colonnes, onOuvrir }: { f: FiltresTickets; colonnes: SyntheseTickets["colonnes"]; onOuvrir: (id: number) => void }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(230px, 1fr))", gap: 12, overflowX: "auto", alignItems: "start" }}>
      {colonnes.map((c) => <Col key={c.cle} f={f} c={c} onOuvrir={onOuvrir} />)}
    </div>
  );
}

function Col({ f, c, onOuvrir }: { f: FiltresTickets; c: SyntheseTickets["colonnes"][number]; onOuvrir: (id: number) => void }) {
  const [taille, setTaille] = useState(20);
  const q = useQuery({ queryKey: ["esco", "tickets", "colonne", c.cle, f, taille], queryFn: () => fetchColonne(f, c.cle, taille), placeholderData: keepPreviousData });
  return (
    <section aria-label={c.libelle} style={{ background: FT.slateL, border: `1px solid ${FT.border}`, borderTop: `4px solid ${TON[c.cle]}`, borderRadius: 10, padding: 10, display: "grid", gap: 8 }}>
      <div>
        <h3 style={{ margin: 0, fontSize: 13, fontWeight: 800, color: FT.text }}>{c.libelle} <span style={{ color: FT.textSub }}>({c.nb.toLocaleString("fr-FR")})</span></h3>
        <div style={{ fontSize: 11.5, color: FT.textSub }}>{c.montant == null ? "aucun montant chiffré" : `${money(c.montant)} FCFA`}</div>
      </div>
      <div style={{ display: "grid", gap: 8, maxHeight: 560, overflowY: "auto" }}>
        {q.isLoading && <span role="status" style={{ fontSize: 12, color: FT.textSub }}>Chargement…</span>}
        {q.isError && <span role="alert" style={{ fontSize: 12, color: FT.red }}>Colonne indisponible.</span>}
        {q.data?.results.length === 0 && <span style={{ fontSize: 12, color: FT.textSub }}>Aucun ticket.</span>}
        {q.data?.results.map((t) => (
          <button key={t.id} type="button" onClick={() => onOuvrir(t.id)}
            style={{ textAlign: "left", background: FT.card, border: `1px solid ${t.en_retard ? FT.red : FT.border}`, borderRadius: 9, padding: "9px 11px", cursor: "pointer", display: "grid", gap: 4 }}>
            <span style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12.5 }}>
              <b style={{ color: FT.navy }}>{t.site_code}</b><b style={{ color: FT.text }}>{t.montant_en_jeu == null ? "n.d." : `${money(t.montant_en_jeu)} F`}</b>
            </span>
            <span style={{ fontSize: 12, color: FT.text, display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{t.probleme}</span>
            <span style={{ fontSize: 11, color: FT.textSub }}>{t.reference} · {t.responsable_role_libelle}{t.echeance ? ` · ${new Date(t.echeance).toLocaleDateString("fr-FR")}` : ""}{t.en_retard ? <b style={{ color: FT.red }}> · en retard</b> : null}</span>
            {t.gain_valide != null && <span style={{ fontSize: 11, fontWeight: 700, color: FT.green }}>gain validé {money(t.gain_valide)} F</span>}
          </button>
        ))}
      </div>
      {q.data && q.data.count > q.data.results.length && taille < 100 && <button type="button" style={smallBtn} onClick={() => setTaille((x) => x + 20)}>Voir plus</button>}
    </section>
  );
}
