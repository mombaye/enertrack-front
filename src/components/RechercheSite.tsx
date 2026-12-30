// Recherche d'un site avec propositions (30/12/2026) : dès 2 lettres, les sites de la base unique (GRID + Carburant) dont
// l'identifiant, le nom, le contrat ou le compteur contient le texte. Clavier : flèches, Entrée, Échap.
import { useEffect, useId, useState, type CSSProperties } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { fetchBaseSites, type SiteBase } from "@/features/sites/base/api";
import { FT } from "@/features/fuel-tracking/theme";

const MIN = 2, NB = 8, DELAI_MS = 250;
const requete = (q: string) => ({
  queryKey: ["recherche-site", q.toUpperCase()],
  queryFn: () => fetchBaseSites({ search: q, page: 1, page_size: NB, ordering: "site_id" }),
  staleTime: 5 * 60_000,
});

export function RechercheSite({ valeur, onChoisir, style }: { valeur: string | null; onChoisir: (siteId: string) => void; style?: CSSProperties }) {
  const qc = useQueryClient();
  const id = useId();
  const [saisie, setSaisie] = useState(valeur ?? "");
  const [cherche, setCherche] = useState("");
  const [ouvert, setOuvert] = useState(false);
  const [actif, setActif] = useState(-1);
  useEffect(() => { setSaisie(valeur ?? ""); setOuvert(false); }, [valeur]);
  const texte = saisie.trim();
  useEffect(() => { const t = setTimeout(() => setCherche(texte), DELAI_MS); return () => clearTimeout(t); }, [texte]);

  const q = useQuery({ ...requete(cherche), enabled: ouvert && cherche.length >= MIN, placeholderData: keepPreviousData, retry: false });
  const sites = texte.length >= MIN ? q.data?.results ?? [] : [];
  const visible = ouvert && texte.length >= MIN;
  const choisir = (s: SiteBase) => { setSaisie(s.site_id); setOuvert(false); onChoisir(s.site_id); };

  // Entrée : le site surligné ; sinon l'identifiant exact, puis la première proposition. Rien trouvé : le message reste affiché.
  const valider = async () => {
    if (visible && actif >= 0 && sites[actif]) return choisir(sites[actif]);
    if (texte.length < MIN) return;
    setOuvert(true); setCherche(texte);
    const r = await qc.fetchQuery(requete(texte)).catch(() => null);
    const s = r?.results.find((x) => x.site_id.toUpperCase() === texte.toUpperCase()) ?? r?.results[0];
    if (s) choisir(s);
  };

  return (
    <form role="search" onSubmit={(e) => { e.preventDefault(); void valider(); }} style={{ display: "flex", gap: 6, ...style }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOuvert(false); }}>
      <span style={{ position: "relative", flex: "1 1 auto", zIndex: 30 }}>
        <Search size={14} style={{ position: "absolute", left: 9, top: "50%", transform: "translateY(-50%)", color: FT.textSub }} aria-hidden />
        <input value={saisie} placeholder="Nom ou Site_ID (ex. DKR_0028)" aria-label="Site à afficher" autoComplete="off"
          role="combobox" aria-expanded={visible} aria-controls={id} aria-autocomplete="list" aria-activedescendant={visible && actif >= 0 ? `${id}-${actif}` : undefined}
          onChange={(e) => { setSaisie(e.target.value); setActif(-1); setOuvert(true); }}
          onFocus={(e) => { e.target.select(); if (texte !== (valeur ?? "")) setOuvert(true); }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOuvert(false);
            else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && sites.length) {
              e.preventDefault(); setOuvert(true);
              setActif((k) => (e.key === "ArrowDown" ? (k + 1) % sites.length : (k <= 0 ? sites.length : k) - 1));
            }
          }}
          style={{ height: 34, width: "100%", minWidth: 250, boxSizing: "border-box", borderRadius: 9, border: "none", padding: "0 10px 0 28px", fontSize: 13, color: FT.text, background: "#fff" }} />
        {visible && (
          <div style={{ position: "absolute", top: 40, left: 0, right: 0, minWidth: 320, background: "#fff", color: FT.text, borderRadius: 10, border: `1px solid ${FT.border}`, boxShadow: "0 12px 32px rgba(15,23,42,.18)", overflow: "hidden" }}>
            <ul id={id} role="listbox" aria-label="Sites proposés" style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {sites.map((s, k) => (
                <li key={s.site_id} id={`${id}-${k}`} role="option" aria-selected={k === actif} onMouseEnter={() => setActif(k)}
                  onMouseDown={(e) => { e.preventDefault(); choisir(s); }}
                  style={{ padding: "8px 12px", cursor: "pointer", fontSize: 13, background: k === actif ? FT.blueL : "#fff", borderTop: k ? `1px solid ${FT.border}` : undefined }}>
                  <b style={{ color: FT.navy }}>{s.site_id}</b>{s.name ? ` · ${s.name}` : ""}
                  <span style={{ color: FT.textMid, fontSize: 12 }}>{s.zone ? ` · ${s.zone}` : ""}</span>
                </li>
              ))}
            </ul>
            {(!sites.length || (q.data?.count ?? 0) > NB || q.isError) && (
              <div role="status" style={{ padding: "8px 12px", fontSize: 12, color: q.isError ? FT.red : FT.textMid, borderTop: sites.length ? `1px solid ${FT.border}` : undefined }}>
                {q.isError ? "Recherche impossible pour le moment." : sites.length ? `${q.data!.count.toLocaleString("fr-FR")} sites trouvés : précisez la recherche.`
                  : q.isFetching || cherche !== texte ? "Recherche…" : `Aucun site ne correspond à « ${texte} ».`}
              </div>
            )}
          </div>
        )}
      </span>
      <button type="submit" style={{ height: 34, padding: "0 13px", borderRadius: 9, border: "1px solid rgba(255,255,255,.35)", background: "rgba(255,255,255,.12)", color: "#fff", fontWeight: 800, fontSize: 12.5, cursor: "pointer" }}>Afficher</button>
    </form>
  );
}
