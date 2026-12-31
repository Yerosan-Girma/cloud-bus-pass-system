import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { HTTP_STATUS } from '../constants/index.js';
import { paymentService } from '../services/payment/payment.service.js';

function buildActorContext(req) {
  return {
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
    correlationId: req.correlationId
  };
}

export const initiatePayment = asyncHandler(async (req, res) => {
  const result = await paymentService.initiatePayment(req.user, req.body, buildActorContext(req));
  return new ApiResponse({
    statusCode: result.idempotentReplay ? HTTP_STATUS.OK : HTTP_STATUS.CREATED,
    message: result.idempotentReplay ? 'Payment returned idempotently' : 'Payment initiated',
    data: result
  }).send(res);
});

export const handleWebhook = asyncHandler(async (req, res) => {
  const signature =
    req.get('x-webhook-signature') ||
    req.get('chapa-signature') ||
    req.get('x-chapa-signature') ||
    '';

  const result = await paymentService.processWebhook({
    rawBody: req.rawBody,
    payload: req.body,
    signature,
    correlationId: req.correlationId
  });

  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: result.duplicateIgnored ? 'Duplicate webhook ignored idempotently' : 'Webhook processed',
    data: result
  }).send(res);
});

export const simulateMockWebhook = asyncHandler(async (req, res) => {
  const result = await paymentService.simulateMockWebhook(
    req.user,
    req.params.id,
    req.body,
    buildActorContext(req)
  );
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: `Mock payment webhook processed (${req.body.outcome})`,
    data: result
  }).send(res);
});

export const getPaymentById = asyncHandler(async (req, res) => {
  const payment = await paymentService.getPaymentById(req.user, req.params.id);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Payment retrieved successfully',
    data: { payment }
  }).send(res);
});

export const getMyPayments = asyncHandler(async (req, res) => {
  const result = await paymentService.listMyPayments(req.user.id, req.query);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Payments retrieved successfully',
    data: result.items,
    meta: result.meta
  }).send(res);
});

export const requestRefund = asyncHandler(async (req, res) => {
  const refund = await paymentService.requestRefund(req.user, req.body, buildActorContext(req));
  return new ApiResponse({
    statusCode: HTTP_STATUS.CREATED,
    message: 'Refund request submitted',
    data: { refund }
  }).send(res);
});

export const getMyRefunds = asyncHandler(async (req, res) => {
  const result = await paymentService.listMyRefunds(req.user.id, req.query);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Refunds retrieved successfully',
    data: result.items,
    meta: result.meta
  }).send(res);
});

export const adminListRefunds = asyncHandler(async (req, res) => {
  const result = await paymentService.listAllRefunds(req.query);
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'All refunds retrieved',
    data: result.items,
    meta: result.meta
  }).send(res);
});

export const adminProcessRefund = asyncHandler(async (req, res) => {
  const refund = await paymentService.adminProcessRefund(
    req.user,
    req.params.id,
    req.body,
    buildActorContext(req)
  );
  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Refund processed',
    data: { refund }
  }).send(res);
});
