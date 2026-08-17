/** @jest-environment node */

jest.mock('../../src/api/client', () => ({
  apiGet: jest.fn(),
  apiPost: jest.fn(),
  apiPatch: jest.fn(),
  apiDelete: jest.fn()
}));

import { apiGet, apiPost, apiPatch, apiDelete } from '../../src/api/client';
import { createTicket, listTickets, replyToTicket } from '../../src/api/support';
import { listNotifications, markNotificationsRead } from '../../src/api/notifications';
import { createSavedSearch, listSavedSearches, deleteSavedSearch } from '../../src/api/saved-searches';
import { listRecentlyViewed, deleteRecentlyViewedAd, clearRecentlyViewed } from '../../src/api/recently-viewed';
import { listFollowing, followAdvertiser, unfollowAdvertiser } from '../../src/api/follow';
import { createCollection, listCollections, getCollection, addAdToCollection } from '../../src/api/collections';
import { addToComparison, getComparison, removeFromComparison, clearComparison } from '../../src/api/comparison';
import { createAlert, listAlerts, setAlertEnabled, deleteAlert } from '../../src/api/alerts';
import { createCoupon, listCoupons, validateCoupon } from '../../src/api/coupons';
import { getStorefront, getStorefrontAds } from '../../src/api/storefront';
import { listReviews, createReview } from '../../src/api/reviews';
import { requestVerification, getVerificationStatus } from '../../src/api/verification';
import { getDashboardOverview, getDashboardAds, getAdStats } from '../../src/api/dashboard';
import { getPreferences, updatePreferences } from '../../src/api/preferences';

describe('phase 8 mobile apis', () => {
  beforeEach(() => jest.clearAllMocks());

  test('support tickets', async () => {
    (apiPost as jest.Mock).mockResolvedValue({ id: 1 });
    (apiGet as jest.Mock).mockResolvedValue({ items: [{ id: 1 }] });
    await createTicket('Help', 'Hi');
    await listTickets();
    await replyToTicket(1, 'thanks');
    expect(apiPost).toHaveBeenCalledWith('/api/support/tickets', expect.any(Object));
    expect(apiGet).toHaveBeenCalledWith('/api/support/tickets');
    expect(apiPost).toHaveBeenCalledWith('/api/support/tickets/1/reply', { message: 'thanks' });
  });

  test('notifications inbox', async () => {
    (apiGet as jest.Mock).mockResolvedValue({ items: [] });
    (apiPatch as jest.Mock).mockResolvedValue({});
    await listNotifications();
    await markNotificationsRead();
    expect(apiGet).toHaveBeenCalledWith('/api/notifications');
    expect(apiPatch).toHaveBeenCalledWith('/api/notifications/read', {});
  });

  test('saved searches', async () => {
    (apiPost as jest.Mock).mockResolvedValue({ id: 1 });
    (apiGet as jest.Mock).mockResolvedValue([]);
    (apiDelete as jest.Mock).mockResolvedValue({});
    await createSavedSearch('Cars', 'cars');
    await listSavedSearches();
    await deleteSavedSearch(1);
    expect(apiPost).toHaveBeenCalledWith('/api/saved-searches', expect.any(Object));
    expect(apiGet).toHaveBeenCalledWith('/api/saved-searches');
    expect(apiDelete).toHaveBeenCalledWith('/api/saved-searches/1');
  });

  test('recently viewed', async () => {
    (apiGet as jest.Mock).mockResolvedValue({ items: [] });
    (apiDelete as jest.Mock).mockResolvedValue({});
    await listRecentlyViewed();
    await deleteRecentlyViewedAd(9);
    await clearRecentlyViewed();
    expect(apiGet).toHaveBeenCalledWith('/api/recently-viewed');
    expect(apiDelete).toHaveBeenCalledWith('/api/recently-viewed/9');
    expect(apiDelete).toHaveBeenCalledWith('/api/recently-viewed');
  });

  test('following', async () => {
    (apiGet as jest.Mock).mockResolvedValue({ items: [] });
    (apiPost as jest.Mock).mockResolvedValue({});
    (apiDelete as jest.Mock).mockResolvedValue({});
    await listFollowing();
    await followAdvertiser(3);
    await unfollowAdvertiser(3);
    expect(apiGet).toHaveBeenCalledWith('/api/following');
    expect(apiPost).toHaveBeenCalledWith('/api/advertisers/3/follow', {});
    expect(apiDelete).toHaveBeenCalledWith('/api/advertisers/3/follow');
  });

  test('collections', async () => {
    (apiPost as jest.Mock).mockResolvedValue({ id: 1 });
    (apiGet as jest.Mock).mockResolvedValue({ items: [], ads: [] });
    await createCollection('Cars');
    await listCollections();
    await getCollection(1);
    await addAdToCollection(1, 5);
    expect(apiPost).toHaveBeenCalledWith('/api/collections', { name: 'Cars' });
    expect(apiGet).toHaveBeenCalledWith('/api/collections');
    expect(apiGet).toHaveBeenCalledWith('/api/collections/1');
    expect(apiPost).toHaveBeenCalledWith('/api/collections/1/ads', { ad_id: 5 });
  });

  test('comparison', async () => {
    (apiPost as jest.Mock).mockResolvedValue({});
    (apiGet as jest.Mock).mockResolvedValue({ items: [] });
    (apiDelete as jest.Mock).mockResolvedValue({});
    await addToComparison(2);
    await getComparison();
    await removeFromComparison(2);
    await clearComparison();
    expect(apiPost).toHaveBeenCalledWith('/api/comparison', { ad_id: 2 });
    expect(apiGet).toHaveBeenCalledWith('/api/comparison');
    expect(apiDelete).toHaveBeenCalledWith('/api/comparison/2');
    expect(apiDelete).toHaveBeenCalledWith('/api/comparison');
  });

  test('alerts coupons storefront reviews verification dashboard preferences', async () => {
    (apiGet as jest.Mock).mockResolvedValue({ items: [], advertiser: { id: 1 } });
    (apiPost as jest.Mock).mockResolvedValue({ valid: true });
    (apiPatch as jest.Mock).mockResolvedValue({});
    (apiDelete as jest.Mock).mockResolvedValue({});
    await listAlerts();
    await createAlert(1, 'Cars');
    await setAlertEnabled(1, false);
    await deleteAlert(1);
    await listCoupons();
    await createCoupon({ code: 'SAVE', discount_type: 'percentage', discount_value: 10 });
    await validateCoupon('SAVE');
    await getStorefront(7);
    await getStorefrontAds(7);
    await listReviews(7);
    await createReview(7, 5, 'great');
    await requestVerification('email');
    await getVerificationStatus();
    await getDashboardOverview();
    await getDashboardAds();
    await getAdStats(4);
    await getPreferences();
    await updatePreferences({ theme: 'dark' });
    expect(apiGet).toHaveBeenCalledWith('/api/storefront/7');
    expect(apiGet).toHaveBeenCalledWith('/api/user/preferences');
    expect(apiPatch).toHaveBeenCalledWith('/api/user/preferences', { theme: 'dark' });
    expect(apiGet).toHaveBeenCalledWith('/api/ads/4/stats');
  });
});
