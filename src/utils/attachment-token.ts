import jwt from 'jsonwebtoken';

const SECRET = process.env.JWT_ACCESS_SECRET || 'default-access-secret';
const EXPIRES_IN = 15 * 60;

export function signAttachmentAccess(payload: { attachmentId: string; userId: string }) {
  const expiresAt = new Date(Date.now() + EXPIRES_IN * 1000);
  const token = jwt.sign(payload, SECRET, { expiresIn: EXPIRES_IN });
  return { token, expiresAt };
}

export function verifyAttachmentAccess(token: string) {
  try {
    return jwt.verify(token, SECRET) as { attachmentId: string; userId: string };
  } catch {
    return null;
  }
}
