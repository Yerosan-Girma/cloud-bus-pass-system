import crypto from 'node:crypto';
import { PaymentGatewayInterface } from './paymentGateway.interface.js';
import { PAYMENT_STATUS } from '../../constants/index.js';
import { env } from '../../config/environment.js';

/**
 * Optional Chapa payment provider adapter (configured via CHAPA_SECRET_KEY / CHAPA_WEBHOOK_SECRET).
 */
export class ChapaPaymentProvider extends PaymentGatewayInterface {
  constructor({
    secretKey = process.env.CHAPA_SECRET_KEY || '',
    webhookSecret = process.env.CHAPA_WEBHOOK_SECRET,
    baseUrl = process.env.CHAPA_API_URL || 'https://api.chapa.co/v1'
  } = {}) {
    super();
    this.secretKey = secretKey;
    this.webhookSecret = webhookSecret;
    this.baseUrl = baseUrl;
  }

  async initializePayment({ paymentReference, amountMinor, currency, email, fullName }) {
    if (!this.secretKey) {
      throw new Error('CHAPA_SECRET_KEY is required when PAYMENT_PROVIDER=chapa');
    }

    const amountMajor = (Number(amountMinor) / 100).toFixed(2);
    const response = await fetch(`${this.baseUrl}/transaction/initialize`, {
      method: 'POST',
      signal: AbortSignal.timeout(9000),
      headers: {
        Authorization: `Bearer ${this.secretKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        amount: amountMajor,
        currency,
        email,
        first_name: fullName,
        tx_ref: paymentReference,
        return_url: `${env.frontendUrl}/passenger/payments`
      })
    });

    const body = await response.json();
    if (!response.ok || body.status !== 'success') {
      throw new Error(body.message || 'Chapa initialization failed');
    }

    return {
      provider: 'chapa',
      paymentReference,
      providerTransactionRef: paymentReference,
      amountMinor,
      currency,
      status: PAYMENT_STATUS.INITIATED,
      checkoutUrl: body.data?.checkout_url || null
    };
  }

  async verifyPayment({ providerTransactionRef }) {
    if (!this.secretKey) {
      throw new Error('CHAPA_SECRET_KEY is required when PAYMENT_PROVIDER=chapa');
    }
    const response = await fetch(`${this.baseUrl}/transaction/verify/${encodeURIComponent(providerTransactionRef)}`, {
      signal: AbortSignal.timeout(7000),
      headers: { Authorization: `Bearer ${this.secretKey}` }
    });
    const body = await response.json();
    if (!response.ok || body.status !== 'success' || body.data?.tx_ref !== providerTransactionRef ||
        !body.data.currency || !Number.isFinite(Number(body.data.amount))) {
      throw new Error('Chapa verification incomplete');
    }
    const state = String(body.data.status).toLowerCase();
    return {
      provider: 'chapa',
      providerTransactionRef,
      amountMinor: Math.round(Number(body.data?.amount || 0) * 100),
      currency: body.data?.currency || 'ETB',
      status: state === 'success' ? PAYMENT_STATUS.SUCCEEDED :
        ['failed','cancelled'].includes(state) ? PAYMENT_STATUS.FAILED : PAYMENT_STATUS.PENDING,
      verifiedAt: new Date().toISOString()
    };
  }

  verifyWebhookSignature({ rawBody, payload, signature }) {
    if (!signature || !this.webhookSecret) return false;
    const raw = rawBody || JSON.stringify(payload);
    const expected = crypto.createHmac('sha256', this.webhookSecret).update(raw).digest('hex');
    const sigBuf = Buffer.from(String(signature), 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length) return false;
    return crypto.timingSafeEqual(sigBuf, expBuf);
  }

  async refundPayment({ providerTransactionRef, amountMinor, reason }) {
    const response = await fetch(this.baseUrl + '/refund/' + encodeURIComponent(providerTransactionRef), {
      method: 'POST',
      signal: AbortSignal.timeout(8000),
      headers: { Authorization: 'Bearer ' + this.secretKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: (amountMinor / 100).toFixed(2), reason })
    });
    const body = await response.json();
    if (!response.ok || body.status !== 'success' || !body.data?.ref_id) {
      throw new Error('Refund submission needs provider reconciliation');
    }
    return { providerRefundRef: body.data.ref_id, status: 'PROCESSING' };
  }

  async verifyRefund(providerRefundRef) {
    const response = await fetch(this.baseUrl + '/refund/' + encodeURIComponent(providerRefundRef) + '/verify', {
      signal: AbortSignal.timeout(8000),
      headers: { Authorization: 'Bearer ' + this.secretKey }
    });
    const body = await response.json();
    if (!response.ok || body.status !== 'success' || body.data?.ref_id !== providerRefundRef) {
      throw new Error('Refund could not be verified');
    }
    return {
      providerRefundRef,
      status: body.data.status === 'refunded' ? PAYMENT_STATUS.REFUNDED : 'PROCESSING'
    };
  }
}
