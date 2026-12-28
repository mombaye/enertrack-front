// « Ouvrir un ticket » (maquette ESCO) : bouton + fenêtre, utilisables depuis tous les écrans GRID avec le site et le problème
// déjà remplis. Le ticket est tracé (qui, quand) et n'est jamais fermé par la machine. Droits contrôlés par l'API.
import { useState, type CSSProperties, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { btnContour, btnPlein } from "@/components/EnTetePage";
import { FT } from "@/features/fuel-tracking/theme";
import { useAuth } from "@/auth/AuthContext";
import { niveauEsco } from "@/auth/droitsEsco";
import { creerTicket, MODULE_SOURCE, type Source, type Ticket } from "./api";

const TYPES: [Source, string][] = [
  ["CERTIFICATION", "Facture en anomalie"], ["NON_PARVENUE", "Facture non parvenue"], ["MARGE_NOK", "Marge GRID négative"],
  ["PENALITE_COSPHI", "Pénalité cos φ"], ["PENALITE_PUISSANCE", "Pénalité de puissance"], ["TARIF_OPTIMISABLE", "Tarif / puissance optimisable"],
  ["FUEL_RUPTURE", "Carburant : rupture"], ["FUEL_NON_CERTIFIE", "Carburant : conso non certifiée"],
];
export type Prerempli = { source?: Source; site_code?: string; probleme?: string; montant?: number | null; periode?: string };
const champ: CSSProperties = { height: 34, width: "100%", boxSizing: "border-box", borderRadius: 8, border: `1px solid ${FT.border}`, background: "#fff", padding: "0 9px", fontSize: 13, color: FT.text };
const etiquette: CSSProperties = { display: "grid", gap: 4, fontSize: 11.5, fontWeight: 700, color: FT.textMid };

/** Types que le compte peut ouvrir (même règle que l'API) : admin / manager, ou rôle ESCO avec Édition ou Validation sur le module. */
export function useTypesOuvrables() {
  const { user } = useAuth();
  if (user?.role === "admin" || user?.role === "manager") return TYPES;
  return TYPES.filter(([s]) => ["EDITION", "VALIDATION"].includes(String(niveauEsco(user?.role_esco, MODULE_SOURCE[s]))));
}

export function OuvrirTicket({ pre = {}, children = "Ouvrir un ticket", style, onCree }: {
  pre?: Prerempli; children?: ReactNode; style?: CSSProperties; onCree?: (t: Ticket) => void;
}) {
  const types = useTypesOuvrables();
  const [ouvert, setOuvert] = useState(false);
  if (types.length === 0) return null;
  return (
    <>
      <button type="button" style={style ?? btnContour} onClick={(e) => { e.stopPropagation(); setOuvert(true); }}>{children}</button>
      {ouvert && <Fenetre pre={pre} types={types} onClose={() => setOuvert(false)} onCree={onCree} />}
    </>
  );
}

function Fenetre({ pre, types, onClose, onCree }: { pre: Prerempli; types: [Source, string][]; onClose: () => void; onCree?: (t: Ticket) => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({
    source: (types.find(([s]) => s === pre.source) ?? types[0])[0], site_code: pre.site_code ?? "", probleme: pre.probleme ?? "",
    montant_en_jeu: pre.montant != null ? String(Math.round(pre.montant)) : "", echeance: "",
  });
  const [cree, setCree] = useState<Ticket | null>(null);
  const m = useMutation({
    mutationFn: () => creerTicket({ ...f, periode: pre.periode }),
    onSuccess: (t) => { setCree(t); qc.invalidateQueries({ queryKey: ["esco"] }); qc.invalidateQueries({ queryKey: ["fiche360-tickets"] }); onCree?.(t); },
  });
  const erreur = m.error ? ((m.error as { response?: { data?: { detail?: string } } }).response?.data?.detail ?? "Le ticket n'a pas pu être ouvert.") : null;
  const pret = f.site_code.trim() && f.probleme.trim();
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="fuelbook max-w-xl" style={{ padding: 0, borderRadius: FT.radius, border: FT.borderCrisp, overflow: "hidden" }} onClick={(e) => e.stopPropagation()}>
        <div style={{ background: FT.headerGrad, padding: "16px 20px", paddingRight: 48 }}>
          <DialogTitle style={{ margin: 0, fontSize: 17, fontWeight: 800, color: "#fff" }}>Ouvrir un ticket</DialogTitle>
          <DialogDescription style={{ fontSize: 12.5, color: FT.textOnDarkSub, marginTop: 3 }}>Suivi jusqu'à sa clôture par une personne, avec historique.</DialogDescription>
        </div>
        {cree ? (
          <div style={{ padding: 20, display: "grid", gap: 14 }}>
            <p role="status" style={{ margin: 0, fontSize: 13.5, color: FT.text }}>Ticket <b>{cree.reference}</b> ouvert sur {cree.site_code}, confié au rôle <b>{cree.responsable_role_libelle}</b>.</p>
            <div style={{ textAlign: "right" }}><button type="button" style={btnPlein} onClick={onClose}>Fermer</button></div>
          </div>
        ) : (
          <form style={{ padding: 20, display: "grid", gap: 12 }} onSubmit={(e) => { e.preventDefault(); if (pret) m.mutate(); }}>
            <div style={{ display: "grid", gap: 12, gridTemplateColumns: "1fr 1fr" }}>
              <label style={etiquette}>Type
                <select value={f.source} onChange={(e) => setF({ ...f, source: e.target.value as Source })} style={champ}>{types.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              </label>
              <label style={etiquette}>Site<input value={f.site_code} onChange={(e) => setF({ ...f, site_code: e.target.value })} placeholder="ex. DKR_0028" style={champ} /></label>
            </div>
            <label style={etiquette}>Problème
              <textarea value={f.probleme} onChange={(e) => setF({ ...f, probleme: e.target.value })} rows={3} style={{ ...champ, height: "auto", padding: 9, resize: "vertical" }} />
            </label>
            <div style={{ display: "grid", gap: 12, gridTemplateColumns: "1fr 1fr" }}>
              <label style={etiquette}>FCFA en jeu (facultatif)<input inputMode="decimal" value={f.montant_en_jeu} onChange={(e) => setF({ ...f, montant_en_jeu: e.target.value })} style={champ} /></label>
              <label style={etiquette}>Échéance (sinon délai du type)<input type="date" value={f.echeance} onChange={(e) => setF({ ...f, echeance: e.target.value })} style={champ} /></label>
            </div>
            {erreur && <p role="alert" style={{ margin: 0, padding: "8px 12px", borderRadius: 8, background: FT.redL, color: FT.red, fontSize: 12.5 }}>{erreur}</p>}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" style={btnContour} onClick={onClose}>Annuler</button>
              <button type="submit" style={{ ...btnPlein, opacity: pret && !m.isPending ? 1 : .45 }} disabled={!pret || m.isPending}>{m.isPending ? "Ouverture…" : "Ouvrir le ticket"}</button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
