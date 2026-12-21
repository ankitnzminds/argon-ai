export const MAX_BYTES = 120 * 1024 * 1024;
const ALLOWED_MIME = ['image/png', 'image/jpeg', 'image/heic', 'image/heif'];
const ALLOWED_EXT = /\.(png|jpe?g|heic|heif)$/i;

/** Client-side gate (UX only — the server re-verifies with magic bytes). Returns error string or null. */
export function validateFile(file) {
  // Browsers report '', 'application/octet-stream' or odd types (e.g. image/heic-sequence) for HEIC,
  // so the extension decides unless the browser names a clearly different type.
  const type = (file.type || '').toLowerCase();
  const typeOk = !type || type === 'application/octet-stream' || ALLOWED_MIME.includes(type) || /^image\/hei[cf]/.test(type);
  if (!ALLOWED_EXT.test(file.name) || !typeOk) return `"${file.name}" is not supported. Only PNG, JPG and HEIC files are allowed.`;
  if (file.size > MAX_BYTES) return `"${file.name}" is larger than 120MB.`;
  return null;
}
