import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Calendar,
  CheckCheck,
  CreditCard,
  Download,
  Lock,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  ShieldCheck,
  Ticket,
  User
} from 'lucide-react';
import { APP_ROUTES } from '../../constants/index.js';
import {
  authService,
  bookingService,
  notificationService,
  passService,
  paymentService,
  ticketService
} from '../../services/apiServices.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { PassengerLayout } from '../../components/layout/RoleLayouts.jsx';
import { Button } from '../../components/common/Button.jsx';
import { Card } from '../../components/common/Card.jsx';
import { DataTable } from '../../components/common/DataTable.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { ConfirmDialog, ModalDialog } from '../../components/common/RadixPrimitives.jsx';
import { EmptyState, ErrorAlert, SkeletonBlock } from '../../components/common/UiFeedback.jsx';
import { FormField, PasswordInput, PasswordStrengthMeter, SearchInput, TextInput } from '../../components/forms/FormControls.jsx';
import { StatSummaryCard } from '../../components/dashboard/StatSummaryCard.jsx';
import { DigitalTicketCard } from '../../components/tickets/DigitalTicketCard.jsx';
import { DigitalPassCard } from '../../components/passes/DigitalPassCard.jsx';
import { RouteTimeline } from '../../components/booking/RouteTimeline.jsx';
import { formatAddisDateKey, formatMoney, formatUtcDateTime } from '../../utils/formatCurrency.js';

export function usePassengerActions() {
  const toast = useToast();
  const queryClient = useQueryClient();

  async function invalidateAll() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['my-bookings'] }),
      queryClient.invalidateQueries({ queryKey: ['my-tickets'] }),
      queryClient.invalidateQueries({ queryKey: ['my-passes'] }),
      queryClient.invalidateQueries({ queryKey: ['my-payments'] }),
      queryClient.invalidateQueries({ queryKey: ['my-refunds'] }),
      queryClient.invalidateQueries({ queryKey: ['my-notifications'] })
    ]);
  }

  async function downloadTicketPdf(ticket) {
    try {
      const info = await ticketService.getDownloadUrl(ticket.id);
      if (info.downloadUrl) {
        window.open(info.downloadUrl, '_blank', 'noopener,noreferrer');
      } else {
        const blob = await ticketService.downloadPdfBlob(ticket.id);
        const objectUrl = URL.createObjectURL(blob);
        window.open(objectUrl, '_blank', 'noopener,noreferrer');
        setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
      }
      toast.success('Ticket PDF ready');
    } catch (err) {
      toast.error(err.message);
    }
  }

  return { invalidateAll, downloadTicketPdf };
}

export function PassengerOverviewPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { downloadTicketPdf } = usePassengerActions();

  const bookingsQ = useQuery({ queryKey: ['my-bookings'], queryFn: () => bookingService.listMyBookings({ limit: 50 }) });
  const ticketsQ = useQuery({ queryKey: ['my-tickets'], queryFn: () => ticketService.listMyTickets({ limit: 50 }) });
  const passesQ = useQuery({ queryKey: ['my-passes'], queryFn: () => passService.listMyPasses() });
  const notifsQ = useQuery({ queryKey: ['my-notifications'], refetchInterval: 30000, queryFn: () => notificationService.listMine() });

  const bookings = useMemo(() => bookingsQ.data?.data || [], [bookingsQ.data]);
  const tickets = useMemo(() => ticketsQ.data?.data || [], [ticketsQ.data]);
  const passes = passesQ.data?.data || [];
  const notifications = notifsQ.data?.data || [];
  const unreadCount = notifsQ.data?.meta?.unreadCount || 0;

  const upcomingConfirmed = useMemo(() => {
    const confirmed = bookings.filter((b) => b.status === 'CONFIRMED');
    confirmed.sort(
      (a, b) => new Date(a.trip?.departureTime || 0).getTime() - new Date(b.trip?.departureTime || 0).getTime()
    );
    return confirmed[0] || null;
  }, [bookings]);

  const pendingBooking = bookings.find((b) => b.status === 'PENDING_PAYMENT') || null;
  const activePasses = passes.filter((p) => p.status === 'ACTIVE');
  const firstUpcomingTicket = upcomingConfirmed?.tickets?.[0] || tickets.find((t) => t.status === 'ACTIVE');

  return (
    <PassengerLayout>
      <div className="space-y-6">
        {/* Personalized Greeting */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-page-heading font-heading text-[#0F172A]">
              Welcome back, {user?.fullName?.split(' ')[0] || 'Traveler'}
            </h1>
            <p className="mt-1 text-sm text-[#64748B]">
              Manage your upcoming departures, QR boarding passes, commuter bus passes, and trip receipts.
            </p>
          </div>
          <Link to={APP_ROUTES.SEARCH}>
            <Button>
              <Search className="h-4 w-4" /> Book New Trip
            </Button>
          </Link>
        </div>

        {/* Pending Payment Alert if any */}
        {pendingBooking && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs sm:text-sm">
            <div>
              <p className="font-bold text-amber-900">
                Action Needed: Booking {pendingBooking.bookingReference} awaits payment
              </p>
              <p className="text-amber-800">
                {pendingBooking.trip?.route?.originStation?.city} &rarr;{' '}
                {pendingBooking.trip?.route?.destinationStation?.city} &middot; Complete payment before hold expiry.
              </p>
            </div>
            <Button
              size="sm"
              variant="amber"
              onClick={() => navigate(`${APP_ROUTES.PAYMENT_STATUS}?bookingId=${encodeURIComponent(pendingBooking.id)}`)}
            >
              Complete Payment
            </Button>
          </div>
        )}

        {/* Prominent Upcoming Journey Card */}
        <section aria-label="Upcoming Journey">
          {upcomingConfirmed ? (
            <div className="overflow-hidden rounded-3xl bg-[#0F172A] text-white shadow-elevated">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-6 py-4">
                <div className="flex items-center gap-2.5">
                  <span className="rounded-full bg-[#0D9488] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
                    Upcoming Journey
                  </span>
                  <span className="font-mono text-xs text-[#CCFBF1]">{upcomingConfirmed.bookingReference}</span>
                </div>
                <StatusBadge status={upcomingConfirmed.status} />
              </div>

              <div className="grid gap-6 p-6 lg:grid-cols-12 lg:items-center">
                <div className="space-y-4 lg:col-span-8">
                  <div className="flex flex-wrap items-center gap-4">
                    <div>
                      <p className="text-xs text-slate-400">From</p>
                      <p className="font-heading text-xl sm:text-2xl font-bold">
                        {upcomingConfirmed.trip?.route?.originStation?.city}
                      </p>
                    </div>
                    <ArrowRight className="h-5 w-5 text-[#2DD4BF]" />
                    <div>
                      <p className="text-xs text-slate-400">To</p>
                      <p className="font-heading text-xl sm:text-2xl font-bold">
                        {upcomingConfirmed.trip?.route?.destinationStation?.city}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-4 text-xs text-slate-300">
                    <span>
                      Departure:{' '}
                      <strong className="text-white">{formatUtcDateTime(upcomingConfirmed.trip?.departureTime)}</strong>
                    </span>
                    <span>&middot;</span>
                    <span>
                      Seat(s):{' '}
                      <strong className="font-mono text-[#F59E0B]">
                        {(upcomingConfirmed.bookingSeats || []).map((s) => s.seatNumber).join(', ')}
                      </strong>
                    </span>
                    <span>&middot;</span>
                    <span>
                      Operator: <strong className="text-white">{upcomingConfirmed.trip?.operator?.name}</strong>
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2.5 lg:col-span-4 lg:justify-end">
                  {firstUpcomingTicket && (
                    <Link to={`/passenger/tickets/${firstUpcomingTicket.id}`}>
                      <Button variant="amber">
                        <Ticket className="h-4 w-4" /> View Ticket
                      </Button>
                    </Link>
                  )}
                  <Link to={APP_ROUTES.PASSENGER_BOOKINGS}>
                    <Button variant="darkOutline">
                      Booking Details
                    </Button>
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <Card variant="teal">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">Ready to Travel?</span>
                  <h2 className="mt-1 font-heading text-xl font-bold text-[#0F172A]">
                    No Upcoming Confirmed Trips
                  </h2>
                  <p className="mt-1 text-sm text-[#475569]">
                    Search available intercity departures and reserve your seat with instant QR ticketing.
                  </p>
                </div>
                <Link to={APP_ROUTES.SEARCH}>
                  <Button>Browse Trips</Button>
                </Link>
              </div>
            </Card>
          )}
        </section>

        {/* Stats Row */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatSummaryCard label="Total Bookings" value={bookings.length} icon={Ticket} tone="teal" />
          <StatSummaryCard
            label="Active Tickets"
            value={tickets.filter((t) => ['ACTIVE', 'PENDING_GENERATION'].includes(t.status)).length}
            icon={Ticket}
            tone="navy"
          />
          <StatSummaryCard label="Active Passes" value={activePasses.length} icon={CreditCard} tone="amber" />
          <StatSummaryCard label="Unread Alerts" value={unreadCount} icon={Bell} tone="teal" />
        </div>

        {/* Quick Actions Strip */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Link
            to={APP_ROUTES.SEARCH}
            className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-soft transition-colors hover:border-[#0D9488] hover:bg-[#F0FDFA]/50"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#CCFBF1] text-[#0F766E]">
              <Search className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="font-heading text-sm font-bold text-[#0F172A]">Search &amp; Book</p>
              <p className="text-xs text-[#64748B]">Reserve seats on live routes</p>
            </div>
          </Link>
          <Link
            to={APP_ROUTES.PASSENGER_TICKETS}
            className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-soft transition-colors hover:border-[#0D9488] hover:bg-[#F0FDFA]/50"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#0F172A]">
              <Ticket className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="font-heading text-sm font-bold text-[#0F172A]">My QR Tickets</p>
              <p className="text-xs text-[#64748B]">Show pass or download PDF</p>
            </div>
          </Link>
          <Link
            to={APP_ROUTES.PASSENGER_PASSES}
            className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-soft transition-colors hover:border-[#0D9488] hover:bg-[#F0FDFA]/50"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-[#D97706]">
              <CreditCard className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="font-heading text-sm font-bold text-[#0F172A]">Bus Pass Wallet</p>
              <p className="text-xs text-[#64748B]">Activate or renew passes</p>
            </div>
          </Link>
          <Link
            to={APP_ROUTES.PASSENGER_REFUNDS}
            className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-soft transition-colors hover:border-[#0D9488] hover:bg-[#F0FDFA]/50"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#CCFBF1] text-[#0F766E]">
              <RotateCcw className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="font-heading text-sm font-bold text-[#0F172A]">Refund Requests</p>
              <p className="text-xs text-[#64748B]">Submit &amp; track refunds</p>
            </div>
          </Link>
        </div>

        {/* Lower Split: Digital Tickets + Active Passes & Notifications */}
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <Card
              title="Available Digital Tickets"
              actions={
                <Link to={APP_ROUTES.PASSENGER_TICKETS} className="text-xs font-semibold text-[#0F766E] hover:underline">
                  All tickets &rarr;
                </Link>
              }
            >
              {tickets.length === 0 ? (
                <EmptyState
                  icon={Ticket}
                  title="No digital tickets yet"
                  description="Confirmed bookings issue QR boarding passes automatically."
                />
              ) : (
                <div className="space-y-3">
                  {tickets.slice(0, 3).map((t) => (
                    <div
                      key={t.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] p-3.5 text-xs"
                    >
                      <div>
                        <p className="font-mono font-bold text-[#0F172A]">{t.ticketReference}</p>
                        <p className="mt-0.5 text-[#475569]">
                          Seat {t.seatNumber} &middot; {t.trip?.route?.originStation?.city} &rarr;{' '}
                          {t.trip?.route?.destinationStation?.city}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={t.status} />
                        <Link
                          to={`/passenger/tickets/${t.id}`}
                          className="rounded-lg bg-[#F0FDFA] px-2.5 py-1.5 font-semibold text-[#0F766E] hover:bg-[#CCFBF1]"
                        >
                          Open QR
                        </Link>
                        {t.status !== 'REVOKED' && (
                          <button
                            type="button"
                            onClick={() => downloadTicketPdf(t)}
                            aria-label={`Download PDF for ${t.ticketReference}`}
                            className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#0F172A] hover:bg-[#F8FAFC]"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card
              title="Recent Bookings"
              actions={
                <Link to={APP_ROUTES.PASSENGER_BOOKINGS} className="text-xs font-semibold text-[#0F766E] hover:underline">
                  Manage all &rarr;
                </Link>
              }
            >
              {bookings.length === 0 ? (
                <EmptyState title="No bookings yet" />
              ) : (
                <div className="space-y-2.5">
                  {bookings.slice(0, 4).map((b) => (
                    <div
                      key={b.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] p-3 text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-[#0F172A]">{b.bookingReference}</span>
                        <p className="text-[#64748B]">
                          {b.trip?.route?.originStation?.city} &rarr; {b.trip?.route?.destinationStation?.city}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#0F172A]">
                          {formatMoney(b.totalAmountMinor, b.currency)}
                        </span>
                        <StatusBadge status={b.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className="space-y-6 lg:col-span-5">
            <Card
              title="Active Bus Passes"
              actions={
                <Link to={APP_ROUTES.PASSENGER_PASSES} className="text-xs font-semibold text-[#0F766E] hover:underline">
                  My Passes &rarr;
                </Link>
              }
            >
              {activePasses.length === 0 ? (
                <EmptyState
                  icon={CreditCard}
                  title="No active commuter pass"
                  description="Save on frequent rides with Daily, Weekly, Monthly, or Route passes."
                  action={
                    <Link to={APP_ROUTES.PASSES}>
                      <Button size="sm">Explore Pass Plans</Button>
                    </Link>
                  }
                />
              ) : (
                <div className="space-y-3">
                  {activePasses.slice(0, 2).map((p) => (
                    <div key={p.id} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#0F172A]">{p.plan?.name}</span>
                        <StatusBadge status={p.status} />
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-[#0F766E]">{p.passReference}</p>
                      <p className="mt-1 text-[#64748B]">
                        Rides remaining: <strong className="text-[#0F172A]">{p.remainingRides ?? 'Unlimited'}</strong>
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card
              title="Recent Notifications"
              actions={
                <Link to={APP_ROUTES.PASSENGER_NOTIFICATIONS} className="text-xs font-semibold text-[#0F766E] hover:underline">
                  View all &rarr;
                </Link>
              }
            >
              {notifications.length === 0 ? (
                <EmptyState icon={Bell} title="No recent alerts" />
              ) : (
                <div className="space-y-2.5 text-xs">
                  {notifications.slice(0, 4).map((n) => (
                    <div
                      key={n.id}
                      className={`rounded-xl border p-3 ${
                        n.isRead ? 'border-[#E2E8F0] bg-white' : 'border-[#0D9488]/30 bg-[#F0FDFA]'
                      }`}
                    >
                      <p className="font-semibold text-[#0F172A]">{n.title}</p>
                      <p className="mt-0.5 text-[#64748B] line-clamp-2">{n.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      </div>
    </PassengerLayout>
  );
}

import { ExchangeDialog } from './ExchangeDialog.jsx';

export function PassengerBookingsPage() {
  const [exchange, setExchange] = useState(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [detailBooking, setDetailBooking] = useState(null);
  const [confirmState, setConfirmState] = useState(null);
  const [refundTarget, setRefundTarget] = useState(null);
  const [refundReason, setRefundReason] = useState('Passenger requested refund prior to departure');
  const [busy, setBusy] = useState(false);

  const navigate = useNavigate();
  const toast = useToast();
  const { invalidateAll } = usePassengerActions();

  const bookingsQ = useQuery({
    queryKey: ['my-bookings'],
    queryFn: () => bookingService.listMyBookings({ limit: 50 })
  });

  const bookings = useMemo(() => bookingsQ.data?.data || [], [bookingsQ.data]);

  const filtered = useMemo(() => {
    return bookings.filter((b) => {
      if (statusFilter === 'UPCOMING' && (!['CONFIRMED', 'PENDING_PAYMENT'].includes(b.status) ||
          new Date(b.trip?.departureTime) <= new Date() || (b.status === 'PENDING_PAYMENT' && new Date(b.expiresAt) <= new Date()))) return false;
      if (statusFilter === 'COMPLETED' && !(b.status === 'CONFIRMED' && new Date(b.trip?.arrivalTime) <= new Date())) return false;
      if (statusFilter === 'CANCELLED' && !['CANCELLED', 'REFUND_PENDING', 'REFUNDED'].includes(b.status)) return false;
      if (statusFilter === 'EXPIRED' && b.status !== 'EXPIRED') return false;
      if (dateFilter) {
        const dep = formatAddisDateKey(b.trip?.departureTime);
        if (dep !== dateFilter) return false;
      }
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const match =
          b.bookingReference?.toLowerCase().includes(q) ||
          b.trip?.route?.originStation?.city?.toLowerCase().includes(q) ||
          b.trip?.route?.destinationStation?.city?.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [bookings, statusFilter, searchTerm, dateFilter]);

  async function executeCancel() {
    if (!confirmState) return;
    setBusy(true);
    try {
      await bookingService.cancelBooking(confirmState.id, 'Passenger cancelled booking via dashboard');
      toast.success('Booking cancelled and seats released');
      setConfirmState(null);
      await invalidateAll();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitRefund(e) {
    e.preventDefault();
    if (!refundTarget) return;
    setBusy(true);
    try {
      await paymentService.requestRefund({
        bookingId: refundTarget.id,
        reason: refundReason
      });
      toast.success('Refund request submitted for review');
      setRefundTarget(null);
      await invalidateAll();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <PassengerLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-page-heading font-heading text-[#0F172A]">My Bookings</h1>
            <p className="text-sm text-[#64748B]">View upcoming trips, complete pending payments, cancel, or request refunds.</p>
          </div>
          <Link to={APP_ROUTES.SEARCH}>
            <Button size="sm">Book New Trip</Button>
          </Link>
        </div>

        {/* Filter Bar */}
        <Card padding="sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {[
                ['ALL', 'All'],
                ['UPCOMING', 'Upcoming'],
                ['COMPLETED', 'Completed'],
                ['CANCELLED', 'Cancelled & Refunds'],
                ['EXPIRED', 'Expired']
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setStatusFilter(id)}
                  className={`min-h-[36px] rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                    statusFilter === id
                      ? 'bg-[#0F766E] text-white'
                      : 'bg-[#F8FAFC] text-[#475569] hover:bg-[#F1F5F9]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <SearchInput
                value={searchTerm}
                onChange={setSearchTerm}
                placeholder="Ref or city..."
                className="flex-1 sm:w-52"
              />
              <input
                type="date"
                aria-label="Filter by departure date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A]"
              />
            </div>
          </div>
        </Card>

        {bookingsQ.isLoading && <SkeletonBlock rows={4} />}
        {bookingsQ.isError && <ErrorAlert message={bookingsQ.error?.message} onRetry={bookingsQ.refetch} />}
        {!bookingsQ.isLoading && filtered.length === 0 && (
          <EmptyState
            icon={Ticket}
            title="No matching bookings"
            description="Adjust your filters or book a new intercity departure."
          />
        )}

        <div className="space-y-4">
          {filtered.map((b) => (
            <article key={b.id} className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-soft">
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div className="space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-[#0F172A]">{b.bookingReference}</span>
                    <StatusBadge status={b.status} />
                  </div>
                  <h2 className="font-heading text-base sm:text-lg font-bold text-[#0F172A]">
                    {b.trip?.route?.originStation?.city} &rarr; {b.trip?.route?.destinationStation?.city}
                  </h2>
                  <p className="text-[#64748B]">
                    Departs: <strong className="text-[#0F172A]">{formatUtcDateTime(b.trip?.departureTime)}</strong> &middot;
                    Seats: <strong className="font-mono text-[#0F766E]">{(b.bookingSeats || []).map((s) => s.seatNumber).join(', ')}</strong> &middot;
                    Total: <strong className="text-[#0F172A]">{formatMoney(b.totalAmountMinor, b.currency)}</strong>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => setDetailBooking(b)}>
                    View Details
                  </Button>
                  {b.status === 'PENDING_PAYMENT' && (
                    <Button
                      size="sm"
                      onClick={() => navigate(`${APP_ROUTES.PAYMENT_STATUS}?bookingId=${encodeURIComponent(b.id)}`)}
                    >
                      Complete Payment
                    </Button>
                  )}
                  {b.status === 'CONFIRMED' && b.trip?.status === 'SCHEDULED' && new Date(b.trip.departureTime) > new Date() &&
                    <Button size="sm" variant="outline" onClick={() => setExchange(b)}>Change seats or departure</Button>}
                  {b.tickets?.[0] && b.status === 'CONFIRMED' && (
                    <Link to={`/passenger/tickets/${b.tickets[0].id}`}>
                      <Button size="sm">View Ticket</Button>
                    </Link>
                  )}
                  {b.status === 'CONFIRMED' && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-amber-300 text-amber-900 hover:bg-amber-50"
                      onClick={() => setRefundTarget(b)}
                    >
                      Request Refund
                    </Button>
                  )}
                  {['PENDING_PAYMENT', 'CONFIRMED'].includes(b.status) && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-[#DC2626] hover:bg-red-50"
                      onClick={() => setConfirmState(b)}
                    >
                      Cancel Booking
                    </Button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>

      {exchange && <ExchangeDialog booking={exchange} close={() => setExchange(null)} onSaved={() => {
        setExchange(null);
        invalidateAll();
        toast.success('Reservation updated. Use your new tickets.');
      }}/>}
      {/* Booking Details Modal */}
      <ModalDialog
        open={Boolean(detailBooking)}
        onOpenChange={(open) => !open && setDetailBooking(null)}
        title={`Booking ${detailBooking?.bookingReference || ''}`}
        description={detailBooking?.trip?.operator?.name}
        maxWidth="max-w-2xl"
      >
        {detailBooking && (
          <div className="space-y-4 text-xs">
            <RouteTimeline
              originCity={detailBooking.trip?.route?.originStation?.city}
              originStation={detailBooking.trip?.route?.originStation?.name}
              destinationCity={detailBooking.trip?.route?.destinationStation?.city}
              destinationStation={detailBooking.trip?.route?.destinationStation?.name}
              departureTime={detailBooking.trip?.departureTime}
              arrivalTime={detailBooking.trip?.arrivalTime}
              compact
            />
            <div className="grid gap-3 sm:grid-cols-2 rounded-xl bg-[#F8FAFC] p-4 border border-[#E2E8F0]">
              <div>
                <p className="text-[#64748B]">Passenger</p>
                <p className="font-semibold text-[#0F172A]">{detailBooking.passengerName}</p>
                <p className="text-[#64748B]">{detailBooking.passengerPhone}</p>
              </div>
              <div>
                <p className="text-[#64748B]">Fare Summary</p>
                <p className="font-bold text-[#0F766E] text-sm">
                  {formatMoney(detailBooking.totalAmountMinor, detailBooking.currency)}
                </p>
                <p className="text-[#64748B]">
                  Seats: {(detailBooking.bookingSeats || []).map((s) => s.seatNumber).join(', ')}
                </p>
              </div>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* Refund Request Modal */}
      <ModalDialog
        open={Boolean(refundTarget)}
        onOpenChange={(open) => !open && setRefundTarget(null)}
        title="Request Booking Refund"
        description={`Booking ${refundTarget?.bookingReference || ''} will be cancelled and seats released upon submitting.`}
      >
        <form onSubmit={submitRefund} className="space-y-4">
          <FormField id="refund-reason" label="Reason for Refund" required>
            <textarea
              id="refund-reason"
              required
              minLength={5}
              rows={3}
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              className="w-full rounded-xl border border-[#E2E8F0] p-3 text-sm text-[#0F172A]"
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRefundTarget(null)}>Cancel</Button>
            <Button type="submit" variant="danger" loading={busy}>Submit Refund Request</Button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(confirmState)}
        title="Cancel Booking"
        message={`Are you sure you want to cancel booking ${confirmState?.bookingReference || ''}?`}
        destructive
        loading={busy}
        onConfirm={executeCancel}
        onCancel={() => setConfirmState(null)}
      />
    </PassengerLayout>
  );
}

export function PassengerTicketsPage() {
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [reissueTarget, setReissueTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const { downloadTicketPdf, invalidateAll } = usePassengerActions();

  const ticketsQ = useQuery({
    queryKey: ['my-tickets'],
    queryFn: () => ticketService.listMyTickets({ limit: 50 })
  });

  const tickets = useMemo(() => ticketsQ.data?.data || [], [ticketsQ.data]);
  const filtered = useMemo(
    () => (statusFilter === 'ALL' ? tickets : tickets.filter((t) => t.status === statusFilter)),
    [tickets, statusFilter]
  );

  async function confirmReissue() {
    if (!reissueTarget) return;
    setBusy(true);
    try {
      await ticketService.reissueTicket(reissueTarget.id, 'Passenger requested QR token rotation');
      toast.success('Ticket reissued! Previous QR codes are now permanently invalid.');
      setReissueTarget(null);
      await invalidateAll();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <PassengerLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-page-heading font-heading text-[#0F172A]">My Digital Tickets</h1>
            <p className="text-sm text-[#64748B]">Present your QR boarding pass at the terminal or download a verified PDF.</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {['ALL', 'ACTIVE', 'USED', 'EXPIRED', 'REVOKED'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`min-h-[36px] rounded-xl px-3 py-1.5 text-xs font-semibold ${
                  statusFilter === st ? 'bg-[#0F766E] text-white' : 'border border-[#E2E8F0] bg-white text-[#475569]'
                }`}
              >
                {st === 'ALL' ? 'All Tickets' : st}
              </button>
            ))}
          </div>
        </div>

        {ticketsQ.isLoading && <SkeletonBlock rows={3} />}
        {ticketsQ.isError && <ErrorAlert message={ticketsQ.error?.message} onRetry={ticketsQ.refetch} />}
        {!ticketsQ.isLoading && filtered.length === 0 && (
          <EmptyState
            icon={Ticket}
            title="No tickets in this category"
            description="Confirmed bookings issue tamper-resistant digital boarding tickets here."
          />
        )}

        <div className="space-y-5">
          {filtered.map((t) => (
            <DigitalTicketCard
              key={t.id}
              ticket={t}
              compact
              onDownloadPdf={downloadTicketPdf}
              onReissue={(ticket) => setReissueTarget(ticket)}
            />
          ))}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(reissueTarget)}
        title="Reissue Security QR Token"
        message={`Reissuing ticket ${reissueTarget?.ticketReference || ''} rotates its cryptographic QR token and permanently invalidates older screenshots or PDFs.`}
        loading={busy}
        onConfirm={confirmReissue}
        onCancel={() => setReissueTarget(null)}
      />
    </PassengerLayout>
  );
}

export function DigitalTicketDetailPage() {
  const { id } = useParams();
  const [reissueOpen, setReissueOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const { downloadTicketPdf, invalidateAll } = usePassengerActions();

  const ticketQ = useQuery({
    queryKey: ['ticket-detail', id],
    queryFn: () => ticketService.getTicketById(id)
  });

  async function handleReissue() {
    setBusy(true);
    try {
      await ticketService.reissueTicket(id, 'Passenger requested QR token rotation');
      toast.success('Ticket reissued with new QR token!');
      setReissueOpen(false);
      await Promise.all([ticketQ.refetch(), invalidateAll()]);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <PassengerLayout>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 no-print">
          <Link
            to={APP_ROUTES.PASSENGER_TICKETS}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#0F172A]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to My Tickets
          </Link>
          <Button size="sm" variant="outline" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" /> Print Boarding Pass
          </Button>
        </div>

        {ticketQ.isLoading && <SkeletonBlock rows={4} />}
        {ticketQ.isError && <ErrorAlert message={ticketQ.error?.message} onRetry={ticketQ.refetch} />}
        {ticketQ.data?.ticket && (
          <>
            <DigitalTicketCard
              ticket={ticketQ.data.ticket}
              qrToken={ticketQ.data.qrToken}
              qrDataUrl={ticketQ.data.qrDataUrl}
              showDetailsLink={false}
              onDownloadPdf={downloadTicketPdf}
              onReissue={() => setReissueOpen(true)}
            />

            {ticketQ.data.ticket.booking && (
              <Card title="Linked Booking & Security Status">
                <div className="flex flex-wrap items-center justify-between gap-4 text-xs">
                  <div className="space-y-1">
                    <p className="text-[#64748B]">Booking Reference</p>
                    <p className="font-mono font-bold text-[#0F172A]">
                      {ticketQ.data.ticket.booking.bookingReference}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-[#64748B]">Issued At</p>
                    <p className="font-semibold text-[#0F172A]">
                      {formatUtcDateTime(ticketQ.data.ticket.issuedAt)}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-[#64748B]">Valid Until</p>
                    <p className="font-semibold text-[#0F172A]">
                      {formatUtcDateTime(ticketQ.data.ticket.expiresAt)}
                    </p>
                  </div>
                  <Link to={APP_ROUTES.PASSENGER_BOOKINGS}>
                    <Button size="sm" variant="outline">View Booking</Button>
                  </Link>
                </div>
              </Card>
            )}
          </>
        )}
      </div>

      <ConfirmDialog
        open={reissueOpen}
        title="Reissue Security QR Token"
        message="Rotating this QR token invalidates all previous copies of this ticket."
        loading={busy}
        onConfirm={handleReissue}
        onCancel={() => setReissueOpen(false)}
      />
    </PassengerLayout>
  );
}

export function PassengerPassesPage() {
  const [filter, setFilter] = useState('ALL');
  const [busyId, setBusyId] = useState(null);
  const navigate = useNavigate();
  const toast = useToast();
  const { invalidateAll } = usePassengerActions();

  const passesQ = useQuery({
    queryKey: ['my-passes'],
    queryFn: () => passService.listMyPasses()
  });

  const passes = useMemo(() => passesQ.data?.data || [], [passesQ.data]);
  const filtered = useMemo(() => {
    if (filter === 'ALL') return passes;
    if (filter === 'ACTIVE') return passes.filter((p) => p.status === 'ACTIVE');
    if (filter === 'UPCOMING') return passes.filter((p) => p.status === 'INACTIVE');
    return passes.filter((p) => ['EXPIRED', 'REVOKED', 'SUSPENDED'].includes(p.status));
  }, [passes, filter]);

  async function handleActivate(passId) {
    setBusyId(passId);
    try {
      await passService.activatePass(passId);
      toast.success('Bus pass activated!');
      await invalidateAll();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
    }
  }

  function handleRenew(passId) {
    navigate(`${APP_ROUTES.PASS_CHECKOUT}?renewPassId=${encodeURIComponent(passId)}`);
  }

  function handleCompletePayment(busPass) {
    const latestPayment = (busPass.payments || [])[0];
    const query = latestPayment?.id
      ? `?passId=${encodeURIComponent(busPass.id)}&paymentId=${encodeURIComponent(latestPayment.id)}`
      : `?passId=${encodeURIComponent(busPass.id)}`;
    navigate(`${APP_ROUTES.PAYMENT_STATUS}${query}`);
  }

  return (
    <PassengerLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-page-heading font-heading text-[#0F172A]">My Bus Passes</h1>
            <p className="text-sm text-[#64748B]">Track remaining rides, pass validity progress, and digital pass QR codes.</p>
          </div>
          <Link to={APP_ROUTES.PASSES}>
            <Button size="sm">Purchase New Pass</Button>
          </Link>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            ['ALL', 'All Passes'],
            ['ACTIVE', 'Active'],
            ['UPCOMING', 'Ready to Activate'],
            ['EXPIRED', 'Expired / Revoked']
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`min-h-[36px] rounded-xl px-3 py-1.5 text-xs font-semibold ${
                filter === key ? 'bg-[#0F766E] text-white' : 'border border-[#E2E8F0] bg-white text-[#475569]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {passesQ.isLoading && <SkeletonBlock rows={3} />}
        {passesQ.isError && <ErrorAlert message={passesQ.error?.message} onRetry={passesQ.refetch} />}
        {!passesQ.isLoading && filtered.length === 0 && (
          <EmptyState
            icon={CreditCard}
            title="No bus passes found"
            description="Purchase a Daily, Weekly, Monthly, or Route pass for commuter convenience."
            action={
              <Link to={APP_ROUTES.PASSES}>
                <Button>Browse Pass Plans</Button>
              </Link>
            }
          />
        )}

        <div className="space-y-4">
          {filtered.map((p) => (
            <div key={p.id} className="space-y-2">
            {p.status === 'ACTIVE' && p.expiresAt && new Date(p.expiresAt) - Date.now() <= 3 * 86400000 &&
              <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Renew soon. Your pass expires {formatUtcDateTime(p.expiresAt)}.</p>}
            <DigitalPassCard
              busPass={p}
              busy={busyId === p.id}
              onActivate={handleActivate}
              onRenew={handleRenew}
              onCompletePayment={handleCompletePayment}
            />
            <details className="rounded-xl border bg-white p-4 text-sm">
              <summary className="cursor-pointer font-semibold">Ride history · latest 20</summary>
              {!p.usages?.length && <p className="mt-2">No rides recorded.</p>}
              {p.usages?.map(ride => <p key={ride.id} className="mt-2">{formatUtcDateTime(ride.usedAt)} · {ride.ridesDeducted} ride</p>)}
            </details>
            </div>
          ))}
        </div>
      </div>
    </PassengerLayout>
  );
}

export function PassengerPaymentsPage() {
  const navigate = useNavigate();
  const paymentsQ = useQuery({
    queryKey: ['my-payments'],
    queryFn: () => paymentService.listMyPayments({ limit: 50 })
  });
  const payments = paymentsQ.data?.data || [];

  function openPaymentStatus(r) {
    const params = new URLSearchParams();
    if (r.bookingId) params.set('bookingId', r.bookingId);
    if (r.busPassId) params.set('passId', r.busPassId);
    params.set('paymentId', r.id);
    navigate(`${APP_ROUTES.PAYMENT_STATUS}?${params.toString()}`);
  }

  const columns = [
    {
      key: 'paymentReference',
      label: 'Reference',
      render: (r) => <span className="font-mono text-xs font-bold">{r.paymentReference}</span>
    },
    {
      key: 'target',
      label: 'For',
      render: (r) => (
        <span className="text-xs text-[#475569]">
          {r.busPass
            ? `Pass ${r.busPass.passReference}`
            : r.booking
              ? `Booking ${r.booking.bookingReference}`
              : 'Transit order'}
        </span>
      )
    },
    {
      key: 'provider',
      label: 'Method',
      render: (r) => <span className="uppercase text-xs font-semibold">{r.provider}</span>
    },
    {
      key: 'amountMinor',
      label: 'Amount',
      render: (r) => <span className="font-bold">{formatMoney(r.amountMinor, r.currency)}</span>
    },
    {
      key: 'createdAt',
      label: 'Date',
      render: (r) => <span className="text-xs text-[#64748B]">{formatUtcDateTime(r.paidAt || r.createdAt)}</span>
    },
    {
      key: 'status',
      label: 'Status',
      render: (r) => <StatusBadge status={r.status} />
    },
    {
      key: 'actions',
      label: 'Action',
      render: (r) =>
        ['INITIATED', 'PENDING', 'FAILED'].includes(r.status) ? (
          <Button size="sm" onClick={() => openPaymentStatus(r)}>
            {r.status === 'FAILED' ? 'Retry Payment' : 'Complete Payment'}
          </Button>
        ) : (
          <Button size="sm" variant="outline" onClick={() => openPaymentStatus(r)}>
            View Receipt
          </Button>
        )
    }
  ];

  return (
    <PassengerLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-page-heading font-heading text-[#0F172A]">Payments</h1>
            <p className="text-sm text-[#64748B]">History of verified ticket and bus pass payments.</p>
          </div>
          <Link to={APP_ROUTES.PASSENGER_REFUNDS}>
            <Button size="sm" variant="outline">View Refunds</Button>
          </Link>
        </div>

        <Card>
          {paymentsQ.isLoading ? (
            <SkeletonBlock rows={3} />
          ) : (
            <DataTable
              columns={columns}
              data={payments}
              emptyIcon={Receipt}
              emptyTitle="No payment transactions yet"
              renderMobileCard={(r) => (
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-[#0F172A]">{r.paymentReference}</span>
                    <StatusBadge status={r.status} />
                  </div>
                  <div className="flex justify-between text-[#64748B]">
                    <span>{r.provider?.toUpperCase()}</span>
                    <strong className="text-sm text-[#0F172A]">{formatMoney(r.amountMinor, r.currency)}</strong>
                  </div>
                  <p className="text-[11px] text-[#64748B]">{formatUtcDateTime(r.paidAt || r.createdAt)}</p>
                  <Button
                    size="sm"
                    variant={['INITIATED', 'PENDING', 'FAILED'].includes(r.status) ? 'primary' : 'outline'}
                    className="w-full"
                    onClick={() => openPaymentStatus(r)}
                  >
                    {['INITIATED', 'PENDING', 'FAILED'].includes(r.status) ? 'Complete / Retry Payment' : 'View Receipt'}
                  </Button>
                </div>
              )}
            />
          )}
        </Card>
      </div>
    </PassengerLayout>
  );
}

export function PassengerRefundsPage() {
  const [selectedBookingId, setSelectedBookingId] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const toast = useToast();
  const { invalidateAll } = usePassengerActions();

  const refundsQ = useQuery({ queryKey: ['my-refunds'], queryFn: () => paymentService.listMyRefunds() });
  const bookingsQ = useQuery({ queryKey: ['my-bookings'], queryFn: () => bookingService.listMyBookings({ limit: 50 }) });

  const refunds = refundsQ.data?.data || [];
  const eligibleBookings = (bookingsQ.data?.data || []).filter((b) => b.status === 'CONFIRMED');

  async function handleRequest(e) {
    e.preventDefault();
    if (!selectedBookingId) return;
    setSubmitting(true);
    try {
      await paymentService.requestRefund({ bookingId: selectedBookingId, reason });
      toast.success('Refund request submitted for review.');
      setSelectedBookingId('');
      setReason('');
      await invalidateAll();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PassengerLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-page-heading font-heading text-[#0F172A]">Refunds</h1>
          <p className="text-sm text-[#64748B]">Submit refund requests for eligible pre-departure bookings and track review progress.</p>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card title="Request Refund" className="lg:col-span-5 h-fit">
            {eligibleBookings.length === 0 ? (
              <p className="text-xs text-[#64748B]">
                No confirmed pre-departure bookings are currently eligible for a new refund request.
              </p>
            ) : (
              <form onSubmit={handleRequest} className="space-y-4 text-xs">
                <FormField id="rfd-booking" label="Confirmed Booking" required>
                  <select
                    id="rfd-booking"
                    required
                    value={selectedBookingId}
                    onChange={(e) => setSelectedBookingId(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs text-[#0F172A]"
                  >
                    <option value="">Select booking...</option>
                    {eligibleBookings.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.bookingReference} · {b.trip?.route?.originStation?.city} &rarr;{' '}
                        {b.trip?.route?.destinationStation?.city} ({formatMoney(b.totalAmountMinor, b.currency)})
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField id="rfd-reason" label="Reason" required>
                  <textarea
                    id="rfd-reason"
                    required
                    minLength={5}
                    rows={3}
                    placeholder="Explain why you need to cancel and refund..."
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] p-3 text-xs text-[#0F172A]"
                  />
                </FormField>
                <Button type="submit" variant="danger" loading={submitting} className="w-full">
                  <RotateCcw className="h-4 w-4" /> Submit Refund Request
                </Button>
              </form>
            )}
          </Card>

          <Card title="Refund Tracking" className="lg:col-span-7">
            {refundsQ.isLoading ? (
              <SkeletonBlock rows={3} />
            ) : refunds.length === 0 ? (
              <EmptyState icon={RotateCcw} title="No refund requests yet" />
            ) : (
              <div className="space-y-3 text-xs">
                {refunds.map((r) => (
                  <div key={r.id} className="rounded-xl border border-[#E2E8F0] p-4 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-[#0F172A]">{r.refundReference}</span>
                      <StatusBadge status={r.status} />
                    </div>
                    <p className="text-[#475569]">{r.reason}</p>
                    <div className="flex items-center justify-between pt-1 text-[#64748B]">
                      <span>{formatUtcDateTime(r.createdAt)}</span>
                      <strong className="text-sm text-[#0F172A]">{formatMoney(r.amountMinor, r.currency)}</strong>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </PassengerLayout>
  );
}

export function PassengerNotificationsPage() {
  const [filter, setFilter] = useState('ALL');
  const { invalidateAll } = usePassengerActions();
  const notifsQ = useQuery({ queryKey: ['my-notifications'], refetchInterval: 30000, queryFn: () => notificationService.listMine({ limit: 50 }) });

  const notifications = notifsQ.data?.data || [];
  const unreadCount = notifsQ.data?.meta?.unreadCount || 0;
  const shown = filter === 'UNREAD' ? notifications.filter((n) => !n.isRead) : notifications;

  return (
    <PassengerLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-page-heading font-heading text-[#0F172A]">Notifications</h1>
            <p className="text-sm text-[#64748B]">Booking confirmations, ticket readiness, schedule changes, and refund updates.</p>
          </div>
          {unreadCount > 0 && (
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                await notificationService.markAllRead();
                await invalidateAll();
              }}
            >
              <CheckCheck className="h-4 w-4" /> Mark All Read
            </Button>
          )}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setFilter('ALL')}
            className={`min-h-[36px] rounded-xl px-3 py-1.5 text-xs font-semibold ${
              filter === 'ALL' ? 'bg-[#0F766E] text-white' : 'border border-[#E2E8F0] bg-white text-[#475569]'
            }`}
          >
            All ({notifications.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('UNREAD')}
            className={`min-h-[36px] rounded-xl px-3 py-1.5 text-xs font-semibold ${
              filter === 'UNREAD' ? 'bg-[#0F766E] text-white' : 'border border-[#E2E8F0] bg-white text-[#475569]'
            }`}
          >
            Unread ({unreadCount})
          </button>
        </div>

        {notifsQ.isLoading ? (
          <SkeletonBlock rows={3} />
        ) : shown.length === 0 ? (
          <EmptyState icon={Bell} title="No notifications found" />
        ) : (
          <div className="space-y-3">
            {shown.map((n) => (
              <div
                key={n.id}
                className={`rounded-2xl border p-4 text-xs sm:text-sm ${
                  n.isRead ? 'border-[#E2E8F0] bg-white' : 'border-[#0D9488]/40 bg-[#F0FDFA]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#0F172A] px-2 py-0.5 text-[10px] font-bold text-white">
                      {String(n.eventType || 'ALERT').replace(/_/g, ' ')}
                    </span>
                    <h2 className="font-heading font-bold text-[#0F172A]">{n.title}</h2>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] text-[#64748B]">{formatUtcDateTime(n.createdAt)}</span>
                    {!n.isRead && (
                      <button
                        type="button"
                        onClick={async () => {
                          await notificationService.markRead(n.id);
                          await invalidateAll();
                        }}
                        className="font-semibold text-[#0F766E] hover:underline text-xs"
                      >
                        Mark as read
                      </button>
                    )}
                  </div>
                </div>
                <p className="mt-1.5 text-xs text-[#475569]">{n.message}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </PassengerLayout>
  );
}

export function PassengerProfilePage() {
  const { user, setUser, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const initials = (user?.fullName || 'U')
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  const [code, setCode] = useState('');
  const [sending, setSending] = useState(false);
  async function verifyEmail(confirm) {
    setSending(true);
    try {
      await authService.verifyEmail(confirm ? code.trim() : null);
      if (confirm) setUser(await authService.getMe());
      toast.success(confirm ? 'Email verified' : 'Check your email for a code valid for 15 minutes');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSending(false);
    }
  }

  async function saveProfile(e) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const updated = await authService.updateMe({ fullName, phone });
      setUser(updated);
      toast.success('Personal profile updated');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingProfile(false);
    }
  }

  async function changePassword(e) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error('New passwords do not match');
      return;
    }
    setSavingPassword(true);
    try {
      await authService.updateMe({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password changed. Please sign in again if prompted on another device.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <PassengerLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-page-heading font-heading text-[#0F172A]">Profile &amp; Security</h1>
          <p className="text-sm text-[#64748B]">Manage personal details, password security, and session status.</p>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <Card title="Personal Information">
              <div className="mb-5 flex items-center gap-4">
                <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#0F172A] font-heading text-xl font-bold text-white">
                  {initials}
                </span>
                <div>
                  <p className="font-heading text-base font-bold text-[#0F172A]">{user?.fullName}</p>
                  <p className="text-xs text-[#64748B]">{user?.email} &middot; {user?.role}</p>
                </div>
              </div>

              {!user?.emailVerifiedAt && (
                <div className="space-y-2 rounded-xl bg-slate-50 p-3">
                  <Button type="button" variant="outline" disabled={sending} onClick={() => verifyEmail(false)}>Send verification code</Button>
                  <TextInput aria-label="Email verification code" placeholder="16-character code" value={code} maxLength={16} onChange={e => setCode(e.target.value)} />
                  <Button type="button" disabled={sending || code.trim().length !== 16} onClick={() => verifyEmail(true)}>Verify email</Button>
                </div>
              )}
              <form onSubmit={saveProfile} className="space-y-4">
                <FormField id="prof-email" label={user?.emailVerifiedAt ? 'Email Address (Verified)' : 'Email Address (Unverified)'} hint="Contact support to change account email.">
                  <TextInput id="prof-email" disabled value={user?.email || ''} />
                </FormField>
                <FormField id="prof-name" label="Full Name" required>
                  <TextInput
                    id="prof-name"
                    icon={User}
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </FormField>
                <FormField id="prof-phone" label="Phone Number (Optional)">
                  <TextInput
                    id="prof-phone"
                    placeholder="+251911000000"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </FormField>
                <Button type="submit" loading={savingProfile}>Save Profile Changes</Button>
              </form>
            </Card>

            <Card title="Change Password" subtitle="Requires your current password for verification.">
              <form onSubmit={changePassword} className="space-y-4">
                <FormField id="sec-curr" label="Current Password" required>
                  <PasswordInput
                    id="sec-curr"
                    icon={Lock}
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                  />
                </FormField>
                <FormField id="sec-new" label="New Password" required>
                  <PasswordInput
                    id="sec-new"
                    icon={Lock}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                  <PasswordStrengthMeter password={newPassword} />
                </FormField>
                <FormField id="sec-conf" label="Confirm New Password" required>
                  <PasswordInput
                    id="sec-conf"
                    icon={Lock}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </FormField>
                <Button type="submit" variant="secondary" loading={savingPassword}>
                  Update Password
                </Button>
              </form>
            </Card>
          </div>

          <div className="space-y-6 lg:col-span-5">
            <Card title="Account Security &amp; Session" variant="muted">
              <div className="space-y-3 text-xs text-[#475569]">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 text-[#0F766E] shrink-0" />
                  <div>
                    <p className="font-bold text-[#0F172A]">Account Status</p>
                    <p className="mt-0.5">{user?.status || 'ACTIVE'}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Calendar className="mt-0.5 h-4 w-4 text-[#0F766E] shrink-0" />
                  <div>
                    <p className="font-bold text-[#0F172A]">Last Login</p>
                    <p className="mt-0.5">{formatUtcDateTime(user?.lastLoginAt)}</p>
                  </div>
                </div>
                <div className="border-t border-[#E2E8F0] pt-3">
                  <Button
                    variant="danger"
                    className="w-full"
                    onClick={async () => {
                      navigate(APP_ROUTES.HOME, { replace: true });
                      await logout();
                    }}
                  >
                    Sign Out of Current Session
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </PassengerLayout>
  );
}
