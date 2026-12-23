import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

export function ProtectedRoute() {
  const auth = useAuth();
  const location = useLocation();

  if (!auth.isAuthenticated) {
    return <Navigate to="/login" replace state={{
      from: location.pathname + location.search + location.hash,
      sessionExpired: auth.sessionExpired,
    }} />;
  }

  return <Outlet />;
}
