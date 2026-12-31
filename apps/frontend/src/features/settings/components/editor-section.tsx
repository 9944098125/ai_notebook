'use client';

import * as React from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { ApiClientError } from '@/lib/api-client';
import { updatePreferences } from '../api';
import type { UserPreferences } from '../types';

interface EditorSectionProps {
  preferences: UserPreferences['editor'];
  onUpdated: (next: UserPreferences) => void;
}

export function EditorSection({ preferences, onUpdated }: EditorSectionProps) {
  const [draft, setDraft] = React.useState(preferences);
  const [saving, setSaving] = React.useState(false);
  const [message, setMessage] = React.useState<{ ok: boolean; text: string } | null>(null);

  const isDirty = JSON.stringify(draft) !== JSON.stringify(preferences);

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const updated = await updatePreferences({ editor: draft });
      onUpdated(updated);
      setDraft(updated.editor);
      setMessage({ ok: true, text: 'Editor defaults saved for future notebooks.' });
    } catch (error) {
      setMessage({
        ok: false,
        text: error instanceof ApiClientError ? error.message : 'Failed to save editor defaults.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Editor Preferences</CardTitle>
        <CardDescription>
          Default settings applied when adding new pages and opening the notebook editor.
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

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="ed-bg">Default page background</Label>
            <Select
              id="ed-bg"
              value={draft.defaultPageBackground}
              onValueChange={(val) =>
                setDraft({
                  ...draft,
                  defaultPageBackground: val as typeof draft.defaultPageBackground,
                })
              }
              options={[
                { value: 'blank', label: 'Blank' },
                { value: 'lined', label: 'Lined' },
                { value: 'grid', label: 'Grid' },
                { value: 'dotted', label: 'Dotted (uses Grid until dotted paper launches)' },
              ]}
              ariaLabel="Default page background"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ed-size">Default page size</Label>
            <Select
              id="ed-size"
              value={draft.defaultPageSize}
              onValueChange={(val) =>
                setDraft({
                  ...draft,
                  defaultPageSize: val as typeof draft.defaultPageSize,
                })
              }
              options={[
                { value: 'a4', label: 'A4' },
                { value: 'letter', label: 'Letter' },
                { value: 'a5', label: 'A5' },
              ]}
              ariaLabel="Default page size"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ed-orientation">Default orientation</Label>
            <Select
              id="ed-orientation"
              value={draft.defaultOrientation}
              onValueChange={(val) =>
                setDraft({
                  ...draft,
                  defaultOrientation: val as typeof draft.defaultOrientation,
                })
              }
              options={[
                { value: 'portrait', label: 'Portrait' },
                { value: 'landscape', label: 'Landscape' },
              ]}
              ariaLabel="Default orientation"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ed-theme">Preferred editor theme</Label>
            <Select
              id="ed-theme"
              value={draft.preferredEditorTheme}
              onValueChange={(val) =>
                setDraft({
                  ...draft,
                  preferredEditorTheme: val as typeof draft.preferredEditorTheme,
                })
              }
              options={[
                { value: 'match-app', label: 'Match app theme' },
                { value: 'paper', label: 'Paper' },
                { value: 'sepia', label: 'Sepia' },
                { value: 'night', label: 'Night' },
              ]}
              ariaLabel="Preferred editor theme"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ed-textSize">Preferred text size</Label>
            <Select
              id="ed-textSize"
              value={draft.preferredTextSize}
              onValueChange={(val) =>
                setDraft({
                  ...draft,
                  preferredTextSize: val as typeof draft.preferredTextSize,
                })
              }
              options={[
                { value: 'small', label: 'Small' },
                { value: 'medium', label: 'Medium' },
                { value: 'large', label: 'Large' },
              ]}
              ariaLabel="Preferred text size"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ed-toolbar">Toolbar behavior</Label>
            <Select
              id="ed-toolbar"
              value={draft.preferredToolbarBehavior}
              onValueChange={(val) =>
                setDraft({
                  ...draft,
                  preferredToolbarBehavior: val as typeof draft.preferredToolbarBehavior,
                })
              }
              options={[
                { value: 'fixed', label: 'Fixed' },
                { value: 'floating', label: 'Floating' },
                { value: 'minimal', label: 'Minimal' },
              ]}
              ariaLabel="Toolbar behavior"
            />
          </div>
        </div>

        <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border/70 bg-background/60 p-3 text-sm">
          <input
            type="checkbox"
            checked={draft.thumbnailSidebarVisible}
            onChange={(e) => setDraft({ ...draft, thumbnailSidebarVisible: e.target.checked })}
            className="mt-0.5 size-4 accent-primary"
          />
          <span>Show page thumbnail sidebar by default</span>
        </label>

        <div className="flex items-center gap-2 pt-2">
          <Button type="button" onClick={handleSave} disabled={saving || !isDirty}>
            {saving ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
            Save editor preferences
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
