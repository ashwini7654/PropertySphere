import { ERROR_CODES } from '@propertysphere/shared';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Router, type Express } from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import type { DbPool } from './db/pool.js';
import { errorHandler } from './middleware/errorHandler.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { createApplicationsRouter } from './routes/applications.js';
import { createAuditLogsRouter } from './routes/auditLogs.js';
import { createAuthRouter } from './routes/auth.js';
import { createDepositsRouter } from './routes/deposits.js';
import { createDocumentsRouter } from './routes/documents.js';
import { createHealthRouter } from './routes/health.js';
import { createInquiriesRouter } from './routes/inquiries.js';
import { createIntegrationsRouter } from './routes/integrations.js';
import { createLeasesRouter } from './routes/leases.js';
import { createLifecycleRouter } from './routes/lifecycle.js';
import { createListingsRouter } from './routes/listings.js';
import { createMaintenanceRouter } from './routes/maintenance.js';
import { createPaymentsRouter } from './routes/payments.js';
import { createPropertiesRouter } from './routes/properties.js';
import { createRentSchedulesRouter } from './routes/rentSchedules.js';
import { createUnitsRouter } from './routes/units.js';
import { createVisitsRouter } from './routes/visits.js';
import { createWebhooksRouter } from './routes/webhooks.js';

export function createApp(db: DbPool): Express {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((origin) => origin.trim()),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(requestIdMiddleware);

  app.use(createHealthRouter(db));

  const apiV1 = Router();
  apiV1.use('/auth', createAuthRouter(db));
  apiV1.use('/properties', createPropertiesRouter(db));
  apiV1.use('/units', createUnitsRouter(db));
  apiV1.use('/listings', createListingsRouter(db));
  apiV1.use('/inquiries', createInquiriesRouter(db));
  apiV1.use('/visits', createVisitsRouter(db));
  apiV1.use('/applications', createApplicationsRouter(db));
  apiV1.use('/leases', createLeasesRouter(db));
  apiV1.use('/rent-schedules', createRentSchedulesRouter(db));
  apiV1.use('/deposits', createDepositsRouter(db));
  apiV1.use('/payments', createPaymentsRouter(db));
  apiV1.use('/maintenance', createMaintenanceRouter(db));
  apiV1.use('/documents', createDocumentsRouter(db));
  apiV1.use('/integrations', createIntegrationsRouter(db));
  apiV1.use('/webhooks', createWebhooksRouter(db));
  apiV1.use('/lifecycle', createLifecycleRouter(db));
  apiV1.use('/audit-logs', createAuditLogsRouter(db));

  app.use('/api/v1', apiV1);

  app.use((req, res) => {
    res.status(404).json({
      error: {
        code: ERROR_CODES.NOT_FOUND,
        message: 'Endpoint not found',
        requestId: req.requestId,
      },
    });
  });

  app.use(errorHandler);

  return app;
}
