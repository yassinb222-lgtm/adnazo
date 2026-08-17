# Adnazo Mobile App — Setup Guide

**Phase:** 14.6 — React Native Mobile Application Foundation

---

## Prerequisites

| Requirement | Version |
|---|---|
| Node.js | 18+ |
| npm | 9+ |
| React Native CLI | Latest |
| Xcode (iOS) | 15+ |
| Android Studio (Android) | Latest |
| Adnazo Backend | Running on port 3000 |

---

## Quick Start

### 1. Install Dependencies

```bash
cd mobile-app
npm install
```

### 2. Configure API Base URL

Set the backend URL before running:

```bash
# Windows PowerShell
$env:API_BASE_URL = "http://localhost:3000"

# macOS/Linux
export API_BASE_URL=http://localhost:3000
```

For Android emulator, use `http://10.0.2.2:3000` instead of `localhost`.

For iOS simulator, `http://localhost:3000` works directly.

### 3. Start Backend

From the project root:

```bash
node server.js
```

Ensure Phase 14.4 mobile foundation is applied:

```bash
node apply-mobile-foundation.js
```

### 4. Run Tests

```bash
cd mobile-app
npm test
```

Expected: **203/203 tests passing**.

### 5. Start Metro Bundler

```bash
npm start
```

### 6. Run on Device/Simulator

```bash
# iOS
npm run ios

# Android
npm run android
```

---

## Firebase Push Notifications (Optional)

1. Create a Firebase project at [console.firebase.google.com](https://console.firebase.google.com)
2. Add iOS and Android apps with bundle ID / package name
3. Download `google-services.json` (Android) → `mobile-app/android/app/`
4. Download `GoogleService-Info.plist` (iOS) → `mobile-app/ios/`
5. Install Firebase SDK:

```bash
npm install @react-native-firebase/app @react-native-firebase/messaging
cd ios && pod install && cd ..
```

Push notifications gracefully degrade when Firebase is not configured.

---

## Project Configuration

| File | Purpose |
|---|---|
| `package.json` | Dependencies and scripts |
| `tsconfig.json` | TypeScript configuration |
| `jest.config.js` | Test runner configuration |
| `babel.config.js` | Babel/transpiler config |
| `app.json` | App name and display name |

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `API_BASE_URL` | `http://localhost:3000` | Backend server URL |
| `NODE_ENV` | `development` | Environment mode |

---

## Authentication Testing

1. Start backend with a test user
2. Open app → Login screen
3. Enter credentials → app calls `/api/login` then `/api/mobile/v1/device/register`
4. On success → navigates to Home tab with recommendations

Register a new account via the Register screen (`POST /api/register`).

---

## Troubleshooting

| Issue | Solution |
|---|---|
| Network request failed | Check `API_BASE_URL` and backend is running |
| 401 on mobile v1 routes | Re-login; refresh token may have expired |
| Empty home screen | Ensure recommendation endpoints return data; pull to refresh |
| Android can't reach localhost | Use `10.0.2.2:3000` as API_BASE_URL |
| Tests fail on TSX import | Run via `npm test` (uses ts-jest with mocks) |

---

## Type Checking

```bash
npm run typecheck
```

---

## Directory After Setup

```
mobile-app/
├── node_modules/
├── src/           # Application source
├── tests/         # 203 Jest tests
├── App.tsx        # Root component
├── index.js       # Entry point
└── package.json
```

---

## API Endpoints Used

See `MOBILE_APP_ARCHITECTURE.md` for full API integration details.

Primary endpoints:
- `POST /api/login` — Authentication
- `POST /api/register` — Registration
- `POST /api/mobile/v1/device/register` — Device + session
- `POST /api/mobile/v1/auth/refresh` — Token refresh
- `GET /api/mobile/v1/profile` — User profile
- `GET /api/recommendations/personalized` — Home feed
- `GET /api/recommendations/trending-ads` — Trending
- `GET /api/search?q=...` — Search
- `GET /api/recommendations/similar/:adId` — Similar ads
