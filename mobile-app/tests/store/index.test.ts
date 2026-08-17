/** @jest-environment node */
import { store } from '../../src/store';

describe('store', () => {
  test('store is configured', () => {
    expect(store).toBeDefined();
    expect(typeof store.dispatch).toBe('function');
    expect(typeof store.getState).toBe('function');
  });

  test('initial state has all slices', () => {
    const state = store.getState();
    expect(state.auth).toBeDefined();
    expect(state.ads).toBeDefined();
    expect(state.recommendations).toBeDefined();
    expect(state.notifications).toBeDefined();
    expect(state.profile).toBeDefined();
    expect(state.social).toBeDefined();
  });

  test('auth slice initial values', () => {
    const { auth } = store.getState();
    expect(auth.isAuthenticated).toBe(false);
    expect(auth.user).toBeNull();
  });

  test('ads slice initial values', () => {
    const { ads } = store.getState();
    expect(ads.items).toEqual([]);
    expect(ads.hasMore).toBe(true);
  });

  test('recommendations slice initial values', () => {
    const { recommendations } = store.getState();
    expect(recommendations.personalized).toEqual([]);
    expect(recommendations.isLoading).toBe(false);
  });

  test('notifications slice initial values', () => {
    const { notifications } = store.getState();
    expect(notifications.unreadCount).toBe(0);
    expect(notifications.pushEnabled).toBe(true);
  });

  test('profile slice initial values', () => {
    const { profile } = store.getState();
    expect(profile.user).toBeNull();
    expect(profile.devices).toBe(0);
  });
});
