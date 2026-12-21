import test from 'node:test';
import assert from 'node:assert/strict';
import { sniffFormat, sanitizeFilename } from '../src/utils/sniff.js';
import { checkFormat, checkFileSize, checkDimensions, hammingDistance, isTooSimilar, checkFaces, checkBlur, Rejection } from '../src/validators/checks.js';

const pad = (b) => Buffer.concat([Buffer.from(b), Buffer.alloc(32)]);

test('sniffs real formats by magic bytes', () => {
  assert.equal(sniffFormat(pad([0xff, 0xd8, 0xff, 0xe0])), 'jpeg');
  assert.equal(sniffFormat(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'png');
  assert.equal(sniffFormat(Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypheic'), Buffer.alloc(16)])), 'heic');
  assert.equal(sniffFormat(Buffer.from('GIF89a......................')), null);
});
test('spoofed content is rejected as INVALID_FORMAT', () => {
  assert.throws(() => checkFormat(Buffer.from('<html>not an image at all</html>')), (e) => e.code === 'INVALID_FORMAT');
});
test('size / dimension thresholds', () => {
  assert.throws(() => checkFileSize(100, 1000), Rejection);
  assert.doesNotThrow(() => checkFileSize(1000, 1000));
  assert.throws(() => checkDimensions(100, 500, 200, 200), Rejection);
  assert.doesNotThrow(() => checkDimensions(200, 200, 200, 200));
});
test('hamming distance + similarity threshold', () => {
  assert.equal(hammingDistance('0000000000000000', 'ffffffffffffffff'), 64);
  assert.equal(hammingDistance('00000000000000ff', '0000000000000000'), 8);
  assert.ok(isTooSimilar('0000000000000007', '0000000000000000', 6));
  assert.ok(!isTooSimilar('00000000000000ff', '0000000000000000', 6));
});
test('face rules: none / multiple / too small / ok', () => {
  const opt = { minFaceAreaRatio: 0.03, rejectNoFace: true };
  const f = (w, h) => ({ box: { x: 0, y: 0, width: w, height: h } });
  assert.throws(() => checkFaces([], 1000, 1000, opt), (e) => e.code === 'NO_FACE');
  assert.throws(() => checkFaces([f(300, 300), f(300, 300)], 1000, 1000, opt), (e) => e.code === 'MULTIPLE_FACES');
  assert.throws(() => checkFaces([f(100, 100)], 1000, 1000, opt), (e) => e.code === 'FACE_TOO_SMALL');
  assert.ok(checkFaces([f(300, 300)], 1000, 1000, opt));
});
test('blur threshold', () => {
  assert.throws(() => checkBlur(5, 40), (e) => e.code === 'BLURRY');
  assert.doesNotThrow(() => checkBlur(200, 40));
});
test('filename sanitising blocks traversal', () => {
  assert.equal(sanitizeFilename('../../etc/passwd'), 'passwd');
  assert.equal(sanitizeFilename('..\\..\\x<y>.png'), 'x_y_.png');
});
