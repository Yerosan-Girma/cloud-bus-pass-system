import { createContext, useCallback, useContext, useMemo } from 'react';
import { Toaster, toast as sonnerToast } from 'sonner';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const notify = useCallback(({ title, message, type = 'info', duration = 4500 }) => {
    const opts = {
      description: message || undefined,
      duration
    };
    if (type === 'success') return sonnerToast.success(title || 'Success', opts);
    if (type === 'error') return sonnerToast.error(title || 'Action failed', opts);
    if (type === 'warning') return sonnerToast.warning(title || 'Attention', opts);
    return sonnerToast.info(title || 'Notice', opts);
  }, []);

  const value = useMemo(
    () => ({
      notify,
      success: (message, title = 'Success') => sonnerToast.success(title, { description: message }),
      error: (message, title = 'Action failed') =>
        sonnerToast.error(title, { description: message, duration: 6000 }),
      warning: (message, title = 'Attention') => sonnerToast.warning(title, { description: message }),
      info: (message, title = 'Notice') => sonnerToast.info(title, { description: message })
    }),
    [notify]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <Toaster
        position="bottom-right"
        richColors
        closeButton
        toastOptions={{
          classNames: {
            toast: 'font-sans border border-slate-200 shadow-elevated rounded-xl',
            title: 'font-semibold text-sm',
            description: 'text-xs'
          }
        }}
      />
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      notify: () => {},
      success: () => {},
      error: () => {},
      warning: () => {},
      info: () => {}
    };
  }
  return ctx;
}
