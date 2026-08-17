/* Enterprise CRM Module — customers, leads */
const { Router } = require("express");
const { db } = require("../../../db");
const { auth, requireCurrentAdmin } = require("../../middleware/legacy-auth");
const erpService = require("../../../erp-service");

const router = Router();

// POST /api/crm/customers — Create customer
router.post("/crm/customers", auth, requireCurrentAdmin, (req, res) => {
  try { res.status(201).json(erpService.createCustomer({ ...req.body, userId: req.user.id })); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/crm/customers — Get customers
router.get("/crm/customers", auth, requireCurrentAdmin, (req, res) => {
  try { res.json(erpService.getCustomers()); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

// POST /api/crm/leads — Create lead
router.post("/crm/leads", auth, requireCurrentAdmin, (req, res) => {
  try { res.status(201).json(erpService.createLead({ ...req.body, userId: req.user.id })); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/crm/leads — Get leads
router.get("/crm/leads", auth, requireCurrentAdmin, (req, res) => {
  try { res.json(erpService.getLeads()); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;