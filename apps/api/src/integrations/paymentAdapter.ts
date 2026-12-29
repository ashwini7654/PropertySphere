import crypto from 'node:crypto';
import type { DbPool } from '../db/pool.js';
import { withTimeoutAndRetry } from './resilience.js';

export interface SandboxPaymentIntentInput {
  leaseId: string;
  payerId: string;
  amount: number;
  currency: string;
  idempotencyKey: string;
}

export interface SandboxPaymentIntentResult {
  adapterMode: 'sandbox';
  isRealCharge: false;
  intentId: string;
  idempotencyKey: string;
  idempotentReplay: boolean;
  status: 'SUCCEEDED';
  amount: number;
  currency: string;
}

export async function createSandboxPaymentIntent(
  db: DbPool,
  input: SandboxPaymentIntentInput,
): Promise<SandboxPaymentIntentResult> {
  return withTimeoutAndRetry('paymentAdapter.createIntent', async () => {
    const existing = await db.query<{
      id: string;
      provider_ref: string | null;
      amount: string;
      currency: string;
    }>('SELECT id, provider_ref, amount, currency FROM payments WHERE idempotency_key = $1 LIMIT 1', [
      input.idempotencyKey,
    ]);

    if (existing.rows.length > 0) {
      const row = existing.rows[0]!;
      return {
        adapterMode: 'sandbox',
        isRealCharge: false,
        intentId: row.provider_ref ?? `sbx_pi_${row.id.slice(0, 8)}`,
        idempotencyKey: input.idempotencyKey,
        idempotentReplay: true,
        status: 'SUCCEEDED',
        amount: Number(row.amount),
        currency: row.currency,
      };
    }

    const intentId = `sbx_pi_${crypto.randomUUID().slice(0, 12)}`;
    await db.query(
      `INSERT INTO payments (
         lease_id, payer_id, amount, currency, idempotency_key, provider_ref, status, paid_at
       ) VALUES ($1, $2, $3, $4, $5, $6, 'SUCCEEDED', NOW())`,
      [
        input.leaseId,
        input.payerId,
        input.amount,
        input.currency,
        input.idempotencyKey,
        intentId,
      ],
    );

    return {
      adapterMode: 'sandbox',
      isRealCharge: false,
      intentId,
      idempotencyKey: input.idempotencyKey,
      idempotentReplay: false,
      status: 'SUCCEEDED',
      amount: input.amount,
      currency: input.currency,
    };
  });
}
