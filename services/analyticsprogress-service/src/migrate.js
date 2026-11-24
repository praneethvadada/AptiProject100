// Runs this service's SQL/JS migrations (./migrations) against its own database.
// Used automatically on startup and from the npm scripts (migrate:up / migrate:down).
const path = require('path');
const { runner } = require('node-pg-migrate');

const databaseUrl =
  process.env.DATABASE_URL ||
  `postgres://${encodeURIComponent(process.env.DB_USER || 'postgres')}:${encodeURIComponent(process.env.DB_PASSWORD || 'postgres')}` +
    `@${process.env.DB_HOST || 'localhost'}:${process.env.DB_PORT || 5432}/${process.env.DB_NAME || 'analyticsprogress_db'}`;

async function migrate(direction = 'up', count = Infinity) {
  return runner({
    databaseUrl,
    dir: path.join(__dirname, '..', 'migrations'),
    migrationsTable: 'pgmigrations',
    direction,
    count,
    log: (msg) => console.log(`[migrate] ${msg}`),
  });
}

// Waits for the DB to accept connections, then applies pending migrations.
async function migrateWithRetry(attempts = 10, delayMs = 2000) {
  for (let i = 1; ; i++) {
    try {
      return await migrate('up');
    } catch (err) {
      if (i >= attempts) throw err;
      console.log(`[migrate] attempt ${i} failed (${err.message}); retrying in ${delayMs}ms`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}

module.exports = { migrate, migrateWithRetry };

// CLI: node src/migrate.js up | down
if (require.main === module) {
  const dir = process.argv[2] || 'up';
  migrate(dir, dir === 'down' ? 1 : Infinity)
    .then(() => process.exit(0))
    .catch((e) => { console.error(e); process.exit(1); });
}
