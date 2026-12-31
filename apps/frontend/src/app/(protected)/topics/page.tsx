import type { Metadata } from 'next';

import { TopicsListView } from '@/features/topics/components/topics-list-view';

export const metadata: Metadata = {
  title: 'Topics',
};

export default function TopicsPage() {
  return <TopicsListView />;
}
