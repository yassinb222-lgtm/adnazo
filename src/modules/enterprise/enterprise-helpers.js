/* Enterprise Helpers — shared enterprise utilities */
const { db } = require("../../../db");

// Get enterprise dashboard summary counts
function getEnterpriseCounts() {
  return {
    customers: db.prepare("SELECT COUNT(*) total FROM crm_customers").get().total || 0,
    leads: db.prepare("SELECT COUNT(*) total FROM crm_leads").get().total || 0,
    employees: db.prepare("SELECT COUNT(*) total FROM employees").get().total || 0,
    tickets: db.prepare("SELECT COUNT(*) total FROM support_tickets").get().total || 0,
    tasks: db.prepare("SELECT COUNT(*) total FROM tasks").get().total || 0
  };
}

// Get enterprise dashboard data
function getEnterpriseDashboard() {
  const employees = db.prepare("SELECT COUNT(*) total FROM employees").get();
  const customers = db.prepare("SELECT COUNT(*) total FROM crm_customers").get();
  const leads = db.prepare("SELECT COUNT(*) total FROM crm_leads").get();
  return { employees, customers, leads };
}

module.exports = { getEnterpriseCounts, getEnterpriseDashboard };