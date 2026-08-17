# Database Guide

## Overview

Adnazo uses SQLite with better-sqlite3 for data storage.

## Core Tables

### Users
```sql
CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name VARCHAR(255),
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role VARCHAR(20) DEFAULT 'user',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### Ads
```sql
CREATE TABLE ads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    advertiser_id INT NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    image_url TEXT,
    country VARCHAR(100),
    city VARCHAR(100),
    category VARCHAR(100),
    brand VARCHAR(255),
    status VARCHAR(30) DEFAULT 'pending_review',
    views INT DEFAULT 0,
    clicks INT DEFAULT 0,
    favorites INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### Products
```sql
CREATE TABLE products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    brand_id INT REFERENCES brands(id),
    name VARCHAR(255),
    description TEXT,
    image_url TEXT,
    category VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### Orders
```sql
CREATE TABLE orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    store_id INTEGER,
    product_id INTEGER,
    quantity INTEGER,
    total_amount REAL,
    status VARCHAR(20) DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

## Migrations

All migrations are in `/migrations` directory. Apply them in order:

```bash
node apply-migration.js migrations/create_users_table.sql
```

## Seeding

```bash
# Small dataset
npm run seed:small

# Production dataset (20K users, 100K ads)
npm run seed

# Large dataset
npm run seed:large
```

## Indexes

Key indexes for performance:
- `idx_ads_country`, `idx_ads_city`, `idx_ads_category`
- `idx_products_brand_id`, `idx_products_category`
- `idx_orders_user_id`, `idx_orders_status`
- `idx_messages_conversation_id`
- `idx_notifications_user_id`
