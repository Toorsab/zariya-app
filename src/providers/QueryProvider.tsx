import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNetworkStatus } from '../utils/network';
import { useEffect, useRef } from 'react';

// Create a single QueryClient instance
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000, // 30 seconds
      gcTime: 5 * 60 * 1000, // 5 minutes (formerly cacheTime)
      retry: 3,
      retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30_000),
      refetchOnWindowFocus: false, // We'll use netinfo instead
      refetchOnReconnect: false, // We'll handle this manually
    },
    mutations: {
      retry: 1,
    },
  },
});

// Persister for offline caching
const persister = createSyncStoragePersister({
  storage: AsyncStorage as any,
  throttleTime: 1000, // Throttle writes to storage
});

/**
 * QueryProvider - Wraps the app with React Query and offline persistence.
 * Handles automatic refetch on network reconnect.
 */
export function QueryProvider({ children }: { children: React.ReactNode }) {
  const isConnected = useNetworkStatus();
  const hasRefetched = useRef(false);

  // Refetch all stale queries when coming back online
  useEffect(() => {
    if (isConnected && !hasRefetched.current) {
      hasRefetched.current = true;
      queryClient.invalidateQueries(); // Refetch all stale queries
    }
  }, [isConnected]);

  return (
    <PersistQueryClientProvider client={queryClient} persistOptions={{ persister }}>
      <QueryClientProvider client={queryClient}>
        {children}
        <ReactQueryDevtools initialIsOpen={false} />
      </QueryClientProvider>
    </PersistQueryClientProvider>
  );
}

// Export queryClient for direct access if needed (e.g., in hooks)
export { queryClient };