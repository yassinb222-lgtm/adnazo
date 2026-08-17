# Adnazo Mobile App — Architecture

**Phase:** 14.6 — React Native Mobile Application Foundation  
**Version:** 1.0.0  
**Date:** 2026-08-12

---

## Overview

The Adnazo mobile app is a production-ready React Native application built in TypeScript. It integrates with the Phase 14.4 Mobile Foundation APIs and Phase 14.3 AI Recommendation Engine without requiring backend changes.

---

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                     React Native App                       │
│  ┌─────────────┐  ┌──────────────┐  ┌───────────────────┐  │
│  │   Screens   │  │  Components  │  │    Navigation     │  │
│  │ Login/Home  │  │ AdCard/Search│  │ Auth/Main/Tabs    │  │
│  └──────┬──────┘  └──────┬───────┘  └─────────┬─────────┘  │
│         │                │                     │            │
│  ┌──────┴────────────────┴─────────────────────┴────────┐ │
│  │              Redux Toolkit Store                      │ │
│  │  auth │ ads │ recommendations │ notifications │ profile│ │
│  └──────┬────────────────────────────────────────────────┘ │
│         │                                                   │
│  ┌──────┴───────────────────────────────────────────────┐  │
│  │                    API Layer                          │  │
│  │  client.ts │ auth │ ads │ search │ recommendations   │  │
│  └──────┬───────────────────────────────────────────────┘  │
│         │                                                   │
│  ┌──────┴──────────┐  ┌──────────────┐  ┌──────────────┐  │
│  │ AsyncStorage    │  │ Push (FCM)   │  │ Device Info  │  │
│  └─────────────────┘  └──────────────┘  └──────────────┘  │
└────────────────────────────┬────────────────────────────────┘
                             │ HTTPS
                             ▼
┌─────────────────────────────────────────────────────────────┐
│                   Adnazo Backend (v1.1.0)                 │
│  /api/mobile/v1/*  │  /api/recommendations/*  │  /api/ads  │
└─────────────────────────────────────────────────────────────┘
```

---

## Directory Structure

```
mobile-app/
├── App.tsx                    # Root component with Redux Provider
├── index.js                   # App registry entry
├── src/
│   ├── api/                   # HTTP client & API modules
│   │   ├── client.ts          # Axios instance, JWT, refresh, retry
│   │   ├── auth.ts            # Login, register, device registration
│   │   ├── ads.ts             # Ads & favorites
│   │   ├── search.ts          # Search & reference data
│   │   ├── recommendations.ts # AI recommendation endpoints
│   │   └── mobile.ts          # Mobile v1 endpoints
│   ├── screens/               # Screen components
│   │   ├── LoginScreen.tsx
│   │   ├── RegisterScreen.tsx
│   │   ├── ForgotPasswordScreen.tsx
│   │   ├── HomeScreen.tsx
│   │   ├── SearchScreen.tsx
│   │   ├── AdDetailsScreen.tsx
│   │   ├── AdsScreen.tsx
│   │   ├── FavoritesScreen.tsx
│   │   └── ProfileScreen.tsx
│   ├── navigation/            # React Navigation stacks
│   │   ├── AppNavigator.tsx   # Root auth/main switch
│   │   ├── AuthStack.tsx
│   │   ├── MainStack.tsx
│   │   └── TabNavigator.tsx
│   ├── components/            # Reusable UI components
│   ├── hooks/                 # Custom React hooks
│   ├── services/              # Storage, device, push notifications
│   ├── store/                 # Redux Toolkit slices
│   ├── utils/                 # Constants, formatters, validators
│   ├── types/                 # TypeScript interfaces
│   └── assets/                # Static assets
└── tests/                     # Jest test suites (203 tests)
```

---

## Authentication Flow

1. User submits credentials → `POST /api/login` → JWT (7-day)
2. App registers device → `POST /api/mobile/v1/device/register` → mobile session tokens
3. Mobile access token (15 min) used for v1 API calls
4. On 401 → automatic refresh via `POST /api/mobile/v1/auth/refresh`
5. Tokens persisted in AsyncStorage for auto-login

---

## API Integration

| Layer | Base Path | Usage |
|---|---|---|
| Mobile v1 | `/api/mobile/v1/*` | Profile, dashboard, device, push, mobile recommendations |
| Mobile alias | `/api/v1/mobile/*` | Same routes via gateway alias |
| Recommendations | `/api/recommendations/*` | Personalized, trending, popular, new, similar |
| Core | `/api/ads`, `/api/search`, `/api/favorites` | Ads listing, search, favorites |

All mobile v1 requests include device headers: `x-device-id`, `x-device-platform`, `x-app-version`, `x-os-version`, `x-device-model`, `x-api-version`.

---

## State Management

Redux Toolkit with five slices:

| Slice | Responsibility |
|---|---|
| `auth` | User session, tokens, login/logout |
| `ads` | Ad listings, favorites, selected ad, similar ads |
| `recommendations` | Personalized, trending, popular, new ad feeds |
| `notifications` | Push notification queue, FCM token, unread count |
| `profile` | User profile, device count, active sessions |

---

## Navigation Structure

```
Root
├── Auth Stack (unauthenticated)
│   ├── Login
│   ├── Register
│   └── ForgotPassword
└── Main Stack (authenticated)
    ├── Tab Navigator
    │   ├── Home
    │   ├── Search
    │   ├── Ads
    │   ├── Favorites
    │   └── Profile
    └── AdDetails (stack overlay)
```

---

## Push Notifications

FCM integration via `@react-native-firebase/messaging` (optional dependency):

| Type | Description |
|---|---|
| `message` | New messages |
| `ad_approval` | Ad approval status |
| `subscription_renewal` | Subscription events |
| `payment_confirmation` | Payment events |
| `verification_update` | Account verification |

Push tokens registered via `POST /api/mobile/v1/device/register` or `/device/update`.

---

## Key Design Decisions

- **No backend changes** — consumes existing Phase 14.3/14.4 APIs
- **TypeScript only** — strict mode throughout
- **Graceful degradation** — recommendation/search failures don't crash screens
- **Token rotation** — automatic refresh with retry on 401/5xx
- **Memory-first patterns** — AsyncStorage for session persistence

---

## Backward Compatibility

- No modifications to backend routes, database, or existing web APIs
- Mobile app is additive — standalone `mobile-app/` directory
- Legacy `/api/mobile/*` routes not used; Phase 14.4 v1 is canonical
