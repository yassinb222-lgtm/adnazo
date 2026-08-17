import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { NotificationState, PushNotificationPayload } from '../types';
import { getPushStatus } from '../api/mobile';
import { loadFcmToken, saveFcmToken } from '../services/storage';
import { listNotifications, markNotificationsRead } from '../api/notifications';

const initialState: NotificationState = {
  items: [],
  inbox: [],
  unreadCount: 0,
  fcmToken: null,
  isRegistered: false,
  pushEnabled: true,
  isLoading: false,
  error: null
};

export const initializePush = createAsyncThunk('notifications/initialize', async () => {
  const [status, token] = await Promise.all([
    getPushStatus().catch(() => null),
    loadFcmToken()
  ]);
  return { status, token };
});

export const registerFcmToken = createAsyncThunk(
  'notifications/registerToken',
  async (token: string) => {
    await saveFcmToken(token);
    return token;
  }
);

export const fetchInbox = createAsyncThunk('notifications/fetchInbox', async () => {
  return listNotifications();
});

export const markInboxRead = createAsyncThunk('notifications/markInboxRead', async () => {
  await markNotificationsRead();
});

const notificationsSlice = createSlice({
  name: 'notifications',
  initialState,
  reducers: {
    addNotification(state, action: PayloadAction<PushNotificationPayload>) {
      state.items.unshift(action.payload);
      state.unreadCount += 1;
    },
    markAllRead(state) {
      state.unreadCount = 0;
    },
    markRead(state) {
      if (state.unreadCount > 0) state.unreadCount -= 1;
    },
    setPushEnabled(state, action: PayloadAction<boolean>) {
      state.pushEnabled = action.payload;
    },
    clearNotifications(state) {
      state.items = [];
      state.inbox = [];
      state.unreadCount = 0;
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(initializePush.fulfilled, (state, action) => {
        state.fcmToken = action.payload.token;
        state.isRegistered = !!action.payload.status?.readiness?.queueOperational;
      })
      .addCase(registerFcmToken.fulfilled, (state, action) => {
        state.fcmToken = action.payload;
        state.isRegistered = true;
      })
      .addCase(fetchInbox.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchInbox.fulfilled, (state, action) => {
        state.isLoading = false;
        state.error = null;
        state.inbox = action.payload.map((n) => ({
          id: n.id,
          title: n.title,
          body: n.body || n.message
        }));
        state.unreadCount = action.payload.filter((n) => !n.is_read && !n.read).length;
      })
      .addCase(fetchInbox.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.error.message || 'Unable to load notifications.';
      })
      .addCase(markInboxRead.fulfilled, (state) => {
        state.unreadCount = 0;
      });
  }
});

export const {
  addNotification,
  markAllRead,
  markRead,
  setPushEnabled,
  clearNotifications
} = notificationsSlice.actions;
export default notificationsSlice.reducer;
