'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  Bell,
  BookOpen,
  Feather,
  FileText,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Sparkles,
  Star,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useTheme } from 'next-themes';

import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { isNavItemActive, WORKSPACE_NAV_ITEMS, type WorkspaceNavItem } from '@/config/navigation';
import { siteConfig } from '@/config/site';
import { useAuthStore } from '@/features/auth/auth.store';
import { countUnsyncedLocalDrafts } from '@/features/pages/persistence/draft-store';
import { GlobalAssistantPopup } from '@/features/assistant/components/global-assistant-popup';
import { GlobalSearchDialog } from '@/features/search/components/global-search-dialog';
import { updatePreferences } from '@/features/settings/api';
import type { ThemePreference } from '@/features/settings/types';
import { useWorkspace } from '@/features/workspace/workspace-provider';
import { useMounted } from '@/hooks/use-mounted';
import { cn } from '@/lib/utils';
import { useUiStore } from '@/stores/ui.store';

const NAV_ICONS: Record<WorkspaceNavItem['id'], typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  topics: FolderKanban,
  notebooks: BookOpen,
  independent_notebooks: FileText,
  favorites: Star,
  notifications: Bell,
  analytics: BarChart3,
  settings: Settings,
};

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const mounted = useMounted();
  const { theme, setTheme } = useTheme();
  const { user, preferences, setPreferences } = useWorkspace();
  const logout = useAuthStore((state) => state.logout);

  const isNavigationOpen = useUiStore((state) => state.isNavigationOpen);
  const setNavigationOpen = useUiStore((state) => state.setNavigationOpen);
  const sidebarCollapsed = useUiStore((state) => state.sidebarCollapsed);
  const toggleSidebarCollapsed = useUiStore((state) => state.toggleSidebarCollapsed);
  const hydrateSidebar = useUiStore((state) => state.hydrateSidebar);

  const [searchOpen, setSearchOpen] = React.useState(false);
  const [globalAiOpen, setGlobalAiOpen] = React.useState(false);
  const [logoutDraftCount, setLogoutDraftCount] = React.useState<number | null>(null);
  const [loggingOut, setLoggingOut] = React.useState(false);

  React.useEffect(() => {
    hydrateSidebar();
  }, [hydrateSidebar]);

  React.useEffect(() => {
    setNavigationOpen(false);
  }, [pathname, setNavigationOpen]);

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
        return;
      }
      if (event.key === 'Escape') {
        if (isNavigationOpen) setNavigationOpen(false);
        if (searchOpen) setSearchOpen(false);
        if (globalAiOpen) setGlobalAiOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isNavigationOpen, searchOpen, globalAiOpen, setNavigationOpen]);

  const handleThemeChange = async (nextTheme: ThemePreference) => {
    setTheme(nextTheme);
    if (!preferences) return;
    try {
      const updated = await updatePreferences({ appearance: { theme: nextTheme } });
      setPreferences(updated);
    } catch {
      // Keep local theme applied; settings page surfaces save errors.
    }
  };

  const performLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      setLogoutDraftCount(null);
      router.replace('/login');
    } finally {
      setLoggingOut(false);
    }
  };

  const handleLogout = async () => {
    const unsyncedCount = await countUnsyncedLocalDrafts(user?.id);
    if (unsyncedCount > 0) {
      setLogoutDraftCount(unsyncedCount);
      return;
    }
    await performLogout();
  };

  const initials = user
    ? `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toUpperCase()
    : 'S';

  const renderNavLinks = (collapsed: boolean) => (
    <ul className="space-y-1">
      {WORKSPACE_NAV_ITEMS.map((item) => {
        const Icon = NAV_ICONS[item.id];
        const active = isNavItemActive(pathname, item.href);
        return (
          <li key={item.id}>
            <Link
              href={item.href}
              aria-current={active ? 'page' : undefined}
              aria-label={collapsed ? item.label : undefined}
              title={collapsed ? item.label : undefined}
              className={cn(
                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                active
                  ? 'bg-accent text-accent-foreground'
                  : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                collapsed && 'justify-center px-2',
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              {collapsed ? null : <span className="truncate">{item.label}</span>}
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="paper-gradient relative flex h-svh overflow-hidden bg-background text-foreground">
      <div className="paper-grid pointer-events-none fixed inset-0 opacity-30 dark:opacity-20" />

      <a
        href="#workspace-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        Skip to content
      </a>

      {/* Desktop collapsible sidebar — closes completely to w-0 so the outlet uses full width */}
      <aside
        aria-label="Primary navigation"
        aria-hidden={sidebarCollapsed}
        className={cn(
          'relative z-20 hidden h-full shrink-0 flex-col overflow-hidden bg-card/75 backdrop-blur-md transition-[width] duration-200 lg:flex',
          sidebarCollapsed
            ? 'w-0 border-r-0 pointer-events-none'
            : 'w-64 border-r border-border/70',
        )}
      >
        <div className="flex h-16 w-64 items-center justify-between border-b border-border/70 px-4">
          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 overflow-hidden"
            aria-label={siteConfig.name}
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
              <Feather className="size-4" aria-hidden="true" />
            </span>
            <span className="truncate font-serif text-xl font-medium tracking-tight">
              {siteConfig.name}
            </span>
          </Link>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={toggleSidebarCollapsed}
            aria-label="Close sidebar"
            title="Close sidebar"
            className="size-8 shrink-0"
          >
            <PanelLeftClose className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <nav className="w-64 flex-1 overflow-y-auto p-3">{renderNavLinks(false)}</nav>

        <div className="w-64 border-t border-border/70 p-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={toggleSidebarCollapsed}
            aria-label="Close sidebar"
            title="Close sidebar"
            className="w-full justify-start gap-2"
          >
            <PanelLeftClose className="size-4" aria-hidden="true" />
            <span>Close sidebar</span>
          </Button>
        </div>
      </aside>

      {/* Mobile slide-over drawer */}
      {isNavigationOpen ? (
        <div className="fixed inset-0 z-40 flex lg:hidden" role="dialog" aria-modal="true">
          <button
            type="button"
            aria-label="Close navigation menu"
            className="fixed inset-0 bg-background/70 backdrop-blur-xs"
            onClick={() => setNavigationOpen(false)}
          />
          <aside
            aria-label="Mobile navigation"
            className="relative z-10 flex w-72 max-w-[82vw] flex-col border-r border-border bg-card shadow-xl"
          >
            <div className="flex h-16 items-center justify-between border-b border-border/70 px-4">
              <Link href="/dashboard" className="flex items-center gap-2.5">
                <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <Feather className="size-4" aria-hidden="true" />
                </span>
                <span className="font-serif text-xl font-medium tracking-tight">
                  {siteConfig.name}
                </span>
              </Link>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Close menu"
                onClick={() => setNavigationOpen(false)}
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3">{renderNavLinks(false)}</nav>
          </aside>
        </div>
      ) : null}

      {/* Main content area — fixed header + independently scrolling outlet */}
      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="z-30 flex h-16 shrink-0 items-center justify-between gap-1.5 border-b border-border/70 bg-background/80 px-2.5 backdrop-blur-md sm:gap-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Open navigation menu"
              className="size-8 shrink-0 sm:size-9 lg:hidden"
              onClick={() => setNavigationOpen(true)}
            >
              <Menu className="size-5" aria-hidden="true" />
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={sidebarCollapsed ? 'Open sidebar' : 'Close sidebar'}
              title={sidebarCollapsed ? 'Open sidebar' : 'Close sidebar'}
              className="hidden lg:inline-flex"
              onClick={toggleSidebarCollapsed}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="size-4" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="size-4" aria-hidden="true" />
              )}
            </Button>

            <Link
              href="/dashboard"
              className={cn('flex items-center gap-2', !sidebarCollapsed && 'lg:hidden')}
            >
              <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <Feather className="size-3.5" aria-hidden="true" />
              </span>
              <span className="font-serif text-lg font-medium">{siteConfig.name}</span>
            </Link>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Open global search"
              className="hidden h-9 w-64 cursor-pointer items-center justify-between rounded-lg border border-border/80 bg-card/70 px-3 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground sm:flex"
            >
              <span className="flex items-center gap-2">
                <Search className="size-3.5" aria-hidden="true" />
                <span>Search notes & topics…</span>
              </span>
              <kbd className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px]">
                ⌘K
              </kbd>
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Open global search"
              className="size-8 sm:hidden"
              onClick={() => setSearchOpen(true)}
            >
              <Search className="size-4" aria-hidden="true" />
            </Button>

            <Button
              type="button"
              variant={globalAiOpen ? 'secondary' : 'ghost'}
              size="icon"
              aria-label="Global AI Assistant"
              title="Global AI Assistant"
              className="size-8 sm:size-9"
              onClick={() => setGlobalAiOpen((prev) => !prev)}
            >
              <Sparkles className="size-4 text-primary" aria-hidden="true" />
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Notifications (coming soon)"
                >
                  <Bell className="size-4" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-72 p-3">
                <p className="text-sm font-medium">Notifications</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  In-app notifications and reminders are scheduled for a future phase. Your
                  notification preferences are already saved in Settings.
                </p>
                <Link
                  href="/notifications"
                  className="mt-2 inline-block text-xs font-medium text-primary hover:underline"
                >
                  Open Notifications page →
                </Link>
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline" size="icon" aria-label="Switch theme">
                  {mounted && theme === 'dark' ? (
                    <Moon className="size-4" aria-hidden="true" />
                  ) : mounted && theme === 'light' ? (
                    <Sun className="size-4" aria-hidden="true" />
                  ) : (
                    <Monitor className="size-4" aria-hidden="true" />
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => handleThemeChange('light')}>
                  <Sun className="size-4" aria-hidden="true" />
                  <span>Light</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleThemeChange('dark')}>
                  <Moon className="size-4" aria-hidden="true" />
                  <span>Dark</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleThemeChange('system')}>
                  <Monitor className="size-4" aria-hidden="true" />
                  <span>System</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Open user menu"
                  className="flex size-9 items-center justify-center overflow-hidden rounded-full border border-border bg-accent text-xs font-semibold text-accent-foreground transition-colors hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {user?.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={user.avatar}
                      alt={`${user.firstName} ${user.lastName}`}
                      className="size-full object-cover"
                    />
                  ) : (
                    initials
                  )}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                {user ? (
                  <div className="border-b border-border/70 px-2.5 py-2">
                    <p className="truncate text-sm font-medium">
                      {user.firstName} {user.lastName}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                  </div>
                ) : null}
                <DropdownMenuItem asChild>
                  <Link href="/settings?section=profile">
                    <UserIcon className="size-4" aria-hidden="true" />
                    <span>Profile</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/settings">
                    <Settings className="size-4" aria-hidden="true" />
                    <span>Settings</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleLogout}>
                  <LogOut className="size-4" aria-hidden="true" />
                  <span>Logout</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main
          id="workspace-main"
          className="w-full flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8"
        >
          {children}
        </main>
      </div>

      <GlobalSearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
      <GlobalAssistantPopup open={globalAiOpen} onClose={() => setGlobalAiOpen(false)} />
      <ConfirmDialog
        open={logoutDraftCount !== null}
        title="Unsaved changes on this device"
        description={
          logoutDraftCount === 1
            ? 'You have 1 unsynchronized notebook draft that has not been saved to the server yet. Signing out will keep it preserved locally for your account until you sign back in.'
            : `You have ${logoutDraftCount ?? 0} unsynchronized notebook drafts that have not been saved to the server yet. Signing out will keep them preserved locally for your account until you sign back in.`
        }
        confirmLabel="Sign out & keep drafts"
        cancelLabel="Stay signed in"
        busy={loggingOut}
        onConfirm={() => void performLogout()}
        onCancel={() => setLogoutDraftCount(null)}
      />
    </div>
  );
}
