import React, { createContext, useCallback, useContext, useState } from 'react';
import Toast from '../components/ui/Toast';

interface ToastState {
  message: string;
  variant: 'success' | 'error' | 'info' | 'warning';
  key: number;
}

interface ToastContextValue {
  showToast: (message: string, variant?: 'success' | 'error' | 'info' | 'warning') => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string, variant: 'success' | 'error' | 'info' | 'warning' = 'success') => {
    setToast({ message, variant, key: Date.now() });
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast && (
        <Toast
          key={toast.key}
          message={toast.message}
          variant={toast.variant}
          onHide={() => setToast(null)}
        />
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return { showToast: () => {} };
  }
  return ctx;
}