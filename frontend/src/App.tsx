import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "sonner";
import AccountPage from "./pages/AccountPage";
import { AuthProvider } from "./auth/AuthContext";
import { ProtectedRoute } from "./components/ProtectedRoute";
import PageShell from "./components/PageShell";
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

/** Zavit v PageShell (sidebar + glavno območje). Login je edina stran brez sidebarja. */
const shell = (node: React.ReactNode) => <PageShell>{node}</PageShell>;
const prot = (node: React.ReactNode) => shell(<ProtectedRoute>{node}</ProtectedRoute>);

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Toaster position="top-right" richColors closeButton />
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          {/* Javne strani imajo poln sidebar — prijavljeni se iz njih vrnejo na dashboard. */}
          <Route path="/map" element={shell(<MapPage />)} />
          <Route path="/stanje" element={shell(<StatusPage />)} />

          {/* Zaščitene strani. */}
          <Route path="/" element={prot(<DashboardPage />)} />
          <Route path="/account" element={prot(<AccountPage />)} />
          <Route path="/machines" element={prot(<MachinesPage />)} />
          <Route path="/machines/:id" element={prot(<MachineOverviewPage />)} />
          <Route path="/machines/:id/edit" element={prot(<MachineEditPage />)} />
          <Route path="/machines/:id/keys" element={prot(<MachineKeysPage />)} />
          <Route path="/machines/:id/thresholds" element={prot(<ThresholdsPage />)} />
          <Route path="/operators" element={prot(<OperatorsPage />)} />
          <Route path="/closings" element={prot(<ClosingsPage />)} />
          <Route path="/reconciliations" element={prot(<ReconciliationsPage />)} />
          <Route path="/products" element={prot(<ProductsPage />)} />
          <Route path="/categories" element={prot(<CategoriesPage />)} />
          <Route path="/inventory" element={prot(<InventoryPage />)} />
          <Route path="/inventory/movements" element={prot(<MovementsPage />)} />
          <Route path="/porocila" element={prot(<ReportsPage />)} />
          <Route path="/plan-polnjenja" element={prot(<RefillPlanPage />)} />
          <Route path="/revizija" element={prot(<AuditPage />)} />
          <Route path="/logs" element={prot(<LogsPage />)} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
