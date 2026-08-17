import { apiDelete, apiGet, apiPost } from './client';
import { listOf } from './list';

export type SavedSearch = {
  id: number;
  name?: string;
  query: string;
  filters?: unknown;
  created_at?: string;
};

export async function createSavedSearch(name: string, query: string, filters?: unknown) {
  return apiPost<SavedSearch>('/api/saved-searches', { name, query, filters });
}

export async function listSavedSearches(): Promise<SavedSearch[]> {
  const data = await apiGet<unknown>('/api/saved-searches');
  return listOf<SavedSearch>(data);
}

export async function deleteSavedSearch(id: number) {
  return apiDelete(`/api/saved-searches/${id}`);
}
