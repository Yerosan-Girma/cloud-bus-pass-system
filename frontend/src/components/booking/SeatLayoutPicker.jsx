import { Ban, Check, Clock, DoorOpen, Gauge, Accessibility } from 'lucide-react';
import { formatLayoutType } from '../../utils/transitHelpers.js';

export function SeatLayoutPicker({
  seats = [],
  layoutType = 'STANDARD_2X2',
  selectedSeatIds = [],
  onToggleSeat,
  maxSelectable = 10
}) {
  const isThreeCol = layoutType === 'VIP_2X1' || layoutType === 'MINIBUS';
  const colsPerRow = isThreeCol ? 3 : 4;
  const aisleAfterCol = isThreeCol ? 0 : 1; // 2x1: aisle after seat A (1+aisle+2); 2x2: aisle after seat B (2+aisle+2)

  const sortedSeats = [...seats].sort((a, b) => {
    const rowA = parseInt(a.seatNumber, 10) || 0;
    const rowB = parseInt(b.seatNumber, 10) || 0;
    if (rowA !== rowB) return rowA - rowB;
    return String(a.seatNumber).localeCompare(String(b.seatNumber));
  });

  const rows = [];
  for (let i = 0; i < sortedSeats.length; i += colsPerRow) {
    rows.push(sortedSeats.slice(i, i + colsPerRow));
  }

  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:p-6">
      {/* Legend */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">Coach Deck</span>
          <p className="text-sm font-bold text-[#0F172A]">{formatLayoutType(layoutType)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-[#0F172A]" role="list" aria-label="Seat status legend">
          <span role="listitem" className="inline-flex items-center gap-1.5">
            <span className="h-4 w-4 rounded-md border border-slate-300 bg-white" aria-hidden="true" />
            Available
          </span>
          <span role="listitem" className="inline-flex items-center gap-1.5">
            <span className="flex h-4 w-4 items-center justify-center rounded-md bg-[#0F766E] text-white" aria-hidden="true">
              <Check className="h-2.5 w-2.5" />
            </span>
            Selected
          </span>
          <span role="listitem" className="inline-flex items-center gap-1.5">
            <span className="flex h-4 w-4 items-center justify-center rounded-md border border-[#F59E0B] bg-amber-100 text-amber-900" aria-hidden="true">
              <Clock className="h-2.5 w-2.5" />
            </span>
            Reserved
          </span>
          <span role="listitem" className="inline-flex items-center gap-1.5">
            <span className="h-4 w-4 rounded-md bg-slate-300" aria-hidden="true" />
            Booked
          </span>
          <span role="listitem" className="inline-flex items-center gap-1.5">
            <span className="flex h-4 w-4 items-center justify-center rounded-md border border-dashed border-slate-300 bg-slate-100 text-slate-400" aria-hidden="true">
              <Ban className="h-2.5 w-2.5" />
            </span>
            Unavailable
          </span>
        </div>
      </div>

      {/* Bus chassis frame */}
      <div className="mx-auto max-w-md rounded-3xl border-2 border-[#CBD5E1] bg-white p-4 shadow-soft sm:p-5">
        {/* Bus windshield & front deck */}
        <div className="mb-4 rounded-t-2xl border-b-2 border-dashed border-[#E2E8F0] bg-[#0F172A] px-4 py-3 text-white">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#CCFBF1]">
              <DoorOpen className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
              Front Entry
            </span>
            <span className="text-[11px] font-medium uppercase tracking-widest text-slate-300">
              Front of Coach
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E293B] px-2.5 py-1 font-semibold">
              <Gauge className="h-3.5 w-3.5 text-[#2DD4BF]" aria-hidden="true" />
              Driver
            </span>
          </div>
        </div>

        {/* Seating grid */}
        <div className="space-y-3" role="group" aria-label="Bus seat map">
          {rows.map((rowSeats, rIdx) => (
            <div key={rIdx} className="flex items-center justify-center gap-2 sm:gap-2.5">
              <span className="w-5 text-right font-mono text-[11px] font-semibold text-[#64748B]" aria-hidden="true">
                {rIdx + 1}
              </span>

              <div className="flex items-center justify-center gap-2 sm:gap-2.5">
                {rowSeats.map((seat, cIdx) => {
                  const isSelected = selectedSeatIds.includes(seat.id);
                  const isAvailable = seat.status === 'AVAILABLE';
                  const isReserved = seat.status === 'RESERVED';
                  const isBlocked = seat.status === 'BLOCKED';
                  const reachedMax = !isSelected && selectedSeatIds.length >= maxSelectable;

                  let stateClasses =
                    'border-slate-300 bg-white text-[#0F172A] hover:border-[#0D9488] hover:bg-[#F0FDFA] hover:shadow-sm';
                  if (isSelected) {
                    stateClasses =
                      'border-[#0F766E] bg-[#0F766E] text-white shadow-sm ring-2 ring-[#CCFBF1]';
                  } else if (isReserved) {
                    stateClasses =
                      'border-[#F59E0B] bg-amber-50 text-amber-900 cursor-not-allowed';
                  } else if (isBlocked) {
                    stateClasses =
                      'border-dashed border-slate-300 bg-slate-100 text-slate-400 cursor-not-allowed';
                  } else if (!isAvailable) {
                    stateClasses =
                      'border-slate-300 bg-slate-200 text-slate-500 cursor-not-allowed';
                  }

                  return (
                    <div key={seat.id} className="flex items-center">
                      <button
                        type="button"
                        disabled={!isAvailable || reachedMax}
                        onClick={() => isAvailable && onToggleSeat(seat)}
                        aria-pressed={isSelected}
                        aria-label={`Seat ${seat.seatNumber} (${seat.seatType}) - ${seat.status}`}
                        className={`relative flex min-h-[50px] w-14 sm:w-16 flex-col items-center justify-center rounded-xl border text-xs font-bold transition-all duration-150 focus-visible:ring-2 focus-visible:ring-[#0D9488] ${stateClasses}`}
                      >
                        <span className="font-mono text-xs">{seat.seatNumber}</span>
                        <span className="mt-0.5 inline-flex items-center gap-0.5 text-[10px] font-medium opacity-85">
                          {seat.seatType === 'ACCESSIBLE' && <Accessibility className="h-2.5 w-2.5" />}
                          {seat.seatType === 'VIP' ? 'VIP' : seat.seatType === 'ACCESSIBLE' ? 'ACC' : 'STD'}
                        </span>
                        {isSelected && (
                          <Check className="absolute right-1 top-1 h-3 w-3 text-white" aria-hidden="true" />
                        )}
                        {isReserved && (
                          <Clock className="absolute right-1 top-1 h-2.5 w-2.5 text-amber-700" aria-hidden="true" />
                        )}
                        {isBlocked && (
                          <Ban className="absolute right-1 top-1 h-2.5 w-2.5 text-slate-400" aria-hidden="true" />
                        )}
                      </button>
                      {cIdx === aisleAfterCol && (
                        <div
                          className="flex w-9 sm:w-11 shrink-0 items-center justify-center text-[8px] font-bold uppercase tracking-wider text-slate-400"
                          aria-hidden="true"
                        >
                          {rIdx === 0 ? 'Aisle' : '|'}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-b-xl border-t border-[#E2E8F0] pt-2.5 text-center text-[11px] font-medium text-[#64748B]">
          Rear Coach Cabin · Max {maxSelectable} seats per booking
        </div>
      </div>
    </div>
  );
}
