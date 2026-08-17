import { mobileGet, mobilePost } from './client';
import { DeviceInfo } from '../types';

export async function getHealth(): Promise<{
  status: string;
  version: string;
  mobileApiVersion: string;
}> {
  const { apiGet } = await import('./client');
  return apiGet('/api/v1/health');
}

export async function getPushStatus(): Promise<{
  readiness: { fcm: boolean; apns: boolean; queueOperational: boolean };
  pendingCount: number;
  supportedTypes: string[];
}> {
  return mobileGet('/push/status');
}

export async function updateDevice(
  device: DeviceInfo,
  pushToken?: string
): Promise<{ device: DeviceInfo }> {
  return mobilePost('/device/update', {
    device_id: device.deviceId,
    platform: device.platform,
    app_version: device.appVersion,
    os_version: device.osVersion,
    device_model: device.deviceModel,
    push_token: pushToken,
    push_provider: device.platform === 'ios' ? 'apns' : 'fcm'
  });
}

export async function revokeDevice(deviceId: string): Promise<{ message: string }> {
  return mobilePost('/device/revoke', { device_id: deviceId });
}

export async function getDevices(): Promise<{ devices: DeviceInfo[]; count: number }> {
  return mobileGet('/devices');
}

export async function getMobileRecommendations(
  type: 'personalized' | 'trending' | 'popular' | 'new',
  limit = 8
): Promise<{ ads: unknown[]; count: number }> {
  return mobileGet('/recommendations', { params: { type, limit } });
}
