import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const rawUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || '';
const rawKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';

const supabaseUrl = rawUrl.replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '') || 'https://gbvgtnjzoyazabexrxuc.supabase.co';
const supabaseAnonKey = rawKey || 'sb_publishable_wiV32ExGgwbzD80mp8lrtw_wy-w1Zbe';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: {
        // Safari can leave fetch requests pending for a long time after a
        // mobile connection changes. Bound each request so save buttons can
        // recover and show an actionable error instead of spinning forever.
        fetch: (input, init = {}) => {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 20000);
            const signal = init.signal;
            const abortFromCaller = () => controller.abort();
            if (signal?.aborted) controller.abort();
            else signal?.addEventListener('abort', abortFromCaller, { once: true });
            return fetch(input, { ...init, signal: controller.signal }).finally(() => {
                clearTimeout(timeout);
                signal?.removeEventListener('abort', abortFromCaller);
            });
        },
    },
    auth: {
        storage: AsyncStorage,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: Platform.OS === 'web',
    },
});
