/** @jest-environment node */
import profileReducer, {
  clearProfileError,
  fetchProfile
} from '../../src/store/profileSlice';

describe('profileSlice', () => {
  const initialState = {
    user: null,
    devices: 0,
    activeSessions: 0,
    isLoading: false,
    error: null
  };

  test('initial state', () => {
    expect(profileReducer(undefined, { type: 'unknown' })).toEqual(initialState);
  });

  test('clearProfileError clears error', () => {
    const state = profileReducer({ ...initialState, error: 'fail' }, clearProfileError());
    expect(state.error).toBeNull();
  });

  test('fetchProfile.pending sets loading', () => {
    const state = profileReducer(initialState, { type: fetchProfile.pending.type });
    expect(state.isLoading).toBe(true);
  });

  test('fetchProfile.fulfilled sets profile data', () => {
    const user = { id: 1, full_name: 'Test', email: 't@test.com', role: 'user', language: 'en' };
    const state = profileReducer(initialState, {
      type: fetchProfile.fulfilled.type,
      payload: { user, devices: 2, activeSessions: 1 }
    });
    expect(state.user).toEqual(user);
    expect(state.devices).toBe(2);
    expect(state.activeSessions).toBe(1);
    expect(state.isLoading).toBe(false);
  });

  test('fetchProfile.rejected sets error', () => {
    const state = profileReducer(initialState, {
      type: fetchProfile.rejected.type,
      error: { message: 'Unauthorized' }
    });
    expect(state.error).toBeTruthy();
    expect(state.isLoading).toBe(false);
  });
});
