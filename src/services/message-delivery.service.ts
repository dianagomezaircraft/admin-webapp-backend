import { ClaimMessage, ClaimMessageStatus, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import {
  deliveryStepFromEvent,
  nextStoredStatus,
  StoredMessageStatus,
} from '../utils/message-status';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function applyProviderDeliveryEvent(emailId: string, eventType: string) {
  const step = deliveryStepFromEvent(eventType);
  if (!step || !emailId) return { updated: false as const, reason: 'ignored' as const };

  const message = await prisma.claimMessage.findUnique({
    where: { providerEmailId: emailId },
  });
  if (!message) return { updated: false as const, reason: 'unknown_email' as const };

  const next = nextStoredStatus(message.status, step);
  if (next === message.status) return { updated: false as const, reason: 'unchanged' as const };

  await prisma.claimMessage.update({
    where: { id: message.id },
    data: { status: next },
  });
  return { updated: true as const, status: next };
}

export async function refreshPendingMessage<T extends ClaimMessage>(message: T): Promise<T> {
  if (message.status !== ClaimMessageStatus.SENDING && message.status !== ClaimMessageStatus.SENT) {
    return message;
  }
  if (!UUID.test(message.providerEmailId)) return message;

  const lastEvent = await fetchLastEvent(message.providerEmailId);
  if (!lastEvent) return message;

  const step = deliveryStepFromEvent(lastEvent);
  if (!step) return message;
  const next = nextStoredStatus(message.status as StoredMessageStatus, step);
  if (next === message.status) return message;

  try {
    return (await prisma.claimMessage.update({
      where: { id: message.id },
      data: { status: next },
    })) as T;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) return message;
    throw error;
  }
}

async function fetchLastEvent(emailId: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return null;
  try {
    const response = await fetch(`https://api.resend.com/emails/${emailId}`, {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { last_event?: string };
    return data.last_event ?? null;
  } catch {
    return null;
  }
}
