import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/auth/AuthContext";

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

  // 3) OK
  return <Outlet />;
}
