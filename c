<!DOCTYPE html>
<html lang="ar" dir="rtl">

<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link rel="icon" href="/favicon.ico" />
  <title>Adnazo</title>
  <link rel="stylesheet" href="style.css" />
  <style>
    .hero-stats {
      display: flex;
      flex-wrap: wrap;
      gap: 1.5rem;
      margin-top: 1.5rem;
      padding-top: 1.5rem;
      border-top: 1px solid rgba(255, 255, 255, 0.15);
    }
    .hero-stats .stat-item {
      display: flex;
      flex-direction: column;
      align-items: center;
      min-width: 80px;
    }
    .hero-stats .stat-value {
      font-size: 1.75rem;
      font-weight: 700;
      color: #fff;
      line-height: 1.2;
    }
    .hero-stats .stat-label {
      font-size: 0.8rem;
      color: rgba(255, 255, 255, 0.7);
      margin-top: 0.25rem;
    }
    @media (max-width: 600px) {
      .hero-stats { gap: 1rem; }
      .hero-stats .stat-value { font-size: 1.4rem; }
    }
    .featured-section {
      padding: 2rem 0;
    }
    .featured-section .section-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 1.5rem;
    }
    .featured-section .section-header h2 {
      font-size: 1.5rem;
      margin: 0;
    }
    .featured-section .section-header p {
      margin: 0.25rem 0 0;
      color: #888;
      font-size: 0.9rem;
    }
    .featured-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
      gap: 1.25rem;
    }
    .featured-card {
      background: var(--card-bg, #fff);
      border-radius: 12px;
      overflow: hidden;
      box-shadow: 0 2px 8px rgba(0,0,0,0.08);
      transition: transform 0.2s, box-shadow 0.2s;
      cursor: pointer;
    }
    .featured-card:hover {
      transform: translateY(-4px);
      box-shadow: 0 6px 20px rgba(0,0,0,0.12);
    }
    .featured-card img {
      width: 100%;
      height: 140px;
      object-fit: cover;
      display: block;
    }
    .featured-card .card-body {
      padding: 0.75rem;
    }
    .featured-card .card-title {
      font-size: 0.95rem;
      font-weight: 600;
      margin: 0 0 0.35rem;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .featured-card .card-meta {
      display: flex;
      gap: 0.75rem;
      font-size: 0.75rem;
      color: #888;
    }
    .featured-card .card-meta span {
      display: flex;
      align-items: center;
      gap: 0.25rem;
    }
    .featured-card .card-badge {
      display: inline-block;
      background: #e94560;
      color: #fff;
      font-size: 0.65rem;
      padding: 2px 8px;
      border-radius: 4px;
      margin-bottom: 0.35rem;
    }
    @media (max-width: 600px) {
      .featured-grid { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 0.75rem; }
      .featured-card img { height: 100px; }
    }
  </style>
</head>

<body class="home-page">
  <div class="page-shell">
    <header class="topbar">
      <div class="brand-block">
        <div class="brand-logo">Adnazo</div>
        <p>سوق الإعلانات الرقمية لوسائل التواصل الاجتماعي في مكان واحد.</p>
      </div>
      <nav class="main-nav" aria-label="القائمة الرئيسية">
        <a href="index.html">الرئيسية</a>
        <a href="advertiser-dashboard.html">لوحة المعلن</a>
        <a href="admin-dashboard.html">لوحة المدير</a>
        <a href="brand-directory.html">العلامات</a>
        <a href="market-intelligence.html">ذكاء السوق</a>
        <a href="register.html">تسجيل معلن</a>
      </nav>
      <button id="themeToggle" class="theme-toggle" aria-label="تبديل الوضع الداكن">🌙</button>
    </header>

    <section id="notificationPanel" class="notification-panel" hidden aria-live="polite">
      <div class="section-header"><h2>الإشعارات <span id="notificationCount"></span></h2><button id="markNotificationsRead" type="button" class="view-toggle">تحديد الكل كمقروء</button></div>
      <div id="notificationList"></div>
    </section>

    <section class="hero-panel">
      <div class="hero-copy">
        <span class="eyebrow">Adnazo</span>
        <h1>اكتشف أفضل إعلانات وسائل التواصل الاجتماعي في سوق عربي متكامل</h1>
        <p>تصفح أحدث إعلانات Facebook وInstagram وTikTok وYouTube، وفرزها حسب الدولة والفئة والمنصة.</p>
      </div>
      <div class="hero-actions">
        <a href="#adsSection" class="hero-btn">عرض الإعلانات</a>
        <a href="advertiser-dashboard.html" class="hero-btn secondary">أنشئ إعلانك الآن</a>
      </div>
      <div class="hero-stats" id="heroStats">
        <div class="stat-item">
          <span class="stat-value" id="statAds">—</span>
          <span class="stat-label">إعلان نشط</span>
        </div>
        <div class="stat-item">
          <span class="stat-value" id="statProducts">—</span>
          <span class="stat-label">منتج</span>
        </div>
        <div class="stat-item">
          <span class="stat-value" id="statBrands">—</span>
          <span class="stat-label">علامة تجارية</span>
        </div>
        <div class="stat-item">
          <span class="stat-value" id="statUsers">—</span>
          <span class="stat-label">مستخدم</span>
        </div>
        <div class="stat-item">
          <span class="stat-value" id="statViews">—</span>
          <span class="stat-label">مشاهدة</span>
        </div>
      </div>
    </section>

    <section class="featured-section" id="featuredSection">
      <div class="section-header">
        <div>
          <h2>⭐ إعلانات مميزة</h2>
          <p>الأكثر شعبية وشهرة على المنصة</p>
        </div>
      </div>
      <div class="featured-grid" id="featuredAdsGrid"></div>
    </section>

    <section class="filters-panel" aria-labelledby="filtersTitle">
      <div class="discovery-hero">
        <h2>محرك اكتشاف الإعلانات</h2>
        <p>ابحث عن الإعلانات التي رأيتها سابقًا باستخدام الاسم، العلامة التجارية، الكلمات المفتاحية أو الصورة.</p>
      </div>
      <div class="filters-header">
        <div>
          <h2 id="filtersTitle">عوامل التصفية</h2>
          <p>اختر الدولة، المدينة، الفئة والمنصة لاستعراض الإعلانات المناسبة.</p>
        </div>
        <div class="results-meta" id="resultsMeta">جارٍ التحميل...</div>
      </div>
      <form id="filtersForm" class="filters-form">
        <div class="filter-item search-item discovery-search">
          <label for="searchInput">بحث ذكي</label>
          <input id="searchInput" type="search" placeholder="ابحث عن منتج، علامة، معلن أو نص الإعلان..." autocomplete="off" />
          <div id="suggestionsBox" class="suggestions-box"></div>
        </div>
        <div class="filter-item">
          <label for="countrySelect">الدولة</label>
          <select id="countrySelect">
            <option value="">كل الدول</option>
          </select>
        </div>
        <div class="filter-item">
          <label for="regionSelect">المنطقة / المدينة</label>
          <select id="regionSelect">
            <option value="">كل المدن</option>
          </select>
        </div>
        <div class="filter-item">
          <label for="categorySelect">الفئة</label>
          <select id="categorySelect">
            <option value="">كل الفئات</option>
          </select>
        </div>
        <div class="filter-item">
          <label for="platformSelect">المنصة</label>
          <select id="platformSelect">
            <option value="">كل المنصات</option>
          </select>
        </div>
        <div class="filter-item">
          <label for="brandSelect">العلامة التجارية</label>
          <select id="brandSelect">
            <option value="">كل العلامات التجارية</option>
          </select>
        </div>
        <div class="filter-item">
          <label for="dateSelect">التاريخ</label>
          <input id="dateSelect" type="date" />
        </div>
        <div class="filter-item">
          <label for="sortSelect">الترتيب</label>
          <select id="sortSelect">
            <option value="newest">الأحدث</option>
            <option value="oldest">الأقدم</option>
            <option value="most_viewed">الأكثر مشاهدة</option>
            <option value="most_popular">الأكثر شعبية</option>
          </select>
        </div>
        <div class="filter-item search-item">
          <label for="quickSearchInput">بحث سريع</label>
          <input id="quickSearchInput" type="search" placeholder="ابحث عن إعلان أو منتج..." />
        </div>
        <div class="filter-item">
          <label>عرض النتائج</label>
          <div class="toggle-row">
            <button type="button" id="gridViewBtn" class="view-toggle active">شبكة</button>
            <button type="button" id="listViewBtn" class="view-toggle">قائمة</button>
          </div>
        </div>
      </form>
    </section>

    <section class="ads-section" id="adsSection">
      <div class="section-header">
        <div>
          <h2>البحث الأخير</h2>
          <p class="section-description">أحدث الإعلانات التي راجعها المستخدمون.</p>
        </div>
      </div>
      <div class="ads-grid" id="recentlyViewedGrid"></div>

      <section class="recommendations">
        <h2>إعلانات قد تهمك</h2>
        <div id="recommendedAds"></div>
      </section>

      <section id="aiSearchResults" class="ai-search-results" hidden>
        <p id="searchCorrection" class="search-correction"></p>
        <div class="ai-result-group">
          <h2>الإعلانات</h2>
          <div id="aiAdResults" class="ads-grid"></div>
        </div>
        <div class="ai-result-group">
          <h2>المنتجات</h2>
          <div id="aiProductResults" class="ai-result-grid"></div>
        </div>
        <div class="ai-result-group">
          <h2>العلامات التجارية</h2>
          <div id="aiBrandResults" class="ai-result-grid"></div>
        </div>
      </section>

      <section class="trending-searches" aria-labelledby="trendingSearchesTitle">
        <h2 id="trendingSearchesTitle">عمليات البحث الرائجة</h2>
        <div id="trendingSearches" class="trending-search-list"></div>
      </section>

      <div class="section-header" style="margin-top:24px;">
        <div>
          <h2>نتائج البحث</h2>
          <p class="section-description">إعلانات مناسبة للكلمات التي بحثت عنها.</p>
        </div>
      </div>
      <div class="section-header">
        <div>
          <h2>الإعلانات النشطة</h2>
          <p class="section-description">استعرض أحدث الإعلانات مع بيانات المُعلن ومدة الحملة.</p>
        </div>
        <div class="results-meta" id="activeAdsMeta"></div>
      </div>
      <div class="ads-grid" id="adsGrid"></div>
    </section>
  </div>

  <script src="app.js"></script>
  <script>
    // Centralized API base URL - always points to the backend on port 3000
    const API_BASE_URL = 'http://localhost:3000/api';

    // Default stats fallback - displayed if the API is unreachable
    const DEFAULT_STATS = { ads: 0, brands: 0, products: 0, users: 0 };

    // Fetch and display homepage statistics
    (async function loadStats() {
      let stats = DEFAULT_STATS;
      try {
        const statsUrl = API_BASE_URL + '/stats';
        console.log('STATS REQUEST URL', statsUrl);
        const res = await fetch(statsUrl);
        if (res.ok) {
          const data = await res.json();
          if (data) stats = data;
        }
      } catch (err) {
        console.error('Failed to load stats:', err);
      }

      const formatNum = (n) => {
        n = Number(n) || 0;
        if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
        if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
        return n.toString();
      };

      // Support both new (ads/brands/products/users) and legacy (total_ads, etc.) formats
      document.getElementById('statAds').textContent = formatNum(stats.ads !== undefined ? stats.ads : stats.total_ads);
      document.getElementById('statProducts').textContent = formatNum(stats.products !== undefined ? stats.products : stats.total_products);
      document.getElementById('statBrands').textContent = formatNum(stats.brands !== undefined ? stats.brands : stats.total_brands);
      document.getElementById('statUsers').textContent = formatNum(stats.users !== undefined ? stats.users : stats.total_users);
      document.getElementById('statViews').textContent = formatNum(stats.total_views || 0);
    })();

    // Fetch and display featured ads
    (async function loadFeaturedAds() {
      try {
        const res = await fetch(API_BASE_URL + '/featured-ads?limit=12');
        if (!res.ok) return;
        const ads = await res.json();
        const grid = document.getElementById('featuredAdsGrid');
        if (!grid) return;

        if (!ads.length) {
          grid.innerHTML = '<p style="color:#888;text-align:center;grid-column:1/-1;">لا توجد إعلانات مميزة حالياً.</p>';
          return;
        }

        const formatNum = (n) => {
          n = Number(n) || 0;
          if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
          if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
          return n.toString();
        };

        grid.innerHTML = ads.map(ad => `
          <div class="featured-card" onclick="window.location.href='details.html?id=${ad.id}'">
            <img src="${ad.image_url || 'https://picsum.photos/800/600'}" alt="${ad.title || ''}" loading="lazy" />
            <div class="card-body">
              <span class="card-badge">${ad.category || 'عام'}</span>
              <h3 class="card-title">${ad.title || 'إعلان'}</h3>
              <div class="card-meta">
                <span>👁 ${formatNum(ad.views)}</span>
                <span>❤ ${formatNum(ad.favorites)}</span>
                <span>🔗 ${formatNum(ad.clicks)}</span>
              </div>
            </div>
          </div>
        `).join('');
      } catch (err) {
        console.error('Failed to load featured ads:', err);
      }
    })();
  </script>
</body>
</html>