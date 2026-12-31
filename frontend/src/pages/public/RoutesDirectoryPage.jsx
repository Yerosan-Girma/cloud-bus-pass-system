import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Clock, MapPin, Route } from 'lucide-react';
import { APP_ROUTES } from '../../constants/index.js';
import { tripService } from '../../services/apiServices.js';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { Breadcrumbs } from '../../components/common/Breadcrumbs.jsx';
import { SearchInput } from '../../components/forms/FormControls.jsx';
import { EmptyState, ErrorAlert, SkeletonBlock } from '../../components/common/UiFeedback.jsx';
import { formatMoney } from '../../utils/formatCurrency.js';
import { formatDurationMinutes, getCorridorPhoto } from '../../utils/transitHelpers.js';

export function RoutesDirectoryPage() {
  const [query, setQuery] = useState('');

  const routesQ = useQuery({
    queryKey: ['popular-routes'],
    queryFn: () => tripService.getPopularRoutes()
  });

  const stationsQ = useQuery({
    queryKey: ['stations', 'all'],
    queryFn: () => tripService.listStations()
  });

  const routes = useMemo(() => routesQ.data || [], [routesQ.data]);
  const stations = useMemo(() => stationsQ.data || [], [stationsQ.data]);

  const filteredRoutes = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return routes;
    return routes.filter(
      (r) =>
        r.name?.toLowerCase().includes(q) ||
        r.originStation?.city?.toLowerCase().includes(q) ||
        r.destinationStation?.city?.toLowerCase().includes(q) ||
        r.routeCode?.toLowerCase().includes(q)
    );
  }, [routes, query]);

  return (
    <PublicLayout>
      <Breadcrumbs items={[{ label: 'Home', to: APP_ROUTES.HOME }, { label: 'Routes' }]} />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-page-heading font-heading text-[#0F172A]">Transit Routes &amp; Terminals</h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Explore active intercity bus corridors, estimated travel durations, and terminal pickup hubs.
          </p>
        </div>
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Filter routes by city or code..."
          className="w-full sm:w-72"
        />
      </div>

      <div className="mt-6">
        {routesQ.isLoading && <SkeletonBlock rows={3} />}
        {routesQ.isError && <ErrorAlert message={routesQ.error?.message} onRetry={routesQ.refetch} />}
        {!routesQ.isLoading && filteredRoutes.length === 0 && (
          <EmptyState
            icon={Route}
            title="No routes match your search"
            description="Try clearing the search query or browse all scheduled departures."
          />
        )}

        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filteredRoutes.map((route, idx) => {
            const activeFare = route.fareRules?.[0]?.versions?.[0];
            const photo = getCorridorPhoto(route.originStation?.city, route.destinationStation?.city, idx);

            return (
              <article
                key={route.id}
                className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-soft"
              >
                <div className="relative h-40">
                  <img
                    src={photo.srcSm || photo.src}
                    alt={route.name}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute left-3 top-3 rounded-lg bg-[#0F172A]/85 px-2.5 py-1 font-mono text-[11px] font-semibold text-white">
                    {route.routeCode}
                  </span>
                </div>
                <div className="p-5 space-y-3">
                  <div>
                    <p className="text-xs font-semibold text-[#0F766E]">{route.operator?.name}</p>
                    <h2 className="font-heading text-lg font-bold text-[#0F172A]">
                      {route.originStation?.city} &rarr; {route.destinationStation?.city}
                    </h2>
                    <p className="text-xs text-[#64748B]">{route.name}</p>
                  </div>

                  <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-3 text-xs text-[#475569]">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-[#0D9488]" />
                      {formatDurationMinutes(route.estimatedDurationMinutes)}
                    </span>
                    <span>{route.distanceKm ? `${Math.round(Number(route.distanceKm))} km` : '-'}</span>
                    <span className="font-bold text-[#0F172A]">
                      {activeFare ? formatMoney(activeFare.finalFareMinor, activeFare.currency) : 'See trips'}
                    </span>
                  </div>

                  <Link
                    to={`${APP_ROUTES.SEARCH}?origin=${encodeURIComponent(
                      route.originStation?.city || ''
                    )}&destination=${encodeURIComponent(route.destinationStation?.city || '')}`}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D9488]"
                  >
                    Find Departures <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Stations Directory */}
      <section className="mt-12">
        <h2 className="text-section-heading font-heading text-[#0F172A]">Active Boarding Terminals</h2>
        <p className="mt-1 text-sm text-[#64748B]">Official boarding and arrival stations served on the network.</p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {stations.map((station) => (
            <div
              key={station.id}
              className="flex items-start gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-soft"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#CCFBF1] text-[#0F766E]">
                <MapPin className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="font-heading text-sm font-bold text-[#0F172A] truncate">{station.name}</h3>
                  <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#0F766E]">
                    {station.code}
                  </span>
                </div>
                <p className="text-xs font-medium text-[#0F766E]">{station.city}</p>
                {station.address && <p className="mt-1 text-xs text-[#64748B]">{station.address}</p>}
              </div>
            </div>
          ))}
        </div>
      </section>
    </PublicLayout>
  );
}
