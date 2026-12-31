'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Globe, Loader2 } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { ApiClientError } from '@/lib/api-client';
import { updatePreferences } from '../api';
import { COMMON_TIMEZONES, detectBrowserTimezone, formatWithPreferences } from '../constants';
import { type RegionalFormValues, regionalSchema } from '../schemas';
import type { UserPreferences } from '../types';

interface RegionalSectionProps {
  preferences: UserPreferences['regional'];
  onUpdated: (next: UserPreferences) => void;
}

export function RegionalSection({ preferences, onUpdated }: RegionalSectionProps) {
  const [message, setMessage] = React.useState<{ ok: boolean; text: string } | null>(null);
  const detectedTz = React.useMemo(() => detectBrowserTimezone(), []);

  const timezoneChoices = React.useMemo(() => {
    const set = new Set<string>([...COMMON_TIMEZONES, detectedTz, preferences.timezone]);
    return Array.from(set).sort();
  }, [detectedTz, preferences.timezone]);

  const {
    control,
    handleSubmit,
    setValue,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<RegionalFormValues>({
    resolver: zodResolver(regionalSchema),
    defaultValues: preferences,
  });

  const watchedTimezone = useWatch({ control, name: 'timezone' }) ?? preferences.timezone;
  const watchedDateFormat = useWatch({ control, name: 'dateFormat' }) ?? preferences.dateFormat;
  const watchedTimeFormat = useWatch({ control, name: 'timeFormat' }) ?? preferences.timeFormat;
  const watchedLanguage = useWatch({ control, name: 'language' }) ?? preferences.language;
  const previewText = formatWithPreferences(new Date(), {
    timezone: watchedTimezone,
    dateFormat: watchedDateFormat,
    timeFormat: watchedTimeFormat,
  });

  const onSubmit = async (values: RegionalFormValues) => {
    setMessage(null);
    try {
      const updated = await updatePreferences({ regional: values });
      onUpdated(updated);
      reset(updated.regional);
      setMessage({ ok: true, text: 'Regional preferences saved.' });
    } catch (error) {
      setMessage({
        ok: false,
        text: error instanceof ApiClientError ? error.message : 'Failed to save regional settings.',
      });
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Globe className="size-4 text-primary" aria-hidden="true" />
          <CardTitle>Regional Preferences</CardTitle>
        </div>
        <CardDescription>
          Control how dates, times, and language settings are formatted across Souvenir.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
          {message ? (
            <div
              role={message.ok ? 'status' : 'alert'}
              className={
                message.ok
                  ? 'flex items-center gap-2 rounded-md border border-primary/30 bg-accent/60 px-3 py-2 text-sm'
                  : 'rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive'
              }
            >
              {message.ok ? (
                <CheckCircle2 className="size-4 text-primary" aria-hidden="true" />
              ) : null}
              {message.text}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="reg-tz">Timezone (IANA)</Label>
              {detectedTz !== watchedTimezone ? (
                <button
                  type="button"
                  onClick={() => setValue('timezone', detectedTz, { shouldDirty: true })}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Use detected ({detectedTz})
                </button>
              ) : null}
            </div>
            <Select
              id="reg-tz"
              value={watchedTimezone}
              onValueChange={(val) => setValue('timezone', val, { shouldDirty: true })}
              options={timezoneChoices.map((tz) => ({ value: tz, label: tz }))}
              disabled={isSubmitting}
              ariaLabel="Timezone (IANA)"
            />
            {errors.timezone ? (
              <p className="text-xs text-destructive">{errors.timezone.message}</p>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="reg-dateFormat">Date format</Label>
              <Select
                id="reg-dateFormat"
                value={watchedDateFormat}
                onValueChange={(val) =>
                  setValue('dateFormat', val as RegionalFormValues['dateFormat'], {
                    shouldDirty: true,
                  })
                }
                options={[
                  { value: 'DD MMM YYYY', label: 'DD MMM YYYY (e.g. 21st Jun 2026)' },
                  { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD' },
                  { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY' },
                  { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY' },
                ]}
                disabled={isSubmitting}
                ariaLabel="Date format"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-timeFormat">Time format</Label>
              <Select
                id="reg-timeFormat"
                value={watchedTimeFormat}
                onValueChange={(val) =>
                  setValue('timeFormat', val as RegionalFormValues['timeFormat'], {
                    shouldDirty: true,
                  })
                }
                options={[
                  { value: '12h', label: '12-hour (AM/PM)' },
                  { value: '24h', label: '24-hour' },
                ]}
                disabled={isSubmitting}
                ariaLabel="Time format"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reg-language">Language</Label>
            <Select
              id="reg-language"
              value={watchedLanguage}
              onValueChange={(val) =>
                setValue('language', val as RegionalFormValues['language'], {
                  shouldDirty: true,
                })
              }
              options={[{ value: 'en', label: 'English (launch language)' }]}
              disabled={isSubmitting}
              ariaLabel="Language"
            />
            <p className="text-xs text-muted-foreground">
              Additional languages (including Telugu) will be added in a future localization phase.
            </p>
          </div>

          <div className="rounded-lg border border-border/70 bg-background/60 p-3 text-sm">
            <span className="text-xs text-muted-foreground">Preview: </span>
            <span className="font-mono text-xs font-medium">{previewText}</span>
          </div>

          <div className="flex items-center gap-2 pt-2">
            <Button type="submit" disabled={isSubmitting || !isDirty}>
              {isSubmitting ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              Save regional settings
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting || !isDirty}
              onClick={() => reset(preferences)}
            >
              Reset
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
