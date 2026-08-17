const path = require("path");
const Database = require("better-sqlite3");
const { resolveDatabasePath } = require("./src/startup/resolve-database-path");

const dbPath = resolveDatabasePath(__dirname);
const db = new Database(dbPath);

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

const pool = {
    query(sql, params = []) {
        try {
            const sqliteParams = [];
            let convertedSql = sql.replace(/\$(\d+)/g, (match, num) => {
                const idx = parseInt(num, 10);
                sqliteParams.push(params[idx - 1]);
                return "?";
            });
            convertedSql = convertedSql.replace(/\bILIKE\b/g, "LIKE");

            const stmt = db.prepare(convertedSql);

            if (!/RETURNING/i.test(convertedSql) && /^\s*(INSERT|UPDATE|DELETE|CREATE|ALTER|DROP)/i.test(convertedSql)) {
                const info = stmt.run(...sqliteParams);
                return Promise.resolve({ rows: [], info });
            }

            const rows = stmt.all(...sqliteParams);
            return Promise.resolve({ rows });
        } catch (err) {
            return Promise.reject(err);
        }
    }
};

module.exports = pool;
module.exports.db = db;
module.exports.dbPath = dbPath;
