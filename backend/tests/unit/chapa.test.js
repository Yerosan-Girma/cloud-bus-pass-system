import { jest } from '@jest/globals';
import { ChapaPaymentProvider } from '../../src/integrations/payment/chapaPayment.provider.js';

const adapter = new ChapaPaymentProvider({ secretKey: 'test-only', baseUrl: 'https://example.invalid' });
afterEach(() => jest.restoreAllMocks());

test('refund submissions stay pending until the provider verifies completion', async () => {
  const respond = data => ({ ok: true, json: async () => ({ status: 'success', data }) });
  const fetch = jest.spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(respond({ ref_id: 'r1' }))
    .mockResolvedValueOnce(respond({ ref_id: 'r1', status: 'processing' }))
    .mockResolvedValueOnce(respond({ ref_id: 'r1', status: 'refunded' }));
  expect((await adapter.refundPayment({ providerTransactionRef: 'p1', amountMinor: 150 })).status).toBe('PROCESSING');
  expect(JSON.parse(fetch.mock.calls[0][1].body).amount).toBe('1.50');
  expect((await adapter.verifyRefund('r1')).status).toBe('PROCESSING');
  expect((await adapter.verifyRefund('r1')).status).toBe('REFUNDED');
});

test('verification requires the expected transaction reference', async () => {
  jest.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true, json: async () => ({ status: 'success', data: { status: 'success', tx_ref: 'other', currency: 'ETB', amount: 100 } })
  });
  await expect(adapter.verifyPayment({ providerTransactionRef: 'expected' })).rejects.toThrow('verification incomplete');
});
