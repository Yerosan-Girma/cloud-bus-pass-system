import { useLanguage } from '../../context/Language.jsx';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Armchair,
  CheckCircle2,
  Clock,
  CreditCard,
  Lock,
  MapPin,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Ticket
} from 'lucide-react';
import { APP_ROUTES } from '../../constants/index.js';
import { TRANSIT_IMAGES } from '../../assets/index.js';
import { passService, tripService } from '../../services/apiServices.js';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { TripBookingSearchBar } from '../../components/booking/TripBookingSearchBar.jsx';
import { RevealSection, StaggerCard } from '../../components/feedback/MotionPrimitives.jsx';
import { formatMoney } from '../../utils/formatCurrency.js';
import { formatDurationMinutes, getCorridorPhoto } from '../../utils/transitHelpers.js';

const BOOKING_STEPS = [
  {
    step: '01',
    icon: Search,
    title: 'Search your route',
    description: 'Pick your departure terminal, destination city, and preferred travel date.'
  },
  {
    step: '02',
    icon: Armchair,
    title: 'Select your bus and seat',
    description: 'View live coach seating layouts and lock your preferred seat instantly.'
  },
  {
    step: '03',
    icon: Lock,
    title: 'Complete secure payment',
    description: 'Pay transparently with server-verified ETB fares and no hidden surprises.'
  },
  {
    step: '04',
    icon: QrCode,
    title: 'Receive your digital ticket',
    description: 'Board immediately using your encrypted QR ticket and downloadable PDF.'
  }
];

const PLATFORM_BENEFITS = [
  {
    icon: ShieldCheck,
    title: 'Secure digital tickets',
    description: 'Tamper-resistant cryptographic QR boarding passes verified at every coach terminal.'
  },
  {
    icon: Ticket,
    title: 'Transparent pricing',
    description: 'Clear fare breakdown showing base fare, discounts, and service fees before you pay.'
  },
  {
    icon: Armchair,
    title: 'Real-time seat availability',
    description: 'Database row-level locks reserve your selected seats exclusively during checkout.'
  },
  {
    icon: Sparkles,
    title: 'Convenient online booking',
    description: 'Reserve intercity seats or renew commuter passes in minutes from mobile or desktop.'
  },
  {
    icon: RefreshCw,
    title: 'Recoverable tickets',
    description: 'Lost or replaced your phone? Sign in anytime to download PDFs or rotate QR security tokens.'
  },
  {
    icon: CheckCircle2,
    title: 'Reliable cloud-based service',
    description: 'Automated reservation protection, instant notifications, and durable S3 ticket storage.'
  }
];

export function HomePage() {
  const { t } = useLanguage();
  const { data: popularRoutes = [] } = useQuery({
    queryKey: ['popular-routes'],
    queryFn: () => tripService.getPopularRoutes(),
    retry: false
  });

  const { data: passPlans = [] } = useQuery({
    queryKey: ['pass-plans', 'featured'],
    queryFn: () => passService.listPlans(),
    retry: false
  });

  return (
    <PublicLayout fullBleedHero>
      {/* Hero Showcase + Search Overlay */}
      <section className="relative bg-[#0F172A] text-white">
        <div className="relative overflow-hidden">
          <img
            src={TRANSIT_IMAGES.heroCoach.src}
            srcSet={`${TRANSIT_IMAGES.heroCoach.srcSm} 768w, ${TRANSIT_IMAGES.heroCoach.src} 1440w`}
            sizes="100vw"
            alt={TRANSIT_IMAGES.heroCoach.alt}
            className="h-[460px] w-full object-cover object-center sm:h-[520px] lg:h-[560px]"
          />
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#0F172A]/95 via-[#0F172A]/75 to-[#0F766E]/45"
            aria-hidden="true"
          />

          <div className="absolute inset-0 flex items-center">
            <div className="mx-auto w-full max-w-7xl px-4 pb-16 sm:px-6 lg:pb-24">
              <div className="max-w-2xl">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-[#0F172A]/70 px-3.5 py-1.5 text-xs font-semibold text-[#CCFBF1] backdrop-blur-sm">
                  <span className="h-2 w-2 rounded-full bg-[#F59E0B]" aria-hidden="true" />
                  BusGo Cloud &middot; Digital Intercity Mobility
                </span>
                <h1 className="text-hero font-heading mt-4 text-white">
                  {t('Your Journey Starts Here.')}
                </h1>
                <p className="mt-4 max-w-xl text-sm text-slate-200 sm:text-base lg:text-lg leading-relaxed">
                  Book bus tickets, manage digital passes and travel confidently with a smarter transportation platform.
                </p>

                <div className="mt-6 flex flex-wrap gap-3">
                  <Link
                    to={APP_ROUTES.SEARCH}
                    className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#0F766E] px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#0D9488] transition-colors"
                  >
                    {t('Book a Trip')}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <Link
                    to={APP_ROUTES.PASSES}
                    className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-white/30 bg-[#0F172A]/60 px-5 py-3 text-sm font-semibold text-white backdrop-blur-sm hover:bg-white/15 transition-colors"
                  >
                    <CreditCard className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
                    Explore Bus Passes
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Anchored Booking Search Panel */}
        <div className="relative z-20 mx-auto -mt-16 max-w-7xl px-4 pb-10 sm:-mt-20 sm:px-6 lg:-mt-24">
          <TripBookingSearchBar />
        </div>
      </section>

      {/* Popular Routes Section */}
      <RevealSection className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">Intercity Network</span>
            <h2 className="text-section-heading font-heading mt-1 text-[#0F172A]">{t('Popular Routes')}</h2>
            <p className="mt-1 text-sm text-[#64748B]">
              Direct scheduled departures across key regional corridors with verified operators.
            </p>
          </div>
          <Link
            to={APP_ROUTES.SEARCH}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F766E] hover:text-[#0D9488]"
          >
            Browse all departures
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-7 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {popularRoutes.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center shadow-soft">
              <p className="font-heading text-base font-semibold text-[#0F172A]">
                Explore live coach departures
              </p>
              <p className="mt-1 text-sm text-[#64748B]">
                Search upcoming schedules to compare departure times, bus layouts, and ETB fares.
              </p>
              <Link
                to={APP_ROUTES.SEARCH}
                className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D9488]"
              >
                View Live Schedules <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            popularRoutes.map((route, idx) => {
              const activeFare = route.fareRules?.[0]?.versions?.[0];
              const photo = getCorridorPhoto(
                route.originStation?.city,
                route.destinationStation?.city,
                idx
              );

              return (
                <StaggerCard key={route.id} index={idx}>
                  <article className="group overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:shadow-elevated">
                    <div className="relative h-48 overflow-hidden bg-slate-200">
                      <img
                        src={photo.srcSm || photo.src}
                        alt={`${route.originStation?.city || ''} to ${route.destinationStation?.city || ''} corridor`}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <div
                        className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/80 via-[#0F172A]/20 to-transparent"
                        aria-hidden="true"
                      />
                      <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between text-white">
                        <div>
                          <span className="inline-block rounded-md bg-[#0F766E]/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                            {route.operator?.name || 'Verified Coach'}
                          </span>
                          <h3 className="mt-1 font-heading text-lg font-bold leading-snug">
                            {route.originStation?.city} &rarr; {route.destinationStation?.city}
                          </h3>
                        </div>
                      </div>
                    </div>

                    <div className="p-5">
                      <p className="text-xs font-medium text-[#64748B]">{route.name}</p>

                      <div className="mt-3 flex items-center justify-between border-t border-[#E2E8F0] pt-3 text-xs">
                        <div className="flex items-center gap-3 text-[#475569]">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-[#0D9488]" aria-hidden="true" />
                            {formatDurationMinutes(route.estimatedDurationMinutes)}
                          </span>
                          {route.distanceKm && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5 text-[#F59E0B]" aria-hidden="true" />
                              {Math.round(Number(route.distanceKm))} km
                            </span>
                          )}
                        </div>
                        <div className="text-right">
                          <span className="block text-[10px] uppercase tracking-wider text-[#64748B]">
                            From
                          </span>
                          <span className="font-heading text-sm font-bold text-[#0F172A]">
                            {activeFare
                              ? formatMoney(activeFare.finalFareMinor, activeFare.currency)
                              : 'View fares'}
                          </span>
                        </div>
                      </div>

                      <Link
                        to={`${APP_ROUTES.SEARCH}?origin=${encodeURIComponent(
                          route.originStation?.city || ''
                        )}&destination=${encodeURIComponent(route.destinationStation?.city || '')}`}
                        className="mt-4 inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#0D9488] hover:bg-[#F0FDFA] hover:text-[#0F766E]"
                      >
                        View Trips
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </article>
                </StaggerCard>
              );
            })
          )}
        </div>
      </RevealSection>

      {/* How It Works — 4 Step Flow */}
      <RevealSection className="border-y border-[#E2E8F0] bg-white py-12 lg:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">Simple Boarding Flow</span>
            <h2 className="text-section-heading font-heading mt-1 text-[#0F172A]">How BusGo Cloud Works</h2>
            <p className="mt-1 text-sm text-[#64748B]">
              Four fast, reliable steps from route discovery to verified digital boarding.
            </p>
          </div>

          <div className="relative mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {BOOKING_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="relative rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 transition-colors hover:border-[#0D9488]/40"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0F766E] text-white shadow-sm">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="font-mono text-xs font-bold text-[#F59E0B] bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200">
                      Step {item.step}
                    </span>
                  </div>
                  <h3 className="mt-4 font-heading text-base font-bold text-[#0F172A]">{item.title}</h3>
                  <p className="mt-1.5 text-xs sm:text-sm text-[#64748B] leading-relaxed">{item.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </RevealSection>

      {/* Digital Bus Pass Section */}
      <RevealSection className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-16">
        <div className="overflow-hidden rounded-3xl bg-[#0F172A] text-white shadow-elevated">
          <div className="grid gap-8 p-6 sm:p-10 lg:grid-cols-12 lg:items-center">
            <div className="space-y-4 lg:col-span-5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0D9488]/25 px-3 py-1 text-xs font-semibold text-[#CCFBF1]">
                <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                Digital Commuter Passes
              </span>
              <h2 className="text-section-heading font-heading text-white">
                Travel Smarter with Flexible Bus Passes
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Choose Daily, Weekly, Monthly, or Route-Specific commuter passes with instant QR boarding validation and automated ride tracking.
              </p>
              <div className="pt-2 flex flex-wrap gap-3">
                <Link
                  to={APP_ROUTES.PASSES}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0D9488] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#14B8A6] transition-colors"
                >
                  Compare All Pass Plans
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:col-span-7">
              {passPlans.slice(0, 4).map((plan) => (
                <Link
                  key={plan.id}
                  to={`/passes/${plan.id}`}
                  className="group rounded-2xl border border-slate-700/80 bg-[#1E293B] p-4 transition-all hover:border-[#0D9488] hover:bg-[#1E293B]/80"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-[#0F172A] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#2DD4BF]">
                      {plan.planType.replace('_', ' ')}
                    </span>
                    <span className="text-xs font-medium text-[#F59E0B]">
                      {plan.validityDays} {plan.validityDays === 1 ? 'day' : 'days'}
                    </span>
                  </div>
                  <h3 className="mt-2.5 font-heading text-sm font-bold text-white group-hover:text-[#CCFBF1]">
                    {plan.name}
                  </h3>
                  <div className="mt-3 flex items-baseline justify-between">
                    <span className="font-heading text-lg font-bold text-white">
                      {formatMoney(plan.priceMinor, plan.currency)}
                    </span>
                    <span className="text-[11px] text-slate-300">
                      {plan.maxRides ? `${plan.maxRides} rides` : 'Unlimited rides'}
                    </span>
                  </div>
                </Link>
              ))}
              {passPlans.length === 0 && (
                <div className="col-span-2 rounded-2xl border border-slate-700 bg-[#1E293B] p-6 text-sm text-slate-300">
                  Daily, Weekly, Monthly, Route-Specific, and Multi-Ride digital passes are available on our Pass Plans catalog.
                </div>
              )}
            </div>
          </div>
        </div>
      </RevealSection>

      {/* Platform Benefits */}
      <RevealSection className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        <div className="max-w-2xl">
          <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">Why Travelers Choose BusGo</span>
          <h2 className="text-section-heading font-heading mt-1 text-[#0F172A]">
            Built for Modern Transportation
          </h2>
        </div>

        <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {PLATFORM_BENEFITS.map((benefit) => {
            const Icon = benefit.icon;
            return (
              <div
                key={benefit.title}
                className="flex items-start gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-soft"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#CCFBF1] text-[#0F766E]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-heading text-base font-bold text-[#0F172A]">{benefit.title}</h3>
                  <p className="mt-1 text-xs sm:text-sm text-[#64748B] leading-relaxed">{benefit.description}</p>
                </div>
              </div>
            );
          })}
        </div>
      </RevealSection>
    </PublicLayout>
  );
}
