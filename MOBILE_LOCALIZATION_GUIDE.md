# Mobile Localization Guide

**Adnazo Global Marketplace Platform — Mobile i18n**

Location: `mobile-app/src/localization/`

## Components

| File | Purpose |
|------|---------|
| `index.ts` | Core i18n functions, offline cache, currency/date formatting |
| `LocalizationProvider.tsx` | React context provider |
| `LanguageSwitcherScreen.tsx` | Language selection UI |

## Features

- **Language switching** — 5 locales with AsyncStorage offline cache
- **RTL support** — Automatic `I18nManager.forceRTL` for Arabic
- **Localized dates** — `formatLocalizedDate(iso, locale)`
- **Localized currency** — `formatLocalizedCurrency(amount, currency, locale)` via Intl API
- **Offline translations** — Cached at `@adnazo/i18n/{locale}`

## Usage

```tsx
import { LocalizationProvider, useLocalization } from './localization/LocalizationProvider';

// Wrap app
<LocalizationProvider initialLocale="ar" apiTranslations={translations}>
  <App />
</LocalizationProvider>

// In components
const { t, formatCurrency, formatDate, switchLanguage, rtl } = useLocalization();
<Text>{t('home')}</Text>
<Text>{formatCurrency(99.99, 'MAD')}</Text>
```

## API Integration

On login, fetch translations:

```http
GET /api/localization/translations/ar
```

Pass result to `initLocalization('ar', data.translations)`.

## Backward Compatibility

Localization is opt-in via `LocalizationProvider`. Existing screens with hardcoded English continue to work unchanged.

## Storage Keys

Uses `@adnazo/i18n/` prefix (Adnazo branding). Legacy `@nexad/*` keys preserved elsewhere.
