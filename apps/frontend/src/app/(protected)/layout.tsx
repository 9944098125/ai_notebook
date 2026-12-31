import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { WorkspaceShell } from '@/components/layout/workspace-shell';
import { WorkspaceProvider } from '@/features/workspace/workspace-provider';

const ACCESS_TOKEN_COOKIE = 'souvenir_access_token';
const CSRF_TOKEN_COOKIE = 'souvenir_csrf_token';

/**
 * Server-side route guard preventing unauthenticated access before protected UI
 * streams to the browser. Because `souvenir_refresh_token` is narrowly scoped to
 * `/api/auth`, checking `souvenir_access_token` or the session-lifetime
 * `souvenir_csrf_token` allows expired access tokens to refresh silently on load,
 * while fully signed-out requests redirect immediately to `/login`.
 */
export default async function ProtectedLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const hasAccess = Boolean(cookieStore.get(ACCESS_TOKEN_COOKIE)?.value);
  const hasSessionMarker = Boolean(cookieStore.get(CSRF_TOKEN_COOKIE)?.value);

  if (!hasAccess && !hasSessionMarker) {
    redirect('/login?next=/dashboard');
  }

  return (
    <WorkspaceProvider>
      <WorkspaceShell>{children}</WorkspaceShell>
    </WorkspaceProvider>
  );
}
