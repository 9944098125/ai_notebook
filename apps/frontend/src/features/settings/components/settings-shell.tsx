'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Bell,
  FileText,
  Globe,
  Loader2,
  Mail,
  Palette,
  Shield,
  User as UserIcon,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { useWorkspace } from '@/features/workspace/workspace-provider';
import { AccountSection } from './account-section';
import { AppearanceSection } from './appearance-section';
import { EditorSection } from './editor-section';
import { NotificationsSection } from './notifications-section';
import { ProfileSection } from './profile-section';
import { RegionalSection } from './regional-section';
import { SecuritySection } from './security-section';

type SettingsSectionId =
  'profile' | 'account' | 'security' | 'appearance' | 'regional' | 'editor' | 'notifications';

const SECTIONS: ReadonlyArray<{
  id: SettingsSectionId;
  label: string;
  icon: typeof UserIcon;
}> = [
  { id: 'profile', label: 'Profile', icon: UserIcon },
  { id: 'account', label: 'Account', icon: Mail },
  { id: 'security', label: 'Security', icon: Shield },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'regional', label: 'Regional', icon: Globe },
  { id: 'editor', label: 'Editor', icon: FileText },
  { id: 'notifications', label: 'Notifications', icon: Bell },
];

const VALID_SECTION_IDS = new Set<string>(SECTIONS.map((s) => s.id));

export function SettingsShell() {
  const searchParams = useSearchParams();
  const { user, preferences, loading, error, reload, setUser, setPreferences } = useWorkspace();

  const initialSectionParam = searchParams.get('section');
  const initialSection: SettingsSectionId =
    initialSectionParam && VALID_SECTION_IDS.has(initialSectionParam)
      ? (initialSectionParam as SettingsSectionId)
      : 'profile';

  const [activeSection, setActiveSection] = React.useState<SettingsSectionId>(initialSection);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-muted-foreground" role="status">
        <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
        <span>Loading account settings…</span>
      </div>
    );
  }

  if (error || !user || !preferences) {
    return (
      <div
        role="alert"
        className="flex flex-col items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-6 text-sm text-destructive"
      >
        <p>{error ?? 'Unable to load settings.'}</p>
        <Button variant="outline" size="sm" onClick={() => void reload()}>
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="border-b border-border/70 pb-6">
        <h1 className="font-serif text-3xl font-medium tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your profile, security, appearance, and workspace preferences.
        </p>
      </div>

      <div className="grid gap-8 md:grid-cols-[210px_1fr]">
        <nav
          aria-label="Settings sections"
          className="flex gap-1 overflow-x-auto pb-2 md:flex-col md:overflow-visible md:pb-0"
        >
          {SECTIONS.map(({ id, label, icon: Icon }) => {
            const active = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveSection(id)}
                aria-current={active ? 'page' : undefined}
                className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                }`}
              >
                <Icon className="size-4" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="min-w-0">
          {activeSection === 'profile' ? (
            <ProfileSection
              user={user}
              onUserUpdated={setUser}
              onGoToAccount={() => setActiveSection('account')}
            />
          ) : null}
          {activeSection === 'account' ? (
            <AccountSection user={user} onUserUpdated={setUser} />
          ) : null}
          {activeSection === 'security' ? (
            <SecuritySection user={user} regional={preferences.regional} />
          ) : null}
          {activeSection === 'appearance' ? (
            <AppearanceSection preferences={preferences.appearance} onUpdated={setPreferences} />
          ) : null}
          {activeSection === 'regional' ? (
            <RegionalSection preferences={preferences.regional} onUpdated={setPreferences} />
          ) : null}
          {activeSection === 'editor' ? (
            <EditorSection preferences={preferences.editor} onUpdated={setPreferences} />
          ) : null}
          {activeSection === 'notifications' ? (
            <NotificationsSection
              preferences={preferences.notifications}
              onUpdated={setPreferences}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
