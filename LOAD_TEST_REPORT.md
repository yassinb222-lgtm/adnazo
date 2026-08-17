# LOAD TEST REPORT

**Date:** 2026-08-11T18:26:00.646Z
**Base URL:** http://localhost:3000
**Concurrency Levels:** 10, 50, 100

## AUTH

### Concurrency: 10

| Endpoint | Avg (ms) | Min (ms) | Max (ms) | Success % | Error % |
|----------|----------|----------|----------|-----------|---------|
| /api/auth/login | 1.81 | 0.65 | 21.33 | 0 | 100 |
| /api/auth/register | 1.74 | 0.67 | 7.54 | 0 | 100 |

### Concurrency: 50

| Endpoint | Avg (ms) | Min (ms) | Max (ms) | Success % | Error % |
|----------|----------|----------|----------|-----------|---------|
| /api/auth/login | 7.79 | 2.98 | 14.15 | 0 | 100 |
| /api/auth/register | 7.83 | 2.55 | 16.72 | 0 | 100 |

### Concurrency: 100

| Endpoint | Avg (ms) | Min (ms) | Max (ms) | Success % | Error % |
|----------|----------|----------|----------|-----------|---------|
| /api/auth/login | 14.82 | 7.03 | 22.64 | 0 | 100 |
| /api/auth/register | 14.99 | 5.71 | 36.69 | 0 | 100 |

## ADS

### Concurrency: 10

| Endpoint | Avg (ms) | Min (ms) | Max (ms) | Success % | Error % |
|----------|----------|----------|----------|-----------|---------|
| /api/ads | 1.71 | 0.62 | 7.2 | 0 | 100 |
| /api/ads/featured | 1.72 | 0.65 | 7.27 | 0 | 100 |

### Concurrency: 50

| Endpoint | Avg (ms) | Min (ms) | Max (ms) | Success % | Error % |
|----------|----------|----------|----------|-----------|---------|
| /api/ads | 7.54 | 2.67 | 13.53 | 0 | 100 |
| /api/ads/featured | 7.64 | 1.92 | 31.55 | 0 | 100 |

### Concurrency: 100

| Endpoint | Avg (ms) | Min (ms) | Max (ms) | Success % | Error % |
|----------|----------|----------|----------|-----------|---------|
| /api/ads | 14.98 | 5.59 | 28.63 | 0 | 100 |
| /api/ads/featured | 14.86 | 3.33 | 41.03 | 0 | 100 |

## MARKETPLACE

### Concurrency: 10

| Endpoint | Avg (ms) | Min (ms) | Max (ms) | Success % | Error % |
|----------|----------|----------|----------|-----------|---------|
| /api/products | 1.69 | 0.58 | 7.01 | 0 | 100 |
| /api/orders | 1.69 | 0.64 | 6.31 | 0 | 100 |

### Concurrency: 50

| Endpoint | Avg (ms) | Min (ms) | Max (ms) | Success % | Error % |
|----------|----------|----------|----------|-----------|---------|
| /api/products | 7.23 | 1.95 | 16.48 | 0 | 100 |
| /api/orders | 7.32 | 2.28 | 18.47 | 0 | 100 |

### Concurrency: 100

| Endpoint | Avg (ms) | Min (ms) | Max (ms) | Success % | Error % |
|----------|----------|----------|----------|-----------|---------|
| /api/products | 14.32 | 4.61 | 25.3 | 0 | 100 |
| /api/orders | 14.21 | 6.97 | 24.83 | 0 | 100 |

## SEARCH

### Concurrency: 10

| Endpoint | Avg (ms) | Min (ms) | Max (ms) | Success % | Error % |
|----------|----------|----------|----------|-----------|---------|
| /api/search?q=test | 1.67 | 0.65 | 6.42 | 0 | 100 |

### Concurrency: 50

| Endpoint | Avg (ms) | Min (ms) | Max (ms) | Success % | Error % |
|----------|----------|----------|----------|-----------|---------|
| /api/search?q=test | 7.28 | 2.77 | 16.87 | 0 | 100 |

### Concurrency: 100

| Endpoint | Avg (ms) | Min (ms) | Max (ms) | Success % | Error % |
|----------|----------|----------|----------|-----------|---------|
| /api/search?q=test | 13.76 | 6.5 | 31.03 | 0 | 100 |

## CAMPAIGNS

### Concurrency: 10

| Endpoint | Avg (ms) | Min (ms) | Max (ms) | Success % | Error % |
|----------|----------|----------|----------|-----------|---------|
| /api/campaigns | 1.65 | 0.55 | 5.54 | 0 | 100 |

### Concurrency: 50

| Endpoint | Avg (ms) | Min (ms) | Max (ms) | Success % | Error % |
|----------|----------|----------|----------|-----------|---------|
| /api/campaigns | 7.29 | 2.76 | 15.83 | 0 | 100 |

### Concurrency: 100

| Endpoint | Avg (ms) | Min (ms) | Max (ms) | Success % | Error % |
|----------|----------|----------|----------|-----------|---------|
| /api/campaigns | 14.39 | 6.97 | 27.59 | 0 | 100 |

