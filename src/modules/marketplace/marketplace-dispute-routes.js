/* Marketplace Disputes Module */
const { Router } = require("express");
const { auth } = require("../../middleware/legacy-auth");
const marketplaceService = require("../../../marketplace-service");

const router = Router();

router.post("/marketplace/returns", auth, (req, res) => {
  try {
    const { order_id, product_id, quantity, reason } = req.body;
    if (!order_id || !product_id) return res.status(400).json({ message: "order_id and product_id are required" });
    res.status(201).json(marketplaceService.createReturn(order_id, req.user.id, product_id, quantity, reason));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;