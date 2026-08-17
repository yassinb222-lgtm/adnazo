# Installation Guide

## Prerequisites

- Node.js 20+
- npm 9+
- SQLite 3
- Redis (optional, for caching)

## Step 1: Clone the Repository

```bash
git clone https://github.com/adsmarket/adsmarket.git
cd adsmarket
```

## Step 2: Install Dependencies

```bash
npm install
```

## Step 3: Configure Environment

Create a `.env` file:

```bash
NODE_ENV=development
PORT=3000
JWT_SECRET=your_secret_key
DB_PATH=adsmarket.db
REDIS_URL=redis://localhost:6379
APP_URL=http://localhost:3000
```

## Step 4: Initialize Database

```bash
# Run all migrations
node apply-all-migrations.js

# Seed reference data
node apply-reference-data.js

# Seed demo data (optional)
npm run seed:small
```

## Step 5: Start the Server

```bash
npm start
```

## Step 6: Verify Installation

Open http://localhost:3000 in your browser.

## Common Installation Issues

### better-sqlite3 Build Error
```bash
npm install better-sqlite3 --build-from-source
```

### Port Already in Use
```bash
# Change port in .env
PORT=3001
```
