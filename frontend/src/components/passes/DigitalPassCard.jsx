import { QRCodeSVG } from 'qrcode.react';
import { Calendar, Clock, CreditCard, Lock, RefreshCw, Route, ShieldCheck, Zap } from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo.jsx';
import { StatusBadge } from '../common/StatusBadge.jsx';
import { Button } from '../common/Button.jsx';
import { formatDateShort, formatMoney } from '../../utils/formatCurrency.js';

export function DigitalPassCard({ busPass, onActivate, onRenew, onCompletePayment, busy = false }) {
  if (!busPass) return null;

  const plan = busPass.plan || {};
  const payments = busPass.payments || [];
  const latestPayment = payments[0] || null;
  const hasSucceededPayment =
    busPass.status !== 'INACTIVE' || payments.some((p) => p.status === 'SUCCEEDED');
  const paymentPending = busPass.status === 'INACTIVE' && !hasSucceededPayment;
  const maxRides = plan.maxRides;
  const remaining = busPass.remainingRides;
  const ridePercent =
    maxRides && remaining != null ? Math.max(0, Math.min(100, Math.round((remaining / maxRides) * 100))) : 100;

  let validityPercent = 100;
  if (busPass.activatedAt && busPass.expiresAt) {
    const totalMs = new Date(busPass.expiresAt).getTime() - new Date(busPass.activatedAt).getTime();
    const leftMs = Math.max(0, new Date(busPass.expiresAt).getTime() - Date.now());
    validityPercent = totalMs > 0 ? Math.max(0, Math.min(100, Math.round((leftMs / totalMs) * 100))) : 0;
  } else if (busPass.status === 'EXPIRED') {
    validityPercent = 0;
  }

  return (
    <article className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-soft">
      {/* Header Stripe */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-[#0F172A] to-[#1E293B] px-5 py-4 text-white">
        <div className="flex items-center gap-3">
          <BrandLogo variant="dark" compact />
          <span className="rounded-md bg-[#0D9488]/25 px-2 py-0.5 text-[11px] font-semibold text-[#CCFBF1]">
            {String(plan.planType || 'PASS').replace(/_/g, ' ')}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {paymentPending && (
            <StatusBadge status={latestPayment?.status || 'PENDING_PAYMENT'} />
          )}
          <StatusBadge status={busPass.status} />
        </div>
      </div>

      <div className="grid gap-5 p-5 sm:grid-cols-12 sm:items-center">
        <div className="space-y-3 sm:col-span-8">
          <div>
            <p className="font-mono text-xs font-semibold text-[#0F766E]">{busPass.passReference}</p>
            <h3 className="font-heading text-lg font-bold text-[#0F172A]">{plan.name || 'Commuter Pass'}</h3>
            <p className="text-xs text-[#64748B]">
              {plan.operator?.name || 'Network Eligible'}
              {plan.route
                ? ` · ${plan.route.originStation?.city} → ${plan.route.destinationStation?.city}`
                : ' · All operator routes'}
            </p>
          </div>

          {/* Validity & Rides Progress */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1 font-medium text-[#64748B]">
                  <CreditCard className="h-3.5 w-3.5 text-[#0D9488]" />
                  Ride Allowance
                </span>
                <span className="font-bold text-[#0F172A]">
                  {remaining == null ? 'Unlimited' : `${remaining} / ${maxRides || remaining}`}
                </span>
              </div>
              {remaining != null && (
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div className="h-full rounded-full bg-[#0D9488]" style={{ width: `${ridePercent}%` }} />
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1 font-medium text-[#64748B]">
                  <Calendar className="h-3.5 w-3.5 text-[#F59E0B]" />
                  Validity
                </span>
                <span className="font-bold text-[#0F172A]">
                  {busPass.expiresAt ? formatDateShort(busPass.expiresAt) : 'Upon activation'}
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div className="h-full rounded-full bg-[#F59E0B]" style={{ width: `${validityPercent}%` }} />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
            <span className="inline-flex items-center gap-1">
              <Route className="h-3.5 w-3.5 text-[#0D9488]" />
              {plan.validityDays ? `${plan.validityDays}-day term` : 'Active pass'} ·{' '}
              {plan.priceMinor ? formatMoney(plan.priceMinor, plan.currency) : ''}
            </span>
            <div className="flex flex-wrap gap-2">
              {paymentPending && onCompletePayment && (
                <Button size="sm" loading={busy} onClick={() => onCompletePayment(busPass)}>
                  <Lock className="h-3.5 w-3.5" />
                  {latestPayment?.status === 'FAILED' ? 'Retry Payment' : 'Complete Payment'}
                </Button>
              )}
              {!paymentPending && busPass.status === 'INACTIVE' && onActivate && (
                <Button size="sm" loading={busy} onClick={() => onActivate(busPass.id)}>
                  <Zap className="h-3.5 w-3.5" />
                  Activate Pass
                </Button>
              )}
              {!paymentPending && busPass.status !== 'REVOKED' && onRenew && (
                <Button size="sm" variant="outline" loading={busy} onClick={() => onRenew(busPass.id)}>
                  <RefreshCw className="h-3.5 w-3.5" />
                  Renew
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Pass QR Panel */}
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-3.5 sm:col-span-4 text-center">
          {paymentPending ? (
            <div className="flex flex-col items-center justify-center py-4 text-xs text-[#64748B]">
              <Clock className="h-8 w-8 text-[#D97706] mb-2" />
              <p className="font-semibold text-[#0F172A]">Awaiting Payment</p>
              <p className="mt-1 text-[11px]">
                Complete payment verification to unlock QR boarding.
              </p>
            </div>
          ) : busPass.qrToken ? (
            <>
              <QRCodeSVG value={busPass.qrToken} size={120} level="M" bgColor="#FFFFFF" fgColor="#0F172A" />
              <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B]">
                <ShieldCheck className="h-3 w-3 text-[#0D9488]" />
                Inspector QR
              </span>
            </>
          ) : busPass.qrDataUrl ? (
            <>
              <img src={busPass.qrDataUrl} alt={busPass.passReference} className="h-28 w-28" />
              <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B]">
                <ShieldCheck className="h-3 w-3 text-[#0D9488]" />
                Inspector QR
              </span>
            </>
          ) : (
            <span className="text-[11px] text-[#64748B]">QR unavailable</span>
          )}
        </div>
      </div>
    </article>
  );
}
