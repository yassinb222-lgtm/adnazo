/**
 * System Helpers
 *
 * Extracted from server.js (Phase 5 — Low-Risk Extraction).
 * Pure/simple helper functions.
 */
const { pool } = require('../../db');

/**
 * Create a notification record for a user.
 */
async function createNotification(userId, type, title, message, metadata = {}) {
    if (!userId) return;
    await pool.query(
        "INSERT INTO notifications (user_id, type, title, message, metadata) VALUES ($1, $2, $3, $4, $5)",
        [userId, type, title, message, JSON.stringify(metadata)]
    );
}

/**
 * Parse CSV text into an array of objects keyed by the header row.
 */
function parseCsv(text) {
    const rows = [];
    const lines = text.trim().split(/\r?\n/);
    if (!lines.length) return rows;

    const headers = lines[0].split(',').map((header) => header.trim().replace(/^"|"$/g, '').toLowerCase());
    for (let index = 1; index < lines.length; index += 1) {
        if (!lines[index].trim()) continue;
        const values = [];
        let current = '';
        let quote = false;
        for (let charIndex = 0; charIndex < lines[index].length; charIndex += 1) {
            const char = lines[index][charIndex];
            if (char === '"') {
                quote = !quote;
            } else if (char === ',' && !quote) {
                values.push(current.trim().replace(/^"|"$/g, ''));
                current = '';
            } else {
                current += char;
            }
        }
        values.push(current.trim().replace(/^"|"$/g, ''));
        const row = {};
        headers.forEach((header, headerIndex) => {
            row[header] = values[headerIndex] || '';
        });
        rows.push(row);
    }
    return rows;
}

module.exports = { createNotification, parseCsv };
