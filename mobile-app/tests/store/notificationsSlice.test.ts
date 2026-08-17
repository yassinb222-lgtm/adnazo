/** @jest-environment node */
import notificationsReducer, {
  addNotification,
  markAllRead,
  markRead,
  setPushEnabled,
  clearNotifications,
  initializePush,
  registerFcmToken
} from '../../src/store/notificationsSlice';

describe('notificationsSlice', () => {
  const initialState = {
    items: [],
    inbox: [],
    unreadCount: 0,
    fcmToken: null,
    isRegistered: false,
    pushEnabled: true,
    isLoading: false,
    error: null
  };

  test('initial state', () => {
    expect(notificationsReducer(undefined, { type: 'unknown' })).toEqual(initialState);
  });

  test('addNotification adds item and increments unread', () => {
    const notification = { type: 'message' as const, title: 'Hi', body: 'Test' };
    const state = notificationsReducer(initialState, addNotification(notification));
    expect(state.items).toHaveLength(1);
    expect(state.unreadCount).toBe(1);
  });

  test('markAllRead resets unread count', () => {
    const state = notificationsReducer({ ...initialState, unreadCount: 5 }, markAllRead());
    expect(state.unreadCount).toBe(0);
  });

  test('markRead decrements unread', () => {
    const state = notificationsReducer({ ...initialState, unreadCount: 3 }, markRead());
    expect(state.unreadCount).toBe(2);
  });

  test('markRead does not go below zero', () => {
    const state = notificationsReducer(initialState, markRead());
    expect(state.unreadCount).toBe(0);
  });

  test('setPushEnabled toggles', () => {
    const state = notificationsReducer(initialState, setPushEnabled(false));
    expect(state.pushEnabled).toBe(false);
  });

  test('clearNotifications clears all', () => {
    const filled = {
      ...initialState,
      items: [{ type: 'message' as const, title: 'T', body: 'B' }],
      unreadCount: 1
    };
    const state = notificationsReducer(filled, clearNotifications());
    expect(state.items).toEqual([]);
    expect(state.unreadCount).toBe(0);
  });

  test('initializePush.fulfilled sets token', () => {
    const state = notificationsReducer(initialState, {
      type: initializePush.fulfilled.type,
      payload: { status: { readiness: { queueOperational: true } }, token: 'fcm-123' }
    });
    expect(state.fcmToken).toBe('fcm-123');
    expect(state.isRegistered).toBe(true);
  });

  test('registerFcmToken.fulfilled', () => {
    const state = notificationsReducer(initialState, {
      type: registerFcmToken.fulfilled.type,
      payload: 'new-fcm-token'
    });
    expect(state.fcmToken).toBe('new-fcm-token');
    expect(state.isRegistered).toBe(true);
  });
});
