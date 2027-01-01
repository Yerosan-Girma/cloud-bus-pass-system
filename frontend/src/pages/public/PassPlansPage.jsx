import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  CreditCard,
  Infinity as InfinityIcon,
  Route,
  Sparkles
} from 'lucide-react';
import { APP_ROUTES } from '../../constants/index.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { passService } from '../../services/apiServices.js';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { Breadcrumbs } from '../../components/common/Breadcrumbs.jsx';
import { Button } from '../../components/common/Button.jsx';
import { Card } from '../../components/common/Card.jsx';
import { FaqAccordion } from '../../components/common/RadixPrimitives.jsx';
import { EmptyState, ErrorAlert, SkeletonBlock } from '../../components/common/UiFeedback.jsx';
import { StaggerCard } from '../../components/feedback/MotionPrimitives.jsx';
import { formatMoney, makeIdempotencyKey } from '../../utils/formatCurrency.js';

const PLAN_TABS = [
  { value: '', label: 'All Plans' },
  { value: 'DAILY', label: 'Daily' },
  { value: 'WEEKLY', label: 'Weekly' },
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'ROUTE_SPECIFIC', label: 'Route-Specific' },
  { value: 'MULTI_RIDE', label: 'Multi-Ride' }
];

const PASS_FAQS = [
  {
    id: 'pf1',
    question: 'How do ON_PURCHASE vs ON_FIRST_USE activations work?',
    answer:
      'Plans set to ON_PURCHASE become active immediately once payment succeeds. Plans set to ON_FIRST_USE remain INACTIVE until you press Activate Pass in your Passenger Dashboard.'
  },
  {
    id: 'pf2',
    question: 'Can I renew an existing pass before or after expiration?',
    answer:
      'Yes. Renewing an active pass extends its validity window and tops up capped ride allowances automatically.'
  },
  {
    id: 'pf3',
    question: 'Are passes valid across all operators?',
    answer:
      'Operator-scoped passes apply to buses operated by that provider, and route-specific passes apply to the listed corridor.'
  }
];

export function PassPlansPage() {
  const [selectedType, setSelectedType] = useState('');
  const [buyingPlanId, setBuyingPlanId] = useState(null);
  const { isAuthenticated } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const { data: plans = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ['pass-plans', selectedType],
    queryFn: () => passService.listPlans(selectedType ? { planType: selectedType } : {})
  });

  // Compute lowest effective cost-per-day plan when at least 2 plans exist so "Best Value" is backed by real math
  const bestValuePlanId = useMemo(() => {
    if (plans.length < 2) return null;
    let best = null;
    let bestPerDay = Infinity;
    for (const p of plans) {
      const perDay = Number(p.priceMinor) / Math.max(1, Number(p.validityDays || 1));
      if (perDay < bestPerDay) {
        bestPerDay = perDay;
        best = p.id;
      }
    }
    return best;
  }, [plans]);

  async function handlePurchase(planId) {
    if (!isAuthenticated) {
      navigate(`${APP_ROUTES.LOGIN}?next=${encodeURIComponent(APP_ROUTES.PASSES)}`);
      return;
    }
    setBuyingPlanId(planId);
    try {
      const res = await passService.purchasePass({
        planId,
        idempotencyKey: makeIdempotencyKey('pass'),
      });
      if (res.payment?.status !== 'SUCCEEDED') {
        const url = res.payment?.metadata?.checkoutUrl;
        if (res.payment?.provider === 'chapa' && url && new URL(url).protocol === 'https:') {
          window.location.assign(url);
        } else toast.error('Payment is not confirmed. Check your payments before retrying.');
        return;
      }
      toast.success(`Pass ${res.busPass?.passReference} purchased!`);
      navigate(APP_ROUTES.PASSENGER_PASSES);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBuyingPlanId(null);
    }
  }

  return (
    <PublicLayout>
      <Breadcrumbs items={[{ label: 'Home', to: APP_ROUTES.HOME }, { label: 'Bus Passes' }]} />

      {/* Header */}
      <div className="rounded-3xl bg-[#0F172A] p-6 sm:p-10 text-white shadow-elevated">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0D9488]/25 px-3 py-1 text-xs font-semibold text-[#CCFBF1]">
          <CreditCard className="h-3.5 w-3.5" />
          Digital Bus Pass Plans
        </span>
        <h1 className="text-page-heading font-heading mt-3 text-white">
          Digital Bus Pass Plans
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-300">
          Commute smarter across Daily, Weekly, Monthly, Route-Specific, and Multi-Ride digital passes with instant QR boarding verification.
        </p>

        {/* Plan Type Filters */}
        <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Filter pass plan categories">
          {PLAN_TABS.map((tab) => (
            <button
              key={tab.value || 'ALL'}
              type="button"
              role="tab"
              aria-selected={selectedType === tab.value}
              onClick={() => setSelectedType(tab.value)}
              className={`min-h-[38px] rounded-xl px-4 py-1.5 text-xs font-semibold transition-colors ${
                selectedType === tab.value
                  ? 'bg-[#0D9488] text-white shadow-sm'
                  : 'border border-slate-700 bg-[#1E293B] text-slate-300 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Plans Grid */}
      <div className="mt-8">
        {isLoading && <SkeletonBlock rows={3} />}
        {isError && <ErrorAlert message={error?.message} onRetry={refetch} />}
        {!isLoading && !isError && plans.length === 0 && (
          <EmptyState
            icon={CreditCard}
            title="No bus pass plans available in this category"
            description="Select All Plans or another commuter category."
          />
        )}

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {plans.map((plan, idx) => {
            const isBestValue = plan.id === bestValuePlanId;
            const isMonthlyOrUnlimited = plan.planType === 'MONTHLY' || plan.maxRides == null;

            return (
              <StaggerCard key={plan.id} index={idx}>
                <article
                  className={`flex h-full flex-col justify-between rounded-2xl border p-6 transition-shadow hover:shadow-elevated ${
                    isBestValue
                      ? 'border-[#0D9488] bg-white ring-1 ring-[#0D9488]/30 shadow-soft'
                      : isMonthlyOrUnlimited
                        ? 'border-[#1E293B] bg-[#0F172A] text-white shadow-soft'
                        : 'border-[#E2E8F0] bg-white shadow-soft'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider ${
                          isMonthlyOrUnlimited && !isBestValue
                            ? 'bg-[#1E293B] text-[#2DD4BF]'
                            : 'bg-[#CCFBF1] text-[#0F766E]'
                        }`}
                      >
                        {plan.planType.replace('_', ' ')}
                      </span>

                      {isBestValue && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F59E0B] px-2.5 py-0.5 text-[11px] font-bold text-[#0F172A]">
                          <Sparkles className="h-3 w-3" /> Best Value / Day
                        </span>
                      )}
                    </div>

                    <h2
                      className={`mt-4 font-heading text-lg font-bold ${
                        isMonthlyOrUnlimited && !isBestValue ? 'text-white' : 'text-[#0F172A]'
                      }`}
                    >
                      {plan.name}
                    </h2>
                    <p
                      className={`mt-1 text-xs ${
                        isMonthlyOrUnlimited && !isBestValue ? 'text-slate-300' : 'text-[#64748B]'
                      }`}
                    >
                      {plan.operator?.name || 'Network-wide'} &middot; {plan.code}
                    </p>

                    <div className="mt-5 flex items-baseline gap-2">
                      <span
                        className={`font-heading text-3xl font-extrabold ${
                          isMonthlyOrUnlimited && !isBestValue ? 'text-white' : 'text-[#0F172A]'
                        }`}
                      >
                        {formatMoney(plan.priceMinor, plan.currency)}
                      </span>
                      <span
                        className={`text-xs ${
                          isMonthlyOrUnlimited && !isBestValue ? 'text-slate-300' : 'text-[#64748B]'
                        }`}
                      >
                        / {plan.validityDays} {plan.validityDays === 1 ? 'day' : 'days'}
                      </span>
                    </div>

                    <ul
                      className={`mt-5 space-y-2.5 border-t pt-4 text-xs ${
                        isMonthlyOrUnlimited && !isBestValue
                          ? 'border-slate-700 text-slate-200'
                          : 'border-[#E2E8F0] text-[#475569]'
                      }`}
                    >
                      <li className="flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-[#0D9488] shrink-0" />
                        Valid for {plan.validityDays} calendar day(s)
                      </li>
                      <li className="flex items-center gap-2">
                        {plan.maxRides ? (
                          <CheckCircle2 className="h-4 w-4 text-[#0D9488] shrink-0" />
                        ) : (
                          <InfinityIcon className="h-4 w-4 text-[#F59E0B] shrink-0" />
                        )}
                        {plan.maxRides ? `${plan.maxRides} eligible rides included` : 'Unlimited eligible rides'}
                      </li>
                      <li className="flex items-center gap-2">
                        <Route className="h-4 w-4 text-[#0D9488] shrink-0" />
                        {plan.route
                          ? `Route: ${plan.route.originStation?.city} → ${plan.route.destinationStation?.city}`
                          : 'Eligible across operator routes'}
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-[#0D9488] shrink-0" />
                        Activation: {plan.activationMode.replace(/_/g, ' ')}
                      </li>
                    </ul>
                  </div>

                  <div className="mt-6 space-y-2">
                    <Button
                      className="w-full"
                      variant={isMonthlyOrUnlimited && !isBestValue ? 'amber' : 'primary'}
                      loading={buyingPlanId === plan.id}
                      onClick={() => handlePurchase(plan.id)}
                    >
                      {buyingPlanId === plan.id ? 'Processing Purchase...' : 'Purchase Pass'}
                    </Button>
                    <Link
                      to={`/passes/${plan.id}`}
                      className={`inline-flex w-full items-center justify-center gap-1 py-1.5 text-xs font-semibold hover:underline ${
                        isMonthlyOrUnlimited && !isBestValue ? 'text-[#CCFBF1]' : 'text-[#0F766E]'
                      }`}
                    >
                      View Plan Details <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </article>
              </StaggerCard>
            );
          })}
        </div>
      </div>

      {/* Plan Comparison Matrix */}
      {plans.length > 0 && (
        <section className="mt-12">
          <Card title="Compare Pass Plans" subtitle="Side-by-side breakdown of validity, ride limits, and pricing.">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-left text-xs sm:text-sm">
                <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  <tr>
                    <th className="px-4 py-3">Plan</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Validity</th>
                    <th className="px-4 py-3">Rides</th>
                    <th className="px-4 py-3">Activation</th>
                    <th className="px-4 py-3">Price</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {plans.map((p) => (
                    <tr key={p.id} className="hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3 font-semibold text-[#0F172A]">{p.name}</td>
                      <td className="px-4 py-3 text-xs text-[#64748B]">{p.planType.replace('_', ' ')}</td>
                      <td className="px-4 py-3">{p.validityDays} days</td>
                      <td className="px-4 py-3">{p.maxRides ?? 'Unlimited'}</td>
                      <td className="px-4 py-3 text-xs">{p.activationMode.replace(/_/g, ' ')}</td>
                      <td className="px-4 py-3 font-bold text-[#0F766E]">
                        {formatMoney(p.priceMinor, p.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </section>
      )}

      {/* FAQ */}
      <section className="mt-10">
        <h2 className="text-section-heading font-heading mb-4 text-[#0F172A]">Bus Pass Questions</h2>
        <FaqAccordion items={PASS_FAQS} />
      </section>
    </PublicLayout>
  );
}
