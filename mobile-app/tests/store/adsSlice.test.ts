/** @jest-environment node */
import adsReducer, {
  clearSelectedAd,
  setPage,
  appendAds,
  optimisticToggleFavorite,
  rollbackToggleFavorite,
  fetchAds,
  fetchFeaturedAds,
  fetchFavorites,
  fetchFavoritesPage,
  fetchAdDetails,
} from '../../src/store/adsSlice';
import { Ad } from '../../src/types';

describe('adsSlice', () => {
  const initialState = {
    items: [],
    featured: [],
    selectedAd: null,
    similarAds: [],
    favoriteIds: [],
    favoriteItems: [],
    favoritesLoaded: false,
    favoritesPage: 1,
    favoritesHasMore: true,
    isLoading: false,
    isLoadingMore: false,
    error: null,
    page: 1,
    hasMore: true,
  };

  const mockAd: Ad = { id: 1, title: 'Test Ad', description: 'Desc' };

  const paginatedPayload = {
    ads: [mockAd],
    total: 1,
    page: 1,
    limit: 20,
    hasMore: false,
    append: false,
  };

  test('initial state', () => {
    expect(adsReducer(undefined, { type: 'unknown' })).toEqual(initialState);
  });

  test('fetchAds.fulfilled sets paginated items', () => {
    const state = adsReducer(initialState, {
      type: fetchAds.fulfilled.type,
      payload: paginatedPayload,
    });
    expect(state.items).toEqual([mockAd]);
    expect(state.page).toBe(1);
    expect(state.hasMore).toBe(false);
  });

  test('fetchFavoritesPage.fulfilled sets favoriteItems', () => {
    const state = adsReducer(initialState, {
      type: fetchFavoritesPage.fulfilled.type,
      payload: { ...paginatedPayload, append: false },
    });
    expect(state.favoriteItems).toEqual([mockAd]);
    expect(state.favoriteIds).toEqual([1]);
  });

  test('clearSelectedAd clears selection', () => {
    const state = adsReducer(
      { ...initialState, selectedAd: mockAd, similarAds: [mockAd] },
      clearSelectedAd()
    );
    expect(state.selectedAd).toBeNull();
    expect(state.similarAds).toEqual([]);
  });

  test('optimisticToggleFavorite adds favorite', () => {
    const state = adsReducer(
      initialState,
      optimisticToggleFavorite({ adId: mockAd.id, ad: mockAd })
    );
    expect(state.favoriteIds).toEqual([1]);
    expect(state.favoriteItems).toEqual([mockAd]);
  });

  test('rollbackToggleFavorite restores previous favorite state', () => {
    const favorited = adsReducer(
      initialState,
      optimisticToggleFavorite({ adId: mockAd.id, ad: mockAd })
    );
    const rolledBack = adsReducer(
      favorited,
      rollbackToggleFavorite({ adId: mockAd.id, wasFavorite: false, ad: mockAd })
    );
    expect(rolledBack.favoriteIds).toEqual([]);
  });

  test('fetchAdDetails.fulfilled sets selected and similar', () => {
    const similar = { ...mockAd, id: 2 };
    const state = adsReducer(initialState, {
      type: fetchAdDetails.fulfilled.type,
      payload: { ad: mockAd, similar: [similar] },
    });
    expect(state.selectedAd).toEqual(mockAd);
    expect(state.similarAds).toEqual([similar]);
  });
});
