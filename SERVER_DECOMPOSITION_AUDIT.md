# SERVER DECOMPOSITION AUDIT
## Phase 8.0 — Complete Map of `server.js` Before Further Extraction

### Current `server.js` Size
**8,070 lines** (after Phase 7.9 extraction)

---

# PART 1 — ROUTE INVENTORY

Every route still living inside `server.js`, grouped by domain.

## ADS
| Method | Route | Auth | Notes |
|--------|-------|------|-------|
| GET | `/api/ads` | — | Active ads with filters (country, city, platform, category, brand, gender, language, q) |
| POST | `/api/ads` | — | Create ad (public body) |
| GET | `/api/ads/:id/similar` | — | Same-category ads |
| POST | `/api/ads/:id/feature` | auth | Mark featured (PRO/BUSINESS) |
| POST | `/api/ads/:id/unfeature` | auth | Remove featured |
| GET | `/api/ads/:id/priority-score` | — | Ad priority score |
| POST | `/api/ads/:id/pin` | auth | Pin ad (category) |
| GET | `/api/my-ads` | auth | User's ads |
| POST | `/api/create-ad` | auth | Create ad with subscription limit |
| PUT | `/api/update-ad/:id` | auth | Update own ad |
| DELETE | `/api/delete-ad/:id` | auth | Delete own ad |

## SEARCH
| Method | Route | Auth | Notes |
|--------|-------|------|-------|
| GET | `/api/search` | — | Global search (ads, products, brands, advertisers, categories, cities) |
| GET | `/api/search/suggestions` | — | Live suggestions |
| GET | `/api/search/trending` | — | Trending searches |
| POST | `/api/search/save` | auth | Save search |
| GET | `/api/search/saved` | auth | Saved searches |
| GET | `/api/search/analytics` | admin | Search analytics |
| GET | `/api/ai-search` | — | AI-assisted search |
| GET | `/api/ai-search/suggestions` | — | AI suggestions |
| GET | `/api/ai-search/trending` | — | AI trending |
| POST | `/api/discovery/search` | auth | Discovery search |
| GET | `/api/discovery/feed` | auth | AI discovery feed |
| GET | `/api/discovery/recently-viewed` | auth | Recently viewed |
| POST | `/api/discovery/recently-viewed` | auth | Track recently viewed |
| GET | `/api/discovery/analytics` | auth | Discovery analytics |

## RECOMMENDATIONS
| Method | Route | Auth | Notes |
|--------|-------|------|-------|
| GET | `/api/recommendations/ads` | — | Similar ads |
| GET | `/api/recommendations/products` | — | Similar products |
| GET | `/api/recommendations/similar-ads/:id` | — | Similar ads by score |
| GET | `/api/recommendations/similar-products/:id` | — | Similar products by score |
| GET | `/api/recommendations/related-brands/:id` | — | Related brands |
| GET | `/api/recommendations/trending` | — | Trending ads + products |
| GET | `/api/recommendations/recently-viewed` | auth | Recently viewed items |
| GET | `/api/recommendations/for-you` | auth | Personalized recommendations |
| POST | `/api/recommendations/track-ad-view/:id` | — | Track ad view |
| POST | `/api/recommendations/feedback` | auth | Recommendation feedback |
| GET | `/api/recommendations/analytics` | auth | Recommendation analytics |

## DASHBOARD (Advertiser)
| Method | Route | Auth | Notes |
|--------|-------|------|-------|
| GET | `/api/advertiser/dashboard` | auth | Dashboard payload |
| GET | `/api/advertiser/ads` | auth | Own ads |
| GET | `/api/advertiser/ads/drafts` | auth | Draft ads |
| POST | `/api/advertiser/ads/create` | auth + upload | Create/update with media |
| POST | `/api/advertiser/ads/:id/publish` | auth | Publish ad |
| PUT | `/api/advertiser/ads/:id/autosave` | auth + upload | Autosave draft |
| POST | `/api/advertiser/ads` | auth + upload | Create ad |
| PUT | `/api/advertiser/ads/:id` | auth + upload | Update ad |
| PATCH | `/api/advertiser/ads/:id/archive` | auth | Archive ad |
| POST | `/api/advertiser/ads/:id/duplicate` | auth | Duplicate ad |
| DELETE | `/api/advertiser/ads/:id` | auth | Delete ad |
| GET | `/api/featured-ads` | — | Featured ads |

## ADMIN
| Method | Route | Auth | Notes |
|--------|-------|------|-------|
| GET | `/api/admin/dashboard` | admin | Admin dashboard |
| GET | `/api/admin/users` | admin | List users |
| PATCH | `/api/admin/users/:id/role` | admin | Change user role |
| DELETE | `/api/admin/users/:id` | admin | Delete user |
| GET | `/api/admin/advertisers` | admin | List advertisers |
| DELETE | `/api/admin/advertisers/:id` | admin | Delete advertiser |
| GET | `/api/admin/ads` | admin | List ads |
| PATCH | `/api/admin/ads/:id/approve` | admin | Approve ad |
| PATCH | `/api/admin/ads/:id/reject` | admin | Reject ad |
| PATCH | `/api/admin/ads/:id/archive` | admin | Archive ad |
| DELETE | `/api/admin/ads/:id` | admin | Delete ad |
| POST | `/api/admin/import/csv` | admin + upload | CSV import |
| POST | `/api/admin/import/json` | admin + upload | JSON import |
| POST | `/api/admin/import/api` | admin | API import |
| GET | `/api/admin/import/logs` | admin | Import logs |
| GET | `/api/admin/reviews` | admin | Review center |
| POST | `/api/admin/reviews/approve` | admin | Approve review |
| POST | `/api/admin/reviews/hide` | admin | Hide review |
| POST | `/api/admin/reviews/delete` | admin | Delete review |
| PATCH | `/api/admin/reviews/:id/approve` | admin | Approve review |
| PATCH | `/api/admin/reviews/:id/hide` | admin | Hide review |
| PATCH | `/api/admin/reviews/:id/delete` | admin | Delete review |
| GET | `/api/admin/notifications/stats` | admin | Notification stats |
| GET | `/api/admin/marketplace` | admin | Marketplace dashboard |
| GET | `/api/admin/ad-revenue` | admin | Ad revenue |
| GET | `/api/admin/ad-network/revenue` | admin | Ad network revenue |
| GET | `/api/admin/finance` | admin | Finance dashboard |
| GET | `/api/admin/global` | admin | Global counts |
| GET | `/api/admin/erp/dashboard` | admin | ERP dashboard |

## ENTERPRISE (Marketplace / E-commerce / Social / CRM / Mobile / AI / ERP)
| Method | Route | Auth | Notes |
|--------|-------|------|-------|
| POST | `/api/cart` | auth | Add to cart |
| GET | `/api/cart` | auth | Get cart |
| POST | `/api/orders` | auth | Create order |
| GET | `/api/orders` | auth | Get orders |
| GET | `/api/orders/:id` | auth | Get order |
| POST | `/api/wishlist` | auth | Add wishlist |
| GET | `/api/wishlist` | auth | Get wishlist |
| POST | `/api/refunds` | auth | Create refund |
| GET | `/api/marketplace/shipping-methods` | — | Shipping methods |
| POST | `/api/marketplace/addresses` | auth | Add address |
| GET | `/api/marketplace/addresses` | auth | Get addresses |
| POST | `/api/marketplace/vendor-stores` | auth | Create store |
| GET | `/api/marketplace/vendor-stores` | auth | Get stores |
| POST | `/api/marketplace/variants` | auth | Create variant |
| GET | `/api/marketplace/variants/:productId` | — | Get variants |
| POST | `/api/marketplace/inventory` | auth | Update inventory |
| GET | `/api/marketplace/inventory/:productId` | — | Get inventory |
| POST | `/api/marketplace/returns` | auth | Create return |
| POST | `/api/marketplace/orders/:id/status` | auth | Update order status |
| GET | `/api/marketplace/vendor/analytics` | auth | Vendor analytics |
| POST | `/api/follow` | auth | Follow entity |
| DELETE | `/api/follow` | auth | Unfollow |
| GET | `/api/followers` | — | Get followers |
| GET | `/api/following` | auth | Get following |
| GET | `/api/followers/stats` | auth | Follower stats |
| POST | `/api/likes` | auth | Like item |
| DELETE | `/api/likes` | auth | Unlike |
| POST | `/api/save-item` | auth | Save item |
| DELETE | `/api/save-item` | auth | Unsave |
| GET | `/api/saved-items` | auth | Saved items |
| POST | `/api/shares` | auth | Share item |
| GET | `/api/shares/count` | — | Share count |
| GET | `/api/activity-feed` | — | Activity feed |
| GET | `/api/trending-activity` | — | Trending activity |
| POST | `/api/crm/customers` | auth | Create customer |
| GET | `/api/crm/customers` | auth | Get customers |
| POST | `/api/crm/leads` | auth | Create lead |
| GET | `/api/crm/leads` | auth | Get leads |
| POST | `/api/support/tickets` | auth | Create ticket |
| GET | `/api/support/tickets` | auth | Get tickets |
| POST | `/api/hr/employees` | auth | Create employee |
| GET | `/api/hr/employees` | auth | Get employees |
| POST | `/api/tasks` | admin | Create task |
| GET | `/api/tasks` | auth | Get tasks |
| GET | `/api/taxes` | — | Get taxes |
| GET | `/api/regions` | — | Get regions |
| POST | `/api/mobile/*` | mixed | Mobile backend (register, login, logout, tokens, sync, messages, deep-link, qr, analytics, version) |
| GET | `/api/mobile/*` | mixed | Mobile backend |
| POST | `/api/ai/*` | mixed | AI (search, recommend, categorize, seo, description, moderate, fraud, chat) |
| GET | `/api/ai/trends`, `/api/ai/insights` | — | AI trends/insights |

## CAMPAIGNS
| Method | Route | Auth | Notes |
|--------|-------|------|-------|
| POST | `/api/campaigns` | auth | Create campaign |
| PUT | `/api/campaigns/:id` | auth | Update campaign |
| PATCH | `/api/campaigns/:id/pause` | auth | Pause |
| PATCH | `/api/campaigns/:id/resume` | auth | Resume |
| GET | `/api/campaigns` | auth | Get campaigns |
| DELTE | `/api/campaigns/:id` | auth | Delete campaign |
| GET | `/api/campaigns/:id/stats` | auth | Campaign stats |
| POST | `/api/campaigns/:id/track-impression` | — | Track impression |
| POST | `/api/campaigns/:id/track-click` | — | Track click |
| POST | `/api/campaigns/:id/track-conversion` | — | Track conversion |
| POST | `/api/sponsored-ads` | auth | Create sponsored ad |
| GET | `/api/sponsored-ads` | — | Get sponsored ads |
| POST | `/api/premium-ads` | auth | Create premium ad |
| GET | `/api/premium-ads` | — | Get premium ads |

## PAYMENTS
| Method | Route | Auth | Notes |
|--------|-------|------|-------|
| POST | `/api/payments/create` | auth | Create payment (Stripe etc.) |
| POST | `/api/payments/verify` | auth | Verify payment |
| POST | `/api/payments/cancel` | auth | Cancel payment |
| POST | `/api/payments/refund` | auth | Refund payment |
| GET | `/api/payments/history` | auth | Payment history |
| GET | `/api/payments/my` | auth | My payments |
| GET | `/api/payments` | auth | Payment list |
| GET | `/api/invoices` | auth | Invoices |
| POST | `/api/invoices` | auth | Create invoice |
| GET | `/api/invoices/list` | auth | Invoice list |
| POST | `/api/invoices/:id/pay` | auth | Pay invoice |
| GET | `/api/admin/revenue` | admin | Revenue stats |
| GET | `/api/admin/payments` | admin | All payments |
| GET | `/api/wallet` | auth | Get wallet |
| POST | `/api/wallet/deposit` | auth | Deposit |
| POST | `/api/wallet/withdraw` | auth | Withdraw |
| POST | `/api/wallet/transfer` | auth | Transfer |
| GET | `/api/wallet/history` | auth | Wallet history |
| POST | `/api/vendor/payout` | auth | Vendor payout |
| POST | `/api/revenue-share` | auth | Revenue share |
| POST | `/api/recurring-billing` | auth | Create recurring billing |
| GET | `/api/recurring-billing` | auth | Get recurring billing |
| POST | `/api/recurring-billing/:id/cancel` | auth | Cancel recurring billing |
| POST | `/api/recurring-billing/process` | admin | Process recurring |
| GET | `/api/payment-methods` | auth | Get payment methods |
| POST | `/api/payment-methods` | auth | Add payment method |
| DELETE | `/api/payment-methods/:id` | auth | Remove payment method |
| POST | `/api/payment-methods/:id/default` | auth | Set default method |
| GET | `/api/exchange-rates` | — | Exchange rates |
| GET | `/api/providers` | — | Payment providers |
| GET | `/api/currencies` | — | Currencies |
| GET | `/api/transactions` | auth | Transaction history |
| GET | `/api/vendor/payouts` | auth | Vendor payouts |
| GET | `/api/finance/analytics` | auth | Finance analytics |

## VERIFICATION
| Method | Route | Auth | Notes |
|--------|-------|------|-------|
| POST | `/api/verification/request` | auth | Request verification |
| POST | `/api/verification/upload` | auth + upload | Upload docs |
| GET | `/api/verification/status` | auth | Verification status |
| GET | `/api/admin/verification` | admin | All requests |
| PATCH | `/api/admin/verification/:id/approve` | admin | Approve |
| PATCH | `/api/admin/verification/:id/reject` | admin | Reject |
| POST | `/api/verification/submit` | auth + upload | Submit verification |
| POST | `/api/verification-request` | auth + upload | Legacy request |
| GET | `/api/verification/notifications` | auth | Verification notifications |
| PATCH | `/api/verification/notifications/:id/read` | auth | Mark read |
| GET | `/api/verification/stats` | admin | Verification stats |
| GET | `/api/admin/verifications` | admin | All requests (paginated) |
| GET | `/api/verification/requests` | admin | Requests (legacy) |
| GET | `/api/verification/:id` | admin | Request details |
| POST | `/api/admin/verification/approve` | admin | Approve (body) |
| POST | `/api/admin/verification/reject` | admin | Reject (body) |
| POST | `/api/admin/verification/request-documents` | admin | Request docs |
| POST | `/api/verification/review` | admin | Legacy review |
| GET | `/api/advertisers/verified` | — | Verified advertisers |
| GET | `/api/brands/verified` | — | Verified brands |
| PATCH | `/api/admin/verification/:id/brand-badge` | admin | Brand badge |
| POST | `/api/advertiser-verifications` | auth + upload | Submit verification |
| GET | `/api/advertiser-verifications` | auth | Get verifications |
| GET | `/api/advertiser-verifications/:id` | auth | Get verification |
| PATCH | `/api/advertiser-verifications/:id/approve` | admin | Approve |
| PATCH | `/api/advertiser-verifications/:id/reject` | admin | Reject |
| GET | `/api/trust-score/:advertiserId` | — | Trust score |
| GET | `/api/trust-score/:id` | — | Trust score (query type) |
| GET | `/api/verification/documents/:requestId` | auth | Get docs |
| POST | `/api/verification/documents` | auth | Upload docs |
| GET | `/api/my-badges` | auth | User badges |
| GET | `/api/search-boost/:id` | — | Search boost |
| GET | `/api/my-verification-status` | auth | Legacy status |

## NOTIFICATIONS / MESSAGING / CHAT
| Method | Route | Auth | Notes |
|--------|-------|------|-------|
| GET | `/api/notifications` | auth | Get notifications |
| PATCH | `/api/notifications/:id/read` | auth | Mark read |
| PATCH | `/api/notifications/read-all` | auth | Mark all read |
| POST | `/api/notifications/read` | auth | Mark read |
| POST | `/api/notifications/read-all` | auth | Mark all read |
| POST | `/api/notifications/archive` | auth | Archive |
| DELETE | `/api/notifications/:id` | auth | Delete |
| POST | `/api/push/subscribe` | auth | Push subscribe |
| POST | `/api/push/unsubscribe` | auth | Push unsubscribe |
| GET | `/api/notification-preferences` | auth | Get preferences |
| POST | `/api/notification-preferences` | auth | Update preferences |
| POST | `/api/notifications/check-subscriptions` | auth | Check subscriptions |
| GET | `/api/chat/conversations` | auth | Chat conversations |
| GET | `/api/chat/messages/:conversationId` | auth | Chat messages |
| POST | `/api/chat/send` | auth | Send chat |
| POST | `/api/chat/upload` | auth + upload | Chat upload |
| POST | `/api/chat/block` | auth | Block user |
| POST | `/api/chat/report` | auth | Report user |
| GET | `/api/chat/search` | auth | Chat search |
| POST | `/api/messages` | auth | Send message |
| GET | `/api/messages/conversations` | auth | Conversations |
| GET | `/api/messages/conversation/:conversationId` | auth | Messages |
| GET | `/api/messages/unread/count` | auth | Unread count |
| PATCH | `/api/messages/:id/read` | auth | Mark read |
| POST | `/api/messages/upload` | auth + upload | Upload attachment |
| GET | `/api/messages` | auth | All messages |

## ANALYTICS / INTELLIGENCE
| Method | Route | Auth | Notes |
|--------|-------|------|-------|
| GET | `/api/market-intelligence` | — | Market intelligence |
| GET | `/api/market-intelligence/report` | — | Save report |
| GET | `/api/intelligence/top-brands` | — | Top brands |
| GET | `/api/intelligence/top-products` | — | Top products |
| GET | `/api/intelligence/top-cities` | — | Top cities |
| GET | `/api/search/analytics` | admin | Search analytics |
| GET | `/api/discovery/analytics` | auth | Discovery analytics |
| GET | `/api/recommendations/analytics` | auth | Recommendation analytics |
| GET | `/api/ai/insights` | — | AI insights |

## SUBSCRIPTION / BRANDS / PRODUCTS / REVIEWS
| Method | Route | Auth | Notes |
|--------|-------|------|-------|
| GET | `/api/subscription/plans` | — | Plans |
| GET | `/api/subscription/my` | auth | My subscription |
| POST | `/api/subscription/subscribe` | auth | Subscribe |
| GET | `/api/subscription/usage` | auth | Usage |
| POST | `/api/subscription/cancel` | auth | Cancel |
| POST | `/api/cancel-subscription` | auth | Cancel alias |
| POST | `/api/renew-subscription` | auth | Renew |
| GET | `/api/my-subscription` | auth | My subscription |
| POST | `/api/subscribe` | auth | Subscribe alias |
| POST | `/api/plans` | — | Plans (enterprise) |
| POST | `/api/subscriptions/create` | auth | Create subscription |
| POST | `/api/subscriptions/renew` | auth | Renew |
| POST | `/api/subscriptions/cancel` | auth | Cancel |
| GET | `/api/subscriptions/my-plan` | auth | My plan |
| POST | `/api/coupons` | admin | Create coupon |
| GET | `/api/coupons` | admin | Get coupons |
| GET | `/api/pinned-ads` | — | Pinned ads |
| GET | `/api/brands` | — | List brands |
| GET | `/api/brands/:id` | — | Get brand |
| POST | `/api/brands` | auth | Create brand |
| PUT | `/api/brands/:id` | auth | Update brand |
| DELETE | `/api/brands/:id` | auth | Delete brand |
| GET | `/api/brands/:id/ads` | — | Brand ads |
| GET | `/api/brands/:id/stats` | — | Brand stats |
| GET | `/api/brands/:id/categories` | — | Brand categories |
| POST | `/api/brands/:id/follow` | auth | Follow brand |
| DELETE | `/api/brands/:id/follow` | auth | Unfollow brand |
| GET | `/api/brands/:id/follow/status` | auth | Follow status |
| GET | `/api/my/brands` | auth | My brands |
| GET | `/api/products` | — | List products |
| GET | `/api/products/search` | — | Search products |
| GET | `/api/products/:id` | — | Get product |
| POST | `/api/products` | auth | Create product |
| PUT | `/api/products/:id` | auth | Update product |
| DELETE | `/api/products/:id` | auth | Delete product |
| GET | `/api/brands/:id/products` | — | Brand products |
| POST | `/api/products/:id/view` | — | Track view |
| POST | `/api/products/:id/favorite` | auth | Favorite |
| GET | `/api/products/:id/favorite/status` | auth | Favorite status |
| GET | `/api/products/favorites` | auth | My favorites |
| GET | `/api/products/:id/similar` | — | Similar products |
| GET | `/api/products/:id/reviews` | — | Product reviews |
| POST | `/api/reviews` | auth | Create review (advertiser) |
| POST | `/api/reviews` | auth | Create review (product) |
| GET | `/api/reviews` | — | List reviews |
| PUT | `/api/reviews/:id` | auth | Edit review |
| DELETE | `/api/reviews/:id` | auth | Delete review |
| POST | `/api/reviews/report` | auth | Report review |
| GET | `/api/advertisers/:id/reviews` | — | Advertiser reviews |
| GET | `/api/advertisers/:id/trust-score` | — | Trust score |
| GET | `/api/advertisers/:id/rating-stats` | — | Rating stats |
| GET | `/api/advertisers/rankings` | — | Rankings |
| GET | `/api/rankings/advertisers` | — | Top advertisers |
| GET | `/api/rankings/brands` | — | Top brands |
| GET | `/api/rankings/products` | — | Top products |

---

# PART 2 — DEPENDENCY ANALYSIS

## ADS
- **Dependencies:** `pool`, `auth`, `ensureAdsMedia`, `recordAdVersion` (from ad-history module), `notifyNewAdvertisement`, `getUserSubscription`, `checkAdLimit`, `campaignService.getAdPriorityScore`
- **Shared middleware:** `auth`, `multer` (upload)
- **Database access:** `ads`, `ad_versions`, `subscriptions`, `subscription_plans`
- **Helper functions:** `ensureAdsMedia`, `recordAdVersion`, `notifyNewAdvertisement`, `getUserSubscription`, `getFreePlan`, `checkAdLimit`
- **Cross-module calls:** `campaignService`, `adHistoryRoutes.recordAdVersion`

## SEARCH
- **Dependencies:** `pool`, `auth`, `requireRole`, `ensureAdsMedia`, `ensureProductsMedia`, `correctSearchQuery`, `normalizeSearchText`, `scoreSearchResult`, `buildSuggestions`, `scoreAdMatch`
- **Shared middleware:** `auth`, `requireRole("admin")`
- **Database access:** `ads`, `products`, `brands`, `advertisers`, `categories`, `morocco_cities`, `search_logs`, `trending_searches`, `saved_searches`
- **Helper functions:** `ensureAdsMedia`, `ensureProductsMedia`, `correctSearchQuery`, `normalizeSearchText`, `scoreSearchResult`, `buildSuggestions`, `scoreAdMatch`
- **Cross-module calls:** none (pure)

## RECOMMENDATIONS
- **Dependencies:** `pool`, `auth`, `ensureAdsMedia`, `ensureProductsMedia`, `getSimilarAdsByScore`, `getSimilarProductsByScore`, `getRelatedBrands`, `getPersonalizedRecommendations`
- **Shared middleware:** `auth`
- **Database access:** `ads`, `products`, `brands`, `ad_views`, `product_views`, `product_favorites`, `favorites`, `recently_viewed`, `recommendation_feedback`
- **Helper functions:** `getSimilarAdsByScore`, `getSimilarProductsByScore`, `getRelatedBrands`, `getPersonalizedRecommendations`, `ensureAdsMedia`, `ensureProductsMedia`
- **Cross-module calls:** none (pure)

## DASHBOARD
- **Dependencies:** `pool`, `auth`, `upload` (multer), `recordAdVersion`, `buildDashboardPayload`
- **Shared middleware:** `auth`, `multer` (upload.fields)
- **Database access:** `ads`
- **Helper functions:** `buildDashboardPayload`, `recordAdVersion`
- **Cross-module calls:** `adHistoryRoutes.recordAdVersion`

## ADMIN
- **Dependencies:** `pool`, `auth`, `requireRole("admin")`, `buildAdminDashboardPayload`, `createNotification`, `parseCsv`, `normalizeImportedAd`, `buildDuplicateKey`, `findDuplicateInList`, `insertImportLog`, `importAdsFromRecords`, `fetchExternalJson`, `trustReputationService`, `campaignService`, `subscriptionMonetizationService`, `advertisingNetworkService`, `marketplaceService`, `enterprisePaymentService`, `erpService`, `globalExpansionService`
- **Shared middleware:** `auth`, `requireRole("admin")`, `multer`
- **Database access:** Broad — `users`, `advertisers`, `ads`, `messages`, `reviews`, `import_logs`, `notifications`, `verification_*`, `payment_transactions`, `employees`, `crm_*`, `countries`, `cities`, `currencies`
- **Helper functions:** `buildAdminDashboardPayload`, `createNotification`, `insertImportLog`, `importAdsFromRecords`, `fetchExternalJson`, `parseCsv`, `normalizeImportedAd`, `findDuplicateInList`
- **Cross-module calls:** MANY services

## ENTERPRISE
- **Dependencies:** `pool`, `db`, `auth`, `requireRole`, `marketplaceService`, `socialService`, `erpService`, `globalExpansionService`, `mobileBackendService`, `aiService`, `enterprisePaymentService`, `ensureAdsMedia`, `ensureProductsMedia`
- **Shared middleware:** `auth`, `requireRole("admin")`
- **Database access:** Extremely broad — every table
- **Helper functions:** `ensureAdsMedia`, `ensureProductsMedia`
- **Cross-module calls:** MANY services (highest coupling)

## CAMPAIGNS
- **Dependencies:** `pool`, `auth`, `campaignService`, `advertisingNetworkService`
- **Shared middleware:** `auth`
- **Database access:** `campaigns`, `ad_campaigns`, `sponsored_ads`, `premium_ads`, `ad_clicks`, `ad_impressions`
- **Helper functions:** none local
- **Cross-module calls:** `campaignService`, `advertisingNetworkService`

## PAYMENTS
- **Dependencies:** `pool`, `db`, `auth`, `requireRole`, `paymentService`, `enterprisePaymentService`, `subscriptionMonetizationService`
- **Shared middleware:** `auth`, `requireRole("admin")`
- **Database access:** `payments`, `payment_transactions`, `invoices`, `wallets`, `wallet_transactions`, `vendor_payouts`, `recurring_billing`, `payment_methods`, `exchange_rates`, `providers`, `currencies`
- **Helper functions:** `getUserSubscription`, `getFreePlan`
- **Cross-module calls:** `paymentService`, `enterprisePaymentService`, `subscriptionMonetizationService`

## VERIFICATION
- **Dependencies:** `pool`, `db`, `auth`, `requireRole`, `upload`, `createNotification`, `createVerificationNotification`, `verificationTrustService`, `trustReputationService`
- **Shared middleware:** `auth`, `requireRole("admin")`, `multer` (upload.fields)
- **Database access:** `verification_requests`, `verification_requests_v2`, `verification_documents`, `verification_logs`, `verification_notifications`, `verification_types`, `advertiser_verifications`, `advertisers`, `trust_scores`
- **Helper functions:** `createVerificationNotification`, `createNotification`
- **Cross-module calls:** `verificationTrustService`, `trustReputationService`

## NOTIFICATIONS / MESSAGING / CHAT
- **Dependencies:** `pool`, `auth`, `upload`, `createNotification`, `getOrCreateConversation`
- **Shared middleware:** `auth`, `multer`
- **Database access:** `notifications`, `notification_preferences`, `push_subscriptions`, `notification_delivery_logs`, `chat_conversations`, `chat_messages`, `chat_blocks`, `chat_reports`, `conversations`, `messages`, `message_attachments`, `subscriptions`
- **Helper functions:** `createNotification`, `getOrCreateConversation`
- **Cross-module calls:** none

## ANALYTICS / INTELLIGENCE
- **Dependencies:** `pool`, `auth`, `requireRole`, `buildMarketIntelligence`, `ensureAdsMedia`, `ensureProductsMedia`
- **Shared middleware:** `auth`, `requireRole("admin")`
- **Database access:** `ads`, `products`, `brands`, `product_views`, `search_logs`, `analytics_events`, `recommendation_feedback`, `market_reports`
- **Helper functions:** `buildMarketIntelligence`, `ensureAdsMedia`, `ensureProductsMedia`
- **Cross-module calls:** none

## SUBSCRIPTION / BRANDS / PRODUCTS / REVIEWS
- **Dependencies:** `pool`, `db`, `auth`, `upload`, `createNotification`, `getUserSubscription`, `getFreePlan`, `trustReputationService`, `subscriptionMonetizationService`, `subMiddleware`, `ensureProductsMedia`
- **Shared middleware:** `auth`, `requireRole("admin")`, `multer`
- **Database access:** `subscriptions`, `subscription_plans`, `payments`, `coupons`, `brands`, `products`, `product_views`, `product_favorites`, `reviews`, `review_reports`, `advertisers`, `followers`, `ratings_summary`
- **Helper functions:** `getUserSubscription`, `getFreePlan`, `createNotification`
- **Cross-module calls:** `trustReputationService`, `subscriptionMonetizationService`, `sub-middleware`

---

# PART 3 — EXTRACTION RISK MATRIX

| Route Group | Coupling | Shared Helpers | DB Breadth | Auth Complexity | Import/Upload | Risk |
|-------------|----------|----------------|------------|-----------------|---------------|------|
| **Recommendations** | None | 4 pure utils | Medium | auth only | No | **LOW** |
| **Search** | None | 7 pure utils | Medium | auth + admin | No | **LOW** |
| **Analytics / Intelligence** | None | 1 helper | Medium | mixed | No | **LOW** |
| **Notifications / Messaging / Chat** | None | 2 helpers | Medium | auth only | Yes (upload) | **LOW** |
| **Ads (list/create/update)** | Low | 3 helpers (`recordAdVersion`, `notifyNewAdvertisement`, `checkAdLimit`) | Low | auth | No | **LOW** |
| **Dashboard (advertiser)** | Low | 2 helpers (`buildDashboardPayload`, `recordAdVersion`) | Low | auth | Yes (upload) | **LOW** |
| **Campaigns** | Medium | 0 local | Medium | auth | No | **MEDIUM** |
| **Admin** | **HIGH** | 8 helpers | **Very broad** | admin | Yes (upload) | **CRITICAL** |
| **Verification** | Medium | 2 helpers | Medium | auth + admin | Yes (upload) | **MEDIUM** |
| **Payments** | **HIGH** | 2 helpers | Very broad | auth + admin | No | **CRITICAL** |
| **Enterprise** | **VERY HIGH** | 2 helpers | **Every table** | mixed | Yes (mobile) | **CRITICAL** |

---

# PART 4 — SAFE EXTRACTION ORDER

Optimal sequence: extract **lowest risk / fewest shared dependencies first**, leaving the most coupled (Enterprise, Payments, Admin) for later dedicated phases.

| Order | Phase | Group | Risk | Est. Lines | New Module |
|-------|-------|-------|------|-----------|------------|
| 1 | 8.1 | **Recommendations** | LOW | ~350 | `src/modules/recommendations/recommendations-routes.js` |
| 2 | 8.2 | **Search** | LOW | ~450 | `src/modules/search/search-routes.js` |
| 3 | 8.3 | **Analytics / Intelligence** | LOW | ~180 | `src/modules/analytics/analytics-routes.js` |
| 4 | 8.4 | **Notifications / Messaging / Chat** | LOW | ~500 | `src/modules/communications/communications-routes.js` |
| 5 | 8.5 | **Ads (CRUD)** | LOW | ~250 | `src/modules/ads/ads-routes.js` |
| 6 | 8.6 | **Dashboard (advertiser)** | LOW | ~300 | `src/modules/dashboard/dashboard-routes.js` |
| 7 | 8.7 | **Campaigns** | MEDIUM | ~250 | `src/modules/campaigns/campaigns-routes.js` |
| 8 | 8.8 | **Brands / Products / Reviews** | MEDIUM | ~500 | `src/modules/catalog/catalog-routes.js` |
| 9 | 8.9 | **Verification** | MEDIUM | ~400 | `src/modules/verification/verification-routes.js` |
| 10 | 8.10 | **Admin** | CRITICAL | ~400 | `src/modules/admin/admin-routes.js` |
| 11 | 8.11 | **Payments** | CRITICAL | ~450 | `src/modules/payments/payments-routes.js` |
| 12 | 8.12 | **Enterprise** | CRITICAL | ~1,200 | `src/modules/enterprise/enterprise-routes.js` |

---

# PART 5 — DEAD CODE DETECTION

## Unused / Suspicious Helpers
- **`getFreePlan`** — Used by subscription routes; keep.
- **`buildDashboardPayload`** — Used by `/api/advertiser/dashboard`; keep.
- **`insertImportLog` / `importAdsFromRecords` / `fetchExternalJson`** — Used by admin import routes; keep.
- **`getOrCreateConversation`** — Used by messaging routes; keep.
- **`buildMarketIntelligence`** — Used by market-intelligence routes; keep.
- **`getAdvertiserPlans`** — Used by `/api/featured-ads`; keep.
- **`checkAdLimit`** — Used by `/api/create-ad`; keep.
- **`notifyNewAdvertisement`** — Used by `/api/ads` POST; keep.
- **`createVerificationNotification`** — Used by verification routes; keep.
- **`updateTypingStatus`** — Used by Socket.IO; keep.
- **`getSimilarAds`, `scoreAdMatch`, `getTrendingProducts`, `getRelatedAds`, `scoreAdSimilarity`, `scoreProductSimilarity`, `getTrendingAds`, `getRecentlyViewedItems`** — Imported from `discovery-utils` but **not directly referenced** in server.js (only `getSimilarAdsByScore`, `getSimilarProductsByScore`, `getRelatedBrands`, `getPersonalizedRecommendations`, `correctSearchQuery`, `scoreSearchResult`, `normalizeSearchText`, `buildSuggestions`, `scoreAdMatch` are used). **Potentially unused imports → trim import statement.**
- **`ensureAdMedia`, `ensureProductMedia`, `ensureAdImage`, `ensureProductImage`** — Imported from placeholder-media; verify usage. Likely only `ensureAdsMedia`, `ensureProductsMedia` are used → **trim unused imports.**
- **`hasPremiumBadge`, `addPremiumFlag`** — Verify usage; `addPremiumFlags` is used. → **potential unused imports.**
- **`t`, `getTranslations`, `getSupportedLanguages`, `getDefaultLanguage`** — Imported at top; verify usage in server.js. → **potentially unused.**
- **`authenticateToken`** — Imported from legacy-auth; verify. `auth` and `requireRole` are used. → **potentially unused.**
- **`isAdminRole`** — Imported from admin-utils; `buildAdminDashboardPayload` is used. → **verify.**
- **`normalizeImportedAd`, `buildDuplicateKey`, `findDuplicateInList`** — `normalizeImportedAd` and `findDuplicateInList` used in `importAdsFromRecords`; **`buildDuplicateKey` likely unused.**
- **`getSimilarAds`, `getTrendingProducts`, `getRelatedAds`** — unused direct imports (per discovery-utils).

## Unused Routes
- **`/api/verification/status`** — Defined **multiple times** (3x) with different logic. The later definitions override earlier ones → **the first two are dead code / duplicate overrides.**
- **`/api/notifications`** — Defined **twice** (a simple version near top, an enhanced version later). The later overrides the earlier → **first definition is dead.**
- **`/api/payments/create`, `/api/payments/refund`, `/api/payments/history`, `/api/invoices`, `/api/admin/revenue`** — Defined **multiple times** across `paymentService`, `enterprisePaymentService`, and `subscriptionMonetizationService` blocks → **earlier definitions are shadowed/dead.**
- **`/api/featured-ads`** — Defined **twice** (SQL version + service version) → **first is dead.**
- **`/api/ads/:id/feature`** — Defined **twice** (SQL version + subscriptionMonetizationService version) → **first is dead.**
- **`/api/campaigns` (POST/GET/stats)** — Defined **twice** (campaignService + advertisingNetworkService) → **first is dead.**
- **`/api/verification/request`, `/api/verification/upload`, `/api/verification/status`, `/api/admin/verification`** — Defined **multiple times** (v2 route + enterprise verification-trust) → **earlier definitions dead.**
- **`/api/reviews` (POST)** — Defined **twice** (advertiser review + product review) → **second overrides first.**

## Unused Middleware
- **`rateLimit` / `limiter`** — Only applied in production; verify usage. Kept (conditional).
- **`helmet`, `compression`** — Applied globally; keep.
- **`cron`** — Scheduled daily backup (empty handler) → **effectively a no-op; candidate for removal.**

## Unused Imports (summary)
- Several `discovery-utils` functions (unused direct references)
- Select `placeholder-media` functions (`ensureAdMedia`, `ensureProductMedia`, `ensureAdImage`, `ensureProductImage`)
- `isAdminRole`, `authenticateToken`, `buildDuplicateKey`, some `translations`/`premium-badge` exports

---

# PART 6 — DUPLICATION DETECTION

## Duplicated Queries
- **`SELECT * FROM ads`** — Repeated across Ads, Search, Recommendations, Dashboard, Admin, Analytics (dozens of times).
- **`SELECT * FROM products`** — Repeated across Search, Recommendations, Products, Admin.
- **Subscription lookup** — `getUserSubscription` query repeated inline in several subscription/payment/featured routes despite the helper existing.
- **Free plan lookup** — `SELECT * FROM subscription_plans WHERE name = 'Free'` repeated; `getFreePlan` helper used inconsistently.
- **`INSERT INTO search_logs`** — Repeated in Search, AI-search, Discovery routes.
- **`INSERT INTO ad_views` / `product_views`** — Repeated across Recommendations and tracking routes.
- **`SELECT COUNT(*) FROM notifications WHERE user_id = ... AND is_read = false`** — Repeated in notification routes.

## Duplicated Validation
- **`if (!X) return res.status(400).json({ message: "X is required" })`** — Pattern repeated across every route (payments, campaigns, verification, messaging, etc.).
- **Rating range check** (`rating < 1 || rating > 5`) — Repeated in review routes.
- **`requireRole("admin")`** — Repeated in every admin route (could be a router-level middleware).
- **`advertiser_id` ownership check** (`SELECT * FROM ads WHERE id = $1 AND advertiser_id = $2`) — Repeated in many advertiser/ads routes.

## Duplicated Permission Checks
- **Ownership checks** for ads (advertiser_id) — repeated across ~10 routes.
- **Admin role checks** — repeated across ~30 routes.
- **Auth checks** — `auth` applied per-route; not grouped at router level.

## Duplicated Response Builders
- **`{ error: err.message }`** 500 handler — repeated in every route.
- **`{ message: "Ad not found" }` / `{ message: "Ad deleted" }`** — repeated.
- **`ensureAdsMedia(...)` / `ensureProductsMedia(...)`** — repeated across many routes.
- **`buildDashboardPayload`** — only one definition but the pattern of building dashboard payloads is duplicated between advertiser and admin.

---

# PART 7 — MODULARIZATION SCORE

## Current Modularization %
Server.js represents the total application route surface. Based on the inventory:

- **Total route groups identified:** 11 remaining in server.js
- **Already extracted modules (prior phases):** reference, translations, audit, monitoring, favorites, target-audience, ad-history (+ all the platform engines: health, marketplace-moderation, advertisement-manager, advertisement-engine, trust-reputation, monetization, business, search-discovery, analytics-intelligence, notification, ai-intelligence, payment-financial, security, performance, uiux, mobile-api, seo, seo-v2, devops, production-hardening, beta-launch, reality-check, mock-api)

Rough estimate by lines:
- **8,070 lines** remain in server.js
- Approximately **~1,200 of those lines** are table-creation/seed logic (`initializeDatabase`) and socket/IO + server bootstrap — infrastructure, not extractable routes.
- **~5,500 lines** are actual extractable route handlers.
- Prior phases already extracted a large amount into 20+ modules.

**Current Modularization % (server.js):**
- Extractable route lines already removed: approx **6,000+** (across all prior modules)
- Remaining extractable route lines: **~5,500**
- **Current Modularization ≈ 55–60%** (of total route surface extracted into modules)

## Target Modularization %
- If all 11 remaining groups are extracted (per Part 4), server.js would shrink to only **bootstrap + DB init + socket.io + core non-route infrastructure** (~1,500–2,000 lines of non-route code).
- **Target Modularization ≈ 90–95%**

---

# PART 8 — OUTPUT

## Current `server.js` Size
**8,070 lines**

## Remaining Route Groups
| Group | Est. Lines | Risk |
|-------|-----------|------|
| Ads | 250 | LOW |
| Search | 450 | LOW |
| Recommendations | 350 | LOW |
| Dashboard | 300 | LOW |
| Admin | 400 | CRITICAL |
| Enterprise | 1,200 | CRITICAL |
| Campaigns | 250 | MEDIUM |
| Payments | 450 | CRITICAL |
| Verification | 400 | MEDIUM |
| Notifications/Messaging/Chat | 500 | LOW |
| Analytics/Intelligence | 180 | LOW |
| **Total remaining route lines** | **~4,730** | |

## Recommended Extraction Order
1. Recommendations (LOW)
2. Search (LOW)
3. Analytics / Intelligence (LOW)
4. Notifications / Messaging / Chat (LOW)
5. Ads CRUD (LOW)
6. Dashboard (LOW)
7. Campaigns (MEDIUM)
8. Brands / Products / Reviews (MEDIUM)
9. Verification (MEDIUM)
10. Admin (CRITICAL)
11. Payments (CRITICAL)
12. Enterprise (CRITICAL)

## Estimated Final `server.js` Size
- Current: **8,070 lines**
- Non-route infrastructure (bootstrap, db init/seeds, socket.io, config): **~2,000–2,500 lines**
- After extracting all ~4,730 route lines: **final ≈ 2,500–3,000 lines**

## Estimated Phases Remaining
Based on the 12-group extraction order, at **1–2 groups per phase** (matching the Phase 7.x cadence):

- **~8–12 additional phases** (e.g., Phase 8.1 through Phase 8.12)

---

*End of Phase 8.0 Server Decomposition Audit.*