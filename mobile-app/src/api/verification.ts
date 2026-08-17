import { apiGet, apiPost } from './client';

export type VerificationStatus = {
  status?: string;
  type?: string;
  badges?: Array<{ type: string; badge: string }>;
};

export async function requestVerification(type: string) {
  return apiPost('/api/verification/request', { type });
}

export async function getVerificationStatus(): Promise<VerificationStatus> {
  return apiGet('/api/verification/status');
}
