/* Marketplace Orders Module */
const { Router } = require("express");
const { auth } = require("../../middleware/legacy-auth");
const marketplaceService = require("../../../marketplace-service");

const router = Router();

router.post("/orders", auth, (req, res) => {
  try {
    marketplaceService.assertNoClientCompletion(req.body || {});
    const { address_id, provider, currency } = req.body || {};
    const result = marketplaceService.initiateMarketplaceOrder(req.user.id, address_id, {
      provider: provider || 'stripe',
      currency: currency || 'MAD'
    });
    res.status(201).json(result);
  } catch (err) {
    if (err.message.includes('Client cannot')) {
      return res.status(400).json({ error: err.message });
    }
    res.status(400).json({ error: err.message });
  }
});

router.post("/orders/:id/pay/verify", auth, async (req, res) => {
  try {
    marketplaceService.assertNoClientCompletion(req.body || {});
    const result = await marketplaceService.confirmMarketplaceOrderPayment(
      parseInt(req.params.id, 10),
      req.user.id
    );
    res.json(result);
  } catch (err) {
    const code = err.message === 'Forbidden' ? 403 : err.message === 'Order not found' ? 404 : 400;
    res.status(code).json({ error: err.message });
  }
});

router.get("/orders", auth, (req, res) => {
  try {
    const userId = req.user.role === 'admin' ? null : req.user.id;
    res.json(marketplaceService.getOrders(userId));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get("/orders/:id", auth, (req, res) => {
  try {
    const order = marketplaceService.getOrder(req.params.id);
    if (!order) return res.status(404).json({ message: "Order not found" });
    if (req.user.role !== 'admin' && Number(order.user_id) !== Number(req.user.id)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    res.json(order);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post("/marketplace/orders/:id/status", auth, (req, res) => {
  try {
    marketplaceService.assertNoClientCompletion(req.body || {});
    const { status, description, location } = req.body || {};
    if (!status) return res.status(400).json({ message: "status is required" });
    const order = marketplaceService.getOrder(req.params.id);
    if (!order) return res.status(404).json({ message: "Order not found" });
    if (req.user.role !== 'admin' && Number(order.user_id) !== Number(req.user.id)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    res.json(marketplaceService.updateOrderStatus(
      req.params.id,
      status,
      description,
      location,
      req.user.id
    ));
  } catch (err) {
    res.status(err.message === 'Forbidden' ? 403 : 400).json({ error: err.message });
  }
});

module.exports = router;
