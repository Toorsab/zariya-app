import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { supabase } from './supabase';
import { logSupabaseError } from '../utils/errors';
import { colors } from '../theme/tokens';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export async function registerForPushNotifications(userId) {
  if (!Device.isDevice) {
    logSupabaseError({ message: 'Not a physical device — push tokens not available' }, 'Push setup');
    return null;
  }
  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') {
      logSupabaseError({ message: `Permission not granted: ${finalStatus}` }, 'Push permission');
      return null;
    }

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Zariya Notifications',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: colors.brand.default,
        sound: 'default',
      });
    }

    let token = null;
    // Retry up to 3 times — network may be slow on first app open
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const tokenData = await Notifications.getExpoPushTokenAsync({
          projectId: '31393b99-fb05-4953-8a83-e386cedee2c5',
        });
        token = tokenData.data;
        break; // success
      } catch (tokenErr) {
        logSupabaseError(
          { message: `Attempt ${attempt}/3: ${tokenErr?.message}` },
          'Push token fetch'
        );
        if (attempt < 3) {
          await new Promise(r => setTimeout(r, 2000 * attempt)); // wait 2s, 4s
        }
      }
    }

    if (!token) {
      logSupabaseError({ message: 'All 3 attempts failed — push token not obtained' }, 'Push token');
      return null;
    }

    if (userId && token) {
      const { error: tokenSaveError } = await supabase
        .from('profiles')
        .update({ push_token: token })
        .eq('id', userId);
      if (tokenSaveError) {
        logSupabaseError(tokenSaveError, 'Saving push token');
      }
    }
    return token;
  } catch (e) {
    logSupabaseError({ message: e?.message }, 'Push notification setup');
    return null;
  }
}

export async function sendLocalNotification(title, body) {
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title, body, sound: 'default' },
      trigger: null,
    });
  } catch (e) {
    logSupabaseError({ message: e?.message }, 'Local notification');
  }
}
