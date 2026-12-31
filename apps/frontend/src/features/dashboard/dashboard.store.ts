'use client';

import { create } from 'zustand';

import {
  DEFAULT_DASHBOARD_PREFERENCES,
  type DashboardSectionId,
  moveDashboardSection,
  toggleDashboardSection,
} from './constants';

interface DashboardUiState {
  isCustomizing: boolean;
  draftOrder: DashboardSectionId[];
  draftHidden: DashboardSectionId[];
  openCustomizer: (currentOrder: DashboardSectionId[], currentHidden: DashboardSectionId[]) => void;
  closeCustomizer: () => void;
  moveDraftSection: (fromIndex: number, toIndex: number) => void;
  toggleDraftVisibility: (id: DashboardSectionId) => void;
  restoreDraftDefaults: () => void;
}

/**
 * Holds ONLY transient dashboard customization UI state while editing.
 * Persisted dashboard preferences live in WorkspaceProvider (server-owned).
 */
export const useDashboardUiStore = create<DashboardUiState>((set) => ({
  isCustomizing: false,
  draftOrder: [...DEFAULT_DASHBOARD_PREFERENCES.sectionOrder],
  draftHidden: [...DEFAULT_DASHBOARD_PREFERENCES.hiddenSections],

  openCustomizer: (currentOrder, currentHidden) =>
    set({
      isCustomizing: true,
      draftOrder: [...currentOrder],
      draftHidden: [...currentHidden],
    }),

  closeCustomizer: () => set({ isCustomizing: false }),

  moveDraftSection: (fromIndex, toIndex) =>
    set((state) => ({
      draftOrder: moveDashboardSection(state.draftOrder, fromIndex, toIndex),
    })),

  toggleDraftVisibility: (id) =>
    set((state) => ({
      draftHidden: toggleDashboardSection(state.draftHidden, id),
    })),

  restoreDraftDefaults: () =>
    set({
      draftOrder: [...DEFAULT_DASHBOARD_PREFERENCES.sectionOrder],
      draftHidden: [...DEFAULT_DASHBOARD_PREFERENCES.hiddenSections],
    }),
}));
