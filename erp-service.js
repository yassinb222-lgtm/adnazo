const { db } = require("./db");

// ===== CRM - Customers =====
function createCustomer(data) {
    const r = db.prepare(`INSERT INTO crm_customers (full_name,email,phone,company_name,status) VALUES (?,?,?,?,?)`)
        .run(data.fullName || data.name, data.email, data.phone, data.companyName || data.company, data.status || 'active');
    return { id: r.lastInsertRowid, full_name: data.fullName || data.name, email: data.email, phone: data.phone, company_name: data.companyName || data.company, status: data.status || 'active' };
}
function getCustomers() { return db.prepare(`SELECT * FROM crm_customers ORDER BY created_at DESC`).all(); }

// ===== CRM - Leads =====
function createLead(data) {
    const r = db.prepare(`INSERT INTO crm_leads (customer_name,email,phone,source,status) VALUES (?,?,?,?,?)`)
        .run(data.customerName || data.name, data.email, data.phone, data.source, data.status || 'new');
    return { id: r.lastInsertRowid, customer_name: data.customerName || data.name, email: data.email, phone: data.phone, source: data.source, status: data.status || 'new' };
}
function getLeads() { return db.prepare(`SELECT * FROM crm_leads ORDER BY created_at DESC`).all(); }

// ===== Support Tickets =====
function createTicket(data) {
    const r = db.prepare(`INSERT INTO support_tickets (user_id,subject,description,priority,status) VALUES (?,?,?,?,?)`)
        .run(data.userId, data.subject, data.description, data.priority || 'medium', data.status || 'open');
    return { id: r.lastInsertRowid, user_id: data.userId, subject: data.subject, description: data.description, priority: data.priority || 'medium', status: data.status || 'open' };
}
function getTickets() { return db.prepare(`SELECT * FROM support_tickets ORDER BY created_at DESC`).all(); }

// ===== HR - Employees =====
function createEmployee(data) {
    const r = db.prepare(`INSERT INTO employees (full_name,email,phone,position,salary,hire_date) VALUES (?,?,?,?,?,?)`)
        .run(data.fullName, data.email, data.phone, data.position, data.salary || 0, data.hireDate);
    return { id: r.lastInsertRowid, full_name: data.fullName, email: data.email, phone: data.phone, position: data.position, salary: data.salary || 0, hire_date: data.hireDate };
}
function getEmployees() { return db.prepare(`SELECT * FROM employees ORDER BY created_at DESC`).all(); }

// ===== Attendance =====
function checkIn(employeeId) {
    const r = db.prepare(`INSERT INTO attendance (employee_id, check_in) VALUES (?, datetime('now'))`).run(employeeId);
    return { id: r.lastInsertRowid, employee_id: employeeId, check_in: new Date().toISOString() };
}
function checkOut(attendanceId) {
    db.prepare(`UPDATE attendance SET check_out = datetime('now') WHERE id = ?`).run(attendanceId);
    return { message: 'Checked out', attendance_id: attendanceId, check_out: new Date().toISOString() };
}
function getAttendance(employeeId) {
    return db.prepare(`SELECT * FROM attendance WHERE employee_id = ? ORDER BY created_at DESC`).all(employeeId);
}

// ===== Payroll =====
function createPayroll(data) {
    const r = db.prepare(`INSERT INTO payroll (employee_id,salary,bonus,deduction,payment_date) VALUES (?,?,?,?,?)`)
        .run(data.employeeId, data.salary || 0, data.bonus || 0, data.deduction || 0, data.paymentDate);
    return { id: r.lastInsertRowid, employee_id: data.employeeId, salary: data.salary || 0, bonus: data.bonus || 0, deduction: data.deduction || 0, payment_date: data.paymentDate };
}
function getPayroll(employeeId) {
    return db.prepare(`SELECT * FROM payroll WHERE employee_id = ? ORDER BY created_at DESC`).all(employeeId);
}

// ===== Company Calendar =====
function createCalendarEvent(data) {
    const r = db.prepare(`INSERT INTO company_calendar (title,event_date,description) VALUES (?,?,?)`)
        .run(data.title, data.eventDate, data.description);
    return { id: r.lastInsertRowid, title: data.title, event_date: data.eventDate, description: data.description };
}
function getCalendarEvents() { return db.prepare(`SELECT * FROM company_calendar ORDER BY event_date DESC`).all(); }

// ===== Tasks =====
function createTask(data) {
    const r = db.prepare(`INSERT INTO tasks (assigned_to,title,description,status,deadline) VALUES (?,?,?,?,?)`)
        .run(data.assignedTo, data.title, data.description, data.status || 'todo', data.deadline || data.dueDate);
    return { id: r.lastInsertRowid, assigned_to: data.assignedTo, title: data.title, description: data.description, status: data.status || 'todo', deadline: data.deadline || data.dueDate };
}
function getTasks() { return db.prepare(`SELECT * FROM tasks ORDER BY created_at DESC`).all(); }

// ===== Dashboard =====
function getDashboard() {
    return {
        customers: db.prepare(`SELECT COUNT(*) c FROM crm_customers`).get().c,
        leads: db.prepare(`SELECT COUNT(*) c FROM crm_leads`).get().c,
        tickets: db.prepare(`SELECT COUNT(*) c FROM support_tickets WHERE status='open'`).get().c,
        employees: db.prepare(`SELECT COUNT(*) c FROM employees`).get().c,
        tasks: db.prepare(`SELECT COUNT(*) c FROM tasks WHERE status='todo'`).get().c,
        pipeline: db.prepare(`SELECT stage, COUNT(*) c, SUM(value) v FROM erp_leads GROUP BY stage`).all(),
        ticketByStatus: db.prepare(`SELECT status, COUNT(*) c FROM support_tickets GROUP BY status`).all(),
        employeesByDept: db.prepare(`SELECT position, COUNT(*) c FROM employees GROUP BY position`).all(),
        taskByStatus: db.prepare(`SELECT status, COUNT(*) c FROM tasks GROUP BY status`).all()
    };
}

module.exports = { createCustomer, getCustomers, createLead, getLeads, createTicket, getTickets, createEmployee, getEmployees, createTask, getTasks, checkIn, checkOut, getAttendance, createPayroll, getPayroll, createCalendarEvent, getCalendarEvents, getDashboard };
