import React, { useEffect, useRef } from 'react';
import * as Location from 'expo-location';
import { supabase } from '../../lib/supabase';
import { logSupabaseError } from '../../utils/errors';

// Isolated component for customer's live location tracking
// Prevents CustomerHomeScreen from re-rendering on every GPS tick (1.5s)
export default function CustomerLocationTracker({ onLocationUpdate }) {
  const watchRef = useRef(null);

  useEffect(() => {
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') return;

        watchRef.current = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            timeInterval: 1500,
            distanceInterval: 1,
          },
          (position) => {
            const next = {
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
            };
            onLocationUpdate(next);
          }
        );
      } catch (err) {
        logSupabaseError(
          { message: err?.message || 'Customer live location watch failed' },
          'CustomerLocationTracker: watchPositionAsync'
        );
      }
    })();

    return () => {
      watchRef.current?.remove();
    };
  }, [onLocationUpdate]);

  return null;
}
