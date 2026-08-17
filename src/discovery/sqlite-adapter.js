/**
 * SQLite adapter for the Discovery MVP services.
 *
 * Adapts a better-sqlite3 Database handle to the small `{ run, get, all }`
 * surface expected by AdIndexService and the discovery routes, so that the
 * services remain testable with a plain in-memory adapter too.
 */
function createSqliteAdapter(db) {
  if (!db) throw new Error('createSqliteAdapter requires a better-sqlite3 Database');

  function spreadParams(params) {
    return Array.isArray(params) ? params : [];
  }

  return {
    run(sql, params = []) {
      return db.prepare(sql).run(...spreadParams(params));
    },
    get(sql, params = []) {
      return db.prepare(sql).get(...spreadParams(params));
    },
    all(sql, params = []) {
      return db.prepare(sql).all(...spreadParams(params));
    },
    exec(sql) {
      db.exec(sql);
    }
  };
}

module.exports = { createSqliteAdapter };