import { createHmac, timingSafeEqual } from 'crypto';

const CLAIM_UUID =
  '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const SIGNATURE_HEX = '[a-f0-9]{16}';
const LOCAL_PART = new RegExp(`^claim-(${CLAIM_UUID})-(${SIGNATURE_HEX})$`, 'i');

function requiredSecret(secret?: string) {
  const value = secret ?? process.env.REPLY_ADDRESS_SECRET;
  if (!value) {
    throw new Error('REPLY_ADDRESS_SECRET is not configured');
  }
  return value;
}

function replyDomain(domain?: string) {
  const value = (domain ?? process.env.REPLY_DOMAIN ?? '').trim().toLowerCase();
  if (!value) {
    throw new Error('REPLY_DOMAIN is not configured');
  }
  return value.replace(/^@/, '');
}

export function signClaimId(claimId: string, secret?: string) {
  return createHmac('sha256', requiredSecret(secret)).update(claimId).digest('hex').slice(0, 16);
}

export function crearDireccionRespuesta(claimId: string, secret?: string, domain?: string) {
  const signature = signClaimId(claimId, secret);
  return `claim-${claimId}-${signature}@${replyDomain(domain)}`;
}

export const createReplyAddress = crearDireccionRespuesta;

function signaturesMatch(expected: string, actual: string) {
  const a = Buffer.from(expected.toLowerCase());
  const b = Buffer.from(actual.toLowerCase());
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function leerDireccionRespuesta(address: string, secret?: string): string | null {
  const local = address.split('@')[0]?.trim().toLowerCase();
  if (!local) return null;
  const match = local.match(LOCAL_PART);
  if (!match) return null;
  const claimId = match[1].toLowerCase();
  const provided = match[2].toLowerCase();
  try {
    const expected = signClaimId(claimId, secret);
    return signaturesMatch(expected, provided) ? claimId : null;
  } catch {
    return null;
  }
}

export const parseReplyAddress = leerDireccionRespuesta;
