# Adnazo — UI Component Library

**Version:** 2.0 (Advanced Marketplace)
**Target:** Unicorn-tier marketplace platform

---

## 1. Overview

This is the component library for the Adnazo advanced marketplace UI. All components are implemented in `style.css` using CSS variables for theming.

---

## 2. Navigation Components

### Sticky Header (`.topbar`)
Marketplace-grade sticky header with:
- Left: Logo (`.brand-logo`)
- Center: Global search (`.header-search`)
- Right: Actions (`.header-actions`)

### Mobile Bottom Navigation (`.mobile-bottom-nav`)
Native-app feel bottom navigation bar:
- Fixed at bottom
- Icon + label items
- Active state highlight
- Shown on mobile (≤768px)

### Mobile Drawer (`.mobile-drawer`)
Slide-in drawer menu:
- Right-side slide-in panel
- Overlay (`.drawer-overlay`)
- Open state via `.open` class

### Floating Action Button (`.fab`)
Native-app FAB:
- Fixed bottom-right
- Gradient background
- Hover rotate/scale animation

### Profile Menu (`.profile-menu`)
Dropdown profile menu:
- Trigger + dropdown content
- Animated entrance
- Menu items with icons

---

## 3. Search Components

### Header Search (`.header-search`)
Global search bar:
- Pill-shaped input
- Search icon
- Focus ring

### Hero Search (`.hero-search`)
Large hero search:
- Pill-shaped container
- Large input
- Search button

### Suggestions Box (`.suggestions-box`)
Live search suggestions:
- Dropdown panel
- Suggestion items
- Hover highlight

### Mobile Search Overlay (`.mobile-search-overlay`)
Full-screen mobile search:
- Fixed overlay
- Large input
- Open state via `.open`

### Trending Searches (`.trending-search-list`)
Trending keyword pills:
- Wrap layout
- Hover effects
- Count badges

---

## 4. Card Components

### Ad Card (`.ad-card`)
Rich marketplace ad card:
- Large image with hover zoom
- Platform badge (`.platform-badge`)
- Premium badge (`.badge-premium`)
- Verified badge (`.badge-verified`)
- Title, description
- Meta (flag, city, views)
- Action buttons (favorite, share)
- Hover lift + shadow

### Category Card (`.category-card`)
Category grid card:
- Icon (`.cat-icon`)
- Title, description
- Hover lift + border highlight

### Widget Card (`.widget-card`)
Dashboard widget:
- Icon, label, value
- Hover shadow

### Stat Card (`.stat-card`)
Statistics card:
- Label, value
- Colored values (green/gold)

### Brand Card (`.brand-carousel-item`)
Brand carousel item:
- Logo image
- Brand name
- Hover lift

---

## 5. Filter Components

### Filter Panel (`.filters-panel`)
Main filter container:
- Card-style
- Responsive grid (`.filters-form`)
- Filter items (`.filter-item`)

### Filter Sidebar (`.filter-sidebar`)
Collapsible sidebar filters:
- Filter sections (`.filter-section`)
- Expandable headers (`.filter-section-header`)
- Chevron indicator
- Options (`.filter-option`)

### Range Slider (`.range-slider`)
Price range input:
- Accent-colored slider
- Range values display (`.range-values`)

---

## 6. Dashboard Components

### Dashboard Grid (`.dashboard-grid`)
Responsive widget grid.

### Chart Container (`.chart-container`)
Analytics chart wrapper:
- Card-style
- Title

### Activity Feed (`.activity-feed`)
Timeline activity:
- Activity items (`.activity-item`)
- Icon, text, time

### Data Tables (`.table-card`, `.table-row`)
Card-style data tables:
- Responsive rows
- Action buttons

---

## 7. Feedback Components

### Toast (`.toast`)
Notification toast:
- Fixed bottom
- Animated entrance

### Modal (`.modal-overlay`, `.modal-content`)
Animated modal:
- Blur overlay
- Scale-in animation

### Skeleton Loader (`.skeleton`, `.skeleton-card`)
Loading placeholders:
- Shimmer animation

### Empty State (`.empty-state`)
Empty content placeholder.

### Error State (`.error-state`)
Error message with icon.

### Success State (`.success-state`)
Success message with icon.

### Loading Spinner (`.loading-spinner`)
Circular loading indicator.

---

## 8. Form Components

### Form Group (`.form-group`)
Field wrapper:
- Label + input
- Focus ring

### Form Grid (`.form-grid`)
Responsive form layout.

### Buttons (`.btn`, `.btn-primary`, `.btn-secondary`, `.btn-ghost`, `.btn-sm`, `.btn-lg`)
Complete button system.

---

## 9. Content Components

### Section Header (`.section-header`)
Section title + description + actions.

### Hero Section (`.hero-panel`)
Full-width gradient hero:
- Eyebrow (`.eyebrow`)
- Title, description
- Search, category shortcuts (`.category-shortcuts`)
- Stats (`.hero-stats`)

### Notifications Panel (`.notification-panel`)
Notifications list with read states.

### Ad Details Page (`.details-layout`, `.details-gallery`, `.details-info`)
Airbnb-style details layout:
- Large gallery
- Sticky info panel
- Price, stats

---

## 10. Utility Components

### Glassmorphism (`.glass`)
Frosted glass effect.

### Badges
- `.badge-premium` — Premium
- `.badge-verified` — Verified
- `.platform-badge` — Platform
- `.ad-chip` — Info chip

### Action Buttons
- `.ad-action-btn` — Icon action (favorite/share)
- `.ad-action-btn.favorited` — Active favorite

---

## 11. Component Usage (HTML Snippets)

### Ad Card
```html
<article class="ad-card">
  <img src="..." alt="..." loading="lazy" />
  <div class="ad-card-content">
    <div class="ad-tag-row">
      <span class="platform-badge platform-facebook">Facebook</span>
      <span class="badge-premium">★ Premium</span>
      <span class="badge-verified">✓ Verified</span>
    </div>
    <h3 class="ad-card-title">Product Title</h3>
    <p class="ad-card-desc">Description...</p>
    <div class="ad-meta">
      <span class="flag">🇲🇦</span><span>المغرب</span>
      <span>الدار البيضاء</span>
    </div>
    <div class="ad-actions">
      <button class="ad-action-btn">♥</button>
      <button class="ad-action-btn">↗</button>
      <span class="views-count">👁 1.2K</span>
    </div>
  </div>
</article>
```

### Featured Carousel
```html
<div class="carousel">
  <button class="carousel-nav carousel-prev">‹</button>
  <div class="carousel-track">
    <article class="ad-card">...</article>
    <article class="ad-card">...</article>
  </div>
  <button class="carousel-nav carousel-next">›</button>
</div>
```

### Filter Section
```html
<div class="filter-section open">
  <div class="filter-section-header">
    <span>الفئة</span><span class="chevron">▾</span>
  </div>
  <div class="filter-section-body">
    <label class="filter-option"><input type="checkbox" /> إلكترونيات</label>
  </div>
</div>
```

### Mobile Bottom Nav
```html
<div class="mobile-bottom-nav">
  <nav>
    <a href="index.html" class="active"><span class="icon">🏠</span>الرئيسية</a>
    <a href="search.html"><span class="icon">🔍</span>بحث</a>
    <a href="messages.html"><span class="icon">💬</span>رسائل</a>
    <a href="dashboard.html"><span class="icon">👤</span>حسابي</a>
  </nav>
</div>
```

---

*Adnazo UI Component Library v2.0*