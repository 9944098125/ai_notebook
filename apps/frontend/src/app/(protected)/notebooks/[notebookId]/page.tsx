import type { Metadata } from 'next';

import { NotebookDetailView } from '@/features/notebooks/components/notebook-detail-view';

export const metadata: Metadata = {
  title: 'Notebook Details',
};

export default async function NotebookDetailPage({
  params,
}: {
  params: Promise<{ notebookId: string }>;
}) {
  const { notebookId } = await params;
  return <NotebookDetailView notebookId={notebookId} />;
}
