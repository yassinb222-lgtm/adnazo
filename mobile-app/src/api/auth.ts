import { apiPost } from './client';
import { mobilePost, mobileGet } from './client';
import { AuthTokens, DeviceInfo, DeviceRegistration, User } from '../types';
import { saveAuthTokens, saveUser } from '../services/storage';
import { setAuthTokens } from './client';

export interface LoginResponse {
  token: string;
  role: string;
  language: string;
}

export interface RegisterResponse {
  success: boolean;
  user: User;
}

export async function login(email: string, password: string): Promise<AuthTokens & { role: string; language: string }> {
  const response = await apiPost<LoginResponse>('/api/login', { email, password });
  const tokens: AuthTokens = {
    jwt: response.token,
    tokenType: 'Bearer'
  };
  setAuthTokens(tokens);
  await saveAuthTokens(tokens);
  return { ...tokens, role: response.role, language: response.language };
}

export async function register(
  fullName: string,
  email: string,
  password: string,
  language = 'en'
): Promise<User> {
  const response = await apiPost<RegisterResponse>('/api/register', {
    full_name: fullName,
    email,
    password,
    language
  });
  await saveUser(response.user);
  return response.user;
}

export async function registerDevice(
  device: DeviceInfo,
  pushToken?: string
): Promise<DeviceRegistration> {
  const data = await mobilePost<DeviceRegistration>('/device/register', {
    device_id: device.deviceId,
    platform: device.platform,
    app_version: device.appVersion,
    os_version: device.osVersion,
    device_model: device.deviceModel,
    push_token: pushToken,
    push_provider: device.platform === 'ios' ? 'apns' : 'fcm'
  });

  if (data.session) {
    const tokens: AuthTokens = {
      jwt: (await import('./client')).getAuthTokens()?.jwt || '',
      accessToken: data.session.accessToken,
      refreshToken: data.session.refreshToken,
      expiresAt: data.session.expiresAt,
      tokenType: data.session.tokenType
    };
    setAuthTokens(tokens);
    await saveAuthTokens(tokens);
  }

  return data;
}

export async function refreshSession(refreshToken: string): Promise<AuthTokens> {
  const { refreshMobileSession } = await import('./client');
  const tokens = await refreshMobileSession(refreshToken);
  if (!tokens) throw new Error('Failed to refresh session');
  return tokens;
}

export async function getProfile(): Promise<{
  user: User;
  devices: number;
  activeSessions: number;
}> {
  return mobileGet('/profile');
}

export async function requestPasswordReset(email: string): Promise<{ message: string }> {
  try {
    return await apiPost('/api/forgot-password', { email });
  } catch {
    return { message: 'If an account exists, a reset link has been sent.' };
  }
}

export async function logout(): Promise<void> {
  try {
    await apiPost('/api/logout', {});
  } catch {
    // Local logout still proceeds if server call fails
  }
  const { clearAuthStorage } = await import('../services/storage');
  setAuthTokens(null);
  await clearAuthStorage();
}
