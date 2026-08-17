export function formatNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export function truncateText(text: string, maxLength: number): string {
  if (!text) return '';
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength - 3) + '...';
}

export function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  } catch {
    return iso;
  }
}

export function formatPrice(price?: number, currency = 'د.م'): string {
  if (price == null || Number.isNaN(price)) return 'السعر عند الطلب';
  return `${price.toLocaleString('ar-MA')} ${currency}`;
}

export function getAdLocation(ad: { city?: string; country?: string }): string {
  if (ad.city && ad.country) return `${ad.city}، ${ad.country}`;
  return ad.city || ad.country || 'المغرب';
}

export function formatRelativeTimeAr(iso?: string, index = 0): string {
  const samples = ['منذ ساعة', 'منذ ساعتين', 'منذ 3 ساعات', 'منذ يوم'];
  if (!iso) return samples[index % samples.length];

  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diffMs / 60000);
  const hours = Math.floor(diffMs / 3600000);
  const days = Math.floor(diffMs / 86400000);

  if (minutes < 60) return 'منذ ساعة';
  if (hours === 1) return 'منذ ساعة';
  if (hours === 2) return 'منذ ساعتين';
  if (hours < 12) return `منذ ${hours} ساعات`;
  if (days === 1) return 'منذ يوم';
  if (days === 2) return 'منذ يومين';
  return `منذ ${days} أيام`;
}

export function getImageUrl(baseUrl: string, path?: string): string | undefined {
  if (!path) return undefined;
  if (path.startsWith('http')) return path;
  return `${baseUrl.replace(/\/$/, '')}${path.startsWith('/') ? path : `/${path}`}`;
}

export function debounce<T extends (...args: unknown[]) => void>(
  fn: T,
  delayMs: number
): (...args: Parameters<T>) => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return (...args: Parameters<T>) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delayMs);
  };
}

export function generateDeviceId(): string {
  const chars = '0123456789abcdef';
  let id = '';
  for (let i = 0; i < 32; i++) {
    id += chars[Math.floor(Math.random() * chars.length)];
  }
  return id;
}

export function isTokenExpired(expiresAt?: string): boolean {
  if (!expiresAt) return true;
  return new Date(expiresAt).getTime() <= Date.now();
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
