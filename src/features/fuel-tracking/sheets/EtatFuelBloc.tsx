// Lot 2 de l'audit du 29/12/2026 : « État du Fuel ». Le calcul de la nuit est-il fait, les sources sont-elles à jour, l'envoi à la
// Finance est-il possible, et qui doit faire quoi. Les points viennent du contrôle automatique du matin (alertes par mail). Lecture seule.
import { useQuery } from "@tanstack/react-query";
import { Activity } from "lucide-react";
import { CarteKpi, GrilleKpi } from "@/components/CarteKpi";
import { getEtatFuel, type EtatFuel, type ProblemeFuel } from "@/services/fuelTracking";
import { Card, SheetTitle, Skeleton } from "../ui";
import { FT } from "../theme";

const CALCUL: Record<EtatFuel["calcul"]["statut"], [string, string]> = {
  OK: ["Fait", FT.green], EN_COURS: ["En cours", FT.navy], ATTENDU: ["Cette nuit", FT.navy], INCOMPLET: ["Incomplet", FT.orange], EN_RETARD: ["En retard", FT.orange],
  ECHEC: ["En échec", FT.red], JAMAIS: ["Jamais fait", FT.red], SANS_DEMARRAGE: ["n.d.", FT.orange],
};
const quand = (v: string | null) => (v ? new Date(v).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(" ", " à ") : null);
const jour = (v: string) => new Date(`${v.slice(0, 10)}T00:00:00`).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" });
const pts = (n: number) => `${n.toLocaleString("fr-FR")} point${n > 1 ? "s" : ""}`;

function Probleme({ p, mail }: { p: ProblemeFuel; mail: string | null }) {
  const reste = (p.nb ?? p.sites.length) - p.sites.length;
  const suivi = [`depuis le ${jour(p.depuis)}`, p.signale_le ? `signalé par mail le ${jour(p.signale_le)}` : mail, p.non_verifie ? "non revérifié ce matin" : null].filter(Boolean).join(" · ");
  return (
    <li style={{ padding: "10px 0", borderTop: `1px solid ${FT.border}`, fontSize: 13, lineHeight: 1.45 }}>
      <b style={{ color: FT.text }}>{p.titre}</b>
      {p.detail && <div style={{ color: FT.textMid }}>{p.detail}</div>}
      {p.sites.length > 0 && <div style={{ color: FT.textMid }}>{p.sites.join(", ")}{reste > 0 ? ` et ${reste.toLocaleString("fr-FR")} autre${reste > 1 ? "s" : ""}` : ""}</div>}
      {p.action && <div style={{ color: FT.navy }}>À faire : {p.action}</div>}
      <div style={{ fontSize: 11.5, color: FT.textSub }}>{suivi}</div>
    </li>
  );
}

export function EtatFuelBloc() {
  const q = useQuery({ queryKey: ["etat-fuel"], queryFn: getEtatFuel, refetchInterval: 5 * 60_000 });
  const d = q.data;
  const retard = d?.sources.filter((s) => !s.a_jour) ?? [];
  const c = d?.controle;
  const bloque = !!d && !d.envoi.autorise && d.envoi.blocages.length > 0;
  const lib = d ? CALCUL[d.calcul.statut] : null;
  return (
    <Card padded={false} style={{ padding: 18 }}>
      <SheetTitle icon={<Activity size={17} />} title="État du Fuel"
        subtitle="Contrôlé chaque matin. Un problème est signalé par mail une seule fois, puis une fois quand il est réglé." />
      {q.isLoading && <Skeleton h={160} />}
      {q.isError && <div role="alert" style={{ color: FT.textMid, fontSize: 13, marginTop: 8 }}>État n.d. : le serveur ne répond pas, ou n'est pas encore à jour.</div>}
      {d && c && lib && (
        <div style={{ display: "grid", gap: 14, marginTop: 12 }}>
          <GrilleKpi label="État du Fuel" nb={4}>
            <CarteKpi label="Dernier calcul" valeur={lib[0]} ton={lib[1]}
              sous={[d.mois_libelle, quand(d.calcul.le), d.calcul.motif, d.calcul.reprise_le ? `nouvel essai le ${quand(d.calcul.reprise_le)}` : null].filter(Boolean).join(" · ")} />
            <CarteKpi label="Sources à jour" valeur={`${d.sources.length - retard.length} / ${d.sources.length}`} ton={retard.length ? FT.orange : FT.green}
              sous={retard.length ? `En retard : ${retard.map((s) => s.libelle).join(", ")}` : "Toutes les synchronisations sont à l'heure"} />
            <CarteKpi label="Envoi à la Finance" valeur={d.envoi.autorise ? "Possible" : bloque ? "Bloqué" : "Prêt"} ton={bloque ? FT.orange : FT.green}
              sous={[bloque ? `${pts(d.envoi.blocages.length)} à régler` : d.mois_libelle, !d.envoi.autorise && d.envoi.possible_le ? `envoi à partir du ${jour(d.envoi.possible_le)}` : null].filter(Boolean).join(" · ")} />
            <CarteKpi label="À traiter" valeur={c.le ? c.problemes.length : "n.d."} ton={c.problemes.length ? FT.orange : FT.green}
              sous={c.le ? `contrôle du ${quand(c.le)}${c.en_retard ? ", en retard" : ""}` : `premier contrôle le ${quand(c.prochain_le)}`} />
          </GrilleKpi>
          {bloque && (
            <div style={{ padding: "10px 14px", borderRadius: 10, background: FT.orangeL, fontSize: 13, lineHeight: 1.5 }}>
              <b>Ce qui bloque l'envoi à la Finance</b>
              <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>{d.envoi.blocages.map((b) => <li key={b}>{b}</li>)}</ul>
            </div>
          )}
          {d.mail.groupes.map((g) => {
            const ps = c.problemes.filter((p) => p.groupe === g.code);
            if (!ps.length) return null;
            const mail = !d.mail.actif ? "alertes par mail arrêtées" : g.destinataires === 0 ? "pas de mail : aucune adresse pour ce responsable" : g.motif ? `mail non parti : ${g.motif}` : null;
            return (
              <details key={g.code} open={ps.length <= 5}>
                <summary style={{ cursor: "pointer", fontSize: 13.5, fontWeight: 800, color: FT.navy }}>{g.libelle} : {pts(ps.length)}</summary>
                <ul style={{ listStyle: "none", margin: "6px 0 0", padding: 0 }}>{ps.map((p) => <Probleme key={p.cle} p={p} mail={mail} />)}</ul>
              </details>
            );
          })}
          {c.le && !c.problemes.length && <div role="status" style={{ fontSize: 13, color: FT.green, fontWeight: 700 }}>Aucun point à traiter.</div>}
          {c.regles.length > 0 && <div style={{ fontSize: 12.5, color: FT.textMid }}>Réglé au dernier contrôle : {c.regles.map((r) => r.titre).join(" ; ")}</div>}
        </div>
      )}
    </Card>
  );
}
