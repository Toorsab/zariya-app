import React, { createContext, useContext, useState, useCallback, useMemo } from 'react';

const SidebarContext = createContext({
  isOpen: false,
  openSidebar: () => {},
  closeSidebar: () => {},
});

// Wraps the customer stack so any screen (Home, Bookings, Profile) can open
// the same sidebar instance via useSidebar(), instead of each screen owning
// its own drawer state. Keeps the drawer "universal" as requested.
export function SidebarProvider({ children }) {
  const [isOpen, setIsOpen] = useState(false);

  const openSidebar = useCallback(() => setIsOpen(true), []);
  const closeSidebar = useCallback(() => setIsOpen(false), []);

  const value = useMemo(() => ({ isOpen, openSidebar, closeSidebar }), [isOpen, openSidebar, closeSidebar]);

  return (
    <SidebarContext.Provider value={value}>
      {children}
    </SidebarContext.Provider>
  );
}

export const useSidebar = () => useContext(SidebarContext);
