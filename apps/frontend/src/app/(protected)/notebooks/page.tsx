import type { Metadata } from 'next';

import { NotebooksListView } from '@/features/notebooks/components/notebooks-list-view';

export const metadata: Metadata = {
  title: 'All Notebooks',
};

export default function NotebooksPage() {
  return <NotebooksListView mode="all" />;
}
