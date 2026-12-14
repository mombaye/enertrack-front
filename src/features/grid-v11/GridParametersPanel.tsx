// src/features/grid-v11/GridParametersPanel.tsx
// Paramètres SENELEC datés (TR-02, TR-07, CE-06), consultation seule. Onglet de Config Sonatel.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/services/api";
import { asList, card, Erreur, Info, select, td, th } from "./ui";

type GridParam = {
  id: number; cle: string; categorie: string; libelle: string; valeur: unknown;
  date_debut: string; date_fin: string | null; en_vigueur: boolean; source: string; commentaire: string;
};

const fmtValeur = (v: unknown) => {
  if (v == null) return "—";
  if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return String(v);
  const t = JSON.stringify(v);
  return t.length > 160 ? `${t.slice(0, 160)}…` : t;
};

export default function GridParametersPanel() {
  const [tout, setTout] = useState(false);
  const [q, setQ] = useState("");
  const pq = useQuery({
    queryKey: ["grid-parameters"],
    queryFn: async () => asList<GridParam>((await api.get("/sonatel-billing/grid-parameters/")).data),
  });
  if (pq.isLoading) return <Info>Chargement…</Info>;
  if (pq.isError || !pq.data) return <Erreur>Impossible de charger les paramètres SENELEC.</Erreur>;

  const needle = q.trim().toLowerCase();
  const rows = pq.data.filter((p) => (tout || p.en_vigueur) && (!needle || `${p.cle} ${p.libelle}`.toLowerCase().includes(needle)));
  const cats = Array.from(new Set(rows.map((p) => p.categorie)));
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div style={{ ...card, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <input aria-label="Rechercher un paramètre" placeholder="Rechercher (clé ou libellé)…" value={q} onChange={(e) => setQ(e.target.value)}
          style={{ ...select, minWidth: 240 }} />
        <label style={{ fontSize: 12.5, display: "flex", gap: 6, alignItems: "center" }}>
          <input type="checkbox" checked={tout} onChange={(e) => setTout(e.target.checked)} /> Afficher aussi les anciennes versions
        </label>
        <span style={{ fontSize: 12, color: "#64748b" }}>
          Consultation seule. Pour changer une valeur : admin Django → Billing → Grid parameters, en ajoutant une nouvelle ligne datée.
        </span>
      </div>
      {rows.length === 0 ? <Info>Aucun paramètre.</Info> : cats.map((c) => (
        <div key={c} style={card}>
          <div style={{ fontWeight: 800, marginBottom: 10 }}>{c} ({rows.filter((p) => p.categorie === c).length})</div>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr style={{ background: "#f8faff" }}>{["Clé", "Libellé", "Valeur", "Depuis", "Jusqu'au", "Source"].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
              <tbody>
                {rows.filter((p) => p.categorie === c).map((p) => (
                  <tr key={p.id} style={{ opacity: p.en_vigueur ? 1 : 0.55 }}>
                    <td style={{ ...td, fontWeight: 700, whiteSpace: "nowrap" }}>{p.cle}{!p.en_vigueur && <span style={{ fontWeight: 400, color: "#64748b" }}> (ancienne)</span>}</td>
                    <td style={td}>{p.libelle || "—"}</td>
                    <td style={{ ...td, fontFamily: "ui-monospace, monospace", fontSize: 11.5, maxWidth: 380, wordBreak: "break-word" }} title={JSON.stringify(p.valeur)}>{fmtValeur(p.valeur)}</td>
                    <td style={{ ...td, whiteSpace: "nowrap" }}>{p.date_debut}</td>
                    <td style={{ ...td, whiteSpace: "nowrap" }}>{p.date_fin ?? "en vigueur"}</td>
                    <td style={{ ...td, color: "#475569" }}>{p.source || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}
