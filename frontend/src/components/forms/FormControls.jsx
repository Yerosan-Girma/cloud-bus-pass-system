import { forwardRef, useEffect, useId, useMemo, useRef, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import * as SelectPrimitive from '@radix-ui/react-select';
import { DayPicker } from 'react-day-picker';
import { format, parseISO, isValid } from 'date-fns';
import {
  Calendar as CalendarIcon,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  MapPin,
  Search,
  X
} from 'lucide-react';
import 'react-day-picker/style.css';
import { getPasswordStrength } from '../../utils/transitHelpers.js';

export function FormField({ id, label, error, hint, required = false, children, className = '' }) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="mb-1.5 block text-[13px] font-semibold text-[#0F172A]">
          {label}
          {required && <span className="ml-0.5 text-[#DC2626]" aria-hidden="true">*</span>}
        </label>
      )}
      {children}
      {hint && !error && <p className="mt-1 text-xs text-[#64748B]">{hint}</p>}
      {error && (
        <p role="alert" className="mt-1 text-xs font-medium text-[#DC2626]">
          {error}
        </p>
      )}
    </div>
  );
}

export const TextInput = forwardRef(function TextInput(
  { id, icon: Icon = null, error = '', className = '', ...props },
  ref
) {
  return (
    <div className="relative">
      {Icon && (
        <Icon
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
          aria-hidden="true"
        />
      )}
      <input
        ref={ref}
        id={id}
        aria-invalid={Boolean(error) || undefined}
        className={`min-h-[44px] w-full rounded-xl border bg-white py-2.5 pr-3.5 text-sm text-[#0F172A] placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 ${
          Icon ? 'pl-10' : 'pl-3.5'
        } ${
          error
            ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-red-200'
            : 'border-[#E2E8F0] focus:border-[#0D9488] focus:ring-[#CCFBF1]'
        } disabled:cursor-not-allowed disabled:bg-[#F1F5F9] disabled:text-[#64748B] ${className}`}
        {...props}
      />
    </div>
  );
});

export const PasswordInput = forwardRef(function PasswordInput(
  { id, icon: Icon = null, error = '', className = '', ...props },
  ref
) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      {Icon && (
        <Icon
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
          aria-hidden="true"
        />
      )}
      <input
        ref={ref}
        id={id}
        type={visible ? 'text' : 'password'}
        aria-invalid={Boolean(error) || undefined}
        className={`min-h-[44px] w-full rounded-xl border bg-white py-2.5 pr-11 text-sm text-[#0F172A] placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 ${
          Icon ? 'pl-10' : 'pl-3.5'
        } ${
          error
            ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-red-200'
            : 'border-[#E2E8F0] focus:border-[#0D9488] focus:ring-[#CCFBF1]'
        } ${className}`}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
});

export function PasswordStrengthMeter({ password = '' }) {
  if (!password) return null;
  const strength = getPasswordStrength(password);
  const barColor =
    strength.tone === 'success'
      ? 'bg-[#16A34A]'
      : strength.tone === 'teal'
        ? 'bg-[#0D9488]'
        : strength.tone === 'warning'
          ? 'bg-[#F59E0B]'
          : 'bg-[#DC2626]';

  const ruleItems = [
    { key: 'minLength', label: '8+ characters', ok: strength.checks.minLength },
    { key: 'hasUpper', label: 'Uppercase', ok: strength.checks.hasUpper },
    { key: 'hasLower', label: 'Lowercase', ok: strength.checks.hasLower },
    { key: 'hasDigit', label: 'Number', ok: strength.checks.hasDigit }
  ];

  return (
    <div className="mt-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-[#64748B]">Password strength</span>
        <span className="font-semibold text-[#0F172A]">{strength.label}</span>
      </div>
      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
        <div
          className={`h-full transition-all duration-200 ${barColor}`}
          style={{ width: `${strength.scorePercent}%` }}
        />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px]">
        {ruleItems.map((rule) => (
          <span
            key={rule.key}
            className={`inline-flex items-center gap-1 ${
              rule.ok ? 'font-medium text-[#16A34A]' : 'text-[#64748B]'
            }`}
          >
            <Check className={`h-3 w-3 ${rule.ok ? 'opacity-100' : 'opacity-30'}`} aria-hidden="true" />
            {rule.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Search...', id, ariaLabel, className = '' }) {
  return (
    <div className={`relative ${className}`}>
      <Search
        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
        aria-hidden="true"
      />
      <input
        id={id}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel || placeholder}
        className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-white py-2.5 pl-10 pr-9 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#CCFBF1]"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute right-2.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[#64748B] hover:bg-[#F1F5F9]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

export const SelectInput = forwardRef(function SelectInput(
  { id, children, error = '', className = '', ...props },
  ref
) {
  return (
    <div className="relative">
      <select
        ref={ref}
        id={id}
        aria-invalid={Boolean(error) || undefined}
        className={`min-h-[44px] w-full appearance-none rounded-xl border bg-white py-2.5 pl-3.5 pr-9 text-sm text-[#0F172A] transition-colors focus:outline-none focus:ring-2 ${
          error
            ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-red-200'
            : 'border-[#E2E8F0] focus:border-[#0D9488] focus:ring-[#CCFBF1]'
        } ${className}`}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
        aria-hidden="true"
      />
    </div>
  );
});

export function RadixSelect({ value, onValueChange, options = [], placeholder = 'Select option', ariaLabel }) {
  return (
    <SelectPrimitive.Root value={value} onValueChange={onValueChange}>
      <SelectPrimitive.Trigger
        aria-label={ariaLabel}
        className="inline-flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] hover:border-slate-300 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#CCFBF1]"
      >
        <SelectPrimitive.Value placeholder={placeholder} />
        <SelectPrimitive.Icon>
          <ChevronDown className="h-4 w-4 text-[#64748B]" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={6}
          className="z-50 max-h-64 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-xl border border-[#E2E8F0] bg-white p-1 shadow-elevated"
        >
          <SelectPrimitive.Viewport className="p-1">
            {options.map((opt) => (
              <SelectPrimitive.Item
                key={opt.value}
                value={opt.value}
                className="relative flex cursor-pointer select-none items-center rounded-lg py-2 pl-8 pr-3 text-sm text-[#0F172A] outline-none data-[highlighted]:bg-[#F0FDFA] data-[highlighted]:text-[#0F766E]"
              >
                <SelectPrimitive.ItemIndicator className="absolute left-2.5 inline-flex items-center">
                  <Check className="h-3.5 w-3.5 text-[#0F766E]" />
                </SelectPrimitive.ItemIndicator>
                <SelectPrimitive.ItemText>{opt.label}</SelectPrimitive.ItemText>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}

export function StationCombobox({
  id,
  label,
  value,
  onChange,
  stations = [],
  placeholder = 'City or station',
  excludeCity = '',
  error = ''
}) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);
  const listId = useId();

  useEffect(() => {
    function handleOutside(e) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const filtered = useMemo(() => {
    const q = String(value || '').trim().toLowerCase();
    const excludeLower = String(excludeCity || '').trim().toLowerCase();
    return stations.filter((s) => {
      if (excludeLower && s.city?.toLowerCase() === excludeLower) return false;
      if (!q) return true;
      return (
        s.city?.toLowerCase().includes(q) ||
        s.name?.toLowerCase().includes(q) ||
        s.code?.toLowerCase().includes(q)
      );
    });
  }, [stations, value, excludeCity]);

  return (
    <div ref={wrapperRef} className="relative">
      {label && (
        <label htmlFor={id} className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#64748B]">
          {label}
        </label>
      )}
      <div className="relative">
        <MapPin
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0D9488]"
          aria-hidden="true"
        />
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          value={value}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          className={`min-h-[46px] w-full rounded-xl border bg-white py-2.5 pl-9 pr-8 text-sm font-medium text-[#0F172A] placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
            error
              ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-red-200'
              : 'border-[#E2E8F0] focus:border-[#0D9488] focus:ring-[#CCFBF1]'
          }`}
        />
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label={`Clear ${label || 'station'}`}
            className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[#64748B] hover:bg-[#F1F5F9]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      {error && <p className="mt-1 text-xs font-medium text-[#DC2626]">{error}</p>}

      {open && filtered.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 z-40 mt-1.5 max-h-60 overflow-y-auto rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-elevated"
        >
          {filtered.map((station) => (
            <li key={station.id} role="option" aria-selected={value === station.city}>
              <button
                type="button"
                onClick={() => {
                  onChange(station.city);
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-[#F0FDFA] transition-colors"
              >
                <div>
                  <span className="font-semibold text-[#0F172A]">{station.city}</span>
                  <span className="block text-xs text-[#64748B]">{station.name}</span>
                </div>
                <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#0F766E]">
                  {station.code}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function TravelDatePicker({ id, label = 'Travel Date', value = '', onChange, placeholder = 'Any upcoming date' }) {
  const [open, setOpen] = useState(false);

  const parsedDate = useMemo(() => {
    if (!value) return undefined;
    const d = parseISO(value);
    return isValid(d) ? d : undefined;
  }, [value]);

  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  return (
    <div>
      {label && (
        <label htmlFor={id} className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#64748B]">
          {label}
        </label>
      )}
      <Popover.Root open={open} onOpenChange={setOpen}>
        <div className="relative">
          <Popover.Trigger asChild>
            <button
              id={id}
              type="button"
              className="flex min-h-[46px] w-full items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-left text-sm font-medium text-[#0F172A] hover:border-slate-300 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#CCFBF1]"
            >
              <span className="inline-flex items-center gap-2 truncate">
                <CalendarIcon className="h-4 w-4 shrink-0 text-[#0D9488]" aria-hidden="true" />
                <span className={parsedDate ? 'text-[#0F172A]' : 'font-normal text-slate-400'}>
                  {parsedDate ? format(parsedDate, 'EEE, MMM d, yyyy') : placeholder}
                </span>
              </span>
            </button>
          </Popover.Trigger>
          {value && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
              }}
              aria-label="Clear travel date"
              className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[#64748B] hover:bg-[#F1F5F9]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={6}
            className="z-50 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-elevated focus:outline-none"
          >
            <DayPicker
              mode="single"
              className="rdp-busgo"
              selected={parsedDate}
              disabled={{ before: today }}
              onSelect={(day) => {
                if (day) {
                  onChange(format(day, 'yyyy-MM-dd'));
                } else {
                  onChange('');
                }
                setOpen(false);
              }}
            />
            <div className="mt-2 flex items-center justify-between border-t border-[#E2E8F0] pt-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
                className="font-medium text-[#64748B] hover:text-[#0F172A]"
              >
                Show all dates
              </button>
              <button
                type="button"
                onClick={() => {
                  onChange(format(today, 'yyyy-MM-dd'));
                  setOpen(false);
                }}
                className="font-semibold text-[#0F766E] hover:underline"
              >
                Today
              </button>
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
