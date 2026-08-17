import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import * as authApi from '../api/auth';
import { loadAuthTokens, loadUser, saveUser } from '../services/storage';
import { setAuthTokens } from '../api/client';
import { getOrCreateDeviceInfo } from '../services/device';
import { AuthState, User } from '../types';

const initialState: AuthState = {
  user: null,
  tokens: null,
  isAuthenticated: false,
  isLoading: false,
  error: null
};

export const restoreSession = createAsyncThunk('auth/restoreSession', async () => {
  const [tokens, user] = await Promise.all([loadAuthTokens(), loadUser()]);
  if (!tokens?.jwt && !tokens?.accessToken) return null;
  setAuthTokens(tokens);
  return { tokens, user };
});

export const loginUser = createAsyncThunk(
  'auth/login',
  async ({ email, password }: { email: string; password: string }, { rejectWithValue }) => {
    try {
      const result = await authApi.login(email, password);
      const device = await getOrCreateDeviceInfo();
      const registration = await authApi.registerDevice(device);
      const user: User = {
        id: registration.device.userId,
        full_name: '',
        email,
        role: result.role,
        language: result.language
      };
      const profile = await authApi.getProfile().catch(() => null);
      const finalUser = profile?.user || user;
      await saveUser(finalUser);
      return {
        tokens: {
          jwt: result.jwt,
          accessToken: result.accessToken || registration.session.accessToken,
          refreshToken: result.refreshToken || registration.session.refreshToken,
          expiresAt: registration.session.expiresAt,
          tokenType: 'Bearer'
        },
        user: finalUser
      };
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'message' in err) {
        const apiMessage = (err as { message?: unknown }).message;
        if (typeof apiMessage === 'string' && apiMessage.trim()) {
          return rejectWithValue(apiMessage);
        }
      }
      const message = err instanceof Error ? err.message : 'Login failed';
      return rejectWithValue(message);
    }
  }
);

export const registerUser = createAsyncThunk(
  'auth/register',
  async (
    { fullName, email, password }: { fullName: string; email: string; password: string },
    { rejectWithValue }
  ) => {
    try {
      const user = await authApi.register(fullName, email, password);
      return user;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Registration failed';
      return rejectWithValue(message);
    }
  }
);

export const logoutUser = createAsyncThunk('auth/logout', async () => {
  await authApi.logout();
});

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    clearAuthError(state) {
      state.error = null;
    },
    setUser(state, action: PayloadAction<User>) {
      state.user = action.payload;
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(restoreSession.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(restoreSession.fulfilled, (state, action) => {
        state.isLoading = false;
        if (action.payload) {
          state.tokens = action.payload.tokens;
          state.user = action.payload.user;
          state.isAuthenticated = true;
        }
      })
      .addCase(restoreSession.rejected, (state) => {
        state.isLoading = false;
      })
      .addCase(loginUser.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.isLoading = false;
        state.tokens = action.payload.tokens;
        state.user = action.payload.user;
        state.isAuthenticated = true;
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.isLoading = false;
        state.error = (action.payload as string) || 'Login failed';
      })
      .addCase(registerUser.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(registerUser.fulfilled, (state) => {
        state.isLoading = false;
      })
      .addCase(registerUser.rejected, (state, action) => {
        state.isLoading = false;
        state.error = (action.payload as string) || 'Registration failed';
      })
      .addCase(logoutUser.fulfilled, (state) => {
        state.user = null;
        state.tokens = null;
        state.isAuthenticated = false;
        state.error = null;
      });
  }
});

export const { clearAuthError, setUser } = authSlice.actions;
export default authSlice.reducer;
