import { randomUUID } from 'node:crypto';
import { imageRepository as repo } from '../db/imageRepository.js';
import { storageService } from '../storage/storageService.js';
import { enqueueImage } from '../queue/queue.js';
import { sanitizeFilename } from '../utils/sniff.js';

export const imageService = {
  /** Store raw bytes, insert 'processing' rows, enqueue jobs, return immediately. */
  async createFromUploads(files) {
    const rows = [];
    for (const f of files) {
      const id = randomUUID();
      const raw_key = `incoming/${id}`; // UUID key => no path traversal from user filenames
      await storageService.uploadFile(raw_key, f.buffer, 'application/octet-stream');
      rows.push({ id, original_filename: sanitizeFilename(f.originalname), file_size_bytes: f.size, raw_key, status: 'processing' });
    }
    const created = await repo.create(rows);
    await Promise.all(rows.map((r) => enqueueImage(r.id)));
    return created;
  },
  async remove(id) {
    const img = await repo.findById(id);
    if (!img) return false;
    await Promise.all([storageService.deleteFile(img.storage_key), storageService.deleteFile(img.raw_key)]);
    await repo.delete(id);
    return true;
  },
};

/** Shape returned to clients: never exposes internal keys; `url` is served by our API (proxying S3/MinIO). */
export const toDto = (r) => ({
  id: r.id,
  filename: r.original_filename,
  mimeType: r.mime_type,
  sizeBytes: Number(r.file_size_bytes),
  width: r.width,
  height: r.height,
  status: r.status,
  rejectionCode: r.rejection_code,
  rejectionReason: r.rejection_reason,
  url: r.storage_key ? `/api/images/${r.id}/file` : null,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});
