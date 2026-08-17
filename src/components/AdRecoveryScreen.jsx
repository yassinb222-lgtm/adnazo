import React, { useState } from 'react';

/**
 * AdRecoveryScreen — Adnazo Discovery MVP (Phase 17.1)
 * Natural-language ad recovery against /api/discovery/recover.
 */
const API = '/api/discovery/recover';

export default function AdRecoveryScreen() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [parsed, setParsed] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function runRecovery(text) {
    const q = (text || query).trim();
    if (!q) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q })
      }).then((r) => r.json());
      setResults(res.results || []);
      setParsed(res.parsed || null);
    } catch (e) {
      setError('Recovery failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="recovery-screen">
      <h2>Ad Recovery</h2>
      <textarea
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="I saw a men's black jacket ad in Nador on Facebook last week…"
      />
      <button onClick={() => runRecovery()} disabled={loading}>
        {loading ? 'Searching…' : 'Find it'}
      </button>
      {error && <p className="error">{error}</p>}
      {parsed && parsed.keyword && <p className="meta">Understood: {parsed.keyword}</p>}

      <ul className="result-list">
        {results.map((entry) => {
          const ad = entry.ad || entry;
          return (
            <li key={ad.id}>
              <strong>{ad.ad_title || ad.title || 'Advertisement'}</strong>
              <div className="meta">
                {ad.advertiser_name} · {ad.city} · {ad.source_platform}
                {typeof entry.score === 'number' ? ` · score ${entry.score}` : ''}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}