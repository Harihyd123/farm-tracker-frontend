import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

type ShowToast = (message: string, error?: boolean) => void;

const ToastContext = createContext<ShowToast>(() => {});

export function useToast(): ShowToast {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState({ message: '', error: false, show: false });
  const timer = useRef<number>();

  const show = useCallback<ShowToast>((message, error = false) => {
    window.clearTimeout(timer.current);
    setToast({ message, error, show: true });
    timer.current = window.setTimeout(() => setToast((t) => ({ ...t, show: false })), error ? 4000 : 2200);
  }, []);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        id="toast"
        role="status"
        aria-live="polite"
        className={[toast.show && 'show', toast.error && 'error'].filter(Boolean).join(' ')}
      >
        {toast.message}
      </div>
    </ToastContext.Provider>
  );
}
