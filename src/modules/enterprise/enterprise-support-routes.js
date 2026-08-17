/* Enterprise Support Module — support tickets (Phase 7.1) */
const { Router } = require("express");
const { db } = require("../../../db");
const { auth } = require("../../middleware/legacy-auth");

const router = Router();

function ensureSupportTables() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS support_tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      subject TEXT NOT NULL,
      description TEXT,
      priority TEXT DEFAULT 'medium',
      status TEXT DEFAULT 'open',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS support_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      message TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (ticket_id) REFERENCES support_tickets(id)
    );
    CREATE INDEX IF NOT EXISTS idx_support_tickets_user ON support_tickets(user_id);
    CREATE INDEX IF NOT EXISTS idx_support_messages_ticket ON support_messages(ticket_id);
  `);
}
ensureSupportTables();

function getOwnedTicket(ticketId, userId) {
  return db.prepare("SELECT * FROM support_tickets WHERE id = ? AND user_id = ?").get(ticketId, userId);
}

// POST /api/support/tickets — Create support ticket
router.post("/support/tickets", auth, (req, res) => {
  try {
    const { subject, description, priority } = req.body || {};
    if (!subject || !String(subject).trim()) {
      return res.status(400).json({ error: "subject is required" });
    }
    const result = db.prepare(
      `INSERT INTO support_tickets (user_id, subject, description, priority, status)
       VALUES (?, ?, ?, ?, 'open')`
    ).run(
      req.user.id,
      String(subject).trim(),
      description ? String(description) : null,
      priority || "medium"
    );
    const ticket = db.prepare("SELECT * FROM support_tickets WHERE id = ?").get(result.lastInsertRowid);
    res.status(201).json({ success: true, ticketId: ticket.id, ticket });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/support/tickets — List current user's tickets
router.get("/support/tickets", auth, (req, res) => {
  try {
    const tickets = db.prepare(
      "SELECT * FROM support_tickets WHERE user_id = ? ORDER BY created_at DESC"
    ).all(req.user.id);
    res.json(tickets);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/support/tickets/:id/reply — Add a message to own ticket
router.post("/support/tickets/:id/reply", auth, (req, res) => {
  try {
    const ticket = getOwnedTicket(req.params.id, req.user.id);
    if (!ticket) {
      return res.status(404).json({ error: "Ticket not found" });
    }
    const { message } = req.body || {};
    if (!message || !String(message).trim()) {
      return res.status(400).json({ error: "message is required" });
    }
    const result = db.prepare(
      "INSERT INTO support_messages (ticket_id, user_id, message) VALUES (?, ?, ?)"
    ).run(ticket.id, req.user.id, String(message).trim());
    const row = db.prepare("SELECT * FROM support_messages WHERE id = ?").get(result.lastInsertRowid);
    res.status(201).json({ success: true, message: row });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
