import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';

import { WorkspaceShell } from '@/components/layout/workspace-shell';
import { env } from '@/config/env';
import { WorkspaceProvider } from '@/features/workspace/workspace-provider';

const ACCESS_TOKEN_COOKIE = 'souvenir_access_token';
const CSRF_TOKEN_COOKIE = 'souvenir_csrf_token';

async function isCrossOriginApiDeployment(): Promise<boolean> {
  try {
    const apiHost = new URL(env.NEXT_PUBLIC_API_URL).host;
    const reqHeaders = await headers();
    const appHost = reqHeaders.get('x-forwarded-host') ?? reqHeaders.get('host');
    if (appHost) {
      return apiHost !== appHost;
    }
    return new URL(env.NEXT_PUBLIC_API_URL).origin !== new URL(env.NEXT_PUBLIC_APP_URL).origin;
  } catch {
    return false;
  }
}

/**
 * Server-side route guard preventing unauthenticated access before protected UI
 * streams to the browser. In cross-origin deployments (e.g. Vercel -> Railway),
 * auth cookies belong to the API origin and are invisible to Next.js Server
 * Components, so `WorkspaceProvider` handles session verification via
 * `/api/users/me` with `credentials: 'include'`.
 */
export default async function ProtectedLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const crossOrigin = await isCrossOriginApiDeployment();

  if (!crossOrigin) {
    const cookieStore = await cookies();
    const hasAccess = Boolean(cookieStore.get(ACCESS_TOKEN_COOKIE)?.value);
    const hasSessionMarker = Boolean(cookieStore.get(CSRF_TOKEN_COOKIE)?.value);

    if (!hasAccess && !hasSessionMarker) {
      redirect('/login?next=/dashboard');
    }
  }

  return (
    <WorkspaceProvider>
      <WorkspaceShell>{children}</WorkspaceShell>
    </WorkspaceProvider>
  );
}
