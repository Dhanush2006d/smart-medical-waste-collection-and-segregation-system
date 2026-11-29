import React, { createContext, useContext, useState, useEffect } from 'react';
import { api } from '../services/api';
import { AuthUser } from '../types';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(() => {
    const saved = localStorage.getItem('biotrackrx_user');
    return saved ? (JSON.parse(saved) as AuthUser) : null;
  });
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem('biotrackrx_token')
  );
  const [loading, setLoading] = useState<boolean>(Boolean(localStorage.getItem('biotrackrx_token')));

  useEffect(() => {
    const verify = async () => {
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const res = await api.get('/auth/me');
        const verifiedUser = res.data.data as AuthUser;
        setUser(verifiedUser);
        localStorage.setItem('biotrackrx_user', JSON.stringify(verifiedUser));
      } catch {
        setToken(null);
        setUser(null);
        localStorage.removeItem('biotrackrx_token');
        localStorage.removeItem('biotrackrx_user');
      } finally {
        setLoading(false);
      }
    };
    verify();
  }, [token]);

  const login = async (email: string, password: string): Promise<AuthUser> => {
    const res = await api.post('/auth/login', { email, password });
    const { token: newToken, user: loggedUser } = res.data.data as {
      token: string;
      user: AuthUser;
    };
    localStorage.setItem('biotrackrx_token', newToken);
    localStorage.setItem('biotrackrx_user', JSON.stringify(loggedUser));
    setToken(newToken);
    setUser(loggedUser);
    return loggedUser;
  };

  const logout = () => {
    localStorage.removeItem('biotrackrx_token');
    localStorage.removeItem('biotrackrx_user');
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};
