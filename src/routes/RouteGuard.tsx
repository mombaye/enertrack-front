import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/auth/AuthContext";
import { accesEsco } from "@/auth/droitsEsco";

interface RouteGuardProps {
  allowedRoles?: string[];
  /** Lot R7 : tout compte qui a un rôle Fuel ouvre le module, quel que soit son rôle plateforme. */
  allowFuelRole?: boolean;
}

export function RouteGuard({ allowedRoles, allowFuelRole }: RouteGuardProps) {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();

  // 1) Non authentifié → /login (on garde la cible pour post-login)
  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location, reason: "auth_required" }}
      />
    );
  }

  // 2) Authentifié mais rôle non autorisé → /login aussi
  const parRoleFuel = !!(allowFuelRole && user?.role_fuel);
  if (allowedRoles?.length && !parRoleFuel && (!user || !allowedRoles.includes(user.role))) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location, reason: "forbidden" }}
      />
    );
  }

  // 3) Rôle ESCO (matrice de la maquette) : module non prévu pour ce rôle → message sur place (pas de renvoi au login).
  if (!accesEsco(user, location.pathname)) {
    return (
      <div role="alert" style={{ margin: 24, padding: "18px 20px", borderRadius: 10, background: "#FFF6E9", border: "1px solid #F5D7A6", color: "#0B1220", maxWidth: 640 }}>
        <strong style={{ display: "block", marginBottom: 6 }}>Accès non prévu pour votre rôle</strong>
        Cette page relève d'un module que votre rôle ESCO ne couvre pas (matrice « Utilisateurs & rôles »).
        Demandez à un administrateur de modifier votre rôle si vous en avez besoin.
      </div>
    );
  }

  // 4) OK
  return <Outlet />;
}
