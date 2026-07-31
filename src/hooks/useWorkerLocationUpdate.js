import React, { useCallback } from 'react';
import * as Location from 'expo-location';
import { supabase } from '../../lib/supabase';
import { logSupabaseError } from '../../utils/errors';

// Isolated component for one-time location update when worker goes online
// Does not cause re-renders - just a side effect
export function useWorkerLocationUpdate() {
  const updateWorkerLocation = useCallback(async (profileId) => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        logSupabaseError(
          { message: 'Location permission denied — skipping location update' },
          'Worker availability toggle: location'
        );
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      const { latitude, longitude } = position.coords;
      const { error: locError } = await supabase
        .from('profiles')
        .update({
          last_lat: latitude,
          last_lng: longitude,
          location_updated_at: new Date().toISOString(),
        })
        .eq('id', profileId);

      if (locError) {
        logSupabaseError(locError, 'Worker availability toggle: saving location to profiles');
      }
    } catch (err) {
      logSupabaseError(
        { message: err?.message || 'Unknown GPS error' },
        'Worker availability toggle: GPS fetch failed'
      );
    }
  }, []);

  return { updateWorkerLocation };
}