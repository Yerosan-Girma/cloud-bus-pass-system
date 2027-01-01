import { Link } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  Bus,
  CalendarClock,
  ClipboardList,
  CreditCard,
  DollarSign,
  FileBarChart,
  FileCheck2,
  Grid3X3,
  History,
  LayoutDashboard,
  LogOut,
  MapPin,
  QrCode,
  Receipt,
  RotateCcw,
  Route,
  ScanLine,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  User,
  Users
} from 'lucide-react';
import { APP_ROUTES } from '../../constants/index.js';
import { DashboardShell } from './DashboardShell.jsx';

export function PassengerLayout({ children }) {
  const navItems = [
    { section: 'Travel', to: APP_ROUTES.PASSENGER, label: 'Overview', icon: LayoutDashboard, end: true },
    { section: 'Travel', to: APP_ROUTES.PASSENGER_BOOKINGS, label: 'My Bookings', icon: CalendarClock },
    { section: 'Travel', to: APP_ROUTES.PASSENGER_TICKETS, label: 'My Tickets', icon: Ticket },
    { section: 'Travel', to: APP_ROUTES.PASSENGER_PASSES, label: 'My Bus Passes', icon: CreditCard },
    { section: 'Billing & Account', to: '/passenger/support', label: 'Support', icon: ClipboardList },
    { section: 'Billing & Account', to: APP_ROUTES.PASSENGER_PAYMENTS, label: 'Payments', icon: Receipt },
    { section: 'Billing & Account', to: APP_ROUTES.PASSENGER_REFUNDS, label: 'Refunds', icon: RotateCcw },
    { section: 'Billing & Account', to: APP_ROUTES.PASSENGER_NOTIFICATIONS, label: 'Notifications', icon: Bell },
    { section: 'Billing & Account', to: APP_ROUTES.PASSENGER_PROFILE, label: 'Profile Settings', icon: User },
    { action: 'logout', label: 'Logout', icon: LogOut }
  ];

  const mobileBottomItems = [
    { to: APP_ROUTES.PASSENGER, label: 'Overview', icon: LayoutDashboard, end: true },
    { to: APP_ROUTES.PASSENGER_BOOKINGS, label: 'Bookings', icon: CalendarClock },
    { to: APP_ROUTES.PASSENGER_TICKETS, label: 'Tickets', icon: Ticket, primary: true },
    { to: APP_ROUTES.PASSENGER_PASSES, label: 'Passes', icon: CreditCard },
    { to: APP_ROUTES.PASSENGER_PROFILE, label: 'Profile', icon: User }
  ];

  return (
    <DashboardShell
      portalTitle="Passenger Hub"
      portalSubtitle="Trips, tickets & digital passes"
      navItems={navItems}
      mobileBottomItems={mobileBottomItems}
      headerActions={
        <Link
          to={APP_ROUTES.SEARCH}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D9488]"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Book a Trip</span>
          <span className="sm:hidden">Book</span>
        </Link>
      }
    >
      {children}
    </DashboardShell>
  );
}

export function OperatorLayout({ children }) {
  const navItems = [
    { section: 'Dashboard', to: APP_ROUTES.OPERATOR, label: 'Overview', icon: LayoutDashboard, end: true },
    { section: 'Fleet & Network', to: APP_ROUTES.OPERATOR_BUSES, label: 'Buses', icon: Bus },
    { section: 'Fleet & Network', to: APP_ROUTES.OPERATOR_SEAT_LAYOUTS, label: 'Seat Layouts', icon: Grid3X3 },
    { section: 'Fleet & Network', to: APP_ROUTES.OPERATOR_STATIONS, label: 'Stations', icon: MapPin },
    { section: 'Fleet & Network', to: APP_ROUTES.OPERATOR_ROUTES, label: 'Routes', icon: Route },
    { section: 'Schedules & Pricing', to: APP_ROUTES.OPERATOR_TRIPS, label: 'Trip Schedules', icon: CalendarClock },
    { section: 'Schedules & Pricing', to: APP_ROUTES.OPERATOR_FARES, label: 'Fare Management', icon: DollarSign },
    { section: 'Passengers & Team', to: APP_ROUTES.OPERATOR_BOOKINGS, label: 'Bookings', icon: Ticket },
    { section: 'Passengers & Team', to: APP_ROUTES.OPERATOR_MANIFESTS, label: 'Passenger Manifests', icon: ClipboardList },
    { section: 'Passengers & Team', to: APP_ROUTES.OPERATOR_STAFF, label: 'Staff', icon: Users },
    { section: 'Reports & Account', to: APP_ROUTES.OPERATOR_REPORTS, label: 'Revenue Reports', icon: BarChart3 },
    { section: 'Reports & Account', to: APP_ROUTES.OPERATOR_NOTIFICATIONS, label: 'Notifications', icon: Bell },
    { section: 'Reports & Account', to: APP_ROUTES.OPERATOR_SETTINGS, label: 'Settings', icon: Settings },
    { action: 'logout', label: 'Logout', icon: LogOut }
  ];

  return (
    <DashboardShell
      portalTitle="Operator Operations"
      portalSubtitle="Fleet, schedules & manifests"
      theme="navy"
      navItems={navItems}
    >
      {children}
    </DashboardShell>
  );
}

export function InspectorLayout({ children }) {
  const navItems = [
    { section: 'Gate Operations', to: APP_ROUTES.INSPECTOR_SCAN, label: 'Scan Ticket', icon: ScanLine },
    { section: 'Gate Operations', to: APP_ROUTES.INSPECTOR, label: 'Assigned Trips', icon: Bus, end: true },
    { section: 'Gate Operations', to: APP_ROUTES.INSPECTOR_VALIDATE_PASS, label: 'Validate Pass', icon: CreditCard },
    { section: 'Gate Operations', to: APP_ROUTES.INSPECTOR_BOARDING, label: 'Boarding List', icon: FileCheck2 },
    { section: 'Gate Operations', to: APP_ROUTES.INSPECTOR_HISTORY, label: 'Scan History', icon: History },
    { section: 'Account', to: APP_ROUTES.INSPECTOR_PROFILE, label: 'Profile', icon: User },
    { action: 'logout', label: 'Logout', icon: LogOut }
  ];

  const mobileBottomItems = [
    { to: APP_ROUTES.INSPECTOR, shortLabel: 'Trips', label: 'Assigned Trips', icon: Bus, end: true },
    { to: APP_ROUTES.INSPECTOR_VALIDATE_PASS, shortLabel: 'Passes', label: 'Validate Pass', icon: CreditCard },
    { to: APP_ROUTES.INSPECTOR_SCAN, shortLabel: 'Scan QR', label: 'Scan Ticket', icon: QrCode, primary: true },
    { to: APP_ROUTES.INSPECTOR_BOARDING, shortLabel: 'Boarding', label: 'Boarding List', icon: FileCheck2 },
    { to: APP_ROUTES.INSPECTOR_HISTORY, shortLabel: 'History', label: 'Scan History', icon: History }
  ];

  return (
    <DashboardShell
      portalTitle="Boarding Inspector"
      portalSubtitle="Station QR & pass verification"
      theme="navy"
      navItems={navItems}
      mobileBottomItems={mobileBottomItems}
    >
      {children}
    </DashboardShell>
  );
}

export function AdminLayout({ children }) {
  const navItems = [
    { section: 'Dashboard', to: APP_ROUTES.ADMIN, label: 'Overview', icon: LayoutDashboard, end: true },
    { section: 'People & Fleet', to: APP_ROUTES.ADMIN_USERS, label: 'Users', icon: Users },
    { section: 'People & Fleet', to: APP_ROUTES.ADMIN_OPERATORS, label: 'Operators', icon: Building2 },
    { section: 'People & Fleet', to: APP_ROUTES.ADMIN_BUSES, label: 'Buses', icon: Bus },
    { section: 'People & Fleet', to: APP_ROUTES.ADMIN_STATIONS, label: 'Stations', icon: MapPin },
    { section: 'People & Fleet', to: APP_ROUTES.ADMIN_ROUTES, label: 'Routes', icon: Route },
    { section: 'People & Fleet', to: APP_ROUTES.ADMIN_TRIPS, label: 'Trips', icon: CalendarClock },
    { section: 'Orders & Finance', to: APP_ROUTES.ADMIN_BOOKINGS, label: 'Bookings', icon: ClipboardList },
    { section: 'Orders & Finance', to: APP_ROUTES.ADMIN_TICKETS, label: 'Tickets', icon: Ticket },
    { section: 'Orders & Finance', to: APP_ROUTES.ADMIN_PASSES, label: 'Bus Passes', icon: CreditCard },
    { section: 'Orders & Finance', to: APP_ROUTES.ADMIN_PAYMENTS, label: 'Payments', icon: Receipt },
    { section: 'Orders & Finance', to: APP_ROUTES.ADMIN_REFUNDS, label: 'Refunds', icon: RotateCcw },
    { section: 'Orders & Finance', to: APP_ROUTES.ADMIN_FARES, label: 'Fare Policies', icon: DollarSign },
    { section: 'Governance & Cloud', to: '/admin/support', label: 'Support', icon: ClipboardList },
    { section: 'Governance & Cloud', to: APP_ROUTES.ADMIN_REPORTS, label: 'Reports', icon: FileBarChart },
    { section: 'Governance & Cloud', to: APP_ROUTES.ADMIN_AUDIT_LOGS, label: 'Audit Logs', icon: ShieldAlert },
    { section: 'Governance & Cloud', to: APP_ROUTES.ADMIN_MONITORING, label: 'System Monitoring', icon: Activity },
    { section: 'Governance & Cloud', to: APP_ROUTES.ADMIN_SETTINGS, label: 'Settings', icon: Settings },
    { action: 'logout', label: 'Logout', icon: LogOut }
  ];

  return (
    <DashboardShell
      portalTitle="System Administration"
      portalSubtitle="Platform governance & AWS health"
      theme="navy"
      navItems={navItems}
      headerActions={
        <span className="hidden sm:inline-flex items-center gap-1 rounded-lg bg-[#CCFBF1] px-2.5 py-1 text-[11px] font-bold text-[#0F766E]">
          <ShieldCheck className="h-3.5 w-3.5" />
          Admin Access
        </span>
      }
    >
      {children}
    </DashboardShell>
  );
}
