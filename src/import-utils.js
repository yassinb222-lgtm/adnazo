function normalizeImportedAd(raw) {
  const title = raw.title || raw.advertisement_title || raw.product_name || 'Untitled ad';
  const description = raw.description || raw.summary || '';
  const country = raw.country || raw.country_name || '';
  const city = raw.city || raw.region || '';
  const platform = raw.platform || raw.platform_source || raw.source || 'Unknown';
  const category = raw.category || raw.category_name || '';
  const websiteLink = raw.website_link || raw.website || raw.link || '';
  const productName = raw.product_name || raw.product || title;
  const brand = raw.brand || raw.brand_name || '';

  return {
    product_name: productName,
    title,
    description,
    country,
    city,
    platform,
    category,
    website_link: websiteLink,
    brand,
    status: 'pending_review',
    is_draft: false,
    is_archived: false
  };
}

function buildDuplicateKey(ad) {
  return [
    (ad.title || '').toString().trim().toLowerCase().replace(/\s+/g, '-'),
    (ad.description || '').toString().trim().toLowerCase().replace(/\s+/g, '-'),
    (ad.country || '').toString().trim().toLowerCase().replace(/\s+/g, '-'),
    (ad.city || '').toString().trim().toLowerCase().replace(/\s+/g, '-'),
    (ad.platform || '').toString().trim().toLowerCase().replace(/\s+/g, '-')
  ].join('|');
}

function findDuplicateInList(existingAds = [], candidateAd) {
  const candidateKey = buildDuplicateKey(candidateAd);
  return existingAds.some((ad) => buildDuplicateKey(ad) === candidateKey);
}

module.exports = {
  normalizeImportedAd,
  buildDuplicateKey,
  findDuplicateInList
};
