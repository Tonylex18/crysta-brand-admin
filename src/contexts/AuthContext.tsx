import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { authAPI, tokenStorage, type Admin } from '../lib/api';

type AuthContextType = {
  admin: Admin | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [admin, setAdmin] = useState<Admin | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const initAuth = async () => {
      if (tokenStorage.getAccessToken() || tokenStorage.getRefreshToken()) {
        try {
          // An expired access token is refreshed transparently by the API interceptor.
          const admin = await authAPI.getProfile();
          setAdmin(admin);
        } catch {
          tokenStorage.clear();
          setAdmin(null);
        }
      }
      setLoading(false);
    };

    initAuth();
  }, []);

  const signIn = async (email: string, password: string) => {
    const { admin, token, refreshToken } = await authAPI.signIn(email, password);
    tokenStorage.setTokens(token, refreshToken);
    setAdmin(admin);
  };

  const signOut = async () => {
    try {
      // Revokes every refresh token for this admin on the server.
      await authAPI.signOut();
    } finally {
      tokenStorage.clear();
      setAdmin(null);
    }
  };

  return (
    <AuthContext.Provider value={{ admin, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
