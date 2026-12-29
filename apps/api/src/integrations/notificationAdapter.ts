import crypto from 'node:crypto';
import { withTimeoutAndRetry } from './resilience.js';

export interface NotificationPayload {
  channel: 'EMAIL' | 'SMS';
  recipient: string;
  subject: string;
  body: string;
}

export interface NotificationLogRecord extends NotificationPayload {
  id: string;
  adapterMode: 'sandbox';
  deliveredAt: string;
}

const deliveryLog: NotificationLogRecord[] = [];

export async function sendSandboxNotification(
  payload: NotificationPayload,
): Promise<NotificationLogRecord> {
  return withTimeoutAndRetry('notificationAdapter.send', async () => {
    const record: NotificationLogRecord = {
      ...payload,
      id: `sbx_ntf_${crypto.randomUUID().slice(0, 10)}`,
      adapterMode: 'sandbox',
      deliveredAt: new Date().toISOString(),
    };
    deliveryLog.push(record);
    return record;
  });
}

export function getSandboxNotificationLogs(): readonly NotificationLogRecord[] {
  return deliveryLog;
}
