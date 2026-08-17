# Adnazo — UI Design System

**Version:** 2.0 (Advanced Marketplace)
**Inspiration:** Facebook Marketplace, Dubizzle, Avito, Amazon, Airbnb, LinkedIn

---

## 1. Design Principles

1. **Premium & Minimalist** — Clean layouts, generous whitespace, focused hierarchy
2. **Enterprise-grade** — Consistent, scalable, professional
3. **Fast navigation** — Sticky header, mobile bottom nav, quick access
4. **Modern animations** — Subtle, purposeful micro-interactions
5. **Mobile-first** — Responsive from 320px to 4K
6. **Professional visual hierarchy** — Clear distinction between primary/secondary content

---

## 2. Color Palette

### Brand Colors
| Token | Value | Usage |
|-------|-------|-------|
| `--primary` | `#0a7de0` | Primary actions, links, active states |
| `--primary-dark` | `#0662b3` | Hover states |
| `--primary-light` | `#e8f3fd` | Backgrounds, selected states |
| `--accent` | `#ff385c` | Featured, premium, notifications |

### Semantic Colors
| Token | Value | Usage |
|-------|-------|-------|
| `--success` | `#22c55e` | Success, verified |
| `--warning` | `#f59e0b` | Warnings, premium |
| `--danger` | `#ef4444` | Errors, delete |
| `--info` | `#3b82f6` | Information |

### Neutrals
| Token | Value | Usage |
|-------|-------|-------|
| `--bg` | `#f5f6f8` | Page background |
| `--surface` | `#ffffff` | Cards, modals |
| `--surface-2` | `#f8f9fb` | Subtle backgrounds |
| `--border` | `#e5e7eb` | Borders |
| `--text` | `#111827` | Primary text |
| `--text-secondary` | `#6b7280` | Secondary text |
| `--text-muted` | `#9ca3af` | Muted text |

### Dark Mode
Dark mode overrides all tokens via `body.dark-mode` for full theming.

---

## 3. Typography Scale

| Token | Size | Weight | Usage |
|-------|------|--------|-------|
| `--font-size-3xl` | 2.25rem | 800 | Hero headings |
| `--font-size-2xl` | 1.75rem | 800 | Page/section titles |
| `--font-size-xl` | 1.375rem | 700 | Card titles |
| `--font-size-lg` | 1.125rem | 600 | Subheadings |
| `--font-size-base` | 1rem | 400 | Body text |
| `--font-size-sm` | 0.875rem | 400 | Secondary text |

**Font Family:** `'Segoe UI', system-ui, -apple-system, 'Helvetica Neue', sans-serif`

---

## 4. Spacing System

| Token | Value |
|-------|-------|
| `--space-1` | 0.25rem |
| `--space-2` | 0.5rem |
| `--space-3` | 0.75rem |
| `--space-4` | 1rem |
| `--space-5` | 1.5rem |
| `--space-6` | 2rem |
| `--space-8` | 3rem |

---

## 5. Radius & Shadow System

### Radii
| Token | Value | Usage |
|-------|-------|-------|
| `--radius-sm` | 0.375rem | Small elements |
| `--radius-md` | 0.625rem | Inputs, buttons |
| `--radius-lg` | 1rem | Cards, modals |
| `--radius-full` | 9999px | Pills, avatars |

### Shadows
| Token | Value | Usage |
|-------|-------|-------|
| `--shadow-sm` | `0 1px 2px rgba(0,0,0,0.05)` | Subtle elevation |
| `--shadow-md` | `0 4px 12px rgba(0,0,0,0.08)` | Cards |
| `--shadow-lg` | `0 12px 32px rgba(0,0,0,0.12)` | Modals, dropdowns |
| `--shadow-primary` | `0 4px 14px rgba(10,125,224,0.35)` | Primary buttons |

---

## 6. Component Systems

### Button System
- `.btn` — Base
- `.btn-primary` — Primary action
- `.btn-secondary` — Secondary action
- `.btn-ghost` — Ghost/tertiary
- `.btn-sm` / `.btn-lg` — Sizes

### Card System
- `.ad-card` — Advertisement card
- `.category-card` — Category card
- `.widget-card` — Dashboard widget
- `.stat-card` — Statistics card
- `.brand-carousel-item` — Brand card

### Form System
- `.form-group` — Field wrapper
- `.form-grid` — Grid layout
- Focus rings via `:focus-visible`

### Modal System
- `.modal-overlay` — Blurred overlay
- `.modal-content` — Animated content

### Animation System
- `modalIn` — Modal entrance
- `toastIn` — Toast entrance
- `dropdownIn` — Dropdown entrance
- `shimmer` — Skeleton loading
- `spin` — Loading spinner

---

## 7. Glassmorphism

Applied via `.glass` class:
```css
.glass {
  background: rgba(255, 255, 255, 0.08);
  backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.15);
}
```

---

## 8. Responsive Breakpoints

| Breakpoint | Behavior |
|------------|----------|
| Base | Full desktop layout |
| ≤768px | Mobile: bottom nav, single-column details, smaller cards |
| ≤480px | Phones: 2-column ad grid, stacked filters |

---

## 9. Accessibility

- `:focus-visible` focus indicators
- `prefers-reduced-motion` support
- Skip link
- Semantic HTML
- ARIA labels
- Proper contrast (token-based)

---

## 10. Dark Mode

Toggle via `body.dark-mode`:
```css
body.dark-mode {
  --bg: #0f172a;
  --surface: #1e293b;
  --text: #f1f5f9;
  /* ...all tokens overridden */
}
```

---

*Adnazo UI Design System v2.0*