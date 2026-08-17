import React from 'react';

/**
 * SearchResultScreen — Adnazo Discovery MVP (Phase 17.1)
 * Renders a single result list shared by discovery and recovery surfaces.
 * Accepts results in one of two shapes:
 *   - plain rows: [{ id, ad_title, advertiser_name, ... }]
 *   - ranked entries: [{ ad: {...}, score, reasons }]
 */
export default function SearchResultScreen({ results = [], onSelect }) {
  if (!results || results.length === 0) {
    return <p className="empty">No results.</p>;
  }

  return (
    <div className="search-result-screen">
      <ul className="result-list">
        {results.map((entry, idx) => {
          const ad = entry.ad || entry;
          const score = typeof entry.score === 'number' ? entry.score : null;
          return (
            <li key={ad.id || idx} onClick={() => onSelect && onSelect(ad)}>
              <strong>{ad.ad_title || ad.title || 'Advertisement'}</strong>
              <div className="meta">
                {ad.advertiser_name || ''} · {ad.city || ''} · {ad.source_platform || ''}
                {score !== null ? ` · score ${score}` : ''}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}