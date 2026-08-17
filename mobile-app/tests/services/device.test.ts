/** @jest-environment node */
import { getOrCreateDeviceInfo, getDeviceHeaders } from '../../src/services/device';
import * as storage from '../../src/services/storage';

jest.spyOn(storage, 'getDeviceId');
jest.spyOn(storage, 'saveDeviceId');

describe('device service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('getOrCreateDeviceInfo creates new device id', async () => {
    (storage.getDeviceId as jest.Mock).mockResolvedValue(null);
    const info = await getOrCreateDeviceInfo();
    expect(info.deviceId).toHaveLength(32);
    expect(storage.saveDeviceId).toHaveBeenCalled();
  });

  test('getOrCreateDeviceInfo reuses existing id', async () => {
    (storage.getDeviceId as jest.Mock).mockResolvedValue('existing-id-1234567890123456');
    const info = await getOrCreateDeviceInfo();
    expect(info.deviceId).toBe('existing-id-1234567890123456');
    expect(storage.saveDeviceId).not.toHaveBeenCalled();
  });

  test('getOrCreateDeviceInfo sets platform ios', async () => {
    (storage.getDeviceId as jest.Mock).mockResolvedValue('id');
    const info = await getOrCreateDeviceInfo();
    expect(info.platform).toBe('ios');
  });

  test('getOrCreateDeviceInfo sets app version', async () => {
    (storage.getDeviceId as jest.Mock).mockResolvedValue('id');
    const info = await getOrCreateDeviceInfo();
    expect(info.appVersion).toBe('1.0.0');
  });

  test('getDeviceHeaders returns all required headers', () => {
    const headers = getDeviceHeaders({
      deviceId: 'test-id',
      platform: 'ios',
      appVersion: '1.0.0',
      osVersion: '17.0',
      deviceModel: 'iPhone'
    });
    expect(headers['x-device-id']).toBe('test-id');
    expect(headers['x-device-platform']).toBe('ios');
    expect(headers['x-app-version']).toBe('1.0.0');
    expect(headers['x-os-version']).toBe('17.0');
    expect(headers['x-device-model']).toBe('iPhone');
    expect(headers['x-api-version']).toBe('v1');
  });
});
