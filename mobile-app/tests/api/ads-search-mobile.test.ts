/** @jest-environment node */

jest.mock('../../src/api/client', () => ({
  apiGet: jest.fn(),
  apiPost: jest.fn(),
  mobileGet: jest.fn()
}));

import { getAds, getFeaturedAds, getFavorites, addFavorite, getAdById } from '../../src/api/ads';
import { searchAds, getCategories, getCountries } from '../../src/api/search';
import { getPushStatus } from '../../src/api/mobile';
import { apiGet, apiPost, mobileGet } from '../../src/api/client';

describe('ads api', () => {
  beforeEach(() => jest.clearAllMocks());

  test('getAds fetches ads list', async () => {
    (apiGet as jest.Mock).mockResolvedValue([{ id: 1, title: 'Ad' }]);
    const result = await getAds({ country: 'Morocco' });
    expect(apiGet).toHaveBeenCalledWith('/api/ads', { params: { country: 'Morocco' } });
    expect(result).toHaveLength(1);
  });

  test('getFeaturedAds with limit', async () => {
    (apiGet as jest.Mock).mockResolvedValue([]);
    await getFeaturedAds(12);
    expect(apiGet).toHaveBeenCalledWith('/api/featured-ads', { params: { limit: 12 } });
  });

  test('getFavorites', async () => {
    (apiGet as jest.Mock).mockResolvedValue([]);
    await getFavorites();
    expect(apiGet).toHaveBeenCalledWith('/api/favorites');
  });

  test('addFavorite posts ad_id', async () => {
    await addFavorite(5);
    expect(apiPost).toHaveBeenCalledWith('/api/favorites', { ad_id: 5 });
  });

  test('getAdById finds in cache', async () => {
    const ads = [{ id: 1, title: 'Cached', description: '' }];
    const result = await getAdById(1, ads);
    expect(result?.title).toBe('Cached');
    expect(apiGet).not.toHaveBeenCalled();
  });

  test('getAdById fetches when not cached', async () => {
    (apiGet as jest.Mock).mockResolvedValue([{ id: 99, title: 'Remote', description: '' }]);
    const result = await getAdById(99);
    expect(result?.id).toBe(99);
  });
});

describe('search api', () => {
  beforeEach(() => jest.clearAllMocks());

  test('searchAds with query and filters', async () => {
    (apiGet as jest.Mock).mockResolvedValue({ query: 'phone', ads: [], total: 0 });
    await searchAds('phone', { category: 'Electronics' });
    expect(apiGet).toHaveBeenCalledWith('/api/search', {
      params: expect.objectContaining({ q: 'phone', category: 'Electronics' })
    });
  });

  test('getCategories', async () => {
    (apiGet as jest.Mock).mockResolvedValue([{ name: 'Fashion' }]);
    const result = await getCategories();
    expect(result[0].name).toBe('Fashion');
  });

  test('getCountries', async () => {
    (apiGet as jest.Mock).mockResolvedValue([{ name: 'Morocco' }]);
    await getCountries();
    expect(apiGet).toHaveBeenCalledWith('/api/countries');
  });
});

describe('mobile api', () => {
  test('getPushStatus', async () => {
    (mobileGet as jest.Mock).mockResolvedValue({
      readiness: { fcm: true, apns: false, queueOperational: true },
      pendingCount: 0,
      supportedTypes: ['message']
    });
    const result = await getPushStatus();
    expect(mobileGet).toHaveBeenCalledWith('/push/status');
    expect(result.readiness.queueOperational).toBe(true);
  });
});
