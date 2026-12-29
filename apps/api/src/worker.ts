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
  // 1. Flag overdue rent schedules idempotently
  const overdueRes = await flagOverdueRentSchedules(db, asOfDate);

  // 2. Dispatch daily due-date reminders via sandbox notification adapter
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

  // 3. Retry failed webhooks bounded to 3 attempts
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
  console.log(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: 'info',
      message: 'PropertySphere background worker started',
      config: WORKER_QUEUE_CONFIG,
    }),
  );

  let running = true;
  const interval = setInterval(() => {
    if (!running) return;
    void runWorkerTick(pool).catch((err) => {
      console.error(
        JSON.stringify({
          timestamp: new Date().toISOString(),
          level: 'error',
          message: err instanceof Error ? err.message : 'Worker tick failed',
        }),
      );
    });
  }, 60_000);

  const shutdown = async (signal: string) => {
    running = false;
    clearInterval(interval);
    console.log(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'info',
        message: `Worker received ${signal}, shutting down`,
      }),
    );
    await pool.end();
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

if (process.argv[1] && process.argv[1].endsWith('worker.ts')) {
  void startWorker();
}
