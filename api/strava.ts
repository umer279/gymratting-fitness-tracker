/**
 * Strava integration, as one Vercel serverless function.
 *
 *   POST /api/strava?action=status      -> { connected, athleteName?, lastActivityAt? }
 *   POST /api/strava?action=connect     -> { url }  (Strava authorization page)
 *   GET  /api/strava?action=callback    <- Strava redirects here after the user authorizes
 *   POST /api/strava?action=sync        -> { connected, imported }
 *   POST /api/strava?action=disconnect  -> { connected: false }
 *
 * POST calls carry the user's Supabase session as "Authorization: Bearer <jwt>".
 * Strava tokens live in public.strava_connections, which has RLS on and no policies,
 * so only this function (service role) can read them.
 *
 * Env: STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET, SUPABASE_SERVICE_ROLE_KEY,
 *      VITE_SUPABASE_URL (or SUPABASE_URL).
 */
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { createHmac, timingSafeEqual } from 'node:crypto';

const STRAVA = 'https://www.strava.com';
const RUN_TYPES = new Set(['Run', 'TrailRun', 'VirtualRun']);

const env = (name: string) => {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env var ${name}`);
  return v;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

const admin = (): SupabaseClient =>
  createClient(process.env.SUPABASE_URL || env('VITE_SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

const userFrom = async (db: SupabaseClient, req: Request) => {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const { data, error } = await db.auth.getUser(token);
  return error ? null : data.user;
};

/* ---------- signed OAuth state: "<userId>.<expiry>.<hmac>" ---------- */

const sign = (payload: string) => createHmac('sha256', env('STRAVA_CLIENT_SECRET')).update(payload).digest('base64url');

const makeState = (userId: string) => {
  const payload = `${userId}.${Date.now() + 10 * 60 * 1000}`;
  return `${payload}.${sign(payload)}`;
};

const readState = (state: string | null) => {
  if (!state) return null;
  const parts = state.split('.');
  if (parts.length !== 3) return null;
  const [userId, exp, mac] = parts;
  const expected = Buffer.from(sign(`${userId}.${exp}`));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  if (Number(exp) < Date.now()) return null;
  return userId;
};

const callbackUrl = (req: Request) => `${new URL(req.url).origin}/api/strava?action=callback`;

/* ---------- Strava tokens ---------- */

type Connection = {
  user_id: string;
  athlete_id: number;
  athlete_name: string | null;
  access_token: string;
  refresh_token: string;
  expires_at: number;
  last_activity_at: string | null;
};

const tokenRequest = async (params: Record<string, string>) => {
  const res = await fetch(`${STRAVA}/oauth/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ client_id: env('STRAVA_CLIENT_ID'), client_secret: env('STRAVA_CLIENT_SECRET'), ...params }),
  });
  if (!res.ok) throw new Error(`Strava token request failed: ${res.status}`);
  return res.json() as Promise<{ access_token: string; refresh_token: string; expires_at: number; athlete?: { id: number; firstname?: string; lastname?: string } }>;
};

const freshToken = async (db: SupabaseClient, conn: Connection) => {
  if (conn.expires_at - 120 > Date.now() / 1000) return conn.access_token;
  const t = await tokenRequest({ grant_type: 'refresh_token', refresh_token: conn.refresh_token });
  await db.from('strava_connections')
    .update({ access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at })
    .eq('user_id', conn.user_id);
  return t.access_token;
};

/* ---------- sync ---------- */

type StravaActivity = {
  id: number;
  name: string;
  sport_type?: string;
  type?: string;
  start_date: string;
  moving_time: number;
  elapsed_time: number;
  distance: number; // metres
  total_elevation_gain?: number;
  average_heartrate?: number;
  max_heartrate?: number;
  average_cadence?: number; // one leg for runs: double it
  max_speed?: number;
};

type StravaActivityDetail = StravaActivity & {
  description?: string | null;
  private_note?: string | null;
  calories?: number;
  device_name?: string;
  start_date_local?: string;
  workout_type?: number | null; // runs: 0 default, 1 race, 2 long run, 3 workout
  elev_high?: number;
  elev_low?: number;
  average_temp?: number;
  average_watts?: number;
  suffer_score?: number | null;
  perceived_exertion?: number | null;
  trainer?: boolean;
  achievement_count?: number;
  pr_count?: number;
  gear?: { name?: string; distance?: number } | null; // distance in metres
  splits_metric?: {
    split: number; distance: number; moving_time: number; elapsed_time?: number; elevation_difference?: number;
    average_heartrate?: number; average_grade_adjusted_speed?: number; pace_zone?: number;
  }[];
  laps?: {
    lap_index: number; name?: string; distance: number; moving_time: number; elapsed_time?: number;
    total_elevation_gain?: number; average_heartrate?: number; max_heartrate?: number; average_cadence?: number;
    max_speed?: number; pace_zone?: number;
  }[];
  best_efforts?: { name: string; distance: number; elapsed_time: number; moving_time?: number; pr_rank?: number | null }[];
};

const round = (n: number | undefined, digits = 0) => (n == null ? undefined : Math.round(n * 10 ** digits) / 10 ** digits);

/** Stats from the activity list (always available). */
const summaryStats = (a: StravaActivity) => ({
  duration: a.moving_time,
  distance: Math.round(a.distance / 10) / 100, // km, 2 decimals
  elapsedTime: a.elapsed_time,
  elevationGain: round(a.total_elevation_gain, 1),
  avgHeartRate: round(a.average_heartrate),
  maxHeartRate: round(a.max_heartrate),
  avgCadence: a.average_cadence ? Math.round(a.average_cadence * 2) : undefined,
  maxSpeed: round(a.max_speed, 2),
});

const WORKOUT_TYPES: Record<number, 'race' | 'long' | 'workout'> = { 1: 'race', 2: 'long', 3: 'workout' };
/** Bump when detailStats reads more fields: runs read by an older version are read again. */
const DETAIL_VERSION = 2;

/**
 * Right after an upload (Nike Run Club, Garmin...) Strava can still be processing the
 * activity and answer without splits. Such a run is not marked as read, so the next sync
 * reads it again; after a day we accept what there is (runs without GPS never get splits).
 */
const isComplete = (a: StravaActivityDetail) =>
  (a.splits_metric?.length ?? 0) > 0 || !a.distance || Date.now() - new Date(a.start_date).getTime() > 86400000;

/** Everything the single-activity endpoint has: calories, splits, laps, best efforts, effort, shoes... */
const detailStats = (a: StravaActivityDetail) => ({
  ...summaryStats(a),
  calories: round(a.calories),
  device: a.device_name || undefined,
  sportType: a.sport_type || a.type || undefined,
  workoutType: a.workout_type ? WORKOUT_TYPES[a.workout_type] : undefined,
  startLocal: a.start_date_local ? a.start_date_local.replace(/Z$/, '') : undefined,
  elevHigh: round(a.elev_high, 1),
  elevLow: round(a.elev_low, 1),
  avgTemp: round(a.average_temp),
  avgWatts: round(a.average_watts),
  sufferScore: round(a.suffer_score ?? undefined),
  perceivedExertion: a.perceived_exertion ?? undefined,
  gear: a.gear?.name || undefined,
  gearDistance: a.gear?.distance ? Math.round(a.gear.distance / 1000) : undefined,
  treadmill: a.trainer || undefined,
  privateNote: a.private_note?.trim() || undefined,
  achievementCount: a.achievement_count || undefined,
  prCount: a.pr_count || undefined,
  splits: (a.splits_metric || []).map(x => ({
    km: x.split,
    distance: Math.round(x.distance),
    movingTime: x.moving_time,
    elapsedTime: x.elapsed_time,
    elevationDiff: round(x.elevation_difference, 1),
    avgHeartRate: round(x.average_heartrate),
    gapPace: x.average_grade_adjusted_speed ? Math.round(1000 / x.average_grade_adjusted_speed) : undefined,
    paceZone: x.pace_zone || undefined,
  })),
  laps: (a.laps || []).map(l => ({
    index: l.lap_index,
    name: l.name || undefined,
    distance: Math.round(l.distance),
    movingTime: l.moving_time,
    elapsedTime: l.elapsed_time,
    elevationGain: round(l.total_elevation_gain, 1),
    avgHeartRate: round(l.average_heartrate),
    maxHeartRate: round(l.max_heartrate),
    avgCadence: l.average_cadence ? Math.round(l.average_cadence * 2) : undefined,
    maxSpeed: round(l.max_speed, 2),
    paceZone: l.pace_zone || undefined,
  })),
  bestEfforts: (a.best_efforts || []).map(e => ({
    name: e.name, distance: Math.round(e.distance), time: e.elapsed_time, prRank: e.pr_rank || undefined,
  })),
  detailed: isComplete(a),
  detailVersion: isComplete(a) ? DETAIL_VERSION : undefined,
});

const DETAILS_PER_SYNC = 25; // Strava allows 100 requests / 15 min; the rest is read at the next sync.

/** Reads the full activity for imported runs that only have summary stats, and stores the extra data. */
const enrich = async (db: SupabaseClient, userId: string, token: string) => {
  const { data } = await db.from('history').select('id,strava_activity_id,exercises')
    .eq('user_id', userId).not('strava_activity_id', 'is', null).order('date', { ascending: false });
  const todo = (data || [])
    .filter(r => (r.exercises?.[0]?.cardioPerformance?.detailVersion || 0) < DETAIL_VERSION)
    .slice(0, DETAILS_PER_SYNC);
  let enriched = 0;
  for (const row of todo) {
    const res = await fetch(`${STRAVA}/api/v3/activities/${row.strava_activity_id}`, { headers: { authorization: `Bearer ${token}` } });
    if (res.status === 429) break; // rate limited: try again next time
    if (!res.ok) continue;
    const a = (await res.json()) as StravaActivityDetail;
    const [first, ...rest] = row.exercises;
    // Keep notes the user already wrote or edited in the app; otherwise take the Strava description.
    const notes = first.notes?.trim() || a.description?.trim() || undefined;
    const exercises = [{ ...first, notes, cardioPerformance: detailStats(a) }, ...rest];
    const { error } = await db.from('history').update({ exercises }).eq('id', row.id);
    if (!error) enriched++;
  }
  return enriched;
};

/** The user's running exercise: an existing cardio exercise called Corsa/Running/Run, or a new "Corsa". */
const runExerciseId = async (db: SupabaseClient, userId: string) => {
  const { data } = await db.from('exercises').select('id,name,exerciseType').eq('user_id', userId);
  const match = (data || []).find(e =>
    e.exerciseType === 'Cardio' && ['corsa', 'running', 'run'].includes(String(e.name).trim().toLowerCase()));
  if (match) return match.id as string;
  const { data: created, error } = await db.from('exercises')
    .insert({ user_id: userId, name: 'Corsa', category: 'Cardio', exerciseType: 'Cardio' })
    .select('id').single();
  if (error) throw error;
  return created.id as string;
};

const sync = async (db: SupabaseClient, userId: string) => {
  const { data: conn } = await db.from('strava_connections').select('*').eq('user_id', userId).maybeSingle<Connection>();
  if (!conn) return { connected: false, imported: 0 };

  const token = await freshToken(db, conn);
  // Re-read a day before the last imported run, so nothing at the edge is missed; duplicates are ignored below.
  const after = conn.last_activity_at ? Math.floor(new Date(conn.last_activity_at).getTime() / 1000) - 86400 : 0;

  const runs: StravaActivity[] = [];
  for (let page = 1; page <= 10; page++) {
    const res = await fetch(`${STRAVA}/api/v3/athlete/activities?after=${after}&per_page=200&page=${page}`, {
      headers: { authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error(`Strava activities request failed: ${res.status}`);
    const batch = (await res.json()) as StravaActivity[];
    runs.push(...batch.filter(a => RUN_TYPES.has(a.sport_type || a.type || '')));
    if (batch.length < 200) break;
  }
  let imported = 0;
  if (runs.length > 0) {
    const exerciseId = await runExerciseId(db, userId);
    const rows = runs.map(a => ({
      user_id: userId,
      planName: a.name || 'Corsa',
      planId: null,
      date: a.start_date,
      duration: a.elapsed_time || a.moving_time,
      strava_activity_id: a.id,
      exercises: [{ exerciseId, cardioPerformance: summaryStats(a) }],
    }));

    const { data: inserted, error } = await db.from('history')
      .upsert(rows, { onConflict: 'user_id,strava_activity_id', ignoreDuplicates: true })
      .select('id');
    if (error) throw error;
    imported = inserted?.length || 0;

    const latest = runs.reduce((m, a) => (a.start_date > m ? a.start_date : m), conn.last_activity_at || '');
    await db.from('strava_connections').update({ last_activity_at: latest }).eq('user_id', userId);
  }

  const enriched = await enrich(db, userId, token);
  return { connected: true, imported, enriched };
};

/* ---------- handlers ---------- */

export async function GET(req: Request) {
  const url = new URL(req.url);
  if (url.searchParams.get('action') !== 'callback') return json({ error: 'Not found' }, 404);

  const back = (result: string) => Response.redirect(`${url.origin}/?strava=${result}`, 302);
  const userId = readState(url.searchParams.get('state'));
  const code = url.searchParams.get('code');
  if (url.searchParams.get('error') || !code) return back('denied');
  if (!userId) return back('error');
  if (!(url.searchParams.get('scope') || '').includes('activity:read')) return back('scope');

  try {
    const t = await tokenRequest({ grant_type: 'authorization_code', code });
    const db = admin();
    const { error } = await db.from('strava_connections').upsert({
      user_id: userId,
      athlete_id: t.athlete?.id,
      athlete_name: [t.athlete?.firstname, t.athlete?.lastname].filter(Boolean).join(' ') || null,
      access_token: t.access_token,
      refresh_token: t.refresh_token,
      expires_at: t.expires_at,
    });
    if (error) throw error;
    return back('connected');
  } catch (e) {
    console.error(e);
    return back('error');
  }
}

export async function POST(req: Request) {
  const action = new URL(req.url).searchParams.get('action');
  try {
    const db = admin();
    const user = await userFrom(db, req);
    if (!user) return json({ error: 'Unauthorized' }, 401);

    switch (action) {
      case 'status': {
        const { data } = await db.from('strava_connections')
          .select('athlete_name,last_activity_at').eq('user_id', user.id).maybeSingle();
        return json(data
          ? { connected: true, athleteName: data.athlete_name, lastActivityAt: data.last_activity_at }
          : { connected: false });
      }
      case 'connect': {
        const params = new URLSearchParams({
          client_id: env('STRAVA_CLIENT_ID'),
          redirect_uri: callbackUrl(req),
          response_type: 'code',
          approval_prompt: 'auto',
          scope: 'activity:read_all',
          state: makeState(user.id),
        });
        return json({ url: `${STRAVA}/oauth/authorize?${params}` });
      }
      case 'sync':
        return json(await sync(db, user.id));
      case 'disconnect': {
        const { data: conn } = await db.from('strava_connections').select('*').eq('user_id', user.id).maybeSingle<Connection>();
        if (conn) {
          try {
            const token = await freshToken(db, conn);
            await fetch(`${STRAVA}/oauth/deauthorize`, { method: 'POST', headers: { authorization: `Bearer ${token}` } });
          } catch (e) {
            console.error('Strava deauthorize failed', e);
          }
          await db.from('strava_connections').delete().eq('user_id', user.id);
        }
        return json({ connected: false });
      }
      default:
        return json({ error: 'Unknown action' }, 400);
    }
  } catch (e) {
    console.error(e);
    return json({ error: e instanceof Error ? e.message : 'Server error' }, 500);
  }
}
