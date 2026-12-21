import knexLib from 'knex';
import { config } from '../config.js';

export const knex = knexLib({
  client: 'pg',
  connection: config.databaseUrl,
  pool: { min: 1, max: 10 },
  migrations: { directory: new URL('./migrations', import.meta.url).pathname },
});
