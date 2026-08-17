import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import * as adsApi from '../api/ads';
import { AdsState, Ad } from '../types';
import { APP_CONFIG } from '../utils/constants';

const initialState: AdsState = {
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

function patchAdCollections(state: AdsState, adId: number, patch: Partial<Ad>) {
  state.items = state.items.map((a) => (a.id === adId ? { ...a, ...patch } : a));
  state.featured = state.featured.map((a) => (a.id === adId ? { ...a, ...patch } : a));
  state.favoriteItems = state.favoriteItems.map((a) => (a.id === adId ? { ...a, ...patch } : a));
  if (state.selectedAd?.id === adId) {
    state.selectedAd = { ...state.selectedAd, ...patch };
  }
  state.similarAds = state.similarAds.map((a) => (a.id === adId ? { ...a, ...patch } : a));
}

export const fetchAds = createAsyncThunk(
  'ads/fetchAds',
  async (options?: { page?: number; append?: boolean }) => {
    const page = options?.page ?? 1;
    const result = await adsApi.getAdsPaginated(page);
    return { ...result, append: Boolean(options?.append) };
  }
);

export const fetchFeaturedAds = createAsyncThunk('ads/fetchFeatured', async () => {
  return adsApi.getFeaturedAds();
});

/** Hydrates favoriteIds (all pages) for sync — used on login. */
export const fetchFavorites = createAsyncThunk('ads/fetchFavorites', async () => {
  return adsApi.getFavorites();
});

export const fetchFavoritesPage = createAsyncThunk(
  'ads/fetchFavoritesPage',
  async (options?: { page?: number; append?: boolean }) => {
    const page = options?.page ?? 1;
    const result = await adsApi.getFavoritesPaginated(page);
    return { ...result, append: Boolean(options?.append) };
  }
);

export const fetchAdDetails = createAsyncThunk(
  'ads/fetchAdDetails',
  async (adId: number, { getState }) => {
    const state = getState() as { ads: AdsState };
    const ad = await adsApi.getAdById(adId, state.ads.items, true);
    if (!ad) throw new Error('Ad not found');
    const { getSimilarAds } = await import('../api/recommendations');
    const similar = await getSimilarAds(adId).catch(() => ({ similar: [] as Ad[] }));
    return { ad, similar: similar.similar || [] };
  }
);

export const toggleFavorite = createAsyncThunk(
  'ads/toggleFavorite',
  async (payload: Ad | number, { dispatch, getState, rejectWithValue }) => {
    const ad = typeof payload === 'number' ? undefined : payload;
    const adId = typeof payload === 'number' ? payload : payload.id;
    const state = getState() as { ads: AdsState };
    const wasFavorite = state.ads.favoriteIds.includes(adId);

    dispatch(optimisticToggleFavorite({ adId, ad }));

    try {
      if (wasFavorite) {
        await adsApi.removeFavorite(adId);
      } else {
        await adsApi.addFavorite(adId);
      }
      return { adId, isFavorite: !wasFavorite };
    } catch {
      dispatch(rollbackToggleFavorite({ adId, wasFavorite, ad }));
      return rejectWithValue({ adId, wasFavorite });
    }
  }
);

const adsSlice = createSlice({
  name: 'ads',
  initialState,
  reducers: {
    clearSelectedAd(state) {
      state.selectedAd = null;
      state.similarAds = [];
    },
    setPage(state, action: PayloadAction<number>) {
      state.page = action.payload;
    },
    appendAds(state, action: PayloadAction<Ad[]>) {
      state.items = [...state.items, ...action.payload];
      state.hasMore = action.payload.length >= APP_CONFIG.DEFAULT_PAGE_SIZE;
    },
    optimisticToggleFavorite(
      state,
      action: PayloadAction<{ adId: number; ad?: Ad }>
    ) {
      const { adId, ad } = action.payload;
      const idx = state.favoriteIds.indexOf(adId);
      if (idx >= 0) {
        state.favoriteIds.splice(idx, 1);
        state.favoriteItems = state.favoriteItems.filter((a) => a.id !== adId);
      } else {
        state.favoriteIds.push(adId);
        if (ad) {
          state.favoriteItems = [ad, ...state.favoriteItems.filter((a) => a.id !== adId)];
        }
      }
    },
    rollbackToggleFavorite(
      state,
      action: PayloadAction<{ adId: number; wasFavorite: boolean; ad?: Ad }>
    ) {
      const { adId, wasFavorite, ad } = action.payload;
      const isNowFavorite = state.favoriteIds.includes(adId);
      if (wasFavorite && !isNowFavorite) {
        state.favoriteIds.push(adId);
        if (ad && !state.favoriteItems.some((a) => a.id === adId)) {
          state.favoriteItems.unshift(ad);
        }
      } else if (!wasFavorite && isNowFavorite) {
        state.favoriteIds = state.favoriteIds.filter((id) => id !== adId);
        state.favoriteItems = state.favoriteItems.filter((a) => a.id !== adId);
      }
    },
    applySellerFieldsToAd(
      state,
      action: PayloadAction<{ advertiserId: number; fields: Partial<Ad> }>
    ) {
      const { advertiserId, fields } = action.payload;
      const applyIfMatch = (ad: Ad) =>
        ad.advertiser_id === advertiserId ? { ...ad, ...fields } : ad;

      state.items = state.items.map(applyIfMatch);
      state.featured = state.featured.map(applyIfMatch);
      state.favoriteItems = state.favoriteItems.map(applyIfMatch);
      state.similarAds = state.similarAds.map(applyIfMatch);
      if (state.selectedAd?.advertiser_id === advertiserId) {
        state.selectedAd = { ...state.selectedAd, ...fields };
      }
    },
    patchAd(state, action: PayloadAction<{ adId: number; patch: Partial<Ad> }>) {
      patchAdCollections(state, action.payload.adId, action.payload.patch);
    },
    clearFavorites(state) {
      state.favoriteIds = [];
      state.favoriteItems = [];
      state.favoritesLoaded = false;
      state.favoritesPage = 1;
      state.favoritesHasMore = true;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchAds.pending, (state, action) => {
        if (action.meta.arg?.append) {
          state.isLoadingMore = true;
        } else {
          state.isLoading = true;
        }
        state.error = null;
      })
      .addCase(fetchAds.fulfilled, (state, action) => {
        state.isLoading = false;
        state.isLoadingMore = false;
        const { ads, page, hasMore, append } = action.payload;
        state.items = append ? [...state.items, ...ads] : ads;
        state.page = page;
        state.hasMore = hasMore;
      })
      .addCase(fetchAds.rejected, (state, action) => {
        state.isLoading = false;
        state.isLoadingMore = false;
        state.error = action.error.message || 'Failed to load ads';
      })
      .addCase(fetchFeaturedAds.fulfilled, (state, action) => {
        state.featured = action.payload;
      })
      .addCase(fetchFavorites.fulfilled, (state, action) => {
        state.favoriteIds = action.payload.map((a) => a.id);
        state.favoritesLoaded = true;
      })
      .addCase(fetchFavoritesPage.pending, (state, action) => {
        if (action.meta.arg?.append) {
          state.isLoadingMore = true;
        } else {
          state.isLoading = true;
        }
      })
      .addCase(fetchFavoritesPage.fulfilled, (state, action) => {
        state.isLoading = false;
        state.isLoadingMore = false;
        const { ads, page, hasMore, append } = action.payload;
        state.favoriteItems = append ? [...state.favoriteItems, ...ads] : ads;
        state.favoritesPage = page;
        state.favoritesHasMore = hasMore;
        state.favoriteIds = [
          ...new Set([...state.favoriteIds, ...ads.map((a) => a.id)]),
        ];
        state.favoritesLoaded = true;
      })
      .addCase(fetchFavoritesPage.rejected, (state) => {
        state.isLoading = false;
        state.isLoadingMore = false;
      })
      .addCase(fetchAdDetails.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchAdDetails.fulfilled, (state, action) => {
        state.isLoading = false;
        state.selectedAd = action.payload.ad;
        state.similarAds = action.payload.similar;
      })
      .addCase(fetchAdDetails.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.error.message || 'Failed to load ad';
      });
  },
});

export const {
  clearSelectedAd,
  setPage,
  appendAds,
  optimisticToggleFavorite,
  rollbackToggleFavorite,
  applySellerFieldsToAd,
  patchAd,
  clearFavorites,
} = adsSlice.actions;

export const selectIsFavorite = (state: { ads: AdsState }, adId: number) =>
  state.ads.favoriteIds.includes(adId);

export default adsSlice.reducer;
