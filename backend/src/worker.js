import { Worker } from 'bullmq';
import { createConnection, QUEUE_NAME } from './queue/queue.js';
import { processImage, markFailed } from './services/processingService.js';
import { imageRepository } from './db/imageRepository.js';
import { storageService } from './storage/storageService.js';

await storageService.init();

const worker = new Worker(QUEUE_NAME, (job) => processImage(job.data.imageId), {
  connection: createConnection(),
  concurrency: Number(process.env.WORKER_CONCURRENCY || 2),
});

worker.on('completed', (job) => console.log('[worker] done', job.id));
// Final failure (retries exhausted): don't leave the row in 'processing'.
worker.on('failed', async (job, err) => {
  console.error('[worker] job failed', job?.id, err.message);
  if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) await markFailed(job.data.imageId, err).catch(console.error);
});
process.on('unhandledRejection', (e) => console.error('[worker] unhandledRejection', e)); // never crash the worker

// Reaper: rows stuck in 'processing' (e.g. Redis flushed, worker killed) get failed after 10 minutes.
setInterval(async () => {
  try { for (const r of await imageRepository.findStuck(10)) await markFailed(r.id, new Error('stuck in processing')); }
  catch (e) { console.error('[reaper]', e.message); }
}, 60_000);

console.log('[worker] started');
