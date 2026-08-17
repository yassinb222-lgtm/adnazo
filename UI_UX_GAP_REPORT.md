# UI_UX_GAP_REPORT.md

**Date:** 2026-08-13

### UI-001 — Dark mode partial on web
- **Severity:** Medium
- **Description:** 74/76 HTML pages themed; inline styles remain on some dashboards.
- **Impact:** White flashes on legacy pages.
- **Recommended fix:** Extend dark-mode.css; migrate inline styles.
- **Effort:** Medium

### UI-002 — Accessibility gaps
- **Severity:** Medium
- **Description:** No systematic ARIA audit; mixed RTL/LTR.
- **Impact:** WCAG failures on public pages.
- **Recommended fix:** Run axe audit; fix focus/contrast issues.
- **Effort:** Medium


## Dark Mode (Phase 16.2 — Verified)

| Area | Status |
|------|--------|
| Web colors.css + dark-mode.css | 74/76 pages |
| Theme toggle sync (dark + dark-mode) | app.js verified |
| Mobile useThemeColors | 41/45 files |
| Mobile 'colors.primary' string bug | **158 occurrences — broken** |
| System dark mode (mobile) | Works where tokens correct |

## Responsive Design

- Public pages use launch.css responsive grid — **adequate**
- Dashboard pages mix fixed sidebars — **partial mobile support**
- Admin dashboards — **desktop-first**

## Visual Consistency

- Stripe-inspired palette defined in colors.css — **good on themed pages**
- Legacy inline hex on advertiser/admin dashboards — **inconsistent**
- Mobile shell screens share layout but theme colors broken on many

## Accessibility

- No automated a11y test suite found
- RTL support on Arabic pages (login, dashboard)
- Focus indicators not systematically verified
- Contrast: dark mode pairs meet WCAG AA where variables applied
