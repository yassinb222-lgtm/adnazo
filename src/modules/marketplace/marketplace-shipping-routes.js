/* Marketplace Shipping Module */
const { Router } = require("express");
const { auth } = require("../../middleware/legacy-auth");
const marketplaceService = require("../../../marketplace-service");

const router = Router();

router.get("/marketplace/shipping-methods", (req, res) => {
  try { res.json(marketplaceService.getShippingMethods()); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

router.post("/marketplace/addresses", auth, (req, res) => {
  try {
    const { full_name, phone, country, city, address, postal_code } = req.body;
    if (!full_name || !city) return res.status(400).json({ message: "full_name and city are required" });
    res.status(201).json(marketplaceService.addAddress(req.user.id, full_name, phone, country, city, address, postal_code));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get("/marketplace/addresses", auth, (req, res) => {
  try { res.json(marketplaceService.getAddresses(req.user.id)); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;