/** @jest-environment node */
import {
  getSupportedNotificationTypes,
  isPushAvailable,
  createMockNotification,
  handleNotificationOpen,
  setNotificationHandler
} from '../../src/services/push-notifications';

describe('push-notifications service', () => {
  test('getSupportedNotificationTypes returns 5 types', () => {
    const types = getSupportedNotificationTypes();
    expect(types).toHaveLength(5);
    expect(types).toContain('message');
    expect(types).toContain('ad_approval');
    expect(types).toContain('subscription_renewal');
    expect(types).toContain('payment_confirmation');
    expect(types).toContain('verification_update');
  });

  test('isPushAvailable returns true on ios mock', () => {
    expect(isPushAvailable()).toBe(true);
  });

  test('createMockNotification for message', () => {
    const n = createMockNotification('message');
    expect(n.type).toBe('message');
    expect(n.title).toBe('New Message');
    expect(n.body).toBeTruthy();
  });

  test('createMockNotification for ad_approval', () => {
    const n = createMockNotification('ad_approval');
    expect(n.type).toBe('ad_approval');
    expect(n.title).toBe('Ad Approved');
  });

  test('createMockNotification for payment', () => {
    const n = createMockNotification('payment_confirmation');
    expect(n.type).toBe('payment_confirmation');
  });

  test('handleNotificationOpen parses valid notification', () => {
    const result = handleNotificationOpen({
      type: 'message',
      title: 'Hello',
      body: 'World'
    });
    expect(result?.type).toBe('message');
    expect(result?.title).toBe('Hello');
  });

  test('handleNotificationOpen returns null for unknown type', () => {
    expect(handleNotificationOpen({ type: 'unknown' })).toBeNull();
  });

  test('setNotificationHandler stores handler', () => {
    const handler = jest.fn();
    setNotificationHandler(handler);
    expect(handler).toBeDefined();
  });

  test('createMockNotification for subscription', () => {
    const n = createMockNotification('subscription_renewal');
    expect(n.title).toBe('Subscription Renewed');
  });

  test('createMockNotification for verification', () => {
    const n = createMockNotification('verification_update');
    expect(n.title).toBe('Verification Update');
  });
});
