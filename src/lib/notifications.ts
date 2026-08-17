import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { supabase } from './supabase';
import { logSupabaseError } from '../utils/errors';
// NOTE ON THEMING: Android notification-channel LED color is a system-level
// setting configured once at app startup (not during a component render),
// so it can't use the useTheme() hook. brand.default is identical in both
// the light and dark palettes anyway, so this never needed to be theme-
// reactive in the first place.
import { colors } from '../theme/tokens';
/**
 * Notification channel IDs — must match app.json expo-notifications plugin config
 * and the channelId used in the Expo push payload from the edge function.
 */
export const NOTIFICATION_CHANNELS = {
  DEFAULT: 'default',
  MESSAGES: 'messages',
  BOOKINGS: 'bookings',
  REMINDERS: 'reminders',
  OFFERS: 'offers'
} as const;
export type NotificationChannel = typeof NOTIFICATION_CHANNELS[keyof typeof NOTIFICATION_CHANNELS];

/**
 * Notification screen mapping — used to navigate when user taps a notification.
 * The `screen` value comes from the push payload `data.screen` (set in the edge function).
 */
export const NOTIFICATION_SCREENS = {
  Chat: 'Chat',
  Requests: 'Requests',
  Bookings: 'Bookings'
} as const;

/**
 * Configure notification channels for Android.
 * Each channel has its own importance, sound, and vibration pattern.
 * iOS uses the same categories but handles them via UNNotificationCategory.
 */
export async function configureNotificationChannels() {
  if (Platform.OS !== 'android') return;

  // Default channel — fallback for any notification without a specific channel
  await Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNELS.DEFAULT, {
    name: 'Warkin Notifications',
    description: 'General app notifications',
    importance: Notifications.AndroidImportance.DEFAULT,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: colors.brand.default,
    sound: 'default',
    enableVibrate: true,
    enableLights: true,
    showBadge: true
  });

  // Messages channel — high priority for chat
  await Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNELS.MESSAGES, {
    name: 'Chat Messages',
    description: 'New chat messages from customers/workers',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 100, 100, 100],
    lightColor: colors.brand.default,
    sound: 'default',
    enableVibrate: true,
    enableLights: true,
    showBadge: true
  });

  // Bookings channel — high priority for booking updates
  await Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNELS.BOOKINGS, {
    name: 'Booking Updates',
    description: 'Booking status changes (accepted, on the way, arrived, completed, cancelled)',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 200, 200, 200],
    lightColor: colors.brand.default,
    sound: 'default',
    enableVibrate: true,
    enableLights: true,
    showBadge: true
  });

  // Reminders channel — default priority for scheduled reminders
  await Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNELS.REMINDERS, {
    name: 'Scheduled Reminders',
    description: 'Upcoming booking reminders and movement reminders',
    importance: Notifications.AndroidImportance.DEFAULT,
    vibrationPattern: [0, 150, 150, 150],
    lightColor: colors.brand.default,
    sound: 'default',
    enableVibrate: true,
    enableLights: false,
    showBadge: true
  });

  // Offers channel — high priority for new job offers
  await Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNELS.OFFERS, {
    name: 'Job Offers',
    description: 'New job offers for workers',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 300, 300, 300],
    lightColor: colors.brand.default,
    sound: 'default',
    enableVibrate: true,
    enableLights: true,
    showBadge: true
  });
}

/**
 * Map push notification `data.screen` to the appropriate channel ID.
 * The edge function sends `screen` in the push payload data.
 */
export function getChannelForScreen(screen: string | undefined): NotificationChannel {
  switch (screen) {
    case 'Chat':
      return NOTIFICATION_CHANNELS.MESSAGES;
    case 'Requests':
      return NOTIFICATION_CHANNELS.OFFERS;
    case 'Bookings':
      return NOTIFICATION_CHANNELS.BOOKINGS;
    default:
      return NOTIFICATION_CHANNELS.DEFAULT;
  }
}

/**
 * Set the notification handler for foreground notifications.
 * This replaces the inline handler in the old notifications.js.
 */
export function setNotificationHandler() {
  Notifications.setNotificationHandler({
    handleNotification: async notification => {
      const screen = notification.request.content.data?.screen;
      const channelId = getChannelForScreen(screen);
      return {
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
        // Android: use the specific channel for this notification type
        shouldShowBanner: true,
        shouldShowList: true,
        // The channelId here ensures the notification uses the right channel
        // (only works if the channel was already created via configureNotificationChannels)
        channelId
      };
    }
  });
}

/**
 * Register for push notifications and save the token to the user's profile.
 * Called on app foreground and after login.
 */
export async function registerForPushNotifications(userId: string): Promise<string | null> {
  if (!Device.isDevice) {
    logSupabaseError({
      message: 'Not a physical device — push tokens not available'
    }, 'Push setup');
    return null;
  }
  try {
    const {
      status: existingStatus
    } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const {
        status
      } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') {
      logSupabaseError({
        message: `Permission not granted: ${finalStatus}`
      }, 'Push permission');
      return null;
    }

    // Configure channels before getting token (Android)
    await configureNotificationChannels();
    let token = null;
    // Retry up to 3 times — network may be slow on first app open
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const tokenData = await Notifications.getExpoPushTokenAsync({
          projectId: '31393b99-fb05-4953-8a83-e386cedee2c5'
        });
        token = tokenData.data;
        break; // success
      } catch (tokenErr: unknown) {
        const errMsg = tokenErr instanceof Error ? tokenErr.message : String(tokenErr);
        // NOISE FIX: this used to call logSupabaseError() (→ Sentry) on
        // EVERY attempt, including ones the retry loop then succeeded past
        // a moment later. That's expected transient network flakiness on
        // app open, not an error worth an Sentry event — it was producing
        // 100+ Sentry events from a single user in a week (REACT-NATIVE-H)
        // with zero actionability. Only the final "all 3 attempts failed"
        // case below is still reported to Sentry; intermediate attempts
        // just go to the console for local debugging.
        if (__DEV__) {
          console.warn(`[Push token fetch] Attempt ${attempt}/3 failed: ${errMsg}`);
        }
        if (attempt < 3) {
          await new Promise(r => setTimeout(r, 2000 * attempt)); // wait 2s, 4s
        }
      }
    }
    if (!token) {
      logSupabaseError({
        message: 'All 3 attempts failed — push token not obtained'
      }, 'Push token');
      return null;
    }
    if (userId && token) {
      const {
        error: tokenSaveError
      } = await supabase.from('profiles').update({
        push_token: token
      }).eq('id', userId);
      if (tokenSaveError) {
        logSupabaseError(tokenSaveError, 'Saving push token');
      }
    }
    return token;
  } catch (e: unknown) {
    const errMsg = e instanceof Error ? e.message : String(e);
    logSupabaseError({
      message: errMsg
    }, 'Push notification setup');
    return null;
  }
}

/**
 * Send a local notification (for testing or in-app triggers).
 */
export async function sendLocalNotification(title: string, body: string, data?: Record<string, string>, channelId: NotificationChannel = NOTIFICATION_CHANNELS.DEFAULT) {
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: 'default',
        data: data ?? {}
      },
      trigger: null
    });
  } catch (e: unknown) {
    const errMsg = e instanceof Error ? e.message : String(e);
    logSupabaseError({
      message: errMsg
    }, 'Local notification');
  }
}

/**
 * Background notification listener types.
 * These handle notifications when the app is in background or killed state.
 */
export type NotificationListener = (notification: Notifications.Notification) => void;
export type NotificationResponseListener = (response: Notifications.NotificationResponse) => void;

/**
 * Add a listener for notifications received while app is running (foreground or background).
 * Returns a subscription that can be removed with `.remove()`.
 */
export function addNotificationReceivedListener(listener: NotificationListener) {
  return Notifications.addNotificationReceivedListener(listener);
}

/**
 * Add a listener for user tapping on a notification (when app is background or killed).
 * Returns a subscription that can be removed with `.remove()`.
 */
export function addNotificationResponseReceivedListener(listener: NotificationResponseListener) {
  return Notifications.addNotificationResponseReceivedListener(listener);
}

/**
 * Get the initial notification that launched the app (if launched from a notification).
 * Returns null if the app was not launched from a notification.
 */
export async function getInitialNotification(): Promise<Notifications.NotificationResponse | null> {
  return Notifications.getLastNotificationResponseAsync();
}

/**
 * Navigate based on notification data.
 * This should be called from the notification response listener.
 * The actual navigation is handled by the app's navigation system.
 */
export function getScreenFromNotification(notification: Notifications.Notification): string | null {
  return notification.request.content.data?.screen ?? null;
}
export function getBookingIdFromNotification(notification: Notifications.Notification): string | null {
  return notification.request.content.data?.booking_id ?? null;
}