import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  Bell,
  Bus,
  Calendar,
  ClipboardList,
  DollarSign,
  Download,
  Edit3,
  MapPin,
  Plus,
  Printer,
  Upload,
  Users
} from 'lucide-react';
import { APP_ROUTES, TRIP_STATUS } from '../../constants/index.js';
import { authService, notificationService, operatorService, tripService } from '../../services/apiServices.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { OperatorLayout } from '../../components/layout/RoleLayouts.jsx';
import { Button } from '../../components/common/Button.jsx';
import { Card } from '../../components/common/Card.jsx';
import { DataTable, Pagination } from '../../components/common/DataTable.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { ConfirmDialog, ModalDialog } from '../../components/common/RadixPrimitives.jsx';
import { EmptyState, ErrorAlert, SkeletonBlock } from '../../components/common/UiFeedback.jsx';
import { FormField, PasswordInput, SearchInput, SelectInput, TextInput } from '../../components/forms/FormControls.jsx';
import { StatSummaryCard } from '../../components/dashboard/StatSummaryCard.jsx';
import { BreakdownPieChart, RevenueBarChart, TrendAreaChart } from '../../components/charts/AnalyticsCharts.jsx';
import { RouteTimeline } from '../../components/booking/RouteTimeline.jsx';
import { formatMoney, formatUtcDateTime } from '../../utils/formatCurrency.js';
import { formatDurationMinutes } from '../../utils/transitHelpers.js';

function useOperatorQueries() {
  const qc = useQueryClient();
  const busesQ = useQuery({ queryKey: ['op-buses'], queryFn: () => operatorService.listBuses() });
  const routesQ = useQuery({ queryKey: ['op-routes'], queryFn: () => operatorService.listRoutes() });
  const tripsQ = useQuery({ queryKey: ['op-trips'], queryFn: () => operatorService.listTrips() });
  const stationsQ = useQuery({ queryKey: ['all-stations'], queryFn: () => tripService.listStations() });
  const staffQ = useQuery({ queryKey: ['op-staff'], queryFn: () => operatorService.listStaff() });
  const revenueQ = useQuery({ queryKey: ['op-revenue'], queryFn: () => operatorService.getRevenueReport() });

  async function refreshAll() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['op-buses'] }),
      qc.invalidateQueries({ queryKey: ['op-routes'] }),
      qc.invalidateQueries({ queryKey: ['op-trips'] }),
      qc.invalidateQueries({ queryKey: ['all-stations'] }),
      qc.invalidateQueries({ queryKey: ['op-staff'] }),
      qc.invalidateQueries({ queryKey: ['op-revenue'] })
    ]);
  }

  return { busesQ, routesQ, tripsQ, stationsQ, staffQ, revenueQ, refreshAll };
}

export function OperatorOverviewPage() {
  const { busesQ, routesQ, tripsQ, revenueQ } = useOperatorQueries();

  const buses = useMemo(() => busesQ.data || [], [busesQ.data]);
  const routes = useMemo(() => routesQ.data || [], [routesQ.data]);
  const trips = useMemo(() => tripsQ.data || [], [tripsQ.data]);
  const revenue = revenueQ.data || {};

  const activeBuses = buses.filter((b) => b.status === 'ACTIVE').length;
  const scheduledTrips = trips.filter((t) => ['SCHEDULED', 'BOARDING'].includes(t.status));

  const occupancyStats = useMemo(() => {
    let totalCapacity = 0;
    let totalBooked = 0;
    const perTrip = trips.slice(0, 6).map((t) => {
      const cap = Number(t.bus?.totalSeats || 0);
      const avail = Number(t.availableSeats || 0);
      const sold = Math.max(0, cap - avail);
      totalCapacity += cap;
      totalBooked += sold;
      return {
        name: `${t.route?.originStation?.city?.slice(0, 3) || 'ORG'}-${t.route?.destinationStation?.city?.slice(0, 3) || 'DST'}`,
        value: cap > 0 ? Math.round((sold / cap) * 100) : 0
      };
    });
    const avgPct = totalCapacity > 0 ? Math.round((totalBooked / totalCapacity) * 100) : 0;
    return { perTrip, avgPct };
  }, [trips]);

  const fleetStatusChart = useMemo(
    () => [
      { name: 'Active', value: buses.filter((b) => b.status === 'ACTIVE').length, color: '#0D9488' },
      { name: 'Maintenance', value: buses.filter((b) => b.status === 'MAINTENANCE').length, color: '#F59E0B' },
      { name: 'Retired', value: buses.filter((b) => b.status === 'RETIRED').length, color: '#64748B' }
    ],
    [buses]
  );

  const dailyRevenueChart = useMemo(
    () =>
      (revenue.dailyTrend || []).map((d) => ({
        name: d.name || d.date,
        value: Number((Number(d.revenueMinor || 0) / 100).toFixed(2))
      })),
    [revenue.dailyTrend]
  );

  const routeRevenueChart = useMemo(
    () =>
      (revenue.routeBreakdown || []).slice(0, 6).map((r) => ({
        name: r.routeCode || r.routeName,
        value: Number((Number(r.revenueMinor || 0) / 100).toFixed(2))
      })),
    [revenue.routeBreakdown]
  );

  return (
    <OperatorLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-page-heading font-heading text-[#0F172A]">Operator Dashboard</h1>
            <p className="text-sm text-[#64748B]">
              Fleet availability, scheduled departures, seat occupancy, and confirmed revenue.
            </p>
          </div>
          <div className="flex gap-2">
            <Link to={APP_ROUTES.OPERATOR_TRIPS}>
              <Button size="sm"><Plus className="h-4 w-4" /> Schedule Trip</Button>
            </Link>
            <Link to={APP_ROUTES.OPERATOR_MANIFESTS}>
              <Button size="sm" variant="outline">Passenger Manifests</Button>
            </Link>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatSummaryCard
            label="Fleet (Active / Total)"
            value={`${activeBuses} / ${buses.length}`}
            hint={`${routes.length} active routes`}
            icon={Bus}
            tone="teal"
          />
          <StatSummaryCard
            label="Scheduled Trips"
            value={scheduledTrips.length}
            hint={`${trips.length} total recorded`}
            icon={Calendar}
            tone="navy"
          />
          <StatSummaryCard
            label="Avg Seat Occupancy"
            value={`${occupancyStats.avgPct}%`}
            hint={`${revenue.totalSeatsSold || 0} confirmed seats sold`}
            icon={Users}
            tone="amber"
          />
          <StatSummaryCard
            label="Confirmed Revenue"
            value={formatMoney(revenue.totalRevenueMinor || 0, revenue.currency || 'ETB')}
            hint={`${revenue.confirmedBookings || 0} confirmed bookings`}
            icon={DollarSign}
            tone="success"
          />
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="Trip Seat Occupancy (%)" subtitle="Booked share across recent departures">
            <RevenueBarChart data={occupancyStats.perTrip} />
          </Card>
          <Card title="Fleet Readiness Breakdown" subtitle="Active vs maintenance status across registered buses">
            <BreakdownPieChart data={fleetStatusChart} />
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="Confirmed Revenue Trend (ETB)" subtitle="Daily confirmed booking revenue from PostgreSQL">
            <TrendAreaChart data={dailyRevenueChart} color="#0D9488" />
          </Card>
          <Card title="Revenue by Corridor (ETB)" subtitle="Confirmed sales distributed across routes">
            <RevenueBarChart data={routeRevenueChart} />
          </Card>
        </div>

        <Card
          title="Upcoming Departures"
          actions={
            <Link to={APP_ROUTES.OPERATOR_TRIPS} className="text-xs font-semibold text-[#0F766E] hover:underline">
              Manage schedule &rarr;
            </Link>
          }
        >
          {tripsQ.isLoading ? (
            <SkeletonBlock rows={3} />
          ) : scheduledTrips.length === 0 ? (
            <EmptyState icon={Calendar} title="No upcoming departures scheduled" />
          ) : (
            <div className="space-y-3">
              {scheduledTrips.slice(0, 5).map((t) => (
                <div
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] p-3.5 text-xs"
                >
                  <div>
                    <p className="font-heading text-sm font-bold text-[#0F172A]">
                      {t.route?.originStation?.city} &rarr; {t.route?.destinationStation?.city}
                    </p>
                    <p className="text-[#64748B]">
                      Coach {t.bus?.plateNumber} ({t.bus?.model}) &middot; Departs{' '}
                      <strong className="text-[#0F172A]">{formatUtcDateTime(t.departureTime)}</strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-[#F0FDFA] px-2.5 py-1 font-semibold text-[#0F766E]">
                      {t.availableSeats}/{t.bus?.totalSeats} open
                    </span>
                    <StatusBadge status={t.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </OperatorLayout>
  );
}

export function OperatorBusesPage() {
  const { busesQ, refreshAll } = useOperatorQueries();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [addOpen, setAddOpen] = useState(false);
  const [editingBus, setEditingBus] = useState(null);
  const [busForm, setBusForm] = useState({
    plateNumber: '',
    model: '',
    seatLayoutType: 'STANDARD_2X2',
    totalSeats: 16,
    wifi: true,
    ac: true,
    usbCharging: true,
    recliner: false
  });
  const [editForm, setEditForm] = useState({ model: '', status: 'ACTIVE' });

  const buses = useMemo(() => busesQ.data || [], [busesQ.data]);
  const filtered = useMemo(() => {
    return buses.filter((b) => {
      if (statusFilter && b.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (!b.plateNumber?.toLowerCase().includes(q) && !b.model?.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [buses, search, statusFilter]);

  const pageSize = 10;
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  async function handleCreateBus(e) {
    e.preventDefault();
    try {
      await operatorService.createBus({
        plateNumber: busForm.plateNumber,
        model: busForm.model,
        seatLayoutType: busForm.seatLayoutType,
        totalSeats: Number(busForm.totalSeats),
        amenities: {
          wifi: busForm.wifi,
          ac: busForm.ac,
          usbCharging: busForm.usbCharging,
          recliner: busForm.recliner
        }
      });
      toast.success(`Bus ${busForm.plateNumber} added to fleet`);
      setAddOpen(false);
      setBusForm({
        plateNumber: '',
        model: '',
        seatLayoutType: 'STANDARD_2X2',
        totalSeats: 16,
        wifi: true,
        ac: true,
        usbCharging: true,
        recliner: false
      });
      await refreshAll();
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function handleSaveEdit(e) {
    e.preventDefault();
    if (!editingBus) return;
    try {
      await operatorService.updateBus(editingBus.id, editForm);
      toast.success(`Bus ${editingBus.plateNumber} updated`);
      setEditingBus(null);
      await refreshAll();
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function handleUploadImage(busId, file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await operatorService.uploadAsset({
          folder: 'buses',
          entityId: busId,
          contentType: file.type,
          base64Data: reader.result
        });
        toast.success('Bus image uploaded to S3 asset bucket');
        await refreshAll();
      } catch (err) {
        toast.error(err.message);
      }
    };
    reader.readAsDataURL(file);
  }

  const columns = [
    {
      key: 'plateNumber',
      label: 'Coach / Plate',
      render: (b) => (
        <div>
          <p className="font-mono font-bold text-[#0F172A]">{b.plateNumber}</p>
          <p className="text-xs text-[#64748B]">{b.model}</p>
        </div>
      )
    },
    {
      key: 'seatLayoutType',
      label: 'Layout & Capacity',
      render: (b) => (
        <span className="text-xs">
          {b.seatLayoutType} &middot; <strong>{b.totalSeats}</strong> seats
        </span>
      )
    },
    {
      key: 'imageS3Key',
      label: 'S3 Photo',
      render: (b) => (
        <div className="flex items-center gap-2">
          {b.imageS3Key ? (
            <span className="rounded bg-[#CCFBF1] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#0F766E]">
              Uploaded
            </span>
          ) : (
            <span className="text-xs text-[#64748B]">None</span>
          )}
          <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#E2E8F0] px-2 py-1 text-[11px] font-semibold hover:bg-[#F8FAFC]">
            <Upload className="h-3 w-3" /> Upload
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => handleUploadImage(b.id, e.target.files?.[0])}
            />
          </label>
        </div>
      )
    },
    {
      key: 'status',
      label: 'Status',
      render: (b) => <StatusBadge status={b.status} />
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (b) => (
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setEditingBus(b);
            setEditForm({ model: b.model, status: b.status });
          }}
        >
          <Edit3 className="h-3.5 w-3.5" /> Edit
        </Button>
      )
    }
  ];

  return (
    <OperatorLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-page-heading font-heading text-[#0F172A]">Fleet &amp; Buses</h1>
            <p className="text-sm text-[#64748B]">Manage coaches, seating capacities, amenities, operational statuses, and S3 photos.</p>
          </div>
          <Button onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" /> Register New Bus
          </Button>
        </div>

        <Card padding="sm">
          <div className="flex flex-wrap gap-3">
            <SearchInput value={search} onChange={setSearch} placeholder="Search plate or model..." className="flex-1 sm:max-w-xs" />
            <select
              aria-label="Filter buses by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-xs font-semibold"
            >
              <option value="">All Statuses</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="MAINTENANCE">MAINTENANCE</option>
              <option value="RETIRED">RETIRED</option>
            </select>
          </div>
        </Card>

        <Card>
          {busesQ.isLoading ? (
            <SkeletonBlock rows={3} />
          ) : (
            <>
              <DataTable columns={columns} data={paged} emptyIcon={Bus} emptyTitle="No buses registered" />
              <Pagination
                page={page}
                totalPages={Math.max(1, Math.ceil(filtered.length / pageSize))}
                totalItems={filtered.length}
                onPageChange={setPage}
              />
            </>
          )}
        </Card>
      </div>

      {/* Add Bus Dialog */}
      <ModalDialog open={addOpen} onOpenChange={setAddOpen} title="Register New Bus">
        <form onSubmit={handleCreateBus} className="space-y-4 text-xs">
          <FormField id="nb-plate" label="Plate Number" required>
            <TextInput
              id="nb-plate"
              required
              placeholder="ET-AA-9001"
              value={busForm.plateNumber}
              onChange={(e) => setBusForm((f) => ({ ...f, plateNumber: e.target.value }))}
            />
          </FormField>
          <FormField id="nb-model" label="Coach Model" required>
            <TextInput
              id="nb-model"
              required
              placeholder="Yutong ZK6122H9"
              value={busForm.model}
              onChange={(e) => setBusForm((f) => ({ ...f, model: e.target.value }))}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField id="nb-layout" label="Seat Layout">
              <SelectInput
                id="nb-layout"
                value={busForm.seatLayoutType}
                onChange={(e) => setBusForm((f) => ({ ...f, seatLayoutType: e.target.value }))}
              >
                <option value="STANDARD_2X2">Standard 2x2</option>
                <option value="VIP_2X1">VIP 2x1</option>
                <option value="MINIBUS">Minibus</option>
              </SelectInput>
            </FormField>
            <FormField id="nb-seats" label="Total Seats" required>
              <TextInput
                id="nb-seats"
                type="number"
                min="4"
                max="80"
                required
                value={busForm.totalSeats}
                onChange={(e) => setBusForm((f) => ({ ...f, totalSeats: e.target.value }))}
              />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1">
            {[
              ['wifi', 'Wi-Fi'],
              ['ac', 'Air Conditioning'],
              ['usbCharging', 'USB Power'],
              ['recliner', 'Reclining Seats']
            ].map(([key, label]) => (
              <label key={key} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={busForm[key]}
                  onChange={(e) => setBusForm((f) => ({ ...f, [key]: e.target.checked }))}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
          <Button type="submit" className="w-full">Register Bus</Button>
        </form>
      </ModalDialog>

      {/* Edit Bus Dialog */}
      <ModalDialog
        open={Boolean(editingBus)}
        onOpenChange={(o) => !o && setEditingBus(null)}
        title={`Edit Bus ${editingBus?.plateNumber || ''}`}
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <FormField id="eb-model" label="Model" required>
            <TextInput
              id="eb-model"
              required
              value={editForm.model}
              onChange={(e) => setEditForm((f) => ({ ...f, model: e.target.value }))}
            />
          </FormField>
          <FormField id="eb-status" label="Operational Status">
            <SelectInput
              id="eb-status"
              value={editForm.status}
              onChange={(e) => setEditForm((f) => ({ ...f, status: e.target.value }))}
            >
              <option value="ACTIVE">ACTIVE</option>
              <option value="MAINTENANCE">MAINTENANCE</option>
              <option value="RETIRED">RETIRED</option>
            </SelectInput>
          </FormField>
          <Button type="submit" className="w-full">Save Bus Changes</Button>
        </form>
      </ModalDialog>
    </OperatorLayout>
  );
}

export function OperatorSeatLayoutsPage() {
  const { busesQ, refreshAll } = useOperatorQueries();
  const toast = useToast();
  const buses = useMemo(() => busesQ.data || [], [busesQ.data]);
  const [selectedBusId, setSelectedBusId] = useState('');
  const activeBus = buses.find((b) => b.id === (selectedBusId || buses[0]?.id)) || null;
  const [localSeats, setLocalSeats] = useState(null);

  const seats = localSeats || activeBus?.seats || [];

  function cycleSeatType(seatNumber) {
    const nextOrder = { REGULAR: 'VIP', VIP: 'ACCESSIBLE', ACCESSIBLE: 'REGULAR' };
    const updated = seats.map((s) =>
      s.seatNumber === seatNumber ? { ...s, seatType: nextOrder[s.seatType] || 'REGULAR' } : s
    );
    setLocalSeats(updated);
  }

  async function saveSeatLayout() {
    if (!activeBus || !seats.length) return;
    try {
      await operatorService.configureBusSeats(
        activeBus.id,
        seats.map((s) => ({
          seatNumber: s.seatNumber,
          rowIndex: s.rowIndex,
          columnIndex: s.columnIndex,
          seatType: s.seatType,
          isActive: s.isActive !== false
        }))
      );
      toast.success('Bus seat configuration updated');
      setLocalSeats(null);
      await refreshAll();
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <OperatorLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-page-heading font-heading text-[#0F172A]">Seat Layout Configuration</h1>
            <p className="text-sm text-[#64748B]">Click any seat to toggle REGULAR / VIP / ACCESSIBLE class.</p>
          </div>
          {localSeats && (
            <Button onClick={saveSeatLayout}>Save Seat Configuration</Button>
          )}
        </div>

        <Card padding="sm">
          <FormField id="sl-bus" label="Select Bus">
            <SelectInput
              id="sl-bus"
              value={activeBus?.id || ''}
              onChange={(e) => {
                setSelectedBusId(e.target.value);
                setLocalSeats(null);
              }}
            >
              {buses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.plateNumber} · {b.model} ({b.seatLayoutType})
                </option>
              ))}
            </SelectInput>
          </FormField>
        </Card>

        {activeBus && (
          <Card title={`Deck Layout — ${activeBus.plateNumber}`} subtitle="Click seats to cycle class; buses with active scheduled trips cannot be reconfigured.">
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 max-w-md mx-auto">
              {seats.map((s) => (
                <button
                  key={s.seatNumber}
                  type="button"
                  onClick={() => cycleSeatType(s.seatNumber)}
                  className={`min-h-[48px] rounded-xl border p-2 text-xs font-bold transition-colors ${
                    s.seatType === 'VIP'
                      ? 'border-[#F59E0B] bg-amber-50 text-amber-900'
                      : s.seatType === 'ACCESSIBLE'
                        ? 'border-[#0D9488] bg-[#CCFBF1] text-[#0F766E]'
                        : 'border-[#E2E8F0] bg-white text-[#0F172A]'
                  }`}
                >
                  <div>{s.seatNumber}</div>
                  <div className="text-[10px] font-medium">{s.seatType}</div>
                </button>
              ))}
            </div>
          </Card>
        )}
      </div>
    </OperatorLayout>
  );
}

export function OperatorStationsPage() {
  const { stationsQ, refreshAll } = useOperatorQueries();
  const toast = useToast();
  const [form, setForm] = useState({ name: '', city: '', code: '', address: '' });

  async function createStation(e) {
    e.preventDefault();
    try {
      await operatorService.createStation(form);
      toast.success(`Station ${form.name} created`);
      setForm({ name: '', city: '', code: '', address: '' });
      await refreshAll();
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <OperatorLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-page-heading font-heading text-[#0F172A]">Transit Stations</h1>
          <p className="text-sm text-[#64748B]">Manage regional boarding and arrival terminal records.</p>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card title="Add Station" className="lg:col-span-4 h-fit">
            <form onSubmit={createStation} className="space-y-3 text-xs">
              <FormField id="st-name" label="Station Name" required>
                <TextInput id="st-name" required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
              </FormField>
              <FormField id="st-city" label="City" required>
                <TextInput id="st-city" required value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />
              </FormField>
              <FormField id="st-code" label="Station Code" required>
                <TextInput id="st-code" required placeholder="BDR-01" value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))} />
              </FormField>
              <FormField id="st-addr" label="Address">
                <TextInput id="st-addr" value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} />
              </FormField>
              <Button type="submit" className="w-full">Create Station</Button>
            </form>
          </Card>

          <Card title="Registered Stations" className="lg:col-span-8">
            <div className="grid gap-3 sm:grid-cols-2">
              {(stationsQ.data || []).map((st) => (
                <div key={st.id} className="flex items-start gap-3 rounded-xl border border-[#E2E8F0] p-3.5 text-xs">
                  <MapPin className="mt-0.5 h-4 w-4 text-[#0D9488] shrink-0" />
                  <div>
                    <p className="font-bold text-[#0F172A]">{st.name} <span className="font-mono text-[#0F766E]">({st.code})</span></p>
                    <p className="text-[#64748B]">{st.city}{st.address ? ` · ${st.address}` : ''}</p>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </OperatorLayout>
  );
}

export function OperatorRoutesPage() {
  const { routesQ, stationsQ, refreshAll } = useOperatorQueries();
  const toast = useToast();
  const [form, setForm] = useState({
    originStationId: '',
    destinationStationId: '',
    routeCode: '',
    name: '',
    distanceKm: 100,
    estimatedDurationMinutes: 90
  });
  const [editingRoute, setEditingRoute] = useState(null);

  const stations = stationsQ.data || [];
  const routes = routesQ.data || [];

  async function handleCreate(e) {
    e.preventDefault();
    try {
      await operatorService.createRoute({
        ...form,
        distanceKm: Number(form.distanceKm),
        estimatedDurationMinutes: Number(form.estimatedDurationMinutes)
      });
      toast.success('Route created');
      setForm({
        originStationId: '',
        destinationStationId: '',
        routeCode: '',
        name: '',
        distanceKm: 100,
        estimatedDurationMinutes: 90
      });
      await refreshAll();
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function handleSaveRouteEdit(e) {
    e.preventDefault();
    if (!editingRoute) return;
    try {
      await operatorService.updateRoute(editingRoute.id, {
        name: editingRoute.name,
        distanceKm: Number(editingRoute.distanceKm),
        estimatedDurationMinutes: Number(editingRoute.estimatedDurationMinutes),
        isActive: Boolean(editingRoute.isActive)
      });
      toast.success(`Route ${editingRoute.routeCode} updated`);
      setEditingRoute(null);
      await refreshAll();
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <OperatorLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-page-heading font-heading text-[#0F172A]">Routes</h1>
          <p className="text-sm text-[#64748B]">Configure origin-to-destination corridors and estimated durations.</p>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card title="Create Route" className="lg:col-span-4 h-fit">
            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <FormField id="rt-org" label="Origin Station" required>
                <SelectInput
                  id="rt-org"
                  required
                  value={form.originStationId}
                  onChange={(e) => setForm((f) => ({ ...f, originStationId: e.target.value }))}
                >
                  <option value="">Select origin...</option>
                  {stations.map((s) => (
                    <option key={s.id} value={s.id}>{s.city} - {s.name}</option>
                  ))}
                </SelectInput>
              </FormField>
              <FormField id="rt-dst" label="Destination Station" required>
                <SelectInput
                  id="rt-dst"
                  required
                  value={form.destinationStationId}
                  onChange={(e) => setForm((f) => ({ ...f, destinationStationId: e.target.value }))}
                >
                  <option value="">Select destination...</option>
                  {stations.map((s) => (
                    <option key={s.id} value={s.id}>{s.city} - {s.name}</option>
                  ))}
                </SelectInput>
              </FormField>
              <FormField id="rt-code" label="Route Code" required>
                <TextInput id="rt-code" required placeholder="ADD-BDR-01" value={form.routeCode} onChange={(e) => setForm((f) => ({ ...f, routeCode: e.target.value }))} />
              </FormField>
              <FormField id="rt-name" label="Route Name" required>
                <TextInput id="rt-name" required placeholder="Addis to Bahir Dar Express" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
              </FormField>
              <div className="grid grid-cols-2 gap-2">
                <FormField id="rt-km" label="Distance (km)" required>
                  <TextInput id="rt-km" type="number" min="1" required value={form.distanceKm} onChange={(e) => setForm((f) => ({ ...f, distanceKm: e.target.value }))} />
                </FormField>
                <FormField id="rt-dur" label="Duration (min)" required>
                  <TextInput id="rt-dur" type="number" min="10" required value={form.estimatedDurationMinutes} onChange={(e) => setForm((f) => ({ ...f, estimatedDurationMinutes: e.target.value }))} />
                </FormField>
              </div>
              <Button type="submit" className="w-full">Create Route</Button>
            </form>
          </Card>

          <Card title="Configured Corridors" className="lg:col-span-8">
            <div className="space-y-4">
              {routes.map((r) => (
                <div key={r.id} className="rounded-2xl border border-[#E2E8F0] p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs font-bold text-[#0F766E]">{r.routeCode}</span>
                      <h3 className="font-heading text-base font-bold text-[#0F172A]">{r.name}</h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={r.isActive ? 'ACTIVE' : 'INACTIVE'} />
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setEditingRoute({
                            id: r.id,
                            routeCode: r.routeCode,
                            name: r.name,
                            distanceKm: r.distanceKm,
                            estimatedDurationMinutes: r.estimatedDurationMinutes,
                            isActive: r.isActive !== false
                          })
                        }
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit
                      </Button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#64748B]">
                    <span>{r.originStation?.city} ({r.originStation?.name})</span>
                    <span>&rarr;</span>
                    <span>{r.destinationStation?.city} ({r.destinationStation?.name})</span>
                    <span>&middot; {r.distanceKm} km &middot; {formatDurationMinutes(r.estimatedDurationMinutes)}</span>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <ModalDialog
        open={Boolean(editingRoute)}
        onOpenChange={(o) => !o && setEditingRoute(null)}
        title={`Edit Route ${editingRoute?.routeCode || ''}`}
      >
        {editingRoute && (
          <form onSubmit={handleSaveRouteEdit} className="space-y-3 text-xs">
            <FormField id="er-name" label="Route Name" required>
              <TextInput
                id="er-name"
                required
                value={editingRoute.name}
                onChange={(e) => setEditingRoute((rt) => ({ ...rt, name: e.target.value }))}
              />
            </FormField>
            <div className="grid grid-cols-2 gap-2">
              <FormField id="er-km" label="Distance (km)" required>
                <TextInput
                  id="er-km"
                  type="number"
                  min="1"
                  required
                  value={editingRoute.distanceKm}
                  onChange={(e) => setEditingRoute((rt) => ({ ...rt, distanceKm: e.target.value }))}
                />
              </FormField>
              <FormField id="er-dur" label="Duration (min)" required>
                <TextInput
                  id="er-dur"
                  type="number"
                  min="10"
                  required
                  value={editingRoute.estimatedDurationMinutes}
                  onChange={(e) => setEditingRoute((rt) => ({ ...rt, estimatedDurationMinutes: e.target.value }))}
                />
              </FormField>
            </div>
            <FormField id="er-active" label="Corridor Status">
              <SelectInput
                id="er-active"
                value={editingRoute.isActive ? 'ACTIVE' : 'INACTIVE'}
                onChange={(e) => setEditingRoute((rt) => ({ ...rt, isActive: e.target.value === 'ACTIVE' }))}
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="INACTIVE">INACTIVE</option>
              </SelectInput>
            </FormField>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditingRoute(null)}>Cancel</Button>
              <Button type="submit">Save Route</Button>
            </div>
          </form>
        )}
      </ModalDialog>
    </OperatorLayout>
  );
}

function toDateTimeLocalInput(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function OperatorTripsPage() {
  const { busesQ, routesQ, tripsQ, staffQ, refreshAll } = useOperatorQueries();
  const toast = useToast();
  const [viewMode, setViewMode] = useState('table');
  const [tripForm, setTripForm] = useState({
    routeId: '',
    busId: '',
    inspectorUserId: '',
    departureTime: '',
    arrivalTime: ''
  });
  const [conflictError, setConflictError] = useState('');
  const [editingTrip, setEditingTrip] = useState(null);
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  const routes = routesQ.data || [];
  const buses = busesQ.data || [];
  const trips = useMemo(() => tripsQ.data || [], [tripsQ.data]);
  const inspectors = (staffQ.data || []).filter((st) => st.staffRole === 'INSPECTOR');

  const groupedByDate = useMemo(() => {
    const map = new Map();
    for (const t of trips) {
      const dateKey = t.departureTime ? new Date(t.departureTime).toISOString().slice(0, 10) : 'Unscheduled';
      if (!map.has(dateKey)) map.set(dateKey, []);
      map.get(dateKey).push(t);
    }
    return Array.from(map.entries());
  }, [trips]);

  function openEditTrip(t) {
    setEditError('');
    setEditingTrip({
      id: t.id,
      routeLabel: `${t.route?.originStation?.city || ''} -> ${t.route?.destinationStation?.city || ''}`,
      busId: t.busId || t.bus?.id || '',
      inspectorUserId: t.inspectorUserId || '',
      departureTime: toDateTimeLocalInput(t.departureTime),
      arrivalTime: toDateTimeLocalInput(t.arrivalTime),
      initialStatus: t.status,
      status: t.status || TRIP_STATUS.SCHEDULED
    });
  }

  async function handleSaveTripEdit(e) {
    e.preventDefault();
    if (!editingTrip) return;
    setEditError('');
    setSavingEdit(true);
    try {
      const original = trips.find(t => t.id === editingTrip.id);
      if (!original) throw new Error('Refresh the trip list before editing.');
      const changes = { status: editingTrip.status };
      if ((original.inspectorUserId || '') !== editingTrip.inspectorUserId) {
        changes.inspectorUserId = editingTrip.inspectorUserId || null;
      }
      for (const field of ['departureTime', 'arrivalTime']) {
        if (editingTrip[field] !== toDateTimeLocalInput(original[field])) {
          changes[field] = new Date(editingTrip[field]).toISOString();
        }
      }
      await operatorService.updateTrip(editingTrip.id, changes);
      toast.success('Trip updated successfully');
      setEditingTrip(null);
      await refreshAll();
    } catch (err) {
      setEditError(err.message);
      toast.error(err.message);
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleSchedule(e) {
    e.preventDefault();
    setConflictError('');
    try {
      await operatorService.createTrip({
        routeId: tripForm.routeId,
        busId: tripForm.busId,
        ...(tripForm.inspectorUserId ? { inspectorUserId: tripForm.inspectorUserId } : {}),
        departureTime: new Date(tripForm.departureTime).toISOString(),
        arrivalTime: new Date(tripForm.arrivalTime).toISOString()
      });
      toast.success('Trip scheduled successfully');
      setTripForm({ routeId: '', busId: '', inspectorUserId: '', departureTime: '', arrivalTime: '' });
      await refreshAll();
    } catch (err) {
      setConflictError(err.message);
      toast.error(err.message);
    }
  }

  async function confirmCancel() {
    if (!cancelTarget) return;
    setBusy(true);
    try {
      await operatorService.cancelTrip(cancelTarget.id, 'Operational rescheduling');
      toast.success('Trip cancelled; affected confirmed bookings queued for refund');
      setCancelTarget(null);
      await refreshAll();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <OperatorLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-page-heading font-heading text-[#0F172A]">Trip Scheduling</h1>
            <p className="text-sm text-[#64748B]">Schedule non-overlapping bus departures and assign inspectors.</p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant={viewMode === 'table' ? 'primary' : 'outline'} onClick={() => setViewMode('table')}>
              List View
            </Button>
            <Button size="sm" variant={viewMode === 'calendar' ? 'primary' : 'outline'} onClick={() => setViewMode('calendar')}>
              Calendar View
            </Button>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card title="Schedule New Trip" className="lg:col-span-4 h-fit">
            {conflictError && <ErrorAlert message={conflictError} title="Schedule conflict" />}
            <form onSubmit={handleSchedule} className="mt-3 space-y-3 text-xs">
              <FormField id="tr-route" label="Route" required>
                <SelectInput id="tr-route" required value={tripForm.routeId} onChange={(e) => setTripForm((f) => ({ ...f, routeId: e.target.value }))}>
                  <option value="">Select route...</option>
                  {routes.map((r) => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </SelectInput>
              </FormField>
              <FormField id="tr-bus" label="Assign Bus" required>
                <SelectInput id="tr-bus" required value={tripForm.busId} onChange={(e) => setTripForm((f) => ({ ...f, busId: e.target.value }))}>
                  <option value="">Select active bus...</option>
                  {buses.filter((b) => b.status === 'ACTIVE').map((b) => (
                    <option key={b.id} value={b.id}>{b.plateNumber} · {b.model} ({b.totalSeats} seats)</option>
                  ))}
                </SelectInput>
              </FormField>
              <FormField id="tr-insp" label="Assigned Inspector (Optional)">
                <SelectInput id="tr-insp" value={tripForm.inspectorUserId} onChange={(e) => setTripForm((f) => ({ ...f, inspectorUserId: e.target.value }))}>
                  <option value="">None / Any authorized staff</option>
                  {inspectors.map((st) => (
                    <option key={st.userId} value={st.userId}>{st.user?.fullName || st.userId}</option>
                  ))}
                </SelectInput>
              </FormField>
              <FormField id="tr-dep" label="Departure Date & Time" required>
                <TextInput id="tr-dep" type="datetime-local" required value={tripForm.departureTime} onChange={(e) => setTripForm((f) => ({ ...f, departureTime: e.target.value }))} />
              </FormField>
              <FormField id="tr-arr" label="Arrival Date & Time" required>
                <TextInput id="tr-arr" type="datetime-local" required value={tripForm.arrivalTime} onChange={(e) => setTripForm((f) => ({ ...f, arrivalTime: e.target.value }))} />
              </FormField>
              <Button type="submit" className="w-full">Schedule Trip</Button>
            </form>
          </Card>

          <Card title="Scheduled Departures" className="lg:col-span-8">
            {viewMode === 'calendar' ? (
              <div className="space-y-5">
                {groupedByDate.map(([dateKey, dayTrips]) => (
                  <div key={dateKey} className="space-y-2">
                    <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-[#0F766E] border-b border-[#E2E8F0] pb-1">
                      {dateKey}
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {dayTrips.map((t) => (
                        <div key={t.id} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs space-y-2">
                          <div className="flex justify-between items-center gap-2">
                            <span className="font-bold text-[#0F172A]">
                              {t.route?.originStation?.city} &rarr; {t.route?.destinationStation?.city}
                            </span>
                            <StatusBadge status={t.status} />
                          </div>
                          <p className="text-[#64748B]">{t.bus?.plateNumber} · {formatUtcDateTime(t.departureTime)}</p>
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[#0F766E] font-semibold">{t.availableSeats} seats available</p>
                            {t.status !== TRIP_STATUS.CANCELLED && (
                              <Button size="sm" variant="outline" onClick={() => openEditTrip(t)}>
                                <Edit3 className="h-3 w-3" /> Edit
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                {trips.map((t) => (
                  <div key={t.id} className="rounded-2xl border border-[#E2E8F0] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#64748B]">
                        Coach <strong className="font-mono text-[#0F172A]">{t.bus?.plateNumber}</strong> ·{' '}
                        <strong className="text-[#0F766E]">{t.availableSeats} open</strong>
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={t.status} />
                        {t.status !== TRIP_STATUS.CANCELLED && (
                          <Button size="sm" variant="outline" onClick={() => openEditTrip(t)}>
                            <Edit3 className="h-3.5 w-3.5" /> Edit
                          </Button>
                        )}
                        {['SCHEDULED', 'BOARDING'].includes(t.status) && (
                          <Button size="sm" variant="outline" className="text-[#DC2626]" onClick={() => setCancelTarget(t)}>
                            Cancel Trip
                          </Button>
                        )}
                      </div>
                    </div>
                    <RouteTimeline
                      originCity={t.route?.originStation?.city}
                      destinationCity={t.route?.destinationStation?.city}
                      departureTime={t.departureTime}
                      arrivalTime={t.arrivalTime}
                      compact
                    />
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      <ModalDialog
        open={Boolean(editingTrip)}
        onOpenChange={(o) => !o && !savingEdit && setEditingTrip(null)}
        title="Edit Scheduled Trip"
        description={editingTrip?.routeLabel || ''}
      >
        {editingTrip && (
          <form onSubmit={handleSaveTripEdit} className="space-y-3 text-xs">
            {editError && <ErrorAlert message={editError} title="Unable to update trip" />}
            <FormField id="et-bus" label="Assigned Bus" required>
              <SelectInput
                id="et-bus"
                disabled
                value={editingTrip.busId}
                onChange={(e) => setEditingTrip((tr) => ({ ...tr, busId: e.target.value }))}
              >
                {buses.filter((b) => b.status === 'ACTIVE').map((b) => (
                  <option key={b.id} value={b.id}>{b.plateNumber} · {b.model} ({b.totalSeats} seats)</option>
                ))}
              </SelectInput>
            </FormField>
            <div className="grid grid-cols-2 gap-2">
              <FormField id="et-insp" label="Assigned Inspector">
                <SelectInput
                  id="et-insp"
                  value={editingTrip.inspectorUserId}
                  onChange={(e) => setEditingTrip((tr) => ({ ...tr, inspectorUserId: e.target.value }))}
                >
                  <option value="">Any authorized staff</option>
                  {inspectors.map((st) => (
                    <option key={st.userId} value={st.userId}>{st.user?.fullName || st.userId}</option>
                  ))}
                </SelectInput>
              </FormField>
              <FormField id="et-status" label="Trip Status">
                <SelectInput
                  id="et-status"
                  value={editingTrip.status}
                  onChange={(e) => setEditingTrip((tr) => ({ ...tr, status: e.target.value }))}
                >
                  {Object.values(TRIP_STATUS)
                    .filter(s => s === editingTrip.initialStatus || ({
                      SCHEDULED: ['BOARDING', 'DEPARTED'], BOARDING: ['DEPARTED'], DEPARTED: ['COMPLETED']
                    })[editingTrip.initialStatus]?.includes(s))
                    .map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                </SelectInput>
              </FormField>
            </div>
            <FormField id="et-dep" label="Departure Date & Time" required>
              <TextInput
                id="et-dep"
                type="datetime-local"
                required
                value={editingTrip.departureTime}
                onChange={(e) => setEditingTrip((tr) => ({ ...tr, departureTime: e.target.value }))}
              />
            </FormField>
            <FormField id="et-arr" label="Arrival Date & Time" required>
              <TextInput
                id="et-arr"
                type="datetime-local"
                required
                value={editingTrip.arrivalTime}
                onChange={(e) => setEditingTrip((tr) => ({ ...tr, arrivalTime: e.target.value }))}
              />
            </FormField>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" disabled={savingEdit} onClick={() => setEditingTrip(null)}>Cancel</Button>
              <Button type="submit" loading={savingEdit}>Save Trip Changes</Button>
            </div>
          </form>
        )}
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Scheduled Trip"
        message="Cancelling this trip will mark affected confirmed bookings REFUND_PENDING and revoke issued tickets."
        destructive
        loading={busy}
        onConfirm={confirmCancel}
        onCancel={() => setCancelTarget(null)}
      />
    </OperatorLayout>
  );
}

export function OperatorFaresPage() {
  const { routesQ, refreshAll } = useOperatorQueries();
  const toast = useToast();
  const routes = useMemo(() => routesQ.data || [], [routesQ.data]);
  const [selectedRouteId, setSelectedRouteId] = useState('');
  const activeRouteId = selectedRouteId || routes[0]?.id || '';

  const faresQ = useQuery({
    queryKey: ['op-route-fares', activeRouteId],
    queryFn: () => operatorService.getRouteFares(activeRouteId),
    enabled: Boolean(activeRouteId)
  });

  const [fareForm, setFareForm] = useState({
    seatType: 'REGULAR',
    baseFareEtb: '250',
    discountEtb: '0',
    serviceFeeEtb: '15'
  });
  const [confirmOpen, setConfirmOpen] = useState(false);

  const previewFinal =
    Number(fareForm.baseFareEtb || 0) - Number(fareForm.discountEtb || 0) + Number(fareForm.serviceFeeEtb || 0);

  async function publishFare() {
    if (!activeRouteId) return;
    try {
      await operatorService.upsertFare({
        routeId: activeRouteId,
        seatType: fareForm.seatType,
        baseFareMinor: Math.round(Number(fareForm.baseFareEtb) * 100),
        discountMinor: Math.round(Number(fareForm.discountEtb) * 100),
        serviceFeeMinor: Math.round(Number(fareForm.serviceFeeEtb) * 100),
        currency: 'ETB'
      });
      toast.success('New fare version published');
      setConfirmOpen(false);
      await Promise.all([faresQ.refetch(), refreshAll()]);
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <OperatorLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-page-heading font-heading text-[#0F172A]">Fare Management</h1>
          <p className="text-sm text-[#64748B]">
            Publish versioned ETB fare rules. Historical confirmed bookings always preserve their agreed snapshot price.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card title="Publish New Fare Version" className="lg:col-span-5 h-fit">
            <div className="space-y-3 text-xs">
              <FormField id="fr-route" label="Route" required>
                <SelectInput id="fr-route" value={activeRouteId} onChange={(e) => setSelectedRouteId(e.target.value)}>
                  {routes.map((r) => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </SelectInput>
              </FormField>
              <FormField id="fr-seat" label="Seat Class">
                <SelectInput id="fr-seat" value={fareForm.seatType} onChange={(e) => setFareForm((f) => ({ ...f, seatType: e.target.value }))}>
                  <option value="REGULAR">REGULAR</option>
                  <option value="VIP">VIP</option>
                  <option value="ACCESSIBLE">ACCESSIBLE</option>
                </SelectInput>
              </FormField>
              <div className="grid grid-cols-3 gap-2">
                <FormField id="fr-base" label="Base (ETB)">
                  <TextInput id="fr-base" type="number" min="0" value={fareForm.baseFareEtb} onChange={(e) => setFareForm((f) => ({ ...f, baseFareEtb: e.target.value }))} />
                </FormField>
                <FormField id="fr-disc" label="Discount">
                  <TextInput id="fr-disc" type="number" min="0" value={fareForm.discountEtb} onChange={(e) => setFareForm((f) => ({ ...f, discountEtb: e.target.value }))} />
                </FormField>
                <FormField id="fr-fee" label="Service Fee">
                  <TextInput id="fr-fee" type="number" min="0" value={fareForm.serviceFeeEtb} onChange={(e) => setFareForm((f) => ({ ...f, serviceFeeEtb: e.target.value }))} />
                </FormField>
              </div>
              <div className="rounded-xl bg-[#F0FDFA] p-3 border border-[#CCFBF1] flex justify-between items-center font-bold text-[#0F766E]">
                <span>Calculated Final Fare</span>
                <span className="text-base">ETB {Math.max(0, previewFinal).toFixed(2)}</span>
              </div>
              <Button className="w-full" onClick={() => setConfirmOpen(true)} disabled={!activeRouteId || previewFinal < 0}>
                Publish Fare Version
              </Button>
            </div>
          </Card>

          <Card title="Current Active Fare Rules" className="lg:col-span-7">
            {(faresQ.data || []).length === 0 ? (
              <EmptyState icon={DollarSign} title="No fare rules published for this route yet" />
            ) : (
              <div className="space-y-3">
                {(faresQ.data || []).map((rule) => {
                  const ver = rule.versions?.[0];
                  return (
                    <div key={rule.id} className="rounded-xl border border-[#E2E8F0] p-4 text-xs flex flex-wrap justify-between items-center gap-3">
                      <div>
                        <p className="font-heading text-sm font-bold text-[#0F172A]">
                          {rule.seatType} Class · Version {ver?.versionNumber || 1}
                        </p>
                        {ver && (
                          <p className="text-[#64748B] mt-0.5">
                            Base {formatMoney(ver.baseFareMinor, ver.currency)} − Discount{' '}
                            {formatMoney(ver.discountMinor, ver.currency)} + Fee{' '}
                            {formatMoney(ver.serviceFeeMinor, ver.currency)}
                          </p>
                        )}
                      </div>
                      <span className="font-heading text-lg font-extrabold text-[#0F766E]">
                        {ver ? formatMoney(ver.finalFareMinor, ver.currency) : '-'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm Fare Version Update"
        message={`Publish ${fareForm.seatType} fare of ETB ${previewFinal.toFixed(2)}? Existing confirmed bookings will keep their original locked snapshot prices.`}
        onConfirm={publishFare}
        onCancel={() => setConfirmOpen(false)}
      />
    </OperatorLayout>
  );
}

export function OperatorBookingsPage() {
  const { tripsQ } = useOperatorQueries();
  const [selected, setSelected] = useState('');
  const [search, setSearch] = useState('');
  const tripId = selected || tripsQ.data?.[0]?.id;
  const bookings = useQuery({
    queryKey: ['operator-bookings', tripId],
    enabled: Boolean(tripId),
    queryFn: () => operatorService.getTripBookings(tripId),
    refetchInterval: 30000
  });
  const rows = (bookings.data || []).filter(b =>
    [b.passengerName, b.bookingReference, b.status].join(' ').toLowerCase().includes(search.trim().toLowerCase())
  );
  return <OperatorLayout>
    <div className="space-y-4">
      <h1 className="text-page-heading font-heading">Bookings</h1>
      <Card title="Reservations and payment history">
        <div className="mb-4 grid gap-4 sm:grid-cols-2">
          <SelectInput aria-label="Trip" value={tripId || ''} onChange={e => setSelected(e.target.value)}>
            {(tripsQ.data || []).map(t => <option value={t.id} key={t.id}>
              {t.route?.originStation?.city} → {t.route?.destinationStation?.city} · {formatUtcDateTime(t.departureTime)}
            </option>)}
          </SelectInput>
          <SearchInput value={search} onChange={setSearch} placeholder="Search name, reference or status" />
        </div>
        {bookings.isError || tripsQ.isError ? <p role="alert">Could not load trip bookings.</p> :
          bookings.isLoading || tripsQ.isLoading ? <SkeletonBlock rows={3}/> :
          <DataTable data={rows} emptyTitle="No bookings found" columns={[
            { key: 'bookingReference', label: 'Reference' },
            { key: 'passengerName', label: 'Contact' },
            { key: 'createdAt', label: 'Booked', render: b => formatUtcDateTime(b.createdAt) },
            { key: 'status', label: 'Booking', render: b => <StatusBadge status={b.status}/> },
            { key: 'payments', label: 'Payment attempts', render: b => b.payments.map(p => p.status).join(', ') || 'None' },
            { key: 'totalAmountMinor', label: 'Total', render: b => formatMoney(b.totalAmountMinor, b.currency) }
          ]}/>}
      </Card>
    </div>
  </OperatorLayout>;
}

export function OperatorManifestsPage() {
  const { tripsQ } = useOperatorQueries();
  const [selectedTripId, setSelectedTripId] = useState('');
  const [search, setSearch] = useState('');
  const trips = useMemo(() => tripsQ.data || [], [tripsQ.data]);
  const activeTripId = selectedTripId || trips[0]?.id || '';

  const manifestQ = useQuery({
    queryKey: ['op-manifest', activeTripId],
    refetchInterval: 15000,
    queryFn: () => operatorService.getManifest(activeTripId),
    enabled: Boolean(activeTripId)
  });

  const rows = (manifestQ.data?.passengerBookings || []).filter((b) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      b.passengerName?.toLowerCase().includes(q) ||
      b.bookingReference?.toLowerCase().includes(q) ||
      (b.bookingSeats || []).some((s) => s.seatNumber.toLowerCase().includes(q) || s.travelerName?.toLowerCase().includes(q))
    );
  });

  function exportCsv() {
    const csv = [
      'BookingRef,PassengerName,Phone,Seats,Amount,TicketStatuses',
      ...rows.map((b) =>
        [
          b.bookingReference,
          `"${b.passengerName}"`,
          b.passengerPhone,
          `"${(b.bookingSeats || []).map((s) => s.seatNumber).join(' ')}"`,
          b.totalAmountMinor,
          `"${(b.tickets || []).map((t) => `${t.seatNumber}:${t.status}`).join(' ')}"`
        ].join(',')
      )
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `manifest-${activeTripId.slice(0, 8)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <OperatorLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 no-print">
          <div>
            <h1 className="text-page-heading font-heading text-[#0F172A]">Passenger Manifests</h1>
            <p className="text-sm text-[#64748B]">Confirmed passenger lists, seat assignments, and boarding statuses per departure.</p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> Print Manifest
            </Button>
            <Button size="sm" onClick={exportCsv} disabled={rows.length === 0}>
              <Download className="h-4 w-4" /> Export CSV
            </Button>
          </div>
        </div>

        <Card padding="sm" className="no-print">
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectInput value={activeTripId} onChange={(e) => setSelectedTripId(e.target.value)}>
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.route?.originStation?.city} &rarr; {t.route?.destinationStation?.city} ({formatUtcDateTime(t.departureTime)})
                </option>
              ))}
            </SelectInput>
            <SearchInput value={search} onChange={setSearch} placeholder="Search passenger, booking ref, or seat..." />
          </div>
        </Card>

        <Card title={`Confirmed Manifest (${rows.length} bookings)`}>
          {manifestQ.isLoading ? (
            <SkeletonBlock rows={3} />
          ) : (
            <DataTable
              columns={[
                { key: 'bookingReference', label: 'Booking Ref', render: (r) => <span className="font-mono text-xs font-bold">{r.bookingReference}</span> },
                { key: 'passengerName', label: 'Passenger', render: (r) => <div><p className="font-semibold text-xs">{r.passengerName}</p><p className="text-[11px] text-[#64748B]">{r.passengerPhone}</p></div> },
                { key: 'seats', label: 'Seats', render: (r) => <span className="font-mono font-bold text-[#0F766E]">{(r.bookingSeats || []).map((s) => [s.seatNumber, s.travelerName].filter(Boolean).join(' · ')).join(', ')}</span> },
                { key: 'boarding', label: 'Ticket / Boarding Status', render: (r) => <div className="flex flex-wrap gap-1">{(r.tickets || []).map((t) => <StatusBadge key={t.id} status={t.status} label={`${t.seatNumber}: ${t.status}`} />)}</div> },
                { key: 'totalAmountMinor', label: 'Fare', render: (r) => <span className="font-bold text-xs">{formatMoney(r.totalAmountMinor, r.currency)}</span> }
              ]}
              data={rows}
              emptyIcon={ClipboardList}
              emptyTitle="No confirmed passengers for this trip"
            />
          )}
        </Card>
      </div>
    </OperatorLayout>
  );
}

export function OperatorStaffPage() {
  const { staffQ, refreshAll } = useOperatorQueries();
  const toast = useToast();
  const [form, setForm] = useState({ userId: '', staffRole: 'INSPECTOR' });
  const staff = staffQ.data || [];

  async function assign(e) {
    e.preventDefault();
    try {
      await operatorService.assignStaff(form);
      toast.success('Staff assignment updated');
      setForm({ userId: '', staffRole: 'INSPECTOR' });
      await refreshAll();
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <OperatorLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-page-heading font-heading text-[#0F172A]">Staff &amp; Inspectors</h1>
          <p className="text-sm text-[#64748B]">Manage dispatchers, managers, and boarding inspectors linked to your organization.</p>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card title="Assign Staff Member" className="lg:col-span-4 h-fit">
            <form onSubmit={assign} className="space-y-3 text-xs">
              <FormField id="st-uid" label="User UUID" required>
                <TextInput id="st-uid" required placeholder="User UUID" className="font-mono" value={form.userId} onChange={(e) => setForm((f) => ({ ...f, userId: e.target.value }))} />
              </FormField>
              <FormField id="st-role" label="Staff Role">
                <SelectInput id="st-role" value={form.staffRole} onChange={(e) => setForm((f) => ({ ...f, staffRole: e.target.value }))}>
                  <option value="INSPECTOR">INSPECTOR</option>
                  <option value="DISPATCHER">DISPATCHER</option>
                  <option value="MANAGER">MANAGER</option>
                </SelectInput>
              </FormField>
              <Button type="submit" className="w-full">Assign Staff</Button>
            </form>
          </Card>

          <Card title="Assigned Staff Directory" className="lg:col-span-8">
            {staff.length === 0 ? (
              <EmptyState icon={Users} title="No staff assigned" />
            ) : (
              <div className="space-y-2.5 text-xs">
                {staff.map((st) => (
                  <div key={st.id} className="flex items-center justify-between rounded-xl border border-[#E2E8F0] p-3.5">
                    <div>
                      <p className="font-bold text-[#0F172A]">{st.user?.fullName || st.userId}</p>
                      <p className="text-[#64748B]">{st.user?.email} &middot; {st.staffRole}</p>
                    </div>
                    <StatusBadge status={st.isActive ? 'ACTIVE' : 'INACTIVE'} />
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </OperatorLayout>
  );
}

export function OperatorReportsPage() {
  const { tripsQ, revenueQ } = useOperatorQueries();
  const revenue = revenueQ.data || {};
  const trips = tripsQ.data || [];

  const seatData = trips.slice(0, 8).map((t) => ({
    name: `${t.route?.originStation?.city?.slice(0, 3) || ''}-${t.route?.destinationStation?.city?.slice(0, 3) || ''}`,
    value: Math.max(0, Number(t.bus?.totalSeats || 0) - Number(t.availableSeats || 0))
  }));

  const dailyRevenueData = (revenue.dailyTrend || []).map((d) => ({
    name: d.name || d.date,
    value: Number((Number(d.revenueMinor || 0) / 100).toFixed(2))
  }));

  const routeBreakdown = revenue.routeBreakdown || [];
  const routeRevenueData = routeBreakdown.map((r) => ({
    name: r.routeCode || r.routeName,
    value: Number((Number(r.revenueMinor || 0) / 100).toFixed(2))
  }));

  return (
    <OperatorLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-page-heading font-heading text-[#0F172A]">Revenue Reports</h1>
          <p className="text-sm text-[#64748B]">Confirmed booking totals, daily revenue trajectory, and corridor breakdown.</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <StatSummaryCard label="Total Revenue" value={formatMoney(revenue.totalRevenueMinor || 0, revenue.currency || 'ETB')} icon={DollarSign} tone="success" />
          <StatSummaryCard label="Confirmed Bookings" value={revenue.confirmedBookings || 0} icon={BarChart3} tone="teal" />
          <StatSummaryCard label="Seats Sold" value={revenue.totalSeatsSold || 0} icon={Users} tone="navy" />
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="Daily Confirmed Revenue (ETB)" subtitle="Settled booking trend grouped by confirmation date">
            <TrendAreaChart data={dailyRevenueData} color="#0D9488" />
          </Card>
          <Card title="Revenue by Corridor (ETB)" subtitle="Aggregated across confirmed operator trips">
            <RevenueBarChart data={routeRevenueData} />
          </Card>
        </div>

        <Card title="Corridor Breakdown" subtitle="Detailed booking and seat counts per route">
          <DataTable
            columns={[
              { key: 'routeCode', label: 'Code', render: (r) => <span className="font-mono text-xs font-bold text-[#0F766E]">{r.routeCode}</span> },
              { key: 'routeName', label: 'Corridor', render: (r) => <span className="font-semibold text-[#0F172A]">{r.routeName}</span> },
              { key: 'bookings', label: 'Confirmed Bookings' },
              { key: 'seats', label: 'Seats Sold' },
              { key: 'revenueMinor', label: 'Revenue', render: (r) => <span className="font-bold text-[#0F172A]">{formatMoney(r.revenueMinor, revenue.currency || 'ETB')}</span> }
            ]}
            data={routeBreakdown}
            emptyIcon={BarChart3}
            emptyTitle="No confirmed route revenue recorded yet"
          />
        </Card>

        <Card title="Seats Sold per Departure" subtitle="Derived from live trip inventory">
          <RevenueBarChart data={seatData} />
        </Card>
      </div>
    </OperatorLayout>
  );
}

export function OperatorNotificationsPage() {
  const qc = useQueryClient();
  const notifsQ = useQuery({ queryKey: ['my-notifications'], queryFn: () => notificationService.listMine({ limit: 40 }) });
  const notifications = notifsQ.data?.data || [];

  return (
    <OperatorLayout>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <h1 className="text-page-heading font-heading text-[#0F172A]">Operator Notifications</h1>
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              await notificationService.markAllRead();
              await qc.invalidateQueries({ queryKey: ['my-notifications'] });
            }}
          >
            Mark All Read
          </Button>
        </div>
        <Card>
          {notifications.length === 0 ? (
            <EmptyState icon={Bell} title="No notifications" />
          ) : (
            <div className="space-y-2.5 text-xs">
              {notifications.map((n) => (
                <div key={n.id} className="rounded-xl border border-[#E2E8F0] p-3.5">
                  <p className="font-bold text-[#0F172A]">{n.title}</p>
                  <p className="text-[#64748B] mt-1">{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </OperatorLayout>
  );
}

export function OperatorSettingsPage() {
  const { user, setUser, logout } = useAuth();
  const toast = useToast();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  return (
    <OperatorLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-page-heading font-heading text-[#0F172A]">Operator Settings</h1>
            <p className="text-sm text-[#64748B]">Manage operator contact profile and account security.</p>
          </div>
          <Button variant="danger" size="sm" onClick={() => logout()}>
            Sign Out
          </Button>
        </div>
        <div className="grid gap-6 md:grid-cols-2">
        <Card title="Operator Account Profile">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const updated = await authService.updateMe({ fullName, phone });
                setUser(updated);
                toast.success('Profile saved');
              } catch (err) {
                toast.error(err.message);
              }
            }}
            className="space-y-4"
          >
            <FormField id="op-name" label="Full Name">
              <TextInput id="op-name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </FormField>
            <FormField id="op-phone" label="Phone">
              <TextInput id="op-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </FormField>
            <Button type="submit">Save Profile</Button>
          </form>
        </Card>
        <Card title="Security Password">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await authService.updateMe({ currentPassword, newPassword });
                setCurrentPassword('');
                setNewPassword('');
                toast.success('Password updated');
              } catch (err) {
                toast.error(err.message);
              }
            }}
            className="space-y-4"
          >
            <FormField id="op-cp" label="Current Password">
              <PasswordInput id="op-cp" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
            </FormField>
            <FormField id="op-np" label="New Password">
              <PasswordInput id="op-np" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            </FormField>
            <Button type="submit" variant="secondary">Update Password</Button>
          </form>
        </Card>
      </div>
      </div>
    </OperatorLayout>
  );
}
