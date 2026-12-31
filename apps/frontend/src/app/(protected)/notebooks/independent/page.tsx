import type { Metadata } from 'next';

import { NotebooksListView } from '@/features/notebooks/components/notebooks-list-view';

export const metadata: Metadata = {
  title: 'Independent Notebooks',
};

export default function IndependentNotebooksPage() {
  return <NotebooksListView mode="independent" />;
}
