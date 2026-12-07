import { createContext, useContext } from 'react';
import type { SessionUser } from '../api/types';

export interface AuthContextValue {
  user: SessionUser | null;
  token: string | null;
  loading: boolean;
  liveBanner: string | null;
  dismissBanner: () => void;
  setSession: (token: string, user: SessionUser) => void;
  refreshUser: () => Promise<void>;
  signOut: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
