export class PaymentGatewayInterface {
  async initializePayment(_input) {
    throw new Error('PaymentGatewayInterface.initializePayment() must be implemented');
  }

  async verifyPayment(_reference) {
    throw new Error('PaymentGatewayInterface.verifyPayment() must be implemented');
  }

  verifyWebhookSignature(_params) {
    throw new Error('PaymentGatewayInterface.verifyWebhookSignature() must be implemented');
  }

  async refundPayment(_input) {
    throw new Error('PaymentGatewayInterface.refundPayment() must be implemented');
  }
}
