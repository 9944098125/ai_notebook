import { Suspense } from 'react';
import type { Metadata } from 'next';

import { SettingsShell } from '@/features/settings/components/settings-shell';

export const metadata: Metadata = {
  title: 'Account Settings',
};

export default function AccountPage() {
  return (
    <Suspense fallback={<div className="min-h-[40svh]" />}>
      <SettingsShell />
    </Suspense>
  );
}
