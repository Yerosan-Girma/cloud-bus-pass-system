import { useMemo, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ExternalLink, LogOut, Menu, Search, X } from 'lucide-react';
import { APP_ROUTES } from '../../constants/index.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { BrandLogo } from '../common/BrandLogo.jsx';
import { Drawer } from '../common/RadixPrimitives.jsx';
import { NotificationBell } from './NotificationBell.jsx';

export function DashboardShell({
  portalTitle,
  portalSubtitle,
  navItems = [],
  theme = 'light',
  headerActions = null,
  mobileBottomItems = null,
  children
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [navFilter, setNavFilter] = useState('');
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const isNavySidebar = theme === 'navy';
  const linkItems = useMemo(() => navItems.filter((item) => item.action !== 'logout'), [navItems]);
  const logoutItem = useMemo(() => navItems.find((item) => item.action === 'logout') || null, [navItems]);
  const showMenuFilter = linkItems.length > 8;

  const filteredLinks = useMemo(() => {
    const q = navFilter.trim().toLowerCase();
    if (!q) return linkItems;
    return linkItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.section && item.section.toLowerCase().includes(q))
    );
  }, [linkItems, navFilter]);

  const activeNavItem = useMemo(
    () =>
      linkItems.find((item) =>
        item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
      ) || null,
    [linkItems, location.pathname]
  );

  async function handleLogout() {
    setMobileMenuOpen(false);
    navigate(APP_ROUTES.HOME, { replace: true });
    await logout();
  }

  function renderNavItems(onItemClick = null, inMobileDrawer = false) {
    let lastSection = null;
    const darkStyle = isNavySidebar && !inMobileDrawer;

    return (
      <div className="space-y-1">
        {showMenuFilter && (
          <div className="px-1 pb-2">
            <div className="relative">
              <Search
                className={`pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ${
                  darkStyle ? 'text-slate-400' : 'text-[#64748B]'
                }`}
                aria-hidden="true"
              />
              <input
                type="search"
                value={navFilter}
                onChange={(e) => setNavFilter(e.target.value)}
                placeholder="Quick jump menu..."
                aria-label="Filter dashboard menu"
                className={`w-full rounded-xl border py-1.5 pl-8 pr-7 text-xs focus:outline-none ${
                  darkStyle
                    ? 'border-slate-700 bg-[#1E293B] text-white placeholder:text-slate-400 focus:border-[#0D9488]'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] placeholder:text-[#64748B] focus:border-[#0D9488]'
                }`}
              />
              {navFilter && (
                <button
                  type="button"
                  onClick={() => setNavFilter('')}
                  aria-label="Clear menu filter"
                  className={`absolute right-2 top-1/2 -translate-y-1/2 ${
                    darkStyle ? 'text-slate-400 hover:text-white' : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {filteredLinks.length === 0 ? (
          <p className={`px-3 py-4 text-xs ${darkStyle ? 'text-slate-400' : 'text-[#64748B]'}`}>
            No menu pages match &ldquo;{navFilter}&rdquo;.
          </p>
        ) : (
          filteredLinks.map((item) => {
            const Icon = item.icon;
            const showSectionHeader = Boolean(item.section && item.section !== lastSection);
            if (item.section) lastSection = item.section;

            return (
              <div key={item.to}>
                {showSectionHeader && (
                  <p
                    className={`mt-3 first:mt-1 mb-1 px-3 text-[10px] font-bold uppercase tracking-wider ${
                      darkStyle ? 'text-slate-400' : 'text-[#64748B]'
                    }`}
                  >
                    {item.section}
                  </p>
                )}
                <NavLink
                  to={item.to}
                  end={Boolean(item.end)}
                  onClick={onItemClick}
                  className={({ isActive }) =>
                    `flex min-h-[42px] items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                      darkStyle
                        ? isActive
                          ? 'bg-[#0D9488] text-white font-semibold shadow-sm'
                          : 'text-slate-300 hover:bg-[#1E293B] hover:text-white'
                        : isActive
                          ? 'bg-[#CCFBF1] text-[#0F766E] font-semibold'
                          : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                    }`
                  }
                >
                  <span className="flex items-center gap-3 truncate">
                    {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge ? (
                    <span className="rounded-full bg-[#F59E0B] px-1.5 py-0.5 text-[10px] font-bold text-[#0F172A]">
                      {item.badge}
                    </span>
                  ) : null}
                </NavLink>
              </div>
            );
          })
        )}

        {logoutItem && (
          <div className={`pt-2 mt-2 border-t ${darkStyle ? 'border-[#1E293B]' : 'border-[#E2E8F0]'}`}>
            <button
              type="button"
              onClick={handleLogout}
              className={`flex min-h-[42px] w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
                darkStyle
                  ? 'text-rose-300 hover:bg-rose-500/15 hover:text-rose-200'
                  : 'text-[#DC2626] hover:bg-red-50'
              }`}
            >
              {logoutItem.icon && <logoutItem.icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
              <span>{logoutItem.label}</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#0F172A]">
      {/* Desktop Left Sidebar */}
      <aside
        className={`hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-screen border-r ${
          isNavySidebar
            ? 'border-[#1E293B] bg-[#0F172A] text-white'
            : 'border-[#E2E8F0] bg-white text-[#0F172A]'
        }`}
      >
        <div
          className={`flex items-center justify-between border-b px-5 py-4 ${
            isNavySidebar ? 'border-[#1E293B]' : 'border-[#E2E8F0]'
          }`}
        >
          <Link to={APP_ROUTES.HOME}>
            <BrandLogo variant={isNavySidebar ? 'dark' : 'light'} compact />
          </Link>
        </div>

        <div className={`px-5 pt-4 pb-2 ${isNavySidebar ? 'text-slate-400' : 'text-[#64748B]'}`}>
          <p className="text-[11px] font-bold uppercase tracking-wider">{portalTitle}</p>
          {portalSubtitle && <p className="mt-0.5 text-[11px] opacity-85">{portalSubtitle}</p>}
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3" aria-label={`${portalTitle} navigation`}>
          {renderNavItems()}
        </nav>

        <div
          className={`border-t p-4 ${isNavySidebar ? 'border-[#1E293B]' : 'border-[#E2E8F0]'}`}
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <p className={`truncate font-semibold ${isNavySidebar ? 'text-white' : 'text-[#0F172A]'}`}>
                {user?.fullName}
              </p>
              <p className={`truncate text-[11px] ${isNavySidebar ? 'text-slate-400' : 'text-[#64748B]'}`}>
                {user?.role}
              </p>
            </div>
            <Link
              to={APP_ROUTES.HOME}
              title="Public website"
              aria-label="Open public homepage"
              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                isNavySidebar
                  ? 'text-slate-300 hover:bg-[#1E293B]'
                  : 'text-[#64748B] hover:bg-[#F1F5F9]'
              }`}
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur">
          <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open dashboard menu"
                className="inline-flex lg:hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F8FAFC]"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-heading text-sm sm:text-base font-bold text-[#0F172A] truncate">
                    {portalTitle}
                  </p>
                  {activeNavItem && (
                    <span className="hidden md:inline-flex items-center rounded-md bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-semibold text-[#0F766E]">
                      {activeNavItem.label}
                    </span>
                  )}
                </div>
                <p className="hidden sm:block text-xs text-[#64748B] truncate">
                  Signed in as {user?.fullName} ({user?.email})
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Link
                to={APP_ROUTES.HOME}
                className="hidden md:inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Public Site</span>
              </Link>
              {headerActions}
              <NotificationBell />
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Logout"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-2.5 sm:px-3 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
              >
                <LogOut className="h-3.5 w-3.5 text-[#DC2626]" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          </div>
        </header>

        <main className={`flex-1 px-4 py-6 sm:px-6 lg:px-8 ${mobileBottomItems ? 'pb-24 lg:pb-8' : ''}`}>
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>

      {/* Mobile Navigation Drawer */}
      <Drawer open={mobileMenuOpen} onOpenChange={setMobileMenuOpen} title={portalTitle} side="left">
        <div className="flex flex-col">
          {renderNavItems(() => setMobileMenuOpen(false), true)}
          <Link
            to={APP_ROUTES.HOME}
            onClick={() => setMobileMenuOpen(false)}
            className="mt-3 flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-xs font-semibold text-[#64748B]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Public Booking Site
          </Link>
        </div>
      </Drawer>

      {/* Mobile Bottom Nav (Passenger & Inspector) */}
      {mobileBottomItems && (
        <nav
          aria-label="Mobile quick navigation"
          className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-[#E2E8F0] bg-white px-2 py-1.5 shadow-elevated lg:hidden"
        >
          {mobileBottomItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={Boolean(item.end)}
                className={({ isActive }) =>
                  `flex min-h-[48px] min-w-[56px] flex-col items-center justify-center rounded-xl px-2 py-1 text-[10px] font-semibold transition-colors ${
                    item.primary
                      ? 'bg-[#0F766E] text-white shadow-sm'
                      : isActive
                        ? 'text-[#0F766E] bg-[#F0FDFA]'
                        : 'text-[#64748B]'
                  }`
                }
              >
                {Icon && <Icon className="h-4 w-4 mb-0.5" aria-hidden="true" />}
                <span className="truncate max-w-[68px]">{item.shortLabel || item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      )}
    </div>
  );
}
