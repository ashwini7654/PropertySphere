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

  router.get('/metrics', (_req, res) => {
    const uptime = process.uptime().toFixed(2);
    const body = [
      '# HELP propertysphere_api_up Whether PropertySphere API is up',
      '# TYPE propertysphere_api_up gauge',
      'propertysphere_api_up 1',
      '# HELP propertysphere_api_uptime_seconds Process uptime in seconds',
      '# TYPE propertysphere_api_uptime_seconds gauge',
      `propertysphere_api_uptime_seconds ${uptime}`,
      '',
    ].join('\n');
    res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    res.status(200).send(body);
  });

  return router;
}
