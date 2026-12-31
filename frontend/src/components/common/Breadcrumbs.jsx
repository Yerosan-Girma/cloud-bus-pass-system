import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Check } from 'lucide-react';

export function Breadcrumbs({ items = [] }) {
  if (!items.length) return null;
  return (
    <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-[#64748B]">
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <Fragment key={item.label}>
            {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />}
            {isLast || !item.to ? (
              <span className={isLast ? 'font-semibold text-[#0F172A]' : ''} aria-current={isLast ? 'page' : undefined}>
                {item.label}
              </span>
            ) : (
              <Link to={item.to} className="hover:text-[#0F766E] transition-colors">
                {item.label}
              </Link>
            )}
          </Fragment>
        );
      })}
    </nav>
  );
}

export function StepIndicator({ steps = [], currentStep = 1 }) {
  return (
    <nav aria-label="Booking progress" className="w-full">
      <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {steps.map((step, index) => {
          const stepNumber = index + 1;
          const isCompleted = stepNumber < currentStep;
          const isCurrent = stepNumber === currentStep;

          return (
            <li
              key={step.title}
              aria-current={isCurrent ? 'step' : undefined}
              className={`relative flex items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-colors ${
                isCurrent
                  ? 'border-[#0D9488] bg-[#F0FDFA]'
                  : isCompleted
                    ? 'border-emerald-200 bg-emerald-50/50'
                    : 'border-[#E2E8F0] bg-white'
              }`}
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  isCurrent
                    ? 'bg-[#0F766E] text-white'
                    : isCompleted
                      ? 'bg-[#16A34A] text-white'
                      : 'bg-[#F1F5F9] text-[#64748B]'
                }`}
              >
                {isCompleted ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : stepNumber}
              </span>
              <div className="min-w-0">
                <p
                  className={`truncate text-xs font-semibold ${
                    isCurrent || isCompleted ? 'text-[#0F172A]' : 'text-[#64748B]'
                  }`}
                >
                  {step.title}
                </p>
                {step.subtitle && <p className="truncate text-[11px] text-[#64748B]">{step.subtitle}</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
