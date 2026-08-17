/* Marketplace Analytics Module */
const { Router } = require("express");
const { auth, requireRole } = require("../../middleware/legacy-auth");
const marketplaceService = require("../../../marketplace-service");
const { getMarketplaceAnalytics } = require("./marketplace-helpers");

const router = Router();

router.get("/admin/marketplace", auth, requireRole("admin"), (req, res) => {
  try { res.json(marketplaceService.getAdminMarketplace()); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

router.get("/marketplace/vendor/analytics", auth, (req, res) => {
  try { res.json(marketplaceService.getVendorAnalytics(req.user.id)); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

router.get("/marketplace/analytics", auth, requireRole("admin"), (req, res) => {
  try { res.json(getMarketplaceAnalytics()); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;