import { apiDelete, apiGet, apiPatch, apiPost } from './client';
import { listOf } from './list';

export type AlertRule = {
  id: number;
  saved_search_id: number;
  name: string;
  enabled: boolean;
  created_at?: string;
};

export async function createAlert(savedSearchId: number, name: string) {
  return apiPost<AlertRule>('/api/alerts', { saved_search_id: savedSearchId, name });
}

export async function listAlerts(): Promise<AlertRule[]> {
  const data = await apiGet<unknown>('/api/alerts');
  return listOf<AlertRule>(data);
}

export async function setAlertEnabled(id: number, enabled: boolean) {
  return apiPatch<AlertRule>(`/api/alerts/${id}`, { enabled });
}

export async function deleteAlert(id: number) {
  return apiDelete(`/api/alerts/${id}`);
}
