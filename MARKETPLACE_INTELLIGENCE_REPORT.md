# Marketplace Intelligence Report (Phase 15.3)

## Features

| Feature | Method |
|---------|--------|
| Trending categories | `getTrendingCategories()` |
| Trending products | `getTrendingProducts()` |
| Market demand score | `getMarketDemandScore(category?)` |
| Price trends | `getPriceTrends(category?)` |
| Seller insights | `getSellerInsights(vendorId)` |
| Competition score | `getCompetitionScore(category)` |
| Admin dashboard | `getAdminDashboard()` |

## Admin Dashboard

Aggregates trending categories, products, market demand, price trends, and search intelligence.

## Seller View

Non-admin users receive personal seller insights via `/api/search/intelligence`.

## Demand Score Formula

Combines listing count (30%), average views (40%), and average clicks (30%), capped at 100.
