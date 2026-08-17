import { apiGet, apiPost } from './client';
import { listOf } from './list';

export type Review = {
  id: number;
  rating: number;
  review_text?: string;
  reviewer_name?: string;
  created_at?: string;
};

export async function listReviews(sellerId: number): Promise<{ items: Review[]; average?: number; count?: number }> {
  const data = await apiGet<unknown>(`/api/reviews/${sellerId}`);
  const items = listOf<Review>(data, ['items', 'reviews']);
  const rec = data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  return {
    items,
    average: Number(rec.average ?? rec.avg_rating ?? rec.average_rating) || undefined,
    count: Number(rec.count ?? rec.review_count ?? items.length) || items.length
  };
}

export async function createReview(sellerId: number, rating: number, reviewText: string) {
  return apiPost<Review>('/api/reviews', {
    seller_id: sellerId,
    rating,
    review_text: reviewText
  });
}
