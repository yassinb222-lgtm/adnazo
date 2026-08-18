require("dotenv").config();
require("dotenv").config({ path: require("path").join(__dirname, ".env.jwt"), override: false });
const { assertProductionEnvOrExit } = require('./src/startup/validate-production-env');
const { registerSafeStatic } = require('./src/startup/safe-static');
const { createCorsOriginDelegate, shouldApplyGlobalRateLimit } = require('./src/startup/http-security-runtime');
const { isTestRuntime } = require('./src/startup/runtime-mode');
const express = require("express");
const cors = require("cors");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const multer = require("multer");
const fs = require("fs");
const path = require("path");
const http = require("http");
const https = require("https");
const pool = require("./db");
const { db } = require("./db");
const { isAdminRole } = require("./src/admin-utils");
const { auth, requireRole, authenticateToken } = require('./src/middleware/legacy-auth');
const { validateBody, validateParams, validateQuery } = require('./src/middleware/validation');
const { validateUpload, errorHandler, revokeToken, isTokenRevoked, checkRevoked, rateLimit: securityRateLimit } = require('./src/middleware/security');
const { buildDuplicateKey } = require("./src/import-utils");
const { buildSuggestions, getSimilarAds, scoreAdMatch, scoreProductMatch, getSimilarProducts, getTrendingProducts, getRelatedAds, scoreAdSimilarity, scoreProductSimilarity, getSimilarAdsByScore, getSimilarProductsByScore, getRelatedBrands, getTrendingAds, getPersonalizedRecommendations, getRecentlyViewedItems, correctSearchQuery, scoreSearchResult, normalizeSearchText } = require("./src/discovery-utils");
const { ensureAdMedia, ensureProductMedia, ensureAdsMedia, ensureProductsMedia, ensureAdImage, ensureProductImage } = require("./src/placeholder-media");
const { hasPremiumBadge, addPremiumFlags, addPremiumFlag } = require("./src/premium-badge");
const { t, getTranslations, getSupportedLanguages, getDefaultLanguage } = require("./src/translations");
const searchApi = require("./search-api");
const pwaApi = require("./pwa-api");
const billingApi = require("./billing-api");
const intelligenceApi = require("./intelligence-api");
const socialService = require("./social-service");
const marketplaceService = require("./marketplace-service");
const marketplaceModeration = require("./marketplace-moderation");
const advertisementManager = require("./advertisement-manager");
const advertisementEngine = require("./advertisement-engine");
const trustReputationEngine = require("./trust-reputation-engine");
const monetizationEngine = require("./monetization-engine");
const businessPlatform = require("./business-platform");
const searchDiscoveryPlatform = require("./search-discovery-platform");
const analyticsIntelligencePlatform = require("./analytics-intelligence-platform");
const notificationPlatform = require("./notification-platform");
const aiIntelligencePlatform = require("./ai-intelligence-platform");
const paymentFinancialPlatform = require("./payment-financial-platform");
const securityPlatform = require("./security-platform");
const performancePlatform = require("./performance-platform");
const uiuxPlatform = require("./ui-ux-platform");
const mobileApiPlatform = require("./mobile-api-platform");
const seoGrowthPlatform = require("./seo-growth-platform");
const seoV2Platform = require("./seo-v2-platform");
const devopsPlatform = require("./devops-platform");
const productionHardening = require("./production-hardening");
const betaLaunchPlatform = require("./beta-launch-platform");
const realityCheckPlatform = require("./reality-check-platform");
const mobileBackendService = require("./mobile-backend-service");
const aiService = require("./ai-service");
const enterprisePaymentService = require("./enterprise-payment-service");
const erpService = require("./erp-service");
const globalExpansionService = require("./global-expansion-service");
const healthRoutes = require('./src/modules/system/health-routes');
const referenceRoutes = require('./src/modules/reference/reference-routes');
const translationsRoutes = require('./src/modules/translations/translations-routes');
const auditRoutes = require('./src/modules/audit/audit-routes');
const monitoringRoutes = require('./src/modules/monitoring/monitoring-routes');
const discoveryRoutes = require('./src/modules/discovery/discovery-routes');
const connectorRoutes = require('./src/modules/discovery/connector-routes');
const launchRoutes = require('./src/modules/launch/launch-routes');
const platformStatusRoutes = require('./src/modules/launch/platform-status-routes');
const { registerLaunchPageRoutes } = require('./src/startup/launch-page-routes');
const { registerPhase9AdminPages } = require('./src/startup/phase9-admin-pages');
const favoritesRoutes = require('./src/modules/favorites/favorites-routes');
const targetAudienceRoutes = require('./src/modules/target-audience/target-audience-routes');
const adHistoryRoutes = require('./src/modules/ad-history/ad-history-routes');
const { recordAdVersion } = adHistoryRoutes;
const recommendationRoutes = require('./src/modules/recommendations/recommendation-routes');
const recommendationsCoreRoutes = require('./src/modules/recommendations/recommendations-core-routes');
const searchRoutes = require('./src/modules/search/search-routes');
const savedSearchesCoreRoutes = require('./src/modules/search/saved-searches-core-routes');
const searchRoutesV2 = require('./src/modules/search/search-routes-v2');
const analyticsRoutes = require('./src/modules/analytics/analytics-routes');
const communicationsRoutes = require('./src/modules/communications/communications-routes');
const notificationsCoreRoutes = require('./src/modules/notifications/notifications-core-routes');
const chatRoutes = require('./src/modules/chat/chat-routes');
const chatCoreRoutes = require('./src/modules/chat/chat-core-routes');
const adsRoutes = require('./src/modules/ads/ads-routes');
const recentlyViewedCoreRoutes = require('./src/modules/ads/recently-viewed-core-routes');
const followCoreRoutes = require('./src/modules/advertisers/follow-core-routes');
const advertiserProfileCoreRoutes = require('./src/modules/advertisers/profile-core-routes');
const userPreferencesCoreRoutes = require('./src/modules/user/preferences-core-routes');
const developerPlatformCoreRoutes = require('./src/modules/developers/developer-platform-core-routes');
const collectionsCoreRoutes = require('./src/modules/collections/collections-core-routes');
const comparisonCoreRoutes = require('./src/modules/ads/comparison-core-routes');
const alertsCoreRoutes = require('./src/modules/alerts/alerts-core-routes');
const promotionsCoreRoutes = require('./src/modules/promotions/promotions-core-routes');
const storefrontCoreRoutes = require('./src/modules/advertisers/storefront-core-routes');
const integrationsCoreRoutes = require('./src/modules/integrations/integrations-core-routes');
const sellerCouponsCoreRoutes = require('./src/modules/coupons/seller-coupons-core-routes');
const dashboardRoutes = require('./src/modules/dashboard/dashboard-routes');
const dashboardCoreRoutes = require('./src/modules/dashboard/dashboard-core-routes');
const { getUserSubscription, getFreePlan, checkAdLimit } = require('./src/utils/subscription-helpers');
const campaignAnalyticsRoutes = require('./src/modules/campaign-analytics/campaign-analytics-routes');
const advertisingNetworkRoutes = require('./src/modules/advertising-network/advertising-network-routes');
const advertisingNetworkCreateRoutes = require('./src/modules/advertising-network/advertising-network-create-routes');
const subscriptionRoutes = require('./src/modules/subscription/subscription-routes');
const brandRoutes = require('./src/modules/brands/brands-routes');
const productRoutes = require('./src/modules/products/products-routes');
const adsManagementRoutes = require('./src/modules/ads/ads-management-routes');
const mediaRoutes = require('./src/modules/media/media-routes');
const verificationGen2Routes = require('./src/modules/verification/verification-gen2-routes');
const verificationCoreRoutes = require('./src/modules/verification/verification-core-routes');
const verificationGen3Routes = require('./src/modules/verification/verification-gen3-routes');
const trustReviewsRoutes = require('./src/modules/trust/trust-reviews-routes');
const trustRankingsRoutes = require('./src/modules/trust/trust-rankings-routes');
const moderationRoutes = require('./src/modules/moderation/moderation-routes');
const trustModerationCoreRoutes = require('./src/modules/moderation/trust-moderation-core-routes');
const operationsCoreRoutes = require('./src/modules/operations/operations-core-routes');
const seoCoreRoutes = require('./src/modules/seo/seo-core-routes');
const verificationLegacyRoutes = require('./src/modules/verification/verification-legacy-routes');
const paymentRoutes = require('./src/modules/payment/payment-routes');
const invoiceRoutes = require('./src/modules/payment/invoice-routes');
const walletRoutes = require('./src/modules/payment/wallet-routes');
const refundRoutes = require('./src/modules/payment/refund-routes');
const subscriptionPaymentRoutes = require('./src/modules/payment/subscription-routes');
const couponRoutes = require('./src/modules/payment/coupon-routes');
const billingRoutes = require('./src/modules/payment/billing-routes');
const financialReportingRoutes = require('./src/modules/payment/financial-reporting-routes');
const paymentMethodRoutes = require('./src/modules/payment/payment-method-routes');
const vendorPayoutRoutes = require('./src/modules/payment/vendor-payout-routes');
const enterpriseDashboardRoutes = require('./src/modules/enterprise/enterprise-dashboard-routes');
const enterpriseCrmRoutes = require('./src/modules/enterprise/enterprise-crm-routes');
const enterpriseHrRoutes = require('./src/modules/enterprise/enterprise-hr-routes');
const enterpriseSupportRoutes = require('./src/modules/enterprise/enterprise-support-routes');
const enterpriseGlobalRoutes = require('./src/modules/enterprise/enterprise-global-routes');
const marketplaceAnalyticsRoutes = require('./src/modules/marketplace/marketplace-analytics-routes');
const marketplaceShippingRoutes = require('./src/modules/marketplace/marketplace-shipping-routes');
const marketplaceOrderRoutes = require('./src/modules/marketplace/marketplace-order-routes');
const marketplaceTransactionRoutes = require('./src/modules/marketplace/marketplace-transaction-routes');
const marketplaceDisputeRoutes = require('./src/modules/marketplace/marketplace-dispute-routes');
const authRoutes = require('./src/modules/auth/auth-routes');
const aiRoutes = require('./src/modules/ai/ai-routes');
const socialRoutes = require('./src/modules/social/social-routes');
const mobileRoutes = require('./src/modules/mobile/mobile-routes');
const mobileRoutesV1 = require('./src/modules/mobile/mobile-routes-v1');
const mobileApiGateway = require('./src/mobile/mobile-api-gateway');
const adminRoutes = require('./src/modules/admin/admin-routes');
const marketplaceCoreRoutes = require('./src/modules/marketplace/marketplace-core-routes');
const trustRoutes = require('./src/modules/trust/trust-routes');
const reviewRoutes = require('./src/modules/reviews/review-routes');
const reviewsCoreRoutes = require('./src/modules/reviews/reviews-core-routes');
const disputeRoutes = require('./src/modules/disputes/dispute-routes');
const trustDashboardRoutes = require('./src/modules/trust/trust-dashboard');
const storeRoutes = require('./src/modules/stores/store-routes');
const orderRoutes = require('./src/modules/orders/order-routes');
const revenueRoutes = require('./src/modules/revenue/revenue-routes');
const localizationAdminRoutes = require('./src/modules/localization/localization-admin-routes');
const assistantRoutes = require('./src/modules/ai/assistant-routes');
const productionRoutes = require('./src/modules/production/production-routes');
const { applyProductionHardening } = require('./src/production');
const backupOrchestrator = require('./src/production/backup-orchestrator');
const verificationRoutes = require('./src/modules/verification/verification-routes');
const verificationAdminRoutes = require('./src/modules/verification/verification-admin-routes');
const verificationDocumentRoutes = require('./src/modules/verification/verification-document-routes');
const verificationNotificationRoutes = require('./src/modules/verification/verification-notification-routes');
const campaignRoutes = require('./src/modules/campaigns/campaign-routes');
const featuredAdsRoutes = require('./src/modules/featured-ads/featured-ads-routes');
const subscriptionCouponRoutes = require('./src/modules/subscription/subscription-coupon-routes');
const webhookRoutes = require('./src/modules/payment/webhook-routes');

const app = express();
const auditLogService = require('./audit-log-service');
const monitoringCenter = require('./monitoring-center');
const mockApiRoutes = require('./mock-api-routes');
const server = http.createServer(app);
const { Server } = require("socket.io");
const { getSocketCorsOptions } = require('./src/startup/socket-cors');
const { applyRouteRateLimits } = require('./src/middleware/route-rate-limits');
const { validateStorageConfig } = require('./src/startup/validate-storage-config');
const io = new Server(server, {
    cors: getSocketCorsOptions()
});
// ===== Security: JWT secret from environment (never hardcoded) =====
if (!process.env.JWT_SECRET) {
  console.error("JWT_SECRET is required but not configured. Refusing to start.");
  process.exit(1);
}
assertProductionEnvOrExit({ noExit: isTestRuntime() });
if (process.env.NODE_ENV === 'production') {
    const storageCheck = validateStorageConfig();
    for (const w of storageCheck.warnings) console.warn('[startup]', w);
    for (const e of storageCheck.errors) console.error('[startup] FATAL:', e);
    if (!storageCheck.ok && !isTestRuntime()) {
        process.exit(1);
    }
}
const SECRET_KEY = process.env.JWT_SECRET;

// Payment webhooks require raw body — mount before JSON parser (Phase 16.6)
app.use('/api/payments/webhook', webhookRoutes);
// D2 Step 9.2: PF platform webhooks require raw body + provider signature verification
app.use('/api/payments/webhook/pf', paymentFinancialPlatform.pfWebhookRouter);

app.use(cors({
    origin: createCorsOriginDelegate()
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const rateLimit = require("express-rate-limit");
const helmet = require("helmet");
const compression = require("compression");
const cron = require("node-cron");

const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100
});

if (process.env.NODE_ENV !== 'test') {
    applyProductionHardening(app);
} else {
    app.use(helmet());
}
app.use(compression());

// Hardened public runtimes always apply the global limiter. NODE_ENV=test
// and local development skip it. Ambiguous/production deployments cannot
// silently drop rate limiting.
function isHealthProbePath(reqPath) {
    return reqPath === '/healthz' || reqPath === '/ready';
}

if (shouldApplyGlobalRateLimit()) {
    app.use((req, res, next) => {
        if (isHealthProbePath(req.path)) return next();
        return limiter(req, res, next);
    });
} else {
    app.use((req, res, next) => next());
}

cron.schedule(
    "0 2 * * *",
    () => {
        backupOrchestrator.runScheduledBackup().catch(err => console.error('[Backup]', err.message));
    }
);

const analyticsJobs = require('./src/analytics/analytics-jobs');
analyticsJobs.registerCronJobs(cron);

const subscriptionExpirationEngine = require('./subscription-expiration-engine');
subscriptionExpirationEngine.registerSubscriptionExpirationJob(cron);

const uploadsDir = path.join(__dirname, "uploads", "ads");
fs.mkdirSync(uploadsDir, { recursive: true });
registerSafeStatic(app, __dirname);

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadsDir),
    filename: (req, file, cb) => {
        const safeName = file.originalname.replace(/\s+/g, "-");
        cb(null, `${Date.now()}-${safeName}`);
    }
});

const upload = multer({
    storage,
    limits: { fileSize: 10 * 1024 * 1024 }
});

app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "index.html"));
});

app.get("/discover", (req, res) => {
    res.sendFile(path.join(__dirname, "discover.html"));
});

app.get("/discover-mobile", (req, res) => {
    res.sendFile(path.join(__dirname, "discover-mobile.html"));
});

app.get("/discovery-sources", (req, res) => {
    res.sendFile(path.join(__dirname, "discovery-sources-dashboard.html"));
});

registerLaunchPageRoutes(app, __dirname);
registerPhase9AdminPages(app, __dirname);
app.use(seoCoreRoutes);

// ===== Production Health Endpoints =====
app.get("/healthz", (req, res) => {
    res.status(200).json({ status: "ok" });
});

app.get("/ready", async (req, res) => {
    try {
        await pool.query("SELECT 1");
        res.status(200).json({ status: "ready", db: "connected" });
    } catch (err) {
        res.status(503).json({ status: "not_ready", db: "disconnected" });
    }
});

// Per-route rate limits + token revocation before API routes (Phase 16.5)
applyRouteRateLimits(app);
app.use(monitoringCenter.monitoringMiddleware);
app.use(checkRevoked);

// ===== Health, Reference Data, Translations & Audit Modules =====
app.use('/api', healthRoutes);
app.use('/api', referenceRoutes);
app.use('/api', translationsRoutes);
app.use('/api', auditRoutes);
app.use('/api', monitoringRoutes);
app.use('/api', discoveryRoutes);
app.use('/api', launchRoutes);
app.use('/api', platformStatusRoutes);
app.use('/api/discovery/connectors', connectorRoutes);
app.use('/api', favoritesRoutes);
app.use('/api', targetAudienceRoutes);
app.use('/api', adHistoryRoutes);
app.use('/api', recommendationsCoreRoutes);
app.use('/api', recommendationRoutes);
app.use('/api', savedSearchesCoreRoutes);
app.use('/api', searchRoutes);
app.use('/api', searchRoutesV2);
app.use('/api', analyticsRoutes);
app.use('/api', chatCoreRoutes);
app.use('/api', chatRoutes);
app.use('/api', notificationsCoreRoutes);
app.use('/api', communicationsRoutes);
app.use('/api', recentlyViewedCoreRoutes);
app.use('/api', advertiserProfileCoreRoutes);
app.use('/api', userPreferencesCoreRoutes);
app.use('/api', developerPlatformCoreRoutes);
app.use('/api', developerPlatformCoreRoutes.apiKeyMiddleware);
app.use('/api', collectionsCoreRoutes);
app.use('/api', comparisonCoreRoutes);
app.use('/api', alertsCoreRoutes);
app.use('/api', promotionsCoreRoutes);
app.use('/api', storefrontCoreRoutes);
app.use('/api', integrationsCoreRoutes);
app.use('/api', sellerCouponsCoreRoutes);
app.use('/api', followCoreRoutes);
app.use('/api', adsRoutes);
app.use('/api', dashboardCoreRoutes);
app.use('/api', dashboardRoutes);
app.use('/api', campaignAnalyticsRoutes);
app.use('/api', advertisingNetworkRoutes);
app.use('/api', advertisingNetworkCreateRoutes);
app.use('/api', subscriptionRoutes);
app.use('/api', brandRoutes);
app.use('/api', productRoutes);
app.use('/api', adsManagementRoutes);
app.use('/api/media', mediaRoutes);
app.use('/api', verificationCoreRoutes);
app.use('/api', verificationGen2Routes);
app.use('/api', verificationGen3Routes);
app.use('/api', reviewsCoreRoutes);
app.use('/api', trustReviewsRoutes);
app.use('/api', trustRankingsRoutes);
app.use('/api', trustModerationCoreRoutes);
app.use('/api', operationsCoreRoutes);
app.use('/api', moderationRoutes);
app.use('/api', verificationLegacyRoutes);
app.use('/api', paymentRoutes);
app.use('/api', invoiceRoutes);
app.use('/api', walletRoutes);
app.use('/api', refundRoutes);
app.use('/api', subscriptionPaymentRoutes);
app.use('/api', couponRoutes);
app.use('/api', billingRoutes);
app.use('/api', financialReportingRoutes);
app.use('/api', paymentMethodRoutes);
app.use('/api', vendorPayoutRoutes);
app.use('/api', enterpriseDashboardRoutes);
app.use('/api', enterpriseCrmRoutes);
app.use('/api', enterpriseHrRoutes);
app.use('/api', enterpriseSupportRoutes);
app.use('/api', enterpriseGlobalRoutes);
app.use('/api', marketplaceAnalyticsRoutes);
app.use('/api', marketplaceShippingRoutes);
app.use('/api', marketplaceOrderRoutes);
app.use('/api', marketplaceTransactionRoutes);
app.use('/api', marketplaceDisputeRoutes);
app.use('/api', authRoutes);
app.use('/api', aiRoutes);
app.use('/api', socialRoutes);
app.use('/api', mobileRoutes);
app.use('/api', mobileRoutesV1);
app.use('/api/v1', mobileApiGateway.createV1GatewayRouter(mobileRoutesV1.v1AliasRouter));
app.use('/api', adminRoutes);
app.use('/api', marketplaceCoreRoutes);
app.use('/api', trustRoutes);
app.use('/api', reviewRoutes);
app.use('/api', disputeRoutes);
app.use('/api', trustDashboardRoutes);
app.use('/api', storeRoutes);
app.use('/api', orderRoutes);
app.use('/api', revenueRoutes);
app.use('/api', localizationAdminRoutes);
app.use('/api', assistantRoutes);
app.use('/api', productionRoutes);
app.use('/api', verificationRoutes);
app.use('/api', verificationAdminRoutes);
app.use('/api', verificationDocumentRoutes);
app.use('/api', verificationNotificationRoutes);
app.use('/api', campaignRoutes);
app.use('/api', featuredAdsRoutes);
app.use('/api', subscriptionCouponRoutes);

// ===== Marketplace Moderation & Reporting =====
app.use('/api', marketplaceModeration);

// ===== Complete Advertisement Management System =====
app.use('/api', advertisementManager);

// ===== Production Advertisement Engine =====
app.use('/api', advertisementEngine);

// ===== Trust, Reputation & Business Verification Engine =====
app.use('/api', trustReputationEngine);

// ===== Monetization & Business Ecosystem Engine =====
app.use('/api', monetizationEngine);

// ===== Business & Enterprise Platform =====
app.use('/api', businessPlatform);

// ===== Search & Discovery Platform =====
app.use('/api', searchDiscoveryPlatform);

// ===== Analytics Intelligence Platform =====
app.use('/api', analyticsIntelligencePlatform);

// ===== Notification & Communication Platform =====
app.use('/api', notificationPlatform);

// ===== AI Recommendation & Intelligence Platform =====
app.use('/api', aiIntelligencePlatform);

// ===== Payment Gateway & Financial Platform =====
app.use('/api', paymentFinancialPlatform);

// ===== Security Hardening & Platform Protection =====
app.use('/api', securityPlatform);

// ===== Performance, Scalability & Infrastructure Platform =====
app.use('/api', performancePlatform);

// ===== World-Class UI/UX Platform =====
app.use('/api', uiuxPlatform);

// ===== Mobile API & Mobile Backend Platform =====
app.use('/api', mobileApiPlatform);

// ===== SEO & Growth Platform =====
app.use('/api', seoGrowthPlatform);

// ===== SEO Platform Phase 2 =====
app.use('/api', seoV2Platform);

// ===== DevOps & CI/CD Platform =====
app.use('/api', devopsPlatform);

// ===== Production Hardening Platform =====
app.use('/api', productionHardening);

// ===== Beta Launch Platform =====
app.use('/api', betaLaunchPlatform);

// ===== Reality Check Platform =====
app.use('/api', realityCheckPlatform);

// ===== Mock API Routes — development/staging only (Phase 16.4) =====
if (process.env.NODE_ENV !== 'production') {
    app.use('/api', mockApiRoutes);
}

// ===== Monitoring Center API =====
// (served by src/modules/monitoring/monitoring-routes.js — Phase 7.7)

// ===== Audit Logs API =====
// (served by src/modules/audit/audit-routes.js — Phase 7.6)

async function createNotification(userId, type, title, message, metadata = {}) {
    if (!userId) return;
    await pool.query(
        "INSERT INTO notifications (user_id, type, title, message, metadata) VALUES ($1, $2, $3, $4, $5)",
        [userId, type, title, message, JSON.stringify(metadata)]
    );
}

// ===== Messaging System API =====

// ===== Reference Data API =====
// These endpoints serve data from the reference tables created by reference_data.sql
// (countries, cities, age-groups, genders, ad-types, ad-objectives, languages
// are now served by src/modules/reference/reference-routes.js — Phase 7.1)

// ===== Translations / i18n API =====
// (served by src/modules/translations/translations-routes.js — Phase 7.2)

// ===== Advanced Search API =====
app.use(searchApi);

// ===== PWA & Mobile API =====
app.use(pwaApi);

// ===== Billing API =====
app.use(billingApi);

// ===== Intelligence API =====
app.use("/api/intelligence", intelligenceApi);

// ===== Subscription & Monetization API =====
// (getUserSubscription, getFreePlan shared helpers extracted to src/utils/subscription-helpers.js)

// Subscribe to a plan

// POST /api/cancel-subscription - Cancel current subscription (alias)

// POST /api/renew-subscription - Renew subscription

// Cancel current subscription

// Get user's payment history

// ===== Payment System API =====
const paymentService = require('./payment-service');

// POST /api/payments/create - Create a new payment

// POST /api/payments/verify - Verify a payment

// POST /api/payments/cancel - Cancel a payment

// POST /api/payments/refund - Refund a payment

// GET /api/admin/payments - Admin view all payments

// ===== Simplified Subscription API =====

// POST /api/subscribe - Subscribe to a plan

// GET /api/payments - Get current user's payment history

// ===== Featured Ads Logic =====
// (feature/unfeature + simple ads create extracted to src/modules/ads/ads-management-routes.js — Phase 8.19)

// GET /api/trust-score/:advertiserId - Get trust score for advertiser
app.get("/api/trust-score/:advertiserId", async (req, res) => {
    try {
        const advertiserId = req.params.advertiserId;
        const trustReputationService = require('./trust-reputation-service');
        const reputation = await trustReputationService.getAdvertiserReputation(advertiserId);
        if (!reputation) {
            return res.status(404).json({ message: "Advertiser not found" });
        }
        res.json(reputation);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ===== Target Audience API =====
// (served by src/modules/target-audience/target-audience-routes.js — Phase 7.9)

// ===== Favorites API =====
// (served by src/modules/favorites/favorites-routes.js — Phase 7.8)

// ===== Advertiser Dashboard API =====
// (served by src/modules/dashboard/dashboard-routes.js — Phase 8.6)
// (advertiser/ads/* extracted to src/modules/ads/ads-management-routes.js — Phase 8.19)

// ===== Enterprise Marketplace & E-Commerce System API =====

// ===== Enterprise Payment System API =====

// POST /api/payments/create - Create a payment (Stripe, PayPal, Apple Pay, Google Pay, Bank Card)

// POST /api/payments/refund - Refund a payment

// GET /api/wallet - Get user's wallet

// POST /api/wallet/deposit - Deposit funds to wallet

// POST /api/wallet/withdraw - Withdraw funds from wallet

// POST /api/wallet/transfer - Transfer funds between users

// POST /api/vendor/payout - Process vendor payout

// POST /api/revenue-share - Create revenue share

// POST /api/recurring-billing - Create recurring billing

// POST /api/invoices - Create an invoice

// GET /api/finance/analytics - Get financial analytics

// GET /api/transactions - Get transaction history

// GET /api/currencies - Get supported currencies

// GET /api/admin/finance - Admin financial dashboard

// GET /api/wallet/history - Get user's wallet transaction history

// GET /api/payment-methods - Get user's saved payment methods

// POST /api/payment-methods - Add a payment method

// DELETE /api/payment-methods/:id - Remove a payment method

// POST /api/payment-methods/:id/default - Set default payment method

// GET /api/recurring-billing - Get user's recurring billing

// POST /api/recurring-billing/:id/cancel - Cancel recurring billing

// POST /api/recurring-billing/process - Process due recurring billing (admin)

// GET /api/invoices/list - Get user's invoices

// POST /api/invoices/:id/pay - Pay an invoice

// GET /api/exchange-rates - Get currency exchange rates

// GET /api/providers - Get payment providers

// GET /api/vendor/payouts - Get user's vendor payouts

// ===== Enterprise ERP & Business Management System API =====

// POST /api/crm/customers

// GET /api/crm/customers

// POST /api/crm/leads

// GET /api/crm/leads

// POST /api/support/tickets

// GET /api/support/tickets

// POST /api/hr/employees

// GET /api/hr/employees

// POST /api/tasks

// GET /api/tasks

// ===== Enterprise Global Expansion System API =====

// GET /api/taxes

// GET /api/regions

// GET /api/admin/global

// GET /api/erp/dashboard

async function initializeDatabase() {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            full_name VARCHAR(255),
            email VARCHAR(255) UNIQUE NOT NULL,
            password VARCHAR(255) NOT NULL,
            role VARCHAR(20) DEFAULT 'user',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS advertisers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            company_name VARCHAR(255),
            email VARCHAR(255) UNIQUE,
            password VARCHAR(255),
            phone VARCHAR(50),
            website VARCHAR(255),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS ads (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            advertiser_id INT NOT NULL,
            product_name VARCHAR(255),
            title VARCHAR(255) NOT NULL,
            description TEXT,
            image_url TEXT,
            video_url TEXT,
            country VARCHAR(100),
            city VARCHAR(100),
            category VARCHAR(100),
            brand VARCHAR(255),
            brand_id INT REFERENCES brands(id),
            website_link TEXT,
            platform VARCHAR(50),
            platform_source VARCHAR(100),
            status VARCHAR(30) DEFAULT 'pending_review',
            views INT DEFAULT 0,
            clicks INT DEFAULT 0,
            favorites INT DEFAULT 0,
            shares INT DEFAULT 0,
            is_archived BOOLEAN DEFAULT false,
            is_draft BOOLEAN DEFAULT true,
            gender_target VARCHAR(20) DEFAULT 'all',
            language VARCHAR(50) DEFAULT 'arabic',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_ads_gender_target ON ads(gender_target)
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_ads_language ON ads(language)
    `);

    // Migrate existing databases - add columns if they don't exist
    try {
        const adsColumns = await pool.query("PRAGMA table_info(ads)");
        const hasGenderTarget = adsColumns.rows.some((col) => col.name === "gender_target");
        const hasLanguage = adsColumns.rows.some((col) => col.name === "language");
        
        if (!hasGenderTarget) {
            await pool.query("ALTER TABLE ads ADD COLUMN gender_target VARCHAR(20) DEFAULT 'all'");
        }
        if (!hasLanguage) {
            await pool.query("ALTER TABLE ads ADD COLUMN language VARCHAR(50) DEFAULT 'arabic'");
        }
    } catch (err) {
        console.error("Failed to migrate ads table columns:", err.message);
    }

    await pool.query(`
        CREATE TABLE IF NOT EXISTS import_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            source_type VARCHAR(20) NOT NULL,
            source_name VARCHAR(255),
            records_total INT DEFAULT 0,
            records_imported INT DEFAULT 0,
            duplicates_detected INT DEFAULT 0,
            status VARCHAR(20) DEFAULT 'success',
            message TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS search_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            query TEXT,
            user_id INT,
            results_count INT DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS trending_searches (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            keyword VARCHAR(255) NOT NULL UNIQUE,
            searches_count INT DEFAULT 0
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS market_reports (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title VARCHAR(255),
            report_type VARCHAR(100),
            report_data TEXT,
            generated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS market_trends (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            trend_name VARCHAR(255),
            category VARCHAR(100),
            score INT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS recently_viewed (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INT,
            ad_id INT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS favorites (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INT NOT NULL,
            ad_id INT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sender_id INT,
            receiver_id INT,
            conversation_id INT,
            message TEXT,
            attachment_type VARCHAR(20) DEFAULT 'none',
            attachment_url TEXT,
            attachment_name VARCHAR(255),
            is_read BOOLEAN DEFAULT FALSE,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS conversations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user1_id INT,
            user2_id INT,
            last_message_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(user1_id, user2_id)
        )
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_conversations_user1 ON conversations(user1_id)
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_conversations_user2 ON conversations(user2_id)
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS message_attachments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            message_id INT REFERENCES messages(id) ON DELETE CASCADE,
            attachment_type VARCHAR(20) NOT NULL,
            file_url TEXT NOT NULL,
            file_name VARCHAR(255) NOT NULL,
            file_size INT,
            mime_type VARCHAR(100),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_message_attachments_message ON message_attachments(message_id)
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id, created_at DESC)
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_messages_sender ON messages(sender_id)
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_messages_receiver ON messages(receiver_id)
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS notifications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INT NOT NULL,
            type VARCHAR(100) NOT NULL,
            title VARCHAR(255) NOT NULL,
            message TEXT NOT NULL,
            metadata TEXT,
            is_read BOOLEAN DEFAULT false,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
        ON notifications(user_id, is_read, created_at)
    `);

    // ===== System Logs Table =====
    await pool.query(`
        CREATE TABLE IF NOT EXISTS system_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            level VARCHAR(50),
            message TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);

    // ===== Backup Logs Table =====
    await pool.query(`
        CREATE TABLE IF NOT EXISTS backup_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            backup_name VARCHAR(255),
            status VARCHAR(50),
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);

    // ===== Analytics Events Table =====
    await pool.query(`
        CREATE TABLE IF NOT EXISTS analytics_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            event_type VARCHAR(100),
            target_type VARCHAR(100),
            target_id INTEGER,
            platform VARCHAR(50),
            city VARCHAR(100),
            country VARCHAR(100),
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`CREATE INDEX IF NOT EXISTS idx_analytics_events_user_id ON analytics_events(user_id)`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_analytics_events_event_type ON analytics_events(event_type)`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_analytics_events_target ON analytics_events(target_type, target_id)`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_analytics_events_platform ON analytics_events(platform)`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_analytics_events_created_at ON analytics_events(created_at)`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_analytics_events_country_city ON analytics_events(country, city)`);

    // ===== Trending Keywords Table =====
    await pool.query(`
        CREATE TABLE IF NOT EXISTS trending_keywords (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            keyword VARCHAR(255),
            search_count INTEGER DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`CREATE INDEX IF NOT EXISTS idx_trending_keywords_keyword ON trending_keywords(keyword)`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_trending_keywords_search_count ON trending_keywords(search_count DESC)`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_trending_keywords_created_at ON trending_keywords(created_at)`);

    // ===== Market Reports Table =====
    // Active schema (id, title, report_type, report_data, generated_at) is created earlier.
    // Legacy duplicate definition (report_name/file_url/created_at) removed to resolve schema conflict.
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_market_reports_type ON market_reports(report_type)`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_market_reports_generated_at ON market_reports(generated_at)`);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS subscriptions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INT NOT NULL REFERENCES users(id),
            plan_id INT NOT NULL REFERENCES subscription_plans(id),
            start_date DATETIME,
            end_date DATETIME,
            status VARCHAR(30),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS ad_versions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ad_id INT REFERENCES ads(id),
            title VARCHAR(255),
            description TEXT,
            image_url TEXT,
            video_url TEXT,
            version_number INT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_ad_versions_ad_id ON ad_versions(ad_id)
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS brands (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name VARCHAR(255) UNIQUE,
            logo_url TEXT,
            website_url TEXT,
            description TEXT,
            country VARCHAR(100),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    // Add brand_id column to ads table if it doesn't exist (migration for existing databases)
    try {
        const adsColumns = await pool.query("PRAGMA table_info(ads)");
        const hasBrandId = adsColumns.rows.some((col) => col.name === "brand_id");
        if (!hasBrandId) {
            await pool.query("ALTER TABLE ads ADD COLUMN brand_id INT REFERENCES brands(id)");
        }
    } catch (err) {
        console.error("Failed to add brand_id column:", err.message);
    }

    // Check if brand_followers table exists with old schema and migrate if needed
    try {
        const followersColumns = await pool.query("PRAGMA table_info(brand_followers)");
        const hasBrandId = followersColumns.rows.some((col) => col.name === "brand_id");
        const hasUserId = followersColumns.rows.some((col) => col.name === "user_id");
        if (followersColumns.rows.length > 0 && (!hasBrandId || !hasUserId)) {
            await pool.query("DROP TABLE IF EXISTS brand_followers");
        }
    } catch (err) {
        // Table doesn't exist yet, will be created below
    }

    await pool.query(`
        CREATE TABLE IF NOT EXISTS brand_followers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            brand_id INT REFERENCES brands(id),
            user_id INT REFERENCES users(id),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_brands_name ON brands(name)
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_brand_followers_brand_id ON brand_followers(brand_id)
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_brand_followers_user_id ON brand_followers(user_id)
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS products (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            brand_id INT REFERENCES brands(id),
            name VARCHAR(255),
            description TEXT,
            image_url TEXT,
            category VARCHAR(100),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_products_name ON products(name)
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_products_brand_id ON products(brand_id)
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_products_category ON products(category)
    `);

    // ===== Recommendation Engine tables =====

    await pool.query(`
        CREATE TABLE IF NOT EXISTS product_views (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            product_id INT NOT NULL REFERENCES products(id),
            user_id INT REFERENCES users(id),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_product_views_product_id ON product_views(product_id)
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_product_views_user_id ON product_views(user_id)
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_product_views_created_at ON product_views(created_at)
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS product_favorites (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            product_id INT NOT NULL REFERENCES products(id),
            user_id INT NOT NULL REFERENCES users(id),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_product_favorites_unique ON product_favorites(product_id, user_id)
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_product_favorites_product_id ON product_favorites(product_id)
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_product_favorites_user_id ON product_favorites(user_id)
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS ad_views (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ad_id INT NOT NULL REFERENCES ads(id),
            user_id INT REFERENCES users(id),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_ad_views_ad_id ON ad_views(ad_id)
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_ad_views_user_id ON ad_views(user_id)
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_ad_views_created_at ON ad_views(created_at)
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS recommendations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INT REFERENCES users(id),
            source_type VARCHAR(20),
            source_id INT,
            target_type VARCHAR(20),
            target_id INT,
            recommendation_type VARCHAR(30),
            score REAL DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_recommendations_user_id ON recommendations(user_id)
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_recommendations_source ON recommendations(source_type, source_id)
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_recommendations_target ON recommendations(target_type, target_id)
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_recommendations_type ON recommendations(recommendation_type)
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_recommendations_score ON recommendations(score DESC)
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS recommendation_feedback (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INT NOT NULL REFERENCES users(id),
            recommendation_id INT REFERENCES recommendations(id),
            target_type VARCHAR(20),
            target_id INT,
            action VARCHAR(20),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_recommendation_feedback_user_id ON recommendation_feedback(user_id)
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_recommendation_feedback_target ON recommendation_feedback(target_type, target_id)
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_recommendation_feedback_action ON recommendation_feedback(action)
    `);

    // ===== Morocco Cities =====

    await pool.query(`
        CREATE TABLE IF NOT EXISTS morocco_cities (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name_ar VARCHAR(100) NOT NULL,
            name_en VARCHAR(100) NOT NULL,
            region VARCHAR(100),
            latitude REAL,
            longitude REAL,
            population INT,
            is_major BOOLEAN DEFAULT false,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_morocco_cities_name_ar ON morocco_cities(name_ar)
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_morocco_cities_region ON morocco_cities(region)
    `);

    // ===== Categories =====

    await pool.query(`
        CREATE TABLE IF NOT EXISTS categories (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name_ar VARCHAR(100) NOT NULL,
            name_en VARCHAR(100) NOT NULL,
            icon VARCHAR(10),
            description TEXT,
            is_active BOOLEAN DEFAULT true,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_categories_name_ar ON categories(name_ar)
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_categories_name_en ON categories(name_en)
    `);

    // Seed categories if table is empty
    const categoriesCount = await pool.query("SELECT COUNT(*) AS count FROM categories");
    if (Number(categoriesCount.rows[0].count) === 0) {
        const categories = [
            ['إلكترونيات', 'Electronics', '📱', 'الهواتف، الحواسيب، الأجهزة المنزلية والإلكترونية', 1],
            ['سيارات', 'Vehicles', '🚗', 'السيارات، الدراجات النارية، والمركبات', 1],
            ['عقارات', 'Real Estate', '🏠', 'البيع والشراء والإيجار للعقارات', 1],
            ['أزياء', 'Fashion', '👗', 'الملابس، الأحذية، والحقائب', 1],
            ['تجميل', 'Beauty', '💄', 'مستحضرات التجميل والعناية الشخصية', 1],
            ['منزل وحديقة', 'Home & Garden', '🏡', 'الأثاث، الديكور، وأدوات المنزل والحديقة', 1],
            ['رياضة', 'Sports', '⚽', 'المعدات الرياضية واللياقة البدنية', 1],
            ['كتب', 'Books', '📚', 'الكتب والمطبوعات والقرطاسية', 1],
            ['خدمات', 'Services', '🛠️', 'الخدمات المهنية والمنزلية', 1],
            ['وظائف', 'Jobs', '💼', 'فرص العمل والتوظيف', 1],
            ['سياحة', 'Tourism', '✈️', 'السفر والفنادق والرحلات السياحية', 1],
            ['مطاعم', 'Restaurants', '🍽️', 'المطاعم والمقاهي والأطعمة', 1],
            ['تعليم', 'Education', '🎓', 'الدورات التدريبية والتعليم', 1],
            ['ألعاب', 'Gaming', '🎮', 'ألعاب الفيديو والترفيه', 1],
            ['حيوانات أليفة', 'Pets', '🐾', 'الحيوانات الأليفة ومستلزماتها', 1],
            ['زراعة', 'Agriculture', '🌾', 'المنتجات الزراعية والمعدات', 1],
            ['معدات صناعية', 'Industrial Equipment', '🏭', 'المعدات والآلات الصناعية', 1],
            ['صحة', 'Health', '💊', 'المنتجات والخدمات الصحية', 1],
            ['منتجات أطفال', 'Baby Products', '🍼', 'مستلزمات الأطفال والرضع', 1],
            ['مجوهرات', 'Jewelry', '💍', 'المجوهرات والساعات والإكسسوارات', 1]
        ];

        for (const category of categories) {
            await pool.query(
                `INSERT INTO categories (name_ar, name_en, icon, description, is_active)
                 VALUES ($1, $2, $3, $4, $5)`,
                category
            );
        }
        console.log(`Seeded ${categories.length} product categories`);
    }

    // ===== Countries =====

    await pool.query(`
        CREATE TABLE IF NOT EXISTS countries (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name_ar VARCHAR(100) NOT NULL,
            name_en VARCHAR(100) NOT NULL,
            iso_code VARCHAR(3) NOT NULL,
            phone_code VARCHAR(10),
            continent VARCHAR(50),
            flag_emoji VARCHAR(10),
            currency VARCHAR(50),
            is_active BOOLEAN DEFAULT true,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_countries_name_ar ON countries(name_ar)
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_countries_name_en ON countries(name_en)
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_countries_iso_code ON countries(iso_code)
    `);

    // Seed countries if table is empty
    const countriesCount = await pool.query("SELECT COUNT(*) AS count FROM countries");
    if (Number(countriesCount.rows[0].count) === 0) {
        const countries = [
            ['المغرب', 'Morocco', 'MA', '+212', 'Africa', '🇲🇦', 'MAD', 1],
            ['إسبانيا', 'Spain', 'ES', '+34', 'Europe', '🇪🇸', 'EUR', 1],
            ['فرنسا', 'France', 'FR', '+33', 'Europe', '🇫🇷', 'EUR', 1],
            ['بلجيكا', 'Belgium', 'BE', '+32', 'Europe', '🇧🇪', 'EUR', 1],
            ['هولندا', 'Netherlands', 'NL', '+31', 'Europe', '🇳🇱', 'EUR', 1],
            ['ألمانيا', 'Germany', 'DE', '+49', 'Europe', '🇩🇪', 'EUR', 1],
            ['إيطاليا', 'Italy', 'IT', '+39', 'Europe', '🇮🇹', 'EUR', 1],
            ['المملكة المتحدة', 'United Kingdom', 'GB', '+44', 'Europe', '🇬🇧', 'GBP', 1],
            ['الولايات المتحدة', 'United States', 'US', '+1', 'North America', '🇺🇸', 'USD', 1],
            ['كندا', 'Canada', 'CA', '+1', 'North America', '🇨🇦', 'CAD', 1],
            ['السعودية', 'Saudi Arabia', 'SA', '+966', 'Asia', '🇸🇦', 'SAR', 1],
            ['الإمارات', 'United Arab Emirates', 'AE', '+971', 'Asia', '🇦🇪', 'AED', 1],
            ['قطر', 'Qatar', 'QA', '+974', 'Asia', '🇶🇦', 'QAR', 1],
            ['الكويت', 'Kuwait', 'KW', '+965', 'Asia', '🇰🇼', 'KWD', 1],
            ['البحرين', 'Bahrain', 'BH', '+973', 'Asia', '🇧🇭', 'BHD', 1],
            ['عمان', 'Oman', 'OM', '+968', 'Asia', '🇴🇲', 'OMR', 1],
            ['الجزائر', 'Algeria', 'DZ', '+213', 'Africa', '🇩🇿', 'DZD', 1],
            ['تونس', 'Tunisia', 'TN', '+216', 'Africa', '🇹🇳', 'TND', 1],
            ['مصر', 'Egypt', 'EG', '+20', 'Africa', '🇪🇬', 'EGP', 1],
            ['تركيا', 'Turkey', 'TR', '+90', 'Asia', '🇹🇷', 'TRY', 1]
        ];

        for (const country of countries) {
            await pool.query(
                `INSERT INTO countries (name_ar, name_en, iso_code, phone_code, continent, flag_emoji, currency, is_active)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
                country
            );
        }
        console.log(`Seeded ${countries.length} countries`);
    }

    // Seed Morocco cities if table is empty
    const citiesCount = await pool.query("SELECT COUNT(*) AS count FROM morocco_cities");
    if (Number(citiesCount.rows[0].count) === 0) {
        const moroccoCities = [
            ['الدار البيضاء', 'Casablanca', 'Casablanca-Settat', 33.5731, -7.5898, 3359818, 1],
            ['الرباط', 'Rabat', 'Rabat-Salé-Kénitra', 34.0209, -6.8416, 577827, 1],
            ['سلا', 'Salé', 'Rabat-Salé-Kénitra', 34.0531, -6.7967, 890403, 1],
            ['طنجة', 'Tangier', 'Tanger-Tétouan-Al Hoceima', 35.7595, -5.8340, 947952, 1],
            ['فاس', 'Fez', 'Fès-Meknès', 34.0181, -5.0078, 1112072, 1],
            ['مراكش', 'Marrakech', 'Marrakech-Safi', 31.6295, -7.9811, 928850, 1],
            ['أكادير', 'Agadir', 'Souss-Massa', 30.4278, -9.5981, 421844, 1],
            ['وجدة', 'Oujda', 'Oriental', 34.6814, -1.9086, 494252, 1],
            ['الناظور', 'Nador', 'Oriental', 35.1680, -2.9333, 320717, 0],
            ['تطوان', 'Tetouan', 'Tanger-Tétouan-Al Hoceima', 35.5788, -5.3684, 380566, 0],
            ['الحسيمة', 'Al Hoceima', 'Tanger-Tétouan-Al Hoceima', 35.2489, -3.9326, 55878, 0],
            ['مكناس', 'Meknes', 'Fès-Meknès', 33.8935, -5.5473, 632079, 1],
            ['القنيطرة', 'Kenitra', 'Rabat-Salé-Kénitra', 34.2610, -6.5800, 431282, 0],
            ['الجديدة', 'El Jadida', 'Casablanca-Settat', 33.2316, -8.5007, 194595, 0],
            ['آسفي', 'Safi', 'Marrakech-Safi', 32.2984, -9.2392, 282143, 0],
            ['بني ملال', 'Beni Mellal', 'Béni Mellal-Khénifra', 32.3373, -6.3498, 192876, 0],
            ['خريبكة', 'Khouribga', 'Béni Mellal-Khénifra', 32.9053, -6.9067, 196070, 0],
            ['الراشيدية', 'Errachidia', 'Drâa-Tafilalet', 31.9319, -4.4239, 96874, 0],
            ['العيون', 'Laayoune', 'Laâyoune-Sakia El Hamra', 27.1253, -13.1625, 217732, 0],
            ['الداخلة', 'Dakhla', 'Dakhla-Oued Ed-Dahab', 23.6848, -15.9580, 106277, 0],
            ['كلميم', 'Guelmim', 'Guelmim-Oued Noun', 28.9870, -10.0574, 117749, 0],
            ['تازة', 'Taza', 'Fès-Meknès', 34.2150, -4.0061, 148327, 0],
            ['بركان', 'Berkane', 'Oriental', 34.9200, -2.3200, 109812, 0],
            ['تاوريرت', 'Taourirt', 'Oriental', 34.4167, -2.9667, 94948, 0],
            ['ورزازات', 'Ouarzazate', 'Drâa-Tafilalet', 30.9189, -6.8934, 71137, 0],
            ['تارودانت', 'Taroudant', 'Souss-Massa', 30.4700, -8.8770, 81748, 0],
            ['سطات', 'Settat', 'Casablanca-Settat', 33.0010, -7.6167, 142250, 0],
            ['المحمدية', 'Mohammedia', 'Casablanca-Settat', 33.6833, -7.3833, 188619, 0],
            ['العرائش', 'Larache', 'Tanger-Tétouan-Al Hoceima', 35.1932, -6.1571, 125558, 0],
            ['القصر الكبير', 'Ksar El Kebir', 'Tanger-Tétouan-Al Hoceima', 35.0133, -5.9333, 129737, 0]
        ];

        for (const city of moroccoCities) {
            await pool.query(
                `INSERT INTO morocco_cities (name_ar, name_en, region, latitude, longitude, population, is_major)
                 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
                city
            );
        }
        console.log(`Seeded ${moroccoCities.length} Morocco cities`);
    }

    // ===== Social Platforms =====

    await pool.query(`
        CREATE TABLE IF NOT EXISTS social_platforms (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name VARCHAR(50) UNIQUE NOT NULL,
            display_name_ar VARCHAR(100) NOT NULL,
            display_name_en VARCHAR(100) NOT NULL,
            logo_url TEXT,
            color_hex VARCHAR(7) NOT NULL,
            icon_emoji VARCHAR(10),
            category VARCHAR(50),
            is_active BOOLEAN DEFAULT true,
            sort_order INTEGER DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_social_platforms_active ON social_platforms(is_active, sort_order)
    `);

    // Seed social platforms if table is empty
    const platformsCount = await pool.query("SELECT COUNT(*) AS count FROM social_platforms");
    if (Number(platformsCount.rows[0].count) === 0) {
        const platforms = [
            ['facebook', 'فيسبوك', 'Facebook', '#1877F2', '📘', 'social', 1, 1],
            ['instagram', 'إنستغرام', 'Instagram', '#E4405F', '📷', 'social', 1, 2],
            ['tiktok', 'تيك توك', 'TikTok', '#000000', '🎵', 'social', 1, 3],
            ['youtube', 'يوتيوب', 'YouTube', '#FF0000', '🎬', 'video', 1, 4],
            ['snapchat', 'سناب شات', 'Snapchat', '#FFFC00', '👻', 'social', 1, 5],
            ['pinterest', 'بينترست', 'Pinterest', '#BD081C', '📌', 'social', 1, 6],
            ['linkedin', 'لينكد إن', 'LinkedIn', '#0A66C2', '💼', 'professional', 1, 7],
            ['x', 'إكس (تويتر)', 'X (Twitter)', '#000000', '✖️', 'social', 1, 8],
            ['telegram', 'تيليجرام', 'Telegram', '#0088CC', '✈️', 'messaging', 1, 9],
            ['whatsapp', 'واتساب', 'WhatsApp', '#25D366', '💬', 'messaging', 1, 10]
        ];

        for (const platform of platforms) {
            await pool.query(
                `INSERT INTO social_platforms (name, display_name_ar, display_name_en, color_hex, icon_emoji, category, is_active, sort_order)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
                platform
            );
        }
        console.log(`Seeded ${platforms.length} social platforms`);
    }

    // ===== Advertisement Languages =====

    await pool.query(`
        CREATE TABLE IF NOT EXISTS ad_languages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name VARCHAR(50) UNIQUE NOT NULL,
            display_name_ar VARCHAR(100) NOT NULL,
            display_name_en VARCHAR(100) NOT NULL,
            display_name_native VARCHAR(100) NOT NULL,
            icon_emoji VARCHAR(10),
            is_active BOOLEAN DEFAULT true,
            sort_order INTEGER DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_ad_languages_active ON ad_languages(is_active, sort_order)
    `);

    // Seed advertisement languages if table is empty
    const languagesCount = await pool.query("SELECT COUNT(*) AS count FROM ad_languages");
    if (Number(languagesCount.rows[0].count) === 0) {
        const languages = [
            ['arabic', 'العربية', 'Arabic', 'العربية', '🇸🇦', 1, 1],
            ['french', 'الفرنسية', 'French', 'Français', '🇫🇷', 1, 2],
            ['english', 'الإنجليزية', 'English', 'English', '🇬🇧', 1, 3],
            ['spanish', 'الإسبانية', 'Spanish', 'Español', '🇪🇸', 1, 4],
            ['tamazight', 'الأمازيغية', 'Tamazight', 'ⵜⴰⵎⴰⵣⵉⵖⵜ', '🇲🇦', 1, 5]
        ];

        for (const language of languages) {
            await pool.query(
                `INSERT INTO ad_languages (name, display_name_ar, display_name_en, display_name_native, icon_emoji, is_active, sort_order)
                 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
                language
            );
        }
        console.log(`Seeded ${languages.length} advertisement languages`);
    }
}

// ===== Campaign Schema Compatibility Validation (Phase 8.9) =====
// Verifies the `campaigns` table schema and the `daily_budget` column.
// Logs a warning if `daily_budget` is missing (advertising-network-service
// requires it) but does NOT fail startup, per the safe-refactor policy.
async function validateCampaignSchema() {
    try {
        const cols = await pool.query("PRAGMA table_info(campaigns)");
        const names = cols.rows.map((c) => c.name);
        const required = ["advertiser_id", "budget", "daily_budget", "spent", "status", "ad_id", "cpc", "cpm", "impressions", "clicks", "start_date", "end_date"];
        const missing = required.filter((col) => !names.includes(col));

        console.log("[Campaign Schema Validation] campaigns table columns:", names.join(", "));
        if (missing.length > 0) {
            console.warn("[Campaign Schema Validation] WARNING: MISSING columns: " + missing.join(", "));
        } else {
            console.log("[Campaign Schema Validation] All campaign columns present. Schema aligned.");
        }
    } catch (err) {
        console.warn("[Campaign Schema Validation] campaigns table not yet available at startup:", err.message);
    }

    try {
        const { reconcilePaymentSchema } = require('./src/payments/payment-schema-reconcile');
        const result = reconcilePaymentSchema();
        if (result.added.length > 0) {
            console.log('[Payment Schema] Reconciled columns:', result.added.join(', '));
        }
    } catch (err) {
        console.warn('[Payment Schema] Reconciliation skipped:', err.message);
    }

    try {
        const { applyPhaseCIndexes } = require('./src/performance/phase-c-indexes');
        const idx = applyPhaseCIndexes();
        if (idx.added.length > 0) {
            console.log('[Performance] Phase C indexes:', idx.added.join(', '));
        }
    } catch (err) {
        console.warn('[Performance] Phase C index apply skipped:', err.message);
    }
}

initializeDatabase()
    .then(() => validateCampaignSchema())
    .catch((err) => {
        console.error("Database initialization error:", err);
    });

const chatSocket = require('./src/chat/chat-socket');

chatSocket.registerChatSocket(io);

app.use(errorHandler);

// ===== Discovery Bootstrap (Phase 17.1A) =====
// Ensure discovery schema exists and materialize marketplace data into the
// ad_index read-model. Fails loudly (no silent failures) per startup validation.
try {
    const { apply: applyDiscoverySchema } = require('./apply-discovery-schema');
    applyDiscoverySchema();
    const { createSqliteAdapter } = require('./src/discovery/sqlite-adapter');
    const { AdIndexService } = require('./src/discovery/ad-index-service');
    const discoveryIndex = new AdIndexService(createSqliteAdapter(db));
    const syncResult = discoveryIndex.syncFromMarketplace();
    console.log('[Discovery Bootstrap] index materialized:', JSON.stringify(syncResult));
} catch (err) {
    console.error('[Discovery Bootstrap] FATAL: discovery startup failed:', err.message);
    process.exit(1);
}

const PORT = parseInt(process.env.PORT || '3000', 10);
server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on port ${PORT}`);
});

// ===== Graceful Shutdown (SIGTERM / SIGINT) =====
let shuttingDown = false;

function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\n[Shutdown] Received ${signal}, shutting down gracefully...`);

    // Stop accepting new connections
    server.close(() => {
        console.log("[Shutdown] HTTP server closed.");
        // Close Socket.IO
        if (io) {
            io.close(() => {
                console.log("[Shutdown] Socket.IO closed.");
            });
        }
        // Close database pool
        if (pool && typeof pool.end === 'function') {
            pool.end(() => {
                console.log("[Shutdown] Database pool closed.");
                process.exit(0);
            });
        } else {
            process.exit(0);
        }
    });

    // Force exit after timeout (e.g., 10s) to avoid hanging
    setTimeout(() => {
        console.error("[Shutdown] Forced exit after timeout.");
        process.exit(1);
    }, 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
