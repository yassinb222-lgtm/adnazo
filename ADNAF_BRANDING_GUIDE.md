# Adnaf Branding Guide

**Phase:** 14.9 — Global Rebranding  
**Status:** Adnaf Brand Identity Operational

---

## Brand Identity

| Property | Value |
|---|---|
| App Name | Adnaf |
| Company Name | Adnaf |
| Slogan | Discover. Connect. Trade. |
| Primary URL | https://adnaf.com |
| Twitter | @adnaf |

---

## Central Configuration

All branding must read from:

```
src/config/branding.js          # Backend
mobile-app/src/config/branding.ts  # Mobile
```

### Environment Overrides

```env
APP_NAME=Adnaf
COMPANY_NAME=Adnaf
APP_SLOGAN=Discover. Connect. Trade.
APP_URL=https://adnaf.com
TWITTER_HANDLE=@adnaf
SERVICE_SLUG=adnaf
```

---

## Usage (Backend)

```javascript
const branding = require('./src/config/branding');

// Email
branding.getEmailFrom();
branding.getWelcomeEmailSubject();

// SMS
branding.getVerificationSmsMessage(code);

// Notifications
branding.getDefaultNotificationTitle();

// SEO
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

1. **Never hardcode** brand names in new code — use `branding.js`
2. **Do not rename** API routes, database tables, or package IDs
3. **Legacy name** `branding.legacyAppName` (`AdsMarket`) is reference-only
4. **Database file** remains `adsmarket.db` for backward compatibility
5. **Mobile storage keys** remain `@nexad/*` for session backward compatibility

---

## Rebrand Script

Bulk user-facing text update:

```bash
node scripts/apply-adnaf-rebrand.js
```

---

## Validation

```bash
node test/adnaf-branding-tests.js
node test/branding-tests.js
```

Target: 50+ passing tests
