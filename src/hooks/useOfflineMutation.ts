import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNetworkStatus } from '../utils/network';
import { useEffect, useRef, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React from 'react';

const OFFLINE_QUEUE_KEY = 'offline_mutation_queue';

interface QueuedMutation {
  id: string;
  mutationKey: string[];
  variables: unknown;
  timestamp: number;
  context?: unknown;
}

/**
 * Hook for mutations that work offline.
 * Queues mutations when offline, processes queue when online.
 * Provides optimistic updates for immediate UI feedback.
 */
export function useOfflineMutation<TData, TVariables, TContext = unknown>(
  mutationKey: string[],
  mutationFn: (vars: TVariables) => Promise<TData>,
  options?: {
    onSuccess?: (data: TData, variables: TVariables, context: TContext | undefined) => void;
    onError?: (error: unknown, variables: TVariables, context: TContext | undefined) => void;
    onSettled?: (data: TData | undefined, error: unknown, variables: TVariables, context: TContext | undefined) => void;
    getOptimisticUpdate?: (variables: TVariables) => TContext;
  }
) {
  const queryClient = useQueryClient();
  const isConnected = useNetworkStatus();
  const isConnectedRef = useRef(isConnected);
  useEffect(() => { isConnectedRef.current = isConnected; }, [isConnected]);
  const queueRef = useRef<QueuedMutation[]>([]);
  const processingRef = useRef(false);

  // Load queue from storage on mount
  useEffect(() => {
    AsyncStorage.getItem(OFFLINE_QUEUE_KEY).then((stored) => {
      if (stored) {
        try {
          queueRef.current = JSON.parse(stored);
        } catch {
          queueRef.current = [];
        }
      }
    });
  }, []);

  // Persist queue to storage
  const persistQueue = useCallback(() => {
    AsyncStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queueRef.current)).catch(() => {});
  }, []);

  // Process the offline queue when online
  useEffect(() => {
    if (!isConnected || queueRef.current.length === 0 || processingRef.current) return;

    const processQueue = async () => {
      processingRef.current = true;
      const queue = [...queueRef.current];
      queueRef.current = [];
      persistQueue();

      for (const item of queue) {
        try {
          await mutationFn(item.variables as TVariables);
          queryClient.invalidateQueries({ queryKey: item.mutationKey });
        } catch (e) {
          // Re-queue on failure
          queueRef.current.push(item);
          persistQueue();
        }
      }
      processingRef.current = false;
    };

    processQueue();
  }, [isConnected, mutationFn, queryClient, persistQueue]);

  // Add to queue when offline
  const addToQueue = useCallback(
    (variables: TVariables, context?: TContext) => {
      const queued: QueuedMutation = {
        id: crypto.randomUUID(),
        mutationKey,
        variables,
        timestamp: Date.now(),
        context,
      };
      queueRef.current.push(queued);
      persistQueue();
    },
    [mutationKey, persistQueue]
  );

  // BUG FIX: onMutate (below) queues the mutation and returns an optimistic
  // context when offline, but useMutation always calls mutationFn
  // regardless of what onMutate did — so the real network request used to
  // fire anyway while offline (guaranteed to fail, surfacing a spurious
  // error to the caller) and then fire AGAIN later from processQueue once
  // back online, double-submitting the same action. This wrapper makes the
  // "offline = queue only, no network call" contract actually hold: when
  // offline it resolves immediately without touching the network at all,
  // leaving the real call to processQueue exclusively.
  const wrappedMutationFn = useCallback(
    async (variables: TVariables): Promise<TData> => {
      if (!isConnectedRef.current) {
        return undefined as unknown as TData;
      }
      return mutationFn(variables);
    },
    [mutationFn]
  );

  return useMutation({
    mutationKey,
    mutationFn: wrappedMutationFn,
    onMutate: async (variables) => {
      if (!isConnected) {
        // Offline: queue for later and return optimistic context
        const optimisticContext = options?.getOptimisticUpdate?.(variables);
        addToQueue(variables, optimisticContext);
        return { optimistic: true, context: optimisticContext };
      }
      // Online: proceed normally, let React Query handle optimistic updates
      return undefined;
    },
    onSuccess: (data, variables, context) => {
      if (context?.optimistic) {
        queryClient.invalidateQueries({ queryKey: mutationKey });
      }
      options?.onSuccess?.(data, variables, context?.context);
    },
    onError: (error, variables, context) => {
      options?.onError?.(error, variables, context?.context);
    },
    onSettled: (data, error, variables, context) => {
      options?.onSettled?.(data, error, variables, context?.context);
    },
  });
}

/**
 * Hook to get the current offline queue size (for UI indicators)
 */
export function useOfflineQueueSize(): number {
  const [size, setSize] = React.useState(0);

  useEffect(() => {
    const updateSize = async () => {
      const stored = await AsyncStorage.getItem(OFFLINE_QUEUE_KEY);
      if (stored) {
        try {
          const queue = JSON.parse(stored);
          setSize(queue.length);
        } catch {
          setSize(0);
        }
      } else {
        setSize(0);
      }
    };

    updateSize();
    const interval = setInterval(updateSize, 5000);
    return () => clearInterval(interval);
  }, []);

  return size;
}