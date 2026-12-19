-- Read-only summary for the Claude Home Screen widget.
-- Not callable through the public API (anon / authenticated): only the
-- database owner (e.g. the Supabase connector) can run it.
--
-- PR = best working set per exercise: heaviest weight, then most reps
-- at that weight (bodyweight exercises: most reps). Warm-up sets are ignored.
-- Exercises are grouped by name, because the same exercise can exist
-- under several ids.

create or replace function public.widget_summary(
  p_user uuid,
  p_tz text default 'Europe/Zurich'
)
returns jsonb
language sql
stable
set search_path = public
as $$
with
bounds as (
  select
    date_trunc('week', now() at time zone p_tz)::date as week_start,
    (now() at time zone p_tz)::date as today
),
sessions as (
  select
    h.id,
    (h.date at time zone p_tz) as local_ts,
    (h.date at time zone p_tz)::date as day,
    h."planName" as name,
    h.duration,
    h.exercises,
    exists (
      select 1 from jsonb_array_elements(h.exercises) e
      where e ? 'cardioPerformance'
    ) and not exists (
      select 1 from jsonb_array_elements(h.exercises) e
      where jsonb_array_length(coalesce(e->'sets', '[]'::jsonb)) > 0
    ) as is_run
  from history h
  where h.user_id = p_user
),
run_km as (
  select s.id, sum(coalesce((e->'cardioPerformance'->>'distance')::numeric, 0)) as km
  from sessions s, jsonb_array_elements(s.exercises) e
  where e ? 'cardioPerformance'
  group by s.id
),
week as (
  select s.*, coalesce(r.km, 0) as km
  from sessions s
  left join run_km r on r.id = s.id, bounds b
  where s.day >= b.week_start
),
-- every working set, with its exercise name
sets as (
  select
    s.id as session_id, s.local_ts, s.day,
    lower(trim(x.name)) as key, x.name, x.category,
    coalesce((st->>'weight')::numeric, 0) as weight,
    coalesce((st->>'reps')::int, 0) as reps,
    ord.n
  from sessions s
  cross join lateral jsonb_array_elements(s.exercises) e
  join exercises x on x.id = (e->>'exerciseId')::uuid
  cross join lateral jsonb_array_elements(coalesce(e->'sets', '[]'::jsonb)) with ordinality as ord(st, n)
  where coalesce((st->>'isWarmup')::boolean, false) = false
    and coalesce((st->>'reps')::int, 0) > 0
),
-- best set of each exercise in each session
session_best as (
  select distinct on (session_id, key)
    session_id, local_ts, day, key, name, weight, reps
  from sets
  order by session_id, key, weight desc, reps desc, n
),
-- a session's best is a PR when it beats every earlier session
prs as (
  select r.*,
    (select sb2.weight || '×' || sb2.reps
       from session_best sb2
      where sb2.key = r.key and sb2.local_ts < r.local_ts
      order by sb2.weight desc, sb2.reps desc limit 1) as previous_best
  from session_best r
  where not exists (
    select 1 from session_best o
    where o.key = r.key and o.local_ts < r.local_ts
      and (o.weight > r.weight or (o.weight = r.weight and o.reps >= r.reps))
  )
  and exists (select 1 from session_best o where o.key = r.key and o.local_ts < r.local_ts)
),
weeks as (
  select g::date as week_start
  from bounds b, generate_series(b.week_start - interval '7 weeks', b.week_start, interval '1 week') g
)
select jsonb_build_object(
  'generated_at', now(),
  'timezone', p_tz,
  'week_start', (select week_start from bounds),
  'today', (select today from bounds),

  -- Mon..Sun of the current week
  'week_days', (
    select jsonb_agg(jsonb_build_object(
      'date', d::date,
      'weekday', extract(isodow from d)::int,
      'gym', exists (select 1 from week w where w.day = d::date and not w.is_run),
      'run', exists (select 1 from week w where w.day = d::date and w.is_run)
    ) order by d)
    from bounds b, generate_series(b.week_start, b.week_start + 6, interval '1 day') d
  ),

  'week_sessions', coalesce((
    select jsonb_agg(jsonb_build_object(
      'date', w.day,
      'weekday', extract(isodow from w.day)::int,
      'name', w.name,
      'type', case when w.is_run then 'run' else 'gym' end,
      'duration_min', round(w.duration / 60.0),
      'km', case when w.is_run then round(w.km, 2) end
    ) order by w.local_ts)
    from week w
  ), '[]'::jsonb),

  'week_totals', (
    select jsonb_build_object(
      'sessions', count(*),
      'gym', count(*) filter (where not is_run),
      'runs', count(*) filter (where is_run),
      'duration_min', coalesce(round(sum(duration) / 60.0), 0),
      'run_km', coalesce(round(sum(km), 2), 0)
    ) from week
  ),

  'last_week_run_km', (
    select coalesce(round(sum(r.km), 2), 0)
    from sessions s join run_km r on r.id = s.id, bounds b
    where s.day >= b.week_start - 7 and s.day < b.week_start
  ),

  -- working sets per muscle group this week
  'week_sets_by_muscle', coalesce((
    select jsonb_object_agg(category, n) from (
      select st.category, count(*) as n
      from sets st, bounds b
      where st.day >= b.week_start
      group by st.category
    ) t
  ), '{}'::jsonb),

  -- last 3 PRs (best set beating every earlier session of that exercise)
  'recent_prs', coalesce((
    select jsonb_agg(p) from (
      select jsonb_build_object(
        'date', day,
        'exercise', name,
        'weight', weight,
        'reps', reps,
        'previous_best', previous_best
      ) as p
      from prs order by local_ts desc limit 3
    ) t
  ), '[]'::jsonb),

  -- last 8 weeks, oldest first
  'weeks', (
    select jsonb_agg(jsonb_build_object(
      'week_start', wk.week_start,
      'gym', (select count(*) from sessions s where s.day >= wk.week_start and s.day < wk.week_start + 7 and not s.is_run),
      'runs', (select count(*) from sessions s where s.day >= wk.week_start and s.day < wk.week_start + 7 and s.is_run),
      'run_km', (select coalesce(round(sum(r.km), 1), 0) from sessions s join run_km r on r.id = s.id
                  where s.day >= wk.week_start and s.day < wk.week_start + 7)
    ) order by wk.week_start)
    from weeks wk
  )
);
$$;

revoke all on function public.widget_summary(uuid, text) from public, anon, authenticated;
