/**
 * Invoice Service (Phase 15.2)
 * PDF invoice generation (architecture), order/tax summaries.
 */
const { db } = require('../../db');
const { ensureSchema } = require('../commerce/commerce-platform-schema');
const fs = require('fs');
const path = require('path');

ensureSchema();

const INVOICE_DIR = path.join(__dirname, '../../uploads/invoices');

function ensureInvoiceDir() {
    if (!fs.existsSync(INVOICE_DIR)) fs.mkdirSync(INVOICE_DIR, { recursive: true });
}

function generateInvoiceNumber() {
    return `INV-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

function buildSummary(order) {
    return {
        order_number: order.order_number,
        items: order.items.map(i => ({
            name: i.name, quantity: i.quantity, unit_price: i.unit_price, line_total: i.line_total
        })),
        subtotal: order.subtotal,
        tax: { amount: order.tax_amount, rate: '20%' },
        shipping: order.shipping_amount,
        discount: order.discount_amount,
        total: order.total_amount,
        generated_at: new Date().toISOString()
    };
}

function generatePdfContent(summary) {
    const lines = [
        '=== ADNAZO INVOICE ===',
        `Order: ${summary.order_number}`,
        `Date: ${summary.generated_at}`,
        '--- Items ---'
    ];
    for (const item of summary.items) {
        lines.push(`${item.name} x${item.quantity} @ ${item.unit_price} = ${item.line_total}`);
    }
    lines.push('--- Tax Summary ---');
    lines.push(`Subtotal: ${summary.subtotal}`);
    lines.push(`Tax (${summary.tax.rate}): ${summary.tax.amount}`);
    lines.push(`Shipping: ${summary.shipping}`);
    lines.push(`Discount: -${summary.discount}`);
    lines.push(`TOTAL: ${summary.total}`);
    return lines.join('\n');
}

function generateInvoice(orderId) {
    const order = db.prepare('SELECT * FROM orders WHERE id = ? AND deleted_at IS NULL').get(orderId);
    if (!order) throw new Error('Order not found');
    const items = db.prepare('SELECT * FROM order_items WHERE order_id = ? AND deleted_at IS NULL').all(orderId);
    const fullOrder = { ...order, items };
    const summary = buildSummary(fullOrder);
    const invoiceNumber = generateInvoiceNumber();

    ensureInvoiceDir();
    const pdfPath = path.join(INVOICE_DIR, `${invoiceNumber}.txt`);
    fs.writeFileSync(pdfPath, generatePdfContent(summary), 'utf8');

    const cols = db.prepare('PRAGMA table_info(invoices)').all().map(c => c.name);
    const hasStatus = cols.includes('status');
    const hasAmount = cols.includes('amount');

    let sql = `INSERT INTO invoices (order_id, invoice_number, user_id, subtotal, tax_amount, shipping_amount,
        discount_amount, total_amount, pdf_path, summary_json`;
    const params = [
        orderId, invoiceNumber, order.user_id, order.subtotal, order.tax_amount,
        order.shipping_amount, order.discount_amount, order.total_amount,
        pdfPath, JSON.stringify(summary)
    ];
    if (hasAmount) { sql += ', amount'; params.push(order.total_amount); }
    if (hasStatus) { sql += ', status'; params.push('issued'); }
    sql += ') VALUES (' + params.map(() => '?').join(',') + ')';

    const result = db.prepare(sql).run(...params);

    return {
        ...db.prepare('SELECT * FROM invoices WHERE id = ?').get(result.lastInsertRowid),
        summary
    };
}

function getInvoice(invoiceId) {
    const inv = db.prepare('SELECT * FROM invoices WHERE id = ? AND deleted_at IS NULL').get(invoiceId);
    if (!inv) return null;
    return { ...inv, summary: inv.summary_json ? JSON.parse(inv.summary_json) : null };
}

function getInvoiceByOrder(orderId) {
    const inv = db.prepare(`
        SELECT * FROM invoices WHERE order_id = ? AND deleted_at IS NULL ORDER BY id DESC LIMIT 1
    `).get(orderId);
    if (!inv) return null;
    return getInvoice(inv.id);
}

module.exports = { generateInvoice, getInvoice, getInvoiceByOrder, buildSummary, generatePdfContent };
