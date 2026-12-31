import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Clock,
  Info,
  ShieldAlert,
  Sparkles,
  XCircle
} from 'lucide-react';

const STATUS_STYLE_MAP = {
  // Success / Healthy
  ok: { tone: 'success', icon: CheckCircle2 },
  connected: { tone: 'success', icon: CheckCircle2 },
  active: { tone: 'success', icon: CheckCircle2 },
  available: { tone: 'success', icon: CheckCircle2 },
  confirmed: { tone: 'success', icon: CheckCircle2 },
  succeeded: { tone: 'success', icon: CheckCircle2 },
  valid: { tone: 'success', icon: CheckCircle2 },
  published: { tone: 'success', icon: CheckCircle2 },
  completed: { tone: 'success', icon: CheckCircle2 },
  approved: { tone: 'success', icon: CheckCircle2 },

  // Info / Scheduled / Boarding
  scheduled: { tone: 'info', icon: Clock },
  boarding: { tone: 'info', icon: Sparkles },
  departed: { tone: 'info', icon: Info },
  processing: { tone: 'info', icon: Clock },
  initiated: { tone: 'info', icon: Clock },

  // Warning / Pending / Held / Used
  degraded: { tone: 'warning', icon: AlertCircle },
  pending: { tone: 'warning', icon: Clock },
  pending_payment: { tone: 'warning', icon: Clock },
  pending_generation: { tone: 'warning', icon: Clock },
  reserved: { tone: 'warning', icon: Clock },
  refund_pending: { tone: 'warning', icon: AlertCircle },
  requested: { tone: 'warning', icon: Clock },
  retrying: { tone: 'warning', icon: AlertCircle },
  inactive: { tone: 'neutral', icon: Clock },
  skipped: { tone: 'neutral', icon: Info },
  maintenance: { tone: 'warning', icon: AlertCircle },
  used: { tone: 'neutral', icon: CheckCircle2 },
  already_used: { tone: 'warning', icon: ShieldAlert },
  pending_verification: { tone: 'warning', icon: Clock },

  // Error / Revoked / Failed / Expired
  failed: { tone: 'error', icon: XCircle },
  cancelled: { tone: 'error', icon: Ban },
  expired: { tone: 'error', icon: Clock },
  revoked: { tone: 'error', icon: Ban },
  rejected: { tone: 'error', icon: XCircle },
  suspended: { tone: 'error', icon: Ban },
  locked: { tone: 'error', icon: ShieldAlert },
  invalid: { tone: 'error', icon: XCircle },
  wrong_trip: { tone: 'error', icon: ShieldAlert },
  retired: { tone: 'neutral', icon: Ban },
  refunded: { tone: 'info', icon: CheckCircle2 }
};

const TONE_CLASSES = {
  success: 'bg-emerald-50 text-emerald-800 ring-emerald-600/25',
  warning: 'bg-amber-50 text-amber-900 ring-amber-600/30',
  error: 'bg-red-50 text-red-800 ring-red-600/25',
  info: 'bg-blue-50 text-blue-800 ring-blue-600/25',
  teal: 'bg-[#CCFBF1] text-[#0F766E] ring-[#0D9488]/30',
  neutral: 'bg-[#F1F5F9] text-slate-700 ring-slate-400/30'
};

export function StatusBadge({ status, label, className = '' }) {
  const normalized = String(status || '').toLowerCase();
  const entry = STATUS_STYLE_MAP[normalized] || { tone: 'neutral', icon: Info };
  const Icon = entry.icon;
  const display = label || String(status || 'unknown').replace(/_/g, ' ');

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ring-1 ring-inset ${TONE_CLASSES[entry.tone]} ${className}`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{display.toLowerCase()}</span>
    </span>
  );
}
