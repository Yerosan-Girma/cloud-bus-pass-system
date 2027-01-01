import { apiClient } from '../../services/apiClient.js';
import { useLanguage } from '../../context/Language.jsx';
import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ChevronDown,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  Ticket,
  User,
  Bus,
  UserCheck
} from 'lucide-react';
import { APP_ROUTES, USER_ROLES } from '../../constants/index.js';
import { BRAND } from '../../assets/index.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { tripService } from '../../services/apiServices.js';
import { BrandLogo } from '../common/BrandLogo.jsx';
import { Drawer, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '../common/RadixPrimitives.jsx';
import { NotificationBell } from './NotificationBell.jsx';

const PUBLIC_NAV_LINKS = [
  { to: APP_ROUTES.HOME, label: 'Home', end: true },
  { to: APP_ROUTES.SEARCH, label: 'Book a Trip' },
  { to: APP_ROUTES.PASSES, label: 'Bus Passes' },
  { to: APP_ROUTES.ROUTES, label: 'Routes' },
  { to: APP_ROUTES.ABOUT, label: 'About Us' },
  { to: APP_ROUTES.CONTACT, label: 'Contact' }
];

function getPortalHome(role) {
  if (role === USER_ROLES.ADMIN) return APP_ROUTES.ADMIN;
  if (role === USER_ROLES.OPERATOR) return APP_ROUTES.OPERATOR;
  if (role === USER_ROLES.INSPECTOR) return APP_ROUTES.INSPECTOR;
  return APP_ROUTES.PASSENGER;
}

export function PublicLayout({ children, fullBleedHero = false }) {
  const { t, language, choose } = useLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const { data: notice } = useQuery({
    queryKey: ['service-notice'],
    queryFn: async () => (await apiClient.get('/notice')).data.data.message,
    refetchInterval: 60000
  });

  const { data: popularRoutes = [] } = useQuery({
    queryKey: ['popular-routes'],
    queryFn: () => tripService.getPopularRoutes(),
    staleTime: 60000,
    retry: false
  });

  async function handleLogout() {
    await logout();
    setMobileOpen(false);
    navigate(APP_ROUTES.HOME);
  }

  const initials = (user?.fullName || 'U')
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#0F172A] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-40 border-b border-[#E2E8F0] bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/90">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link to={APP_ROUTES.HOME} className="shrink-0 focus:outline-none">
            <span className="hidden sm:inline-flex">
              <BrandLogo showTagline />
            </span>
            <span className="inline-flex sm:hidden">
              <BrandLogo compact />
            </span>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-1" aria-label="Main Navigation">
            {PUBLIC_NAV_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#CCFBF1] text-[#0F766E] font-semibold'
                      : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                  }`
                }
              >
                {t(link.label)}
              </NavLink>
            ))}
          </nav>

          {/* Desktop Right Controls */}
          <div className="flex items-center gap-2">
            {isAuthenticated && user ? (
              <>
                <Link
                  to={
                    user.role === USER_ROLES.PASSENGER
                      ? APP_ROUTES.PASSENGER_BOOKINGS
                      : getPortalHome(user.role)
                  }
                  className="hidden sm:inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
                >
                  <Ticket className="h-3.5 w-3.5 text-[#0D9488]" aria-hidden="true" />
                  {user.role === USER_ROLES.PASSENGER ? 'My Bookings' : `${user.role} Portal`}
                </Link>

                <NotificationBell />

                <div className="hidden sm:block">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-left text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
                      >
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0F172A] text-[11px] font-bold text-white">
                          {initials}
                        </span>
                        <span className="hidden xl:block max-w-[120px] truncate">{user.fullName}</span>
                        <ChevronDown className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                      <div className="px-3 py-2">
                        <p className="text-xs font-bold text-[#0F172A] truncate">{user.fullName}</p>
                        <p className="text-[11px] text-[#64748B] truncate">{user.email}</p>
                        <span className="mt-1 inline-block rounded bg-[#CCFBF1] px-1.5 py-0.5 text-[10px] font-bold text-[#0F766E]">
                          {user.role}
                        </span>
                      </div>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onSelect={() => navigate(getPortalHome(user.role))}>
                        <LayoutDashboard className="h-4 w-4 text-[#0D9488]" />
                        Dashboard
                      </DropdownMenuItem>
                      {(user.role === USER_ROLES.PASSENGER || user.role === USER_ROLES.ADMIN) && (
                        <>
                          <DropdownMenuItem onSelect={() => navigate(APP_ROUTES.PASSENGER_TICKETS)}>
                            <Ticket className="h-4 w-4 text-[#0D9488]" />
                            My Tickets
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => navigate(APP_ROUTES.PASSENGER_PASSES)}>
                            <CreditCard className="h-4 w-4 text-[#0D9488]" />
                            My Passes
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => navigate(APP_ROUTES.PASSENGER_PROFILE)}>
                            <User className="h-4 w-4 text-[#0D9488]" />
                            Profile Settings
                          </DropdownMenuItem>
                        </>
                      )}
                      {user.role === USER_ROLES.OPERATOR && (
                        <DropdownMenuItem onSelect={() => navigate(APP_ROUTES.OPERATOR_SETTINGS)}>
                          <Bus className="h-4 w-4 text-[#0D9488]" />
                          Operator Settings
                        </DropdownMenuItem>
                      )}
                      {user.role === USER_ROLES.INSPECTOR && (
                        <DropdownMenuItem onSelect={() => navigate(APP_ROUTES.INSPECTOR_PROFILE)}>
                          <UserCheck className="h-4 w-4 text-[#0D9488]" />
                          Inspector Profile
                        </DropdownMenuItem>
                      )}
                      {user.role === USER_ROLES.ADMIN && (
                        <>
                          <DropdownMenuItem onSelect={() => navigate(APP_ROUTES.ADMIN)}>
                            <ShieldCheck className="h-4 w-4 text-[#0D9488]" />
                            Admin Console
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => navigate(APP_ROUTES.ADMIN_SETTINGS)}>
                            <User className="h-4 w-4 text-[#0D9488]" />
                            Admin Settings
                          </DropdownMenuItem>
                        </>
                      )}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem destructive onSelect={handleLogout}>
                        <LogOut className="h-4 w-4" />
                        Logout
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </>
            ) : (
              <div className="hidden sm:flex items-center gap-2">
                <Link
                  to={APP_ROUTES.LOGIN}
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC] transition-colors"
                >
                  {t('Sign In')}
                </Link>
                <Link
                  to={APP_ROUTES.REGISTER}
                  className="inline-flex min-h-[40px] items-center rounded-xl bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0D9488] shadow-sm transition-colors"
                >
                  {t('Get Started')}
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex lg:hidden h-11 w-11 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F8FAFC]"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      <Drawer open={mobileOpen} onOpenChange={setMobileOpen} title={BRAND.name} side="right">
        <div className="flex flex-col gap-1">
          {PUBLIC_NAV_LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex min-h-[44px] items-center rounded-xl px-3.5 py-2.5 text-sm font-semibold ${
                  isActive ? 'bg-[#CCFBF1] text-[#0F766E]' : 'text-[#0F172A] hover:bg-[#F1F5F9]'
                }`
              }
            >
              {t(link.label)}
            </NavLink>
          ))}
        </div>

        <div className="mt-5 border-t border-[#E2E8F0] pt-5">
          {isAuthenticated && user ? (
            <div className="space-y-2">
              <div className="rounded-xl bg-[#F8FAFC] p-3">
                <p className="text-sm font-bold text-[#0F172A]">{user.fullName}</p>
                <p className="text-xs text-[#64748B]">{user.role}</p>
              </div>
              <Link
                to={getPortalHome(user.role)}
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white"
              >
                <LayoutDashboard className="h-4 w-4" />
                Open Dashboard
              </Link>
              {(user.role === USER_ROLES.PASSENGER || user.role === USER_ROLES.ADMIN) && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <Link
                    to={APP_ROUTES.PASSENGER_TICKETS}
                    onClick={() => setMobileOpen(false)}
                    className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs font-semibold text-[#0F172A]"
                  >
                    <Ticket className="h-3.5 w-3.5 text-[#0D9488]" />
                    My Tickets
                  </Link>
                  <Link
                    to={APP_ROUTES.PASSENGER_PASSES}
                    onClick={() => setMobileOpen(false)}
                    className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs font-semibold text-[#0F172A]"
                  >
                    <CreditCard className="h-3.5 w-3.5 text-[#0D9488]" />
                    My Passes
                  </Link>
                </div>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="flex min-h-[44px] w-full items-center gap-2 rounded-xl border border-[#E2E8F0] px-4 py-2.5 text-sm font-semibold text-[#DC2626]"
              >
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              <Link
                to={APP_ROUTES.LOGIN}
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center justify-center rounded-xl border border-[#E2E8F0] px-3 py-2 text-sm font-semibold text-[#0F172A]"
              >
                {t('Sign In')}
              </Link>
              <Link
                to={APP_ROUTES.REGISTER}
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center justify-center rounded-xl bg-[#0F766E] px-3 py-2 text-sm font-semibold text-white"
              >
                {t('Get Started')}
              </Link>
            </div>
          )}
        </div>
      </Drawer>

      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-end gap-2 px-4 py-1 text-xs">
        {notice && <p role="status" className="mr-auto min-w-0 rounded-md bg-amber-50 px-3 py-2 text-amber-900 break-words">{notice}</p>}
        <label>Navigation &amp; search
          <select aria-label="Navigation and search language" className="ml-2 rounded border bg-white p-2" value={language} onChange={e => choose(e.target.value)}>
            <option value="en">English</option><option value="om">Afaan Oromoo</option><option value="am">አማርኛ</option>
          </select>
        </label>
      </div>
      <main
        id="main-content"
        className={fullBleedHero ? 'flex-1 w-full' : 'mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8'}
      >
        {children}
      </main>

      {/* Branded Transportation Footer */}
      <footer className="border-t border-[#E2E8F0] bg-[#0F172A] text-slate-300">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-3">
              <BrandLogo variant="dark" showTagline />
              <p className="text-xs leading-relaxed text-slate-400">
                Smart intercity bus ticketing, real-time seat locking, encrypted QR boarding passes, and commuter transit passes.
              </p>
            </div>

            <div>
              <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-white">Platform</h3>
              <ul className="mt-3 space-y-2 text-xs">
                <li><Link to={APP_ROUTES.SEARCH} className="hover:text-[#2DD4BF]">Book a Trip</Link></li>
                <li><Link to={APP_ROUTES.PASSES} className="hover:text-[#2DD4BF]">Digital Bus Passes</Link></li>
                <li><Link to={APP_ROUTES.ROUTES} className="hover:text-[#2DD4BF]">Routes &amp; Corridors</Link></li>
                <li><Link to={APP_ROUTES.ABOUT} className="hover:text-[#2DD4BF]">About BusGo Cloud</Link></li>
              </ul>
            </div>

            <div>
              <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-white">Popular Routes</h3>
              <ul className="mt-3 space-y-2 text-xs">
                {popularRoutes.length > 0 ? (
                  popularRoutes.slice(0, 4).map((route) => (
                    <li key={route.id}>
                      <Link
                        to={`${APP_ROUTES.SEARCH}?origin=${encodeURIComponent(route.originStation?.city || '')}&destination=${encodeURIComponent(route.destinationStation?.city || '')}`}
                        className="hover:text-[#2DD4BF]"
                      >
                        {route.originStation?.city} &rarr; {route.destinationStation?.city}
                      </Link>
                    </li>
                  ))
                ) : (
                  <li>
                    <Link to={APP_ROUTES.SEARCH} className="hover:text-[#2DD4BF]">
                      Browse Live Schedules
                    </Link>
                  </li>
                )}
              </ul>
            </div>

            <div>
              <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-white">Support &amp; Legal</h3>
              <ul className="mt-3 space-y-2 text-xs">
                <li><Link to={APP_ROUTES.CONTACT} className="hover:text-[#2DD4BF]">Customer Support</Link></li>
                <li><Link to={APP_ROUTES.FAQ} className="hover:text-[#2DD4BF]">Frequently Asked Questions</Link></li>
                <li><Link to={APP_ROUTES.TERMS} className="hover:text-[#2DD4BF]">Terms &amp; Conditions</Link></li>
                <li><Link to={APP_ROUTES.PRIVACY} className="hover:text-[#2DD4BF]">Privacy Policy</Link></li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col gap-3 border-t border-slate-800 pt-6 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
            <p>&copy; {new Date().getFullYear()} {BRAND.name}. All rights reserved.</p>
            <p>Digital Ticketing &amp; Intercity Transit Platform</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
