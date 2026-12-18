import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SCHOOL_DOMAIN } from './data/schoolData';
import { formatCleanErrorMessage } from './utils/errorUtils';
import { normalizeBasePath } from './utils/limRouteUtils';

const rawSupabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').toString().trim();
const rawSupabaseKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').toString().trim();

const isValidHttpUrl = (value: string): boolean => /^https?:\/\/[a-zA-Z0-9.-]+/i.test(value);

export const supabaseUrl = isValidHttpUrl(rawSupabaseUrl) ? rawSupabaseUrl.replace(/\/+$/, '') : '';
export const supabasePublishableKey = rawSupabaseKey;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export async function signInWithSupabaseGoogleOAuth(): Promise<void> {
  if (!supabase) {
    throw new Error(
      'Configurazione Supabase non trovata. Imposta VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY.'
    );
  }

  const basePath = normalizeBasePath(import.meta.env.BASE_URL);
  const redirectTo =
    basePath === '/' ? window.location.origin : `${window.location.origin}${basePath}`;

  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      queryParams: {
        hd: SCHOOL_DOMAIN,
        prompt: 'select_account',
      },
    },
  });

  if (error) {
    throw new Error(
      formatCleanErrorMessage(
        error,
        'Impossibile avviare l’accesso Google con Supabase.'
      )
    );
  }
}

export async function signOutSupabase(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new Error(
      formatCleanErrorMessage(error, 'Errore durante la disconnessione.')
    );
  }
}
