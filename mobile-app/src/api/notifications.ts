import { apiGet, apiPatch } from './client';
import { listOf } from './list';

export type InboxNotification = {
  id: number;
  title?: string;
  body?: string;
  message?: string;
  is_read?: boolean | number;
  read?: boolean;
  created_at?: string;
};

export async function listNotifications(): Promise<InboxNotification[]> {
  const data = await apiGet<unknown>('/api/notifications');
  return listOf<InboxNotification>(data);
}

export async function markNotificationsRead(ids?: number[]) {
  return apiPatch('/api/notifications/read', ids ? { ids } : {});
}
