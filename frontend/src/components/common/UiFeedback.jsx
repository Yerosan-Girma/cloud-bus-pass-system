import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import { ConfirmDialog } from './RadixPrimitives.jsx';

export { ConfirmDialog };

export function SkeletonBlock({ rows = 3 }) {
  return (
    <div className="space-y-3 animate-pulse" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="h-14 w-full rounded-xl bg-slate-200/75" />
      ))}
    </div>
  );
}

export function TripCardSkeleton({ count = 3 }) {
  return (
    <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading trips">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="space-y-3 flex-1">
              <div className="h-5 w-48 rounded bg-slate-200" />
              <div className="h-4 w-72 rounded bg-slate-200/80" />
              <div className="flex gap-2">
                <div className="h-6 w-20 rounded-full bg-slate-200/70" />
                <div className="h-6 w-24 rounded-full bg-slate-200/70" />
              </div>
            </div>
            <div className="h-11 w-36 rounded-xl bg-slate-200" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function LoadingSpinner({ label = 'Loading...' }) {
  return (
    <div className="flex min-h-[180px] flex-col items-center justify-center gap-3 py-8 text-sm text-[#64748B]">
      <Loader2 className="h-6 w-6 animate-spin text-[#0F766E]" aria-hidden="true" />
      <span className="font-medium">{label}</span>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action = null }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-[#F8FAFC] px-6 py-12 text-center">
      {Icon && (
        <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white text-[#0F766E] shadow-soft">
          <Icon className="h-6 w-6" aria-hidden="true" />
        </div>
      )}
      <h3 className="font-heading text-base font-semibold text-[#0F172A]">{title}</h3>
      {description && <p className="mx-auto mt-1.5 max-w-md text-sm text-[#64748B]">{description}</p>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function ErrorAlert({ message, title = 'Unable to complete request', onRetry = null }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-900"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" aria-hidden="true" />
        <div>
          <p className="font-semibold text-xs uppercase tracking-wide text-red-800">{title}</p>
          <p className="mt-0.5 text-sm">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Retry
        </button>
      )}
    </div>
  );
}
