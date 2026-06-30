import { useEffect, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';
import { logSupabaseError } from './errors';

// Simple hook — returns true if connected, false if offline
export function useNetworkStatus() {
  const [isConnected, setIsConnected] = useState(true);

  useEffect(() => {
    // Get initial state
    NetInfo.fetch().then(state => {
      setIsConnected(state.isConnected ?? true);
    }).catch(() => {});

    // Subscribe to changes
    const unsubscribe = NetInfo.addEventListener(state => {
      setIsConnected(state.isConnected ?? true);
    });

    return unsubscribe;
  }, []);

  return isConnected;
}

// One-shot check — use inside async functions
export async function checkNetwork() {
  try {
    const state = await NetInfo.fetch();
    return state.isConnected ?? true;
  } catch {
    return true; // assume connected if check fails
  }
}
