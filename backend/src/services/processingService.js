import sharp from 'sharp';
import { config } from '../config.js';
import { knex } from '../db/knex.js';
import { imageRepository as repo } from '../db/imageRepository.js';
import { storageService } from '../storage/storageService.js';
import { MIME } from '../utils/sniff.js';
import {
  Rejection, checkFormat, checkFileSize, checkDimensions, checkFaces, checkBlur,
} from '../validators/checks.js';
import { convertHeicToJpeg, dHash, laplacianVariance, sha256 } from '../validators/imageAnalysis.js';
import { detectFaces } from '../validators/faceDetector.js';

const v = config.validation;

/**
 * Runs the full validation pipeline for one image. Cheap checks first:
 *  format (magic bytes) -> file size -> HEIC convert -> dimensions -> similarity (hash vs DB)
 *  -> face detection (too small / multiple / none) -> blur on the face crop.
 * Never throws for business rejections; throws only for infrastructure errors.
 */
export async function processImage(imageId) {
  const img = await repo.findById(imageId);
  if (!img || img.status !== 'processing') return; // deleted meanwhile, or already handled (idempotent)

  let working; // decoded, standard raster buffer used for later checks
  const step = async (name, fn) => {
    try {
      const r = await fn();
      await repo.recordCheck(imageId, name, true);
      return r;
    } catch (e) {
      if (e instanceof Rejection) await repo.recordCheck(imageId, name, false, e.reason);
      throw e;
    }
  };

  try {
    const raw = (await storageService.getFile(img.raw_key)).body;
    const format = await step('format', async () => checkFormat(raw));
    await step('file_size', async () => checkFileSize(raw.length, v.minFileSizeBytes));

    // HEIC -> JPEG before any check that needs a normal raster.
    let outBuf = raw, outFormat = format;
    if (format === 'heic') {
      outBuf = await convertHeicToJpeg(raw);
      outFormat = 'jpeg';
    }
    // Bake EXIF orientation into pixels so stored image & face boxes agree.
    working = await sharp(outBuf).rotate().toBuffer();
    const meta = await sharp(working).metadata();
    const { width, height } = meta;
    await step('dimensions', async () => checkDimensions(width, height, v.minWidth, v.minHeight));

    const hash = await dHash(working);
    const faces = await step('faces', async () => {
      const found = await detectFaces(working);
      // A blurry face often isn't detected at all — report that as BLURRY rather than "no face".
      if (found.length === 0) checkBlur(await laplacianVariance(working), v.blurVarianceThreshold);
      return checkFaces(found, width, height, v);
    });
    const face = faces; // single face (or null when no-face policy is off)

    const crop = face && {
      left: Math.max(0, Math.round(face.box.x)),
      top: Math.max(0, Math.round(face.box.y)),
      width: Math.max(8, Math.min(width - Math.round(Math.max(0, face.box.x)), Math.round(face.box.width))),
      height: Math.max(8, Math.min(height - Math.round(Math.max(0, face.box.y)), Math.round(face.box.height))),
    };
    const variance = await laplacianVariance(working, crop);
    await step('blur', async () => checkBlur(variance, v.blurVarianceThreshold));

    // Similarity + accept happen under an advisory lock so two concurrent near-duplicates
    // can't both be accepted.
    const accepted = await knex.transaction(async (trx) => {
      await trx.raw('select pg_advisory_xact_lock(7731)');
      const dup = await repo.findSimilarAccepted(hash, v.similarityMaxDistance, trx);
      if (dup) {
        await repo.recordCheck(imageId, 'similarity', false, `similar to ${dup.id}`);
        throw new Rejection('TOO_SIMILAR', "You've already uploaded images similar to this photo. Our AI suggests uploading a diverse set of photos with different backgrounds, lighting, and clothing.");
      }
      await repo.recordCheck(imageId, 'similarity', true);
      const ext = outFormat === 'png' ? 'png' : 'jpg';
      const key = `accepted/${imageId}.${ext}`;
      const final = outFormat === 'png' ? await sharp(working).png().toBuffer() : working;
      await storageService.uploadFile(key, final, MIME[outFormat]);
      await repo.update(imageId, {
        status: 'accepted', mime_type: MIME[outFormat], width, height, storage_key: key, raw_key: null,
        perceptual_hash: hash, checksum_sha256: await sha256(final), file_size_bytes: final.length,
        rejection_code: null, rejection_reason: null,
      }, trx);
      return true;
    });
    if (accepted) await storageService.deleteFile(img.raw_key);
  } catch (e) {
    if (e instanceof Rejection) return reject(img, e.code, e.reason, working);
    throw e; // infrastructure error => BullMQ retries; final failure handled by worker 'failed' hook
  }
}

/** Mark rejected; keep a small JPEG thumbnail so the UI can still show the photo. */
async function reject(img, code, reason, working) {
  let storage_key = null, mime_type = null, width = null, height = null;
  try {
    const src = working ?? (await storageService.getFile(img.raw_key)).body;
    const thumb = await sharp(src, { failOn: 'none' }).rotate().resize(600, 600, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer();
    storage_key = `rejected/${img.id}.jpg`;
    mime_type = 'image/jpeg';
    await storageService.uploadFile(storage_key, thumb, mime_type);
    if (working) ({ width, height } = await sharp(working).metadata());
  } catch {
    storage_key = null; // not decodable (e.g. spoofed file) — UI falls back to a placeholder
  }
  await repo.update(img.id, { status: 'rejected', rejection_code: code, rejection_reason: reason, storage_key, mime_type, width, height, raw_key: null });
  await storageService.deleteFile(img.raw_key).catch(() => {});
}

/** Called by worker when a job has exhausted its retries: never leave an image stuck. */
export async function markFailed(imageId, err) {
  const img = await repo.findById(imageId);
  if (!img || img.status !== 'processing') return;
  await repo.update(imageId, { status: 'rejected', rejection_code: 'PROCESSING_ERROR', rejection_reason: 'We could not process this photo. Please try again.' });
  console.error('[pipeline] failed', imageId, err?.message);
}
