// App.tsx
import { Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { RouteGuard } from "@/routes/RouteGuard";
import MainLayout from "@/layouts/MainLayout";
import LoginPage from "@/pages/LoginPage";


// ✅ Module Certification

// ✅ Suivi Facturation

// ✅ NOUVEAU — Module Estimation

import { ToastContainer } from "react-toastify";
import { AuthProvider } from "@/auth/AuthContext";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ComingSoonPage from "./components/Comingsoonpage";
import { AlertTriangle, BarChart2, Server, Zap } from "lucide-react";
import { AppErrorBoundary } from "./components/ErrorBoundary";
import { AncienneRubriqueV11 } from "./routes/AncienneRubriqueV11";
import { lazyPage, PageLoading } from "./routes/lazyPage";

// Un fichier par écran : seul le code de l'écran ouvert est téléchargé (voir routes/lazyPage.tsx).
const DashboardPage = lazyPage(() => import("@/pages/DashboardPage"));
const PilotageEscoPage = lazyPage(() => import("./features/pilotage-esco/PilotageEscoPage"));
const InvoicesPage = lazyPage(() => import("@/pages/InvoicesPage"));
const SonatelBillingPage = lazyPage(() => import("@/pages/SonatelBillingPage"));
const SonatelConfigPage = lazyPage(() => import("@/features/sonatelBilling/admin/SonatelConfigPage"));
const TariffRatesAdminPage = lazyPage(() => import("@/features/sonatelBilling/admin/TariffRatesAdminPage"));
const ContractSiteLinksAdminPage = lazyPage(() => import("@/features/sonatelBilling/admin/ContractSiteLinksAdminPage"));
const BillingComputePage = lazyPage(() => import("@/features/sonatelBilling/admin/BillingComputePage"));
const InvoicesImportPage = lazyPage(() => import("./features/sonatelBilling/InvoicesImportPage"));
const StatusUpdateImportPage = lazyPage(() => import("@/features/sonatelBilling/admin/StatusUpdateImportPage"));
const CertificationPage = lazyPage(() => import("@/features/certification/CertificationPage"));
const BillingTrackingPage = lazyPage(() => import("@/pages/BillingTrackingPage"));
const EstimationPage = lazyPage(() => import("@/features/estimation/EstimationPage"));
const UsersPage = lazyPage(() => import("./features/users/Userspage"));
const AdminSitesPage = lazyPage(() => import("./features/sites/admin/AdminSitesPage"));
const SourcesPage = lazyPage(() => import("./features/sources/SourcesPage"));
const BaseCompletePage = lazyPage(() => import("./features/sites/base/BaseCompletePage"));
const FinancialPage = lazyPage(() => import("./features/financial/FinancialPage"));
const MargeDashboardPage = lazyPage(() => import("./features/marge-dashboard/MargeDashboardPage"));
const SuiviConsoPage = lazyPage(() => import("./features/suivi-conso/SuiviConsoPage"));
const PredictionPage = lazyPage(() => import("./features/prediction/PredictionPage"));
const OptimizationPage = lazyPage(() => import("./features/optimization/OptimizationPage"));
const PenaltyTrackingPage = lazyPage(() => import("./features/penalties/PenaltyTrackingPage"));
const FuelTrackingPage = lazyPage(() => import("./features/fuel-tracking/FuelTrackingPage"));
const PilotageGridPage = lazyPage(() => import("./features/pilotage-grid/PilotageGridPage"));
const BOWorkspacePage = lazyPage(() => import("./features/bo-analysis/BOWorkspacePage"));
const DossierV11Page = lazyPage(() => import("./features/grid-v11/DossierV11Page"));
const GridParametersPanel = lazyPage(() => import("./features/grid-v11/GridParametersPanel"));

const queryClient = new QueryClient();

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <AppErrorBoundary>
          <Suspense fallback={<PageLoading />}>
          <Routes>
            <Route path="/" element={<Navigate to="/login" replace />} />
            <Route path="/login" element={<LoginPage />} />

            <Route element={<RouteGuard />}>
              <Route element={<MainLayout />}>

                <Route path="/dashboard" element={<RouteGuard allowedRoles={["admin", "analyst"]} />}>
                  <Route index element={<DashboardPage />} />
                </Route>
                <Route path="/pilotage-esco" element={<RouteGuard allowedRoles={["admin", "manager", "analyst"]} />}>
                  <Route index element={<PilotageEscoPage />} />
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

                <Route path="/modules/suivi-carburant" element={<RouteGuard allowedRoles={["admin", "analyst", "manager"]} allowFuelRole />}>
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

                {/* 21/12/2026 : base de sites unique GRID + Carburant (lecture seule) */}
                <Route path="/admin/base-complete" element={<RouteGuard allowedRoles={["admin"]} />}>
                  <Route index element={<BaseCompletePage />} />
                </Route>

                {/* 23/12/2026 : Sources & synchronisation (maquette ESCO, écran ADMIN), lecture seule */}
                <Route path="/admin/sources" element={<RouteGuard allowedRoles={["admin", "manager", "analyst"]} />}>
                  <Route index element={<SourcesPage />} />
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
            {/* Adresse inconnue (lien ancien ou mal saisi) : retour au tableau de bord (ou à la connexion), jamais une page blanche. */}
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
          </Suspense>
          </AppErrorBoundary>
        </BrowserRouter>

        <ToastContainer position="top-center" />
      </AuthProvider>
    </QueryClientProvider>
  );
}