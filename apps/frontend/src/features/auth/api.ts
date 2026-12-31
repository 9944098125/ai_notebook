import { apiRequest } from '@/lib/api-client';

import type { ForgotPasswordFormValues, LoginFormValues, RegisterFormValues } from './schemas';
import type { AuthResponse, MessageResponse, RevokeSessionsResponse, SessionItem } from './types';

export function registerUser(values: RegisterFormValues): Promise<AuthResponse> {
  return apiRequest<AuthResponse>('/auth/register', {
    method: 'POST',
    body: {
      firstName: values.firstName,
      lastName: values.lastName,
      email: values.email,
      countryCode: values.countryCode,
      phone: values.phone,
      password: values.password,
      confirmPassword: values.confirmPassword,
      bio: values.bio?.trim() || undefined,
      profession: values.profession?.trim() || undefined,
    },
  });
}

export function loginUser(values: LoginFormValues): Promise<AuthResponse> {
  return apiRequest<AuthResponse>('/auth/login', {
    method: 'POST',
    body:
      values.loginMode === 'phone'
        ? {
            countryCode: values.countryCode,
            phone: values.phone,
            password: values.password,
            rememberMe: Boolean(values.rememberMe),
          }
        : {
            identifier: values.identifier,
            password: values.password,
            rememberMe: Boolean(values.rememberMe),
          },
  });
}

export function refreshSession(): Promise<AuthResponse> {
  return apiRequest<AuthResponse>('/auth/refresh', {
    method: 'POST',
    skipRefresh: true,
  });
}

export function logoutUser(): Promise<MessageResponse> {
  return apiRequest<MessageResponse>('/auth/logout', {
    method: 'POST',
    skipRefresh: true,
  });
}

export function fetchCurrentUser(): Promise<AuthResponse> {
  return apiRequest<AuthResponse>('/auth/me');
}

export function fetchSessions(): Promise<SessionItem[]> {
  return apiRequest<SessionItem[]>('/auth/sessions');
}

export function revokeSessionById(sessionId: string): Promise<MessageResponse> {
  return apiRequest<MessageResponse>(`/auth/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
  });
}

export function revokeAllUserSessions(keepCurrent: boolean): Promise<RevokeSessionsResponse> {
  return apiRequest<RevokeSessionsResponse>(
    `/auth/sessions?keepCurrent=${keepCurrent ? 'true' : 'false'}`,
    {
      method: 'DELETE',
    },
  );
}

export function requestPasswordReset(values: ForgotPasswordFormValues): Promise<MessageResponse> {
  return apiRequest<MessageResponse>('/auth/forgot-password', {
    method: 'POST',
    body: values,
  });
}

export function submitPasswordReset(payload: {
  token: string;
  password: string;
  confirmPassword: string;
}): Promise<MessageResponse> {
  return apiRequest<MessageResponse>('/auth/reset-password', {
    method: 'POST',
    body: payload,
  });
}
