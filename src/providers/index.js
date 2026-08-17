/**
 * Ad Provider Registry — Adnazo Discovery Platform (Phase 5)
 */
const { AdProviderManager } = require('./ad-provider');
const { MetaProvider } = require('./meta-provider');
const { GoogleProvider } = require('./google-provider');
const { TikTokProvider, LinkedInProvider, SnapchatProvider } = require('./future-providers');
const { ImportPipeline } = require('./import-pipeline');

function buildAdProviderManager(options = {}) {
  const manager = new AdProviderManager();

  manager.registerProvider(new MetaProvider(options.meta || {}));
  manager.registerProvider(new GoogleProvider(options.google || {}));

  // Future-ready — registered but disabled via source-compliance ENABLED_SOURCE_KEYS
  manager.registerProvider(new TikTokProvider());
  manager.registerProvider(new LinkedInProvider());
  manager.registerProvider(new SnapchatProvider());

  return manager;
}

async function syncProvider(sourceKey, options = {}) {
  const manager = buildAdProviderManager(options);
  const provider = manager.get(sourceKey);
  if (!provider) return { status: 'unknown_provider', source_key: sourceKey };

  const pipeline = new ImportPipeline(options.pipeline || {});
  return pipeline.syncProvider(provider);
}

module.exports = {
  buildAdProviderManager,
  syncProvider,
  ImportPipeline,
  MetaProvider,
  GoogleProvider,
  TikTokProvider,
  LinkedInProvider,
  SnapchatProvider,
};
