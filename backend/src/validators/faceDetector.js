// Face detection: @vladmandic/face-api on the tfjs WASM backend. Chosen because it is pure npm
// (no Python sidecar, no native tfjs-node build issues on arm64/alpine).
//
// We use SSD MobileNet v1 as the PRIMARY detector rather than TinyFaceDetector: Tiny is faster but
// reliably under-counts — it misses the second person in a two-face photo and side-profile faces,
// which would let MULTIPLE_FACES slip through. SSD finds every face in our test set; the extra cost
// is irrelevant here because detection runs in a background worker, off the HTTP path.
import path from 'node:path';
import { createRequire } from 'node:module';
import sharp from 'sharp';
import { config } from '../config.js';

const require = createRequire(import.meta.url);
let faceapi;
let ready;

// Downscale width fed to the detector. Large enough that a small/distant face still has detail,
// small enough to stay fast. Face boxes are scaled back to the original image's pixels.
const DETECT_WIDTH = 900;

async function init() {
  const wasm = await import('@tensorflow/tfjs-backend-wasm'); // registers the 'wasm' backend
  faceapi = await import('@vladmandic/face-api/dist/face-api.node-wasm.js');
  const wasmDir = path.dirname(require.resolve('@tensorflow/tfjs-backend-wasm/package.json')) + '/dist/';
  wasm.setWasmPaths(wasmDir, false);
  await faceapi.tf.setBackend('wasm');
  await faceapi.tf.ready();
  const modelDir = path.join(path.dirname(require.resolve('@vladmandic/face-api/package.json')), 'model');
  await faceapi.nets.ssdMobilenetv1.loadFromDisk(modelDir);
  console.log('[face] detector ready (ssd_mobilenet_v1), backend =', faceapi.tf.getBackend());
}

/** @returns {Promise<{box:{x,y,width,height},score:number}[]>} boxes in ORIGINAL image pixel coordinates */
export async function detectFaces(buf) {
  ready ??= init();
  await ready;
  const meta = await sharp(buf).rotate().metadata();
  const { data, info } = await sharp(buf).rotate().removeAlpha().resize({ width: DETECT_WIDTH, withoutEnlargement: true }).raw().toBuffer({ resolveWithObject: true });
  const tensor = faceapi.tf.tensor3d(new Uint8Array(data), [info.height, info.width, 3], 'int32');
  try {
    const dets = await faceapi.detectAllFaces(
      tensor,
      new faceapi.SsdMobilenetv1Options({ minConfidence: config.validation.faceMinConfidence }),
    );
    const scale = (meta.width ?? info.width) / info.width;
    return dets.map((d) => ({
      score: d.score,
      box: { x: d.box.x * scale, y: d.box.y * scale, width: d.box.width * scale, height: d.box.height * scale },
    }));
  } finally {
    tensor.dispose();
  }
}
