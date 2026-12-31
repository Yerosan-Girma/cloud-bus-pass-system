import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, Circle } from 'lucide-react';
import { notificationService } from '../../services/apiServices.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { APP_ROUTES, USER_ROLES } from '../../constants/index.js';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '../common/RadixPrimitives.jsx';
import { formatUtcDateTime } from '../../utils/formatCurrency.js';

function getNotificationsRoute(role) {
  if (role === USER_ROLES.OPERATOR) return APP_ROUTES.OPERATOR_NOTIFICATIONS;
  if (role === USER_ROLES.INSPECTOR) return APP_ROUTES.INSPECTOR;
  if (role === USER_ROLES.ADMIN) return APP_ROUTES.ADMIN;
  return APP_ROUTES.PASSENGER_NOTIFICATIONS;
}

export function NotificationBell({ variant = 'light' }) {
  const { isAuthenticated, user } = useAuth();
  const qc = useQueryClient();

  const { data } = useQuery({
    queryKey: ['my-notifications', 'bell'],
    queryFn: () => notificationService.listMine({ limit: 8 }),
    enabled: isAuthenticated,
    staleTime: 20000
  });

  if (!isAuthenticated) return null;

  const items = data?.data || [];
  const unreadCount = data?.meta?.unreadCount || 0;
  const isDark = variant === 'dark';

  async function markOne(id) {
    try {
      await notificationService.markRead(id);
      await qc.invalidateQueries({ queryKey: ['my-notifications'] });
    } catch {
      // Ignore silent failure
    }
  }

  async function markAll() {
    try {
      await notificationService.markAllRead();
      await qc.invalidateQueries({ queryKey: ['my-notifications'] });
    } catch {
      // Ignore silent failure
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
          className={`relative inline-flex h-10 w-10 items-center justify-center rounded-xl border transition-colors ${
            isDark
              ? 'border-slate-700 bg-[#1E293B] text-white hover:bg-slate-800'
              : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F8FAFC]'
          }`}
        >
          <Bell className="h-4 w-4" aria-hidden="true" />
          {unreadCount > 0 && (
            <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#F59E0B] px-1 text-[10px] font-bold text-[#0F172A] ring-2 ring-white">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent className="w-80 p-0">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#E2E8F0]">
          <div>
            <p className="font-heading text-sm font-bold text-[#0F172A]">Notifications</p>
            <p className="text-[11px] text-[#64748B]">
              {unreadCount > 0 ? `${unreadCount} unread alert${unreadCount === 1 ? '' : 's'}` : 'All caught up'}
            </p>
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAll}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#0F766E] hover:bg-[#F0FDFA]"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </button>
          )}
        </div>

        <div className="max-h-72 overflow-y-auto divide-y divide-[#E2E8F0]">
          {items.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-[#64748B]">No notifications recorded yet.</p>
          ) : (
            items.slice(0, 6).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => !item.isRead && markOne(item.id)}
                className={`flex w-full items-start gap-2.5 px-4 py-3 text-left text-xs transition-colors hover:bg-[#F8FAFC] ${
                  item.isRead ? 'bg-white' : 'bg-[#F0FDFA]/60'
                }`}
              >
                <Circle
                  className={`mt-1 h-2 w-2 shrink-0 ${
                    item.isRead ? 'fill-slate-300 text-slate-300' : 'fill-[#0D9488] text-[#0D9488]'
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-[#0F172A] truncate">{item.title}</p>
                  <p className="mt-0.5 text-[#64748B] line-clamp-2">{item.message}</p>
                  <p className="mt-1 text-[10px] text-slate-400">{formatUtcDateTime(item.createdAt)}</p>
                </div>
              </button>
            ))
          )}
        </div>

        <DropdownMenuSeparator />
        <div className="p-2">
          <Link
            to={getNotificationsRoute(user?.role)}
            className="block rounded-lg py-2 text-center text-xs font-semibold text-[#0F766E] hover:bg-[#F0FDFA]"
          >
            View all notifications
          </Link>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
