import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Calendar, CheckCircle2, CreditCard, Route, ShieldCheck } from 'lucide-react';
import { APP_ROUTES } from '../../constants/index.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { passService } from '../../services/apiServices.js';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { Breadcrumbs } from '../../components/common/Breadcrumbs.jsx';
import { Button } from '../../components/common/Button.jsx';
import { Card } from '../../components/common/Card.jsx';
import { EmptyState, ErrorAlert, SkeletonBlock } from '../../components/common/UiFeedback.jsx';
import { formatMoney, makeIdempotencyKey } from '../../utils/formatCurrency.js';

export function PassDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const toast = useToast();
  const [purchasing, setPurchasing] = useState(false);

  const plansQuery = useQuery({
    queryKey: ['pass-plans', ''],
    queryFn: () => passService.listPlans()
  });

  if (plansQuery.isLoading) {
    return (
      <PublicLayout>
        <SkeletonBlock rows={4} />
      </PublicLayout>
    );
  }

  if (plansQuery.isError) {
    return (
      <PublicLayout>
        <ErrorAlert message={plansQuery.error?.message} onRetry={plansQuery.refetch} />
      </PublicLayout>
    );
  }

  const plan = (plansQuery.data || []).find((p) => p.id === id);

  if (!plan) {
    return (
      <PublicLayout>
        <EmptyState
          icon={CreditCard}
          title="Bus Pass Plan Not Found"
          description="This pass plan may have been archived or does not exist."
          action={
            <Link to={APP_ROUTES.PASSES}>
              <Button>View Available Pass Plans</Button>
            </Link>
          }
        />
      </PublicLayout>
    );
  }

  async function handlePurchase() {
    if (!isAuthenticated) {
      navigate(`${APP_ROUTES.LOGIN}?next=${encodeURIComponent(`/passes/${plan.id}`)}`);
      return;
    }
    setPurchasing(true);
    try {
      const res = await passService.purchasePass({
        planId: plan.id,
        idempotencyKey: makeIdempotencyKey('pass'),
      });
      if (res.payment?.status !== 'SUCCEEDED') {
        const url = res.payment?.metadata?.checkoutUrl;
        if (res.payment?.provider === 'chapa' && url && new URL(url).protocol === 'https:') {
          window.location.assign(url);
        } else toast.error('Payment is not confirmed. Check your payments before retrying.');
        return;
      }
      toast.success(`Bus pass ${res.busPass?.passReference} issued!`);
      navigate(APP_ROUTES.PASSENGER_PASSES);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPurchasing(false);
    }
  }

  return (
    <PublicLayout>
      <Breadcrumbs
        items={[
          { label: 'Home', to: APP_ROUTES.HOME },
          { label: 'Bus Passes', to: APP_ROUTES.PASSES },
          { label: plan.name }
        ]}
      />

      <div className="mb-4">
        <Link
          to={APP_ROUTES.PASSES}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#0F172A]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> All Pass Plans
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-6">
          <Card
            title={plan.name}
            subtitle={`${plan.planType.replace('_', ' ')} · Code ${plan.code}`}
          >
            <div className="grid gap-4 sm:grid-cols-2 text-xs">
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <span className="text-[#64748B] flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-[#0D9488]" /> Validity Window
                </span>
                <p className="mt-1 font-heading text-base font-bold text-[#0F172A]">
                  {plan.validityDays} calendar day(s)
                </p>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <span className="text-[#64748B] flex items-center gap-1">
                  <CreditCard className="h-3.5 w-3.5 text-[#F59E0B]" /> Ride Allowance
                </span>
                <p className="mt-1 font-heading text-base font-bold text-[#0F172A]">
                  {plan.maxRides ? `${plan.maxRides} rides` : 'Unlimited rides'}
                </p>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <span className="text-[#64748B] flex items-center gap-1">
                  <Route className="h-3.5 w-3.5 text-[#0D9488]" /> Eligible Routes
                </span>
                <p className="mt-1 font-heading text-sm font-bold text-[#0F172A]">
                  {plan.route
                    ? `${plan.route.originStation?.city} → ${plan.route.destinationStation?.city}`
                    : `All routes operated by ${plan.operator?.name || 'participating operators'}`}
                </p>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <span className="text-[#64748B] flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#0D9488]" /> Activation Rule
                </span>
                <p className="mt-1 font-heading text-sm font-bold text-[#0F172A]">
                  {plan.activationMode === 'ON_FIRST_USE' ? 'Starts when activated' : 'Active immediately on purchase'}
                </p>
              </div>
            </div>

            <div className="mt-5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs text-[#475569] space-y-2">
              <p className="font-bold text-[#0F172A]">Usage Restrictions &amp; Boarding Rules</p>
              <p className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0D9488]" />
                Passes are verified atomically against operator and route scope during inspector QR scans.
              </p>
              <p className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0D9488]" />
                Multi-ride deductions are protected by idempotency keys to prevent duplicate ride counts.
              </p>
            </div>
          </Card>
        </div>

        <aside className="lg:col-span-5">
          <Card variant="navy" title="Purchase Summary" subtitle="Instant QR pass delivery to your account">
            <div className="space-y-4">
              <div className="flex items-baseline justify-between border-b border-slate-700 pb-4">
                <span className="text-xs text-slate-300">Plan Price</span>
                <span className="font-heading text-3xl font-extrabold text-white">
                  {formatMoney(plan.priceMinor, plan.currency)}
                </span>
              </div>
              <Button
                variant="amber"
                size="lg"
                className="w-full"
                loading={purchasing}
                onClick={handlePurchase}
              >
                {isAuthenticated ? 'Purchase Bus Pass' : 'Sign in to Purchase'}
              </Button>
            </div>
          </Card>
        </aside>
      </div>
    </PublicLayout>
  );
}
