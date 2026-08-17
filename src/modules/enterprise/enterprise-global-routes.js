/* Enterprise Global Expansion Module — countries, cities, currencies, tax */
const { Router } = require("express");
const { db } = require("../../../db");
const { auth, requireCurrentAdmin } = require("../../middleware/legacy-auth");
const globalExpansionService = require("../../../global-expansion-service");

const router = Router();

// GET /api/taxes — Get taxes
router.get("/taxes", (req, res) => {
  try { res.json(globalExpansionService.getTaxes()); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/regions — Get regions
router.get("/regions", (req, res) => {
  try { res.json(globalExpansionService.getRegions()); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/admin/global — Admin global dashboard
router.get("/admin/global", auth, requireCurrentAdmin, (req, res) => {
  try {
    const countries = db.prepare("SELECT COUNT(*) total FROM countries").get();
    const cities = db.prepare("SELECT COUNT(*) total FROM cities").get();
    const currencies = db.prepare("SELECT COUNT(*) total FROM currencies").get();
    res.json({ countries, cities, currencies });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;