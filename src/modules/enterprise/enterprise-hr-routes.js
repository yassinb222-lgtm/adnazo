/* Enterprise HR Module — employees, tasks */
const { Router } = require("express");
const { db } = require("../../../db");
const { auth, requireCurrentAdmin } = require("../../middleware/legacy-auth");
const erpService = require("../../../erp-service");

const router = Router();

// POST /api/hr/employees — Create employee
router.post("/hr/employees", auth, requireCurrentAdmin, (req, res) => {
  try { res.status(201).json(erpService.createEmployee({ ...req.body, userId: req.user.id })); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/hr/employees — Get employees
router.get("/hr/employees", auth, requireCurrentAdmin, (req, res) => {
  try { res.json(erpService.getEmployees()); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

// POST /api/tasks — Create task (admin)
router.post("/tasks", auth, requireCurrentAdmin, (req, res) => {
  try {
    const { assigned_to, title, description, deadline } = req.body;
    db.prepare(`INSERT INTO tasks (assigned_to, title, description, status, deadline) VALUES (?,?,?,?,?)`).run(assigned_to, title, description, 'pending', deadline);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/tasks — Get tasks
router.get("/tasks", auth, requireCurrentAdmin, (req, res) => {
  try { res.json(erpService.getTasks()); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;