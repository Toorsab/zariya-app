import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';

const supabaseUrl = 'https://bzsnijnvmxosytqzunxp.supabase.co';
const supabaseAnonKey = 'sb_publishable_YILJuUIiRdIhppgrCra5pA_D5Lpn9ZA';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    // Faster token refresh — don't wait 10s before giving up
    flowType: 'pkce',
  },
  global: {
    // 8s request timeout — default is unlimited which causes infinite hang
    fetch: (url, options = {}) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      return fetch(url, { ...options, signal: controller.signal })
        .finally(() => clearTimeout(timeout));
    },
  },
});
