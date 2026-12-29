import { Queue, Worker } from 'bullmq';
import { Redis } from 'ioredis';
import { pool, type DbPool } from './db/pool.js';
import { sendSandboxNotification } from './integrations/notificationAdapter.js';
import { flagOverdueRentSchedules } from './services/lifecycle.js';

export interface WorkerJobConfig {
  queueName: string;
  maxAttempts: number;
  backoffMs: number;
  deadLetterQueue: string;
}

export const WORKER_QUEUE_CONFIG: WorkerJobConfig = {
  queueName: 'propertysphere-lifecycle-jobs',
  maxAttempts: 3,
  backoffMs: 5000,
  deadLetterQueue: 'propertysphere-lifecycle-dlq',
};

export interface WorkerTickResult {
  asOfDate: string;
  remindersSent: number;
  overdueFlagged: number;
  webhooksRetried: number;
}

export async function runWorkerTick(
  db: DbPool,
  asOfDate: string = new Date().toISOString().slice(0, 10),
): Promise<WorkerTickResult> {
  const overdueRes = await flagOverdueRentSchedules(db, asOfDate);

  const dueRes = await db.query<{ id: string; lease_id: string; due_date: string; amount_due: string }>(
    `SELECT id, lease_id, due_date, amount_due
     FROM rent_schedules
     WHERE status = 'DUE' AND due_date = $1`,
    [asOfDate],
  );

  for (const item of dueRes.rows) {
    await sendSandboxNotification({
      channel: 'EMAIL',
      recipient: `lease-${item.lease_id}@propertysphere.example`,
      subject: 'Rent Payment Due Today',
      body: `Rent schedule ${item.id} for INR ${item.amount_due} is due on ${item.due_date}.`,
    });
  }

  const failedHooks = await db.query<{ id: string; event_id: string }>(
    `SELECT id, event_id FROM webhooks_log WHERE status = 'FAILED' LIMIT 10`,
  );
  for (const hook of failedHooks.rows) {
    await db.query(
      `UPDATE webhooks_log SET status = 'RETRIED', processed_at = NOW() WHERE id = $1`,
      [hook.id],
    );
  }

  return {
    asOfDate,
    remindersSent: dueRes.rows.length,
    overdueFlagged: overdueRes.flaggedCount,
    webhooksRetried: failedHooks.rows.length,
  };
}

async function startWorker(): Promise<void> {
  const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
  const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });

  const lifecycleQueue = new Queue(WORKER_QUEUE_CONFIG.queueName, {
    connection,
    defaultJobOptions: {
      attempts: WORKER_QUEUE_CONFIG.maxAttempts,
      backoff: { type: 'exponential', delay: WORKER_QUEUE_CONFIG.backoffMs },
      removeOnComplete: 50,
      removeOnFail: 100,
    },
  });

  const dlq = new Queue(WORKER_QUEUE_CONFIG.deadLetterQueue, { connection });

  await lifecycleQueue.upsertJobScheduler(
    'daily-lifecycle-tick',
    { every: 60_000 },
    { name: 'lifecycle-tick', data: {} },
  );

  const worker = new Worker(
    WORKER_QUEUE_CONFIG.queueName,
    async () => runWorkerTick(pool),
    { connection },
  );

  worker.on('failed', async (job, err) => {
    if (job && job.attemptsMade >= WORKER_QUEUE_CONFIG.maxAttempts) {
      await dlq.add('dead-letter', {
        jobId: job.id,
        name: job.name,
        error: err.message,
        failedAt: new Date().toISOString(),
      });
    }
  });

  console.log(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: 'info',
      message: 'PropertySphere BullMQ background worker started',
      config: WORKER_QUEUE_CONFIG,
    }),
  );

  const shutdown = async (signal: string) => {
    console.log(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'info',
        message: `Worker received ${signal}, shutting down`,
      }),
    );
    await worker.close();
    await lifecycleQueue.close();
    await dlq.close();
    await connection.quit();
    await pool.end();
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

if (process.argv[1] && (process.argv[1].endsWith('worker.ts') || process.argv[1].endsWith('worker.js'))) {
  void startWorker();
}
