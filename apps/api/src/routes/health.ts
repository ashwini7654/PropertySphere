import { ERROR_CODES } from '@propertysphere/shared';
import { Router } from 'express';
import type { DbClient } from '../db/pool.js';

export function createHealthRouter(db: DbClient): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'propertysphere-api',
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/ready', async (req, res) => {
    try {
      await db.query('SELECT 1');
      res.status(200).json({
        status: 'ready',
        database: 'connected',
      });
    } catch {
      res.status(503).json({
        error: {
          code: ERROR_CODES.SERVICE_UNAVAILABLE,
          message: 'Database connection unavailable',
          requestId: req.requestId,
        },
      });
    }
  });

  return router;
}
