import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { getProfile } from '../api/auth';
import { ProfileState } from '../types';

const initialState: ProfileState = {
  user: null,
  devices: 0,
  activeSessions: 0,
  isLoading: false,
  error: null
};

export const fetchProfile = createAsyncThunk('profile/fetch', async () => {
  return getProfile();
});

const profileSlice = createSlice({
  name: 'profile',
  initialState,
  reducers: {
    clearProfileError(state) {
      state.error = null;
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchProfile.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchProfile.fulfilled, (state, action) => {
        state.isLoading = false;
        state.user = action.payload.user;
        state.devices = action.payload.devices;
        state.activeSessions = action.payload.activeSessions;
      })
      .addCase(fetchProfile.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.error.message || 'Failed to load profile';
      });
  }
});

export const { clearProfileError } = profileSlice.actions;
export default profileSlice.reducer;
