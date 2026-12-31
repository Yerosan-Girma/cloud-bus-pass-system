import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Bus,
  ChevronDown,
  ChevronUp,
  Filter,
  RotateCcw,
  SlidersHorizontal,
  Users
} from 'lucide-react';
import { APP_ROUTES } from '../../constants/index.js';
import { tripService } from '../../services/apiServices.js';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { Breadcrumbs } from '../../components/common/Breadcrumbs.jsx';
import { Button } from '../../components/common/Button.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { Drawer } from '../../components/common/RadixPrimitives.jsx';
import { EmptyState, ErrorAlert, TripCardSkeleton } from '../../components/common/UiFeedback.jsx';
import { TripBookingSearchBar } from '../../components/booking/TripBookingSearchBar.jsx';
import { RouteTimeline } from '../../components/booking/RouteTimeline.jsx';
import { StaggerCard } from '../../components/feedback/MotionPrimitives.jsx';
import { formatMoney } from '../../utils/formatCurrency.js';
import {
  calcDurationMinutes,
  extractAmenities,
  formatLayoutType,
  getCorridorPhoto
} from '../../utils/transitHelpers.js';

function getLowestFare(trip) {
  const versions = (trip.route?.fareRules || []).flatMap((r) => r.versions || []);
  if (!versions.length) return null;
  return versions.reduce(
    (min, v) => (Number(v.finalFareMinor) < Number(min.finalFareMinor) ? v : min),
    versions[0]
  );
}

export function SearchTripsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [showModifySearch, setShowModifySearch] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Client-side + server-synced filter state
  const [departurePeriod, setDeparturePeriod] = useState(searchParams.get('departurePeriod') || '');
  const [maxPriceEtb, setMaxPriceEtb] = useState(searchParams.get('maxPriceEtb') || '');
  const [selectedOperator, setSelectedOperator] = useState('');
  const [selectedLayout, setSelectedLayout] = useState('');
  const [selectedAmenities, setSelectedAmenities] = useState([]);
  const [sortBy, setSortBy] = useState('earliest');

  const origin = searchParams.get('origin') || '';
  const destination = searchParams.get('destination') || '';
  const travelDate = searchParams.get('travelDate') || '';
  const minSeats = searchParams.get('minSeats') || '1';
  const page = Number(searchParams.get('page') || 1);

  const serverQuery = useMemo(() => {
    const q = {
      origin,
      destination,
      travelDate,
      minSeats,
      departurePeriod,
      page: String(page),
      limit: '20'
    };
    if (maxPriceEtb && Number(maxPriceEtb) > 0) {
      q.maxPriceMinor = String(Math.round(Number(maxPriceEtb) * 100));
    }
    return Object.fromEntries(Object.entries(q).filter(([, v]) => v !== '' && v != null));
  }, [origin, destination, travelDate, minSeats, departurePeriod, maxPriceEtb, page]);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['trips-search', serverQuery],
    queryFn: () => tripService.searchTrips(serverQuery)
  });

  const rawTrips = useMemo(() => data?.data || [], [data]);

  const operatorOptions = useMemo(() => {
    const map = new Map();
    for (const t of rawTrips) {
      if (t.operator?.id) map.set(t.operator.id, t.operator.name);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [rawTrips]);

  const filteredAndSortedTrips = useMemo(() => {
    let list = [...rawTrips];

    if (selectedOperator) {
      list = list.filter((t) => t.operator?.id === selectedOperator);
    }
    if (selectedLayout) {
      list = list.filter((t) => t.bus?.seatLayoutType === selectedLayout);
    }
    if (selectedAmenities.length > 0) {
      list = list.filter((t) =>
        selectedAmenities.every((key) => Boolean(t.bus?.amenities?.[key]))
      );
    }

    list.sort((a, b) => {
      if (sortBy === 'lowest_price') {
        const fa = Number(getLowestFare(a)?.finalFareMinor ?? Number.MAX_SAFE_INTEGER);
        const fb = Number(getLowestFare(b)?.finalFareMinor ?? Number.MAX_SAFE_INTEGER);
        return fa - fb;
      }
      if (sortBy === 'shortest_duration') {
        const da = calcDurationMinutes(a.departureTime, a.arrivalTime) || Number.MAX_SAFE_INTEGER;
        const db = calcDurationMinutes(b.departureTime, b.arrivalTime) || Number.MAX_SAFE_INTEGER;
        return da - db;
      }
      return new Date(a.departureTime).getTime() - new Date(b.departureTime).getTime();
    });

    return list;
  }, [rawTrips, selectedOperator, selectedLayout, selectedAmenities, sortBy]);

  function handleModifySubmit(payload) {
    const next = new URLSearchParams();
    if (payload.origin) next.set('origin', payload.origin);
    if (payload.destination) next.set('destination', payload.destination);
    if (payload.travelDate) next.set('travelDate', payload.travelDate);
    if (payload.minSeats && Number(payload.minSeats) > 1) next.set('minSeats', payload.minSeats);
    if (departurePeriod) next.set('departurePeriod', departurePeriod);
    setSearchParams(next);
    setShowModifySearch(false);
  }

  function resetAllFilters() {
    setDeparturePeriod('');
    setMaxPriceEtb('');
    setSelectedOperator('');
    setSelectedLayout('');
    setSelectedAmenities([]);
    setSortBy('earliest');
    setSearchParams(new URLSearchParams());
  }

  function toggleAmenity(key) {
    setSelectedAmenities((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  }

  const filterPanel = (
    <div className="space-y-5 text-sm">
      <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
        <span className="inline-flex items-center gap-2 font-heading text-sm font-bold text-[#0F172A]">
          <SlidersHorizontal className="h-4 w-4 text-[#0D9488]" />
          Filter Trips
        </span>
        <button
          type="button"
          onClick={resetAllFilters}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline"
        >
          <RotateCcw className="h-3 w-3" /> Reset
        </button>
      </div>

      {/* Departure Window */}
      <div>
        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#64748B]">Departure Time</p>
        <div className="space-y-1.5 text-xs">
          {[
            { value: '', label: 'Any time of day' },
            { value: 'MORNING', label: 'Morning (Before 12:00)' },
            { value: 'AFTERNOON', label: 'Afternoon (12:00 – 18:00)' },
            { value: 'EVENING', label: 'Evening (After 18:00)' }
          ].map((opt) => (
            <label key={opt.label} className="flex items-center gap-2.5 cursor-pointer py-1">
              <input
                type="radio"
                name="departurePeriod"
                checked={departurePeriod === opt.value}
                onChange={() => {
                  setDeparturePeriod(opt.value);
                  const next = new URLSearchParams(searchParams);
                  if (opt.value) next.set('departurePeriod', opt.value);
                  else next.delete('departurePeriod');
                  setSearchParams(next);
                }}
                className="h-4 w-4 text-[#0F766E] focus:ring-[#0D9488]"
              />
              <span className="text-[#0F172A]">{opt.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Max Price */}
      <div>
        <label htmlFor="filter-max-price" className="mb-2 block text-xs font-bold uppercase tracking-wider text-[#64748B]">
          Max Fare (ETB)
        </label>
        <input
          id="filter-max-price"
          type="number"
          min="0"
          step="50"
          placeholder="e.g. 600"
          value={maxPriceEtb}
          onChange={(e) => setMaxPriceEtb(e.target.value)}
          className="min-h-[40px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#0D9488] focus:outline-none"
        />
      </div>

      {/* Coach Type */}
      <div>
        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#64748B]">Coach Class</p>
        <div className="space-y-1.5 text-xs">
          {[
            { value: '', label: 'All Coach Types' },
            { value: 'STANDARD_2X2', label: 'Standard 2x2' },
            { value: 'VIP_2X1', label: 'VIP 2x1 Recliner' },
            { value: 'MINIBUS', label: 'Executive Minibus' }
          ].map((opt) => (
            <label key={opt.label} className="flex items-center gap-2.5 cursor-pointer py-1">
              <input
                type="radio"
                name="coachLayout"
                checked={selectedLayout === opt.value}
                onChange={() => setSelectedLayout(opt.value)}
                className="h-4 w-4 text-[#0F766E] focus:ring-[#0D9488]"
              />
              <span className="text-[#0F172A]">{opt.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Bus Operator */}
      {operatorOptions.length > 0 && (
        <div>
          <label htmlFor="filter-operator" className="mb-2 block text-xs font-bold uppercase tracking-wider text-[#64748B]">
            Bus Operator
          </label>
          <select
            id="filter-operator"
            value={selectedOperator}
            onChange={(e) => setSelectedOperator(e.target.value)}
            className="min-h-[40px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A]"
          >
            <option value="">All Operators</option>
            {operatorOptions.map((op) => (
              <option key={op.id} value={op.id}>{op.name}</option>
            ))}
          </select>
        </div>
      )}

      {/* Amenities */}
      <div>
        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#64748B]">Onboard Amenities</p>
        <div className="space-y-1.5 text-xs">
          {[
            { key: 'wifi', label: 'Wi-Fi' },
            { key: 'ac', label: 'Air Conditioning' },
            { key: 'usbCharging', label: 'USB Charging' },
            { key: 'recliner', label: 'Reclining Seats' }
          ].map((am) => (
            <label key={am.key} className="flex items-center gap-2.5 cursor-pointer py-1">
              <input
                type="checkbox"
                checked={selectedAmenities.includes(am.key)}
                onChange={() => toggleAmenity(am.key)}
                className="h-4 w-4 rounded border-slate-300 text-[#0F766E] focus:ring-[#0D9488]"
              />
              <span className="text-[#0F172A]">{am.label}</span>
            </label>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <PublicLayout>
      <Breadcrumbs items={[{ label: 'Home', to: APP_ROUTES.HOME }, { label: 'Book a Trip' }]} />

      {/* Compact Search Summary Bar */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-[#0F172A] p-4 sm:p-5 text-white shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#2DD4BF]">
              Available Bus Departures
            </p>
            <h1 className="font-heading text-xl sm:text-2xl font-bold">
              {origin || 'All Origins'} &rarr; {destination || 'All Destinations'}
            </h1>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
              <span>Date: <strong className="text-white">{travelDate || 'Any upcoming date'}</strong></span>
              <span>&middot;</span>
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5 text-[#F59E0B]" />
                <strong className="text-white">{minSeats}</strong> {Number(minSeats) === 1 ? 'seat' : 'seats'} needed
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowModifySearch((v) => !v)}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/25 bg-[#1E293B] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700"
          >
            Modify Search
            {showModifySearch ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>

        {showModifySearch && (
          <div className="mt-4 text-[#0F172A]">
            <TripBookingSearchBar
              compact
              initialValues={{ origin, destination, travelDate, minSeats }}
              onSearchSubmit={handleModifySubmit}
              submitLabel="Update Results"
            />
          </div>
        )}
      </div>

      {/* Main Content + Sidebar */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Desktop Sidebar Filters */}
        <aside className="hidden lg:block lg:col-span-3">
          <div className="sticky top-24 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-soft">
            {filterPanel}
          </div>
        </aside>

        {/* Results Column */}
        <div className="space-y-4 lg:col-span-9">
          {/* Toolbar: Results Count, Mobile Filter Trigger, Sort */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3 shadow-soft">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(true)}
                className="inline-flex lg:hidden min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#0F172A]"
              >
                <Filter className="h-3.5 w-3.5 text-[#0D9488]" />
                Filters
              </button>
              <p className="text-xs sm:text-sm font-semibold text-[#0F172A]">
                {isLoading
                  ? 'Searching departures...'
                  : `${filteredAndSortedTrips.length} ${
                      filteredAndSortedTrips.length === 1 ? 'trip' : 'trips'
                    } available`}
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <label htmlFor="sort-trips" className="font-medium text-[#64748B]">Sort by:</label>
              <select
                id="sort-trips"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="min-h-[38px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#0F172A] focus:border-[#0D9488] focus:outline-none"
              >
                <option value="earliest">Earliest departure</option>
                <option value="lowest_price">Lowest price</option>
                <option value="shortest_duration">Shortest duration</option>
              </select>
            </div>
          </div>

          {isLoading && <TripCardSkeleton count={3} />}
          {isError && <ErrorAlert message={error?.message} onRetry={refetch} />}

          {!isLoading && !isError && filteredAndSortedTrips.length === 0 && (
            <EmptyState
              icon={Bus}
              title="No departures match your filters"
              description="Try clearing your date, price ceiling, or station filters to view all upcoming departures."
              action={
                <Button onClick={resetAllFilters}>Show All Upcoming Trips</Button>
              }
            />
          )}

          <div className="space-y-4">
            {filteredAndSortedTrips.map((trip, idx) => {
              const minFare = getLowestFare(trip);
              const amenities = extractAmenities(trip.bus?.amenities);
              const photo = getCorridorPhoto(
                trip.route?.originStation?.city,
                trip.route?.destinationStation?.city,
                idx
              );

              return (
                <StaggerCard key={trip.id} index={idx}>
                  <article className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-soft transition-all hover:border-[#0D9488]/40 hover:shadow-elevated">
                    <div className="grid md:grid-cols-12">
                      {/* Bus / Corridor Thumbnail */}
                      <div className="relative h-40 md:col-span-3 md:h-auto bg-slate-100">
                        <img
                          src={photo.srcSm || photo.src}
                          alt={`${trip.operator?.name || 'Coach'} ${trip.bus?.model || ''}`}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute left-3 top-3 rounded-lg bg-[#0F172A]/85 px-2.5 py-1 text-[11px] font-semibold text-white">
                          {formatLayoutType(trip.bus?.seatLayoutType)}
                        </span>
                      </div>

                      {/* Trip Details & Timeline */}
                      <div className="flex flex-col justify-between p-5 md:col-span-6 border-b md:border-b-0 md:border-r border-[#E2E8F0]">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                          <div>
                            <p className="font-heading text-sm font-bold text-[#0F766E]">
                              {trip.operator?.name}
                            </p>
                            <p className="text-xs text-[#64748B]">
                              {trip.bus?.model} &middot; Plate {trip.bus?.plateNumber}
                            </p>
                          </div>
                          <StatusBadge status={trip.status} />
                        </div>

                        <RouteTimeline
                          originCity={trip.route?.originStation?.city}
                          originStation={trip.route?.originStation?.name}
                          destinationCity={trip.route?.destinationStation?.city}
                          destinationStation={trip.route?.destinationStation?.name}
                          departureTime={trip.departureTime}
                          arrivalTime={trip.arrivalTime}
                          distanceKm={trip.route?.distanceKm}
                          durationMinutes={trip.route?.estimatedDurationMinutes}
                          compact
                        />

                        {amenities.length > 0 && (
                          <div className="mt-4 flex flex-wrap gap-1.5">
                            {amenities.map((am) => (
                              <span
                                key={am.key}
                                className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-[#475569]"
                              >
                                {am.short}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Fare & Actions */}
                      <div className="flex flex-row items-center justify-between gap-3 bg-[#F8FAFC] p-5 md:col-span-3 md:flex-col md:items-end md:justify-center">
                        <div className="md:text-right">
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#CCFBF1] px-2.5 py-0.5 text-[11px] font-bold text-[#0F766E]">
                            {trip.availableSeats} seats left
                          </span>
                          <p className="mt-2 text-[11px] font-medium text-[#64748B]">Starting fare</p>
                          <p className="font-heading text-xl font-extrabold text-[#0F172A]">
                            {minFare ? formatMoney(minFare.finalFareMinor, minFare.currency) : 'Check trip'}
                          </p>
                        </div>

                        <div className="flex flex-col gap-2 w-auto md:w-full">
                          <Link
                            to={`/trips/${trip.id}`}
                            state={{ requestedSeats: Number(minSeats) || 1 }}
                            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D9488] transition-colors"
                          >
                            Select Seats
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                          <Link
                            to={`/trips/${trip.id}`}
                            className="inline-flex min-h-[36px] items-center justify-center rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
                          >
                            View Details
                          </Link>
                        </div>
                      </div>
                    </div>
                  </article>
                </StaggerCard>
              );
            })}
          </div>
        </div>
      </div>

      {/* Mobile Filter Bottom Sheet */}
      <Drawer
        open={mobileFiltersOpen}
        onOpenChange={setMobileFiltersOpen}
        title="Filter Bus Trips"
        side="bottom"
      >
        {filterPanel}
        <div className="mt-5">
          <Button className="w-full" onClick={() => setMobileFiltersOpen(false)}>
            Apply Filters ({filteredAndSortedTrips.length} results)
          </Button>
        </div>
      </Drawer>
    </PublicLayout>
  );
}
