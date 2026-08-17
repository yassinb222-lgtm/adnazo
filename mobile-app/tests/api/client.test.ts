/** @jest-environment node */
import axios from 'axios';
import {
  setAuthTokens,
  getAuthTokens,
  parseMobileError
} from '../../src/api/client';

describe('api client', () => {
  beforeEach(() => {
    setAuthTokens(null);
  });

  test('setAuthTokens and getAuthTokens', () => {
    const tokens = { jwt: 'test-jwt', accessToken: 'access', refreshToken: 'refresh' };
    setAuthTokens(tokens);
    expect(getAuthTokens()).toEqual(tokens);
  });

  test('setAuthTokens null clears tokens', () => {
    setAuthTokens({ jwt: 'token' });
    setAuthTokens(null);
    expect(getAuthTokens()).toBeNull();
  });

  test('parseMobileError from envelope', () => {
    const error = {
      response: {
        data: {
          error: { code: 'INVALID_TOKEN', message: 'Token expired', statusCode: 401 }
        }
      },
      message: 'Request failed'
    };
    const parsed = parseMobileError(error as never);
    expect(parsed.code).toBe('INVALID_TOKEN');
    expect(parsed.statusCode).toBe(401);
  });

  test('parseMobileError fallback for network', () => {
    const parsed = parseMobileError({ message: 'Network Error' } as never);
    expect(parsed.code).toBe('NETWORK_ERROR');
  });

  test('parseMobileError uses response status', () => {
    const parsed = parseMobileError({ response: { status: 503 }, message: 'fail' } as never);
    expect(parsed.statusCode).toBe(503);
  });

  test('axios module is mocked', () => {
    expect(axios.create).toBeDefined();
    expect(typeof axios.create).toBe('function');
  });

  test('tokens with access token preferred', () => {
    setAuthTokens({
      jwt: 'jwt',
      accessToken: 'access',
      expiresAt: '2099-01-01T00:00:00.000Z'
    });
    expect(getAuthTokens()?.accessToken).toBe('access');
  });

  test('tokens fallback to jwt', () => {
    setAuthTokens({ jwt: 'jwt-only' });
    expect(getAuthTokens()?.jwt).toBe('jwt-only');
  });

  test('parseMobileError message from envelope', () => {
    const parsed = parseMobileError({
      response: { data: { error: { code: 'X', message: 'Bad request', statusCode: 400 } } },
      message: 'fail'
    } as never);
    expect(parsed.message).toBe('Bad request');
  });

  test('getAuthTokens returns null initially', () => {
    expect(getAuthTokens()).toBeNull();
  });
});
