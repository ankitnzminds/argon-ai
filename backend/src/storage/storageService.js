import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadBucketCommand,
  CreateBucketCommand,
} from '@aws-sdk/client-s3';
import { config } from '../config.js';

/**
 * Storage abstraction. The rest of the app only knows these four methods.
 * Pointing at real AWS S3 = unset S3_ENDPOINT and use real credentials/bucket.
 */
const { endpoint, region, accessKeyId, secretAccessKey, bucket, forcePathStyle } = config.s3;

const client = new S3Client({
  region,
  endpoint,
  forcePathStyle,
  credentials: { accessKeyId, secretAccessKey },
});

export const storageService = {
  async init() {
    try {
      await client.send(new HeadBucketCommand({ Bucket: bucket }));
    } catch {
      await client.send(new CreateBucketCommand({ Bucket: bucket }));
      console.log(`[storage] created bucket ${bucket}`);
    }
  },
  async uploadFile(key, body, contentType) {
    await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType }));
    return key;
  },
  /** Returns { body: Buffer, contentType } */
  async getFile(key) {
    const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    return { body: Buffer.from(await res.Body.transformToByteArray()), contentType: res.ContentType };
  },
  /** Streaming variant for HTTP responses. */
  async getFileStream(key) {
    const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    return { stream: res.Body, contentType: res.ContentType, contentLength: res.ContentLength };
  },
  async deleteFile(key) {
    if (!key) return;
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  },
};
