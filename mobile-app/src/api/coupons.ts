import { apiDelete, apiGet, apiPatch, apiPost } from './client';
import { listOf } from './list';

export type SellerCoupon = {
  id: number;
  seller_id: number;
  code: string;
  discount_type: 'percentage' | 'fixed' | string;
  discount_value: number;
  start_date?: string | null;
  end_date?: string | null;
  max_uses?: number | null;
  used_count?: number;
  active?: boolean;
  created_at?: string;
};

export async function createCoupon(body: {
  code: string;
  discount_type: string;
  discount_value: number;
  max_uses?: number;
  start_date?: string;
  end_date?: string;
}) {
  return apiPost<SellerCoupon>('/api/coupons', body);
}

export async function listCoupons(): Promise<SellerCoupon[]> {
  const data = await apiGet<unknown>('/api/coupons');
  return listOf<SellerCoupon>(data);
}

export async function updateCoupon(id: number, body: Partial<SellerCoupon>) {
  return apiPatch<SellerCoupon>(`/api/coupons/${id}`, body);
}

export async function deleteCoupon(id: number) {
  return apiDelete(`/api/coupons/${id}`);
}

export async function validateCoupon(code: string) {
  return apiPost<{ valid: boolean; coupon?: SellerCoupon; error?: string }>('/api/coupons/validate', { code });
}
