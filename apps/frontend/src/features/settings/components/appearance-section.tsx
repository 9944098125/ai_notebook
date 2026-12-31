'use client';

import * as React from 'react';
import { CheckCircle2, Loader2, Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';

import { applyAccentPreset } from '@/components/shared/theme-provider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ApiClientError } from '@/lib/api-client';
import { updatePreferences } from '../api';
import { ACCENT_OPTIONS } from '../constants';
import type { AccentPreset, ThemePreference, UserPreferences } from '../types';

interface AppearanceSectionProps {
  preferences: UserPreferences['appearance'];
  onUpdated: (next: UserPreferences) => void;
}

const THEME_OPTIONS: ReadonlyArray<{
  id: ThemePreference;
  label: string;
  icon: typeof Sun;
}> = [
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
  { id: 'system', label: 'System', icon: Monitor },
];

export function AppearanceSection({ preferences, onUpdated }: AppearanceSectionProps) {
  const { setTheme } = useTheme();
  const [selectedTheme, setSelectedTheme] = React.useState<ThemePreference>(preferences.theme);
  const [selectedAccent, setSelectedAccent] = React.useState<AccentPreset>(preferences.accentColor);
  const [saving, setSaving] = React.useState(false);
  const [message, setMessage] = React.useState<{ ok: boolean; text: string } | null>(null);

  const handleThemePick = (theme: ThemePreference) => {
    setSelectedTheme(theme);
    setTheme(theme);
  };

  const handleAccentPick = (accent: AccentPreset) => {
    setSelectedAccent(accent);
    applyAccentPreset(accent);
  };

  const isDirty = selectedTheme !== preferences.theme || selectedAccent !== preferences.accentColor;

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const updated = await updatePreferences({
        appearance: { theme: selectedTheme, accentColor: selectedAccent },
      });
      onUpdated(updated);
      setMessage({ ok: true, text: 'Appearance preferences saved.' });
    } catch (error) {
      setMessage({
        ok: false,
        text: error instanceof ApiClientError ? error.message : 'Failed to save appearance.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setSelectedTheme(preferences.theme);
    setSelectedAccent(preferences.accentColor);
    setTheme(preferences.theme);
    applyAccentPreset(preferences.accentColor);
    setMessage(null);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Appearance</CardTitle>
        <CardDescription>
          Choose your theme mode and curated accent color. Changes preview immediately and persist
          across devices once saved.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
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
          <h3 className="text-sm font-medium">Theme</h3>
          <div className="grid grid-cols-3 gap-3">
            {THEME_OPTIONS.map(({ id, label, icon: Icon }) => {
              const active = selectedTheme === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleThemePick(id)}
                  aria-pressed={active}
                  className={`flex flex-col items-center gap-2 rounded-lg border p-4 text-sm font-medium transition-colors ${
                    active
                      ? 'border-primary bg-accent text-accent-foreground'
                      : 'border-border bg-background/60 hover:border-primary/40'
                  }`}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2.5">
          <h3 className="text-sm font-medium">Accent Preset</h3>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {ACCENT_OPTIONS.map((preset) => {
              const active = selectedAccent === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleAccentPick(preset.id)}
                  aria-pressed={active}
                  className={`flex items-center gap-3 rounded-lg border p-3 text-left transition-colors ${
                    active
                      ? 'border-primary bg-accent/70'
                      : 'border-border bg-background/60 hover:border-primary/40'
                  }`}
                >
                  <span
                    className="size-6 shrink-0 rounded-full border border-black/10"
                    style={{ backgroundColor: preset.swatch }}
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-sm font-medium">{preset.label}</p>
                    <p className="text-xs text-muted-foreground">{preset.description}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2 pt-2">
          <Button type="button" onClick={handleSave} disabled={saving || !isDirty}>
            {saving ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
            Save appearance
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={handleReset}
            disabled={saving || !isDirty}
          >
            Reset
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
