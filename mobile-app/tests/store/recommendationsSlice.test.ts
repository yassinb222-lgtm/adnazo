/** @jest-environment node */
import recommendationsReducer, {
  clearRecommendations,
  fetchAllRecommendations,
  fetchPersonalized,
  fetchTrending
} from '../../src/store/recommendationsSlice';
import { Ad } from '../../src/types';

describe('recommendationsSlice', () => {
  const initialState = {
    personalized: [],
    trending: [],
    popular: [],
    newAds: [],
    isLoading: false,
    error: null
  };

  const mockAd: Ad = { id: 1, title: 'Rec Ad', description: 'Desc' };

  test('initial state', () => {
    expect(recommendationsReducer(undefined, { type: 'unknown' })).toEqual(initialState);
  });

  test('clearRecommendations resets all', () => {
    const filled = { ...initialState, personalized: [mockAd], trending: [mockAd] };
    const state = recommendationsReducer(filled, clearRecommendations());
    expect(state.personalized).toEqual([]);
    expect(state.trending).toEqual([]);
  });

  test('fetchAllRecommendations.pending sets loading', () => {
    const state = recommendationsReducer(initialState, { type: fetchAllRecommendations.pending.type });
    expect(state.isLoading).toBe(true);
  });

  test('fetchAllRecommendations.fulfilled sets all sections', () => {
    const state = recommendationsReducer(initialState, {
      type: fetchAllRecommendations.fulfilled.type,
      payload: {
        personalized: [mockAd],
        trending: [{ ...mockAd, id: 2 }],
        popular: [{ ...mockAd, id: 3 }],
        newAds: [{ ...mockAd, id: 4 }]
      }
    });
    expect(state.personalized).toHaveLength(1);
    expect(state.trending).toHaveLength(1);
    expect(state.popular).toHaveLength(1);
    expect(state.newAds).toHaveLength(1);
    expect(state.isLoading).toBe(false);
  });

  test('fetchAllRecommendations.rejected sets error', () => {
    const state = recommendationsReducer(initialState, {
      type: fetchAllRecommendations.rejected.type,
      error: { message: 'Failed' }
    });
    expect(state.error).toBeTruthy();
  });

  test('fetchPersonalized.fulfilled', () => {
    const state = recommendationsReducer(initialState, {
      type: fetchPersonalized.fulfilled.type,
      payload: [mockAd]
    });
    expect(state.personalized).toEqual([mockAd]);
  });

  test('fetchTrending.fulfilled', () => {
    const state = recommendationsReducer(initialState, {
      type: fetchTrending.fulfilled.type,
      payload: [mockAd]
    });
    expect(state.trending).toEqual([mockAd]);
  });
});
