import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { login as apiLogin, logout as apiLogout } from '../services/api';

interface AuthHook {
  isAuthenticated: boolean;
  loading: boolean;
  login: (credentials: { email: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
}

const useAuth = (): AuthHook => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const navigate = useNavigate();

  useEffect(() => {
    const checkAuth = async () => {
      const token = localStorage.getItem('token');
      if (token) {
        try {
          const response = await api.get('/auth/check/');
          setIsAuthenticated(response.data.isAuthenticated);
        } catch (error) {
          localStorage.removeItem('token');
          setIsAuthenticated(false);
        }
      }
      setLoading(false);
    };

    checkAuth();
  }, []);

  const login = useCallback(async (credentials: { email: string; password: string }) => {
    try {
      await apiLogin(credentials);
      setIsAuthenticated(true);
      const user = JSON.parse(localStorage.getItem('user') || '{}');
      navigate(user.is_staff || user.is_superuser ? '/dashboard' : '/employee-dashboard');
    } catch (error) {
      console.error('Login failed:', error);
      throw error;
    }
  }, [navigate]);

  const logout = useCallback(async () => {
    try {
      await apiLogout();
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      localStorage.removeItem('token');
      setIsAuthenticated(false);
      navigate('/login');
    }
  }, [navigate]);

  return {
    isAuthenticated,
    loading,
    login,
    logout,
  };
};

export { useAuth };
export default useAuth;
