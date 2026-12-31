import Link from 'next/link';
import { ArrowLeft, type LucideIcon } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

interface PlaceholderPageProps {
  icon: LucideIcon;
  title: string;
  description: string;
  phaseLabel: string;
  ctaLabel?: string;
  ctaHref?: string;
}

export function PlaceholderPage({
  icon: Icon,
  title,
  description,
  phaseLabel,
  ctaLabel = 'Back to Dashboard',
  ctaHref = '/dashboard',
}: PlaceholderPageProps) {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="space-y-2">
        <Badge variant="outline">{phaseLabel}</Badge>
        <h1 className="font-serif text-3xl font-medium tracking-tight">{title}</h1>
      </div>

      <Card>
        <CardContent className="flex flex-col items-start gap-4 p-8 sm:items-center sm:text-center">
          <div className="flex size-12 items-center justify-center rounded-xl bg-accent text-accent-foreground">
            <Icon className="size-6" aria-hidden="true" />
          </div>
          <p className="max-w-md text-sm leading-relaxed text-muted-foreground">{description}</p>
          <Button asChild variant="outline" size="sm" className="mt-1">
            <Link href={ctaHref}>
              <ArrowLeft className="size-4" aria-hidden="true" />
              {ctaLabel}
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
