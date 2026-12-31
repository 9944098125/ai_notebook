import type { Metadata } from 'next';
import { Bell } from 'lucide-react';

import { PlaceholderPage } from '@/components/shared/placeholder-page';

export const metadata: Metadata = {
  title: 'Notifications',
};

export default function NotificationsPage() {
  return (
    <PlaceholderPage
      icon={Bell}
      title="Notifications"
      phaseLabel="Coming in Prompt 16"
      description="In-app updates, study reminders, and notification history will appear here. You can already configure category preferences in Settings."
      ctaLabel="Open Notification Settings"
      ctaHref="/settings?section=notifications"
    />
  );
}
