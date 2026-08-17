CREATE TABLE roles (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL,
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO roles (name, description) VALUES
('Admin', 'مدير النظام مع صلاحيات كاملة'),
('Advertiser', 'معلن يمكنه إنشاء وإدارة إعلاناته'),
('Visitor', 'زائر عام يمكنه عرض الإعلانات فقط');
