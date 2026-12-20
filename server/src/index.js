import { createApp } from './app.js';
import { config } from './config.js';
import { pool } from './db.js';
import { runMigrations } from '../scripts/migrate.js';

if (process.env.MIGRATE_ON_START === 'true') await runMigrations();

const server = createApp().listen(config.port, () => {
  console.log(`VANTA Registry API listening on :${config.port}`);
});

const shutdown = () => server.close(() => pool.end().then(() => process.exit(0)));
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
