import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { formatCurrency } from './currency.js';

function collectPdfBuffer(buildFn) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    Promise.resolve(buildFn(doc))
      .then(() => doc.end())
      .catch(reject);
  });
}

export async function generateTicketPdfBuffer({ ticket, booking, trip, qrToken }) {
  const qrBuffer = await QRCode.toBuffer(qrToken, {
    type: 'png',
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 180
  });

  return collectPdfBuffer((doc) => {
    doc.rect(0, 0, doc.page.width, 96).fill('#0f172a');
    doc.fillColor('#ffffff').fontSize(20).text('CLOUD BUS PASS SYSTEM', 48, 28);
    doc.fillColor('#94a3b8').fontSize(11).text('Verified Digital Boarding Ticket', 48, 56);

    doc.fillColor('#0f172a').fontSize(12);
    let y = 122;

    const origin = trip?.route?.originStation?.city || trip?.route?.originStation?.name || 'Origin';
    const destination =
      trip?.route?.destinationStation?.city || trip?.route?.destinationStation?.name || 'Destination';

    doc.fontSize(16).text(`${origin}  ->  ${destination}`, 48, y);
    y += 28;

    const rows = [
      ['Ticket Reference', ticket.ticketReference],
      ['Booking Reference', booking?.bookingReference || '-'],
      ['Passenger Name', ticket.passengerName],
      ['Seat Number', ticket.seatNumber],
      ['Status', ticket.status],
      ['Operator', trip?.operator?.name || '-'],
      ['Bus Plate / Model', `${trip?.bus?.plateNumber || '-'} (${trip?.bus?.model || 'Coach'})`],
      ['Departure (UTC)', trip?.departureTime ? new Date(trip.departureTime).toISOString() : '-'],
      ['Arrival (UTC)', trip?.arrivalTime ? new Date(trip.arrivalTime).toISOString() : '-'],
      ['Total Booking Fare', booking ? formatCurrency(booking.totalAmountMinor, booking.currency) : '-'],
      ['Reissue Count', String(ticket.reissueCount || 0)]
    ];

    doc.fontSize(10.5);
    for (const [label, value] of rows) {
      doc.fillColor('#475569').text(label, 48, y, { width: 150 });
      doc.fillColor('#0f172a').text(String(value), 205, y, { width: 220 });
      y += 22;
    }

    doc.image(qrBuffer, 405, 130, { width: 145 });
    doc.fillColor('#475569').fontSize(8.5).text('Scan with Inspector App', 405, 282, {
      width: 145,
      align: 'center'
    });

    doc
      .moveTo(48, 390)
      .lineTo(doc.page.width - 48, 390)
      .strokeColor('#cbd5e1')
      .stroke();

    doc
      .fillColor('#64748b')
      .fontSize(9)
      .text(
        'Security Notice: This QR token contains only a cryptographically signed validation reference. Identity and single-use validity are verified authoritatively in PostgreSQL.',
        48,
        406,
        { width: doc.page.width - 96 }
      );
  });
}

export async function generateReceiptPdfBuffer({ payment, booking = null, busPass = null }) {
  return collectPdfBuffer((doc) => {
    doc.rect(0, 0, doc.page.width, 84).fill('#065f46');
    doc.fillColor('#ffffff').fontSize(18).text('PAYMENT RECEIPT', 48, 28);
    doc.fillColor('#d1fae5').fontSize(10).text('Cloud Bus Pass & Ticket Booking System', 48, 52);

    let y = 116;
    const rows = [
      ['Payment Reference', payment.paymentReference],
      ['Provider Ref', payment.providerTransactionRef || '-'],
      ['Provider', String(payment.provider).toUpperCase()],
      ['Status', payment.status],
      ['Amount Paid', formatCurrency(payment.amountMinor, payment.currency)],
      ['Paid At (UTC)', payment.paidAt ? new Date(payment.paidAt).toISOString() : '-'],
      ['Booking Reference', booking?.bookingReference || '-'],
      ['Bus Pass Reference', busPass?.passReference || '-']
    ];

    doc.fontSize(11);
    for (const [label, value] of rows) {
      doc.fillColor('#475569').text(label, 48, y, { width: 160 });
      doc.fillColor('#0f172a').text(String(value), 220, y, { width: 300 });
      y += 24;
    }
  });
}

export async function generatePassPdfBuffer({ busPass, plan, user, qrToken }) {
  const qrBuffer = await QRCode.toBuffer(qrToken, {
    type: 'png',
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 170
  });

  return collectPdfBuffer((doc) => {
    doc.rect(0, 0, doc.page.width, 92).fill('#1e3a8a');
    doc.fillColor('#ffffff').fontSize(19).text('DIGITAL BUS PASS', 48, 26);
    doc.fillColor('#bfdbfe').fontSize(11).text(plan?.name || 'Commuter Pass', 48, 54);

    let y = 122;
    const rows = [
      ['Pass Reference', busPass.passReference],
      ['Plan Type', plan?.planType || '-'],
      ['Pass Holder', user?.fullName || '-'],
      ['Status', busPass.status],
      ['Remaining Rides', busPass.remainingRides == null ? 'Unlimited' : String(busPass.remainingRides)],
      ['Activated At', busPass.activatedAt ? new Date(busPass.activatedAt).toISOString() : 'Not activated'],
      ['Expires At', busPass.expiresAt ? new Date(busPass.expiresAt).toISOString() : 'Pending activation']
    ];

    doc.fontSize(11);
    for (const [label, value] of rows) {
      doc.fillColor('#475569').text(label, 48, y, { width: 150 });
      doc.fillColor('#0f172a').text(String(value), 205, y, { width: 200 });
      y += 24;
    }

    doc.image(qrBuffer, 405, 122, { width: 140 });
    doc
      .fillColor('#64748b')
      .fontSize(9)
      .text(
        'Note: A bus pass authorizes transit rides under plan terms and does not reserve a guaranteed intercity seat without a trip booking.',
        48,
        340,
        { width: doc.page.width - 96 }
      );
  });
}
