/** @jest-environment node */
import authReducer, {
  clearAuthError,
  setUser,
  restoreSession,
  loginUser,
  registerUser,
  logoutUser
} from '../../src/store/authSlice';

describe('authSlice', () => {
  const initialState = {
    user: null,
    tokens: null,
    isAuthenticated: false,
    isLoading: false,
    error: null
  };

  test('initial state', () => {
    expect(authReducer(undefined, { type: 'unknown' })).toEqual(initialState);
  });

  test('clearAuthError clears error', () => {
    const state = authReducer({ ...initialState, error: 'fail' }, clearAuthError());
    expect(state.error).toBeNull();
  });

  test('setUser updates user', () => {
    const user = { id: 1, full_name: 'Test', email: 't@test.com', role: 'user', language: 'en' };
    const state = authReducer(initialState, setUser(user));
    expect(state.user).toEqual(user);
  });

  test('restoreSession.pending sets loading', () => {
    const state = authReducer(initialState, { type: restoreSession.pending.type });
    expect(state.isLoading).toBe(true);
  });

  test('restoreSession.fulfilled with data', () => {
    const tokens = { jwt: 'token' };
    const user = { id: 1, full_name: 'T', email: 't@test.com', role: 'user', language: 'en' };
    const state = authReducer(initialState, {
      type: restoreSession.fulfilled.type,
      payload: { tokens, user }
    });
    expect(state.isAuthenticated).toBe(true);
    expect(state.tokens).toEqual(tokens);
  });

  test('restoreSession.fulfilled without data', () => {
    const state = authReducer(initialState, {
      type: restoreSession.fulfilled.type,
      payload: null
    });
    expect(state.isAuthenticated).toBe(false);
  });

  test('loginUser.pending sets loading', () => {
    const state = authReducer(initialState, { type: loginUser.pending.type });
    expect(state.isLoading).toBe(true);
  });

  test('loginUser.rejected sets error', () => {
    const state = authReducer(initialState, {
      type: loginUser.rejected.type,
      payload: 'Invalid credentials'
    });
    expect(state.error).toBe('Invalid credentials');
    expect(state.isLoading).toBe(false);
  });

  test('loginUser.fulfilled authenticates', () => {
    const user = { id: 1, full_name: 'T', email: 't@test.com', role: 'user', language: 'en' };
    const tokens = { jwt: 'token' };
    const state = authReducer(initialState, {
      type: loginUser.fulfilled.type,
      payload: { user, tokens }
    });
    expect(state.isAuthenticated).toBe(true);
    expect(state.user).toEqual(user);
  });

  test('registerUser.pending sets loading', () => {
    const state = authReducer(initialState, { type: registerUser.pending.type });
    expect(state.isLoading).toBe(true);
  });

  test('registerUser.rejected sets error', () => {
    const state = authReducer(initialState, {
      type: registerUser.rejected.type,
      payload: 'Email taken'
    });
    expect(state.error).toBe('Email taken');
  });

  test('logoutUser.fulfilled clears auth', () => {
    const authed = { ...initialState, isAuthenticated: true, user: { id: 1, full_name: 'T', email: 't@test.com', role: 'user', language: 'en' } };
    const state = authReducer(authed, { type: logoutUser.fulfilled.type });
    expect(state.isAuthenticated).toBe(false);
    expect(state.user).toBeNull();
  });
});
