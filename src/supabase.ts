import { createClient } from '@supabase/supabase-js';

/** Used only for auth: sign-in, session tokens, password changes. Data goes through /api. */
export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);
