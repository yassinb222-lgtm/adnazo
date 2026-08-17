-- Enterprise ERP & Business Management System

-- ===== CRM - Customers =====
CREATE TABLE IF NOT EXISTS erp_customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    name VARCHAR(255),
    email VARCHAR(255),
    phone VARCHAR(50),
    company VARCHAR(255),
    status VARCHAR(50) DEFAULT 'active',
    source VARCHAR(50),
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== CRM - Leads =====
CREATE TABLE IF NOT EXISTS erp_leads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    name VARCHAR(255),
    email VARCHAR(255),
    phone VARCHAR(50),
    company VARCHAR(255),
    source VARCHAR(50),
    status VARCHAR(50) DEFAULT 'new',
    stage VARCHAR(50) DEFAULT 'lead',
    value REAL DEFAULT 0,
    assigned_to INTEGER,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Sales Pipeline Stages =====
CREATE TABLE IF NOT EXISTS erp_pipeline_stages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(100),
    order_index INTEGER DEFAULT 0,
    probability REAL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Support Tickets =====
CREATE TABLE IF NOT EXISTS erp_tickets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER,
    user_id INTEGER,
    subject VARCHAR(255),
    description TEXT,
    priority VARCHAR(20) DEFAULT 'medium',
    status VARCHAR(20) DEFAULT 'open',
    assigned_to INTEGER,
    category VARCHAR(100),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    resolved_at DATETIME
);

-- ===== Ticket Messages =====
CREATE TABLE IF NOT EXISTS erp_ticket_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_id INTEGER,
    user_id INTEGER,
    message TEXT,
    is_internal INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== HR - Employees =====
CREATE TABLE IF NOT EXISTS erp_employees (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    full_name VARCHAR(255),
    email VARCHAR(255),
    phone VARCHAR(50),
    department VARCHAR(100),
    position VARCHAR(100),
    salary REAL DEFAULT 0,
    hire_date DATETIME,
    status VARCHAR(20) DEFAULT 'active',
    manager_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Attendance =====
CREATE TABLE IF NOT EXISTS erp_attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id INTEGER,
    date DATE,
    check_in DATETIME,
    check_out DATETIME,
    status VARCHAR(20) DEFAULT 'present',
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Payroll =====
CREATE TABLE IF NOT EXISTS erp_payroll (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id INTEGER,
    period VARCHAR(20),
    base_salary REAL DEFAULT 0,
    bonus REAL DEFAULT 0,
    deductions REAL DEFAULT 0,
    net_salary REAL DEFAULT 0,
    status VARCHAR(20) DEFAULT 'pending',
    paid_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Teams =====
CREATE TABLE IF NOT EXISTS erp_teams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(255),
    description TEXT,
    leader_id INTEGER,
    department VARCHAR(100),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Team Members =====
CREATE TABLE IF NOT EXISTS erp_team_members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    team_id INTEGER,
    employee_id INTEGER,
    role VARCHAR(50),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Tasks =====
CREATE TABLE IF NOT EXISTS erp_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title VARCHAR(255),
    description TEXT,
    assigned_to INTEGER,
    created_by INTEGER,
    team_id INTEGER,
    priority VARCHAR(20) DEFAULT 'medium',
    status VARCHAR(20) DEFAULT 'todo',
    due_date DATETIME,
    completed_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Internal Messages =====
CREATE TABLE IF NOT EXISTS erp_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender_id INTEGER,
    receiver_id INTEGER,
    team_id INTEGER,
    subject VARCHAR(255),
    message TEXT,
    is_read INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Calendar Events =====
CREATE TABLE IF NOT EXISTS erp_calendar_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title VARCHAR(255),
    description TEXT,
    event_date DATETIME,
    end_date DATETIME,
    event_type VARCHAR(50),
    created_by INTEGER,
    team_id INTEGER,
    location VARCHAR(255),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== KPIs =====
CREATE TABLE IF NOT EXISTS erp_kpis (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(255),
    category VARCHAR(100),
    target REAL DEFAULT 0,
    actual REAL DEFAULT 0,
    unit VARCHAR(50),
    period VARCHAR(20),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Reports =====
CREATE TABLE IF NOT EXISTS erp_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title VARCHAR(255),
    report_type VARCHAR(100),
    report_data TEXT,
    created_by INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Seed Pipeline Stages =====
INSERT OR IGNORE INTO erp_pipeline_stages (name, order_index, probability) VALUES
('Lead', 0, 0.1),
('Qualified', 1, 0.3),
('Proposal', 2, 0.5),
('Negotiation', 3, 0.7),
('Closed Won', 4, 1.0),
('Closed Lost', 5, 0.0);