import * as DialogPrimitive from '@radix-ui/react-dialog';
import * as DropdownMenuPrimitive from '@radix-ui/react-dropdown-menu';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import * as AccordionPrimitive from '@radix-ui/react-accordion';
import * as TooltipPrimitive from '@radix-ui/react-tooltip';
import { ChevronDown, X } from 'lucide-react';
import { Button } from './Button.jsx';

/* Dialog */
export function ModalDialog({ open, onOpenChange, title, description, children, maxWidth = 'max-w-lg' }) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#0F172A]/60 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out" />
        <DialogPrimitive.Content
          className={`fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] ${maxWidth} -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-elevated focus:outline-none max-h-[90vh] overflow-y-auto`}
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              {title && (
                <DialogPrimitive.Title className="font-heading text-lg font-bold text-[#0F172A]">
                  {title}
                </DialogPrimitive.Title>
              )}
              {description && (
                <DialogPrimitive.Description className="mt-1 text-sm text-[#64748B]">
                  {description}
                </DialogPrimitive.Description>
              )}
            </div>
            <DialogPrimitive.Close
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
              aria-label="Close dialog"
            >
              <X className="h-4 w-4" />
            </DialogPrimitive.Close>
          </div>
          <div className="mt-4">{children}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/* Slide-out Drawer / Mobile Bottom Sheet */
export function Drawer({ open, onOpenChange, title, side = 'right', children }) {
  const sideClasses = {
    right: 'inset-y-0 right-0 h-full w-full max-w-sm border-l',
    left: 'inset-y-0 left-0 h-full w-full max-w-xs border-r',
    bottom: 'inset-x-0 bottom-0 max-h-[85vh] w-full rounded-t-2xl border-t'
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#0F172A]/60 backdrop-blur-[2px]" />
        <DialogPrimitive.Content
          className={`fixed z-50 border-[#E2E8F0] bg-white p-5 shadow-elevated focus:outline-none overflow-y-auto ${sideClasses[side] || sideClasses.right}`}
        >
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <DialogPrimitive.Title className="font-heading text-base font-bold text-[#0F172A]">
              {title || 'Navigation'}
            </DialogPrimitive.Title>
            <DialogPrimitive.Close
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
              aria-label="Close panel"
            >
              <X className="h-5 w-5" />
            </DialogPrimitive.Close>
          </div>
          <div className="mt-4">{children}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/* ConfirmDialog built with accessible Radix Dialog */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  destructive = false,
  loading = false,
  onConfirm,
  onCancel
}) {
  return (
    <ModalDialog
      open={Boolean(open)}
      onOpenChange={(next) => {
        if (!next && !loading && onCancel) onCancel();
      }}
      title={title}
      description={message}
      maxWidth="max-w-md"
    >
      <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="outline" disabled={loading} onClick={onCancel}>
          Cancel
        </Button>
        <Button
          variant={destructive ? 'danger' : 'primary'}
          loading={loading}
          onClick={onConfirm}
        >
          {loading ? 'Processing...' : confirmLabel}
        </Button>
      </div>
    </ModalDialog>
  );
}

/* Dropdown Menu */
export const DropdownMenu = DropdownMenuPrimitive.Root;
export const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger;

export function DropdownMenuContent({ children, align = 'end', className = '' }) {
  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        align={align}
        sideOffset={8}
        className={`z-50 min-w-[220px] rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-elevated focus:outline-none ${className}`}
      >
        {children}
      </DropdownMenuPrimitive.Content>
    </DropdownMenuPrimitive.Portal>
  );
}

export function DropdownMenuItem({ children, onSelect, destructive = false, className = '' }) {
  return (
    <DropdownMenuPrimitive.Item
      onSelect={onSelect}
      className={`flex cursor-pointer select-none items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium outline-none transition-colors ${
        destructive
          ? 'text-[#DC2626] focus:bg-red-50'
          : 'text-[#0F172A] focus:bg-[#F1F5F9] focus:text-[#0F766E]'
      } ${className}`}
    >
      {children}
    </DropdownMenuPrimitive.Item>
  );
}

export const DropdownMenuSeparator = () => (
  <DropdownMenuPrimitive.Separator className="my-1 h-px bg-[#E2E8F0]" />
);

/* Tabs */
export const Tabs = TabsPrimitive.Root;

export function TabsList({ children, className = '' }) {
  return (
    <TabsPrimitive.List
      className={`inline-flex flex-wrap gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] p-1 ${className}`}
    >
      {children}
    </TabsPrimitive.List>
  );
}

export function TabsTrigger({ value, children, className = '' }) {
  return (
    <TabsPrimitive.Trigger
      value={value}
      className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-[#64748B] transition-all data-[state=active]:bg-white data-[state=active]:text-[#0F766E] data-[state=active]:shadow-soft hover:text-[#0F172A] ${className}`}
    >
      {children}
    </TabsPrimitive.Trigger>
  );
}

export const TabsContent = TabsPrimitive.Content;

/* Accordion */
export function FaqAccordion({ items = [] }) {
  return (
    <AccordionPrimitive.Root type="single" collapsible className="space-y-3">
      {items.map((item, idx) => (
        <AccordionPrimitive.Item
          key={item.id || idx}
          value={String(item.id || idx)}
          className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-soft"
        >
          <AccordionPrimitive.Header>
            <AccordionPrimitive.Trigger className="group flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-heading text-sm sm:text-base font-semibold text-[#0F172A] hover:bg-[#F8FAFC] transition-colors">
              <span>{item.question}</span>
              <ChevronDown
                className="h-4 w-4 shrink-0 text-[#64748B] transition-transform duration-200 group-data-[state=open]:rotate-180 group-data-[state=open]:text-[#0F766E]"
                aria-hidden="true"
              />
            </AccordionPrimitive.Trigger>
          </AccordionPrimitive.Header>
          <AccordionPrimitive.Content className="border-t border-[#E2E8F0] bg-[#F8FAFC]/60 px-5 py-4 text-sm text-[#64748B] leading-relaxed">
            {item.answer}
          </AccordionPrimitive.Content>
        </AccordionPrimitive.Item>
      ))}
    </AccordionPrimitive.Root>
  );
}

/* Tooltip */
export function InfoTooltip({ content, children }) {
  return (
    <TooltipPrimitive.Provider delayDuration={200}>
      <TooltipPrimitive.Root>
        <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
        <TooltipPrimitive.Portal>
          <TooltipPrimitive.Content
            sideOffset={6}
            className="z-50 max-w-xs rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-medium text-white shadow-elevated"
          >
            {content}
            <TooltipPrimitive.Arrow className="fill-[#0F172A]" />
          </TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
      </TooltipPrimitive.Root>
    </TooltipPrimitive.Provider>
  );
}
