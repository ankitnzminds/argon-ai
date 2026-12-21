import express from 'express';
import cors from 'cors';
import imagesRouter from './routes/images.js';
import { notFound, errorHandler } from './middleware/errors.js';

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());
  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/images', imagesRouter);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
