# Adnazo Branding Guide

**Phase:** 14.10 — Final Brand Migration  
**Status:** Adnazo Brand Identity Operational

---

## Brand Identity

| Property | Value |
|---|---|
| App Name | Adnazo |
| Company Name | Adnazo |
| Slogan | Discover. Connect. Trade. |
| Primary URL | Configured via `APP_URL` (default: `https://adnazo.com`) |
| Twitter | @adnazo |
| Canonical Identifier | `adnazo` |

---

## Central Configuration

All branding must read from:

```
src/config/branding.js          # Backend
mobile-app/src/config/branding.ts  # Mobile
```

### Environment Overrides

```env
APP_NAME=Adnazo
COMPANY_NAME=Adnazo
APP_SLOGAN=Discover. Connect. Trade.
APP_URL=https://YOUR_DOMAIN
TWITTER_HANDLE=@adnazo
SERVICE_SLUG=adnazo
```

---

## Usage (Backend)

```javascript
const branding = require('./src/config/branding');

branding.getEmailFrom();
branding.getWelcomeEmailSubject();
branding.getVerificationSmsMessage(code);
branding.getDefaultNotificationTitle();
branding.getOrganizationSchema();
branding.getSeoSiteName();
```

---

## Usage (Mobile)

```typescript
import branding from '../config/branding';

<Text>{branding.appName}</Text>
```

---

## Rules

1. **Never hardcode** brand names — use `branding.js`
2. **Do not rename** API routes, database tables, or package IDs
3. **Legacy name** `branding.legacyAppName` (`AdsMarket`) is reference-only
4. **Database file** remains `adsmarket.db`
5. **Mobile storage keys** remain `@nexad/*` for session backward compatibility

---

## Rebrand Script

```bash
node scripts/apply-adnazo-rebrand.js
```

---

## Validation

```bash
node test/adnazo-branding-tests.js
```

Target: 100+ passing tests
