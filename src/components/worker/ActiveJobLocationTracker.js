import React, { useEffect, useRef } from 'react';
import * as Location from 'expo-location';
import { supabase } from '../../lib/supabase';
import { logSupabaseError } from '../../utils/errors';

// Isolated component that only re-renders itself when GPS updates
// Prevents WorkerHomeScreen from re-rendering on every location tick (15s)
export default function ActiveJobLocationTracker({ profile, hasActiveJob }) {
  const watchRef = useRef(null);

  useEffect(() => {
    if (!profile?.id) return;

    if (hasActiveJob && !watchRef.current) {
      (async () => {
        try {
          const { status } = await Location.requestForegroundPermissionsAsync();
          if (status !== 'granted') return;
          watchRef.current = await Location.watchPositionAsync(
            {
              accuracy: Location.Accuracy.Balanced,
              timeInterval: 15000,
              distanceInterval: 10,
            },
            async (position) => {
              const { latitude, longitude } = position.coords;
              const { error } = await supabase
                .from('profiles')
                .update({
                  last_lat: latitude,
                  last_lng: longitude,
                  location_updated_at: new Date().toISOString(),
                })
                .eq('id', profile.id);
              if (error) {
                logSupabaseError(error, 'Active-job live location update');
              }
            }
          );
        } catch (err) {
          logSupabaseError(
            { message: err?.message || 'Active-job location watch failed' },
            'ActiveJobLocationTracker: watchPositionAsync'
          );
        }
      })();
    } else if (!hasActiveJob && watchRef.current) {
      watchRef.current.remove();
      watchRef.current = null;
    }

    return () => {
      watchRef.current?.remove();
    };
  }, [hasActiveJob, profile?.id]);

  // This component renders nothing — it only manages the GPS watch side effect
  return null;
}