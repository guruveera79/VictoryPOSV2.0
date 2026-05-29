import { Navigate, Route, Routes } from "react-router-dom";
import Shell from "./components/Shell.jsx";
import DashboardPage from "./pages/DashboardPage.jsx";
import ItemsPage from "./pages/ItemsPage.jsx";
import InvoicesPage from "./pages/InvoicesPage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import CustomersPage from "./pages/CustomersPage.jsx";
import BranchesPage from "./pages/BranchesPage.jsx";
import CompaniesPage from "./pages/CompaniesPage.jsx";
import CloudArchitecturePage from "./pages/CloudArchitecturePage.jsx";
import CapabilitiesPage from "./pages/CapabilitiesPage.jsx";
import PlatformPage from "./pages/PlatformPage.jsx";
import PosPage from "./pages/PosPage.jsx";
import StockOperationsPage from "./pages/StockOperationsPage.jsx";
import SuppliersPage from "./pages/SuppliersPage.jsx";
import UsersPage from "./pages/UsersPage.jsx";
import { useAuth } from "./state/AuthContext.jsx";

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return <div className="loading-screen">Loading application...</div>;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

function AdminRoute({ children }) {
  const { user } = useAuth();

  if (!["owner", "admin"].includes(user?.role)) {
    return <Navigate to="/" replace />;
  }

  return children;
}

export default function App() {
  const { user } = useAuth();

  return (
    <Routes>
      <Route
        path="/suppliers"
        element={
          <ProtectedRoute>
            <Shell>
              <SuppliersPage />
            </Shell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/stock-operations"
        element={
          <ProtectedRoute>
            <Shell>
              <StockOperationsPage />
            </Shell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/capabilities"
        element={
          <ProtectedRoute>
            <Shell>
              <CapabilitiesPage />
            </Shell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/cloud"
        element={
          <ProtectedRoute>
            <Shell>
              <CloudArchitecturePage />
            </Shell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/companies"
        element={
          <ProtectedRoute>
            <AdminRoute>
              <Shell>
                <CompaniesPage />
              </Shell>
            </AdminRoute>
          </ProtectedRoute>
        }
      />
      <Route
        path="/branches"
        element={
          <ProtectedRoute>
            <Shell>
              <BranchesPage />
            </Shell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/pos"
        element={
          <ProtectedRoute>
            <Shell>
              <PosPage />
            </Shell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/customers"
        element={
          <ProtectedRoute>
            <Shell>
              <CustomersPage />
            </Shell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/platform"
        element={
          <ProtectedRoute>
            <Shell>
              <PlatformPage />
            </Shell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/login"
        element={user ? <Navigate to="/" replace /> : <LoginPage />}
      />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <Shell>
              <DashboardPage />
            </Shell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/invoices"
        element={
          <ProtectedRoute>
            <Shell>
              <InvoicesPage />
            </Shell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/items"
        element={
          <ProtectedRoute>
            <Shell>
              <ItemsPage />
            </Shell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/users"
        element={
          <ProtectedRoute>
            <AdminRoute>
              <Shell>
                <UsersPage />
              </Shell>
            </AdminRoute>
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to={user ? "/" : "/login"} replace />} />
    </Routes>
  );
}
