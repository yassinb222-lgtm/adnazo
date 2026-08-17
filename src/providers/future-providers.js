/**
 * Future-ready providers — Adnazo Discovery Platform (Phase 5)
 *
 * Architecture stubs for upcoming official integrations.
 * Disabled until credentials and legal review complete.
 */
const { AdProvider } = require('./ad-provider');

function createFutureProvider(sourceKey, displayName) {
  return class FutureProvider extends AdProvider {
    constructor(options = {}) {
      super(sourceKey, options);
      this.displayName = displayName;
    }

    async authenticate() {
      return {
        authenticated: false,
        connected: false,
        reason: `${this.displayName} integration pending official API credentials`,
        future_ready: true,
      };
    }

    async connect() {
      return this.authenticate();
    }

    async fetchAds() {
      return [];
    }

    healthCheck() {
      return {
        ...super.healthCheck(),
        future_ready: true,
        enabled: false,
        message: 'Registered for future official integration — not active',
      };
    }
  };
}

const TikTokProvider = createFutureProvider('tiktok', 'TikTok Ads Library');
const LinkedInProvider = createFutureProvider('linkedin', 'LinkedIn Ads Library');
const SnapchatProvider = createFutureProvider('snapchat', 'Snapchat Ads Library');

module.exports = {
  TikTokProvider,
  LinkedInProvider,
  SnapchatProvider,
  createFutureProvider,
};
