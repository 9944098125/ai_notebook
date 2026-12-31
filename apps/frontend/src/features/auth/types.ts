import type { UserPreferences } from '@/features/settings/types';

export interface SafeUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  countryCode?: string;
  phone: string;
  bio?: string;
  profession?: string;
  avatar?: string;
  status: 'active' | 'disabled';
  preferences?: UserPreferences;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponse {
  user: SafeUser;
  sessionId: string;
}

export interface SessionItem {
  sessionId: string;
  isCurrent: boolean;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  userAgent?: string;
  ipAddress?: string;
  rememberMe: boolean;
}

export interface MessageResponse {
  message: string;
}

export interface RevokeSessionsResponse extends MessageResponse {
  revokedCount: number;
}
