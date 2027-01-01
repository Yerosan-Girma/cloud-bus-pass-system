import { useLanguage } from '../../context/Language.jsx';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeftRight, RotateCcw, Search, Sparkles, Users } from 'lucide-react';
import { APP_ROUTES } from '../../constants/index.js';
import { tripService } from '../../services/apiServices.js';
import { Button } from '../common/Button.jsx';
import { StationCombobox, TravelDatePicker } from '../forms/FormControls.jsx';

export function TripBookingSearchBar({
  initialValues = {},
  onSearchSubmit = null,
  submitLabel = 'Search Buses',
  compact = false
}) {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [recent, setRecent] = useState(() => {
    try {
      const routes = JSON.parse(window.sessionStorage.getItem('recentRoutes') || '[]');
      return Array.isArray(routes) ? routes.filter(r => typeof r?.origin === 'string' && typeof r?.destination === 'string').slice(0, 3) : [];
    } catch { return []; }
  });
  const [origin, setOrigin] = useState(initialValues.origin || '');
  const [destination, setDestination] = useState(initialValues.destination || '');
  const [travelDate, setTravelDate] = useState(initialValues.travelDate || '');
  const [passengers, setPassengers] = useState(String(initialValues.minSeats || '1'));
  const [validationError, setValidationError] = useState('');

  const { data: stations = [] } = useQuery({
    queryKey: ['stations', 'all'],
    queryFn: () => tripService.listStations(),
    staleTime: 60000
  });

  const { data: popularRoutes = [] } = useQuery({
    queryKey: ['popular-routes'],
    queryFn: () => tripService.getPopularRoutes(),
    staleTime: 60000,
    enabled: !compact
  });

  const hasAnyFilter = Boolean(origin || destination || travelDate || Number(passengers) > 1);

  function handleClear() {
    setValidationError('');
    setOrigin('');
    setDestination('');
    setTravelDate('');
    setPassengers('1');
  }

  function handleSwap() {
    setValidationError('');
    setOrigin(destination);
    setDestination(origin);
  }

  function handleSubmit(e) {
    e.preventDefault();
    const cleanOrigin = origin.trim();
    const cleanDest = destination.trim();

    if (cleanOrigin && cleanDest && cleanOrigin.toLowerCase() === cleanDest.toLowerCase()) {
      setValidationError('Departure and destination must be different locations.');
      return;
    }

    setValidationError('');

    const payload = {
      origin: cleanOrigin,
      destination: cleanDest,
      travelDate,
      minSeats: passengers || '1'
    };

    if (cleanOrigin && cleanDest) {
      const routes = [{ origin: cleanOrigin, destination: cleanDest },
        ...recent.filter(r => r.origin !== cleanOrigin || r.destination !== cleanDest)].slice(0, 3);
      setRecent(routes);
      try { window.sessionStorage.setItem('recentRoutes', JSON.stringify(routes)); } catch { /* Optional session history */ }
    }
    if (onSearchSubmit) {
      onSearchSubmit(payload);
      return;
    }

    const params = new URLSearchParams();
    if (cleanOrigin) params.set('origin', cleanOrigin);
    if (cleanDest) params.set('destination', cleanDest);
    if (travelDate) params.set('travelDate', travelDate);
    if (passengers && Number(passengers) > 1) params.set('minSeats', passengers);
    navigate(`${APP_ROUTES.SEARCH}?${params.toString()}`);
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={`rounded-2xl border border-[#E2E8F0] bg-white shadow-elevated ${
        compact ? 'p-4' : 'p-4 sm:p-6'
      }`}
      aria-label="Bus trip search"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 rounded-lg bg-[#F0FDFA] px-2.5 py-1 text-xs font-semibold text-[#0F766E]">
          <span>{t('One-Way Intercity Booking')}</span>
        </div>
        <div className="flex items-center gap-3">
          {hasAnyFilter && (
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#64748B] hover:text-[#0F172A]"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset
            </button>
          )}
          <span className="text-xs text-[#64748B]">Real-time seat availability &amp; instant QR tickets</span>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-[1.35fr_auto_1.35fr_1.15fr_0.85fr_1.1fr] lg:items-end">
        <div>
          <StationCombobox
            id="search-origin"
            label={t('From (Departure)')}
            value={origin}
            onChange={(val) => {
              setValidationError('');
              setOrigin(val);
            }}
            stations={stations}
            excludeCity={destination}
            placeholder="e.g. Addis Ababa"
          />
        </div>

        <div className="flex justify-center">
          <button
            type="button"
            onClick={handleSwap}
            aria-label="Swap departure and destination"
            title="Swap departure and destination"
            className="inline-flex h-[46px] w-full lg:w-[46px] items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F766E] hover:bg-[#CCFBF1] transition-colors"
          >
            <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div>
          <StationCombobox
            id="search-destination"
            label={t('To (Destination)')}
            value={destination}
            onChange={(val) => {
              setValidationError('');
              setDestination(val);
            }}
            stations={stations}
            excludeCity={origin}
            placeholder="e.g. Adama or Hawassa"
          />
        </div>

        <div>
          <TravelDatePicker
            id="search-date"
            label={t('Travel Date')}
            value={travelDate}
            onChange={setTravelDate}
          />
        </div>

        <div>
          <label
            htmlFor="search-passengers"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#64748B]"
          >
            {t('Seats')}
          </label>
          <div className="relative">
            <Users
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0D9488]"
              aria-hidden="true"
            />
            <select
              id="search-passengers"
              value={passengers}
              onChange={(e) => setPassengers(e.target.value)}
              aria-label="Passengers count"
              className="min-h-[46px] min-w-[112px] w-full rounded-xl border border-[#E2E8F0] bg-white pl-9 pr-3 py-2.5 text-sm font-medium text-[#0F172A] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#CCFBF1]"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                <option key={num} value={String(num)}>
                  {num} {t(num === 1 ? 'Seat' : 'Seats')}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <Button type="submit" size="lg" className="w-full min-h-[46px] whitespace-nowrap">
            <Search className="h-4 w-4" aria-hidden="true" />
            <span>{t(submitLabel)}</span>
          </Button>
        </div>
      </div>

      {validationError && (
        <p role="alert" className="mt-2.5 text-xs font-semibold text-[#DC2626]">
          {validationError}
        </p>
      )}

      {!compact && popularRoutes.length > 0 && (
        <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-3">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
            <Sparkles className="h-3 w-3 text-[#F59E0B]" aria-hidden="true" />
            Popular:
          </span>
          {popularRoutes.slice(0, 4).map((route) => {
            const orig = route.originStation?.city;
            const dest = route.destinationStation?.city;
            if (!orig || !dest) return null;
            return (
              <button
                key={route.id}
                type="button"
                onClick={() => {
                  setValidationError('');
                  setOrigin(orig);
                  setDestination(dest);
                }}
                className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#0D9488] hover:bg-[#F0FDFA] hover:text-[#0F766E]"
              >
                {orig} &rarr; {dest}
              </button>
            );
          })}
        </div>
      )}
      {recent.length > 0 && <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-teal-900">
        Recent routes
        {recent.map(r => <button key={r.origin + r.destination} type="button" className="rounded-full bg-teal-50 px-3 py-2"
          onClick={() => { setOrigin(r.origin); setDestination(r.destination); }}>
          {r.origin} → {r.destination}
        </button>)}
        <button type="button" className="underline" onClick={() => {
          setRecent([]);
          try { window.sessionStorage.removeItem('recentRoutes'); } catch { /* Optional session history */ }
        }}>Clear</button>
      </div>}
    </form>
  );
}
