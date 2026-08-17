import axios, {
  AxiosError,
  AxiosInstance,
  AxiosRequestConfig,
  InternalAxiosRequestConfig
} from 'axios';
import { API_CONFIG } from '../utils/constants';
import { AuthTokens, DeviceInfo, MobileEnvelope, MobileSession } from '../types';
import { isTokenExpired, sleep } from '../utils/formatters';
import {
  loadAuthTokens,
  saveAuthTokens,
  clearAuthStorage
} from '../services/storage';
import { getOrCreateDeviceInfo, getDeviceHeaders } from '../services/device';

export type ApiClientError = {
  code: string;
  message: string;
  statusCode: number;
};

let deviceInfo: DeviceInfo | null = null;
let authTokens: AuthTokens | null = null;
let refreshPromise: Promise<AuthTokens | null> | null = null;
let onUnauthorized: (() => void) | null = null;

export function setOnUnauthorized(handler: () => void): void {
  onUnauthorized = handler;
}

export function setAuthTokens(tokens: AuthTokens | null): void {
  authTokens = tokens;
}

export function getAuthTokens(): AuthTokens | null {
  return authTokens;
}

export async function initializeClient(): Promise<void> {
  deviceInfo = await getOrCreateDeviceInfo();
  authTokens = await loadAuthTokens();
}

function getBearerToken(): string | null {
  if (!authTokens) return null;
  if (authTokens.accessToken && !isTokenExpired(authTokens.expiresAt)) {
    return authTokens.accessToken;
  }
  return authTokens.jwt || authTokens.accessToken || null;
}

function parseMobileError(error: AxiosError<MobileEnvelope<unknown>>): ApiClientError {
  const envelope = error.response?.data;
  if (envelope?.error) {
    return {
      code: envelope.error.code,
      message: envelope.error.message,
      statusCode: envelope.error.statusCode
    };
  }

  const legacyMessage =
    envelope &&
    typeof envelope === 'object' &&
    'message' in envelope &&
    typeof (envelope as { message?: unknown }).message === 'string'
      ? (envelope as { message: string }).message
      : null;

  return {
    code: legacyMessage ? 'AUTH_ERROR' : 'NETWORK_ERROR',
    message: legacyMessage || error.message || 'Network request failed',
    statusCode: error.response?.status || 0
  };
}

async function refreshMobileSession(refreshToken: string): Promise<AuthTokens | null> {
  const response = await axios.post<MobileEnvelope<{ session: MobileSession }>>(
    `${API_CONFIG.BASE_URL}${API_CONFIG.MOBILE_V1_PREFIX}/auth/refresh`,
    { refresh_token: refreshToken },
    { timeout: API_CONFIG.TIMEOUT }
  );

  if (!response.data.success || !response.data.data?.session) {
    return null;
  }

  const session = response.data.data.session;
  const tokens: AuthTokens = {
    jwt: authTokens?.jwt || '',
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    expiresAt: session.expiresAt,
    tokenType: session.tokenType
  };

  authTokens = tokens;
  await saveAuthTokens(tokens);
  return tokens;
}

async function ensureFreshToken(): Promise<string | null> {
  if (!authTokens) return null;

  const bearer = getBearerToken();
  if (bearer) return bearer;

  if (!authTokens.refreshToken) return authTokens.jwt || null;

  if (!refreshPromise) {
    refreshPromise = refreshMobileSession(authTokens.refreshToken).finally(() => {
      refreshPromise = null;
    });
  }

  const refreshed = await refreshPromise;
  if (!refreshed) {
    await clearAuthStorage();
    authTokens = null;
    onUnauthorized?.();
    return null;
  }

  return refreshed.accessToken || refreshed.jwt;
}

function createAxiosInstance(baseURL: string): AxiosInstance {
  const instance = axios.create({
    baseURL,
    timeout: API_CONFIG.TIMEOUT,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' }
  });

  instance.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
    if (!deviceInfo) deviceInfo = await getOrCreateDeviceInfo();
    const headers = getDeviceHeaders(deviceInfo);
    Object.entries(headers).forEach(([key, value]) => {
      config.headers.set(key, value);
    });

    const token = await ensureFreshToken();
    if (token) {
      config.headers.set('Authorization', `Bearer ${token}`);
    }

    return config;
  });

  instance.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
      const config = error.config as InternalAxiosRequestConfig & { _retryCount?: number };
      if (!config) return Promise.reject(parseMobileError(error as AxiosError<MobileEnvelope<unknown>>));

      const status = error.response?.status;
      config._retryCount = config._retryCount || 0;

      if (status === 401 && config._retryCount < 1 && authTokens?.refreshToken) {
        config._retryCount += 1;
        const token = await ensureFreshToken();
        if (token) {
          config.headers.set('Authorization', `Bearer ${token}`);
          return instance(config);
        }
      }

      if (status && status >= 500 && config._retryCount < API_CONFIG.MAX_RETRIES) {
        config._retryCount += 1;
        await sleep(API_CONFIG.RETRY_DELAY_MS * config._retryCount);
        return instance(config);
      }

      return Promise.reject(parseMobileError(error as AxiosError<MobileEnvelope<unknown>>));
    }
  );

  return instance;
}

export const mobileClient = createAxiosInstance(
  `${API_CONFIG.BASE_URL}${API_CONFIG.MOBILE_V1_PREFIX}`
);

export const mobileAliasClient = createAxiosInstance(
  `${API_CONFIG.BASE_URL}${API_CONFIG.MOBILE_V1_ALIAS}`
);

export const apiClient = createAxiosInstance(API_CONFIG.BASE_URL);

export async function mobileGet<T>(
  path: string,
  config?: AxiosRequestConfig
): Promise<T> {
  const response = await mobileClient.get<MobileEnvelope<T>>(path, config);
  if (!response.data.success) {
    throw response.data.error || { code: 'UNKNOWN', message: 'Request failed', statusCode: 500 };
  }
  return response.data.data;
}

export async function mobilePost<T>(
  path: string,
  data?: unknown,
  config?: AxiosRequestConfig
): Promise<T> {
  const response = await mobileClient.post<MobileEnvelope<T>>(path, data, config);
  if (!response.data.success) {
    throw response.data.error || { code: 'UNKNOWN', message: 'Request failed', statusCode: 500 };
  }
  return response.data.data;
}

export async function apiGet<T>(path: string, config?: AxiosRequestConfig): Promise<T> {
  const response = await apiClient.get<T>(path, config);
  return response.data;
}

export async function apiPost<T>(
  path: string,
  data?: unknown,
  config?: AxiosRequestConfig
): Promise<T> {
  const response = await apiClient.post<T>(path, data, config);
  return response.data;
}

export async function apiPatch<T>(
  path: string,
  data?: unknown,
  config?: AxiosRequestConfig
): Promise<T> {
  const response = await apiClient.patch<T>(path, data, config);
  return response.data;
}

export async function apiDelete<T>(
  path: string,
  config?: AxiosRequestConfig
): Promise<T> {
  const response = await apiClient.delete<T>(path, config);
  return response.data;
}

export { parseMobileError, refreshMobileSession };
