'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, CheckCircle2, Sparkles, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { updatePreferences } from '@/features/settings/api';
import type { UserPreferences } from '@/features/settings/types';
import { ONBOARDING_LAST_STEP_INDEX, ONBOARDING_STEPS } from '../constants';
import { useOnboardingUiStore } from '../onboarding.store';

interface OnboardingModalProps {
  onPreferencesUpdated: (next: UserPreferences) => void;
}

export function OnboardingModal({ onPreferencesUpdated }: OnboardingModalProps) {
  const isOpen = useOnboardingUiStore((state) => state.isOpen);
  const stepIndex = useOnboardingUiStore((state) => state.stepIndex);
  const close = useOnboardingUiStore((state) => state.close);
  const nextStep = useOnboardingUiStore((state) => state.nextStep);
  const prevStep = useOnboardingUiStore((state) => state.prevStep);

  const [busy, setBusy] = React.useState(false);

  const persistProgress = React.useCallback(
    async (status: 'in_progress' | 'completed' | 'skipped', step: number) => {
      setBusy(true);
      try {
        const updated = await updatePreferences({
          onboarding: { status, currentStep: step },
        });
        onPreferencesUpdated(updated);
      } catch {
        // Keep UX responsive even if persistence temporarily fails.
      } finally {
        setBusy(false);
      }
    },
    [onPreferencesUpdated],
  );

  const handleCloseAndResumeLater = React.useCallback(async () => {
    await persistProgress('in_progress', stepIndex);
    close();
  }, [close, persistProgress, stepIndex]);

  const handleSkip = async () => {
    await persistProgress('skipped', stepIndex);
    close();
  };

  const handleNext = async () => {
    if (stepIndex >= ONBOARDING_LAST_STEP_INDEX) {
      await persistProgress('completed', ONBOARDING_LAST_STEP_INDEX);
      close();
      return;
    }
    const target = stepIndex + 1;
    nextStep();
    await persistProgress('in_progress', target);
  };

  const handleBack = () => {
    prevStep();
  };

  React.useEffect(() => {
    if (!isOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) {
        void handleCloseAndResumeLater();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, busy, handleCloseAndResumeLater]);

  if (!isOpen) return null;

  const step = ONBOARDING_STEPS[stepIndex] ?? ONBOARDING_STEPS[0]!;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === ONBOARDING_LAST_STEP_INDEX;
  const progressPct = Math.round(((stepIndex + 1) / ONBOARDING_STEPS.length) * 100);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-step-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-xl sm:p-8">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
            <Sparkles className="size-3.5" aria-hidden="true" />
            Step {stepIndex + 1} of {ONBOARDING_STEPS.length}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close and resume later"
            disabled={busy}
            onClick={handleCloseAndResumeLater}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <div
          className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="mt-6 space-y-3">
          <h2 id="onboarding-step-title" className="font-serif text-2xl font-medium tracking-tight">
            {step.title}
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">{step.description}</p>
          <div className="rounded-lg border border-border/70 bg-accent/45 p-3.5 text-xs leading-relaxed text-foreground">
            {step.highlight}
          </div>

          {step.ctaLabel && step.ctaHref ? (
            <Button
              asChild
              variant="outline"
              size="sm"
              className="mt-1"
              onClick={() => void handleCloseAndResumeLater()}
            >
              <Link href={step.ctaHref}>{step.ctaLabel}</Link>
            </Button>
          ) : null}
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
          <div className="flex items-center gap-2">
            {!isFirst ? (
              <Button type="button" variant="ghost" size="sm" onClick={handleBack} disabled={busy}>
                <ArrowLeft className="size-4" aria-hidden="true" />
                Back
              </Button>
            ) : null}
            <Button type="button" variant="ghost" size="sm" onClick={handleSkip} disabled={busy}>
              Skip tour
            </Button>
          </div>

          <Button type="button" size="sm" onClick={handleNext} disabled={busy}>
            {isLast ? (
              <>
                <CheckCircle2 className="size-4" aria-hidden="true" />
                Finish
              </>
            ) : (
              <>
                Next
                <ArrowRight className="size-4" aria-hidden="true" />
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
