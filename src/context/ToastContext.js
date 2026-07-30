import React, { createContext, useCallback, useContext, useState } from 'react';
import Toast from '../components/ui/Toast';

const ToastContext = createContext(null);

// Usage (from any screen already inside <ToastProvider>, mounted once in
// App.js alongside the other top-level providers):
//   const { showToast } = useToast();
//   showToast('Booking confirm ho gayi!', 'success');
//   showToast('Kuch masla ho gaya', 'error');
//
// Deliberately minimal — one toast at a time (a new call replaces whatever
// is currently showing), no queue. This is UI-only: it doesn't touch any
// business logic, it's an additive call placed after an existing success/
// error path already in each screen.
export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null); // { message, variant, key }

  const showToast = useCallback((message, variant = 'success') => {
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
    // Fail safe, not loud — a screen calling showToast() before the
    // provider mounts (or in a test) shouldn't crash the app.
    return { showToast: () => {} };
  }
  return ctx;
}
