// src/routes/AncienneRubriqueV11.tsx
// L'ancienne rubrique « Suivi GRID v1.1 » répétait des écrans existants ; chaque fonction est revenue
// à sa place. Les anciens liens (favoris, messages) renvoient vers l'écran qui la porte désormais.
import { Navigate, useParams } from "react-router-dom";

const CIBLES: Record<string, string> = {
  synthese: "/dossier-grid-v11/synthese",
  exigences: "/dossier-grid-v11/exigences",
  changements: "/dossier-grid-v11/changements",
  parametres: "/billing/sonatel/config/grid-parameters",
  coefficients: "/modules/estimation?onglet=coefficients",
  provision: "/modules/estimation",
  "controle-a-posteriori": "/modules/estimation?onglet=controle",
  "controles-certification": "/certification#controles",
  certification: "/certification",
};

export function AncienneRubriqueV11() {
  const { section } = useParams();
  return <Navigate to={CIBLES[section ?? ""] ?? CIBLES.synthese} replace />;
}
