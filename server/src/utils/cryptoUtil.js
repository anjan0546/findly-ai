import crypto from 'crypto';

export function generateSecureToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function generateSixDigitOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

export function generateRecoveryId() {
  const part = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `REC-${part.slice(0, 4)}-${part.slice(4, 8)}`;
}

export function hashSecret(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function timingSafeEqualHex(hexA, hexB) {
  if (!hexA || !hexB || typeof hexA !== 'string' || typeof hexB !== 'string') {
    return false;
  }
  const bufA = Buffer.from(hexA, 'hex');
  const bufB = Buffer.from(hexB, 'hex');
  if (bufA.length !== bufB.length || bufA.length === 0) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}
