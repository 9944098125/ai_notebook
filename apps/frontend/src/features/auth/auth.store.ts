'use client';

import { create } from 'zustand';

import { cleanupSyncedUserDrafts } from '@/features/pages/persistence/draft-store';
import { fetchCurrentUser, logoutUser } from './api';
import type { SafeUser } from './types';

export type AuthStatus = 'idle' | 'loading' | 'authenticated' | 'unauthenticated';

interface AuthState {
  user: SafeUser | null;
  sessionId: string | null;
  status: AuthStatus;
  setSession: (user: SafeUser, sessionId: string) => void;
  clearSession: () => void;
  restoreSession: () => Promise<boolean>;
  logout: () => Promise<void>;
}

/**
 * Stores ONLY non-sensitive UI auth state and safe user metadata in memory.
 * Authentication tokens remain strictly inside HTTP-only cookies.
 */
export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  sessionId: null,
  status: 'idle',

  setSession: (user, sessionId) =>
    set({
      user,
      sessionId,
      status: 'authenticated',
    }),

  clearSession: () =>
    set({
      user: null,
      sessionId: null,
      status: 'unauthenticated',
    }),

  restoreSession: async () => {
    set({ status: 'loading' });
    try {
      const data = await fetchCurrentUser();
      set({
        user: data.user,
        sessionId: data.sessionId,
        status: 'authenticated',
      });
      return true;
    } catch {
      set({
        user: null,
        sessionId: null,
        status: 'unauthenticated',
      });
      return false;
    }
  },

  logout: async () => {
    let activeUserId: string | undefined;
    set((state) => {
      activeUserId = state.user?.id;
      return state;
    });
    try {
      await logoutUser();
    } finally {
      // Preserve unsynchronized/conflict drafts; clean only already-synced records.
      await cleanupSyncedUserDrafts(activeUserId);
      set({
        user: null,
        sessionId: null,
        status: 'unauthenticated',
      });
    }
  },
}));
