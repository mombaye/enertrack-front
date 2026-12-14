// App.tsx
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { RouteGuard } from "@/routes/RouteGuard";
import MainLayout from "@/layouts/MainLayout";
import LoginPage from "@/pages/LoginPage";
import DashboardPage from "@/pages/DashboardPage";
import InvoicesPage from "@/pages/InvoicesPage";
import SonatelBillingPage from "@/pages/SonatelBillingPage";

import SonatelConfigPage from "@/features/sonatelBilling/admin/SonatelConfigPage";
import TariffRatesAdminPage from "@/features/sonatelBilling/admin/TariffRatesAdminPage";
import ContractSiteLinksAdminPage from "@/features/sonatelBilling/admin/ContractSiteLinksAdminPage";
import BillingComputePage from "@/features/sonatelBilling/admin/BillingComputePage";
import InvoicesImportPage from "./features/sonatelBilling/InvoicesImportPage";
import StatusUpdateImportPage from "@/features/sonatelBilling/admin/StatusUpdateImportPage";

// ✅ Module Certification
import CertificationPage from "@/features/certification/CertificationPage";

// ✅ Suivi Facturation
import BillingTrackingPage from "@/pages/BillingTrackingPage";

// ✅ NOUVEAU — Module Estimation
import EstimationPage from "@/features/estimation/EstimationPage";

import { ToastContainer } from "react-toastify";
import { AuthProvider } from "@/auth/AuthContext";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import UsersPage from "./features/users/Userspage";
import ComingSoonPage from "./components/Comingsoonpage";
import { AlertTriangle, BarChart2, Server, Zap } from "lucide-react";
import AdminSitesPage from "./features/sites/admin/AdminSitesPage";
import FinancialPage from "./features/financial/FinancialPage";
import MargeDashboardPage from "./features/marge-dashboard/MargeDashboardPage";
import SuiviConsoPage from "./features/suivi-conso/SuiviConsoPage";
import PredictionPage from "./features/prediction/PredictionPage";
import OptimizationPage from "./features/optimization/OptimizationPage";
import PenaltyTrackingPage from "./features/penalties/PenaltyTrackingPage";
import FuelTrackingPage from "./features/fuel-tracking/FuelTrackingPage";
import PilotageGridPage from "./features/pilotage-grid/PilotageGridPage";
import { AppErrorBoundary } from "./components/ErrorBoundary";
import BOWorkspacePage from "./features/bo-analysis/BOWorkspacePage";
import DossierV11Page from "./features/grid-v11/DossierV11Page";
import GridParametersPanel from "./features/grid-v11/GridParametersPanel";
import { AncienneRubriqueV11 } from "./routes/AncienneRubriqueV11";

const queryClient = new QueryClient();

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <AppErrorBoundary>
          <Routes>
            <Route path="/" element={<Navigate to="/login" replace />} />
            <Route path="/login" element={<LoginPage />} />

            <Route element={<RouteGuard />}>
              <Route element={<MainLayout />}>

                <Route path="/dashboard" element={<RouteGuard allowedRoles={["admin", "analyst"]} />}>
                  <Route index element={<DashboardPage />} />
                </Route>

                {/* 14/12/2026 : l'ancienne page /sites plantait (API paginée lue comme un tableau, champs obsolètes) :
                    renvoi vers la gestion des sites, qui gère la pagination serveur. */}
                <Route path="/sites" element={<Navigate to="/admin/sites" replace />} />

                <Route path="/invoices" element={<RouteGuard allowedRoles={["admin", "analyst"]} />}>
                  <Route index element={<InvoicesPage />} />
                </Route>

                <Route path="/billing/sonatel" element={<RouteGuard allowedRoles={["admin", "analyst"]} />}>
                  <Route index element={<SonatelBillingPage />} />
                </Route>

                {/* ✅ Suivi Facturation */}
                <Route path="/billing/suivi" element={<RouteGuard allowedRoles={["admin", "analyst"]} />}>
                  <Route index element={<BillingTrackingPage />} />
                </Route>

                {/* ✅ Certification */}
                <Route path="/certification" element={<RouteGuard allowedRoles={["admin", "analyst"]} />}>
                  <Route index element={<CertificationPage />} />
                </Route>

                {/* ✅ NOUVEAU — Estimation (remplace ComingSoonPage) */}
                <Route path="/modules/estimation" element={<RouteGuard allowedRoles={["admin", "analyst"]} />}>
                  <Route index element={<EstimationPage />} />
                </Route>

                <Route path="/billing/sonatel/config" element={<RouteGuard allowedRoles={["admin"]} />}>
                  <Route element={<SonatelConfigPage />}>
                    <Route index element={<Navigate to="tariffs" replace />} />
                    <Route path="tariffs" element={<TariffRatesAdminPage />} />
                    <Route path="grid-parameters" element={<GridParametersPanel />} />
                    <Route path="contract-sites" element={<ContractSiteLinksAdminPage />} />
                    <Route path="import-invoices" element={<InvoicesImportPage />} />
                    <Route path="status-update" element={<StatusUpdateImportPage />} />
                    <Route path="compute" element={<BillingComputePage />} />
                  </Route>
                </Route>


                <Route path="/financial/suivi-conso" element={<SuiviConsoPage />} />

                <Route path="/modules/prediction" element={<RouteGuard allowedRoles={["admin", "analyst"]} />}>
                  <Route index element={<PredictionPage />} />
                </Route>
                <Route path="/modules/evaluation-financiere" element={<RouteGuard allowedRoles={["admin", "analyst"]} />}>
                  <Route index element={<FinancialPage />} />
                </Route>

                <Route path="/modules/dashboard-marge" element={<RouteGuard allowedRoles={["admin", "analyst"]} />}>
                  <Route index element={<MargeDashboardPage />} />
                </Route>

                <Route path="/modules/optimisation" element={<RouteGuard allowedRoles={["admin", "analyst"]} />}>
                  <Route index element={<OptimizationPage />} />
                </Route>

                <Route
                  path="/modules/suivi-conso"
                  element={
                    <ComingSoonPage
                      moduleName="Suivi Conso"
                      description="Suivez en temps réel la consommation de chaque site et détectez les anomalies de facturation."
                      icon={<BarChart2 size={38} color="rgba(255,255,255,0.85)" />}
                    />
                  }
                />

                <Route path="/modules/suivi-penalites" element={<RouteGuard allowedRoles={["admin", "analyst"]} />}>
                  <Route index element={<PenaltyTrackingPage />} />
                </Route>

                <Route path="/pilotage-grid" element={<RouteGuard allowedRoles={["admin", "analyst", "manager"]} />}>
                  <Route index element={<Navigate to="/pilotage-grid/synthese" replace />} />
                  <Route path=":section" element={<PilotageGridPage />} />
                </Route>

                <Route path="/dossier-grid-v11" element={<RouteGuard allowedRoles={["admin", "analyst"]} />}>
                  <Route index element={<Navigate to="/dossier-grid-v11/synthese" replace />} />
                  <Route path=":section" element={<DossierV11Page />} />
                </Route>
                {/* Anciens liens de la rubrique « Suivi GRID v1.1 » : renvoi vers l'écran qui porte la fonction. */}
                <Route path="/suivi-grid-v11" element={<AncienneRubriqueV11 />} />
                <Route path="/suivi-grid-v11/:section" element={<AncienneRubriqueV11 />} />

                <Route path="/modules/suivi-carburant" element={<RouteGuard allowedRoles={["admin", "analyst"]} />}>
                  <Route index element={<Navigate to="/modules/suivi-carburant/dashboard" replace />} />
                  <Route path=":tab" element={<FuelTrackingPage />} />
                </Route>

                <Route
                  path="/modules/suivi-fms"
                  element={
                    <ComingSoonPage
                      moduleName="Suivi FMS"
                      description="Monitoring de la disponibilité et de la qualité des données remontées par les compteurs FMS."
                      icon={<Server size={38} color="rgba(255,255,255,0.85)" />}
                    />
                  }
                />

                <Route path="/admin/sites" element={<RouteGuard allowedRoles={["admin"]} />}>
                  <Route index element={<AdminSitesPage />} />
                </Route>

                <Route path="/users" element={<RouteGuard allowedRoles={["admin", "analyst"]} />}>
                  <Route index element={<UsersPage />} />
                </Route>

                {/* ✅ Espace Back Office */}
                <Route path="/bo/workspace" element={<RouteGuard allowedRoles={["bo"]} />}>
                  <Route index element={<BOWorkspacePage />} />
                </Route>

              </Route>
            </Route>
          </Routes>
          </AppErrorBoundary>
        </BrowserRouter>

        <ToastContainer position="top-center" />
      </AuthProvider>
    </QueryClientProvider>
  );
}