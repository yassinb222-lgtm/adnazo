import { apiDelete, apiGet, apiPost } from './client';
import { listOf } from './list';

export type FollowedAdvertiser = {
  id?: number;
  advertiser_id?: number;
  name?: string;
};

export async function listFollowing(): Promise<FollowedAdvertiser[]> {
  const data = await apiGet<unknown>('/api/following');
  return listOf<FollowedAdvertiser>(data);
}

export async function followAdvertiser(advertiserId: number) {
  return apiPost(`/api/advertisers/${advertiserId}/follow`, {});
}

export async function unfollowAdvertiser(advertiserId: number) {
  return apiDelete(`/api/advertisers/${advertiserId}/follow`);
}
