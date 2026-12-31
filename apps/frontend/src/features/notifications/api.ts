import { apiRequest } from '@/lib/api-client';
import type {
  NotificationCategory,
  NotificationItem,
  PaginatedNotificationsResponse,
} from './types';

export function listNotifications(params: {
  page?: number;
  limit?: number;
  unreadOnly?: boolean;
  category?: NotificationCategory | 'all';
}): Promise<PaginatedNotificationsResponse> {
  const qs = new URLSearchParams();
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.unreadOnly) qs.set('unreadOnly', 'true');
  if (params.category && params.category !== 'all') qs.set('category', params.category);
  const query = qs.toString();
  return apiRequest<PaginatedNotificationsResponse>(`/notifications${query ? `?${query}` : ''}`);
}

export function fetchUnreadNotificationCount(): Promise<{ unreadCount: number }> {
  return apiRequest<{ unreadCount: number }>('/notifications/unread-count');
}

export function markNotificationRead(notificationId: string): Promise<NotificationItem> {
  return apiRequest<NotificationItem>(`/notifications/${notificationId}/read`, {
    method: 'PATCH',
  });
}

export function markAllNotificationsRead(): Promise<{ updatedCount: number; unreadCount: number }> {
  return apiRequest<{ updatedCount: number; unreadCount: number }>('/notifications/read-all', {
    method: 'PATCH',
  });
}

export function deleteNotification(notificationId: string): Promise<{ deletedId: string }> {
  return apiRequest<{ deletedId: string }>(`/notifications/${notificationId}`, {
    method: 'DELETE',
  });
}
