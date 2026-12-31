'use client';

import { create } from 'zustand';

import { ONBOARDING_LAST_STEP_INDEX } from './constants';

interface OnboardingUiState {
  isOpen: boolean;
  stepIndex: number;
  open: (initialStep: number) => void;
  close: () => void;
  nextStep: () => void;
  prevStep: () => void;
  setStep: (step: number) => void;
}

function clampStep(step: number): number {
  if (!Number.isFinite(step)) return 0;
  return Math.max(0, Math.min(ONBOARDING_LAST_STEP_INDEX, Math.trunc(step)));
}

/**
 * Transient onboarding modal state only. Completion and resume progress
 * persist in the backend user preferences (`preferences.onboarding`).
 */
export const useOnboardingUiStore = create<OnboardingUiState>((set) => ({
  isOpen: false,
  stepIndex: 0,

  open: (initialStep) => set({ isOpen: true, stepIndex: clampStep(initialStep) }),
  close: () => set({ isOpen: false }),
  nextStep: () => set((state) => ({ stepIndex: clampStep(state.stepIndex + 1) })),
  prevStep: () => set((state) => ({ stepIndex: clampStep(state.stepIndex - 1) })),
  setStep: (step) => set({ stepIndex: clampStep(step) }),
}));
