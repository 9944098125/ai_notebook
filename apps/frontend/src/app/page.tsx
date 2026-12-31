import { Layers, Server, ShieldCheck, Sparkles } from 'lucide-react';

import { AppShell } from '@/components/layout/app-shell';
import { FadeIn } from '@/components/shared/fade-in';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { siteConfig } from '@/config/site';

const foundationPillars = [
  {
    icon: Layers,
    title: 'Modular Architecture',
    description:
      'Clean pnpm workspace separating the Next.js App Router frontend and NestJS REST API backend with feature-first folders.',
  },
  {
    icon: Sparkles,
    title: 'Paper-Inspired UI System',
    description:
      'Tailwind CSS v4 tokens, shadcn/ui + Radix primitives, Motion transitions, and full light, dark, and system theme support.',
  },
  {
    icon: Server,
    title: 'Production Backend Core',
    description:
      'Strict TypeScript, Zod-validated configuration, MongoDB/Mongoose wiring, centralized error handling, logging, Swagger, and health checks.',
  },
  {
    icon: ShieldCheck,
    title: 'Security Baseline',
    description:
      'Public/private env isolation, security headers, strict CORS defaults, request correlation IDs, and bundle secret scanning.',
  },
] as const;

export default function HomePage() {
  return (
    <AppShell>
      <div className="mx-auto flex max-w-3xl flex-col gap-12">
        <FadeIn>
          <section className="space-y-6">
            <Badge>
              <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
              Foundation initialized
            </Badge>

            <h1 className="font-serif text-4xl font-medium tracking-tight text-balance sm:text-5xl">
              {siteConfig.name}
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              {siteConfig.description} This development shell confirms the monorepo, typography,
              theming, and architectural baseline are ready. Product features, authentication, and
              the editor will be built in subsequent phases.
            </p>
          </section>
        </FadeIn>

        <FadeIn delay={0.08}>
          <section aria-label="Foundation pillars" className="grid gap-4 sm:grid-cols-2">
            {foundationPillars.map(({ icon: Icon, title, description }) => (
              <Card key={title} className="transition-colors hover:border-primary/35">
                <CardHeader className="pb-3">
                  <div className="mb-2 flex size-9 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                    <Icon className="size-4" aria-hidden="true" />
                  </div>
                  <CardTitle>{title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription>{description}</CardDescription>
                </CardContent>
              </Card>
            ))}
          </section>
        </FadeIn>

        <FadeIn delay={0.14}>
          <section
            aria-label="Local development endpoints"
            className="rounded-xl border border-border/80 bg-card/80 p-6 backdrop-blur-xs"
          >
            <h2 className="text-sm font-semibold tracking-tight">Local Development Endpoints</h2>
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div className="rounded-lg border border-border/70 bg-background/70 px-4 py-3">
                <dt className="text-xs text-muted-foreground">Frontend Application</dt>
                <dd className="mt-1 font-mono text-xs sm:text-sm">{siteConfig.url}</dd>
              </div>
              <div className="rounded-lg border border-border/70 bg-background/70 px-4 py-3">
                <dt className="text-xs text-muted-foreground">Backend API Base</dt>
                <dd className="mt-1 font-mono text-xs sm:text-sm">{siteConfig.apiUrl}</dd>
              </div>
            </dl>
          </section>
        </FadeIn>
      </div>
    </AppShell>
  );
}
