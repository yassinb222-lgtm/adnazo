# Architecture Guide

## System Overview

```
┌─────────────────────────────────────┐
│           Nginx (Reverse Proxy)      │
│         adsmarket.com:443            │
└──────────────┬──────────────────────┘
               │
┌──────────────▼──────────────────────┐
│         Node.js Application          │
│         Express + Socket.IO          │
│                                      │
│  ┌──────────┐  ┌──────────────┐    │
│  │  REST    │  │  WebSocket   │    │
│  │  API     │  │  Real-time   │    │
│  └────┬─────┘  └──────┬───────┘    │
│       │               │            │
│  ┌────▼───────────────▼───────┐    │
│  │      Service Layer         │    │
│  │  Security, Payment, AI,    │    │
│  │  Marketplace, Social       │    │
│  └────┬───────────────┬───────┘    │
│       │               │            │
│  ┌────▼─────┐    ┌────▼─────┐      │
│  │  SQLite  │    │  Redis   │      │
│  │  Database│    │  Cache   │      │
│  └──────────┘    └──────────┘      │
└─────────────────────────────────────┘
```

## Core Components

### 1. Backend Services
- **security.js**: JWT, CSRF, XSS, rate limiting, password policies
- **performance.js**: Query optimization, caching, pagination
- **seo.js**: Meta tags, structured data, Open Graph
- **audit-log-service.js**: Event tracking and audit trails
- **enterprise-payment-service.js**: Payments, wallets, invoices
- **marketplace-service.js**: Orders, cart, inventory
- **social-service.js**: Followers, likes, shares, activity
- **ai-service.js**: Search, recommendations, content generation

### 2. Frontend Pages
- **public/pages/**: 20 static pages (about, contact, privacy, etc.)
- **public/blog/**: Blog system with 8 categories
- **public/header.html**: Shared header component
- **public/footer.html**: Shared footer component

### 3. Database
- **db.js**: SQLite connection with better-sqlite3
- **migrations/**: 100+ migration files
- **seeds/**: Production data seeding scripts

## Request Flow

1. Client sends request to Nginx
2. Nginx proxies to Node.js
3. Security middleware processes request
4. Performance middleware tracks timing
5. Auth middleware validates JWT
6. Route handler processes business logic
7. Response sent back through middleware chain
