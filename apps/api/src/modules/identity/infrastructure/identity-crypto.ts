import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type { IdentityCrypto } from '../application/identity.ports';
import { hashPassword, verifyPassword } from './password';
export const sessionHash = (token: string) => createHash('sha256').update(token).digest('hex');
export const identityCrypto: IdentityCrypto = {
  token: () => randomBytes(32).toString('hex'),
  otpCode: () => randomInt(0, 1_000_000).toString().padStart(6, '0'),
  hashToken: sessionHash,
  equal: (left, right) => {
    const a = Buffer.from(left);
    const b = Buffer.from(right);
    return a.length === b.length && timingSafeEqual(a, b);
  },
  hashPassword,
  verifyPassword,
};
