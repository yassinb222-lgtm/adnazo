import { Platform } from 'react-native';
import { APP_CONFIG } from '../utils/constants';
import { DeviceInfo } from '../types';
import { generateDeviceId } from '../utils/formatters';
import { getDeviceId, saveDeviceId } from './storage';

export async function getOrCreateDeviceInfo(): Promise<DeviceInfo> {
  let deviceId = await getDeviceId();
  if (!deviceId) {
    deviceId = generateDeviceId();
    await saveDeviceId(deviceId);
  }

  return {
    deviceId,
    platform: Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'unknown',
    appVersion: APP_CONFIG.APP_VERSION,
    osVersion: String(Platform.Version),
    deviceModel: Platform.OS === 'ios' ? 'iPhone' : 'Android'
  };
}

export function getDeviceHeaders(device: DeviceInfo): Record<string, string> {
  return {
    'x-device-id': device.deviceId,
    'x-device-platform': device.platform,
    'x-app-version': device.appVersion,
    'x-os-version': device.osVersion,
    'x-device-model': device.deviceModel,
    'x-api-version': APP_CONFIG.API_VERSION
  };
}
