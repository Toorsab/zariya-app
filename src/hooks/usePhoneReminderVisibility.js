import { useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Shared between CustomerHomeScreen and WorkerHomeScreen.
//
// Simple, low-friction nudge behavior: if the user dismisses the phone
// reminder, it stays gone for 4 hours — persisted to AsyncStorage, so
// closing and reopening the app does NOT bring it back early. It only
// reappears once the cooldown has actually elapsed (or immediately, if
// they never dismissed it this cooldown period). Once profile.phone is
// set, it stops showing entirely regardless of cooldown state.
const COOLDOWN_MS = 4 * 60 * 60 * 1000; // 4 hours
const keyFor = profileId => `phone_reminder_dismissed_at:${profileId}`;

export function usePhoneReminderVisibility(profileId, hasPhone) {
  // Start hidden until we've checked storage, so there's no flash of the
  // card before we know whether it's still in cooldown.
  const [dismissedRecently, setDismissedRecently] = useState(true);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    AsyncStorage.getItem(keyFor(profileId))
      .then(val => {
        if (cancelled) return;
        const dismissedAt = val ? parseInt(val, 10) : 0;
        setDismissedRecently(Date.now() - dismissedAt < COOLDOWN_MS);
        setChecked(true);
      })
      .catch(() => {
        if (!cancelled) {
          setDismissedRecently(false);
          setChecked(true);
        }
      });
    return () => { cancelled = true; };
  }, [profileId]);

  const dismiss = useCallback(() => {
    setDismissedRecently(true);
    if (profileId) {
      AsyncStorage.setItem(keyFor(profileId), String(Date.now())).catch(() => {});
    }
  }, [profileId]);

  const visible = checked && !hasPhone && !dismissedRecently;
  return { visible, dismiss };
}
