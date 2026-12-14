import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./context/AuthContext.jsx";
import { AdminLayout } from "./layouts/AdminLayout.jsx";
import { LoginPage } from "./pages/admin/LoginPage.jsx";
import { DashboardPage } from "./pages/admin/DashboardPage.jsx";
import { BookingsPage } from "./pages/admin/BookingsPage.jsx";
import { AddBookingPage } from "./pages/admin/AddBookingPage.jsx";
import { ProductPricingPage } from "./pages/admin/ProductPricingPage.jsx";
import { ProductEditPage } from "./pages/admin/ProductEditPage.jsx";
import { ProductsPage } from "./pages/admin/ProductsPage.jsx";
import { ReportsPage } from "./pages/admin/ReportsPage.jsx";
import { PromotionsReportPage } from "./pages/admin/PromotionsReportPage.jsx";
import { InvoicesPage } from "./pages/admin/InvoicesPage.jsx";
import { ReviewsPage } from "./pages/admin/ReviewsPage.jsx";
import { SettingsPage } from "./pages/admin/SettingsPage.jsx";
import { AuditLogPage } from "./pages/admin/AuditLogPage.jsx";
import { ProfilePage } from "./pages/admin/ProfilePage.jsx";
import { OperatorsPage } from "./pages/admin/OperatorsPage.jsx";
import { SuppliersPage } from "./pages/admin/SuppliersPage.jsx";
import { PromotionsPage } from "./pages/admin/PromotionsPage.jsx";
import { AgentsPage } from "./pages/admin/AgentsPage.jsx";
import { WebsitesPage } from "./pages/admin/WebsitesPage.jsx";
import { WebsiteFormPage } from "./pages/admin/WebsiteFormPage.jsx";
import { UsersPage } from "./pages/admin/UsersPage.jsx";
import { AdminManualPage } from "./pages/admin/AdminManualPage.jsx";
import { PublicBookingPage } from "./pages/public/PublicBookingPage.jsx";
import { PublicContactPage } from "./pages/public/PublicContactPage.jsx";
import { PublicPrivacyPage } from "./pages/public/PublicPrivacyPage.jsx";
import { PublicTermsPage } from "./pages/public/PublicTermsPage.jsx";
import { PublicFaqPage, PublicMeetAndGreetPage, PublicParkAndRidePage } from "./pages/public/PublicGuidePage.jsx";
import { PaymentReturnPage } from "./pages/public/PaymentReturnPage.jsx";

/** Admin-only deploy: no public booking at `/`; root and unknown paths go to `/login`. Set `VITE_ADMIN_ONLY=true` in `.env`. */
const adminOnly = import.meta.env.VITE_ADMIN_ONLY === "true";
/** Staff sign-in: `/login` when admin-only build; `/admin/login` when public booking exists (customers should not use `/login` for admin). */
const staffLoginPath = adminOnly ? "/login" : "/admin/login";

function SessionLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50">
      <p className="text-sm text-slate-600">Loading session…</p>
    </div>
  );
}

const ProtectedRoute = ({ children }) => {
  const { sessionReady, isAuthenticated } = useAuth();
  if (!sessionReady) return <SessionLoading />;
  return isAuthenticated ? children : <Navigate to={staffLoginPath} replace />;
};

const AuditRoute = ({ children }) => {
  const { sessionReady, isAuthenticated, user } = useAuth();
  if (!sessionReady) return <SessionLoading />;
  if (!isAuthenticated) return <Navigate to={staffLoginPath} replace />;
  if (!user?.permissions?.includes("audit:read")) return <Navigate to="/admin/dashboard" replace />;
  return children;
};

const UsersRoute = ({ children }) => {
  const { sessionReady, isAuthenticated, user } = useAuth();
  if (!sessionReady) return <SessionLoading />;
  if (!isAuthenticated) return <Navigate to={staffLoginPath} replace />;
  if (!user?.permissions?.includes("users:manage")) return <Navigate to="/admin/dashboard" replace />;
  return children;
};

const OperatorsRoute = ({ children }) => {
  const { sessionReady, isAuthenticated, user } = useAuth();
  if (!sessionReady) return <SessionLoading />;
  if (!isAuthenticated) return <Navigate to={staffLoginPath} replace />;
  if (!user?.permissions?.includes("operators:read")) return <Navigate to="/admin/dashboard" replace />;
  return children;
};

const SuppliersRoute = ({ children }) => {
  const { sessionReady, isAuthenticated, user } = useAuth();
  if (!sessionReady) return <SessionLoading />;
  if (!isAuthenticated) return <Navigate to={staffLoginPath} replace />;
  if (!user?.permissions?.includes("suppliers:read")) return <Navigate to="/admin/dashboard" replace />;
  return children;
};

const PromotionsRoute = ({ children }) => {
  const { sessionReady, isAuthenticated, user } = useAuth();
  if (!sessionReady) return <SessionLoading />;
  if (!isAuthenticated) return <Navigate to={staffLoginPath} replace />;
  if (!user?.permissions?.includes("promotions:read")) return <Navigate to="/admin/dashboard" replace />;
  return children;
};

const AgentsRoute = ({ children }) => {
  const { sessionReady, isAuthenticated, user } = useAuth();
  if (!sessionReady) return <SessionLoading />;
  if (!isAuthenticated) return <Navigate to={staffLoginPath} replace />;
  if (!user?.permissions?.includes("agents:read")) return <Navigate to="/admin/dashboard" replace />;
  return children;
};

const WebsitesRoute = ({ children }) => {
  const { sessionReady, isAuthenticated, user } = useAuth();
  if (!sessionReady) return <SessionLoading />;
  if (!isAuthenticated) return <Navigate to={staffLoginPath} replace />;
  if (!user?.permissions?.includes("websites:read")) return <Navigate to="/admin/dashboard" replace />;
  return children;
};

const WebsitesWriteRoute = ({ children }) => {
  const { sessionReady, isAuthenticated, user } = useAuth();
  if (!sessionReady) return <SessionLoading />;
  if (!isAuthenticated) return <Navigate to={staffLoginPath} replace />;
  if (!user?.permissions?.includes("websites:write")) return <Navigate to="/admin/websites" replace />;
  return children;
};

export default function App() {
  return (
    <Routes>
      {adminOnly ? (
        <Route path="/" element={<Navigate to={staffLoginPath} replace />} />
      ) : (
        <Route path="/" element={<PublicBookingPage />} />
      )}
      {!adminOnly ? <Route path="/terms-and-conditions" element={<PublicTermsPage />} /> : null}
      {!adminOnly ? <Route path="/privacy" element={<PublicPrivacyPage />} /> : null}
      {!adminOnly ? <Route path="/contact" element={<PublicContactPage />} /> : null}
      {!adminOnly ? <Route path="/park-and-ride" element={<PublicParkAndRidePage />} /> : null}
      {!adminOnly ? <Route path="/meet-and-greet" element={<PublicMeetAndGreetPage />} /> : null}
      {!adminOnly ? <Route path="/faq" element={<PublicFaqPage />} /> : null}
      <Route path="/payment-return" element={<PaymentReturnPage />} />
      {adminOnly ? (
        <Route path="/login" element={<LoginPage />} />
      ) : (
        <>
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route path="/admin/login" element={<LoginPage />} />
        </>
      )}

      <Route
        path="/admin"
        element={
          <ProtectedRoute>
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="manual" element={<Navigate to="/admin/documentation" replace />} />
        <Route path="documentation" element={<AdminManualPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route
          path="users"
          element={
            <UsersRoute>
              <UsersPage />
            </UsersRoute>
          }
        />
        <Route
          path="operators"
          element={
            <OperatorsRoute>
              <OperatorsPage />
            </OperatorsRoute>
          }
        />
        <Route
          path="suppliers"
          element={
            <SuppliersRoute>
              <SuppliersPage />
            </SuppliersRoute>
          }
        />
        <Route
          path="agents"
          element={
            <AgentsRoute>
              <AgentsPage />
            </AgentsRoute>
          }
        />
        <Route
          path="promotions"
          element={
            <PromotionsRoute>
              <PromotionsPage />
            </PromotionsRoute>
          }
        />
        <Route
          path="websites/new"
          element={
            <WebsitesWriteRoute>
              <WebsiteFormPage />
            </WebsitesWriteRoute>
          }
        />
        <Route
          path="websites/:id/edit"
          element={
            <WebsitesWriteRoute>
              <WebsiteFormPage />
            </WebsitesWriteRoute>
          }
        />
        <Route
          path="websites"
          element={
            <WebsitesRoute>
              <WebsitesPage />
            </WebsitesRoute>
          }
        />
        <Route path="bookings/new" element={<AddBookingPage />} />
        <Route path="bookings/supplier" element={<BookingsPage variant="supplier" />} />
        <Route path="bookings" element={<BookingsPage />} />
        <Route path="products/:productId/range" element={<ProductPricingPage />} />
        <Route path="products/:productId/pricing" element={<ProductPricingPage />} />
        <Route path="products/:productId/edit" element={<ProductEditPage />} />
        <Route path="products" element={<ProductsPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="reports/promotions" element={<PromotionsReportPage />} />
        <Route path="invoices" element={<InvoicesPage />} />
        <Route path="reviews" element={<ReviewsPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route
          path="audit"
          element={
            <AuditRoute>
              <AuditLogPage />
            </AuditRoute>
          }
        />
      </Route>

      <Route path="*" element={<Navigate to={adminOnly ? "/login" : "/"} replace />} />
    </Routes>
  );
}
