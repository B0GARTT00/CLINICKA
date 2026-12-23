import { Link, Outlet, useLocation } from 'react-router-dom';
import { Box } from '@mui/material';
import { ErrorState } from '../components/ui/States';
import { canAccessPath } from '../auth/authorization';
import { useAuth } from '../hooks/useAuth';

export function AuthorizedRoute() {
  const auth = useAuth();
  const location = useLocation();
  if (auth.user && canAccessPath(location.pathname, auth.user.roles)) return <Outlet />;
  return <Box sx={{ textAlign: 'center' }}>
    <ErrorState message="You don’t have access to this page. Contact your clinic administrator if you need access." />
    <Link to="/dashboard">Return to dashboard</Link>
  </Box>;
}
