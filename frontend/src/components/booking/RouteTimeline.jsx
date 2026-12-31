import { Bus, Clock, MapPin } from 'lucide-react';
import { formatDateShort, formatTimeOnly } from '../../utils/formatCurrency.js';
import { calcDurationMinutes, formatDurationMinutes } from '../../utils/transitHelpers.js';

export function RouteTimeline({
  originCity,
  originStation,
  destinationCity,
  destinationStation,
  departureTime,
  arrivalTime,
  distanceKm = null,
  durationMinutes = null,
  compact = false
}) {
  const computedDuration = durationMinutes || calcDurationMinutes(departureTime, arrivalTime);

  return (
    <div className={`flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${compact ? 'text-xs' : 'text-sm'}`}>
      {/* Origin */}
      <div className="min-w-0 sm:w-[32%]">
        <p className="font-heading text-base sm:text-lg font-bold text-[#0F172A]">
          {formatTimeOnly(departureTime)}
        </p>
        <p className="font-semibold text-[#0F172A]">{originCity || 'Origin'}</p>
        {originStation && <p className="text-xs text-[#64748B] truncate">{originStation}</p>}
        <p className="mt-0.5 text-[11px] text-[#64748B]">{formatDateShort(departureTime)}</p>
      </div>

      {/* Connector line */}
      <div className="flex flex-1 flex-col items-center px-2 min-w-[130px]">
        <div className="mb-1 flex items-center gap-1 whitespace-nowrap text-[11px] font-semibold text-[#0F766E]">
          <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>{formatDurationMinutes(computedDuration)}</span>
          {distanceKm ? <span className="text-[#64748B]">&middot; {Math.round(Number(distanceKm))} km</span> : null}
        </div>
        <div className="relative flex w-full items-center">
          <span className="h-2.5 w-2.5 rounded-full border-2 border-[#0D9488] bg-white shrink-0" />
          <div className="h-0.5 flex-1 border-t-2 border-dashed border-[#0D9488]/50" />
          <span className="mx-1 flex h-6 w-6 items-center justify-center rounded-full bg-[#CCFBF1] text-[#0F766E] shrink-0">
            <Bus className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div className="h-0.5 flex-1 border-t-2 border-dashed border-[#0D9488]/50" />
          <MapPin className="h-4 w-4 text-[#F59E0B] shrink-0" aria-hidden="true" />
        </div>
        <span className="mt-1 whitespace-nowrap text-[10px] font-medium uppercase tracking-wider text-[#64748B]">
          Direct Corridor
        </span>
      </div>

      {/* Destination */}
      <div className="min-w-0 sm:w-[32%] sm:text-right">
        <p className="font-heading text-base sm:text-lg font-bold text-[#0F172A]">
          {formatTimeOnly(arrivalTime)}
        </p>
        <p className="font-semibold text-[#0F172A]">{destinationCity || 'Destination'}</p>
        {destinationStation && (
          <p className="text-xs text-[#64748B] truncate">{destinationStation}</p>
        )}
        <p className="mt-0.5 text-[11px] text-[#64748B]">{formatDateShort(arrivalTime)}</p>
      </div>
    </div>
  );
}
