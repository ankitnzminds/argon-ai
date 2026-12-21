import { ZodError } from 'zod';
import multer from 'multer';

export class HttpError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

export const notFound = (_req, _res, next) => next(new HttpError(404, 'NOT_FOUND', 'Route not found'));

// Consistent error shape: { error: { code, message, details? } }
export function errorHandler(err, _req, res, _next) {
  if (err instanceof ZodError)
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid request', details: err.issues } });
  if (err instanceof multer.MulterError) {
    const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    return res.status(status).json({ error: { code: err.code, message: err.message } });
  }
  if (err instanceof HttpError) return res.status(err.status).json({ error: { code: err.code, message: err.message } });
  console.error(err);
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' } });
}
