import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import * as followApi from '../api/follow';
import * as comparisonApi from '../api/comparison';

type SocialState = {
  followingIds: number[];
  comparisonIds: number[];
  isLoading: boolean;
  error: string | null;
};

const initialState: SocialState = {
  followingIds: [],
  comparisonIds: [],
  isLoading: false,
  error: null
};

function advertiserIdOf(row: { id?: number; advertiser_id?: number }) {
  return Number(row.advertiser_id ?? row.id);
}

export const fetchFollowing = createAsyncThunk('social/fetchFollowing', async () => {
  const rows = await followApi.listFollowing();
  return rows.map(advertiserIdOf).filter((id) => id > 0);
});

export const toggleFollow = createAsyncThunk(
  'social/toggleFollow',
  async (advertiserId: number, { getState }) => {
    const state = getState() as { social: SocialState };
    const isFollowing = state.social.followingIds.includes(advertiserId);
    if (isFollowing) await followApi.unfollowAdvertiser(advertiserId);
    else await followApi.followAdvertiser(advertiserId);
    return { advertiserId, isFollowing: !isFollowing };
  }
);

export const fetchComparison = createAsyncThunk('social/fetchComparison', async () => {
  const data = await comparisonApi.getComparison();
  return data.items.map((i) => Number(i.ad_id)).filter((id) => id > 0);
});

export const toggleComparison = createAsyncThunk(
  'social/toggleComparison',
  async (adId: number, { getState }) => {
    const state = getState() as { social: SocialState };
    const inList = state.social.comparisonIds.includes(adId);
    if (inList) await comparisonApi.removeFromComparison(adId);
    else await comparisonApi.addToComparison(adId);
    return { adId, inList: !inList };
  }
);

const socialSlice = createSlice({
  name: 'social',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchFollowing.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchFollowing.fulfilled, (state, action) => {
        state.isLoading = false;
        state.followingIds = action.payload;
      })
      .addCase(fetchFollowing.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.error.message || 'Unable to load following.';
      })
      .addCase(toggleFollow.fulfilled, (state, action) => {
        const { advertiserId, isFollowing } = action.payload;
        state.followingIds = isFollowing
          ? Array.from(new Set([...state.followingIds, advertiserId]))
          : state.followingIds.filter((id) => id !== advertiserId);
      })
      .addCase(fetchComparison.fulfilled, (state, action) => {
        state.comparisonIds = action.payload;
      })
      .addCase(toggleComparison.fulfilled, (state, action) => {
        const { adId, inList } = action.payload;
        state.comparisonIds = inList
          ? Array.from(new Set([...state.comparisonIds, adId]))
          : state.comparisonIds.filter((id) => id !== adId);
      });
  }
});

export default socialSlice.reducer;
