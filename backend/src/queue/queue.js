import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { config } from '../config.js';

export const QUEUE_NAME = 'image-processing';

export const createConnection = () => new IORedis(config.redisUrl, { maxRetriesPerRequest: null });

let queue;
export function getQueue() {
  if (!queue) {
    queue = new Queue(QUEUE_NAME, {
      connection: createConnection(),
      defaultJobOptions: { attempts: 2, backoff: { type: 'fixed', delay: 2000 }, removeOnComplete: 1000, removeOnFail: 1000 },
    });
  }
  return queue;
}

export const enqueueImage = (imageId) => getQueue().add('process', { imageId }, { jobId: imageId });
