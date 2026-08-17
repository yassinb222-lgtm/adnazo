# Adnazo Brand Assets

Central brand identity files for web, mobile, and platform review submissions.

## Required assets

| File | Purpose |
|------|---------|
| `logo.svg` | Primary web logo |
| `logo.png` | PNG fallback (512×512 recommended) |
| `logo-dark.png` | Dark-mode variant |
| `favicon.ico` | Browser tab icon |
| `icon.png` | App icon (1024×1024) |
| `icon-round.png` | Round app icon |
| `splash.png` | Mobile splash screen |
| `splash-dark.png` | Dark splash screen |
| `adaptive-icon.png` | Android adaptive icon foreground |

## Configuration

Asset paths are defined in `src/config/brand-identity.js`.  
Company name, emails, and legal address are in `src/config/company.js`.

## Mobile sync

Copy production assets to `mobile-app/assets/branding/` and update `app.json` / native projects as needed.
