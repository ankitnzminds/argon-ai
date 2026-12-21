export async function up(knex) {
  await knex.raw('create extension if not exists "pgcrypto"');
  await knex.raw(`create type image_status as enum ('processing','accepted','rejected')`);

  await knex.schema.createTable('images', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.text('original_filename').notNullable();
    t.text('mime_type'); // real (sniffed) type of the stored file, set by the worker
    t.bigInteger('file_size_bytes').notNullable();
    t.integer('width');
    t.integer('height');
    t.specificType('status', 'image_status').notNullable().defaultTo('processing');
    t.string('rejection_code', 40); // machine readable: TOO_SMALL, BLURRY, ...
    t.text('rejection_reason'); // human readable
    t.text('storage_key'); // converted image (accepted) or thumbnail (rejected)
    t.text('raw_key'); // temporary upload location; cleared once processed
    t.specificType('perceptual_hash', 'char(16)'); // 64-bit dHash, hex; only set when accepted
    t.string('checksum_sha256', 64);
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    t.timestamp('updated_at').notNullable().defaultTo(knex.fn.now());
  });
  await knex.raw('create index images_status_created_idx on images (status, created_at desc)');
  // Partial index: similarity lookups only ever scan accepted rows.
  await knex.raw(
    `create index images_phash_accepted_idx on images (perceptual_hash) where status = 'accepted'`,
  );

  // One row per validation check executed — keeps the audit trail normalized
  // instead of dumping JSON into images.
  await knex.schema.createTable('image_checks', (t) => {
    t.bigIncrements('id');
    t.uuid('image_id').notNullable().references('id').inTable('images').onDelete('CASCADE');
    t.string('check_name', 40).notNullable();
    t.boolean('passed').notNullable();
    t.text('detail');
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    t.index(['image_id']);
  });
}

export async function down(knex) {
  await knex.schema.dropTable('image_checks');
  await knex.schema.dropTable('images');
  await knex.raw('drop type image_status');
}
