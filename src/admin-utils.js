function isAdminRole(role) {
  return typeof role === 'string' && role.toLowerCase() === 'admin';
}

function buildAdminDashboardPayload({ users = [], advertisers = [], ads = [], messages = [] }) {
  const totalViews = ads.reduce((sum, ad) => sum + Number(ad.views || 0), 0);

  return {
    stats: {
      totalUsers: users.length,
      totalAdvertisers: advertisers.length,
      totalAdvertisements: ads.length,
      totalViews,
      totalMessages: messages.length
    }
  };
}

module.exports = {
  isAdminRole,
  buildAdminDashboardPayload
};
