import { createHmac, timingSafeEqual } from 'crypto';

const MAX_AGE_SECONDS = 300;

function headerValue(headers: Record<string, unknown>, name: string) {
  const direct = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(direct)) return String(direct[0] ?? '');
  if (typeof direct === 'string') return direct;
  return '';
}

export function verifyResendWebhook(params: {
  rawBody: Buffer | string;
  headers: Record<string, unknown>;
  secret?: string;
  nowMs?: number;
}): boolean {
  const secret = params.secret ?? process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) return false;

  const msgId =
    headerValue(params.headers, 'svix-id') || headerValue(params.headers, 'webhook-id');
  const timestamp =
    headerValue(params.headers, 'svix-timestamp') ||
    headerValue(params.headers, 'webhook-timestamp');
  const signatureHeader =
    headerValue(params.headers, 'svix-signature') ||
    headerValue(params.headers, 'webhook-signature');

  if (!msgId || !timestamp || !signatureHeader) return false;

  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return false;
  const now = Math.floor((params.nowMs ?? Date.now()) / 1000);
  if (Math.abs(now - ts) > MAX_AGE_SECONDS) return false;

  const payload = Buffer.isBuffer(params.rawBody) ? params.rawBody.toString('utf8') : params.rawBody;
  const secretPart = secret.startsWith('whsec_') ? secret.slice('whsec_'.length) : secret;
  const key = Buffer.from(secretPart, 'base64');
  const expected = createHmac('sha256', key).update(`${msgId}.${timestamp}.${payload}`).digest('base64');

  const candidates = signatureHeader
    .split(' ')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => (part.startsWith('v1,') ? part.slice(3) : part));

  const expectedBuf = Buffer.from(expected);
  return candidates.some((candidate) => {
    const actual = Buffer.from(candidate);
    return actual.length === expectedBuf.length && timingSafeEqual(actual, expectedBuf);
  });
}
