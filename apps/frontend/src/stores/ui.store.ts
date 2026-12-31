'use client';

import { create } from 'zustand';

export const SIDEBAR_STORAGE_KEY = 'souvenir-sidebar-collapsed';

interface UiState {
  isNavigationOpen: boolean;
  sidebarCollapsed: boolean;
  setNavigationOpen: (open: boolean) => void;
  toggleNavigation: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebarCollapsed: () => void;
  hydrateSidebar: () => void;
}

function persistSidebarCollapsed(collapsed: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? '1' : '0');
  } catch {
    // Ignore storage access errors in restricted contexts.
  }
}

/**
 * UI-only navigation and sidebar store. Never stores auth tokens or server-owned user preferences.
 */
export const useUiStore = create<UiState>((set) => ({
  isNavigationOpen: false,
  sidebarCollapsed: false,

  setNavigationOpen: (open) => set({ isNavigationOpen: open }),
  toggleNavigation: () => set((state) => ({ isNavigationOpen: !state.isNavigationOpen })),

  setSidebarCollapsed: (collapsed) => {
    persistSidebarCollapsed(collapsed);
    set({ sidebarCollapsed: collapsed });
  },

  toggleSidebarCollapsed: () =>
    set((state) => {
      const next = !state.sidebarCollapsed;
      persistSidebarCollapsed(next);
      return { sidebarCollapsed: next };
    }),

  hydrateSidebar: () => {
    if (typeof window === 'undefined') return;
    try {
      const stored = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (stored === '1') {
        set({ sidebarCollapsed: true });
      }
    } catch {
      // Ignore storage access errors.
    }
  },
}));
