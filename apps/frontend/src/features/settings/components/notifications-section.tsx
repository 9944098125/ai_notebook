'use client';

import * as React from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ApiClientError } from '@/lib/api-client';
import { updatePreferences } from '../api';
import type { UserPreferences } from '../types';

interface NotificationsSectionProps {
  preferences: UserPreferences['notifications'];
  onUpdated: (next: UserPreferences) => void;
}

const CATEGORIES: ReadonlyArray<{
  key: keyof UserPreferences['notifications'];
  label: string;
  description: string;
}> = [
  {
    key: 'inAppEnabled',
    label: 'In-app notifications',
    description: 'Show updates inside the Souvenir workspace once notifications are enabled.',
  },
  {
    key: 'emailEnabled',
    label: 'Email notifications',
    description:
      'Reserved preference; notification emails are not active. Password-reset emails remain transactional.',
  },
  {
    key: 'accountSecurityEnabled',
    label: 'Account & security alerts',
    description: 'Important alerts for sign-ins, password changes, and contact-detail updates.',
  },
  {
    key: 'productivityRemindersEnabled',
    label: 'Productivity reminders',
    description: 'Gentle prompts for pending tasks and notebook follow-ups.',
  },
  {
    key: 'studyRemindersEnabled',
    label: 'Study reminders',
    description: 'Scheduled revision reminders when study workflows launch.',
  },
];

export function NotificationsSection({ preferences, onUpdated }: NotificationsSectionProps) {
  const [draft, setDraft] = React.useState(preferences);
  const [saving, setSaving] = React.useState(false);
  const [message, setMessage] = React.useState<{ ok: boolean; text: string } | null>(null);

  const isDirty = JSON.stringify(draft) !== JSON.stringify(preferences);

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const updated = await updatePreferences({ notifications: draft });
      onUpdated(updated);
      setDraft(updated.notifications);
      setMessage({ ok: true, text: 'Notification preferences saved.' });
    } catch (error) {
      setMessage({
        ok: false,
        text: error instanceof ApiClientError ? error.message : 'Failed to save preferences.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Notification Preferences</CardTitle>
        <CardDescription>
          Choose which categories you want enabled. Delivery channels are configured in a later
          phase.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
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

        <div className="space-y-2.5">
          {CATEGORIES.map(({ key, label, description }) => (
            <label
              key={key}
              className="flex cursor-pointer items-start justify-between gap-4 rounded-lg border border-border/70 bg-background/60 p-3.5"
            >
              <div className="space-y-0.5">
                <p className="text-sm font-medium">{label}</p>
                <p className="text-xs text-muted-foreground">{description}</p>
              </div>
              <input
                type="checkbox"
                checked={draft[key]}
                onChange={(e) => setDraft({ ...draft, [key]: e.target.checked })}
                className="mt-1 size-4 shrink-0 accent-primary"
              />
            </label>
          ))}
        </div>

        <div className="flex items-center gap-2 pt-2">
          <Button type="button" onClick={handleSave} disabled={saving || !isDirty}>
            {saving ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
            Save notification preferences
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setDraft(preferences);
              setMessage(null);
            }}
            disabled={saving || !isDirty}
          >
            Reset
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
