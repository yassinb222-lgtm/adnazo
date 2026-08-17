import { Platform } from 'react-native';
import { getOrCreateDeviceInfo } from './device';
import { updateDevice } from '../api/mobile';
import { saveFcmToken, loadFcmToken } from './storage';
import { PushNotificationPayload } from '../types';
import { PUSH_NOTIFICATION_TYPES } from '../utils/constants';
import branding from '../config/branding';

type NotificationHandler = (notification: PushNotificationPayload) => void;

let fcmModule: { getToken: () => Promise<string>; onMessage: (cb: (msg: unknown) => void) => () => void } | null = null;
let messageUnsubscribe: (() => void) | null = null;
let onNotification: NotificationHandler | null = null;

export function setNotificationHandler(handler: NotificationHandler): void {
  onNotification = handler;
}

async function loadFcmModule(): Promise<typeof fcmModule> {
  if (fcmModule) return fcmModule;
  try {
    const messaging = require('@react-native-firebase/messaging').default;
    fcmModule = {
      getToken: () => messaging().getToken(),
      onMessage: (cb) => {
        const unsub = messaging().onMessage(cb);
        return unsub;
      }
    };
  } catch {
    fcmModule = null;
  }
  return fcmModule;
}

function parseNotification(data: Record<string, unknown>): PushNotificationPayload | null {
  const type = String(data.type || data.notification_type || '');
  if (!PUSH_NOTIFICATION_TYPES.includes(type as typeof PUSH_NOTIFICATION_TYPES[number])) {
    return null;
  }
  return {
    type: type as PushNotificationPayload['type'],
    title: String(data.title || branding.defaultNotificationTitle),
    body: String(data.body || ''),
    data
  };
}

export async function requestPushPermission(): Promise<boolean> {
  const fcm = await loadFcmModule();
  if (!fcm) return false;

  try {
    const messaging = require('@react-native-firebase/messaging').default;
    const authStatus = await messaging().requestPermission();
    return (
      authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
      authStatus === messaging.AuthorizationStatus.PROVISIONAL
    );
  } catch {
    return false;
  }
}

export async function getFcmToken(): Promise<string | null> {
  const cached = await loadFcmToken();
  if (cached) return cached;

  const fcm = await loadFcmModule();
  if (!fcm) return null;

  try {
    const token = await fcm.getToken();
    await saveFcmToken(token);
    return token;
  } catch {
    return null;
  }
}

export async function registerPushWithBackend(): Promise<boolean> {
  const token = await getFcmToken();
  if (!token) return false;

  const device = await getOrCreateDeviceInfo();
  await updateDevice(device, token);
  return true;
}

export async function initializePushNotifications(): Promise<void> {
  const granted = await requestPushPermission();
  if (!granted) return;

  const token = await getFcmToken();
  if (token) {
    await registerPushWithBackend();
  }

  const fcm = await loadFcmModule();
  if (!fcm) return;

  if (messageUnsubscribe) messageUnsubscribe();

  messageUnsubscribe = fcm.onMessage((remoteMessage: unknown) => {
    const msg = remoteMessage as { notification?: { title?: string; body?: string }; data?: Record<string, unknown> };
    const payload = parseNotification({
      ...msg.data,
      title: msg.notification?.title,
      body: msg.notification?.body
    });
    if (payload && onNotification) {
      onNotification(payload);
    }
  });
}

export function handleNotificationOpen(data: Record<string, unknown>): PushNotificationPayload | null {
  return parseNotification(data);
}

export async function unregisterPush(): Promise<void> {
  if (messageUnsubscribe) {
    messageUnsubscribe();
    messageUnsubscribe = null;
  }
}

export function getSupportedNotificationTypes(): readonly string[] {
  return PUSH_NOTIFICATION_TYPES;
}

export function isPushAvailable(): boolean {
  return Platform.OS === 'ios' || Platform.OS === 'android';
}

export function createMockNotification(
  type: PushNotificationPayload['type']
): PushNotificationPayload {
  const titles: Record<PushNotificationPayload['type'], string> = {
    message: 'New Message',
    ad_approval: 'Ad Approved',
    subscription_renewal: 'Subscription Renewed',
    payment_confirmation: 'Payment Confirmed',
    verification_update: 'Verification Update'
  };
  return {
    type,
    title: titles[type],
    body: `You have a new ${type.replace('_', ' ')} notification.`
  };
}
