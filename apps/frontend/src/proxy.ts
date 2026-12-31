import { type NextRequest, NextResponse } from 'next/server';

import { env } from '@/config/env';

const ACCESS_TOKEN_COOKIE = 'souvenir_access_token';
const CSRF_TOKEN_COOKIE = 'souvenir_csrf_token';

const PROTECTED_PREFIXES = [
  '/dashboard',
  '/topics',
  '/notebooks',
  '/favorites',
  '/notifications',
  '/analytics',
  '/settings',
  '/account',
];

function isCrossOriginApi(request: NextRequest): boolean {
  try {
    return new URL(env.NEXT_PUBLIC_API_URL).origin !== request.nextUrl.origin;
  } catch {
    return false;
  }
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  if (!isProtected) {
    return NextResponse.next();
  }

  // When the API is hosted on a different origin (e.g. Vercel -> Railway), cookies belong
  // to the API origin and are invisible to Next.js edge middleware; client-side WorkspaceProvider
  // / ProtectedGate handles session verification via /api/auth/me with credentials: 'include'.
  if (isCrossOriginApi(request)) {
    return NextResponse.next();
  }

  const hasAccess = Boolean(request.cookies.get(ACCESS_TOKEN_COOKIE)?.value);
  const hasSessionMarker = Boolean(request.cookies.get(CSRF_TOKEN_COOKIE)?.value);

  if (!hasAccess && !hasSessionMarker) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.search = '';
    loginUrl.searchParams.set('next', `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/topics/:path*',
    '/notebooks/:path*',
    '/favorites/:path*',
    '/notifications/:path*',
    '/analytics/:path*',
    '/settings/:path*',
    '/account/:path*',
  ],
};
