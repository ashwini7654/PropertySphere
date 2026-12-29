import crypto from 'node:crypto';
import { withTimeoutAndRetry } from './resilience.js';

export interface SignedStorageUrl {
  adapterMode: 'sandbox';
  storageKey: string;
  signedUrl: string;
  expiresAt: string;
}

export async function createSignedAccessUrl(
  storageKey: string,
  ttlSeconds = 300,
): Promise<SignedStorageUrl> {
  return withTimeoutAndRetry('storageAdapter.signUrl', async () => {
    const expiresEpoch = Math.floor(Date.now() / 1000) + ttlSeconds;
    const token = crypto
      .createHmac('sha256', process.env.JWT_ACCESS_SECRET || 'dev_storage_key')
      .update(`${storageKey}:${expiresEpoch}`)
      .digest('hex')
      .slice(0, 24);

    return {
      adapterMode: 'sandbox',
      storageKey,
      signedUrl: `/sandbox-storage/${storageKey}?expires=${expiresEpoch}&sig=${token}`,
      expiresAt: new Date(expiresEpoch * 1000).toISOString(),
    };
  });
}
