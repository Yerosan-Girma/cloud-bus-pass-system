import { BRAND } from '../../assets/index.js';

export function BrandLogo({ variant = 'light', showTagline = false, compact = false }) {
  const isDarkBg = variant === 'dark';
  const titleColor = isDarkBg ? 'text-white' : 'text-[#0F172A]';
  const subtitleColor = isDarkBg ? 'text-slate-300' : 'text-[#64748B]';

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        viewBox="0 0 36 36"
        fill="none"
        aria-hidden="true"
        className={compact ? 'h-8 w-8 shrink-0' : 'h-9 w-9 shrink-0'}
      >
        <rect width="36" height="36" rx="9" fill={isDarkBg ? '#0D9488' : '#0F172A'} />
        <path
          d="M7.5 25.5C11.5 28 24.5 28 28.5 25.5"
          stroke={isDarkBg ? '#CCFBF1' : '#0D9488'}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="8.5" cy="25.8" r="2" fill="#F59E0B" />
        <rect x="9.5" y="7.5" width="17" height="14.5" rx="3.5" fill="#FFFFFF" />
        <rect x="11.5" y="10" width="13" height="6" rx="1.2" fill={isDarkBg ? '#0F766E' : '#0D9488'} />
        <circle cx="13" cy="19" r="1.2" fill="#0F172A" />
        <circle cx="23" cy="19" r="1.2" fill="#0F172A" />
        <path d="M13 22V23.5M23 22V23.5" stroke="#0F766E" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <span className="leading-tight">
        <span className={`block font-heading font-bold tracking-tight ${compact ? 'text-sm' : 'text-base sm:text-lg'} ${titleColor}`}>
          {BRAND.name}
        </span>
        {showTagline && (
          <span className={`block text-[11px] font-medium ${subtitleColor}`}>
            {BRAND.tagline}
          </span>
        )}
      </span>
    </span>
  );
}
