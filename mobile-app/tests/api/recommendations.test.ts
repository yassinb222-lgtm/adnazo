/** @jest-environment node */

jest.mock('../../src/api/client', () => ({
  apiGet: jest.fn(),
  apiPost: jest.fn()
}));

import { getRecommendations, getTrendingAds, getSimilarAds } from '../../src/api/recommendations';
import { apiGet } from '../../src/api/client';

describe('recommendations api', () => {
  beforeEach(() => jest.clearAllMocks());

  test('getRecommendations calls non-AI endpoint', async () => {
    (apiGet as jest.Mock).mockResolvedValue({ items: [{ id: 1, title: 'A' }] });
    const result = await getRecommendations(8);
    expect(apiGet).toHaveBeenCalledWith('/api/recommendations', { params: { limit: 8 } });
    expect(result.ads).toHaveLength(1);
  });

  test('getTrendingAds calls /api/recommendations/trending', async () => {
    (apiGet as jest.Mock).mockResolvedValue({ items: [] });
    await getTrendingAds(10);
    expect(apiGet).toHaveBeenCalledWith('/api/recommendations/trending', { params: { limit: 10 } });
  });

  test('getSimilarAds with adId', async () => {
    (apiGet as jest.Mock).mockResolvedValue({ items: [{ id: 9, title: 'B' }] });
    const result = await getSimilarAds(42);
    expect(apiGet).toHaveBeenCalledWith('/api/recommendations/similar/42', expect.any(Object));
    expect(result.similar).toHaveLength(1);
    expect(result.type).toBe('similar');
  });
});
