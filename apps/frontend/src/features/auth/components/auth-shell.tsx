import * as React from 'react';
import Link from 'next/link';
import { Feather } from 'lucide-react';

import { FadeIn } from '@/components/shared/fade-in';
import { ThemeToggle } from '@/components/shared/theme-toggle';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { siteConfig } from '@/config/site';

interface AuthShellProps {
  title: string;
  description: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function AuthShell({ title, description, children, footer }: AuthShellProps) {
  return (
    <div className="paper-gradient relative flex min-h-svh flex-col">
      <div className="paper-grid pointer-events-none absolute inset-0 opacity-45 dark:opacity-25" />

      <a
        href="#auth-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        Skip to form
      </a>

      <header className="relative z-10 flex h-16 items-center justify-between px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
            <Feather className="size-4" aria-hidden="true" />
          </span>
          <span className="font-serif text-xl font-medium tracking-tight">{siteConfig.name}</span>
        </Link>
        <ThemeToggle />
      </header>

      <main
        id="auth-content"
        className="relative z-10 flex flex-1 items-center justify-center px-4 py-10 sm:px-6"
      >
        <FadeIn className="w-full max-w-md">
          <Card className="border-border/80 shadow-md">
            <CardHeader className="space-y-2 pb-4 text-center">
              <CardTitle className="font-serif text-3xl font-medium tracking-tight">
                {title}
              </CardTitle>
              <CardDescription>{description}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {children}
              {footer ? (
                <div className="border-t border-border/70 pt-4 text-center text-sm text-muted-foreground">
                  {footer}
                </div>
              ) : null}
            </CardContent>
          </Card>
        </FadeIn>
      </main>
    </div>
  );
}
