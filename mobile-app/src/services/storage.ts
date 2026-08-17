import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '../utils/constants';
import { AuthTokens, User } from '../types';

export async function getItem(key: string): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}

export async function setItem(key: string, value: string): Promise<void> {
  await AsyncStorage.setItem(key, value);
}

export async function removeItem(key: string): Promise<void> {
  await AsyncStorage.removeItem(key);
}

export async function clearAuthStorage(): Promise<void> {
  await AsyncStorage.multiRemove([
    STORAGE_KEYS.JWT,
    STORAGE_KEYS.ACCESS_TOKEN,
    STORAGE_KEYS.REFRESH_TOKEN,
    STORAGE_KEYS.USER,
    STORAGE_KEYS.SESSION_EXPIRES
  ]);
}

export async function saveAuthTokens(tokens: AuthTokens): Promise<void> {
  const pairs: [string, string][] = [];
  if (tokens.jwt) pairs.push([STORAGE_KEYS.JWT, tokens.jwt]);
  if (tokens.accessToken) pairs.push([STORAGE_KEYS.ACCESS_TOKEN, tokens.accessToken]);
  if (tokens.refreshToken) pairs.push([STORAGE_KEYS.REFRESH_TOKEN, tokens.refreshToken]);
  if (tokens.expiresAt) pairs.push([STORAGE_KEYS.SESSION_EXPIRES, tokens.expiresAt]);
  if (pairs.length) await AsyncStorage.multiSet(pairs);
}

export async function loadAuthTokens(): Promise<AuthTokens | null> {
  const [[, jwt], [, accessToken], [, refreshToken], [, expiresAt]] =
    await AsyncStorage.multiGet([
      STORAGE_KEYS.JWT,
      STORAGE_KEYS.ACCESS_TOKEN,
      STORAGE_KEYS.REFRESH_TOKEN,
      STORAGE_KEYS.SESSION_EXPIRES
    ]);

  if (!jwt && !accessToken) return null;

  return {
    jwt: jwt || '',
    accessToken: accessToken || undefined,
    refreshToken: refreshToken || undefined,
    expiresAt: expiresAt || undefined,
    tokenType: 'Bearer'
  };
}

export async function saveUser(user: User): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
}

export async function loadUser(): Promise<User | null> {
  const raw = await getItem(STORAGE_KEYS.USER);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

export async function getDeviceId(): Promise<string | null> {
  return getItem(STORAGE_KEYS.DEVICE_ID);
}

export async function saveDeviceId(deviceId: string): Promise<void> {
  await setItem(STORAGE_KEYS.DEVICE_ID, deviceId);
}

export async function saveFcmToken(token: string): Promise<void> {
  await setItem(STORAGE_KEYS.FCM_TOKEN, token);
}

export async function loadFcmToken(): Promise<string | null> {
  return getItem(STORAGE_KEYS.FCM_TOKEN);
}
