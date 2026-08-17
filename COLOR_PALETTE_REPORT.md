# Adnazo Color Palette Report

**Phase:** 16.2A — Stripe-Inspired Color Palette Migration  
**Date:** August 13, 2026  
**Scope:** Colors only — no layout, component, or functionality changes

---

## Official Palette

| Token | Hex | Usage |
|-------|-----|-------|
| Primary | `#635BFF` | Buttons, links, nav highlights, brand actions |
| Primary Hover | `#5148E5` | Hover states, active pressed states |
| Primary Light | `#F4F3FF` | Subtle backgrounds, selected rows, badges |
| Accent | `#00D4AA` | Secondary CTAs, success highlights, gradients |
| Background | `#FFFFFF` | Cards, modals, surfaces |
| Secondary Background | `#F8FAFC` | Page background, sections |
| Border | `#E5E7EB` | Dividers, inputs, card outlines |
| Text Primary | `#0A2540` | Headings, body text |
| Text Secondary | `#425466` | Captions, labels, muted text |
| Success | `#16A34A` | Confirmations, positive status |
| Warning | `#F59E0B` | Alerts, pending states |
| Error | `#DC2626` | Errors, destructive actions |

---

## CSS Variable Mapping

### `styles/colors.css` (canonical)
```css
--primary: #635BFF;
--primary-hover: #5148E5;
--primary-light: #F4F3FF;
--accent: #00D4AA;
--bg-main: #F8FAFC;
--bg-section: #FFFFFF;
--border-color: #E5E7EB;
--text-primary: #0A2540;
--text-secondary: #425466;
--success: #16A34A;
--warning: #F59E0B;
--danger: #DC2626;
```

### `style.css` tokens
```css
--primary, --primary-hover, --primary-light, --accent
--bg, --surface, --border, --text, --text-secondary
--success, --warning, --danger
```

### `styles/ui-design-system.css`
```css
--color-primary, --color-primary-hover, --color-accent
--color-bg, --color-bg-subtle, --color-border
--color-text, --color-text-secondary
--color-success, --color-warning, --color-danger
```

### `public/css/launch.css`
```css
--primary: #635BFF;
--primary-dark: #5148E5;
--dark: #0A2540;
--light: #F8FAFC;
--gray: #425466;
--border: #E5E7EB;
```

---

## Mobile Reference

**File:** `mobile-app/src/theme/colors.ts`

Exports `COLORS` constant with all palette values for React Native screens.

---

## Migration Summary

| Area | Files Updated |
|------|---------------|
| Core CSS (`colors.css`, `style.css`, `ui-design-system.css`) | 3 |
| Public launch CSS | 1 |
| Mobile app screens & components | 35+ |
| HTML dashboards & pages | 25+ |
| PWA / manifest / SEO meta | 5 |
| **Total (via script + manual)** | **101+ files** |
| **Hex replacements** | **335+** |

---

## Replaced Legacy Colors

| Old | New | Notes |
|-----|-----|-------|
| `#2563EB` | `#635BFF` | Legacy launch blue |
| `#0D6EFD` | `#635BFF` | Bootstrap blue |
| `#635bff` | `#635BFF` | Normalized casing |
| `#5148E5` / `#4F46E5` | `#5148E5` | Hover unified |
| `#00D4FF` | `#00D4AA` | Cyan → mint accent |
| `#F6F9FC` | `#F8FAFC` | Secondary background |
| `#E6EBF1` / `#E2E8F0` | `#E5E7EB` | Borders |
| `#0FA958` / `#10B981` | `#16A34A` | Success |
| `#E5484D` / `#EF4444` | `#DC2626` | Error |

---

## Dark Mode

Dark mode **preserved** with existing structure in `styles/colors.css` and `style.css`. Token overrides remain; accent updated to `#00D4AA`.

---

## Unchanged (By Design)

- Layout, spacing, typography, icons, animations
- Component structure and navigation
- API routes, database, functionality
- Third-party brand colors (e.g. Facebook `#1877F2` platform badge)

---

## Apply Script

Re-run palette sync: `node scripts/apply-color-palette.js`

**Status:** ✅ Color palette migration complete
