export function StatSummaryCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'teal',
  className = ''
}) {
  const toneIconMap = {
    teal: 'bg-[#CCFBF1] text-[#0F766E]',
    navy: 'bg-[#0F172A] text-white',
    amber: 'bg-amber-100 text-amber-800',
    success: 'bg-emerald-100 text-emerald-700',
    danger: 'bg-red-100 text-red-700'
  };

  return (
    <div className={`rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5 shadow-soft ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">{label}</span>
        {Icon && (
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${toneIconMap[tone] || toneIconMap.teal}`}>
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
        )}
      </div>
      <div className="mt-3 font-heading text-2xl font-bold tracking-tight text-[#0F172A]">{value}</div>
      {hint && <p className="mt-1.5 text-xs text-[#64748B]">{hint}</p>}
    </div>
  );
}
