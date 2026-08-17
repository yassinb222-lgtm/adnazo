import { apiGet, apiPatch } from './client';

export type UserPreferences = {
  language: 'ar' | 'en' | 'fr' | string;
  theme: 'light' | 'dark' | 'system' | string;
  notifications_enabled: boolean;
};

export async function getPreferences(): Promise<UserPreferences> {
  return apiGet('/api/user/preferences');
}

export async function updatePreferences(body: Partial<UserPreferences>): Promise<UserPreferences> {
  return apiPatch('/api/user/preferences', body);
}
