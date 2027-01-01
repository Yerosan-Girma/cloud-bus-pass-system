import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  CreditCard,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  Route,
  ShieldCheck,
  Smartphone,
  User
} from 'lucide-react';
import { APP_ROUTES } from '../../constants/index.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { passService } from '../../services/apiServices.js';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { Breadcrumbs, StepIndicator } from '../../components/common/Breadcrumbs.jsx';
import { Button } from '../../components/common/Button.jsx';
import { Card } from '../../components/common/Card.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { EmptyState, ErrorAlert, SkeletonBlock } from '../../components/common/UiFeedback.jsx';
import { formatDateShort, formatMoney, makeIdempotencyKey } from '../../utils/formatCurrency.js';

const PASS_CHECKOUT_STEPS = [
  { title: 'Select Pass', subtitle: 'Plan chosen' },
  { title: 'Review & Pay', subtitle: 'Method & terms' },
  { title: 'Payment', subtitle: 'Verify transaction' },
  { title: 'Pass Ready', subtitle: 'Digital QR pass' }
];

const PAYMENT_CHANNELS = [
  {
    id: 'telebirr',
    name: 'Telebirr Mobile Money',
    subtitle: 'Pay via Telebirr wallet push or reference verification',
    badge: 'Popular in ET',
    icon: Smartphone
  },
  {
    id: 'cbe_birr',
    name: 'CBE Birr',
    subtitle: 'Commercial Bank of Ethiopia mobile banking transfer',
    badge: 'Bank Wallet',
    icon: Building2
  },
  {
    id: 'card',
    name: 'Debit / Bank Card (Gateway)',
    subtitle: 'Standard card checkout (hosted Chapa or sandbox gateway)',
    badge: 'Card / Web',
    icon: CreditCard
  }
];

export function PassCheckoutPage() {
  const [searchParams] = useSearchParams();
  const planId = searchParams.get('planId');
  const renewPassId = searchParams.get('renewPassId');
  const isRenewal = Boolean(renewPassId);

  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();

  const [paymentMethod, setPaymentMethod] = useState('telebirr');
  const [confirmedTerms, setConfirmedTerms] = useState(true);
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const purchaseKey = useMemo(() => makeIdempotencyKey(isRenewal ? 'renew' : 'pass'), [isRenewal]);

  const plansQuery = useQuery({
    queryKey: ['pass-plans'],
    queryFn: () => passService.listPlans(),
    enabled: Boolean(planId) && !isRenewal
  });

  const renewPassQuery = useQuery({
    queryKey: ['pass-detail', renewPassId],
    queryFn: () => passService.getPassById(renewPassId),
    enabled: isRenewal
  });

  const existingPass = renewPassQuery.data || null;
  const plan = isRenewal
    ? existingPass?.plan || null
    : (plansQuery.data || []).find((p) => p.id === planId) || null;

  const isLoading = isRenewal ? renewPassQuery.isLoading : plansQuery.isLoading;
  const isError = isRenewal ? renewPassQuery.isError : plansQuery.isError;
  const loadError = isRenewal ? renewPassQuery.error : plansQuery.error;

  if (!planId && !renewPassId) {
    return (
      <PublicLayout>
        <EmptyState
          icon={CreditCard}
          title="No Bus Pass Selected"
          description="Select a Daily, Weekly, Monthly, Route-Specific, or Multi-Ride pass before proceeding to checkout."
          action={
            <Link to={APP_ROUTES.PASSES}>
              <Button>Browse Bus Pass Plans</Button>
            </Link>
          }
        />
      </PublicLayout>
    );
  }

  if (isLoading) {
    return (
      <PublicLayout>
        <SkeletonBlock rows={4} />
      </PublicLayout>
    );
  }

  if (isError) {
    return (
      <PublicLayout>
        <ErrorAlert
          message={loadError?.message}
          onRetry={isRenewal ? renewPassQuery.refetch : plansQuery.refetch}
        />
      </PublicLayout>
    );
  }

  if (!plan || (isRenewal && existingPass?.status === 'REVOKED')) {
    return (
      <PublicLayout>
        <EmptyState
          icon={CreditCard}
          title={existingPass?.status === 'REVOKED' ? 'Revoked Passes Cannot Be Renewed' : 'Bus Pass Plan Unavailable'}
          description="This pass plan may be archived or ineligible for checkout."
          action={
            <Link to={isRenewal ? APP_ROUTES.PASSENGER_PASSES : APP_ROUTES.PASSES}>
              <Button>{isRenewal ? 'Back to My Passes' : 'Browse Pass Plans'}</Button>
            </Link>
          }
        />
      </PublicLayout>
    );
  }

  async function handleCheckoutSubmit(event) {
    event.preventDefault();
    if (!confirmedTerms) {
      setSubmitError('Please confirm pass eligibility rules and authorize payment initiation.');
      return;
    }

    setSubmitError('');
    setSubmitting(true);
    try {
      const res = isRenewal
        ? await passService.renewPass(existingPass.id, {
            idempotencyKey: purchaseKey,
            simulateOutcome: 'PENDING'
          })
        : await passService.purchasePass({
            planId: plan.id,
            idempotencyKey: purchaseKey,
            simulateOutcome: 'PENDING'
          });

      const checkoutUrl = res.payment?.metadata?.checkoutUrl;
      if (res.payment?.provider === 'chapa' && checkoutUrl && res.payment?.status !== 'SUCCEEDED') {
        if (new URL(checkoutUrl).protocol === 'https:') {
          window.location.assign(checkoutUrl);
          return;
        }
      }

      toast.info(
        isRenewal
          ? 'Renewal invoice created. Complete payment verification to extend your pass.'
          : 'Pass order created. Complete payment to unlock your digital QR pass.'
      );

      navigate(
        `${APP_ROUTES.PAYMENT_STATUS}?passId=${encodeURIComponent(res.busPass.id)}&paymentId=${encodeURIComponent(res.payment.id)}&method=${encodeURIComponent(paymentMethod)}`,
        { replace: true }
      );
    } catch (err) {
      setSubmitError(err.message);
      toast.error(err.message, isRenewal ? 'Renewal Initiation Failed' : 'Pass Checkout Failed');
    } finally {
      setSubmitting(false);
    }
  }

  const routeLabel = plan.route
    ? `${plan.route.originStation?.city} → ${plan.route.destinationStation?.city}`
    : `All routes (${plan.operator?.name || 'participating operators'})`;

  return (
    <PublicLayout>
      <Breadcrumbs
        items={[
          { label: 'Home', to: APP_ROUTES.HOME },
          { label: 'Bus Passes', to: APP_ROUTES.PASSES },
          { label: isRenewal ? 'Pass Renewal Checkout' : 'Pass Checkout' }
        ]}
      />

      <div className="mb-6">
        <StepIndicator steps={PASS_CHECKOUT_STEPS} currentStep={2} />
      </div>

      <div className="mb-4">
        <Link
          to={isRenewal ? APP_ROUTES.PASSENGER_PASSES : `/passes/${plan.id}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#0F172A]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {isRenewal ? 'Back to My Bus Passes' : 'Back to Plan Details'}
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Card
            title={isRenewal ? 'Confirm Bus Pass Renewal' : 'Confirm Commuter Pass Order'}
            subtitle="Review the pass holder details and select your payment channel before completing verification."
          >
            <ErrorAlert message={submitError} title="Pass checkout could not proceed" />

            <form onSubmit={handleCheckoutSubmit} className="mt-4 space-y-5">
              {/* Authenticated Pass Holder Summary */}
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  Pass Holder (Verified Account)
                </p>
                <div className="mt-2.5 grid gap-2 text-xs sm:grid-cols-3">
                  <div className="flex items-center gap-2 text-[#0F172A]">
                    <User className="h-4 w-4 text-[#0D9488] shrink-0" />
                    <span className="font-semibold truncate">{user?.fullName || 'Passenger'}</span>
                  </div>
                  <div className="flex items-center gap-2 text-[#475569]">
                    <Mail className="h-4 w-4 text-[#0D9488] shrink-0" />
                    <span className="truncate">{user?.email || '-'}</span>
                  </div>
                  <div className="flex items-center gap-2 text-[#475569]">
                    <Phone className="h-4 w-4 text-[#0D9488] shrink-0" />
                    <span className="truncate">{user?.phone || 'Not listed'}</span>
                  </div>
                </div>
              </div>

              {/* Payment Method Selector */}
              <div>
                <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#0F172A]">
                  Payment Channel
                </p>
                <div className="space-y-2.5" role="radiogroup" aria-label="Payment Channel">
                  {PAYMENT_CHANNELS.map((channel) => {
                    const Icon = channel.icon;
                    const selected = paymentMethod === channel.id;
                    return (
                      <label
                        key={channel.id}
                        className={`flex cursor-pointer items-start justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                          selected
                            ? 'border-[#0D9488] bg-[#F0FDFA] ring-1 ring-[#0D9488]/30'
                            : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <input
                            type="radio"
                            name="pass-payment-channel"
                            value={channel.id}
                            checked={selected}
                            onChange={() => setPaymentMethod(channel.id)}
                            className="mt-1 h-4 w-4 text-[#0F766E] focus:ring-[#0D9488]"
                          />
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F172A]">
                                <Icon className="h-4 w-4 text-[#0F766E]" />
                                {channel.name}
                              </span>
                              <span className="rounded-full bg-[#CCFBF1] px-2 py-0.5 text-[10px] font-bold text-[#0F766E]">
                                {channel.badge}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-[#64748B]">{channel.subtitle}</p>
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Terms Confirmation */}
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <label className="flex items-start gap-2.5 text-xs text-[#475569] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmedTerms}
                    onChange={(e) => setConfirmedTerms(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0F766E] focus:ring-[#0D9488]"
                  />
                  <span>
                    I confirm this bus pass order ({routeLabel}) and authorize BusGo Cloud to create a
                    verifiable payment transaction at the authoritative plan price.
                  </span>
                </label>
              </div>

              <Button type="submit" size="lg" loading={submitting} className="w-full">
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>
                  {submitting
                    ? 'Initiating Pass Payment...'
                    : isRenewal
                      ? 'Confirm Renewal & Proceed to Payment'
                      : 'Confirm Pass & Proceed to Payment'}
                </span>
              </Button>
            </form>
          </Card>
        </div>

        {/* Summary Card */}
        <aside className="lg:col-span-5">
          <Card
            variant="elevated"
            title={isRenewal ? 'Renewal Summary' : 'Pass Summary'}
            className="sticky top-24"
          >
            <div className="space-y-4 text-xs sm:text-sm">
              <div className="rounded-xl bg-[#0F172A] p-4 text-white">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#2DD4BF]">
                    {isRenewal && <RefreshCw className="h-3 w-3" />}
                    {isRenewal ? 'Pass Renewal' : plan.planType.replace(/_/g, ' ')}
                  </span>
                  {existingPass && <StatusBadge status={existingPass.status} />}
                </div>
                <p className="mt-1.5 font-heading text-base font-bold">{plan.name}</p>
                {existingPass && (
                  <p className="mt-1 font-mono text-xs text-slate-300">
                    Pass Ref: {existingPass.passReference}
                  </p>
                )}
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[#64748B]">
                    <Route className="h-3.5 w-3.5 text-[#0D9488]" /> Scope
                  </span>
                  <span className="text-right font-semibold text-[#0F172A]">{routeLabel}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[#64748B]">
                    <Calendar className="h-3.5 w-3.5 text-[#0D9488]" /> Validity Added
                  </span>
                  <span className="font-semibold text-[#0F172A]">
                    {plan.validityDays} calendar day(s)
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[#64748B]">
                    <CreditCard className="h-3.5 w-3.5 text-[#F59E0B]" /> Ride Allowance
                  </span>
                  <span className="font-semibold text-[#0F172A]">
                    {plan.maxRides ? `+${plan.maxRides} rides` : 'Unlimited rides'}
                  </span>
                </div>
                {existingPass?.expiresAt && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#64748B]">Current Expiry</span>
                    <span className="font-semibold text-[#0F172A]">
                      {formatDateShort(existingPass.expiresAt)}
                    </span>
                  </div>
                )}
                {!isRenewal && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#64748B]">Activation Rule</span>
                    <span className="font-semibold text-[#0F172A]">
                      {plan.activationMode === 'ON_FIRST_USE'
                        ? 'Activate manually when needed'
                        : 'Activates upon payment'}
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-1.5 border-t border-[#E2E8F0] pt-3 text-xs">
                <div className="flex justify-between text-[#64748B]">
                  <span>Pass Plan Price</span>
                  <span>{formatMoney(plan.priceMinor, plan.currency)}</span>
                </div>
                <div className="flex justify-between text-[#64748B]">
                  <span>Platform Service Fee</span>
                  <span>{formatMoney(0, plan.currency)}</span>
                </div>
                <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-2">
                  <span className="font-heading font-bold text-[#0F172A]">Server-Verified Total</span>
                  <span className="font-heading text-xl font-extrabold text-[#0F766E]">
                    {formatMoney(plan.priceMinor, plan.currency)}
                  </span>
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-[#CCFBF1] bg-[#F0FDFA] p-3 text-[11px] text-[#0F766E]">
                <p className="flex items-center gap-1.5 font-semibold">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  Server-side price &amp; webhook verification
                </p>
                <p className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  Digital QR pass activates only after confirmed webhook settlement.
                </p>
              </div>
            </div>
          </Card>
        </aside>
      </div>
    </PublicLayout>
  );
}
