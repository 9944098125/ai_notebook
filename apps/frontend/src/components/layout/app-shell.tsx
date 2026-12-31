import * as React from 'react';
import Link from 'next/link';
import { Feather } from 'lucide-react';

import { ThemeToggle } from '@/components/shared/theme-toggle';
import { Button } from '@/components/ui/button';
import { siteConfig } from '@/config/site';

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  return (
    <div className="paper-gradient relative flex min-h-svh flex-col">
      <div className="paper-grid pointer-events-none absolute inset-0 opacity-45 dark:opacity-25" />

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        Skip to content
      </a>

      <header className="relative z-10 border-b border-border/70 bg-background/75 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
              <Feather className="size-4" aria-hidden="true" />
            </span>
            <span className="font-serif text-xl font-medium tracking-tight">{siteConfig.name}</span>
          </Link>

          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link href="/login">Sign in</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/register">Get started</Link>
            </Button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main id="main-content" className="relative z-10 mx-auto w-full max-w-5xl flex-1 px-6 py-16">
        {children}
      </main>

      <footer className="relative z-10 border-t border-border/70 bg-background/60 backdrop-blur-xs">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-2 px-6 py-6 text-xs text-muted-foreground sm:flex-row">
          <span>{siteConfig.name} — Monorepo Technical Foundation</span>
          <span className="font-mono">Phase 1 · Ready for implementation</span>
        </div>
      </footer>
    </div>
  );
}
