import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

import { AppShell } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <AppShell>
      <div className="mx-auto flex max-w-md flex-col items-start gap-4 py-12">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">404</p>
        <h1 className="font-serif text-3xl font-medium tracking-tight">Page not found</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          The page you requested does not exist or has been moved.
        </p>
        <Button asChild variant="outline" className="mt-2">
          <Link href="/">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to home
          </Link>
        </Button>
      </div>
    </AppShell>
  );
}
