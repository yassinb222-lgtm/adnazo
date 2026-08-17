import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import * as recApi from '../api/recommendations';
import { RecommendationsState } from '../types';
import { APP_CONFIG } from '../utils/constants';

const initialState: RecommendationsState = {
  personalized: [],
  trending: [],
  popular: [],
  newAds: [],
  isLoading: false,
  error: null
};

export const fetchAllRecommendations = createAsyncThunk(
  'recommendations/fetchAll',
  async () => {
    const limit = APP_CONFIG.RECOMMENDATION_LIMIT;
    const [personalized, trending] = await Promise.all([
      recApi.getRecommendations(limit).catch(() => ({ ads: [] })),
      recApi.getTrendingAds(limit).catch(() => ({ ads: [] }))
    ]);
    return {
      personalized: personalized.ads,
      trending: trending.ads,
      popular: trending.ads,
      newAds: trending.ads
    };
  }
);

export const fetchPersonalized = createAsyncThunk('recommendations/personalized', async () => {
  const result = await recApi.getRecommendations();
  return result.ads;
});

export const fetchTrending = createAsyncThunk('recommendations/trending', async () => {
  const result = await recApi.getTrendingAds();
  return result.ads;
});

const recommendationsSlice = createSlice({
  name: 'recommendations',
  initialState,
  reducers: {
    clearRecommendations(state) {
      state.personalized = [];
      state.trending = [];
      state.popular = [];
      state.newAds = [];
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchAllRecommendations.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchAllRecommendations.fulfilled, (state, action) => {
        state.isLoading = false;
        state.personalized = action.payload.personalized;
        state.trending = action.payload.trending;
        state.popular = action.payload.popular;
        state.newAds = action.payload.newAds;
      })
      .addCase(fetchAllRecommendations.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.error.message || 'Failed to load recommendations';
      })
      .addCase(fetchPersonalized.fulfilled, (state, action) => {
        state.personalized = action.payload;
      })
      .addCase(fetchTrending.fulfilled, (state, action) => {
        state.trending = action.payload;
        state.newAds = action.payload;
      });
  }
});

export const { clearRecommendations } = recommendationsSlice.actions;
export default recommendationsSlice.reducer;
