/* Marketplace Transactions Module */
const { Router } = require("express");
const { auth } = require("../../middleware/legacy-auth");
const marketplaceService = require("../../../marketplace-service");

const router = Router();

router.post("/refunds", auth, (req, res) => {
  try {
    const { order_id, reason } = req.body;
    if (!order_id) return res.status(400).json({ message: "order_id is required" });
    res.status(201).json(marketplaceService.createRefund(order_id, req.user.id, reason));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;