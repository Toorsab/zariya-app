import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { supabase } from './supabase';
import { logSupabaseError } from '../utils/errors';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export async function registerForPushNotifications(userId) {
  if (!Device.isDevice) return null;
  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') return null;

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Zariya Notifications',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#F5A623',
        sound: 'default',
      });
    }

    let token = null;
    try {
      const tokenData = await Notifications.getExpoPushTokenAsync({
        projectId: '31393b99-fb05-4953-8a83-e386cedee2c5',
      });
      token = tokenData.data;
    } catch (tokenErr) {
      logSupabaseError({ message: tokenErr?.message }, 'Push token fetch (normal in emulator)');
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
