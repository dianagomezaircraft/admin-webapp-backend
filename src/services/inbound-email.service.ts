import { ClaimMessageDirection, ClaimMessageStatus, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { htmlToText, limpiar } from '../utils/email-quote';
import { leerDireccionRespuesta } from '../utils/reply-address';

type ReceivedEmail = {
  id?: string;
  email_id?: string;
  from?: unknown;
  to?: unknown;
  subject?: string | null;
  text?: string | null;
  html?: string | null;
  message_id?: string | null;
  headers?: unknown;
};

function headerMap(headers: unknown): Record<string, string> {
  const map: Record<string, string> = {};
  if (headers && typeof headers === 'object' && !Array.isArray(headers)) {
    for (const [key, value] of Object.entries(headers as Record<string, unknown>)) {
      if (typeof value === 'string') map[key.toLowerCase()] = value;
    }
  }
  if (Array.isArray(headers)) {
    for (const row of headers) {
      if (!row || typeof row !== 'object') continue;
      const name = 'name' in row ? String((row as { name?: string }).name ?? '') : '';
      const value = 'value' in row ? String((row as { value?: string }).value ?? '') : '';
      if (name) map[name.toLowerCase()] = value;
    }
  }
  return map;
}

function header(headers: Record<string, string>, name: string) {
  return headers[name.toLowerCase()] ?? '';
}

export function extractEmailAddress(value: unknown): string {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return '';
  if (typeof raw === 'object' && raw && 'email' in raw) {
    return String((raw as { email: string }).email).trim().toLowerCase();
  }
  const text = String(raw);
  const angled = text.match(/<([^>]+)>/);
  return (angled ? angled[1] : text).trim().toLowerCase();
}

export function extractEmailAddresses(value: unknown): string[] {
  if (value == null) return [];
  const list = Array.isArray(value) ? value : [value];
  return list.map((item) => extractEmailAddress(item)).filter(Boolean);
}

export function isAutoReply(headers: Record<string, string>, subject: string) {
  const autoSubmitted = header(headers, 'auto-submitted').toLowerCase();
  if (autoSubmitted && autoSubmitted !== 'no') return true;
  if (header(headers, 'x-autoreply') || header(headers, 'x-autorespond')) return true;
  if (header(headers, 'x-auto-response-suppress')) return true;
  const precedence = header(headers, 'precedence').toLowerCase();
  if (['bulk', 'junk', 'auto_reply', 'list'].includes(precedence)) return true;
  return /^(auto[- ]?reply|automatic reply|out of office|fuera de oficina|ausencia|vacation reply)\b/i.test(
    subject.trim()
  );
}

function normalizeMessageId(value: string) {
  return value.replace(/[<>]/g, '').trim().toLowerCase();
}

async function fetchReceivedEmail(emailId: string): Promise<ReceivedEmail> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    throw new Error('RESEND_API_KEY is not configured');
  }
  const response = await fetch(`https://api.resend.com/emails/receiving/${emailId}`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Resend receiving fetch failed (${response.status}): ${detail.slice(0, 300)}`);
  }
  return (await response.json()) as ReceivedEmail;
}

async function reject(params: {
  providerEmailId: string;
  fromEmail?: string;
  toEmail?: string;
  subject?: string | null;
  reason: string;
  headers?: Record<string, string>;
}) {
  try {
    await prisma.inboundRejected.create({
      data: {
        providerEmailId: params.providerEmailId,
        fromEmail: params.fromEmail ?? null,
        toEmail: params.toEmail ?? null,
        subject: params.subject ?? null,
        reason: params.reason,
        headers: params.headers as Prisma.InputJsonValue | undefined,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return;
    }
    throw error;
  }
}

async function findClaimByReplyTo(addresses: string[]) {
  for (const address of addresses) {
    const claimId = leerDireccionRespuesta(address);
    if (!claimId) continue;
    const claim = await prisma.claim.findUnique({ where: { id: claimId } });
    if (claim) return claim;
  }
  return null;
}

async function findClaimByInReplyTo(inReplyTo: string) {
  const normalized = normalizeMessageId(inReplyTo);
  if (!normalized) return null;

  const candidates = Array.from(
    new Set([inReplyTo.trim(), normalized, normalized.split('@')[0]].filter((value) => value.length > 8))
  );
  const byMessage = await prisma.claimMessage.findFirst({
    where: {
      OR: candidates.flatMap((value) => [
        { messageId: { equals: value, mode: 'insensitive' as const } },
        { messageId: { contains: value, mode: 'insensitive' as const } },
      ]),
    },
    include: { claim: true },
  });
  if (byMessage?.claim) return byMessage.claim;

  const byDelivery = await prisma.claimEmailDelivery.findFirst({
    where: {
      OR: candidates.flatMap((value) => [
        { messageId: { equals: value, mode: 'insensitive' as const } },
        { messageId: { contains: value, mode: 'insensitive' as const } },
      ]),
    },
    include: { claim: true },
  });
  return byDelivery?.claim ?? null;
}

async function isAirlineClaimSender(
  claim: { airlineId: string; reporterEmail: string },
  fromEmail: string
) {
  if (claim.reporterEmail.trim().toLowerCase() === fromEmail) return true;
  const user = await prisma.user.findFirst({
    where: {
      email: { equals: fromEmail, mode: 'insensitive' },
      airlineId: claim.airlineId,
      active: true,
    },
    select: { id: true },
  });
  return Boolean(user);
}

function emailBody(email: ReceivedEmail) {
  if (email.text?.trim()) return email.text;
  if (email.html?.trim()) return htmlToText(email.html);
  return '';
}

export async function processInboundEmail(emailId: string) {
  const existing = await prisma.claimMessage.findUnique({
    where: { providerEmailId: emailId },
  });
  if (existing) {
    return { status: 'duplicate' as const };
  }

  const alreadyRejected = await prisma.inboundRejected.findUnique({
    where: { providerEmailId: emailId },
  });
  if (alreadyRejected) {
    return { status: 'duplicate' as const };
  }

  const email = await fetchReceivedEmail(emailId);
  const headers = headerMap(email.headers);
  const fromEmail = extractEmailAddress(email.from);
  const toAddresses = extractEmailAddresses(email.to);
  const toEmail = toAddresses[0] ?? '';
  const subject = email.subject ?? header(headers, 'subject');
  const messageId = email.message_id || header(headers, 'message-id') || null;
  const inReplyTo = header(headers, 'in-reply-to');

  if (isAutoReply(headers, subject)) {
    await reject({
      providerEmailId: emailId,
      fromEmail,
      toEmail,
      subject,
      reason: 'auto_reply',
      headers,
    });
    return { status: 'rejected' as const, reason: 'auto_reply' };
  }

  const signedMatch = toAddresses.some((address) => leerDireccionRespuesta(address) !== null);
  const invalidSignature = toAddresses.some((address) => {
    const local = address.split('@')[0] ?? '';
    return local.startsWith('claim-') && leerDireccionRespuesta(address) === null;
  });

  let claim = await findClaimByReplyTo(toAddresses);
  if (!claim && inReplyTo) {
    claim = await findClaimByInReplyTo(inReplyTo);
  }

  if (!claim) {
    await reject({
      providerEmailId: emailId,
      fromEmail,
      toEmail,
      subject,
      reason: invalidSignature || (toAddresses.some((a) => a.startsWith('claim-')) && !signedMatch)
        ? 'invalid_reply_address'
        : 'unknown_claim',
      headers,
    });
    return { status: 'rejected' as const, reason: 'unknown_claim' };
  }

  const agent = fromEmail
    ? await prisma.authorizedAgent.findUnique({ where: { email: fromEmail } })
    : null;
  const airlineSender = fromEmail ? await isAirlineClaimSender(claim, fromEmail) : false;
  if (!agent?.active && !airlineSender) {
    await reject({
      providerEmailId: emailId,
      fromEmail,
      toEmail,
      subject,
      reason: 'unauthorized_sender',
      headers,
    });
    return { status: 'rejected' as const, reason: 'unauthorized_sender' };
  }

  const body = limpiar(emailBody(email));
  try {
    await prisma.claimMessage.create({
      data: {
        claimId: claim.id,
        direction: agent?.active ? ClaimMessageDirection.INBOUND : ClaimMessageDirection.OUTBOUND,
        status: ClaimMessageStatus.DELIVERED,
        senderEmail: fromEmail,
        body,
        providerEmailId: emailId,
        messageId,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return { status: 'duplicate' as const };
    }
    throw error;
  }

  return { status: 'created' as const, claimId: claim.id };
}
