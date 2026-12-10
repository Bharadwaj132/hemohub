import { createContext, useContext } from 'react';
import type { SessionUser } from '../api/types';
import type { LanguageCode } from '../i18n';

export interface AuthContextValue {
  user: SessionUser | null;
  token: string | null;
  loading: boolean;
  liveBanner: string | null;
  dismissBanner: () => void;
  setSession: (token: string, user: SessionUser) => void;
  refreshUser: () => Promise<void>;
  savePreferredLanguage: (code: LanguageCode) => void;
  signOut: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
