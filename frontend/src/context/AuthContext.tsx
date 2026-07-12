import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import axios from 'axios';

const API_BASE_URL = 'http://localhost:8000/api';

interface AuthUser {
  email: string;
  full_name?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, fullName: string) => Promise<void>;
  loginAsGuest: () => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('bm_token'));
  const [user, setUser] = useState<AuthUser | null>(() => {
    const u = localStorage.getItem('bm_user');
    return u ? JSON.parse(u) : null;
  });

  useEffect(() => {
    if (token) axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    else delete axios.defaults.headers.common['Authorization'];
  }, [token]);

  const login = async (email: string, password: string) => {
    const res = await axios.post(`${API_BASE_URL}/auth/login`, { email, password });
    const { access_token } = res.data;
    const userData: AuthUser = { email };
    setToken(access_token);
    setUser(userData);
    localStorage.setItem('bm_token', access_token);
    localStorage.setItem('bm_user', JSON.stringify(userData));
  };

  const register = async (email: string, password: string, fullName: string) => {
    const res = await axios.post(`${API_BASE_URL}/auth/register`, {
      email, password, full_name: fullName
    });
    const { access_token } = res.data;
    const userData: AuthUser = { email, full_name: fullName };
    setToken(access_token);
    setUser(userData);
    localStorage.setItem('bm_token', access_token);
    localStorage.setItem('bm_user', JSON.stringify(userData));
  };

  const loginAsGuest = () => {
    const guestUser: AuthUser = { email: 'guest@boardmind.ai', full_name: 'Guest User' };
    setToken('guest');
    setUser(guestUser);
    localStorage.setItem('bm_token', 'guest');
    localStorage.setItem('bm_user', JSON.stringify(guestUser));
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('bm_token');
    localStorage.removeItem('bm_user');
    delete axios.defaults.headers.common['Authorization'];
  };

  return (
    <AuthContext.Provider value={{
      user, token,
      isAuthenticated: !!token,
      login, register, loginAsGuest, logout
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
