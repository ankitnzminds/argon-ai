import { knex } from './knex.js';

// Retry so `docker compose up` works even if Postgres is still booting.
for (let i = 0; i < 30; i++) {
  try {
    await knex.raw('select 1');
    break;
  } catch {
    console.log('[migrate] waiting for postgres...');
    await new Promise((r) => setTimeout(r, 1000));
  }
}
const [batch, files] = await knex.migrate.latest();
console.log(`[migrate] batch ${batch}: ${files.length} migration(s) applied`);
await knex.destroy();
