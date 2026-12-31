'use client';

import * as React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';

import { applyAccentPreset } from '@/components/shared/theme-provider';
import { useAuthStore } from '@/features/auth/auth.store';
import type { SafeUser } from '@/features/auth/types';
import { fetchPreferences, fetchProfile } from '@/features/settings/api';
import type { UserPreferences } from '@/features/settings/types';

interface WorkspaceContextValue {
  user: SafeUser | null;
  preferences: UserPreferences | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  setUser: (user: SafeUser) => void;
  setPreferences: (preferences: UserPreferences) => void;
}

const WorkspaceContext = React.createContext<WorkspaceContextValue | null>(null);

/**
 * Single source of truth for authenticated workspace profile and preferences
 * fetched from the backend API. Prevents duplicate fetches or preference drift.
 */
export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { setTheme } = useTheme();
  const setSession = useAuthStore((state) => state.setSession);
  const sessionId = useAuthStore((state) => state.sessionId);

  const [user, setUserState] = React.useState<SafeUser | null>(null);
  const [preferences, setPreferencesState] = React.useState<UserPreferences | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const reload = React.useCallback(async () => {
    setError(null);
    try {
      const [profile, prefs] = await Promise.all([fetchProfile(), fetchPreferences()]);
      setUserState(profile);
      setPreferencesState(prefs);
      setSession(profile, sessionId ?? '');
      setTheme(prefs.appearance.theme);
      applyAccentPreset(prefs.appearance.accentColor);
    } catch {
      const next = encodeURIComponent(pathname || '/dashboard');
      router.replace(`/login?next=${next}`);
      setError('Unable to load your workspace.');
    } finally {
      setLoading(false);
    }
  }, [pathname, router, sessionId, setSession, setTheme]);

  React.useEffect(() => {
    let cancelled = false;
    Promise.all([fetchProfile(), fetchPreferences()])
      .then(([profile, prefs]) => {
        if (cancelled) return;
        setUserState(profile);
        setPreferencesState(prefs);
        setSession(profile, sessionId ?? '');
        setTheme(prefs.appearance.theme);
        applyAccentPreset(prefs.appearance.accentColor);
      })
      .catch(() => {
        if (cancelled) return;
        const next = encodeURIComponent(pathname || '/dashboard');
        router.replace(`/login?next=${next}`);
        setError('Unable to load your workspace.');
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
    // Run once when mounting the authenticated workspace shell.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setUser = React.useCallback(
    (next: SafeUser) => {
      setUserState(next);
      setSession(next, sessionId ?? '');
    },
    [sessionId, setSession],
  );

  const setPreferences = React.useCallback((next: UserPreferences) => {
    setPreferencesState(next);
  }, []);

  const value = React.useMemo<WorkspaceContextValue>(
    () => ({
      user,
      preferences,
      loading,
      error,
      reload,
      setUser,
      setPreferences,
    }),
    [user, preferences, loading, error, reload, setUser, setPreferences],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = React.useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used within a WorkspaceProvider');
  }
  return ctx;
}
