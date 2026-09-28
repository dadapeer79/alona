import { supabase } from './supabase';

// Throttle checks to avoid aggressive pinging
let lastCheckTime = 0;
// Check if inactive for 5 minutes
const HEALTH_CHECK_INTERVAL_MS = 5 * 60 * 1000;

/**
 * Performs a lightweight, legitimate health check against the Supabase database.
 * This fetches actual required content (e.g., site announcement) so it serves
 * dual purpose: ensuring connection health and producing legitimate DB activity
 * to keep the project warm during normal user sessions.
 */
export async function checkSupabaseHealth(force = false) {
  const now = Date.now();
  
  // Do not perform unnecessary checks if checked recently
  if (!force && (now - lastCheckTime < HEALTH_CHECK_INTERVAL_MS)) {
    return { status: 'cached', message: 'Recently checked' };
  }

  try {
    // Perform a lightweight legitimate query using an existing production table
    const { data, error } = await supabase
      .from('site_content')
      .select('text_content')
      .eq('section_key', 'announcement_bar')
      .single();

    if (error) {
      console.warn('Supabase Health Check Error:', error.message);
      return { status: 'failed', error: error.message };
    }

    lastCheckTime = Date.now();
    return { status: 'connected', data };
  } catch (err) {
    console.warn('Supabase Health Check Exception:', err.message);
    return { status: 'failed', error: err.message };
  }
}
