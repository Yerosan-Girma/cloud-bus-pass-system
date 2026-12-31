export function Card({
  title,
  subtitle,
  actions,
  children,
  variant = 'default',
  padding = 'md',
  className = ''
}) {
  const variantStyles = {
    default: 'border-[#E2E8F0] bg-white shadow-soft',
    elevated: 'border-[#E2E8F0] bg-white shadow-elevated',
    muted: 'border-[#E2E8F0] bg-[#F1F5F9]',
    teal: 'border-[#99F6E4] bg-[#F0FDFA]',
    navy: 'border-[#1E293B] bg-[#0F172A] text-white'
  };

  const padStyles = {
    none: 'p-0',
    sm: 'p-4',
    md: 'p-5 sm:p-6',
    lg: 'p-6 sm:p-8'
  };

  const isNavy = variant === 'navy';

  return (
    <section
      className={`rounded-2xl border transition-shadow duration-200 ${variantStyles[variant] || variantStyles.default} ${padStyles[padding] || padStyles.md} ${className}`}
    >
      {(title || subtitle || actions) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            {title && (
              <h2 className={`text-card-heading font-heading ${isNavy ? 'text-white' : 'text-[#0F172A]'}`}>
                {title}
              </h2>
            )}
            {subtitle && (
              <p className={`mt-1 text-xs sm:text-sm ${isNavy ? 'text-slate-300' : 'text-[#64748B]'}`}>
                {subtitle}
              </p>
            )}
          </div>
          {actions && <div className="shrink-0">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
