export interface WorkspaceNavItem {
  id:
    | 'dashboard'
    | 'topics'
    | 'notebooks'
    | 'independent_notebooks'
    | 'favorites'
    | 'notifications'
    | 'analytics'
    | 'assistant'
    | 'settings';
  label: string;
  href: string;
}

export const WORKSPACE_NAV_ITEMS: readonly WorkspaceNavItem[] = [
  { id: 'dashboard', label: 'Dashboard', href: '/dashboard' },
  { id: 'topics', label: 'Topics', href: '/topics' },
  { id: 'notebooks', label: 'All Notebooks', href: '/notebooks' },
  {
    id: 'independent_notebooks',
    label: 'Independent Notebooks',
    href: '/notebooks/independent',
  },
  { id: 'favorites', label: 'Favorites', href: '/favorites' },
  { id: 'notifications', label: 'Notifications', href: '/notifications' },
  { id: 'analytics', label: 'Analytics', href: '/analytics' },
  { id: 'assistant', label: 'AI Assistant', href: '/assistant' },
  { id: 'settings', label: 'Settings', href: '/settings' },
];

export function isNavItemActive(pathname: string, href: string): boolean {
  if (href === '/notebooks') {
    return (
      pathname === '/notebooks' ||
      (pathname.startsWith('/notebooks/') && !pathname.startsWith('/notebooks/independent'))
    );
  }
  if (href === '/settings') {
    return (
      pathname === '/settings' ||
      pathname.startsWith('/settings/') ||
      pathname === '/account' ||
      pathname.startsWith('/account/')
    );
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}
