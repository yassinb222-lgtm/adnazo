let adsData = [];
let allAds = [];
let currentView = 'grid';
let lastSearchResults = [];
let recentAds = [];

const countries = [];

// Reference data cache
const referenceDataCache = {
  countries: null,
  cities: null,
  categories: null,
  platforms: null,
  ageGroups: null,
  genders: null,
  adTypes: null,
  adObjectives: null
};

const CACHE_TTL = 5 * 60 * 1000; // 5 minutes
const cacheTimestamps = {};

async function fetchReferenceData(key, endpoint) {
  const now = Date.now();
  if (referenceDataCache[key] && cacheTimestamps[key] && (now - cacheTimestamps[key]) < CACHE_TTL) {
    return referenceDataCache[key];
  }
  try {
    const response = await fetch(`http://localhost:3000${endpoint}`);
    if (!response.ok) return referenceDataCache[key] || [];
    const data = await response.json();
    referenceDataCache[key] = Array.isArray(data) ? data : [];
    cacheTimestamps[key] = now;
    return referenceDataCache[key];
  } catch (_) {
    return referenceDataCache[key] || [];
  }
}

function normalizeAd(ad) {
  return {
    ...ad,
    id: ad.id,
    title: ad.title || ad.product_name || 'إعلان بدون عنوان',
    description: ad.description || 'لا يوجد وصف متوفر',
    image: ad.image_url || ad.image || 'https://images.unsplash.com/photo-1495020689067-958852a7765e?auto=format&fit=crop&w=800&q=80',
    platform: ad.platform || ad.platform_source || 'Unknown',
    country: ad.country || 'غير محدد',
    region: ad.city || ad.region || 'غير محدد',
    category: ad.category || 'غير محدد',
    advertiser: ad.brand || ad.product_name || 'معلن',
    website: ad.website_link || ad.website || '#',
    video: ad.video_url || '',
    status: ad.status || 'active',
    views: Number(ad.views || 0),
    favorites: Number(ad.favorites || 0)
  };
}

async function loadAds() {
  const params = new URLSearchParams({
    country: document.getElementById('countrySelect')?.value || '',
    city: document.getElementById('regionSelect')?.value || '',
    platform: document.getElementById('platformSelect')?.value || '',
    category: document.getElementById('categorySelect')?.value || '',
    brand: document.getElementById('brandSelect')?.value || '',
    q: document.getElementById('searchInput')?.value || '',
    sortBy: document.getElementById('sortSelect')?.value || 'newest'
  });

  try {
    const response = await fetch(`http://localhost:3000/api/ads?${params.toString()}`);
    if (!response.ok) throw new Error('Failed to load ads');
    const data = await response.json();
    allAds = (data || []).map(normalizeAd);
    adsData = [...allAds];
    renderAdsList(adsData);
    populateFilters(allAds);
  } catch (err) {
    allAds = [];
    adsData = [];
    renderAdsList([]);
    const meta = document.getElementById('resultsMeta');
    if (meta) meta.textContent = 'تعذّر تحميل الإعلانات.';
  }
}

function populateFilters(items) {
  // Only populate the brand select from ads data.
  // Country, region, category, and platform selects are populated from reference data APIs.
  const brandSelect = document.getElementById('brandSelect');
  if (!brandSelect) return;

  const brandsSet = [...new Set(items.map((ad) => ad.advertiser).filter(Boolean))].sort();
  brandSelect.innerHTML = '<option value="">كل العلامات التجارية</option>' + brandsSet.map((value) => `<option value="${value}">${value}</option>`).join('');
}

const activePage = document.body.classList.contains('details-page')
  ? 'details'
  : document.body.classList.contains('dashboard-page')
  ? 'dashboard'
  : 'home';

function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function createAdCard(ad) {
  const card = document.createElement('article');
  card.className = 'ad-card';
  if (currentView === 'list') {
    card.classList.add('ad-card-list');
  }
  
  const adTypeLabels = {
    'image': 'صورة',
    'video': 'فيديو',
    'carousel': 'كاروسيل',
    'story': 'ستوري',
    'reel': 'ريلز',
    'sponsored': 'مدعوم',
    'banner': 'بانر',
    'lead_generation': 'عملاء محتملين',
    'website_traffic': 'زيارات',
    'app_install': 'تطبيق'
  };
  const adTypeLabel = adTypeLabels[ad.ad_type] || '';
  
  const objectiveLabels = {
    'brand_awareness': 'الوعي بالعلامة',
    'reach': 'الوصول',
    'traffic': 'الزيارات',
    'engagement': 'التفاعل',
    'lead_generation': 'عملاء محتملين',
    'sales': 'المبيعات',
    'app_promotion': 'ترويج التطبيق',
    'video_views': 'مشاهدات الفيديو',
    'followers_growth': 'نمو المتابعين',
    'website_conversions': 'التحويلات'
  };
  const objectiveLabel = objectiveLabels[ad.ad_objective] || '';
  
  const statusLabels = {
    'active': 'نشط',
    'paused': 'متوقف',
    'completed': 'مكتمل',
    'archived': 'مؤرشف',
    'pending_review': 'قيد المراجعة',
    'rejected': 'مرفوض',
    'expired': 'منتهي'
  };
  const statusLabel = statusLabels[ad.status] || '';
  
  const ageTargetLabels = {
    '18-24': '18-24',
    '25-34': '25-34',
    '35-44': '35-44',
    '45-54': '45-54',
    '55-64': '55-64',
    '65+': '65+',
    'all': 'الجميع',
    'custom': 'مخصص'
  };
  const ageTargetLabel = ageTargetLabels[ad.age_target] || '';
  
  card.innerHTML = `
    <img src="${ad.image}" alt="${ad.title}" loading="lazy" />
    <div class="ad-card-content">
      <div class="ad-tag-row">
        <span class="platform-badge platform-${(ad.platform || 'unknown').toLowerCase()}">${ad.platform}</span>
        <span class="ad-chip">${ad.country} - ${ad.region}</span>
        ${adTypeLabel ? `<span class="ad-type-badge ad-type-${ad.ad_type}">${adTypeLabel}</span>` : ''}
        ${objectiveLabel ? `<span class="objective-badge objective-${ad.ad_objective}">${objectiveLabel}</span>` : ''}
        ${statusLabel ? `<span class="status-badge status-${ad.status}">${statusLabel}</span>` : ''}
        ${ageTargetLabel ? `<span class="age-badge age-${ad.age_target}">${ageTargetLabel}</span>` : ''}
      </div>
      <h3 class="ad-card-title">${ad.title}</h3>
      <p class="ad-card-desc">${ad.description}</p>
      <div class="ad-meta">
        <span class="ad-badge">${ad.category}</span>
        <span class="ad-badge">${ad.advertiser}</span>
        <span class="ad-badge">المشاهدات: ${ad.views}</span>
        <span class="ad-badge">المفضلات: ${ad.favorites}</span>
      </div>
      <div class="action-row">
        <a href="details.html?id=${ad.id}" class="action-button">عرض التفاصيل</a>
      </div>
    </div>
  `;
  return card;
}

function renderAdsList(ads, targetId = 'adsGrid') {
  const grid = document.getElementById(targetId);
  const meta = document.getElementById('resultsMeta');
  const activeMeta = document.getElementById('activeAdsMeta');
  if (!grid) return;
  grid.innerHTML = '';
  if (!ads.length) {
    grid.innerHTML = '<div class="empty-state"><h3>لا توجد إعلانات مطابقة.</h3><p>جرّب تغيير عوامل التصفية للعثور على نتائج أكثر.</p></div>';
    if (meta && targetId === 'adsGrid') meta.textContent = '0 إعلان';
    if (activeMeta && targetId === 'adsGrid') activeMeta.textContent = '0 إعلان';
    return;
  }
  if (currentView === 'list') {
    grid.classList.add('ads-list-view');
  } else {
    grid.classList.remove('ads-list-view');
  }
  ads.forEach(ad => grid.appendChild(createAdCard(ad)));
  if (meta && targetId === 'adsGrid') meta.textContent = `${ads.length} إعلان`;
  if (activeMeta && targetId === 'adsGrid') activeMeta.textContent = `${ads.length} إعلان`;
}

async function searchAds() {
  const query = document.getElementById('searchInput')?.value.trim() || '';
  if (!query) {
    document.getElementById('aiSearchResults')?.setAttribute('hidden', '');
    renderSuggestions([]);
    filterAds();
    return;
  }

  try {
    const [searchResponse, suggestionsResponse] = await Promise.all([
      fetch(`http://localhost:3000/api/ai-search?q=${encodeURIComponent(query)}`),
      fetch(`http://localhost:3000/api/ai-search/suggestions?q=${encodeURIComponent(query)}`)
    ]);
    const data = await searchResponse.json();
    const suggestions = await suggestionsResponse.json();
    lastSearchResults = (data.ads || []).map(normalizeAd);
    renderAdsList(lastSearchResults);
    renderAiSearchResults(data);
    renderSuggestions(Array.isArray(suggestions) ? suggestions : []);
  } catch (err) {
    renderSuggestions([]);
  }
}

function renderAiSearchResults(data) {
  const container = document.getElementById('aiSearchResults');
  if (!container) return;
  container.removeAttribute('hidden');
  const correction = document.getElementById('searchCorrection');
  if (correction) correction.textContent = data.correctionApplied ? `هل تقصد: ${data.correctedQuery}؟` : '';

  renderAdsList((data.ads || []).map(normalizeAd), 'aiAdResults');
  document.getElementById('aiProductResults').innerHTML = (data.products || []).map((product) => `
    <article class="recommendation-card">
      <h3>${product.name}</h3>
      <p>${product.description || 'لا يوجد وصف متوفر'}</p>
      <span>${product.brand_name || product.category || ''}</span>
    </article>`).join('') || '<p class="empty-state">لا توجد منتجات مطابقة.</p>';
  document.getElementById('aiBrandResults').innerHTML = (data.brands || []).map((brand) => `
    <article class="recommendation-card">
      <h3>${brand.name}</h3>
      <p>${brand.description || brand.country || ''}</p>
    </article>`).join('') || '<p class="empty-state">لا توجد علامات تجارية مطابقة.</p>';
}

async function loadTrendingSearches() {
  const container = document.getElementById('trendingSearches');
  if (!container) return;
  try {
    const response = await fetch('http://localhost:3000/api/ai-search/trending');
    const searches = await response.json();
    container.innerHTML = (searches || []).map(({ query, count }) =>
      `<button type="button" class="trending-search" onclick="applySuggestion('${String(query).replace(/'/g, "\\'")}')">${query}<span>${count}</span></button>`
    ).join('') || '<p>لا توجد عمليات بحث رائجة بعد.</p>';
  } catch (_) {
    container.innerHTML = '';
  }
}

async function loadNotifications() {
  const token = localStorage.getItem('token');
  const panel = document.getElementById('notificationPanel');
  if (!token || !panel) return;
  try {
    const response = await fetch('http://localhost:3000/api/notifications', { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) return;
    const data = await response.json();
    panel.removeAttribute('hidden');
    document.getElementById('notificationCount').textContent = data.unreadCount ? `(${data.unreadCount})` : '';
    document.getElementById('notificationList').innerHTML = (data.notifications || []).map((item) => `<article class="notification-item ${item.is_read ? 'read' : ''}"><strong>${item.title}</strong><p>${item.message}</p></article>`).join('') || '<p>لا توجد إشعارات جديدة.</p>';
  } catch (_) {}
}

function setupNotificationActions() {
  const button = document.getElementById('markNotificationsRead');
  if (!button) return;
  button.addEventListener('click', async () => {
    const token = localStorage.getItem('token');
    if (!token) return;
    await fetch('http://localhost:3000/api/notifications/read-all', { method: 'PATCH', headers: { Authorization: `Bearer ${token}` } });
    loadNotifications();
  });
}

async function trackRecentlyViewed(adId) {
  if (!adId) return;
  const token = localStorage.getItem('token');
  if (!token) return;
  try {
    await fetch('http://localhost:3000/api/discovery/recently-viewed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ adId })
    });
  } catch (_) {}
}

async function loadRecentlyViewed() {
  const token = localStorage.getItem('token');
  if (!token) {
    recentAds = [];
    renderAdsList(recentAds, 'recentlyViewedGrid');
    return;
  }
  try {
    const response = await fetch('http://localhost:3000/api/discovery/recently-viewed', {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!response.ok) {
      recentAds = [];
      renderAdsList(recentAds, 'recentlyViewedGrid');
      return;
    }
    const data = await response.json();
    recentAds = Array.isArray(data) ? data.map(normalizeAd) : [];
    renderAdsList(recentAds, 'recentlyViewedGrid');
  } catch (err) {
    recentAds = [];
    renderAdsList(recentAds, 'recentlyViewedGrid');
  }
}

function renderSuggestions(suggestions) {
  const box = document.getElementById('suggestionsBox');
  if (!box) return;
  if (!suggestions.length) {
    box.innerHTML = '';
    box.style.display = 'none';
    return;
  }
  box.innerHTML = suggestions.map((item) => `<div class="suggestion-item" onclick="applySuggestion('${item.replace(/'/g, "\\'")}' )">${item}</div>`).join('');
  box.style.display = 'block';
}

function applySuggestion(value) {
  const searchInput = document.getElementById('searchInput');
  if (searchInput) {
    searchInput.value = value;
    searchAds();
  }
}

// Global search helper used by header/hero search inputs
function applySearch(value) {
  const searchInput = document.getElementById('searchInput');
  if (searchInput) {
    searchInput.value = value || '';
  }
  searchAds();
}

function filterAds() {
  const countrySelect = document.getElementById('countrySelect');
  const regionSelect = document.getElementById('regionSelect');
  const categorySelect = document.getElementById('categorySelect');
  const platformSelect = document.getElementById('platformSelect');
  const brandSelect = document.getElementById('brandSelect');
  const searchInput = document.getElementById('searchInput');
  const sortSelect = document.getElementById('sortSelect');

  const country = countrySelect ? countrySelect.value : '';
  const region = regionSelect ? regionSelect.value : '';
  const category = categorySelect ? categorySelect.value : '';
  const platform = platformSelect ? platformSelect.value : '';
  const brand = brandSelect ? brandSelect.value : '';
  const search = searchInput ? searchInput.value.trim().toLowerCase() : '';
  const sortBy = sortSelect ? sortSelect.value : 'newest';
  const dateSelect = document.getElementById('dateSelect');
  const date = dateSelect ? dateSelect.value : '';

  let filtered = [...allAds].filter((ad) => {
    const matchesCountry = !country || ad.country === country;
    const matchesRegion = !region || ad.region === region;
    const matchesCategory = !category || ad.category === category;
    const matchesPlatform = !platform || ad.platform === platform;
    const matchesBrand = !brand || ad.advertiser === brand;
    const matchesSearch = !search || [ad.title, ad.description, ad.advertiser, ad.region, ad.country, ad.category]
      .some((field) => (field || '').toString().toLowerCase().includes(search));
    const matchesDate = !date || (ad.created_at || '').toString().startsWith(date);

    return matchesCountry && matchesRegion && matchesCategory && matchesPlatform && matchesBrand && matchesSearch && matchesDate;
  });

  if (sortBy === 'oldest') {
    filtered.sort((a, b) => Number(a.id) - Number(b.id));
  } else if (sortBy === 'most_viewed') {
    filtered.sort((a, b) => Number(b.views || 0) - Number(a.views || 0));
  } else if (sortBy === 'most_popular') {
    filtered.sort((a, b) => Number(b.favorites || 0) - Number(a.favorites || 0));
  } else {
    filtered.sort((a, b) => Number(b.id) - Number(a.id));
  }

  adsData = filtered;
  renderAdsList(filtered);
}

// Helper: get display name from backend data (supports name_ar/name_en/name)
function getDisplayName(item, fallback = '') {
  return item.name_ar || item.name_en || item.name || item.display_name_ar || item.display_name_en || fallback;
}

async function loadCities() {
  const regionSelect = document.getElementById('regionSelect');
  if (!regionSelect) return;
  const cities = await fetchReferenceData('cities', '/api/cities');
  if (!cities.length) return;
  regionSelect.innerHTML = '<option value="">كل المدن</option>' +
    cities.map((city) => `<option value="${getDisplayName(city)}">${getDisplayName(city)}</option>`).join('');
}

async function loadCountries() {
  const countrySelect = document.getElementById('countrySelect');
  if (!countrySelect) return;
  const countries = await fetchReferenceData('countries', '/api/countries');
  if (!countries.length) return;
  countrySelect.innerHTML = '<option value="">كل الدول</option>' +
    countries.map((country) => `<option value="${getDisplayName(country)}">${getDisplayName(country)}</option>`).join('');
}

async function loadCategories() {
  const categorySelect = document.getElementById('categorySelect');
  if (!categorySelect) return;
  const categories = await fetchReferenceData('categories', '/api/categories');
  if (!categories.length) return;
  categorySelect.innerHTML = '<option value="">كل الفئات</option>' +
    categories.map((category) => `<option value="${getDisplayName(category)}">${category.icon || ''} ${getDisplayName(category)}</option>`).join('');
}

async function loadPlatforms() {
  const platformSelect = document.getElementById('platformSelect');
  if (!platformSelect) return;
  const platforms = await fetchReferenceData('platforms', '/api/platforms');
  if (!platforms.length) return;
  platformSelect.innerHTML = '<option value="">كل المنصات</option>' +
    platforms.map((platform) => `<option value="${platform.name || getDisplayName(platform)}">${getDisplayName(platform)}</option>`).join('');
}

async function initializeLibrary() {
  await loadAds();
  await Promise.all([
    loadCountries(),
    loadCities(),
    loadCategories(),
    loadPlatforms()
  ]);
  setupFilterListeners();
}

function setupFilterListeners() {
  const countrySelect = document.getElementById('countrySelect');
  const regionSelect = document.getElementById('regionSelect');
  const categorySelect = document.getElementById('categorySelect');
  const platformSelect = document.getElementById('platformSelect');
  const brandSelect = document.getElementById('brandSelect');
  const sortSelect = document.getElementById('sortSelect');
  const searchInput = document.getElementById('searchInput');
  const gridViewBtn = document.getElementById('gridViewBtn');
  const listViewBtn = document.getElementById('listViewBtn');

  [countrySelect, regionSelect, categorySelect, platformSelect, brandSelect, sortSelect].forEach((el) => {
    if (el) el.addEventListener('change', filterAds);
  });

  const dateSelect = document.getElementById('dateSelect');
  if (dateSelect) {
    dateSelect.addEventListener('change', filterAds);
  }

  if (searchInput) {
    let timer;
    searchInput.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        searchAds();
      }, 220);
    });
  }

  const quickSearchInput = document.getElementById('quickSearchInput');
  if (quickSearchInput) {
    let quickTimer;
    quickSearchInput.addEventListener('input', () => {
      clearTimeout(quickTimer);
      quickTimer = setTimeout(() => {
        if (searchInput) {
          searchInput.value = quickSearchInput.value;
        }
        searchAds();
      }, 220);
    });
  }

  if (gridViewBtn) {
    gridViewBtn.addEventListener('click', () => {
      currentView = 'grid';
      gridViewBtn.classList.add('active');
      listViewBtn.classList.remove('active');
      renderAdsList(adsData);
    });
  }

  if (listViewBtn) {
    listViewBtn.addEventListener('click', () => {
      currentView = 'list';
      listViewBtn.classList.add('active');
      gridViewBtn.classList.remove('active');
      renderAdsList(adsData);
    });
  }
}

function getQueryParam(name) {
  const params = new URLSearchParams(window.location.search);
  return params.get(name);
}

function renderDetails() {
  const adId = Number(getQueryParam('id'));
  const ad = adsData.find(item => item.id === adId);
  if (!ad) {
    const container = document.querySelector('.details-content');
    if (container) container.innerHTML = '<p>الإعلان غير موجود.</p>';
    return;
  }

  const gallery = document.querySelector('.details-gallery');
  const overview = document.querySelector('.details-overview');
  const related = document.querySelector('.similar-grid');

  if (gallery) {
    gallery.innerHTML = `
      <img src="${ad.image}" alt="${ad.title}" />
      ${ad.video ? `<video controls src="${ad.video}"></video>` : ''}
    `;
  }

  if (overview) {
    const genderLabel = ad.gender_target === 'male' ? 'ذكور' : ad.gender_target === 'female' ? 'إناث' : 'الجميع';
    const languageLabel = ad.language === 'french' ? 'فرنسية' : ad.language === 'english' ? 'إنجليزية' : ad.language === 'spanish' ? 'إسبانية' : ad.language === 'tamazight' ? 'أمازيغية' : 'عربية';
    const ageLabel = ad.age_target || 'الجميع';
    
    overview.innerHTML = `
      <span class="details-tag">${ad.platform}</span>
      <h1>${ad.title}</h1>
      <p>${ad.description}</p>
      <div class="meta-list">
        <div class="meta-item"><strong>المُعلن</strong><span>${ad.advertiser}</span></div>
        <div class="meta-item"><strong>الدولة</strong><span>${ad.country}</span></div>
        <div class="meta-item"><strong>المنطقة</strong><span>${ad.region}</span></div>
        <div class="meta-item"><strong>الفئة</strong><span>${ad.category}</span></div>
        <div class="meta-item"><strong>الموقع</strong><span>${ad.website}</span></div>
        <div class="meta-item"><strong>الجنس المستهدف</strong><span>${genderLabel}</span></div>
        <div class="meta-item"><strong>فئة العمر</strong><span>${ageLabel}</span></div>
        <div class="meta-item"><strong>اللغة</strong><span>${languageLabel}</span></div>
      </div>
      <a href="${ad.website}" target="_blank" class="action-button">زيارة المتجر</a>
    `;
  }

  if (related) {
    const similar = adsData.filter(item => item.id !== ad.id && item.platform === ad.platform).slice(0, 4);
    related.innerHTML = similar.map(item => `
      <article class="ad-card">
        <img src="${item.image}" alt="${item.title}" />
        <div class="ad-card-content">
          <div class="ad-tag-row">
            <span class="platform-badge platform-${item.platform.toLowerCase()}">${item.platform}</span>
          </div>
          <h3 class="ad-card-title">${item.title}</h3>
          <p class="ad-card-desc">${item.description}</p>
          <a href="details.html?id=${item.id}" class="action-button">عرض الإعلان</a>
        </div>
      </article>
    `).join('');
  }
}

function setupThemeToggle() {
  const btn = document.getElementById('themeToggle');
  const applyTheme = (isDark) => {
    document.body.classList.toggle('dark-mode', isDark);
    document.body.classList.toggle('dark', isDark);
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', isDark ? '#0A0F1C' : '#635BFF');
    localStorage.setItem('adsMarketTheme', isDark ? 'dark' : 'light');
  };
  if (!btn) {
    const stored = localStorage.getItem('adsMarketTheme');
    if (stored === 'dark') applyTheme(true);
    return;
  }
  const stored = localStorage.getItem('adsMarketTheme');
  if (stored === 'dark') applyTheme(true);

  btn.addEventListener('click', () => {
    applyTheme(!document.body.classList.contains('dark-mode'));
  });
}

function setupCreateAdForm() {
  const form = document.getElementById('createAdForm');
  if (!form) return;
  form.addEventListener('submit', e => {
    e.preventDefault();
    alert('تم إرسال البيانات. سيتم مراجعة الإعلان من قبل الإدارة.');
    form.reset();
  });
}

async function loadRecommendedAds() {
  const container = document.getElementById('recommendedAds');
  if (!container) return;
  try {
    const response = await fetch('http://localhost:3000/api/recommendations/trending?limit=4');
    if (!response.ok) return;
    const data = await response.json();
    const ads = (data.ads || []).map(normalizeAd);
    if (!ads.length) {
      container.innerHTML = '<p class="empty-state">لا توجد توصيات متاحة حالياً.</p>';
      return;
    }
    container.innerHTML = '<div class="ads-grid">' + ads.map(ad => `
      <article class="ad-card">
        <img src="${ad.image}" alt="${ad.title}" loading="lazy" />
        <div class="ad-card-content">
          <div class="ad-tag-row">
            <span class="platform-badge platform-${(ad.platform || 'unknown').toLowerCase()}">${ad.platform}</span>
            <span class="ad-chip">${ad.country} - ${ad.region}</span>
          </div>
          <h3 class="ad-card-title">${ad.title}</h3>
          <p class="ad-card-desc">${ad.description}</p>
          <div class="action-row">
            <a href="details.html?id=${ad.id}" class="action-button">عرض التفاصيل</a>
          </div>
        </div>
      </article>`).join('') + '</div>';
  } catch (_) {
    container.innerHTML = '';
  }
}

async function init() {
  setupThemeToggle();
  setupCreateAdForm();
  setupNotificationActions();

  if (activePage === 'home') {
    await initializeLibrary();
    await loadRecentlyViewed();
    await loadRecommendedAds();
    await loadTrendingSearches();
    await loadNotifications();
    setInterval(loadNotifications, 30000);
  }

  if (activePage === 'details') {
    renderDetails();
  }
}

init();
