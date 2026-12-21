// Pure, unit-testable validation helpers (no I/O).
import { sniffFormat } from '../utils/sniff.js';

export class Rejection extends Error {
  constructor(code, reason) {
    super(reason);
    this.code = code;
    this.reason = reason;
  }
}

export function checkFormat(buf) {
  const fmt = sniffFormat(buf);
  if (!fmt) throw new Rejection('INVALID_FORMAT', 'Invalid file format. Only JPG, PNG and HEIC are supported.');
  return fmt;
}

export function checkFileSize(sizeBytes, min) {
  if (sizeBytes < min) throw new Rejection('TOO_SMALL', `File is too small (${Math.round(sizeBytes / 1024)}KB). Please upload a higher quality photo.`);
}

export function checkDimensions(width, height, minW, minH) {
  if (width < minW || height < minH)
    throw new Rejection('TOO_SMALL', `Image is too small (${width}x${height}). Minimum is ${minW}x${minH}.`);
}

/** Hamming distance between two 64-bit hex hashes. */
export function hammingDistance(a, b) {
  let x = BigInt('0x' + a) ^ BigInt('0x' + b);
  let n = 0;
  while (x) {
    n += Number(x & 1n);
    x >>= 1n;
  }
  return n;
}

export const isTooSimilar = (a, b, maxDistance) => hammingDistance(a, b) <= maxDistance;

export function checkFaces(faces, imgW, imgH, { minFaceAreaRatio, rejectNoFace }) {
  if (faces.length === 0) {
    if (rejectNoFace) throw new Rejection('NO_FACE', 'No face detected. Please upload a clear photo of your face.');
    return null;
  }
  if (faces.length > 1) throw new Rejection('MULTIPLE_FACES', 'Multiple faces detected. Only one person should be in the photo.');
  const { width, height } = faces[0].box;
  const ratio = (width * height) / (imgW * imgH);
  if (ratio < minFaceAreaRatio)
    throw new Rejection('FACE_TOO_SMALL', 'Face is too far from the camera. Please ensure the face is at an appropriate distance.');
  return faces[0];
}

export function checkBlur(variance, threshold) {
  if (variance < threshold) throw new Rejection('BLURRY', 'We detected a blurry face. Please ensure the face is in focus.');
}
