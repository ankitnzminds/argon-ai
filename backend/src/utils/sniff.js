// Magic-byte content sniffing. Never trust the extension or client-sent MIME.
const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'msf1']);

/** @returns {'jpeg'|'png'|'heic'|null} */
export function sniffFormat(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.toString('ascii', 4, 8) === 'ftyp' && HEIC_BRANDS.has(buf.toString('ascii', 8, 12))) return 'heic';
  return null;
}

export const MIME = { jpeg: 'image/jpeg', png: 'image/png', heic: 'image/heic' };
export const EXT = { jpeg: 'jpg', png: 'png', heic: 'heic' };

/** Strip path components and unsafe chars; cap length. Used for DB display only — storage keys are UUIDs. */
export function sanitizeFilename(name = 'upload') {
  const base = String(name).split(/[\\/]/).pop().replace(/[^\w.\- ()]/g, '_').replace(/^\.+/, '');
  return (base || 'upload').slice(0, 200);
}
