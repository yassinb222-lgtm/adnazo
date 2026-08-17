/**
 * Central Branding Configuration (Phase 14.11)
 *
 * All user-facing brand strings must read from this module.
 * Override via environment: APP_NAME, COMPANY_NAME, APP_URL, APP_SLOGAN
 */
const branding = {
    appName: process.env.APP_NAME || 'Adnazo',
    companyName: process.env.COMPANY_NAME || 'Adnazo',
    slogan: process.env.APP_SLOGAN || 'Discover. Connect. Trade.',
    siteUrl: process.env.APP_URL || 'https://adnazo.com',
    supportEmail: process.env.SUPPORT_EMAIL || 'support@adnazo.com',
    noreplyEmail: process.env.NOREPLY_EMAIL || 'noreply@adnazo.com',
    twitterHandle: process.env.TWITTER_HANDLE || '@adnazo',
    serviceSlug: process.env.SERVICE_SLUG || 'adnazo',
    mobileApiLabel: process.env.MOBILE_API_LABEL || 'adnazo-mobile',
    /** @deprecated Legacy name — backward compatibility reference only */
    legacyAppName: 'AdsMarket',

    getEmailFrom() {
        const address = process.env.SMTP_FROM_ADDRESS || process.env.SMTP_USER || this.noreplyEmail;
        return `"${this.appName}" <${address}>`;
    },

    getWelcomeEmailSubject() {
        return `Welcome to ${this.appName}!`;
    },

    getVerificationSmsMessage(code) {
        return `Your ${this.appName} verification code is: ${code}`;
    },

    getPasswordResetSmsMessage(resetCode) {
        return `Your ${this.appName} password reset code is: ${resetCode}`;
    },

    getDefaultNotificationTitle() {
        return this.appName;
    },

    getPaymentDescription(fallback = 'payment') {
        return `${this.appName} ${fallback}`;
    },

    getSubscriptionName(fallback = 'Subscription') {
        return `${this.appName} ${fallback}`;
    },

    getSeoSiteName() {
        return this.appName;
    },

    getOrganizationSchema() {
        return {
            '@context': 'https://schema.org',
            '@type': 'Organization',
            name: this.companyName,
            url: this.siteUrl,
            logo: `${this.siteUrl}/logo.png`,
            slogan: this.slogan
        };
    }
};

module.exports = branding;
module.exports.default = branding;
