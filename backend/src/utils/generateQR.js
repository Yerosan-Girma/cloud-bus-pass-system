import crypto from 'node:crypto';
import QRCode from 'qrcode';

/**
 * Create an HMAC-signed QR payload to prevent ticket duplication or tampering.
 */
export function signQrPayload(payload, secret) {
  if (!secret) {
    throw new Error('QR signing secret is required');
  }
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${signature}`;
}

export function verifyQrPayload(token, secret) {
  if (!token || !secret || !token.includes('.')) {
    return { valid: false, reason: 'Malformed QR token' };
  }
  const [encoded, signature] = token.split('.');
  const expected = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);

  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false, reason: 'Invalid QR signature' };
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    return { valid: true, payload: parsed };
  } catch {
    return { valid: false, reason: 'Corrupted QR payload' };
  }
}

export async function generateQRDataUrl(text) {
  return QRCode.toDataURL(text, { errorCorrectionLevel: 'M', margin: 2, width: 256 });
}
