import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "sonner";
import AccountPage from "./pages/AccountPage";
import { AuthProvider } from "./auth/AuthContext";
import { ProtectedRoute } from "./components/ProtectedRoute";
import LoginPage from "./pages/LoginPage";
import MapPage from "./pages/MapPage";
import DashboardPage from "./pages/DashboardPage";
import MachineOverviewPage from "./pages/MachineOverviewPage";
import MachinesPage from "./pages/MachinesPage";
import MachineEditPage from "./pages/MachineEditPage";
import MachineKeysPage from "./pages/MachineKeysPage";
import OperatorsPage from "./pages/OperatorsPage";
import ThresholdsPage from "./pages/ThresholdsPage";
import ClosingsPage from "./pages/ClosingsPage";
import ReconciliationsPage from "./pages/ReconciliationsPage";
import ProductsPage from "./pages/ProductsPage";
import CategoriesPage from "./pages/CategoriesPage";
import InventoryPage from "./pages/InventoryPage";
import MovementsPage from "./pages/MovementsPage";
import ReportsPage from "./pages/ReportsPage";
import RefillPlanPage from "./pages/RefillPlanPage";
import AuditPage from "./pages/AuditPage";
import LogsPage from "./pages/LogsPage";
import StatusPage from "./pages/StatusPage";

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Toaster position="top-right" richColors closeButton />
        <Routes>
          <Route
            path="/account"
            element={
              <ProtectedRoute>
                <AccountPage />
              </ProtectedRoute>
            }
          />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/map" element={<MapPage />} />
          <Route path="/stanje" element={<StatusPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/machines"
            element={
              <ProtectedRoute>
                <MachinesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/machines/:id"
            element={
              <ProtectedRoute>
                <MachineOverviewPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/machines/:id/edit"
            element={
              <ProtectedRoute>
                <MachineEditPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/machines/:id/keys"
            element={
              <ProtectedRoute>
                <MachineKeysPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/operators"
            element={
              <ProtectedRoute>
                <OperatorsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/machines/:id/thresholds"
            element={
              <ProtectedRoute>
                <ThresholdsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/closings"
            element={
              <ProtectedRoute>
                <ClosingsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reconciliations"
            element={
              <ProtectedRoute>
                <ReconciliationsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/products"
            element={
              <ProtectedRoute>
                <ProductsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/categories"
            element={
              <ProtectedRoute>
                <CategoriesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/inventory"
            element={
              <ProtectedRoute>
                <InventoryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/inventory/movements"
            element={
              <ProtectedRoute>
                <MovementsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/porocila"
            element={
              <ProtectedRoute>
                <ReportsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/plan-polnjenja"
            element={
              <ProtectedRoute>
                <RefillPlanPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/revizija"
            element={
              <ProtectedRoute>
                <AuditPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/logs"
            element={
              <ProtectedRoute>
                <LogsPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
