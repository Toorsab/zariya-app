import React, { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../../lib/supabase';
import { logSupabaseError } from '../../utils/errors';

// Isolated component that manages the per-second countdown for pending bookings
// Prevents WorkerHomeScreen from re-rendering every second
export default function BookingTimerManager({ bookings, jobTimeoutSeconds, onExpire, children }) {
  const [remainingSeconds, setRemainingSeconds] = useState({});
  const intervalsRef = useRef(new Map());
  const jobTimeoutSecondsRef = useRef(jobTimeoutSeconds);

  useEffect(() => {
    jobTimeoutSecondsRef.current = jobTimeoutSeconds;
  }, [jobTimeoutSeconds]);

  const parseAsUTC = useCallback((isoString) => {
    if (!isoString) return new Date(NaN);
    if (/[Zz]|[+-]\d\d:?\d\d$/.test(isoString)) return new Date(isoString);
    return new Date(isoString.replace(' ', 'T') + 'Z');
  }, []);

  const computeRemaining = useCallback((booking) => {
    const elapsed = Math.floor((Date.now() - parseAsUTC(booking.created_at).getTime()) / 1000);
    return jobTimeoutSecondsRef.current - elapsed;
  }, [parseAsUTC]);

  const expireBooking = useCallback(async (bookingId) => {
    const interval = intervalsRef.current.get(bookingId);
    if (interval) {
      clearInterval(interval);
      intervalsRef.current.delete(bookingId);
    }
    const { data, error } = await supabase
      .from('bookings')
      .update({ status: 'cancelled' })
      .eq('id', bookingId)
      .eq('status', 'pending')
      .select('id');
    if (error) {
      logSupabaseError(error, 'Job request auto-expire karte waqt');
    } else if (!data || data.length === 0) {
      // Status already changed - don't show toast
      onExpire?.(bookingId, false);
      return;
    }
    onExpire?.(bookingId, true);
  }, [onExpire]);

  const startTimerFor = useCallback((booking) => {
    const existing = intervalsRef.current.get(booking.id);
    if (existing) clearInterval(existing);

    const tick = () => {
      const remaining = computeRemaining(booking);
      if (remaining <= 0) {
        expireBooking(booking.id);
        return;
      }
      setRemainingSeconds(prev => ({ ...prev, [booking.id]: remaining }));
    };

    tick();
    const interval = setInterval(tick, 1000);
    intervalsRef.current.set(booking.id, interval);
  }, [computeRemaining, expireBooking]);

  // Keep timers in sync with current pending bookings
  useEffect(() => {
    const pendingIds = new Set(bookings.filter(b => b.status === 'pending').map(b => b.id));

    bookings.forEach(b => {
      if (b.status === 'pending' && !intervalsRef.current.has(b.id)) {
        startTimerFor(b);
      }
    });

    intervalsRef.current.forEach((interval, bookingId) => {
      if (!pendingIds.has(bookingId)) {
        clearInterval(interval);
        intervalsRef.current.delete(bookingId);
        setRemainingSeconds(prev => {
          const next = { ...prev };
          delete next[bookingId];
          return next;
        });
      }
    });
  }, [bookings, startTimerFor]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      intervalsRef.current.forEach(interval => clearInterval(interval));
      intervalsRef.current.clear();
    };
  }, []);

  // App state change - recompute when coming to foreground
  useEffect(() => {
    const subscription = require('react-native').AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') return;
      bookings.forEach(b => {
        if (b.status !== 'pending') return;
        const remaining = computeRemaining(b);
        if (remaining <= 0) {
          expireBooking(b.id);
        } else {
          setRemainingSeconds(prev => ({ ...prev, [b.id]: remaining }));
        }
      });
    });
    return () => subscription.remove();
  }, [bookings, computeRemaining, expireBooking]);

  return children({ remainingSeconds });
}
