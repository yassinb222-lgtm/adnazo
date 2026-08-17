import React from 'react';
import PropTypes from 'prop-types';

export default function AdCard({ ad }) {
  return (
    <article className="ad-card" aria-labelledby={`ad-title-${ad.id}`} tabIndex={0}>
      <img
        src={ad.image_url || 'https://via.placeholder.com/400x250'}
        alt={ad.title || 'صورة الإعلان'}
      />

      <div className="ad-content">
        <h3 id={`ad-title-${ad.id}`}>{ad.title}</h3>

        <p>{ad.description}</p>

        <span className={`platform ${String(ad.platform || '').toLowerCase()}`}>{ad.platform}</span>
      </div>
    </article>
  );
}

AdCard.propTypes = {
  ad: PropTypes.shape({
    id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
    title: PropTypes.string,
    description: PropTypes.string,
    image_url: PropTypes.string,
    platform: PropTypes.string,
  }).isRequired,
};
