import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { authAPI, tokenStorage, type Admin, type TwoFactorChallenge } from '../lib/api';

type AuthContextType = {
  admin: Admin | null;
  loading: boolean;
  /** The password step: returns the challenge for the second step (there is no session yet). */
  signIn: (email: string, password: string) => Promise<TwoFactorChallenge>;
  /** Called once the second step returns a session. */
  completeSignIn: (session: { admin: Admin; token: string }) => void;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [admin, setAdmin] = useState<Admin | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Nothing is kept in localStorage: on load, the httpOnly refresh cookie (if any) is
    // exchanged for an in-memory access token, then the profile is loaded.
    const initAuth = async () => {
      try {
        await authAPI.refreshToken();
        const admin = await authAPI.getProfile();
        setAdmin(admin);
      } catch {
        tokenStorage.clear();
        setAdmin(null);
      }
      setLoading(false);
    };

    initAuth();
  }, []);

  const signIn = (email: string, password: string) => authAPI.signIn(email, password);

  const completeSignIn = ({ admin, token }: { admin: Admin; token: string }) => {
    tokenStorage.setAccessToken(token);
    setAdmin(admin);
  };

  const signOut = async () => {
    try {
      // Ends this session on the server (revokes its refresh-token family).
      await authAPI.signOut();
    } finally {
      tokenStorage.clear();
      setAdmin(null);
    }
  };

  return (
    <AuthContext.Provider value={{ admin, loading, signIn, completeSignIn, signOut }}>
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
