import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import LoginPage from './pages/LoginPage';
import AdminDashboard from './pages/AdminDashboard';
import MerchantDashboard from './pages/MerchantDashboard';
import PosScannerPage from './pages/PosScannerPage';
import CustomerPortalPage from './pages/CustomerPortalPage';

function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen bg-[#060911] text-slate-400 flex items-center justify-center">Cargando...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (!allowedRoles.includes(user.role)) return <Navigate to="/login" replace />;
  return children;
}

function RootRedirect() {
  const lastToken = localStorage.getItem('last_wallet_token');
  if (lastToken) {
    return <Navigate to={`/wallet/${lastToken}`} replace />;
  }
  return <Navigate to="/mis-tarjetas" replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<RootRedirect />} />
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['superadmin']}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/merchant"
            element={
              <ProtectedRoute allowedRoles={['merchant_owner', 'store_manager', 'supervisor']}>
                <MerchantDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/pos"
            element={
              <ProtectedRoute allowedRoles={['merchant_owner', 'store_manager', 'supervisor', 'cashier']}>
                <PosScannerPage />
              </ProtectedRoute>
            }
          />
          {/* Rutas públicas del cliente final */}
          <Route path="/mis-tarjetas" element={<CustomerPortalPage />} />
          <Route path="/c/:slug" element={<CustomerPortalPage />} />
          <Route path="/wallet/:qrToken" element={<CustomerPortalPage />} />
          <Route path="*" element={<RootRedirect />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}