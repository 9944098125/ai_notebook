import type { Metadata } from 'next';

import { TopicDetailView } from '@/features/topics/components/topic-detail-view';

export const metadata: Metadata = {
  title: 'Topic Details',
};

export default async function TopicDetailPage({
  params,
}: {
  params: Promise<{ topicId: string }>;
}) {
  const { topicId } = await params;
  return <TopicDetailView topicId={topicId} />;
}
