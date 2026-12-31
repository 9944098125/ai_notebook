import type { Metadata } from 'next';
import { BarChart3 } from 'lucide-react';

import { PlaceholderPage } from '@/components/shared/placeholder-page';

export const metadata: Metadata = {
  title: 'Analytics',
};

export default function AnalyticsPage() {
  return (
    <PlaceholderPage
      icon={BarChart3}
      title="Analytics"
      phaseLabel="Coming in a future phase"
      description="Study streaks, topic progress insights, and writing activity summaries will appear here once topics and notebooks are available."
    />
  );
}
