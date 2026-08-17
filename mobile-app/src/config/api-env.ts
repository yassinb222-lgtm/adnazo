declare const __DEV__: boolean;

import { NativeModules, Platform } from 'react-native';

const PRODUCTION_API_URL = 'https://adnazo.com';
const DEVELOPMENT_API_URL = 'http://localhost:3000';
const DEV_API_PORT = '3000';

function resolveDevApiHost(): string | null {
    const scriptURL =
        NativeModules.SourceCode?.getConstants?.()?.scriptURL ||
        (NativeModules.SourceCode as { scriptURL?: string } | undefined)?.scriptURL;

    if (!scriptURL) return null;

    const match = scriptURL.match(/^https?:\/\/([^/:]+)(?::\d+)?/);
    return match?.[1] || null;
}

/**
 * Resolve API base URL — production never defaults to localhost.
 */
export function resolveApiBaseUrl(): string {
    const envUrl =
        typeof process !== 'undefined' && process.env && process.env.API_BASE_URL
            ? String(process.env.API_BASE_URL).trim()
            : '';

    if (__DEV__) {
        if (envUrl) return envUrl;

        if (Platform.OS === 'android') {
            const metroHost = resolveDevApiHost();
            if (metroHost && metroHost !== 'localhost' && metroHost !== '127.0.0.1') {
                return `http://${metroHost}:${DEV_API_PORT}`;
            }
        }

        return DEVELOPMENT_API_URL;
    }

    if (!envUrl || envUrl.includes('localhost') || envUrl.includes('127.0.0.1')) {
        return PRODUCTION_API_URL;
    }

    return envUrl;
}

export function validateMobileApiConfig(): { ok: boolean; baseUrl: string; errors: string[] } {
    const baseUrl = resolveApiBaseUrl();
    const errors: string[] = [];

    if (!baseUrl.startsWith('http://') && !baseUrl.startsWith('https://')) {
        errors.push('API URL must start with http:// or https://');
    }

    if (!__DEV__ && (baseUrl.includes('localhost') || baseUrl.includes('127.0.0.1'))) {
        errors.push('Production build must not use localhost API URL');
    }

    return { ok: errors.length === 0, baseUrl, errors };
}

export const API_ENV = {
    PRODUCTION_URL: PRODUCTION_API_URL,
    DEVELOPMENT_URL: DEVELOPMENT_API_URL
};
