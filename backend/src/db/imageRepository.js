import { knex } from './knex.js';

const PUBLIC_COLS = [
  'id', 'original_filename', 'mime_type', 'file_size_bytes', 'width', 'height',
  'status', 'rejection_code', 'rejection_reason', 'storage_key', 'created_at', 'updated_at',
];

export const imageRepository = {
  create: (rows) => knex('images').insert(rows).returning(PUBLIC_COLS),
  findById: (id) => knex('images').where({ id }).first(),
  update: (id, patch, trx = knex) => trx('images').where({ id }).update({ ...patch, updated_at: knex.fn.now() }),
  delete: (id) => knex('images').where({ id }).del(),

  /** Single indexed query + count; no N+1. */
  async list({ status, limit, offset }) {
    const q = knex('images').select(PUBLIC_COLS);
    const c = knex('images').count('* as n');
    if (status) { q.where({ status }); c.where({ status }); }
    const [items, [{ n }]] = await Promise.all([q.orderBy('created_at', 'desc').limit(limit).offset(offset), c]);
    return { items, total: Number(n) };
  },

  /** Accepted image whose dHash is within `maxDistance` bits (Postgres bit ops, runs in DB). */
  async findSimilarAccepted(hash, maxDistance, trx = knex) {
    return trx('images')
      .select('id', 'original_filename')
      .where({ status: 'accepted' })
      .whereRaw(`bit_count(('x' || perceptual_hash)::bit(64) # ('x' || ?)::bit(64)) <= ?`, [hash, maxDistance])
      .first();
  },

  recordCheck: (imageId, name, passed, detail) =>
    knex('image_checks').insert({ image_id: imageId, check_name: name, passed, detail }),

  /** Anything stuck in 'processing' for too long (worker crashed) — used by the reaper. */
  findStuck: (olderThanMinutes) =>
    knex('images').where({ status: 'processing' }).whereRaw(`created_at < now() - (? || ' minutes')::interval`, [String(olderThanMinutes)]),
};
