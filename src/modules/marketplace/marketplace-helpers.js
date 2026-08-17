/* Marketplace Helpers — shared marketplace utilities */
const { db } = require("../../../db");

// Get marketplace analytics
function getMarketplaceAnalytics() {
  return {
    orders: db.prepare("SELECT COUNT(*) total FROM orders").get().total || 0,
    products: db.prepare("SELECT COUNT(*) total FROM products").get().total || 0,
    vendors: db.prepare("SELECT COUNT(*) total FROM vendor_stores").get().total || 0,
    revenue: db.prepare("SELECT COALESCE(SUM(total_amount),0) total FROM orders WHERE status='completed'").get().total || 0
  };
}

module.exports = { getMarketplaceAnalytics };