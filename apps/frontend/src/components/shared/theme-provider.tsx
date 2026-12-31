'use client';

import * as React from 'react';
import { MotionConfig } from 'motion/react';
import { ThemeProvider as NextThemesProvider } from 'next-themes';

export const ACCENT_STORAGE_KEY = 'souvenir-accent';
export const VALID_ACCENTS = ['sage', 'indigo', 'amber', 'rose', 'slate'] as const;

export function applyAccentPreset(accent: string): void {
  if (typeof document === 'undefined') return;
  const normalized = (VALID_ACCENTS as readonly string[]).includes(accent) ? accent : 'sage';
  document.documentElement.dataset.accent = normalized;
  try {
    window.localStorage.setItem(ACCENT_STORAGE_KEY, normalized);
  } catch {
    // Ignore storage errors (e.g., restricted browser contexts).
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(ACCENT_STORAGE_KEY);
      document.documentElement.dataset.accent =
        saved && (VALID_ACCENTS as readonly string[]).includes(saved) ? saved : 'sage';
    } catch {
      document.documentElement.dataset.accent = 'sage';
    }
  }, []);

  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      storageKey="souvenir-theme"
    >
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </NextThemesProvider>
  );
}
