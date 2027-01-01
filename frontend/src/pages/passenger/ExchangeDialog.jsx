import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ModalDialog } from '../../components/common/RadixPrimitives.jsx';
import { Button } from '../../components/common/Button.jsx';
import { apiClient } from '../../services/apiClient.js';
import { tripService } from '../../services/apiServices.js';
import { formatUtcDateTime } from '../../utils/formatCurrency.js';

export function ExchangeDialog({ booking, close, onSaved }) {
  const [tripId, setTripId] = useState(booking.tripId);
  const [choices, setChoices] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const options = useQuery({
    queryKey: ['exchange', booking.id],
    queryFn: () => tripService.searchTrips({
      operatorId: booking.trip.operatorId, routeId: booking.trip.routeId, minSeats: booking.seatCount, limit: 100
    })
  });
  const seats = useQuery({
    queryKey: ['trip-seats', tripId], queryFn: () => tripService.getTripSeats(tripId), refetchInterval: 10000
  });
  const available = (seats.data?.seats || []).filter(s => s.status === 'AVAILABLE');
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const moves = booking.bookingSeats.map(s => ({ from: s.tripSeatId, to: choices[s.id] }));
      await apiClient.post('/bookings/' + booking.id + '/exchange', { tripId, moves });
      onSaved();
    } catch (err) {
      setError(err.message);
      seats.refetch();
    } finally { setBusy(false); }
  }
  return <ModalDialog open onOpenChange={open => !open && !busy && close()} title="Change seats or departure"
    description="Select a new seat for every traveler. Only equal fares are accepted. Confirmation replaces all old QR codes.">
    <form onSubmit={submit} className="space-y-4 text-sm">
      <label className="block">Departure
        <select className="mt-1 w-full rounded border p-2" value={tripId}
          onChange={e => { setTripId(e.target.value); setChoices({}); setError(''); }}>
          <option value={booking.tripId}>Current departure</option>
          {options.data?.data?.filter(t => t.id !== booking.tripId && t.status === 'SCHEDULED').map(t =>
            <option key={t.id} value={t.id}>{formatUtcDateTime(t.departureTime)} · {t.bus?.plateNumber}</option>)}
        </select>
      </label>
      {booking.bookingSeats.map(s => <label className="block" key={s.id}>
        {s.travelerName || booking.passengerName} · {s.seatNumber}
        <select required className="mt-1 w-full rounded border p-2" value={choices[s.id] || ''}
          onChange={e => setChoices({ ...choices, [s.id]: e.target.value })}>
          <option value="">Select replacement seat</option>
          {available.map(a => <option key={a.id} value={a.id}
            disabled={Object.values(choices).includes(a.id) && choices[s.id] !== a.id}>{a.seatNumber} · {a.seatType}</option>)}
        </select>
      </label>)}
      {(options.isError || seats.isError) && <p role="alert">Unable to load availability.</p>}
      {error && <p role="alert" className="text-red-800">{error}</p>}
      <Button type="submit" loading={busy} disabled={available.length < booking.seatCount}>Confirm exchange</Button>
    </form>
  </ModalDialog>;
}
