export const messageStatuses = ['sending', 'sent', 'delivered', 'failed'] as const;

export type ApiMessageStatus = (typeof messageStatuses)[number];

const statusToApi: Record<string, ApiMessageStatus> = {
  SENDING: 'sending',
  SENT: 'sent',
  DELIVERED: 'delivered',
  FAILED: 'failed',
};

export function messageStatusToApi(status: string | null | undefined): ApiMessageStatus {
  if (!status) return 'delivered';
  return statusToApi[status] ?? 'delivered';
}

export type StoredMessageStatus = 'SENDING' | 'SENT' | 'DELIVERED' | 'FAILED';
export type DeliveryStep = 'sent' | 'delivered' | 'failed';

export function deliveryStepFromEvent(eventType: string): DeliveryStep | null {
  const event = eventType.trim().toLowerCase();
  if (
    event === 'email.failed' ||
    event === 'email.bounced' ||
    event === 'email.suppressed' ||
    event === 'failed' ||
    event === 'bounced' ||
    event === 'suppressed'
  ) {
    return 'failed';
  }
  if (
    event === 'email.delivered' ||
    event === 'email.opened' ||
    event === 'email.clicked' ||
    event === 'email.complained' ||
    event === 'delivered' ||
    event === 'opened' ||
    event === 'clicked' ||
    event === 'complained'
  ) {
    return 'delivered';
  }
  if (
    event === 'email.sent' ||
    event === 'email.delivery_delayed' ||
    event === 'email.scheduled' ||
    event === 'sent' ||
    event === 'delivery_delayed' ||
    event === 'scheduled' ||
    event === 'queued'
  ) {
    return 'sent';
  }
  return null;
}

export function nextStoredStatus(
  current: StoredMessageStatus,
  incoming: DeliveryStep
): StoredMessageStatus {
  if (incoming === 'failed') {
    return current === 'DELIVERED' ? 'DELIVERED' : 'FAILED';
  }
  if (incoming === 'delivered') {
    return current === 'FAILED' ? 'FAILED' : 'DELIVERED';
  }
  return current === 'SENDING' ? 'SENT' : current;
}
