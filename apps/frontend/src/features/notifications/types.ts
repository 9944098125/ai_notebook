export type NotificationCategory = 'account_security' | 'workspace' | 'study' | 'system';

export interface NotificationItem {
  id: string;
  category: NotificationCategory;
  type: string;
  title: string;
  message: string;
  href: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface PaginatedNotificationsResponse {
  items: NotificationItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  unreadCount: number;
}
