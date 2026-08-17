/** @jest-environment node */
import {
  API_CONFIG,
  STORAGE_KEYS,
  APP_CONFIG,
  RECOMMENDATION_TYPES,
  PUSH_NOTIFICATION_TYPES,
  TAB_ROUTES,
  AUTH_ROUTES
} from '../../src/utils/constants';

describe('constants', () => {
  test('API_CONFIG has base URL', () => {
    expect(API_CONFIG.BASE_URL).toBeTruthy();
    expect(API_CONFIG.MOBILE_V1_PREFIX).toBe('/api/mobile/v1');
    expect(API_CONFIG.MOBILE_V1_ALIAS).toBe('/api/v1/mobile');
  });

  test('API_CONFIG timeout and retries', () => {
    expect(API_CONFIG.TIMEOUT).toBe(30000);
    expect(API_CONFIG.MAX_RETRIES).toBe(3);
    expect(API_CONFIG.RETRY_DELAY_MS).toBe(1000);
  });

  test('STORAGE_KEYS are prefixed', () => {
    expect(STORAGE_KEYS.JWT).toContain('@adnazo');
    expect(STORAGE_KEYS.ACCESS_TOKEN).toContain('@adnazo');
    expect(STORAGE_KEYS.REFRESH_TOKEN).toContain('@adnazo');
    expect(STORAGE_KEYS.USER).toContain('@adnazo');
    expect(STORAGE_KEYS.DEVICE_ID).toContain('@adnazo');
    expect(STORAGE_KEYS.FCM_TOKEN).toContain('@adnazo');
  });

  test('APP_CONFIG defaults', () => {
    expect(APP_CONFIG.APP_VERSION).toBe('1.0.0');
    expect(APP_CONFIG.API_VERSION).toBe('v1');
    expect(APP_CONFIG.DEFAULT_PAGE_SIZE).toBe(20);
    expect(APP_CONFIG.RECOMMENDATION_LIMIT).toBe(8);
    expect(APP_CONFIG.SIMILAR_ADS_LIMIT).toBe(6);
  });

  test('RECOMMENDATION_TYPES has 4 types', () => {
    expect(RECOMMENDATION_TYPES).toHaveLength(4);
    expect(RECOMMENDATION_TYPES).toContain('personalized');
    expect(RECOMMENDATION_TYPES).toContain('trending');
  });

  test('PUSH_NOTIFICATION_TYPES has 5 types', () => {
    expect(PUSH_NOTIFICATION_TYPES).toHaveLength(5);
    expect(PUSH_NOTIFICATION_TYPES).toContain('message');
    expect(PUSH_NOTIFICATION_TYPES).toContain('payment_confirmation');
  });

  test('TAB_ROUTES defines all tabs', () => {
    expect(TAB_ROUTES.HOME).toBe('Home');
    expect(TAB_ROUTES.SEARCH).toBe('Search');
    expect(TAB_ROUTES.ADS).toBe('Ads');
    expect(TAB_ROUTES.FAVORITES).toBe('Favorites');
    expect(TAB_ROUTES.PROFILE).toBe('Profile');
  });

  test('AUTH_ROUTES defines auth screens', () => {
    expect(AUTH_ROUTES.LOGIN).toBe('Login');
    expect(AUTH_ROUTES.REGISTER).toBe('Register');
    expect(AUTH_ROUTES.FORGOT_PASSWORD).toBe('ForgotPassword');
  });
});
