import { env } from '../config/environment.js';
import { Payment, Booking, BusPass } from '../models/index.js';
import { s3Service } from '../integrations/aws/s3.service.js';
import { ticketService } from '../services/ticket/ticket.service.js';
import { generateReceiptPdfBuffer } from '../utils/pdfGenerator.js';
import { handler as receiptGeneratorHandler } from '../../../lambdas/receipt-generator/index.js';

export async function generateAndStoreReceiptPdf(paymentId) {
  const payment = await Payment.findByPk(paymentId);
  if (!payment || payment.receiptS3Key) return { skipped: true };

  const booking = payment.bookingId ? await Booking.findByPk(payment.bookingId) : null;
  const busPass = payment.busPassId ? await BusPass.findByPk(payment.busPassId) : null;

  const pdfBuffer = await generateReceiptPdfBuffer({ payment, booking, busPass });
  const key = `receipts/${payment.userId}/${payment.paymentReference}.pdf`;

  await s3Service.putObject({
    bucket: env.aws.s3TicketBucket,
    key,
    body: pdfBuffer,
    contentType: 'application/pdf'
  });

  await payment.update({ receiptS3Key: key });
  return { paymentId: payment.id, receiptS3Key: key };
}

export async function processBookingQueueMessage(envelope) {
  if (!envelope?.eventType) throw new Error('Invalid booking event');

  if (envelope?.eventType === 'BOOKING_CONFIRMED') {
    const ticketIds = envelope?.payload?.ticketIds || [];
    for (const ticketId of ticketIds) {
      await ticketService.generateTicketPdfAndStore(ticketId, {
        correlationId: envelope.correlationId
      });
    }
    if (envelope?.payload?.paymentId) {
      await receiptGeneratorHandler(envelope, {
        generateReceiptFn: generateAndStoreReceiptPdf
      });
    }
    return { generatedTickets: ticketIds.length };
  }

  if (envelope?.eventType === 'TICKET_REISSUED' && envelope?.aggregateId) {
    await ticketService.generateTicketPdfAndStore(envelope.aggregateId, {
      correlationId: envelope.correlationId
    });
    return { reissuedTicketId: envelope.aggregateId };
  }

  if (
    ['PASS_PURCHASED', 'PASS_RENEWED'].includes(envelope?.eventType) &&
    envelope?.payload?.paymentId
  ) {
    await receiptGeneratorHandler(envelope, {
      generateReceiptFn: generateAndStoreReceiptPdf
    });
    return { receiptForPassPayment: envelope.payload.paymentId };
  }

  return { acknowledged: envelope?.eventType || 'UNKNOWN' };
}
