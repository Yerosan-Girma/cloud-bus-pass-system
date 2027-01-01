import { useLiveUpdates } from '../../services/useLiveUpdates.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Bus,
  CheckCircle2,
  Clock,
  Info,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck
} from 'lucide-react';
import { APP_ROUTES } from '../../constants/index.js';
import { tripService } from '../../services/apiServices.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { Breadcrumbs, StepIndicator } from '../../components/common/Breadcrumbs.jsx';
import { Button } from '../../components/common/Button.jsx';
import { Card } from '../../components/common/Card.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { ErrorAlert, SkeletonBlock } from '../../components/common/UiFeedback.jsx';
import { RouteTimeline } from '../../components/booking/RouteTimeline.jsx';
import { SeatLayoutPicker } from '../../components/booking/SeatLayoutPicker.jsx';
import { formatMoney, formatUtcDateTime } from '../../utils/formatCurrency.js';
import {
  extractAmenities,
  formatLayoutType,
  getCorridorPhoto
} from '../../utils/transitHelpers.js';

const CHECKOUT_STEPS = [
  { title: 'Select Seats', subtitle: 'Choose coach seats' },
  { title: 'Passenger Details', subtitle: 'Confirm traveler info' },
  { title: 'Payment', subtitle: 'Complete verified pay' },
  { title: 'Confirmation', subtitle: 'Receive QR ticket' }
];

export function TripDetailsPage() {
  const { id } = useParams();
  useLiveUpdates(id);
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);

  const tripQuery = useQuery({
    queryKey: ['trip-details', id],
    queryFn: () => tripService.getTripDetails(id)
  });

  const seatsQuery = useQuery({
    queryKey: ['trip-seats', id],
    queryFn: () => tripService.getTripSeats(id),
    refetchInterval: 10000
  });

  const toast = useToast();
  useEffect(() => {
    if (!seatsQuery.data?.seats) return;
    const available = new Set(seatsQuery.data.seats.filter(s => s.status === 'AVAILABLE').map(s => s.id));
    const kept = selectedSeats.filter(s => available.has(s.id));
    if (kept.length !== selectedSeats.length) {
      setSelectedSeats(kept);
      toast.error('A seat is no longer available. Please check your selection.');
    }
  }, [seatsQuery.data, selectedSeats, toast]);

  if (tripQuery.isLoading || seatsQuery.isLoading) {
    return (
      <PublicLayout>
        <SkeletonBlock rows={5} />
      </PublicLayout>
    );
  }

  if (tripQuery.isError || seatsQuery.isError) {
    return (
      <PublicLayout>
        <ErrorAlert
          message={tripQuery.error?.message || seatsQuery.error?.message}
          onRetry={() => {
            tripQuery.refetch();
            seatsQuery.refetch();
          }}
        />
      </PublicLayout>
    );
  }

  const trip = tripQuery.data;
  const seatMap = seatsQuery.data;
  const fareRules = trip?.route?.fareRules || [];
  const amenities = extractAmenities(trip?.bus?.amenities);
  const heroPhoto = getCorridorPhoto(
    trip?.route?.originStation?.city,
    trip?.route?.destinationStation?.city
  );
  const requestedCount = location.state?.requestedSeats || null;

  function findUnitFare(seatType) {
    const exact = fareRules.find((r) => r.seatType === seatType)?.versions?.[0];
    const regular = fareRules.find((r) => r.seatType === 'REGULAR')?.versions?.[0];
    return exact || regular || null;
  }

  function toggleSeat(seat) {
    setSelectedSeats((prev) => {
      const exists = prev.some((s) => s.id === seat.id);
      if (exists) return prev.filter((s) => s.id !== seat.id);
      if (prev.length >= 10) return prev;
      return [...prev, seat];
    });
  }

  const estimatedTotalMinor = selectedSeats.reduce((sum, s) => {
    const fare = findUnitFare(s.seatType);
    return sum + Number(fare?.finalFareMinor || 0);
  }, 0);

  function proceedToCheckout() {
    if (!isAuthenticated) {
      navigate(`${APP_ROUTES.LOGIN}?next=${encodeURIComponent(`/trips/${id}`)}`);
      return;
    }
    if (selectedSeats.length === 0) return;
    navigate(APP_ROUTES.CHECKOUT, {
      state: {
        trip,
        selectedSeats,
        estimatedTotalMinor
      }
    });
  }

  return (
    <PublicLayout>
      <Breadcrumbs
        items={[
          { label: 'Home', to: APP_ROUTES.HOME },
          { label: 'Book a Trip', to: APP_ROUTES.SEARCH },
          { label: `${trip.route?.originStation?.city} → ${trip.route?.destinationStation?.city}` }
        ]}
      />

      <div className="mb-5">
        <StepIndicator steps={CHECKOUT_STEPS} currentStep={1} />
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link
          to={APP_ROUTES.SEARCH}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#0F172A]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Search Results
        </Link>

        <button
          type="button"
          onClick={() => seatsQuery.refetch()}
          disabled={seatsQuery.isFetching}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
        >
          <RefreshCw className={`h-3.5 w-3.5 text-[#0D9488] ${seatsQuery.isFetching ? 'animate-spin' : ''}`} />
          Refresh Live Seats
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: Trip Details + Seat Map */}
        <div className="space-y-6 lg:col-span-8">
          {/* Trip Overview Card */}
          <Card padding="none" className="overflow-hidden">
            <div className="relative h-48 sm:h-56 bg-[#0F172A]">
              <img
                src={heroPhoto.src}
                alt={heroPhoto.alt}
                className="h-full w-full object-cover opacity-80"
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/95 via-[#0F172A]/40 to-transparent"
                aria-hidden="true"
              />
              <div className="absolute bottom-4 left-5 right-5 flex flex-wrap items-end justify-between gap-3 text-white">
                <div>
                  <span className="inline-block rounded-md bg-[#0D9488] px-2.5 py-0.5 text-[11px] font-bold">
                    {trip.operator?.name}
                  </span>
                  <h1 className="mt-1.5 font-heading text-xl sm:text-2xl font-bold">
                    {trip.route?.originStation?.city} &rarr; {trip.route?.destinationStation?.city}
                  </h1>
                  <p className="text-xs text-slate-200">
                    {trip.bus?.model} &middot; Plate {trip.bus?.plateNumber} &middot; {formatLayoutType(trip.bus?.seatLayoutType)}
                  </p>
                </div>
                <StatusBadge status={trip.status} />
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-5">
              <RouteTimeline
                originCity={trip.route?.originStation?.city}
                originStation={trip.route?.originStation?.name}
                destinationCity={trip.route?.destinationStation?.city}
                destinationStation={trip.route?.destinationStation?.name}
                departureTime={trip.departureTime}
                arrivalTime={trip.arrivalTime}
                distanceKm={trip.route?.distanceKm}
                durationMinutes={trip.route?.estimatedDurationMinutes}
              />

              {/* Station & Coach Details */}
              <div className="grid gap-3 sm:grid-cols-3 text-xs border-t border-[#E2E8F0] pt-4">
                <div className="rounded-xl bg-[#F8FAFC] p-3 border border-[#E2E8F0]">
                  <p className="font-semibold text-[#64748B] flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-[#0D9488]" /> Boarding Station
                  </p>
                  <p className="mt-1 font-bold text-[#0F172A]">{trip.route?.originStation?.name}</p>
                  {trip.route?.originStation?.address && (
                    <p className="text-[#64748B]">{trip.route.originStation.address}</p>
                  )}
                </div>
                <div className="rounded-xl bg-[#F8FAFC] p-3 border border-[#E2E8F0]">
                  <p className="font-semibold text-[#64748B] flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-[#F59E0B]" /> Destination Station
                  </p>
                  <p className="mt-1 font-bold text-[#0F172A]">{trip.route?.destinationStation?.name}</p>
                  {trip.route?.destinationStation?.address && (
                    <p className="text-[#64748B]">{trip.route.destinationStation.address}</p>
                  )}
                </div>
                <div className="rounded-xl bg-[#F8FAFC] p-3 border border-[#E2E8F0]">
                  <p className="font-semibold text-[#64748B] flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5 text-[#0D9488]" /> Operator Dispatch
                  </p>
                  <p className="mt-1 font-bold text-[#0F172A]">{trip.operator?.name}</p>
                  <p className="text-[#64748B]">{trip.operator?.contactPhone || 'Verified operator'}</p>
                </div>
              </div>

              {/* Amenities & Policies */}
              {amenities.length > 0 && (
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#64748B] mb-2">
                    Verified Coach Amenities
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    {amenities.map((am) => (
                      <span
                        key={am.key}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0F172A]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#0D9488]" />
                        {am.label}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs text-[#475569] space-y-1.5">
                <p className="font-bold text-[#0F172A] flex items-center gap-1.5">
                  <Info className="h-3.5 w-3.5 text-[#0D9488]" /> Booking &amp; Cancellation Policy
                </p>
                <p>
                  &bull; Seat reservations are held exclusively for 10 minutes upon starting checkout.
                </p>
                <p>
                  &bull; Confirmed bookings may be cancelled and submitted for refund prior to scheduled departure ({formatUtcDateTime(trip.departureTime)}).
                </p>
              </div>
            </div>
          </Card>

          {/* Interactive Bus Seat Selection */}
          <Card
            title="Select Your Seats"
            subtitle={
              requestedCount
                ? `You searched for ${requestedCount} ${requestedCount === 1 ? 'seat' : 'seats'} · ${seatMap?.availableSeats ?? trip.availableSeats} currently available.`
                : `${seatMap?.availableSeats ?? trip.availableSeats} seats currently open on this departure.`
            }
          >
            <SeatLayoutPicker
              seats={seatMap?.seats || []}
              layoutType={trip.bus?.seatLayoutType}
              selectedSeatIds={selectedSeats.map((s) => s.id)}
              onToggleSeat={toggleSeat}
            />
          </Card>
        </div>

        {/* Right Column: Desktop Booking Summary */}
        <aside className="lg:col-span-4">
          <div className="sticky top-24 space-y-4">
            <Card
              variant="elevated"
              title="Booking Summary"
              subtitle="Final booking total is calculated on the server when seats are locked."
            >
              <div className="space-y-4 text-sm">
                <div className="rounded-xl bg-[#F8FAFC] p-3.5 text-xs space-y-1.5 border border-[#E2E8F0]">
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Route</span>
                    <span className="font-semibold text-[#0F172A]">
                      {trip.route?.originStation?.city} &rarr; {trip.route?.destinationStation?.city}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Departure</span>
                    <span className="font-semibold text-[#0F172A]">
                      {formatUtcDateTime(trip.departureTime)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Selected Seats ({selectedSeats.length})</span>
                    <span className="font-mono font-bold text-[#0F766E]">
                      {selectedSeats.length > 0 ? selectedSeats.map((s) => s.seatNumber).join(', ') : 'None yet'}
                    </span>
                  </div>
                </div>

                {/* Active Fare Rules Breakdown */}
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Published Fare Rules</p>
                  {fareRules.map((rule) => {
                    const ver = rule.versions?.[0];
                    if (!ver) return null;
                    return (
                      <div key={rule.id} className="rounded-xl border border-[#E2E8F0] bg-white p-3 text-xs">
                        <div className="flex items-center justify-between font-bold text-[#0F172A]">
                          <span>{rule.seatType} Seat (v{ver.versionNumber})</span>
                          <span>{formatMoney(ver.finalFareMinor, ver.currency)}</span>
                        </div>
                        <p className="mt-1 text-[11px] text-[#64748B]">
                          Base {formatMoney(ver.baseFareMinor, ver.currency)}
                          {Number(ver.discountMinor) > 0
                            ? ` − Discount ${formatMoney(ver.discountMinor, ver.currency)}`
                            : ''}
                          {` + Fee ${formatMoney(ver.serviceFeeMinor, ver.currency)}`}
                        </p>
                      </div>
                    );
                  })}
                </div>

                <div className="border-t border-[#E2E8F0] pt-3 flex items-center justify-between">
                  <span className="font-heading font-bold text-[#0F172A]">Estimated Total</span>
                  <span className="font-heading text-xl font-extrabold text-[#0F766E]">
                    {formatMoney(estimatedTotalMinor)}
                  </span>
                </div>

                <Button
                  size="lg"
                  disabled={isAuthenticated && selectedSeats.length === 0}
                  onClick={proceedToCheckout}
                  className="w-full"
                >
                  <span>{isAuthenticated ? 'Continue to Checkout' : 'Sign in to Reserve Seats'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>

                <div className="space-y-1.5 text-[11px] text-[#64748B]">
                  <p className="flex items-start gap-1.5">
                    <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />
                    Selecting seats here does not hold them until you confirm checkout.
                  </p>
                  <p className="flex items-start gap-1.5">
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0D9488]" />
                    Row-level database locking guarantees no duplicate seat assignment.
                  </p>
                </div>
              </div>
            </Card>
          </div>
        </aside>
      </div>

      {/* Mobile Sticky Bottom Checkout Bar */}
      {selectedSeats.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E2E8F0] bg-white px-4 py-3 shadow-elevated lg:hidden">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setMobileSummaryOpen((v) => !v)}
              className="text-left"
            >
              <p className="text-xs font-semibold text-[#0F766E]">
                Seats: {selectedSeats.map((s) => s.seatNumber).join(', ')}
              </p>
              <p className="font-heading text-base font-bold text-[#0F172A]">
                {formatMoney(estimatedTotalMinor)}
              </p>
            </button>
            <Button onClick={proceedToCheckout}>
              {isAuthenticated ? 'Checkout' : 'Sign in'}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
          {mobileSummaryOpen && (
            <p className="mt-2 border-t border-[#E2E8F0] pt-2 text-[11px] text-[#64748B]">
              <Bus className="mr-1 inline h-3 w-3" />
              10-minute reservation hold starts after passenger confirmation.
            </p>
          )}
        </div>
      )}
    </PublicLayout>
  );
}
