import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

const PrivateRoute: React.FC = () => {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) return null; // or a loading spinner

  if (!isAuthenticated) return <Navigate to="/login" replace />;

  let user: any = {};
  try {
    user = JSON.parse(localStorage.getItem('user') || '{}');
  } catch {
    user = {};
  }

  const adminOnlyRoutes = ['/dashboard', '/employees', '/attendance', '/leave-requests', '/warnings'];
  const isAdminRoute = adminOnlyRoutes.some((path) => location.pathname === path || location.pathname.startsWith(`${path}/`));
  if (isAdminRoute && !(user.is_staff || user.is_superuser)) {
    return <Navigate to="/employee-dashboard" replace />;
  }

  return <Outlet />;
};

export default PrivateRoute;
