import type { Metadata } from 'next';

import { NotebooksListView } from '@/features/notebooks/components/notebooks-list-view';

export const metadata: Metadata = {
  title: 'Favorites',
};

export default function FavoritesPage() {
  return <NotebooksListView mode="favorites" />;
}
