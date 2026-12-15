import { useQueryClient } from '@tanstack/react-query';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { apiFetch, getStoredToken, setStoredToken } from '../api/client';
import type { SessionUser } from '../api/types';
import {
  getCurrentLanguage,
  hasExplicitLanguageChoice,
  setAppLanguage,
  type LanguageCode,
} from '../i18n';
import { AuthContext } from './useAuth';

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState<boolean>(() => Boolean(getStoredToken()));
  const [liveBanner, setLiveBanner] = useState<string | null>(null);

  const signOut = useCallback(() => {
    setStoredToken(null);
    setToken(null);
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  const refreshUser = useCallback(async () => {
    const activeToken = getStoredToken();
    if (!activeToken) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await apiFetch<SessionUser>('/me');
      if (!hasExplicitLanguageChoice() && me.preferredLanguage && me.preferredLanguage !== 'en') {
        setAppLanguage(me.preferredLanguage);
      }
      setUser(me);
    } catch {
      signOut();
    } finally {
      setLoading(false);
    }
  }, [signOut]);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  // Live WebSocket subscription for public 15 km ticker updates + authenticated alerts/chat
  useEffect(() => {
    if (import.meta.env.MODE === 'test' || typeof window === 'undefined' || !('WebSocket' in window)) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = token
      ? `${protocol}//${window.location.host}/ws?token=${encodeURIComponent(token)}`
      : `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as {
          type: string;
          payload?: { title?: string; status?: string; contactRequestId?: string };
        };
        if (msg.type === 'notification:new') {
          if (msg.payload?.title) setLiveBanner(msg.payload.title);
          void queryClient.invalidateQueries({ queryKey: ['notifications'] });
          void refreshUser();
        } else if (msg.type === 'feed:updated') {
          void queryClient.invalidateQueries({ queryKey: ['feed'] });
          void queryClient.invalidateQueries({ queryKey: ['public-request'] });
        } else if (msg.type === 'request:updated' || msg.type === 'blood-request:updated') {
          void queryClient.invalidateQueries({ queryKey: ['blood-request'] });
          void queryClient.invalidateQueries({ queryKey: ['blood-requests'] });
          void queryClient.invalidateQueries({ queryKey: ['public-request'] });
          void queryClient.invalidateQueries({ queryKey: ['feed'] });
          void queryClient.invalidateQueries({ queryKey: ['requests'] });
          void queryClient.invalidateQueries({ queryKey: ['search'] });
          void queryClient.invalidateQueries({ queryKey: ['donor'] });
        } else if (msg.type === 'chat:message') {
          void queryClient.invalidateQueries({ queryKey: ['chat'] });
        }
      } catch {
        // Ignore malformed socket frames
      }
    };

    return () => {
      ws.close();
    };
  }, [token, queryClient, refreshUser]);

  const setSession = useCallback(
    (nextToken: string, nextUser: SessionUser) => {
      setStoredToken(nextToken);
      setToken(nextToken);
      let resolvedUser = nextUser;
      if (hasExplicitLanguageChoice()) {
        const chosen = getCurrentLanguage();
        if (chosen !== nextUser.preferredLanguage) {
          resolvedUser = { ...nextUser, preferredLanguage: chosen };
          void apiFetch('/me', {
            method: 'PATCH',
            body: JSON.stringify({ preferredLanguage: chosen }),
          }).catch(() => {
            /* ignore offline or transient save error */
          });
        }
      } else if (nextUser.preferredLanguage && nextUser.preferredLanguage !== 'en') {
        setAppLanguage(nextUser.preferredLanguage);
      }
      setUser(resolvedUser);
      setLoading(false);
      void queryClient.invalidateQueries();
    },
    [queryClient],
  );

  const savePreferredLanguage = useCallback(
    (code: LanguageCode) => {
      setAppLanguage(code);
      if (user) {
        setUser((prev) => (prev ? { ...prev, preferredLanguage: code } : prev));
        void apiFetch('/me', {
          method: 'PATCH',
          body: JSON.stringify({ preferredLanguage: code }),
        }).catch(() => {
          /* ignore offline or transient save error */
        });
      }
    },
    [user],
  );

  const dismissBanner = useCallback(() => setLiveBanner(null), []);

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      liveBanner,
      dismissBanner,
      setSession,
      refreshUser,
      savePreferredLanguage,
      signOut,
    }),
    [user, token, loading, liveBanner, dismissBanner, setSession, refreshUser, savePreferredLanguage, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
