import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { getSellerProfile } from '../api/sellers';
import { SellersState } from '../types';

const initialState: SellersState = {
  profiles: {},
  loadingIds: [],
  error: null,
};

export const fetchSellerProfile = createAsyncThunk(
  'sellers/fetchProfile',
  async (advertiserId: number, { getState }) => {
    const state = getState() as { sellers: SellersState };
    if (state.sellers.profiles[advertiserId]) {
      return state.sellers.profiles[advertiserId];
    }
    return getSellerProfile(advertiserId);
  }
);

const sellersSlice = createSlice({
  name: 'sellers',
  initialState,
  reducers: {
    clearSellerProfiles(state) {
      state.profiles = {};
      state.loadingIds = [];
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchSellerProfile.pending, (state, action) => {
        const id = action.meta.arg;
        if (!state.loadingIds.includes(id)) {
          state.loadingIds.push(id);
        }
        state.error = null;
      })
      .addCase(fetchSellerProfile.fulfilled, (state, action) => {
        const profile = action.payload;
        state.profiles[profile.id] = profile;
        state.loadingIds = state.loadingIds.filter((id) => id !== profile.id);
      })
      .addCase(fetchSellerProfile.rejected, (state, action) => {
        const id = action.meta.arg;
        state.loadingIds = state.loadingIds.filter((x) => x !== id);
        state.error = action.error.message || 'Failed to load seller profile';
      });
  },
});

export const { clearSellerProfiles } = sellersSlice.actions;
export default sellersSlice.reducer;
