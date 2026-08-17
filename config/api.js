/**
 * Centralized API Configuration
 * All frontend API calls should use API_BASE_URL
 */
export const API_BASE_URL = 'http://localhost:3000/api';

/**
 * Fallback stats when the API is unavailable
 */
export const DEFAULT_STATS = {
  ads: 0,
  brands: 0,
  products: 0,
  users: 0
};

/**
 * Fetch stats with fallback - never crashes
 */
export async function fetchStats() {
  try {
    const res = await fetch(`${API_BASE_URL}/stats`);
    if (!res.ok) return DEFAULT_STATS;
    const data = await res.json();
    return data || DEFAULT_STATS;
  } catch (err) {
    console.error('Failed to load stats:', err);
    return DEFAULT_STATS;
  }
}