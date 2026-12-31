import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  CopyCheck,
  CreditCard,
  Download,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  XCircle
} from 'lucide-react';
import { APP_ROUTES } from '../../constants/index.js';
import { bookingService, paymentService, ticketService } from '../../services/apiServices.js';
import { useToast } from '../../context/ToastContext.jsx';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { Breadcrumbs, StepIndicator } from '../../components/common/Breadcrumbs.jsx';
import { Button } from '../../components/common/Button.jsx';
import { Card } from '../../components/common/Card.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { ErrorAlert, SkeletonBlock } from '../../components/common/UiFeedback.jsx';
import { formatMoney, formatUtcDateTime, makeIdempotencyKey } from '../../utils/formatCurrency.js';
import { formatCountdownSeconds } from '../../utils/transitHelpers.js';

const STEPS = [
  { title: 'Select Seats', subtitle: 'Seats locked' },
  { title: 'Passenger Details', subtitle: 'Confirmed' },
  { title: 'Payment', subtitle: 'Verify transaction' },
  { title: 'Confirmation', subtitle: 'Digital tickets' }
];

export function PaymentStatusPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const bookingId = searchParams.get('bookingId');
  const paymentId = searchParams.get('paymentId');
  const toast = useToast();
  const [simulating, setSimulating] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [retryKey, setRetryKey] = useState(() => makeIdempotencyKey('pay'));
  async function retryPayment() {
    setRetrying(true);
    try {
      const result = await paymentService.initiatePayment({ bookingId, idempotencyKey: retryKey });
      setSearchParams({ bookingId, paymentId: result.payment.id }, { replace: true });
      setRetryKey(makeIdempotencyKey('pay'));
      await bookingQuery.refetch();
    } catch (err) {
      toast.error(err.message);
    } finally { setRetrying(false); }
  }
  const [lastWebhookNote, setLastWebhookNote] = useState('');
  const [lastSucceededEventId] = useState(() => makeIdempotencyKey('wh'));
  const [remainingSec, setRemainingSec] = useState(null);

  const bookingQuery = useQuery({
    queryKey: ['booking-detail', bookingId],
    queryFn: () => bookingService.getBookingById(bookingId),
    enabled: Boolean(bookingId),
    refetchInterval: (query) => {
      const b = query.state.data;
      if (!b) return 4000;
      const hasPendingTickets = (b.tickets || []).some((t) => t.status === 'PENDING_GENERATION');
      if (b.status === 'PENDING_PAYMENT' || (b.status === 'CONFIRMED' && (b.tickets?.length === 0 || hasPendingTickets))) {
        return 3000;
      }
      return false;
    }
  });

  const booking = bookingQuery.data;
  const resolvedPaymentId = paymentId || booking?.payments?.[0]?.id || null;

  const paymentQuery = useQuery({
    queryKey: ['payment-detail', resolvedPaymentId],
    queryFn: () => paymentService.getPaymentById(resolvedPaymentId),
    enabled: Boolean(resolvedPaymentId),
    refetchInterval: booking?.status === 'PENDING_PAYMENT' ? 3000 : false
  });

  const payment = paymentQuery.data || booking?.payments?.[0];

  useEffect(() => {
    if (!booking?.expiresAt || booking.status !== 'PENDING_PAYMENT') {
      setRemainingSec(null);
      return undefined;
    }
    const update = () => {
      const diff = Math.max(0, Math.floor((new Date(booking.expiresAt).getTime() - Date.now()) / 1000));
      setRemainingSec(diff);
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [booking?.expiresAt, booking?.status]);

  async function runSimulation(outcome, useSameEventId = false) {
    if (!payment?.id || simulating) return;
    setSimulating(true);
    try {
      const res = await paymentService.simulateWebhook(payment.id, {
        outcome,
        eventId: useSameEventId ? lastSucceededEventId : makeIdempotencyKey('wh')
      });
      if (res.duplicateIgnored) {
        setLastWebhookNote('Duplicate webhook received and ignored idempotently (zero duplicate tickets issued).');
        toast.info('Duplicate webhook safely ignored by backend idempotency guard.');
      } else if (res.reconciledAction === 'LATE_PAYMENT_ROUTED_TO_REFUND') {
        setLastWebhookNote('Reservation hold had expired before payment settled; safely routed to refund reconciliation.');
        toast.warning('Late payment safely routed to refund reconciliation.');
      } else {
        setLastWebhookNote(`Verified webhook processed: ${outcome}.`);
        if (outcome === 'SUCCEEDED') {
          toast.success('Payment verified and booking confirmed!');
        } else {
          toast.error('Payment marked failed.');
        }
      }
      await Promise.all([bookingQuery.refetch(), paymentQuery.refetch()]);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSimulating(false);
    }
  }

  async function handleDownloadPdf(ticket) {
    try {
      const info = await ticketService.getDownloadUrl(ticket.id);
      if (info.downloadUrl) {
        window.open(info.downloadUrl, '_blank', 'noopener,noreferrer');
      } else {
        const blob = await ticketService.downloadPdfBlob(ticket.id);
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      toast.error(err.message);
    }
  }

  if (bookingQuery.isLoading) {
    return (
      <PublicLayout>
        <SkeletonBlock rows={4} />
      </PublicLayout>
    );
  }

  if (bookingQuery.isError) {
    return (
      <PublicLayout>
        <ErrorAlert message={bookingQuery.error?.message} onRetry={bookingQuery.refetch} />
      </PublicLayout>
    );
  }

  const isConfirmed = booking?.status === 'CONFIRMED' && payment?.status === 'SUCCEEDED';
  const isExpired = booking?.status === 'EXPIRED' || remainingSec === 0;
  const isRefundPending = booking?.status === 'REFUND_PENDING';
  const isFailed = payment?.status === 'FAILED' && booking?.status === 'PENDING_PAYMENT';
  const ticketsReady = (booking?.tickets || []).length > 0;
  const ticketsGenerating =
    isConfirmed && (!ticketsReady || booking.tickets.some((t) => t.status === 'PENDING_GENERATION'));

  return (
    <PublicLayout>
      <Breadcrumbs
        items={[
          { label: 'Home', to: APP_ROUTES.HOME },
          { label: 'Bookings', to: APP_ROUTES.PASSENGER_BOOKINGS },
          { label: isConfirmed ? 'Confirmation' : 'Payment' }
        ]}
      />

      <div className="mb-6">
        <StepIndicator steps={STEPS} currentStep={isConfirmed ? 4 : 3} />
      </div>

      <div className="mx-auto max-w-4xl space-y-6">
        {/* Confirmation Banner when verified */}
        {isConfirmed && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.25 }}
            className="rounded-3xl border border-emerald-200 bg-emerald-50 p-6 sm:p-8"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-start gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#16A34A] text-white shadow-sm">
                  <CheckCircle2 className="h-6 w-6" />
                </span>
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#16A34A]">
                    Booking Confirmed
                  </span>
                  <h1 className="font-heading text-2xl font-bold text-[#0F172A]">
                    Your Trip Is Confirmed!
                  </h1>
                  <p className="mt-1 text-sm text-[#475569]">
                    Reference <strong className="font-mono text-[#0F172A]">{booking.bookingReference}</strong> &middot;{' '}
                    {booking.trip?.route?.originStation?.city} &rarr; {booking.trip?.route?.destinationStation?.city}
                  </p>
                </div>
              </div>
              <Link to={APP_ROUTES.PASSENGER_BOOKINGS}>
                <Button variant="secondary">Go to My Bookings</Button>
              </Link>
            </div>
          </motion.div>
        )}

        {/* Payment & Summary Card */}
        <Card
          title={isConfirmed ? 'Confirmed Booking & Payment Receipt' : `Complete Payment · ${booking?.bookingReference || ''}`}
          subtitle="Authoritative fare breakdown locked in PostgreSQL and verified via signed payment webhook."
          actions={<StatusBadge status={booking?.status || payment?.status} />}
        >
          {/* Countdown & Provider Summary */}
          <div className="grid gap-4 sm:grid-cols-3 text-sm">
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <p className="text-xs font-semibold text-[#64748B]">Booking Status</p>
              <div className="mt-1.5">
                <StatusBadge status={booking?.status} />
              </div>
              {remainingSec !== null && (
                <p className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#D97706]">
                  <Clock className="h-3.5 w-3.5" />
                  Hold expires in <span className="font-mono">{formatCountdownSeconds(remainingSec)}</span>
                </p>
              )}
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <p className="text-xs font-semibold text-[#64748B]">
                Payment ({payment?.provider ? payment.provider.toUpperCase() : 'PROVIDER'})
              </p>
              <div className="mt-1.5">
                <StatusBadge status={payment?.status || 'INITIATED'} />
              </div>
              <p className="mt-2 font-mono text-[11px] text-[#64748B] truncate">
                {payment?.paymentReference || '-'}
              </p>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-[#F0FDFA] p-4">
              <p className="text-xs font-semibold text-[#0F766E]">Server-Calculated Total</p>
              <p className="mt-1 font-heading text-2xl font-extrabold text-[#0F172A]">
                {formatMoney(booking?.totalAmountMinor ?? payment?.amountMinor, booking?.currency || payment?.currency)}
              </p>
              <p className="mt-1 text-xs text-[#475569]">
                Seats: <strong className="font-mono">{(booking?.bookingSeats || []).map((s) => s.seatNumber).join(', ') || '-'}</strong>
              </p>
            </div>
          </div>

          {/* Detailed Fare Breakdown & Passenger Info */}
          {booking && (
            <div className="mt-5 grid gap-4 sm:grid-cols-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs">
              <div className="space-y-1.5">
                <p className="font-bold uppercase tracking-wider text-[#64748B]">Trip &amp; Passenger</p>
                <p className="font-semibold text-[#0F172A]">{booking.passengerName}</p>
                <p className="text-[#475569]">{booking.passengerPhone} &middot; {booking.passengerEmail}</p>
                <p className="text-[#475569]">
                  Departs: <strong className="text-[#0F172A]">{formatUtcDateTime(booking.trip?.departureTime)}</strong>
                </p>
              </div>
              <div className="space-y-1.5">
                <p className="font-bold uppercase tracking-wider text-[#64748B]">Price Breakdown</p>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Base Fare ({booking.seatCount} seat{booking.seatCount > 1 ? 's' : ''})</span>
                  <span className="font-semibold">{formatMoney(booking.baseAmountMinor, booking.currency)}</span>
                </div>
                {Number(booking.discountAmountMinor) > 0 && (
                  <div className="flex justify-between text-[#16A34A]">
                    <span>Discount</span>
                    <span>-{formatMoney(booking.discountAmountMinor, booking.currency)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Platform Service Fee</span>
                  <span className="font-semibold">{formatMoney(booking.serviceFeeAmountMinor, booking.currency)}</span>
                </div>
                <div className="flex justify-between border-t border-[#E2E8F0] pt-1.5 font-bold text-[#0F172A]">
                  <span>Total</span>
                  <span>{formatMoney(booking.totalAmountMinor, booking.currency)}</span>
                </div>
              </div>
            </div>
          )}

          {booking?.status === 'PENDING_PAYMENT' && !isExpired && !paymentQuery.isLoading &&
            (isFailed || !resolvedPaymentId) && (
            <Button loading={retrying} onClick={retryPayment}>{isFailed ? 'Retry payment' : 'Start payment'}</Button>
          )}
          {/* Dedicated Payment State Banners */}
          {isFailed && (
            <div className="mt-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-900">
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626]" />
              <div>
                <p className="font-bold">Payment Failed</p>
                <p className="mt-0.5">
                  Your previous payment attempt did not succeed. Complete payment before the reservation hold expires.
                </p>
              </div>
            </div>
          )}

          {isExpired && !isConfirmed && !isRefundPending && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              <div className="flex items-start gap-2.5">
                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#D97706]" />
                <div>
                  <p className="font-bold">Reservation Hold Expired</p>
                  <p className="mt-0.5">Your 10-minute seat hold expired and seats were released back to inventory.</p>
                </div>
              </div>
              <Link to={APP_ROUTES.SEARCH}>
                <Button size="sm">Search Trips Again</Button>
              </Link>
            </div>
          )}

          {isRefundPending && (
            <div className="mt-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#D97706]" />
              <div>
                <p className="font-bold">Payment Settled After Hold Expiry — Refund Initiated</p>
                <p className="mt-0.5">
                  To prevent double booking, late payments are automatically routed to refund reconciliation. Track your refund in the Passenger Dashboard.
                </p>
              </div>
            </div>
          )}

          {/* Chapa Checkout Redirect (only if Chapa provider active) */}
          {payment?.provider === 'chapa' && payment?.metadata?.checkoutUrl && !isConfirmed && !isFailed && !isExpired && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#CCFBF1] bg-[#F0FDFA] p-5">
              <div className="flex items-start gap-3">
                <CreditCard className="mt-0.5 h-5 w-5 text-[#0F766E]" />
                <div>
                  <p className="text-sm font-bold text-[#0F172A]">Chapa Secure Checkout Ready</p>
                  <p className="text-xs text-[#64748B]">Complete payment on Chapa; confirmation updates automatically upon webhook verification.</p>
                </div>
              </div>
              <a
                href={payment.metadata.checkoutUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0D9488]"
              >
                Pay Now with Chapa
              </a>
            </div>
          )}

          {/* Local Mock Payment Simulator (Dev Mode) */}
          {payment?.provider === 'mock' && (
            <div className="mt-6 rounded-2xl border border-[#0D9488]/30 bg-[#F0FDFA] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-heading text-sm font-bold text-[#0F172A] flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#0F766E]" />
                    Payment Verification (Mock Development Gateway)
                  </h3>
                  <p className="mt-1 text-xs text-[#475569]">
                    Executes a genuine server-signed HMAC-SHA256 webhook against PostgreSQL without exposing secrets.
                  </p>
                </div>
                <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0F766E] border border-[#CCFBF1]">
                  Test Environment
                </span>
              </div>

              <div className="mt-4 flex flex-wrap gap-2.5">
                <Button
                  size="sm"
                  loading={simulating}
                  disabled={simulating}
                  onClick={() => runSimulation('SUCCEEDED', true)}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Simulate Success Webhook
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  disabled={simulating}
                  onClick={() => runSimulation('FAILED', false)}
                >
                  <XCircle className="h-4 w-4" />
                  Simulate Failed Payment
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={simulating}
                  onClick={() => runSimulation('SUCCEEDED', true)}
                >
                  <CopyCheck className="h-4 w-4" />
                  Replay Duplicate Webhook
                </Button>
              </div>
              {lastWebhookNote && (
                <p className="mt-3 text-xs font-semibold text-[#0F766E]">{lastWebhookNote}</p>
              )}
            </div>
          )}

          {/* Async Ticket Generation State */}
          {ticketsGenerating && (
            <div className="mt-6 flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-xs text-blue-900">
              <Loader2 className="h-4 w-4 animate-spin text-[#2563EB] shrink-0" />
              <span>
                Your booking is confirmed and your digital QR ticket PDF is being generated asynchronously. This page updates automatically.
              </span>
            </div>
          )}

          {/* Issued Digital Tickets */}
          {ticketsReady && (
            <div className="mt-6 space-y-3 border-t border-[#E2E8F0] pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-heading text-base font-bold text-[#0F172A]">Issued Digital Tickets</h3>
                <Link
                  to={APP_ROUTES.PASSENGER_TICKETS}
                  className="text-xs font-semibold text-[#0F766E] hover:underline"
                >
                  Open All My Tickets &rarr;
                </Link>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {booking.tickets.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-soft"
                  >
                    <div>
                      <p className="font-mono text-xs font-bold text-[#0F172A]">{t.ticketReference}</p>
                      <p className="mt-0.5 text-xs text-[#64748B]">
                        Seat <strong className="text-[#0F172A]">{t.seatNumber}</strong> &middot; {t.passengerName}
                      </p>
                      <div className="mt-1.5">
                        <StatusBadge status={t.status} />
                      </div>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Link
                        to={`/passenger/tickets/${t.id}`}
                        className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0D9488]"
                      >
                        <Ticket className="h-3.5 w-3.5" /> View Ticket
                      </Link>
                      {t.status !== 'REVOKED' && (
                        <button
                          type="button"
                          onClick={() => handleDownloadPdf(t)}
                          className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
                        >
                          <Download className="h-3.5 w-3.5" /> Download PDF
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>
    </PublicLayout>
  );
}
