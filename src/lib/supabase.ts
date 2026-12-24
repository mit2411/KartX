import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env['VITE_SUPABASE_URL'] as string | undefined)?.trim();
const supabaseAnonKey = (import.meta.env['VITE_SUPABASE_ANON_KEY'] as string | undefined)?.trim();

// Active whenever VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY are configured (e.g. Netlify + Supabase).
// Returns null in local/Cloud SQL preview so the app seamlessly uses Express SSE streams.
export const supabase: SupabaseClient | null =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        realtime: { params: { eventsPerSecond: 10 } },
      })
    : null;
