/* Enterprise Dashboard Module — dashboard, statistics, summaries */
const { Router } = require("express");
const { db } = require("../../../db");
const { auth, requireCurrentAdmin } = require("../../middleware/legacy-auth");
const { getEnterpriseDashboard, getEnterpriseCounts } = require("./enterprise-helpers");

const router = Router();

// GET /api/erp/dashboard — Enterprise dashboard (admin)
router.get("/erp/dashboard", auth, requireCurrentAdmin, (req, res) => {
  try {
    res.json(getEnterpriseDashboard());
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/enterprise/dashboard — Enterprise dashboard summary (admin)
router.get("/enterprise/dashboard", auth, requireCurrentAdmin, (req, res) => {
  try {
    res.json(getEnterpriseCounts());
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;