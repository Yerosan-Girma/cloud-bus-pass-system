import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Ban,
  Building2,
  Bus,
  Cloud,
  CreditCard,
  Database,
  DollarSign,
  Download,
  Edit3,
  Eye,
  MapPin,
  Plus,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldAlert,
  Ticket,
  Users
} from 'lucide-react';
import {
  APP_ROUTES,
  BOOKING_STATUS,
  PASS_STATUS,
  PAYMENT_STATUS,
  TICKET_STATUS,
  USER_ROLES
} from '../../constants/index.js';
import { apiClient as noticeClient } from '../../services/apiClient.js';
import {
  adminService,
  operatorService,
  passService,
  tripService
} from '../../services/apiServices.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useHealthCheck } from '../../hooks/useHealthCheck.js';
import { AdminLayout } from '../../components/layout/RoleLayouts.jsx';
import { Button } from '../../components/common/Button.jsx';
import { Card } from '../../components/common/Card.jsx';
import { DataTable, Pagination } from '../../components/common/DataTable.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import {
  ConfirmDialog,
  ModalDialog,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger
} from '../../components/common/RadixPrimitives.jsx';
import { EmptyState, ErrorAlert, SkeletonBlock } from '../../components/common/UiFeedback.jsx';
import { FormField, PasswordInput, SearchInput, SelectInput, TextInput } from '../../components/forms/FormControls.jsx';
import { ProfileSettingsCards } from '../../components/dashboard/ProfileSettingsCards.jsx';
import { StatSummaryCard } from '../../components/dashboard/StatSummaryCard.jsx';
import { BreakdownPieChart, RevenueBarChart, TrendAreaChart } from '../../components/charts/AnalyticsCharts.jsx';
import { SystemHealthPanel } from '../../features/health/SystemHealthPanel.jsx';
import { formatMoney, formatUtcDateTime } from '../../utils/formatCurrency.js';

export function AdminOverviewPage() {
  const toast = useToast();
  const dashQ = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: adminService.getDashboard,
    refetchInterval: 15000
  });

  const metrics = dashQ.data || {};
  const ov = metrics.overview || {};

  async function handleExport(format) {
    try {
      const res = await adminService.exportReport(format);
      if (res.downloadUrl) window.open(res.downloadUrl, '_blank', 'noopener,noreferrer');
      toast.success(`Exported ${format.toUpperCase()} report to S3`);
    } catch (err) {
      toast.error(err.message);
    }
  }

  const bookingHealthData = [
    { name: 'Total Bookings', value: ov.totalBookings || 0 },
    { name: 'Confirmed', value: ov.confirmedBookings || 0 },
    { name: 'Failed Pays', value: ov.failedPayments || 0 },
    { name: 'Pending Refunds', value: ov.pendingRefunds || 0 }
  ];

  const validationChartData = Object.entries(metrics.validationStats || {}).map(([name, value]) => ({
    name: name.replace(/_/g, ' '),
    value: Number(value || 0),
    color:
      name === 'VALID'
        ? '#16A34A'
        : name === 'ALREADY_USED'
          ? '#D97706'
          : name === 'EXPIRED'
            ? '#64748B'
            : '#DC2626'
  }));

  const trendPoints = metrics.trends || [];
  const bookingTrendData = trendPoints.map((pt) => ({
    name: pt.name || pt.date,
    value: Number(pt.bookings || 0)
  }));
  const revenueTrendData = trendPoints.map((pt) => ({
    name: pt.name || pt.date,
    value: Number((Number(pt.revenueMinor || 0) / 100).toFixed(2))
  }));
  const routePerformance = metrics.routePerformance || [];
  const operatorPerformance = metrics.operatorPerformance || [];
  const recentTransactions = metrics.recentTransactions || [];

  if (dashQ.isLoading) {
    return (
      <AdminLayout>
        <SkeletonBlock rows={5} />
      </AdminLayout>
    );
  }
  if (dashQ.isError) {
    return (
      <AdminLayout>
        <ErrorAlert message={dashQ.error?.message} onRetry={dashQ.refetch} />
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-page-heading font-heading text-[#0F172A]">Administrator Console</h1>
            <p className="text-sm text-[#64748B]">
              Platform metrics, fraud alerts, validation breakdown, refunds, and AWS/LocalStack queue health.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => handleExport('csv')}>
              <Download className="h-3.5 w-3.5" /> Export S3 CSV
            </Button>
            <Button size="sm" onClick={() => handleExport('json')}>
              <Download className="h-3.5 w-3.5" /> Export S3 JSON
            </Button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatSummaryCard
            label="Users / Active Operators"
            value={`${ov.totalUsers || 0} / ${ov.activeOperators || 0}`}
            hint="Registered accounts & carriers"
            icon={Users}
            tone="navy"
          />
          <StatSummaryCard
            label="Buses / Routes / Trips"
            value={`${ov.registeredBuses || 0} / ${ov.activeRoutes || 0} / ${ov.scheduledTrips || 0}`}
            hint="Active fleet & corridors"
            icon={Bus}
            tone="teal"
          />
          <StatSummaryCard
            label="Confirmed / Total Bookings"
            value={`${ov.confirmedBookings || 0} / ${ov.totalBookings || 0}`}
            hint={`${ov.failedPayments || 0} failed payments`}
            icon={Ticket}
            tone="amber"
          />
          <StatSummaryCard
            label="Succeeded Revenue"
            value={formatMoney(ov.totalRevenueMinor || 0, ov.currency || 'ETB')}
            hint={`${ov.pendingRefunds || 0} pending refunds`}
            icon={DollarSign}
            tone="success"
          />
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="Booking & Payment Funnel" subtitle="Live PostgreSQL platform counts">
            <RevenueBarChart data={bookingHealthData} />
          </Card>
          <Card title="Ticket Validation Statistics" subtitle="Boarding scan outcomes across all trips">
            <BreakdownPieChart data={validationChartData} />
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="14-Day Booking Trend" subtitle="Daily reservation volume across all corridors">
            <TrendAreaChart data={bookingTrendData} color="#0D9488" />
          </Card>
          <Card title="14-Day Succeeded Revenue (ETB)" subtitle="Daily settled payment volume from PostgreSQL">
            <TrendAreaChart data={revenueTrendData} color="#0F172A" />
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card
            title="Route Performance"
            subtitle="Confirmed bookings and revenue by intercity corridor"
            actions={
              <Link to={APP_ROUTES.ADMIN_ROUTES} className="text-xs font-semibold text-[#0F766E] hover:underline">
                View routes &rarr;
              </Link>
            }
          >
            {routePerformance.length === 0 ? (
              <EmptyState icon={MapPin} title="No confirmed route activity yet" />
            ) : (
              <div className="space-y-2.5 text-xs">
                {routePerformance.map((rp) => (
                  <div
                    key={rp.routeId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] p-3"
                  >
                    <div>
                      <p className="font-semibold text-[#0F172A]">{rp.routeName}</p>
                      <p className="text-[#64748B]">
                        <span className="font-mono text-[#0F766E]">{rp.routeCode}</span> &middot; {rp.confirmedBookings} bookings &middot; {rp.seatsSold} seats
                      </p>
                    </div>
                    <strong className="font-mono text-[#0F172A]">
                      {formatMoney(rp.revenueMinor, rp.currency || ov.currency || 'ETB')}
                    </strong>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card
            title="Operator Performance"
            subtitle="Confirmed bookings and ticket sales by carrier"
            actions={
              <Link to={APP_ROUTES.ADMIN_OPERATORS} className="text-xs font-semibold text-[#0F766E] hover:underline">
                Manage operators &rarr;
              </Link>
            }
          >
            {operatorPerformance.length === 0 ? (
              <EmptyState icon={Building2} title="No confirmed operator revenue yet" />
            ) : (
              <div className="space-y-2.5 text-xs">
                {operatorPerformance.map((op) => (
                  <div
                    key={op.operatorId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] p-3"
                  >
                    <div>
                      <p className="font-semibold text-[#0F172A]">{op.operatorName}</p>
                      <p className="text-[#64748B]">
                        <span className="font-mono text-[#0F766E]">{op.operatorCode}</span> &middot; {op.confirmedBookings} bookings &middot; {op.seatsSold} seats
                      </p>
                    </div>
                    <strong className="font-mono text-[#0F172A]">
                      {formatMoney(op.revenueMinor, op.currency || ov.currency || 'ETB')}
                    </strong>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <Card
          title="Recent Payment Transactions"
          subtitle="Latest platform payment records across bookings and passes"
          actions={
            <Link to={APP_ROUTES.ADMIN_PAYMENTS} className="text-xs font-semibold text-[#0F766E] hover:underline">
              All payments &rarr;
            </Link>
          }
        >
          <DataTable
            columns={[
              {
                key: 'paymentReference',
                label: 'Payment Ref',
                render: (p) => <span className="font-mono text-xs font-bold text-[#0F172A]">{p.paymentReference}</span>
              },
              {
                key: 'user',
                label: 'Customer',
                render: (p) => (
                  <div className="text-xs">
                    <p className="font-semibold text-[#0F172A]">{p.user?.fullName || '-'}</p>
                    <p className="text-[#64748B]">{p.user?.email || ''}</p>
                  </div>
                )
              },
              {
                key: 'target',
                label: 'Target',
                render: (p) => (
                  <span className="font-mono text-xs text-[#0F766E]">
                    {p.booking?.bookingReference || p.busPass?.passReference || '-'}
                  </span>
                )
              },
              { key: 'provider', label: 'Provider' },
              {
                key: 'amountMinor',
                label: 'Amount',
                render: (p) => <span className="font-semibold">{formatMoney(p.amountMinor, p.currency)}</span>
              },
              { key: 'status', label: 'Status', render: (p) => <StatusBadge status={p.status} /> },
              {
                key: 'createdAt',
                label: 'Timestamp',
                render: (p) => <span className="text-xs text-[#64748B]">{formatUtcDateTime(p.paidAt || p.createdAt)}</span>
              }
            ]}
            data={recentTransactions}
            emptyIcon={DollarSign}
            emptyTitle="No transactions recorded yet"
          />
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card
            title="Fraud & Security Alerts"
            actions={<ShieldAlert className="h-4 w-4 text-[#DC2626]" />}
          >
            {(metrics.fraudAlerts?.suspiciousScans || []).length === 0 &&
            (metrics.fraudAlerts?.securityAudits || []).length === 0 ? (
              <EmptyState icon={ShieldAlert} title="No security alerts flagged" />
            ) : (
              <div className="space-y-2.5 text-xs">
                {(metrics.fraudAlerts?.suspiciousScans || []).slice(0, 5).map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50/60 p-3"
                  >
                    <span className="font-medium text-red-950">{s.failureReason || s.validationResult}</span>
                    <StatusBadge status={s.validationResult} />
                  </div>
                ))}
                {(metrics.fraudAlerts?.securityAudits || []).slice(0, 5).map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3"
                  >
                    <span className="font-medium text-amber-950">{a.action} &middot; {a.entityId}</span>
                    <span className="text-[#64748B]">{formatUtcDateTime(a.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card
            title="System Health & Queues"
            actions={
              <Link to={APP_ROUTES.ADMIN_MONITORING} className="text-xs font-semibold text-[#0F766E] hover:underline">
                Full monitoring &rarr;
              </Link>
            }
          >
            <div className="grid gap-3 sm:grid-cols-2 text-xs mb-4">
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 flex justify-between items-center">
                <span className="font-semibold text-[#0F172A]">PostgreSQL</span>
                <StatusBadge status={metrics.systemHealth?.postgres?.status} />
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 flex justify-between items-center">
                <span className="font-semibold text-[#0F172A]">AWS / LocalStack</span>
                <StatusBadge status={metrics.systemHealth?.localstack?.status} />
              </div>
            </div>
            <div className="space-y-2 text-xs">
              {(metrics.systemHealth?.queueStatus || []).map((q) => (
                <div key={q.queueName} className="flex items-center justify-between rounded-xl border border-[#E2E8F0] p-2.5">
                  <span className="font-mono text-[#0F172A] truncate max-w-[200px]">{q.queueName}</span>
                  <span className="text-[#64748B]">
                    Visible: <strong className="text-[#0F172A]">{q.visibleMessages ?? 'err'}</strong> &middot; In-flight:{' '}
                    <strong className="text-[#0F172A]">{q.inFlightMessages ?? '-'}</strong>
                  </span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </AdminLayout>
  );
}

export function AdminUsersPage() {
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [confirmAction, setConfirmAction] = useState(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [provisionResult, setProvisionResult] = useState(null);
  const [createForm, setCreateForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    role: USER_ROLES.OPERATOR,
    password: '',
    operatorId: '',
    operatorName: ''
  });
  const { user: currentUser } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();

  const usersQ = useQuery({
    queryKey: ['admin-users', page, role, status, search],
    queryFn: () =>
      adminService.listUsers({
        page,
        limit: 15,
        ...(role ? { role } : {}),
        ...(status ? { status } : {}),
        ...(search ? { search } : {})
      })
  });
  const opsQ = useQuery({ queryKey: ['admin-operators'], queryFn: () => adminService.listOperators() });
  const operators = opsQ.data || [];

  const users = usersQ.data?.data || [];
  const meta = usersQ.data?.meta || { page: 1, totalPages: 1, total: users.length };

  async function handleCreateUser(e) {
    e.preventDefault();
    setCreating(true);
    setProvisionResult(null);
    try {
      const payload = {
        fullName: createForm.fullName.trim(),
        email: createForm.email.trim(),
        role: createForm.role,
        ...(createForm.phone.trim() ? { phone: createForm.phone.trim() } : {}),
        ...(createForm.password ? { password: createForm.password } : {}),
        ...(createForm.operatorId ? { operatorId: createForm.operatorId } : {}),
        ...(!createForm.operatorId && createForm.role === USER_ROLES.OPERATOR && createForm.operatorName.trim()
          ? { operatorName: createForm.operatorName.trim() }
          : {})
      };
      const result = await adminService.createUser(payload);
      toast.success(`Created ${result.user.role} account for ${result.user.email}`);
      setProvisionResult(result);
      setCreateForm({
        fullName: '',
        email: '',
        phone: '',
        role: USER_ROLES.OPERATOR,
        password: '',
        operatorId: '',
        operatorName: ''
      });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin-users'] }),
        qc.invalidateQueries({ queryKey: ['admin-operators'] })
      ]);
      if (!result.temporaryPassword) {
        setAddModalOpen(false);
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setCreating(false);
    }
  }

  async function runUserMutation() {
    if (!confirmAction) return;
    try {
      if (confirmAction.type === 'status') {
        await adminService.updateUserStatus(confirmAction.user.id, confirmAction.nextStatus);
        toast.success(`User status updated to ${confirmAction.nextStatus}`);
      } else if (confirmAction.type === 'role') {
        await adminService.updateUserRole(confirmAction.user.id, confirmAction.nextRole);
        toast.success(`User role updated to ${confirmAction.nextRole}`);
      }
      setConfirmAction(null);
      await qc.invalidateQueries({ queryKey: ['admin-users'] });
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-page-heading font-heading text-[#0F172A]">User Management</h1>
            <p className="text-sm text-[#64748B]">Add operators and inspectors by email, assign roles, and control account access.</p>
          </div>
          <Button onClick={() => { setProvisionResult(null); setAddModalOpen(true); }}>
            <Plus className="h-4 w-4" /> Add User by Email
          </Button>
        </div>

        <Card padding="sm">
          <div className="grid gap-3 sm:grid-cols-3">
            <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search name or email..." />
            <SelectInput value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }}>
              <option value="">All Roles</option>
              {Object.values(USER_ROLES).map((r) => <option key={r} value={r}>{r}</option>)}
            </SelectInput>
            <SelectInput value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
              <option value="">All Statuses</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="SUSPENDED">SUSPENDED</option>
              <option value="LOCKED">LOCKED</option>
            </SelectInput>
          </div>
        </Card>

        <Card>
          {usersQ.isLoading ? (
            <SkeletonBlock rows={4} />
          ) : (
            <>
              <DataTable
                columns={[
                  {
                    key: 'fullName',
                    label: 'User',
                    render: (u) => (
                      <div>
                        <p className="font-semibold text-[#0F172A]">{u.fullName}</p>
                        <p className="text-xs text-[#64748B]">{u.email}</p>
                      </div>
                    )
                  },
                  { key: 'role', label: 'Role', render: (u) => <span className="font-mono text-xs font-bold text-[#0F766E]">{u.role}</span> },
                  { key: 'status', label: 'Status', render: (u) => <StatusBadge status={u.status} /> },
                  {
                    key: 'actions',
                    label: 'Actions',
                    render: (u) => {
                      const isSelf = u.id === currentUser?.id;
                      const nextStatus = u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
                      return (
                        <div className="flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isSelf}
                            onClick={() =>
                              setConfirmAction({
                                type: 'status',
                                user: u,
                                nextStatus,
                                title: `${nextStatus === 'SUSPENDED' ? 'Suspend' : 'Reactivate'} User`,
                                message: `Change ${u.email} status from ${u.status} to ${nextStatus}?`
                              })
                            }
                          >
                            {u.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                          </Button>
                          <select
                            disabled={isSelf}
                            aria-label={`Change role for ${u.email}`}
                            value={u.role}
                            onChange={(e) =>
                              setConfirmAction({
                                type: 'role',
                                user: u,
                                nextRole: e.target.value,
                                title: 'Change Account Role',
                                message: `Change ${u.email} role to ${e.target.value}?`
                              })
                            }
                            className="rounded-lg border border-[#E2E8F0] px-2 py-1 text-xs"
                          >
                            {Object.values(USER_ROLES).map((r) => <option key={r} value={r}>{r}</option>)}
                          </select>
                        </div>
                      );
                    }
                  }
                ]}
                data={users}
                emptyIcon={Users}
                emptyTitle="No users found"
              />
              <Pagination page={meta.page} totalPages={meta.totalPages} totalItems={meta.total} onPageChange={setPage} />
            </>
          )}
        </Card>
      </div>

      <ModalDialog
        open={addModalOpen}
        onOpenChange={setAddModalOpen}
        title="Add User Account"
        description="Provision an Operator, Inspector, Passenger, or Admin account by email."
      >
        {provisionResult?.temporaryPassword && (
          <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-950">
            <p className="font-bold">Account Created: {provisionResult.user?.email}</p>
            <p className="mt-1">
              Share this one-time temporary password cleanly so they can sign in and change it in Profile Settings:
            </p>
            <p className="mt-1.5 rounded bg-white px-2.5 py-1.5 font-mono font-bold text-[#0F172A] border border-emerald-200 select-all">
              {provisionResult.temporaryPassword}
            </p>
          </div>
        )}
        <form onSubmit={handleCreateUser} className="space-y-3 text-xs">
          <FormField id="add-u-name" label="Full Name" required>
            <TextInput
              id="add-u-name"
              required
              minLength={2}
              placeholder="e.g. Operator Manager"
              value={createForm.fullName}
              onChange={(e) => setCreateForm((f) => ({ ...f, fullName: e.target.value }))}
            />
          </FormField>
          <FormField id="add-u-email" label="Email Address" required>
            <TextInput
              id="add-u-email"
              type="email"
              required
              placeholder="user@example.com"
              value={createForm.email}
              onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-2">
            <FormField id="add-u-role" label="Role" required>
              <SelectInput
                id="add-u-role"
                value={createForm.role}
                onChange={(e) => setCreateForm((f) => ({ ...f, role: e.target.value }))}
              >
                <option value={USER_ROLES.OPERATOR}>OPERATOR</option>
                <option value={USER_ROLES.INSPECTOR}>INSPECTOR</option>
                <option value={USER_ROLES.PASSENGER}>PASSENGER</option>
                <option value={USER_ROLES.ADMIN}>ADMIN</option>
              </SelectInput>
            </FormField>
            <FormField id="add-u-phone" label="Phone (Optional)">
              <TextInput
                id="add-u-phone"
                placeholder="+251911000000"
                value={createForm.phone}
                onChange={(e) => setCreateForm((f) => ({ ...f, phone: e.target.value }))}
              />
            </FormField>
          </div>
          <FormField
            id="add-u-pw"
            label="Initial Password (Optional)"
            hint="Minimum 8 chars. Leave blank to auto-generate a temporary password."
          >
            <PasswordInput
              id="add-u-pw"
              minLength={8}
              placeholder="Set initial password or leave blank"
              value={createForm.password}
              onChange={(e) => setCreateForm((f) => ({ ...f, password: e.target.value }))}
            />
          </FormField>
          {[USER_ROLES.OPERATOR, USER_ROLES.INSPECTOR].includes(createForm.role) && (
            <FormField
              id="add-u-op"
              label="Link to Bus Operator (Recommended)"
              hint="Operators and Inspectors require a carrier assignment to manage fleet or view departures."
            >
              <SelectInput
                id="add-u-op"
                value={createForm.operatorId}
                onChange={(e) => setCreateForm((f) => ({ ...f, operatorId: e.target.value }))}
              >
                <option value="">-- Select Operator (or create new below) --</option>
                {operators.map((op) => (
                  <option key={op.id} value={op.id}>{op.name} ({op.code})</option>
                ))}
              </SelectInput>
            </FormField>
          )}
          {createForm.role === USER_ROLES.OPERATOR && !createForm.operatorId && (
            <FormField id="add-u-opname" label="New Operator Company Name (Optional)">
              <TextInput
                id="add-u-opname"
                placeholder="e.g. Nile Star Express"
                value={createForm.operatorName}
                onChange={(e) => setCreateForm((f) => ({ ...f, operatorName: e.target.value }))}
              />
            </FormField>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setAddModalOpen(false)}>Close</Button>
            <Button type="submit" loading={creating}>Create Account</Button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.title || ''}
        message={confirmAction?.message || ''}
        destructive={confirmAction?.nextStatus === 'SUSPENDED'}
        onConfirm={runUserMutation}
        onCancel={() => setConfirmAction(null)}
      />
    </AdminLayout>
  );
}

export function AdminOperatorsPage() {
  const toast = useToast();
  const qc = useQueryClient();
  const opsQ = useQuery({ queryKey: ['admin-operators'], queryFn: () => adminService.listOperators() });
  const usersQ = useQuery({ queryKey: ['admin-users-dropdown'], queryFn: () => adminService.listUsers({ limit: 100 }) });
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    ownerEmail: '',
    name: '',
    code: '',
    contactEmail: '',
    contactPhone: '',
    licenseNumber: ''
  });

  const operators = opsQ.data || [];
  const candidateOwners = (usersQ.data?.data || []).filter((u) => [USER_ROLES.OPERATOR, USER_ROLES.PASSENGER, USER_ROLES.ADMIN].includes(u.role));

  async function createOp(e) {
    e.preventDefault();
    try {
      await adminService.createOperator(form);
      toast.success(`Operator ${form.name} created`);
      setModalOpen(false);
      setForm({ ownerEmail: '', name: '', code: '', contactEmail: '', contactPhone: '', licenseNumber: '' });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin-operators'] }),
        qc.invalidateQueries({ queryKey: ['admin-users'] })
      ]);
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-page-heading font-heading text-[#0F172A]">Operator Management</h1>
            <p className="text-sm text-[#64748B]">Verify licensed transit operators and manage operational status.</p>
          </div>
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" /> Register Operator
          </Button>
        </div>

        <Card>
          <DataTable
            columns={[
              { key: 'name', label: 'Operator', render: (o) => <div><p className="font-bold">{o.name}</p><p className="font-mono text-xs text-[#0F766E]">{o.code}</p></div> },
              { key: 'contactEmail', label: 'Contact', render: (o) => <div className="text-xs"><p>{o.contactEmail}</p><p className="text-[#64748B]">{o.contactPhone}</p></div> },
              { key: 'licenseNumber', label: 'License', render: (o) => <span className="font-mono text-xs">{o.licenseNumber}</span> },
              { key: 'status', label: 'Status', render: (o) => <StatusBadge status={o.status} /> },
              {
                key: 'actions',
                label: 'Actions',
                render: (o) => (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      const next = o.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
                      await adminService.updateOperator(o.id, { status: next });
                      toast.success(`Operator status -> ${next}`);
                      await qc.invalidateQueries({ queryKey: ['admin-operators'] });
                    }}
                  >
                    {o.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                  </Button>
                )
              }
            ]}
            data={operators}
            emptyIcon={Building2}
            emptyTitle="No operators found"
          />
        </Card>
      </div>

      <ModalDialog open={modalOpen} onOpenChange={setModalOpen} title="Register Bus Operator">
        <form onSubmit={createOp} className="space-y-3 text-xs">
          <FormField id="op-owner" label="Owner Account Email" required>
            <TextInput
              id="op-owner"
              type="email"
              list="op-owner-suggestions"
              required
              placeholder="operator@example.com"
              value={form.ownerEmail}
              onChange={(e) => setForm((f) => ({ ...f, ownerEmail: e.target.value }))}
            />
            <datalist id="op-owner-suggestions">
              {candidateOwners.map((u) => (
                <option key={u.id} value={u.email}>{`${u.fullName} (${u.role})`}</option>
              ))}
            </datalist>
          </FormField>
          <FormField id="op-nm" label="Company Name" required>
            <TextInput id="op-nm" required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          </FormField>
          <div className="grid grid-cols-2 gap-2">
            <FormField id="op-cd" label="Code" required>
              <TextInput id="op-cd" required value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))} />
            </FormField>
            <FormField id="op-lic" label="License Number" required>
              <TextInput id="op-lic" required value={form.licenseNumber} onChange={(e) => setForm((f) => ({ ...f, licenseNumber: e.target.value }))} />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <FormField id="op-em" label="Contact Email" required>
              <TextInput id="op-em" type="email" required value={form.contactEmail} onChange={(e) => setForm((f) => ({ ...f, contactEmail: e.target.value }))} />
            </FormField>
            <FormField id="op-ph" label="Contact Phone" required>
              <TextInput id="op-ph" required value={form.contactPhone} onChange={(e) => setForm((f) => ({ ...f, contactPhone: e.target.value }))} />
            </FormField>
          </div>
          <Button type="submit" className="w-full">Create Operator</Button>
        </form>
      </ModalDialog>
    </AdminLayout>
  );
}

export function AdminStationsPage() {
  const toast = useToast();
  const qc = useQueryClient();
  const stationsQ = useQuery({ queryKey: ['all-stations'], queryFn: () => tripService.listStations() });
  const [form, setForm] = useState({ name: '', city: '', code: '', address: '' });
  const [editingStation, setEditingStation] = useState(null);

  async function addStation(e) {
    e.preventDefault();
    try {
      await adminService.createStation(form);
      toast.success(`Station ${form.name} created`);
      setForm({ name: '', city: '', code: '', address: '' });
      await qc.invalidateQueries({ queryKey: ['all-stations'] });
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function saveStationEdit(e) {
    e.preventDefault();
    if (!editingStation) return;
    try {
      await adminService.updateStation(editingStation.id, {
        name: editingStation.name,
        city: editingStation.city,
        address: editingStation.address || '',
        isActive: editingStation.isActive
      });
      toast.success(`Station ${editingStation.code} updated`);
      setEditingStation(null);
      await qc.invalidateQueries({ queryKey: ['all-stations'] });
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function toggleStationActive(station) {
    try {
      await adminService.updateStation(station.id, { isActive: !station.isActive });
      toast.success(`Station ${station.code} ${station.isActive ? 'deactivated' : 'activated'}`);
      await qc.invalidateQueries({ queryKey: ['all-stations'] });
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-page-heading font-heading text-[#0F172A]">Station Management</h1>
          <p className="text-sm text-[#64748B]">Manage official bus terminals across cities.</p>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card title="Add Terminal" className="lg:col-span-4 h-fit">
            <form onSubmit={addStation} className="space-y-3 text-xs">
              <FormField id="as-name" label="Station Name" required>
                <TextInput id="as-name" required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
              </FormField>
              <FormField id="as-city" label="City" required>
                <TextInput id="as-city" required value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />
              </FormField>
              <FormField id="as-code" label="Station Code" required>
                <TextInput id="as-code" required value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))} />
              </FormField>
              <FormField id="as-addr" label="Address">
                <TextInput id="as-addr" value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} />
              </FormField>
              <Button type="submit" className="w-full">Add Station</Button>
            </form>
          </Card>

          <Card title="Registered Stations" className="lg:col-span-8">
            <DataTable
              columns={[
                { key: 'code', label: 'Code', render: (s) => <span className="font-mono text-xs font-bold text-[#0F766E]">{s.code}</span> },
                {
                  key: 'name',
                  label: 'Terminal Name',
                  render: (s) => (
                    <div>
                      <p className="font-semibold text-[#0F172A]">{s.name}</p>
                      {s.address && <p className="text-xs text-[#64748B]">{s.address}</p>}
                    </div>
                  )
                },
                { key: 'city', label: 'City' },
                { key: 'isActive', label: 'Status', render: (s) => <StatusBadge status={s.isActive ? 'ACTIVE' : 'INACTIVE'} /> },
                {
                  key: 'actions',
                  label: 'Actions',
                  render: (s) => (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setEditingStation({
                            id: s.id,
                            code: s.code,
                            name: s.name || '',
                            city: s.city || '',
                            address: s.address || '',
                            isActive: Boolean(s.isActive)
                          })
                        }
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => toggleStationActive(s)}>
                        {s.isActive ? 'Deactivate' : 'Activate'}
                      </Button>
                    </div>
                  )
                }
              ]}
              data={stationsQ.data || []}
              emptyIcon={MapPin}
              emptyTitle="No stations found"
            />
          </Card>
        </div>
      </div>

      <ModalDialog
        open={Boolean(editingStation)}
        onOpenChange={(o) => !o && setEditingStation(null)}
        title={`Edit Station ${editingStation?.code || ''}`}
      >
        {editingStation && (
          <form onSubmit={saveStationEdit} className="space-y-3 text-xs">
            <FormField id="es-name" label="Station Name" required>
              <TextInput
                id="es-name"
                required
                value={editingStation.name}
                onChange={(e) => setEditingStation((st) => ({ ...st, name: e.target.value }))}
              />
            </FormField>
            <FormField id="es-city" label="City" required>
              <TextInput
                id="es-city"
                required
                value={editingStation.city}
                onChange={(e) => setEditingStation((st) => ({ ...st, city: e.target.value }))}
              />
            </FormField>
            <FormField id="es-addr" label="Address">
              <TextInput
                id="es-addr"
                value={editingStation.address}
                onChange={(e) => setEditingStation((st) => ({ ...st, address: e.target.value }))}
              />
            </FormField>
            <FormField id="es-active" label="Operational Status">
              <SelectInput
                id="es-active"
                value={editingStation.isActive ? 'ACTIVE' : 'INACTIVE'}
                onChange={(e) => setEditingStation((st) => ({ ...st, isActive: e.target.value === 'ACTIVE' }))}
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="INACTIVE">INACTIVE</option>
              </SelectInput>
            </FormField>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditingStation(null)}>Cancel</Button>
              <Button type="submit">Save Changes</Button>
            </div>
          </form>
        )}
      </ModalDialog>
    </AdminLayout>
  );
}

export function AdminGlobalResourcesPage({ resource }) {
  const busesQ = useQuery({ queryKey: ['admin-global-buses'], queryFn: () => operatorService.listBuses(), enabled: resource === 'buses' });
  const routesQ = useQuery({ queryKey: ['admin-global-routes'], queryFn: () => operatorService.listRoutes(), enabled: resource === 'routes' });
  const tripsQ = useQuery({ queryKey: ['admin-global-trips'], queryFn: () => operatorService.listTrips(), enabled: resource === 'trips' });

  const config = {
    buses: {
      title: 'Global Fleet & Buses',
      subtitle: 'All registered passenger coaches across operators.',
      loading: busesQ.isLoading,
      data: busesQ.data || [],
      columns: [
        { key: 'plateNumber', label: 'Plate', render: (b) => <span className="font-mono font-bold">{b.plateNumber}</span> },
        { key: 'model', label: 'Model' },
        { key: 'seatLayoutType', label: 'Layout' },
        { key: 'totalSeats', label: 'Capacity' },
        { key: 'status', label: 'Status', render: (b) => <StatusBadge status={b.status} /> }
      ]
    },
    routes: {
      title: 'Global Routes',
      subtitle: 'Intercity corridors across all active operators.',
      loading: routesQ.isLoading,
      data: routesQ.data || [],
      columns: [
        { key: 'routeCode', label: 'Code', render: (r) => <span className="font-mono font-bold text-[#0F766E]">{r.routeCode}</span> },
        { key: 'name', label: 'Corridor', render: (r) => <span className="font-semibold">{r.originStation?.city} &rarr; {r.destinationStation?.city}</span> },
        { key: 'operator', label: 'Operator', render: (r) => r.operator?.name || '-' },
        { key: 'distanceKm', label: 'Distance', render: (r) => `${r.distanceKm} km` },
        { key: 'isActive', label: 'Status', render: (r) => <StatusBadge status={r.isActive ? 'ACTIVE' : 'INACTIVE'} /> }
      ]
    },
    trips: {
      title: 'Global Scheduled Trips',
      subtitle: 'All upcoming and historical trip departures across the platform.',
      loading: tripsQ.isLoading,
      data: tripsQ.data || [],
      columns: [
        { key: 'route', label: 'Corridor', render: (t) => <span className="font-semibold">{t.route?.originStation?.city} &rarr; {t.route?.destinationStation?.city}</span> },
        { key: 'operator', label: 'Operator', render: (t) => t.operator?.name || '-' },
        { key: 'bus', label: 'Coach', render: (t) => <span className="font-mono text-xs">{t.bus?.plateNumber}</span> },
        { key: 'departureTime', label: 'Departure', render: (t) => formatUtcDateTime(t.departureTime) },
        { key: 'availableSeats', label: 'Open Seats' },
        { key: 'status', label: 'Status', render: (t) => <StatusBadge status={t.status} /> }
      ]
    }
  }[resource];

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-page-heading font-heading text-[#0F172A]">{config.title}</h1>
          <p className="text-sm text-[#64748B]">{config.subtitle}</p>
        </div>
        <Card>
          {config.loading ? <SkeletonBlock rows={4} /> : <DataTable columns={config.columns} data={config.data} />}
        </Card>
      </div>
    </AdminLayout>
  );
}

export function AdminBookingsPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);

  const dashQ = useQuery({ queryKey: ['admin-dashboard'], queryFn: adminService.getDashboard });
  const bookingsQ = useQuery({
    queryKey: ['admin-bookings', page, status, search],
    queryFn: () => adminService.listBookings({ page, limit: 15, status, search })
  });

  const ov = dashQ.data?.overview || {};
  const bookings = bookingsQ.data?.data || [];
  const meta = bookingsQ.data?.meta || { page: 1, totalPages: 1, total: bookings.length };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-page-heading font-heading text-[#0F172A]">Platform Bookings</h1>
          <p className="text-sm text-[#64748B]">Search and inspect all reservations, seat locks, and confirmed trips across carriers.</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <StatSummaryCard label="Total Bookings" value={ov.totalBookings || 0} icon={Ticket} tone="navy" />
          <StatSummaryCard label="Confirmed Bookings" value={ov.confirmedBookings || 0} icon={Ticket} tone="teal" />
          <StatSummaryCard label="Succeeded Revenue" value={formatMoney(ov.totalRevenueMinor || 0, ov.currency || 'ETB')} icon={DollarSign} tone="success" />
        </div>

        <Card padding="sm">
          <div className="grid gap-3 sm:grid-cols-2">
            <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search ref, passenger, email or phone..." />
            <SelectInput value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
              <option value="">All Booking Statuses</option>
              {Object.values(BOOKING_STATUS).map((s) => <option key={s} value={s}>{s}</option>)}
            </SelectInput>
          </div>
        </Card>

        <Card>
          {bookingsQ.isLoading ? (
            <SkeletonBlock rows={4} />
          ) : (
            <>
              <DataTable
                columns={[
                  { key: 'bookingReference', label: 'Booking Ref', render: (b) => <span className="font-mono text-xs font-bold text-[#0F172A]">{b.bookingReference}</span> },
                  {
                    key: 'route',
                    label: 'Corridor & Departure',
                    render: (b) => (
                      <div className="text-xs">
                        <p className="font-semibold text-[#0F172A]">
                          {b.trip?.route?.originStation?.city || '-'} &rarr; {b.trip?.route?.destinationStation?.city || '-'}
                        </p>
                        <p className="text-[#64748B]">
                          {b.trip?.operator?.name || '-'} &middot; {formatUtcDateTime(b.trip?.departureTime)}
                        </p>
                      </div>
                    )
                  },
                  {
                    key: 'passengerName',
                    label: 'Passenger',
                    render: (b) => (
                      <div className="text-xs">
                        <p className="font-semibold text-[#0F172A]">{b.passengerName}</p>
                        <p className="text-[#64748B]">{b.passengerPhone || b.passengerEmail}</p>
                      </div>
                    )
                  },
                  {
                    key: 'seats',
                    label: 'Seats',
                    render: (b) => (
                      <span className="font-mono text-xs font-bold text-[#0F766E]">
                        {(b.bookingSeats || []).map((s) => s.seatNumber).join(', ') || `${b.seatCount}`}
                      </span>
                    )
                  },
                  { key: 'totalAmountMinor', label: 'Total', render: (b) => <span className="font-semibold">{formatMoney(b.totalAmountMinor, b.currency)}</span> },
                  { key: 'status', label: 'Status', render: (b) => <StatusBadge status={b.status} /> },
                  {
                    key: 'actions',
                    label: 'Details',
                    render: (b) => (
                      <Button size="sm" variant="outline" onClick={() => setSelected(b)}>
                        <Eye className="h-3.5 w-3.5" /> Inspect
                      </Button>
                    )
                  }
                ]}
                data={bookings}
                emptyIcon={Ticket}
                emptyTitle="No bookings match your filters"
              />
              <Pagination page={meta.page} totalPages={meta.totalPages} totalItems={meta.total} onPageChange={setPage} />
            </>
          )}
        </Card>
      </div>

      <ModalDialog
        open={Boolean(selected)}
        onOpenChange={(o) => !o && setSelected(null)}
        title={`Booking ${selected?.bookingReference || ''}`}
        description={selected ? `${selected.trip?.route?.originStation?.city || ''} -> ${selected.trip?.route?.destinationStation?.city || ''}` : ''}
      >
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <div><span className="text-[#64748B]">Passenger</span><p className="font-semibold text-[#0F172A]">{selected.passengerName}</p></div>
              <div><span className="text-[#64748B]">Status</span><div className="mt-0.5"><StatusBadge status={selected.status} /></div></div>
              <div><span className="text-[#64748B]">Phone</span><p className="font-mono text-[#0F172A]">{selected.passengerPhone || '-'}</p></div>
              <div><span className="text-[#64748B]">Email</span><p className="text-[#0F172A] truncate">{selected.passengerEmail || selected.user?.email || '-'}</p></div>
              <div><span className="text-[#64748B]">Seats</span><p className="font-mono font-bold text-[#0F766E]">{(selected.bookingSeats || []).map((s) => s.seatNumber).join(', ')}</p></div>
              <div><span className="text-[#64748B]">Total Amount</span><p className="font-bold text-[#0F172A]">{formatMoney(selected.totalAmountMinor, selected.currency)}</p></div>
            </div>
            {(selected.tickets || []).length > 0 && (
              <div>
                <p className="font-semibold text-[#0F172A] mb-1.5">Issued Tickets</p>
                <div className="flex flex-wrap gap-2">
                  {selected.tickets.map((tk) => (
                    <StatusBadge key={tk.id} status={tk.status} label={`${tk.ticketReference} (${tk.seatNumber}): ${tk.status}`} />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </ModalDialog>
    </AdminLayout>
  );
}

export function AdminTicketsPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);

  const ticketsQ = useQuery({
    queryKey: ['admin-tickets', page, status, search],
    queryFn: () => adminService.listTickets({ page, limit: 15, status, search })
  });

  const tickets = ticketsQ.data?.data || [];
  const meta = ticketsQ.data?.meta || { page: 1, totalPages: 1, total: tickets.length };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-page-heading font-heading text-[#0F172A]">Digital Tickets &amp; Validations</h1>
          <p className="text-sm text-[#64748B]">Global digital boarding pass registry (QR validation secrets remain server-side only).</p>
        </div>

        <Card padding="sm">
          <div className="grid gap-3 sm:grid-cols-2">
            <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search ticket ref, passenger or seat..." />
            <SelectInput value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
              <option value="">All Ticket Statuses</option>
              {Object.values(TICKET_STATUS).map((s) => <option key={s} value={s}>{s}</option>)}
            </SelectInput>
          </div>
        </Card>

        <Card>
          {ticketsQ.isLoading ? (
            <SkeletonBlock rows={4} />
          ) : (
            <>
              <DataTable
                columns={[
                  { key: 'ticketReference', label: 'Ticket Ref', render: (t) => <span className="font-mono text-xs font-bold text-[#0F172A]">{t.ticketReference}</span> },
                  { key: 'booking', label: 'Booking Ref', render: (t) => <span className="font-mono text-xs text-[#0F766E]">{t.booking?.bookingReference || '-'}</span> },
                  {
                    key: 'route',
                    label: 'Corridor & Coach',
                    render: (t) => (
                      <div className="text-xs">
                        <p className="font-semibold text-[#0F172A]">
                          {t.trip?.route?.originStation?.city || '-'} &rarr; {t.trip?.route?.destinationStation?.city || '-'}
                        </p>
                        <p className="text-[#64748B]">{t.trip?.bus?.plateNumber || '-'} &middot; {formatUtcDateTime(t.trip?.departureTime)}</p>
                      </div>
                    )
                  },
                  { key: 'passengerName', label: 'Passenger' },
                  { key: 'seatNumber', label: 'Seat', render: (t) => <span className="font-mono font-bold text-[#0F766E]">{t.seatNumber}</span> },
                  { key: 'status', label: 'Status', render: (t) => <StatusBadge status={t.status} /> },
                  {
                    key: 'actions',
                    label: 'Details',
                    render: (t) => (
                      <Button size="sm" variant="outline" onClick={() => setSelected(t)}>
                        <Eye className="h-3.5 w-3.5" /> Inspect
                      </Button>
                    )
                  }
                ]}
                data={tickets}
                emptyIcon={Ticket}
                emptyTitle="No digital tickets found"
              />
              <Pagination page={meta.page} totalPages={meta.totalPages} totalItems={meta.total} onPageChange={setPage} />
            </>
          )}
        </Card>
      </div>

      <ModalDialog
        open={Boolean(selected)}
        onOpenChange={(o) => !o && setSelected(null)}
        title={`Ticket ${selected?.ticketReference || ''}`}
      >
        {selected && (
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs">
            <div><span className="text-[#64748B]">Passenger</span><p className="font-semibold text-[#0F172A]">{selected.passengerName}</p></div>
            <div><span className="text-[#64748B]">Seat</span><p className="font-mono font-bold text-[#0F766E]">{selected.seatNumber}</p></div>
            <div><span className="text-[#64748B]">Booking</span><p className="font-mono text-[#0F172A]">{selected.booking?.bookingReference || '-'}</p></div>
            <div><span className="text-[#64748B]">Status</span><div className="mt-0.5"><StatusBadge status={selected.status} /></div></div>
            <div><span className="text-[#64748B]">Operator</span><p className="font-semibold text-[#0F172A]">{selected.trip?.operator?.name || '-'}</p></div>
            <div><span className="text-[#64748B]">Validated At</span><p className="text-[#0F172A]">{selected.validatedAt ? formatUtcDateTime(selected.validatedAt) : 'Not validated'}</p></div>
          </div>
        )}
      </ModalDialog>
    </AdminLayout>
  );
}

export function AdminPaymentsPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [provider, setProvider] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);

  const dashQ = useQuery({ queryKey: ['admin-dashboard'], queryFn: adminService.getDashboard });
  const paymentsQ = useQuery({
    queryKey: ['admin-payments', page, status, provider, search],
    queryFn: () => adminService.listPayments({ page, limit: 15, status, provider, search })
  });

  const ov = dashQ.data?.overview || {};
  const payments = paymentsQ.data?.data || [];
  const meta = paymentsQ.data?.meta || { page: 1, totalPages: 1, total: payments.length };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-page-heading font-heading text-[#0F172A]">Payment Transactions &amp; Reconciliations</h1>
          <p className="text-sm text-[#64748B]">Audit payment provider settlements, webhook completions, and failed attempts.</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <StatSummaryCard label="Succeeded Revenue" value={formatMoney(ov.totalRevenueMinor || 0, ov.currency || 'ETB')} icon={DollarSign} tone="success" />
          <StatSummaryCard label="Failed Payments" value={ov.failedPayments || 0} icon={CreditCard} tone="amber" />
          <StatSummaryCard label="Pending Refunds" value={ov.pendingRefunds || 0} icon={RotateCcw} tone="navy" />
        </div>

        <Card padding="sm">
          <div className="grid gap-3 sm:grid-cols-3">
            <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search payment or provider ref..." />
            <SelectInput value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
              <option value="">All Payment Statuses</option>
              {Object.values(PAYMENT_STATUS).map((s) => <option key={s} value={s}>{s}</option>)}
            </SelectInput>
            <SelectInput value={provider} onChange={(e) => { setProvider(e.target.value); setPage(1); }}>
              <option value="">All Providers</option>
              <option value="MOCK">MOCK</option>
              <option value="CHAPA">CHAPA</option>
            </SelectInput>
          </div>
        </Card>

        <Card>
          {paymentsQ.isLoading ? (
            <SkeletonBlock rows={4} />
          ) : (
            <>
              <DataTable
                columns={[
                  { key: 'paymentReference', label: 'Payment Ref', render: (p) => <span className="font-mono text-xs font-bold text-[#0F172A]">{p.paymentReference}</span> },
                  {
                    key: 'user',
                    label: 'Customer',
                    render: (p) => (
                      <div className="text-xs">
                        <p className="font-semibold text-[#0F172A]">{p.user?.fullName || '-'}</p>
                        <p className="text-[#64748B]">{p.user?.email || ''}</p>
                      </div>
                    )
                  },
                  {
                    key: 'target',
                    label: 'Booking / Pass',
                    render: (p) => (
                      <span className="font-mono text-xs text-[#0F766E]">
                        {p.booking?.bookingReference || p.busPass?.passReference || '-'}
                      </span>
                    )
                  },
                  { key: 'provider', label: 'Provider' },
                  { key: 'amountMinor', label: 'Amount', render: (p) => <span className="font-semibold">{formatMoney(p.amountMinor, p.currency)}</span> },
                  { key: 'status', label: 'Status', render: (p) => <StatusBadge status={p.status} /> },
                  { key: 'createdAt', label: 'Timestamp', render: (p) => <span className="text-xs text-[#64748B]">{formatUtcDateTime(p.paidAt || p.createdAt)}</span> },
                  {
                    key: 'actions',
                    label: 'Details',
                    render: (p) => (
                      <Button size="sm" variant="outline" onClick={() => setSelected(p)}>
                        <Eye className="h-3.5 w-3.5" /> Inspect
                      </Button>
                    )
                  }
                ]}
                data={payments}
                emptyIcon={CreditCard}
                emptyTitle="No payment transactions found"
              />
              <Pagination page={meta.page} totalPages={meta.totalPages} totalItems={meta.total} onPageChange={setPage} />
            </>
          )}
        </Card>
      </div>

      <ModalDialog
        open={Boolean(selected)}
        onOpenChange={(o) => !o && setSelected(null)}
        title={`Payment ${selected?.paymentReference || ''}`}
      >
        {selected && (
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs">
            <div><span className="text-[#64748B]">Provider</span><p className="font-semibold text-[#0F172A]">{selected.provider}</p></div>
            <div><span className="text-[#64748B]">Provider Ref</span><p className="font-mono text-[#0F172A] truncate">{selected.providerTransactionRef || '-'}</p></div>
            <div><span className="text-[#64748B]">Amount</span><p className="font-bold text-[#0F766E]">{formatMoney(selected.amountMinor, selected.currency)}</p></div>
            <div><span className="text-[#64748B]">Status</span><div className="mt-0.5"><StatusBadge status={selected.status} /></div></div>
            <div><span className="text-[#64748B]">Customer</span><p className="font-semibold text-[#0F172A]">{selected.user?.fullName || '-'}</p></div>
            <div><span className="text-[#64748B]">Target Ref</span><p className="font-mono text-[#0F172A]">{selected.booking?.bookingReference || selected.busPass?.passReference || '-'}</p></div>
          </div>
        )}
      </ModalDialog>
    </AdminLayout>
  );
}

export function AdminPassesPage() {
  const toast = useToast();
  const qc = useQueryClient();
  const plansQ = useQuery({ queryKey: ['pass-plans', ''], queryFn: () => passService.listPlans() });
  const opsQ = useQuery({ queryKey: ['admin-operators'], queryFn: () => adminService.listOperators() });
  const [passSearch, setPassSearch] = useState('');
  const [passStatus, setPassStatus] = useState('');
  const [passPage, setPassPage] = useState(1);
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revokeReason, setRevokeReason] = useState('Administrative revocation');
  const [revoking, setRevoking] = useState(false);

  const issuedPassesQ = useQuery({
    queryKey: ['admin-issued-passes', passPage, passStatus, passSearch],
    queryFn: () => adminService.listPasses({ page: passPage, limit: 15, status: passStatus, search: passSearch })
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    planType: 'WEEKLY',
    priceEtb: '900',
    validityDays: '7',
    maxRides: '20',
    activationMode: 'ON_PURCHASE',
    operatorId: ''
  });

  const issuedPasses = issuedPassesQ.data?.data || [];
  const passMeta = issuedPassesQ.data?.meta || { page: 1, totalPages: 1, total: issuedPasses.length };

  async function createPlan(e) {
    e.preventDefault();
    try {
      await passService.createPlan({
        name: form.name,
        planType: form.planType,
        priceMinor: Math.round(Number(form.priceEtb) * 100),
        currency: 'ETB',
        validityDays: Number(form.validityDays),
        maxRides: form.maxRides ? Number(form.maxRides) : null,
        activationMode: form.activationMode,
        ...(form.operatorId ? { operatorId: form.operatorId } : {})
      });
      toast.success('Bus pass plan created');
      setModalOpen(false);
      await qc.invalidateQueries({ queryKey: ['pass-plans'] });
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function handleRevokePass(e) {
    e.preventDefault();
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await passService.revokePass(revokeTarget.id, revokeReason || 'Administrative revocation');
      toast.success(`Bus pass ${revokeTarget.passReference} revoked`);
      setRevokeTarget(null);
      await qc.invalidateQueries({ queryKey: ['admin-issued-passes'] });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRevoking(false);
    }
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-page-heading font-heading text-[#0F172A]">Bus Passes &amp; Plans</h1>
            <p className="text-sm text-[#64748B]">Configure commuter plans and monitor or revoke issued digital passes.</p>
          </div>
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" /> Create Pass Plan
          </Button>
        </div>

        <Tabs defaultValue="plans" className="space-y-4">
          <TabsList>
            <TabsTrigger value="plans">Pass Plans ({(plansQ.data || []).length})</TabsTrigger>
            <TabsTrigger value="issued">Issued Bus Passes ({passMeta.total || issuedPasses.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="plans">
            <Card>
              <DataTable
                columns={[
                  { key: 'name', label: 'Plan Name', render: (p) => <div><p className="font-bold">{p.name}</p><p className="font-mono text-xs text-[#64748B]">{p.code}</p></div> },
                  { key: 'planType', label: 'Type' },
                  { key: 'validityDays', label: 'Validity', render: (p) => `${p.validityDays} days` },
                  { key: 'maxRides', label: 'Rides', render: (p) => p.maxRides ?? 'Unlimited' },
                  { key: 'priceMinor', label: 'Price', render: (p) => <span className="font-bold text-[#0F766E]">{formatMoney(p.priceMinor, p.currency)}</span> }
                ]}
                data={plansQ.data || []}
                emptyIcon={CreditCard}
                emptyTitle="No pass plans found"
              />
            </Card>
          </TabsContent>

          <TabsContent value="issued" className="space-y-4">
            <Card padding="sm">
              <div className="grid gap-3 sm:grid-cols-2">
                <SearchInput value={passSearch} onChange={(v) => { setPassSearch(v); setPassPage(1); }} placeholder="Search pass ref or passenger..." />
                <SelectInput value={passStatus} onChange={(e) => { setPassStatus(e.target.value); setPassPage(1); }}>
                  <option value="">All Pass Statuses</option>
                  {Object.values(PASS_STATUS).map((s) => <option key={s} value={s}>{s}</option>)}
                </SelectInput>
              </div>
            </Card>

            <Card>
              {issuedPassesQ.isLoading ? (
                <SkeletonBlock rows={4} />
              ) : (
                <>
                  <DataTable
                    columns={[
                      { key: 'passReference', label: 'Pass Ref', render: (p) => <span className="font-mono text-xs font-bold text-[#0F172A]">{p.passReference}</span> },
                      {
                        key: 'user',
                        label: 'Holder',
                        render: (p) => (
                          <div className="text-xs">
                            <p className="font-semibold text-[#0F172A]">{p.user?.fullName || '-'}</p>
                            <p className="text-[#64748B]">{p.user?.email || ''}</p>
                          </div>
                        )
                      },
                      {
                        key: 'plan',
                        label: 'Plan',
                        render: (p) => (
                          <div className="text-xs">
                            <p className="font-semibold">{p.plan?.name || '-'}</p>
                            <p className="text-[#64748B]">{p.plan?.planType || ''}</p>
                          </div>
                        )
                      },
                      {
                        key: 'remainingRides',
                        label: 'Rides Left',
                        render: (p) => <span className="font-mono text-xs font-semibold">{p.remainingRides == null ? 'Unlimited' : p.remainingRides}</span>
                      },
                      {
                        key: 'expiresAt',
                        label: 'Expires',
                        render: (p) => <span className="text-xs text-[#64748B]">{p.expiresAt ? formatUtcDateTime(p.expiresAt) : 'On first use'}</span>
                      },
                      { key: 'status', label: 'Status', render: (p) => <StatusBadge status={p.status} /> },
                      {
                        key: 'actions',
                        label: 'Actions',
                        render: (p) =>
                          p.status !== 'REVOKED' ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-[#DC2626]"
                              onClick={() => {
                                setRevokeTarget(p);
                                setRevokeReason('Administrative revocation');
                              }}
                            >
                              <Ban className="h-3.5 w-3.5" /> Revoke
                            </Button>
                          ) : (
                            <span className="text-xs text-[#64748B]">Revoked</span>
                          )
                      }
                    ]}
                    data={issuedPasses}
                    emptyIcon={CreditCard}
                    emptyTitle="No issued bus passes found"
                  />
                  <Pagination page={passMeta.page} totalPages={passMeta.totalPages} totalItems={passMeta.total} onPageChange={setPassPage} />
                </>
              )}
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      <ModalDialog open={modalOpen} onOpenChange={setModalOpen} title="Create Bus Pass Plan">
        <form onSubmit={createPlan} className="space-y-3 text-xs">
          <FormField id="pp-name" label="Plan Name" required>
            <TextInput id="pp-name" required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          </FormField>
          <div className="grid grid-cols-2 gap-2">
            <FormField id="pp-type" label="Plan Type">
              <SelectInput id="pp-type" value={form.planType} onChange={(e) => setForm((f) => ({ ...f, planType: e.target.value }))}>
                <option value="DAILY">DAILY</option>
                <option value="WEEKLY">WEEKLY</option>
                <option value="MONTHLY">MONTHLY</option>
                <option value="ROUTE_SPECIFIC">ROUTE_SPECIFIC</option>
                <option value="MULTI_RIDE">MULTI_RIDE</option>
              </SelectInput>
            </FormField>
            <FormField id="pp-op" label="Operator (Optional)">
              <SelectInput id="pp-op" value={form.operatorId} onChange={(e) => setForm((f) => ({ ...f, operatorId: e.target.value }))}>
                <option value="">All / Network-wide</option>
                {(opsQ.data || []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </SelectInput>
            </FormField>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <FormField id="pp-price" label="Price (ETB)" required>
              <TextInput id="pp-price" type="number" min="1" required value={form.priceEtb} onChange={(e) => setForm((f) => ({ ...f, priceEtb: e.target.value }))} />
            </FormField>
            <FormField id="pp-days" label="Validity Days" required>
              <TextInput id="pp-days" type="number" min="1" required value={form.validityDays} onChange={(e) => setForm((f) => ({ ...f, validityDays: e.target.value }))} />
            </FormField>
            <FormField id="pp-rides" label="Max Rides (Blank=Unlim)">
              <TextInput id="pp-rides" type="number" min="1" value={form.maxRides} onChange={(e) => setForm((f) => ({ ...f, maxRides: e.target.value }))} />
            </FormField>
          </div>
          <FormField id="pp-act" label="Activation Mode">
            <SelectInput id="pp-act" value={form.activationMode} onChange={(e) => setForm((f) => ({ ...f, activationMode: e.target.value }))}>
              <option value="ON_PURCHASE">ON_PURCHASE</option>
              <option value="ON_FIRST_USE">ON_FIRST_USE</option>
            </SelectInput>
          </FormField>
          <Button type="submit" className="w-full">Create Plan</Button>
        </form>
      </ModalDialog>

      <ModalDialog
        open={Boolean(revokeTarget)}
        onOpenChange={(o) => !o && !revoking && setRevokeTarget(null)}
        title={`Revoke Pass ${revokeTarget?.passReference || ''}`}
        description="Revoking a pass blocks any further QR validation scans immediately."
      >
        <form onSubmit={handleRevokePass} className="space-y-3 text-xs">
          <FormField id="rv-reason" label="Revocation Reason" required>
            <TextInput
              id="rv-reason"
              required
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
            />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" disabled={revoking} onClick={() => setRevokeTarget(null)}>Cancel</Button>
            <Button type="submit" variant="danger" loading={revoking}>Confirm Revocation</Button>
          </div>
        </form>
      </ModalDialog>
    </AdminLayout>
  );
}

export function AdminRefundsPage() {
  const toast = useToast();
  const qc = useQueryClient();
  const [confirmState, setConfirmState] = useState(null);
  const [busy, setBusy] = useState(false);

  const refundsQ = useQuery({ queryKey: ['admin-refunds'], queryFn: () => adminService.listRefunds({ limit: 50 }) });
  const refunds = refundsQ.data?.data || [];

  async function processRefund() {
    if (!confirmState) return;
    setBusy(true);
    try {
      const result = await adminService.processRefund(confirmState.refund.id, { action: confirmState.action });
      toast.success('Refund status updated to ' + result.status);
      setConfirmState(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin-refunds'] }),
        qc.invalidateQueries({ queryKey: ['admin-dashboard'] })
      ]);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-page-heading font-heading text-[#0F172A]">Refund Management</h1>
          <p className="text-sm text-[#64748B]">Review passenger cancellation requests and late-payment reconciliations.</p>
        </div>

        <Card>
          {refundsQ.isLoading ? (
            <SkeletonBlock rows={3} />
          ) : (
            <DataTable
              columns={[
                { key: 'refundReference', label: 'Refund Ref', render: (r) => <span className="font-mono text-xs font-bold">{r.refundReference}</span> },
                { key: 'requester', label: 'Requester', render: (r) => <span className="text-xs">{r.requester?.email || '-'}</span> },
                { key: 'reason', label: 'Reason', render: (r) => <span className="text-xs text-[#475569]">{r.reason}</span> },
                { key: 'amountMinor', label: 'Amount', render: (r) => <span className="font-bold">{formatMoney(r.amountMinor, r.currency)}</span> },
                { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
                {
                  key: 'actions',
                  label: 'Actions',
                  render: (r) =>
                    r.status === 'PROCESSING' ? (
                      <Button size="sm" onClick={() => setConfirmState({
                        refund: r, action: 'APPROVE_AND_REFUND', title: 'Verify refund',
                        message: 'Check the existing refund with Chapa without sending another payment.'
                      })}>Verify refund</Button>
                    ) : ['REQUESTED', 'APPROVED'].includes(r.status) ? (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          onClick={() =>
                            setConfirmState({
                              refund: r,
                              action: 'APPROVE_AND_REFUND',
                              title: 'Approve & Process Refund',
                              message: `Approve refund ${r.refundReference} (${formatMoney(r.amountMinor, r.currency)})?`,
                              destructive: false
                            })
                          }
                        >
                          Approve
                        </Button>
                        <Button
                          disabled={r.status === 'APPROVED' || r.reason?.startsWith('Late payment succeeded')}
                          size="sm"
                          variant="danger"
                          onClick={() =>
                            setConfirmState({
                              refund: r,
                              action: 'REJECT',
                              title: 'Reject Refund',
                              message: `Reject refund ${r.refundReference}?`,
                              destructive: true
                            })
                          }
                        >
                          Reject
                        </Button>
                      </div>
                    ) : (
                      <span className="text-xs text-[#64748B]">Processed</span>
                    )
                }
              ]}
              data={refunds}
              emptyIcon={RotateCcw}
              emptyTitle="No refund records"
            />
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        destructive={Boolean(confirmState?.destructive)}
        loading={busy}
        onConfirm={processRefund}
        onCancel={() => setConfirmState(null)}
      />
    </AdminLayout>
  );
}

export function AdminFaresPage() {
  const toast = useToast();
  const qc = useQueryClient();
  const dashQ = useQuery({ queryKey: ['admin-dashboard'], queryFn: adminService.getDashboard });
  const routesQ = useQuery({ queryKey: ['admin-global-routes'], queryFn: () => operatorService.listRoutes() });
  const farePolicies = dashQ.data?.farePolicies || [];
  const routes = routesQ.data || [];

  const [modalOpen, setModalOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fareForm, setFareForm] = useState({
    routeId: '',
    seatType: 'REGULAR',
    baseFareEtb: '250',
    discountEtb: '0',
    serviceFeeEtb: '15'
  });

  const activeRoute = routes.find((r) => r.id === fareForm.routeId) || null;
  const previewFinal =
    Number(fareForm.baseFareEtb || 0) - Number(fareForm.discountEtb || 0) + Number(fareForm.serviceFeeEtb || 0);

  async function publishFareVersion() {
    if (!fareForm.routeId) return;
    setSaving(true);
    try {
      await operatorService.upsertFare({
        routeId: fareForm.routeId,
        ...(activeRoute?.operatorId ? { operatorId: activeRoute.operatorId } : {}),
        seatType: fareForm.seatType,
        baseFareMinor: Math.round(Number(fareForm.baseFareEtb) * 100),
        discountMinor: Math.round(Number(fareForm.discountEtb) * 100),
        serviceFeeMinor: Math.round(Number(fareForm.serviceFeeEtb) * 100),
        currency: 'ETB'
      });
      toast.success('Fare policy version published');
      setConfirmOpen(false);
      setModalOpen(false);
      await qc.invalidateQueries({ queryKey: ['admin-dashboard'] });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-page-heading font-heading text-[#0F172A]">Fare Policies</h1>
            <p className="text-sm text-[#64748B]">Active versioned fare policies enforced server-side across corridors.</p>
          </div>
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" /> Publish Fare Version
          </Button>
        </div>

        <Card>
          {dashQ.isLoading ? (
            <SkeletonBlock rows={4} />
          ) : (
            <DataTable
              columns={[
                {
                  key: 'route',
                  label: 'Corridor',
                  render: (fp) => (
                    <span className="font-semibold">
                      {fp.route?.originStation?.city} &rarr; {fp.route?.destinationStation?.city}
                    </span>
                  )
                },
                { key: 'operator', label: 'Operator', render: (fp) => fp.operator?.name || '-' },
                { key: 'seatType', label: 'Seat Class' },
                { key: 'version', label: 'Version', render: (fp) => `v${fp.versions?.[0]?.versionNumber || 1}` },
                {
                  key: 'finalFare',
                  label: 'Final Fare',
                  render: (fp) => {
                    const ver = fp.versions?.[0];
                    return <span className="font-bold text-[#0F766E]">{ver ? formatMoney(ver.finalFareMinor, ver.currency) : '-'}</span>;
                  }
                }
              ]}
              data={farePolicies}
              emptyIcon={DollarSign}
              emptyTitle="No fare policies found"
            />
          )}
        </Card>
      </div>

      <ModalDialog
        open={modalOpen}
        onOpenChange={setModalOpen}
        title="Publish Fare Policy Version"
        description="Creates an immutable new fare version for future bookings without modifying confirmed historical snapshots."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!fareForm.routeId) {
              toast.error('Please select a corridor first');
              return;
            }
            setConfirmOpen(true);
          }}
          className="space-y-3 text-xs"
        >
          <FormField id="af-route" label="Route Corridor" required>
            <SelectInput
              id="af-route"
              required
              value={fareForm.routeId}
              onChange={(e) => setFareForm((f) => ({ ...f, routeId: e.target.value }))}
            >
              <option value="">Select route...</option>
              {routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.routeCode} · {r.originStation?.city} &rarr; {r.destinationStation?.city} ({r.operator?.name || 'Carrier'})
                </option>
              ))}
            </SelectInput>
          </FormField>
          <FormField id="af-seat" label="Seat Class">
            <SelectInput
              id="af-seat"
              value={fareForm.seatType}
              onChange={(e) => setFareForm((f) => ({ ...f, seatType: e.target.value }))}
            >
              <option value="REGULAR">REGULAR</option>
              <option value="VIP">VIP</option>
              <option value="ACCESSIBLE">ACCESSIBLE</option>
            </SelectInput>
          </FormField>
          <div className="grid grid-cols-3 gap-2">
            <FormField id="af-base" label="Base (ETB)" required>
              <TextInput id="af-base" type="number" min="1" required value={fareForm.baseFareEtb} onChange={(e) => setFareForm((f) => ({ ...f, baseFareEtb: e.target.value }))} />
            </FormField>
            <FormField id="af-disc" label="Discount (ETB)" required>
              <TextInput id="af-disc" type="number" min="0" required value={fareForm.discountEtb} onChange={(e) => setFareForm((f) => ({ ...f, discountEtb: e.target.value }))} />
            </FormField>
            <FormField id="af-fee" label="Fee (ETB)" required>
              <TextInput id="af-fee" type="number" min="0" required value={fareForm.serviceFeeEtb} onChange={(e) => setFareForm((f) => ({ ...f, serviceFeeEtb: e.target.value }))} />
            </FormField>
          </div>
          <div className="rounded-xl border border-[#CCFBF1] bg-[#F0FDFA] p-3 flex items-center justify-between">
            <span className="font-semibold text-[#0F172A]">New Final Fare</span>
            <strong className="font-heading text-base text-[#0F766E]">{previewFinal.toFixed(2)} ETB</strong>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">Review &amp; Publish</Button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm Fare Version Publication"
        message={`Publish a new ${fareForm.seatType} fare version of ${previewFinal.toFixed(2)} ETB? Existing confirmed booking snapshots remain unchanged.`}
        loading={saving}
        onConfirm={publishFareVersion}
        onCancel={() => setConfirmOpen(false)}
      />
    </AdminLayout>
  );
}

export function AdminReportsPage() {
  const toast = useToast();
  const dashQ = useQuery({ queryKey: ['admin-dashboard'], queryFn: adminService.getDashboard });
  const ov = dashQ.data?.overview || {};

  async function handleExport(format) {
    try {
      const res = await adminService.exportReport(format);
      if (res.downloadUrl) window.open(res.downloadUrl, '_blank', 'noopener,noreferrer');
      toast.success(`Exported ${format.toUpperCase()} report to S3`);
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-page-heading font-heading text-[#0F172A]">Platform Reports &amp; Exports</h1>
            <p className="text-sm text-[#64748B]">Generate S3-hosted operational reports via presigned download URLs.</p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => handleExport('csv')}>
              <Download className="h-4 w-4" /> Export CSV
            </Button>
            <Button size="sm" onClick={() => handleExport('json')}>
              <Download className="h-4 w-4" /> Export JSON
            </Button>
          </div>
        </div>

        <Card title="Executive Summary">
          <div className="grid gap-4 sm:grid-cols-3 text-xs">
            <div className="rounded-xl border border-[#E2E8F0] p-4">
              <span className="text-[#64748B]">Succeeded Revenue</span>
              <p className="mt-1 font-heading text-xl font-bold text-[#0F766E]">
                {formatMoney(ov.totalRevenueMinor || 0, ov.currency || 'ETB')}
              </p>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] p-4">
              <span className="text-[#64748B]">Confirmed / Total Bookings</span>
              <p className="mt-1 font-heading text-xl font-bold text-[#0F172A]">
                {ov.confirmedBookings || 0} / {ov.totalBookings || 0}
              </p>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] p-4">
              <span className="text-[#64748B]">Pending Refunds</span>
              <p className="mt-1 font-heading text-xl font-bold text-[#D97706]">{ov.pendingRefunds || 0}</p>
            </div>
          </div>
        </Card>
      </div>
    </AdminLayout>
  );
}

export function AdminAuditLogsPage() {
  const [page, setPage] = useState(1);
  const [entityType, setEntityType] = useState('');
  const [selectedLog, setSelectedLog] = useState(null);

  const auditQ = useQuery({
    queryKey: ['admin-audit', page, entityType],
    queryFn: () =>
      adminService.listAuditLogs({
        page,
        limit: 20,
        ...(entityType ? { entityType } : {})
      })
  });

  const logs = auditQ.data?.data || [];
  const meta = auditQ.data?.meta || { page: 1, totalPages: 1, total: logs.length };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-page-heading font-heading text-[#0F172A]">Audit Logs</h1>
            <p className="text-sm text-[#64748B]">Immutable security and domain event audit trail.</p>
          </div>
          <SelectInput value={entityType} onChange={(e) => { setEntityType(e.target.value); setPage(1); }} className="w-48">
            <option value="">All Entities</option>
            <option value="User">User</option>
            <option value="Booking">Booking</option>
            <option value="Payment">Payment</option>
            <option value="Ticket">Ticket</option>
            <option value="BusPass">BusPass</option>
            <option value="Trip">Trip</option>
          </SelectInput>
        </div>

        <Card>
          {auditQ.isLoading ? (
            <SkeletonBlock rows={4} />
          ) : (
            <>
              <DataTable
                columns={[
                  { key: 'action', label: 'Action', render: (l) => <span className="font-mono text-xs font-bold text-[#0F172A]">{l.action}</span> },
                  { key: 'entityType', label: 'Entity', render: (l) => <span className="text-xs">{l.entityType} &middot; {String(l.entityId).slice(0, 8)}</span> },
                  { key: 'actorRole', label: 'Role', render: (l) => <span className="text-xs font-semibold text-[#0F766E]">{l.actorRole || 'SYSTEM'}</span> },
                  { key: 'createdAt', label: 'Timestamp', render: (l) => <span className="text-xs text-[#64748B]">{formatUtcDateTime(l.createdAt)}</span> },
                  {
                    key: 'inspect',
                    label: 'Details',
                    render: (l) => (
                      <Button size="sm" variant="outline" onClick={() => setSelectedLog(l)}>
                        Inspect
                      </Button>
                    )
                  }
                ]}
                data={logs}
                emptyIcon={ShieldAlert}
                emptyTitle="No audit logs found"
              />
              <Pagination page={meta.page} totalPages={meta.totalPages} totalItems={meta.total} onPageChange={setPage} />
            </>
          )}
        </Card>
      </div>

      <ModalDialog
        open={Boolean(selectedLog)}
        onOpenChange={(o) => !o && setSelectedLog(null)}
        title={selectedLog?.action || 'Audit Record'}
        description={`${selectedLog?.entityType || ''} · ${selectedLog?.entityId || ''}`}
      >
        {selectedLog && (
          <div className="space-y-3 text-xs">
            <div>
              <p className="font-bold text-[#64748B]">After State</p>
              <pre className="mt-1 max-h-60 overflow-auto rounded-xl bg-[#0F172A] p-3 font-mono text-[11px] text-[#CCFBF1]">
                {JSON.stringify(selectedLog.afterState || {}, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </ModalDialog>
    </AdminLayout>
  );
}

export function AdminMonitoringPage() {
  const toast = useToast();
  const qc = useQueryClient();
  const dashQ = useQuery({ queryKey: ['admin-dashboard'], queryFn: adminService.getDashboard, refetchInterval: 10000 });
  const healthQ = useHealthCheck({ deep: true });

  const sys = dashQ.data?.systemHealth || {};
  const health = healthQ.data?.data || {};
  const awsEndpoint = sys.localstack?.endpoint || health.checks?.aws?.endpoint || '';
  const isLocalStack =
    awsEndpoint.includes('localhost') ||
    awsEndpoint.includes('127.0.0.1') ||
    awsEndpoint.includes('host.docker.internal');

  const outboxStats = sys.outboxStats || {};
  const outboxChartData = Object.entries(outboxStats).map(([name, value]) => ({ name, value }));

  async function retryOutbox() {
    try {
      const res = await adminService.retryOutbox();
      toast.success(`Reset ${res.resetCount} failed outbox event(s) for retry`);
      await qc.invalidateQueries({ queryKey: ['admin-dashboard'] });
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-page-heading font-heading text-[#0F172A]">Cloud &amp; System Monitoring</h1>
            <p className="text-sm text-[#64748B]">
              Real-time infrastructure status from PostgreSQL, Transactional Outbox, SQS/DLQs, and AWS integrations.
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
              isLocalStack ? 'bg-amber-100 text-amber-900' : 'bg-[#CCFBF1] text-[#0F766E]'
            }`}
          >
            <Cloud className="h-3.5 w-3.5" />
            {isLocalStack ? 'LocalStack Local AWS Environment' : 'AWS Production Environment'}
          </span>
        </div>

        <SystemHealthPanel />

        <div className="grid gap-4 sm:grid-cols-3">
          <StatSummaryCard label="API Status" value={health.status || 'checking'} hint={`Uptime ${health.uptimeSeconds || 0}s`} icon={Server} tone="teal" />
          <StatSummaryCard label="Database" value={sys.postgres?.status || health.checks?.database?.status || '-'} hint={sys.postgres?.schemaPhase || 'PostgreSQL'} icon={Database} tone="navy" />
          <StatSummaryCard label="Outbox Failed / Retrying" value={(outboxStats.FAILED || 0) + (outboxStats.RETRYING || 0)} hint={`${outboxStats.PUBLISHED || 0} published`} icon={Activity} tone="amber" />
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card
            title="Transactional Outbox Delivery"
            subtitle="Event counts awaiting or completed for SQS/SNS relay"
            actions={
              <Button size="sm" variant="outline" onClick={retryOutbox}>
                <RefreshCw className="h-3.5 w-3.5" /> Retry Failed Outbox
              </Button>
            }
          >
            <RevenueBarChart data={outboxChartData} />
          </Card>

          <Card title="SQS Queues &amp; Dead-Letter Queues">
            <div className="space-y-3 text-xs">
              {(sys.queueStatus || []).map((q) => (
                <div key={q.queueName} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[#0F172A]">{q.queueName}</span>
                    <StatusBadge status={q.error ? 'DEGRADED' : 'CONNECTED'} />
                  </div>
                  {q.error ? (
                    <p className="mt-1 text-[#DC2626]">{q.error}</p>
                  ) : (
                    <p className="mt-1 text-[#64748B]">
                      Visible: <strong className="text-[#0F172A]">{q.visibleMessages}</strong> &middot; In-flight:{' '}
                      <strong className="text-[#0F172A]">{q.inFlightMessages}</strong>
                    </p>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* LocalStack Service Breakdown */}
        {sys.localstack?.services && (
          <Card title="AWS Service Integrations" subtitle={isLocalStack ? 'LocalStack local service status' : 'Configured AWS services'}>
            <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6 text-xs">
              {['s3', 'dynamodb', 'sqs', 'sns', 'lambda', 'apigateway'].map((svc) => (
                <div key={svc} className="flex items-center justify-between rounded-xl border border-[#E2E8F0] p-3">
                  <span className="font-mono font-bold uppercase text-[#0F172A]">{svc}</span>
                  <StatusBadge status={sys.localstack.services[svc] === 'available' || sys.localstack.services[svc] === 'running' ? 'OK' : 'DEGRADED'} label={sys.localstack.services[svc] || 'unknown'} />
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>
    </AdminLayout>
  );
}

export function AdminSettingsPage() {
  const navigate = useNavigate();
  const cache = useQueryClient();
  const { logout } = useAuth();
  const toast = useToast();
  const [notice, setNotice] = useState(null);
  const current = useQuery({ queryKey: ['service-notice'], queryFn: async () => (await noticeClient.get('/notice')).data.data.message });
  async function publish(e) {
    e.preventDefault();
    try {
      const { data } = await noticeClient.put('/admin/notice', { message: notice });
      cache.setQueryData(['service-notice'], data.data.message);
      setNotice(null);
      toast.success('Service notice updated');
    } catch (err) { toast.error(err.message); }
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-page-heading font-heading text-[#0F172A]">Administrator Settings</h1>
            <p className="text-sm text-[#64748B]">Manage admin profile, password security, and public service notices.</p>
          </div>
          <Button
            variant="danger"
            size="sm"
            onClick={async () => {
              navigate(APP_ROUTES.HOME, { replace: true });
              await logout();
            }}
          >
            Sign Out
          </Button>
        </div>
        <Card title="Public service announcement">
          <form onSubmit={publish} className="space-y-3">
            <label className="block text-sm">Travel disruption or service notice
              <textarea className="mt-2 block w-full rounded-lg border p-3" maxLength={240} value={notice ?? current.data ?? ''}
                onChange={e => setNotice(e.target.value)} />
            </label>
            <p className="text-xs">Visible on all public pages. Publish an empty message to clear it.</p>
            <Button type="submit" disabled={notice === null}>Publish notice</Button>
          </form>
        </Card>
        <ProfileSettingsCards idPrefix="adm" roleLabel="Administrator" />
      </div>
    </AdminLayout>
  );
}
