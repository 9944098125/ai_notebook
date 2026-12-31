import type { SafeUser } from '@/features/auth/types';
import { apiRequest } from '@/lib/api-client';

import type {
  ChangeEmailFormValues,
  ChangePasswordFormValues,
  ChangePhoneFormValues,
  ProfileFormValues,
} from './schemas';
import type { ContactUpdateResponse, UserPreferences } from './types';

export function fetchProfile(): Promise<SafeUser> {
  return apiRequest<SafeUser>('/users/me');
}

export function updateProfile(values: ProfileFormValues): Promise<SafeUser> {
  return apiRequest<SafeUser>('/users/me', {
    method: 'PATCH',
    body: {
      firstName: values.firstName,
      lastName: values.lastName,
      profession: values.profession ?? '',
      bio: values.bio ?? '',
    },
  });
}

export function changeEmail(values: ChangeEmailFormValues): Promise<ContactUpdateResponse> {
  return apiRequest<ContactUpdateResponse>('/users/me/email', {
    method: 'PATCH',
    body: values,
  });
}

export function changePhone(values: ChangePhoneFormValues): Promise<ContactUpdateResponse> {
  return apiRequest<ContactUpdateResponse>('/users/me/phone', {
    method: 'PATCH',
    body: values,
  });
}

export function changePassword(values: ChangePasswordFormValues): Promise<ContactUpdateResponse> {
  return apiRequest<ContactUpdateResponse>('/users/me/password', {
    method: 'PATCH',
    body: values,
  });
}

export function fetchPreferences(): Promise<UserPreferences> {
  return apiRequest<UserPreferences>('/users/me/preferences');
}

export function updatePreferences(
  patch: Partial<{
    appearance: Partial<UserPreferences['appearance']>;
    regional: Partial<UserPreferences['regional']>;
    editor: Partial<UserPreferences['editor']>;
    notifications: Partial<UserPreferences['notifications']>;
    dashboard: Partial<UserPreferences['dashboard']>;
    onboarding: Partial<UserPreferences['onboarding']>;
    privacy: Partial<NonNullable<UserPreferences['privacy']>>;
  }>,
): Promise<UserPreferences> {
  return apiRequest<UserPreferences>('/users/me/preferences', {
    method: 'PATCH',
    body: patch,
  });
}

export function uploadAvatarFile(file: File): Promise<SafeUser> {
  const formData = new FormData();
  formData.append('avatar', file);
  return apiRequest<SafeUser>('/users/me/avatar', {
    method: 'POST',
    body: formData,
  });
}

export function deleteAvatar(): Promise<SafeUser> {
  return apiRequest<SafeUser>('/users/me/avatar', {
    method: 'DELETE',
  });
}
