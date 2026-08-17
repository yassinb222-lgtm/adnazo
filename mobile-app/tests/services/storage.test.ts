/** @jest-environment node */
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  saveAuthTokens,
  loadAuthTokens,
  clearAuthStorage,
  saveUser,
  loadUser,
  saveDeviceId,
  getDeviceId,
  saveFcmToken,
  loadFcmToken
} from '../../src/services/storage';

describe('storage service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('saveAuthTokens stores tokens', async () => {
    await saveAuthTokens({ jwt: 'jwt-token', accessToken: 'access', refreshToken: 'refresh' });
    expect(AsyncStorage.multiSet).toHaveBeenCalled();
  });

  test('loadAuthTokens returns null when empty', async () => {
    (AsyncStorage.multiGet as jest.Mock).mockResolvedValueOnce([
      ['@nexad/jwt', null],
      ['@nexad/access_token', null],
      ['@nexad/refresh_token', null],
      ['@nexad/session_expires', null]
    ]);
    const result = await loadAuthTokens();
    expect(result).toBeNull();
  });

  test('loadAuthTokens returns tokens', async () => {
    (AsyncStorage.multiGet as jest.Mock).mockResolvedValueOnce([
      ['@nexad/jwt', 'jwt-token'],
      ['@nexad/access_token', 'access'],
      ['@nexad/refresh_token', 'refresh'],
      ['@nexad/session_expires', '2099-01-01']
    ]);
    const result = await loadAuthTokens();
    expect(result?.jwt).toBe('jwt-token');
    expect(result?.accessToken).toBe('access');
  });

  test('clearAuthStorage removes auth keys', async () => {
    await clearAuthStorage();
    expect(AsyncStorage.multiRemove).toHaveBeenCalled();
  });

  test('saveUser stores JSON', async () => {
    const user = { id: 1, full_name: 'Test', email: 't@test.com', role: 'user', language: 'en' };
    await saveUser(user);
    expect(AsyncStorage.setItem).toHaveBeenCalledWith('@nexad/user', JSON.stringify(user));
  });

  test('loadUser returns parsed user', async () => {
    const user = { id: 1, full_name: 'Test', email: 't@test.com', role: 'user', language: 'en' };
    (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce(JSON.stringify(user));
    const result = await loadUser();
    expect(result?.email).toBe('t@test.com');
  });

  test('loadUser returns null for invalid JSON', async () => {
    (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce('invalid');
    expect(await loadUser()).toBeNull();
  });

  test('saveDeviceId stores id', async () => {
    await saveDeviceId('abc123');
    expect(AsyncStorage.setItem).toHaveBeenCalledWith('@nexad/device_id', 'abc123');
  });

  test('getDeviceId retrieves id', async () => {
    (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce('abc123');
    expect(await getDeviceId()).toBe('abc123');
  });

  test('saveFcmToken stores token', async () => {
    await saveFcmToken('fcm-token');
    expect(AsyncStorage.setItem).toHaveBeenCalledWith('@nexad/fcm_token', 'fcm-token');
  });

  test('loadFcmToken retrieves token', async () => {
    (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce('fcm-token');
    expect(await loadFcmToken()).toBe('fcm-token');
  });
});
