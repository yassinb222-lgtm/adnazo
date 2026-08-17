/** @jest-environment node */

jest.mock('../../src/api/client', () => ({
  apiPost: jest.fn(),
  mobilePost: jest.fn(),
  mobileGet: jest.fn(),
  setAuthTokens: jest.fn(),
  getAuthTokens: jest.fn(() => ({ jwt: 'existing-jwt' }))
}));

jest.mock('../../src/services/storage', () => ({
  saveAuthTokens: jest.fn(),
  saveUser: jest.fn(),
  clearAuthStorage: jest.fn()
}));

import { login, register, logout, requestPasswordReset } from '../../src/api/auth';
import { apiPost, mobilePost, setAuthTokens } from '../../src/api/client';
import { saveAuthTokens, saveUser, clearAuthStorage } from '../../src/services/storage';

describe('auth api', () => {
  beforeEach(() => jest.clearAllMocks());

  test('login calls api and stores tokens', async () => {
    (apiPost as jest.Mock).mockResolvedValue({ token: 'jwt-token', role: 'user', language: 'en' });
    const result = await login('user@test.com', 'password');
    expect(apiPost).toHaveBeenCalledWith('/api/login', { email: 'user@test.com', password: 'password' });
    expect(setAuthTokens).toHaveBeenCalled();
    expect(saveAuthTokens).toHaveBeenCalled();
    expect(result.jwt).toBe('jwt-token');
  });

  test('register calls api and saves user', async () => {
    const user = { id: 1, full_name: 'Test', email: 't@test.com', role: 'user', language: 'en' };
    (apiPost as jest.Mock).mockResolvedValue({ success: true, user });
    const result = await register('Test', 't@test.com', 'password123');
    expect(apiPost).toHaveBeenCalledWith('/api/register', expect.objectContaining({ email: 't@test.com' }));
    expect(saveUser).toHaveBeenCalledWith(user);
    expect(result).toEqual(user);
  });

  test('logout clears storage', async () => {
    await logout();
    expect(setAuthTokens).toHaveBeenCalledWith(null);
    expect(clearAuthStorage).toHaveBeenCalled();
  });

  test('requestPasswordReset returns message on failure', async () => {
    (apiPost as jest.Mock).mockRejectedValue(new Error('Not found'));
    const result = await requestPasswordReset('user@test.com');
    expect(result.message).toContain('reset link');
  });

  test('registerDevice stores session tokens', async () => {
    const { registerDevice } = require('../../src/api/auth');
    (mobilePost as jest.Mock).mockResolvedValue({
      device: { userId: 1, deviceId: 'dev1' },
      session: {
        accessToken: 'access',
        refreshToken: 'refresh',
        expiresAt: '2099-01-01',
        tokenType: 'Bearer'
      },
      activeDevices: 1
    });
    const device = { deviceId: 'dev1', platform: 'ios' as const, appVersion: '1.0.0', osVersion: '17', deviceModel: 'iPhone' };
    const result = await registerDevice(device);
    expect(mobilePost).toHaveBeenCalledWith('/device/register', expect.any(Object));
    expect(result.session.accessToken).toBe('access');
  });
});
