import { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';

const VARIANT_CLASSES = {
  primary:
    'bg-[#0F766E] text-white hover:bg-[#0D9488] active:bg-[#115E59] shadow-sm border border-transparent focus-visible:ring-2 focus-visible:ring-[#0D9488] focus-visible:ring-offset-2',
  secondary:
    'bg-[#0F172A] text-white hover:bg-[#1E293B] active:bg-[#090E1A] shadow-sm border border-transparent focus-visible:ring-2 focus-visible:ring-[#0F172A] focus-visible:ring-offset-2',
  outline:
    'bg-white text-[#0F172A] border border-[#E2E8F0] hover:bg-[#F8FAFC] hover:border-slate-300 active:bg-[#F1F5F9] focus-visible:ring-2 focus-visible:ring-[#0D9488] focus-visible:ring-offset-2',
  darkOutline:
    'bg-[#1E293B] text-white border border-slate-600 hover:bg-slate-700 hover:border-slate-500 focus-visible:ring-2 focus-visible:ring-[#2DD4BF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F172A]',
  ghost:
    'bg-transparent text-[#0F172A] hover:bg-[#F1F5F9] active:bg-slate-200 border border-transparent focus-visible:ring-2 focus-visible:ring-[#0D9488]',
  amber:
    'bg-[#F59E0B] text-[#0F172A] hover:bg-[#D97706] hover:text-white shadow-sm border border-transparent focus-visible:ring-2 focus-visible:ring-[#F59E0B] focus-visible:ring-offset-2',
  danger:
    'bg-[#DC2626] text-white hover:bg-red-700 active:bg-red-800 shadow-sm border border-transparent focus-visible:ring-2 focus-visible:ring-[#DC2626] focus-visible:ring-offset-2'
};

const SIZE_CLASSES = {
  sm: 'min-h-[36px] px-3 py-1.5 text-xs gap-1.5 rounded-lg',
  md: 'min-h-[44px] px-4 py-2.5 text-sm gap-2 rounded-xl',
  lg: 'min-h-[48px] px-5 py-3 text-sm sm:text-base gap-2 rounded-xl'
};

export const Button = forwardRef(function Button(
  {
    children,
    variant = 'primary',
    size = 'md',
    loading = false,
    disabled = false,
    className = '',
    type = 'button',
    ...props
  },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center font-semibold transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-55 ${VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary} ${SIZE_CLASSES[size] || SIZE_CLASSES.md} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />}
      {children}
    </button>
  );
});

export const IconButton = forwardRef(function IconButton(
  { children, label, variant = 'outline', size = 'md', className = '', type = 'button', ...props },
  ref
) {
  const dim = size === 'sm' ? 'h-9 w-9 rounded-lg' : 'h-11 w-11 rounded-xl';
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={`inline-flex items-center justify-center transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${VARIANT_CLASSES[variant] || VARIANT_CLASSES.outline} ${dim} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
});
