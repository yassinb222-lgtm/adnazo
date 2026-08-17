import { apiPost } from './client';

export type ReportReason = 'scam' | 'fake_ad' | 'spam' | 'wrong_category' | 'copyright';

export async function submitAdReport(adId: number, reason: ReportReason, details?: string) {
  return apiPost('/api/reports', { ad_id: adId, reason, details });
}
