import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Response } from 'express';

import { ACCESS_TOKEN_COOKIE, CSRF_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from '../auth.constants';

export interface AuthCookieBundle {
  accessToken: string;
  refreshToken: string;
  csrfToken: string;
  accessMaxAgeMs: number;
  refreshMaxAgeMs: number;
  rememberMe: boolean;
}

@Injectable()
export class CookieService {
  private readonly domain?: string;
  private readonly secure: boolean;
  private readonly sameSite: 'lax' | 'strict' | 'none';

  constructor(private readonly configService: ConfigService) {
    const rawDomain = this.configService.getOrThrow<string>('auth.cookieDomain').trim();
    // Host-only cookies are more reliable on localhost across browsers and CLI clients.
    this.domain =
      rawDomain && rawDomain !== 'localhost' && rawDomain !== '127.0.0.1' ? rawDomain : undefined;
    this.secure = this.configService.getOrThrow<boolean>('auth.cookieSecure');
    this.sameSite = this.configService.getOrThrow<'lax' | 'strict' | 'none'>('auth.cookieSameSite');
  }

  private baseOptions(path: string, httpOnly: boolean): CookieOptions {
    const options: CookieOptions = {
      httpOnly,
      secure: this.secure,
      sameSite: this.sameSite,
      path,
    };
    if (this.domain) {
      options.domain = this.domain;
    }
    return options;
  }

  setAuthCookies(res: Response, bundle: AuthCookieBundle): void {
    res.cookie(ACCESS_TOKEN_COOKIE, bundle.accessToken, {
      ...this.baseOptions('/', true),
      maxAge: bundle.accessMaxAgeMs,
    });

    const refreshOptions: CookieOptions = this.baseOptions('/api/auth', true);
    if (bundle.rememberMe) {
      refreshOptions.maxAge = bundle.refreshMaxAgeMs;
    }
    res.cookie(REFRESH_TOKEN_COOKIE, bundle.refreshToken, refreshOptions);

    // Double-submit CSRF cookie is intentionally readable by same-origin JS and bound
    // server-side to the active session's hashed CSRF token.
    const csrfOptions: CookieOptions = this.baseOptions('/', false);
    if (bundle.rememberMe) {
      csrfOptions.maxAge = bundle.refreshMaxAgeMs;
    }
    res.cookie(CSRF_TOKEN_COOKIE, bundle.csrfToken, csrfOptions);
    // Expose CSRF token in a CORS-exposed header for cross-origin frontends (e.g. Vercel -> Railway).
    res.setHeader('X-CSRF-Token', bundle.csrfToken);
  }

  clearAuthCookies(res: Response): void {
    res.clearCookie(ACCESS_TOKEN_COOKIE, this.baseOptions('/', true));
    res.clearCookie(REFRESH_TOKEN_COOKIE, this.baseOptions('/api/auth', true));
    res.clearCookie(CSRF_TOKEN_COOKIE, this.baseOptions('/', false));
  }
}
