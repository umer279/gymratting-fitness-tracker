import { supabase } from './supabaseClient';

export type StravaStatus = { connected: boolean; athleteName?: string | null; lastActivityAt?: string | null };

/** Calls the /api/strava serverless function with the current Supabase session. */
export const stravaCall = async <T = any>(action: 'status' | 'connect' | 'sync' | 'disconnect'): Promise<T> => {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Not signed in');
  const res = await fetch(`/api/strava?action=${action}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}` },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
  return body as T;
};

/** Sends the browser to Strava's authorization page. */
export const startStravaConnect = async () => {
  const { url } = await stravaCall<{ url: string }>('connect');
  window.location.href = url;
};
