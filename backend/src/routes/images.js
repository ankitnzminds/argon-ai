import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { config } from '../config.js';
import { HttpError } from '../middleware/errors.js';
import { imageRepository } from '../db/imageRepository.js';
import { imageService, toDto } from '../services/imageService.js';
import { storageService } from '../storage/storageService.js';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.upload.maxFileSizeBytes, files: config.upload.maxFilesPerRequest },
});

const idParam = z.object({ id: z.string().uuid() });
const listQuery = z.object({
  status: z.enum(['processing', 'accepted', 'rejected']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

// POST /api/images — multipart field "files" (one or many). Returns 202 immediately.
router.post('/', upload.array('files', config.upload.maxFilesPerRequest), async (req, res, next) => {
  try {
    if (!req.files?.length) throw new HttpError(400, 'NO_FILES', 'Attach at least one file in the "files" field');
    const created = await imageService.createFromUploads(req.files);
    res.status(202).json({ data: created.map(toDto) });
  } catch (e) { next(e); }
});

// GET /api/images?status=&page=&pageSize=
router.get('/', async (req, res, next) => {
  try {
    const { status, page, pageSize } = listQuery.parse(req.query);
    const { items, total } = await imageRepository.list({ status, limit: pageSize, offset: (page - 1) * pageSize });
    res.json({ data: items.map(toDto), meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  } catch (e) { next(e); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const { id } = idParam.parse(req.params);
    const img = await imageRepository.findById(id);
    if (!img) throw new HttpError(404, 'NOT_FOUND', 'Image not found');
    res.json({ data: toDto(img) });
  } catch (e) { next(e); }
});

// GET /api/images/:id/file — streams the stored (converted) image from MinIO/S3.
router.get('/:id/file', async (req, res, next) => {
  try {
    const { id } = idParam.parse(req.params);
    const img = await imageRepository.findById(id);
    if (!img?.storage_key) throw new HttpError(404, 'NOT_FOUND', 'File not available');
    const { stream, contentType, contentLength } = await storageService.getFileStream(img.storage_key);
    res.setHeader('Content-Type', contentType || img.mime_type || 'application/octet-stream');
    if (contentLength) res.setHeader('Content-Length', contentLength);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    stream.pipe(res);
  } catch (e) { next(e); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const { id } = idParam.parse(req.params);
    if (!(await imageService.remove(id))) throw new HttpError(404, 'NOT_FOUND', 'Image not found');
    res.status(204).end();
  } catch (e) { next(e); }
});

export default router;
