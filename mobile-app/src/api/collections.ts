import { apiDelete, apiGet, apiPatch, apiPost } from './client';
import { listOf } from './list';
import { Ad } from '../types';

export type Collection = {
  id: number;
  user_id?: number;
  name: string;
  created_at?: string;
};

export async function createCollection(name: string) {
  return apiPost<Collection>('/api/collections', { name });
}

export async function listCollections(): Promise<Collection[]> {
  const data = await apiGet<unknown>('/api/collections');
  return listOf<Collection>(data);
}

export async function renameCollection(id: number, name: string) {
  return apiPatch<Collection>(`/api/collections/${id}`, { name });
}

export async function deleteCollection(id: number) {
  return apiDelete(`/api/collections/${id}`);
}

export async function getCollection(id: number): Promise<{ collection: Collection; ads: Ad[]; count: number }> {
  return apiGet(`/api/collections/${id}`);
}

export async function addAdToCollection(id: number, adId: number) {
  return apiPost(`/api/collections/${id}/ads`, { ad_id: adId });
}

export async function removeAdFromCollection(id: number, adId: number) {
  return apiDelete(`/api/collections/${id}/ads/${adId}`);
}
