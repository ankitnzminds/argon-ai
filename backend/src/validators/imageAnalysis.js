// Image-processing helpers built on sharp (the I/O-ish half of validation).
import sharp from 'sharp';
import heicConvert from 'heic-convert';

/**
 * HEIC -> JPEG. Prebuilt sharp binaries ship without the (patent-encumbered)
 * HEVC decoder, so we decode with libheif-wasm via heic-convert instead.
 */
export async function convertHeicToJpeg(buf) {
  const out = await heicConvert({ buffer: buf, format: 'JPEG', quality: 0.92 });
  return Buffer.from(out);
}

/** dHash: 9x8 grayscale, compare adjacent pixels => 64 bits, hex-encoded. */
export async function dHash(buf) {
  const px = await sharp(buf).rotate().grayscale().resize(9, 8, { fit: 'fill' }).raw().toBuffer();
  let bits = '';
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += px[y * 9 + x] > px[y * 9 + x + 1] ? '1' : '0';
  return BigInt('0b' + bits).toString(16).padStart(16, '0');
}

/** Variance of the 3x3 Laplacian on a grayscale image (optionally cropped). Low => blurry. */
export async function laplacianVariance(buf, crop) {
  let img = sharp(buf).rotate();
  if (crop) img = img.extract(crop);
  const { data, info } = await img.grayscale().resize({ width: 256, withoutEnlargement: false }).raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  let sum = 0, sumSq = 0, n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const l = data[i - w] + data[i + w] + data[i - 1] + data[i + 1] - 4 * data[i];
      sum += l; sumSq += l * l; n++;
    }
  }
  if (!n) return 0;
  const mean = sum / n;
  return sumSq / n - mean * mean;
}

export const sha256 = async (buf) => (await import('node:crypto')).createHash('sha256').update(buf).digest('hex');
