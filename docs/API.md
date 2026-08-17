# API Documentation

## Authentication

All API endpoints (except public ones) require a JWT token:

```bash
curl -X GET "https://adsmarket.com/api/ads" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

## Public Endpoints

### Health
`GET /api/health` - Server health check

### Categories
`GET /api/categories` - List all categories
`GET /api/categories/:id` - Get category by ID

### Countries
`GET /api/countries` - List all countries
`GET /api/countries/:id` - Get country by ID

### Cities
`GET /api/cities` - List cities (filter by country_id)

### Ads
`GET /api/ads` - List ads with filters
`GET /api/ads/:id` - Get ad by ID
`GET /api/ads/:id/similar` - Get similar ads

### Products
`GET /api/products` - List products
`GET /api/products/:id` - Get product by ID

### Brands
`GET /api/brands` - List brands
`GET /api/brands/:id` - Get brand by ID

## Auth Endpoints

### Register
`POST /api/register`
```json
{
  "full_name": "John Doe",
  "email": "john@example.com",
  "password": "StrongPass123!",
  "role": "user"
}
```

### Login
`POST /api/login`
```json
{
  "email": "john@example.com",
  "password": "StrongPass123!"
}
```

## User Endpoints

### My Ads
`GET /api/my-ads` - Get current user's ads

### Favorites
`POST /api/favorites` - Add ad to favorites
`GET /api/favorites` - Get user's favorites

### Messages
`GET /api/messages/conversations` - Get conversations
`GET /api/messages/conversation/:id` - Get messages
`POST /api/messages` - Send message

## Admin Endpoints

### Dashboard
`GET /api/admin/dashboard` - Admin dashboard data

### Users
`GET /api/admin/users` - List all users
`PATCH /api/admin/users/:id/role` - Update user role
`DELETE /api/admin/users/:id` - Delete user

### Ads
`GET /api/admin/ads` - List all ads
`PATCH /api/admin/ads/:id/approve` - Approve ad
`PATCH /api/admin/ads/:id/reject` - Reject ad

### Audit Logs
`GET /api/audit-logs` - Get audit logs
`GET /api/audit-logs/stats` - Get audit stats
`GET /api/audit-logs/export` - Export audit logs

## Payment Endpoints

### Payments
`POST /api/payments/create` - Create payment
`POST /api/payments/verify` - Verify payment
`POST /api/payments/refund` - Refund payment

### Wallet
`GET /api/wallet` - Get wallet balance
`POST /api/wallet/deposit` - Deposit funds
`POST /api/wallet/withdraw` - Withdraw funds

## Error Responses

All endpoints return errors in this format:
```json
{
  "error": "Error message"
}
```

Common status codes:
- `200` - Success
- `201` - Created
- `400` - Bad request
- `401` - Unauthorized
- `403` - Forbidden
- `404` - Not found
- `429` - Rate limited
- `500` - Server error
