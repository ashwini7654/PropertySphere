import crypto from 'node:crypto';
import { withTimeoutAndRetry } from './resilience.js';

export interface SandboxEnvelopeRequest {
  leaseId: string;
  signerEmail: string;
  signerName: string;
}

export interface SandboxEnvelopeResult {
  adapterMode: 'sandbox';
  isLegallyBinding: false;
  envelopeId: string;
  leaseId: string;
  status: 'SENT' | 'SIGNED';
  signingUrl: string;
  notice: string;
}

export async function createSandboxEnvelope(
  input: SandboxEnvelopeRequest,
): Promise<SandboxEnvelopeResult> {
  return withTimeoutAndRetry('esignAdapter.createEnvelope', async () => {
    const envelopeId = `sbx_env_${crypto.randomUUID().slice(0, 12)}`;
    return {
      adapterMode: 'sandbox',
      isLegallyBinding: false,
      envelopeId,
      leaseId: input.leaseId,
      status: 'SIGNED',
      signingUrl: `/sandbox-esign/envelopes/${envelopeId}`,
      notice: 'Sandbox e-signature simulation only; not legally binding.',
    };
  });
}
