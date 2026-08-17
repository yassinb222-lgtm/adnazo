/** @jest-environment node */
import {
  formatNumber,
  truncateText,
  formatDate,
  getImageUrl,
  debounce,
  generateDeviceId,
  isTokenExpired,
  sleep
} from '../../src/utils/formatters';

describe('formatters', () => {
  test('formatNumber handles thousands', () => {
    expect(formatNumber(1500)).toBe('1.5K');
    expect(formatNumber(999)).toBe('999');
  });

  test('formatNumber handles millions', () => {
    expect(formatNumber(2_500_000)).toBe('2.5M');
  });

  test('formatNumber handles zero', () => {
    expect(formatNumber(0)).toBe('0');
  });

  test('truncateText shortens long text', () => {
    expect(truncateText('Hello World', 8)).toBe('Hello...');
  });

  test('truncateText returns short text unchanged', () => {
    expect(truncateText('Hi', 10)).toBe('Hi');
  });

  test('truncateText handles empty string', () => {
    expect(truncateText('', 10)).toBe('');
  });

  test('formatDate formats ISO string', () => {
    const result = formatDate('2026-08-12T10:00:00.000Z');
    expect(result).toBeTruthy();
  });

  test('formatDate handles invalid date', () => {
    const result = formatDate('invalid');
    expect(typeof result).toBe('string');
  });

  test('getImageUrl with absolute path', () => {
    expect(getImageUrl('http://localhost:3000', 'https://cdn.test/img.jpg')).toBe('https://cdn.test/img.jpg');
  });

  test('getImageUrl with relative path', () => {
    expect(getImageUrl('http://localhost:3000', '/uploads/ad.jpg')).toBe('http://localhost:3000/uploads/ad.jpg');
  });

  test('getImageUrl returns undefined for empty', () => {
    expect(getImageUrl('http://localhost:3000', undefined)).toBeUndefined();
  });

  test('debounce delays execution', (done) => {
    let count = 0;
    const fn = debounce(() => { count++; }, 50);
    fn();
    fn();
    setTimeout(() => {
      expect(count).toBe(1);
      done();
    }, 100);
  });

  test('generateDeviceId returns 32 chars', () => {
    const id = generateDeviceId();
    expect(id).toHaveLength(32);
    expect(/^[0-9a-f]+$/.test(id)).toBe(true);
  });

  test('generateDeviceId is unique', () => {
    expect(generateDeviceId()).not.toBe(generateDeviceId());
  });

  test('isTokenExpired returns true for past date', () => {
    expect(isTokenExpired('2020-01-01T00:00:00.000Z')).toBe(true);
  });

  test('isTokenExpired returns false for future date', () => {
    expect(isTokenExpired('2099-01-01T00:00:00.000Z')).toBe(false);
  });

  test('isTokenExpired returns true when undefined', () => {
    expect(isTokenExpired(undefined)).toBe(true);
  });

  test('sleep resolves after delay', async () => {
    const start = Date.now();
    await sleep(50);
    expect(Date.now() - start).toBeGreaterThanOrEqual(40);
  });
});
