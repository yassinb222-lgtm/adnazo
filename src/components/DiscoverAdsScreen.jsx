import React, { useEffect, useState, useCallback } from 'react';

/**
 * DiscoverAdsScreen — Adnazo Discovery MVP (Phase 17.1)
 * Mobile discovery surface: facet filters + keyword search against
 * /api/discovery/search.
 */
const API = '/api/discovery';

export default function DiscoverAdsScreen() {
  const [filters, setFilters] = useState({
    keyword: '',
    platform: '',
    country: '',
    city: '',
    category: '',
    gender: '',
    date_range: 'any'
  });
  const [platforms, setPlatforms] = useState([]);
  const [categories, setCategories] = useState([]);
  const [results, setResults] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadFacets = useCallback(async () => {
    try {
      const [p, c] = await Promise.all([
        fetch(`${API}/platforms`).then((r) => r.json()),
        fetch(`${API}/categories`).then((r) => r.json())
      ]);
      setPlatforms(p.platforms || []);
      setCategories(c.categories || []);
    } catch (e) {
      // facets are non-critical
    }
  }, []);

  const search = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      Object.entries(filters).forEach(([k, v]) => { if (v) qs.set(k, v); });
      const res = await fetch(`${API}/search?${qs.toString()}`).then((r) => r.json());
      setResults(res.rows || []);
      setTotal(res.total || 0);
    } catch (e) {
      setError('Search failed.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => { loadFacets(); }, [loadFacets]);

  const set = (key) => (e) => setFilters((f) => ({ ...f, [key]: e.target.value }));

  return (
    <div className="discover-screen">
      <h2>Discover Ads</h2>

      <input value={filters.keyword} onChange={set('keyword')} placeholder="Keyword (e.g. black jacket)" />
      <input value={filters.country} onChange={set('country')} placeholder="Country" />
      <input value={filters.city} onChange={set('city')} placeholder="City" />

      <select value={filters.platform} onChange={set('platform')}>
        <option value="">All platforms</option>
        {platforms.map((p) => (
          <option key={p.source_key || p.platform} value={p.source_key || p.platform}>
            {p.display_name || p.source_key || p.platform}
          </option>
        ))}
      </select>

      <select value={filters.category} onChange={set('category')}>
        <option value="">All categories</option>
        {categories.map((c) => (
          <option key={c.category} value={c.category}>{c.category} ({c.count})</option>
        ))}
      </select>

      <select value={filters.gender} onChange={set('gender')}>
        <option value="">All genders</option>
        <option value="men">Men</option>
        <option value="women">Women</option>
        <option value="kids">Kids</option>
      </select>

      <select value={filters.date_range} onChange={set('date_range')}>
        <option value="any">Any time</option>
        <option value="last_7_days">Last 7 days</option>
        <option value="last_30_days">Last 30 days</option>
      </select>

      <button onClick={search} disabled={loading}>{loading ? 'Searching…' : 'Search'}</button>
      {error && <p className="error">{error}</p>}
      {total > 0 && <p className="meta">{results.length} of {total} results</p>}

      <ul className="result-list">
        {results.map((ad) => (
          <li key={ad.id}>
            <strong>{ad.ad_title || ad.title || 'Advertisement'}</strong>
            <div className="meta">{ad.advertiser_name} · {ad.city} · {ad.source_platform}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}