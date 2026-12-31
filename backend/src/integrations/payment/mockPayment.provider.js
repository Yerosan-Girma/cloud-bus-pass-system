import crypto from 'node:crypto';
import { PaymentGatewayInterface } from './paymentGateway.interface.js';
import { generateId } from '../../utils/generateId.js';
import { PAYMENT_STATUS } from '../../constants/index.js';
import { env } from '../../config/environment.js';

export function signMockWebhookPayload(payload, secret = env.jwt.accessSecret) {
  const raw = typeof payload === 'string' ? payload : JSON.stringify(payload);
  return crypto.createHmac('sha256', secret).update(raw).digest('hex');
}

export class MockPaymentProvider extends PaymentGatewayInterface {
  constructor({ webhookSecret = env.jwt.accessSecret } = {}) {
    super();
    this.webhookSecret = webhookSecret;
  }

  async initializePayment({ paymentReference, amountMinor, currency, simulateOutcome = 'PENDING' }) {
    const providerTransactionRef = generateId('mocktx');
    const normalizedOutcome = String(simulateOutcome || 'PENDING').toUpperCase();

    return {
      provider: 'mock',
      paymentReference,
      providerTransactionRef,
      amountMinor,
      currency,
      status: normalizedOutcome === 'DELAYED' ? PAYMENT_STATUS.PENDING : PAYMENT_STATUS.INITIATED,
      checkoutUrl: `${env.frontendUrl}/payment/status?ref=${encodeURIComponent(paymentReference)}`,
      simulatedOutcome: normalizedOutcome
    };
  }

  async verifyPayment({ providerTransactionRef, amountMinor, currency, simulatedStatus = 'SUCCEEDED' }) {
    return {
      provider: 'mock',
      providerTransactionRef,
      amountMinor,
      currency,
      status: simulatedStatus,
      verifiedAt: new Date().toISOString()
    };
  }

  verifyWebhookSignature({ rawBody, payload, signature }) {
    if (!signature) return false;
    const expected = signMockWebhookPayload(rawBody || JSON.stringify(payload), this.webhookSecret);
    const sigBuf = Buffer.from(String(signature), 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length) return false;
    return crypto.timingSafeEqual(sigBuf, expBuf);
  }

  async refundPayment({ providerTransactionRef, amountMinor, currency, reason }) {
    return {
      provider: 'mock',
      providerRefundRef: generateId('mockrfd'),
      providerTransactionRef,
      amountMinor,
      currency,
      reason,
      status: PAYMENT_STATUS.REFUNDED,
      refundedAt: new Date().toISOString()
    };
  }
}
