import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, ChevronRight, Flame, Info, Lock, Minus, Sparkles, TrendingDown, TrendingUp, Trophy, Zap } from 'lucide-react';
import { useFitness } from '../context/FitnessContext';
import { useLanguage } from '../context/LanguageContext';
import { ExerciseCategory } from '../types';
import { Button, Card, Chip, EmptyState, ScreenHeader, SectionTitle, Sheet, cx } from './ui';
import { formatDate, formatWorkoutDuration } from '../lib/format';
import { Analytics, ExerciseProgress, Period, Trend, computeAnalytics, formatNumber, formatPace } from '../lib/analytics';

interface AnalyticsScreenProps {
  onOpenAiAssistant: (prompt: string) => void;
}

const trendStyle: Record<Trend, { icon: React.ElementType; className: string }> = {
  up: { icon: TrendingUp, className: 'text-accent' },
  flat: { icon: Minus, className: 'text-muted' },
  down: { icon: TrendingDown, className: 'text-danger' },
};

const signed = (n: number, language: string) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${formatNumber(Math.abs(n), language)}`;

/* ---------- Small charts ---------- */

const useWidth = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
};

const Sparkline: React.FC<{ values: number[]; trend: Trend | null }> = ({ values, trend }) => {
  if (values.length < 2) return <div className="h-6 w-16" />;
  const w = 64, h = 24, pad = 3;
  const min = Math.min(...values), max = Math.max(...values);
  const range = max - min || 1;
  const pts = values.map((v, i) => [pad + (i / (values.length - 1)) * (w - 2 * pad), h - pad - ((v - min) / range) * (h - 2 * pad)]);
  const [lx, ly] = pts[pts.length - 1];
  const color = trend === 'down' ? 'stroke-danger' : trend === 'up' ? 'stroke-accent' : 'stroke-muted';
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="shrink-0" aria-hidden>
      <polyline points={pts.map(p => p.join(',')).join(' ')} fill="none" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" className={color} />
      <circle cx={lx} cy={ly} r={2.5} className={cx(color.replace('stroke', 'fill'))} />
    </svg>
  );
};

/** Line chart of one exercise over time. Tap or drag to read a point. */
const TrendChart: React.FC<{ points: { date: string; value: number; label: string }[]; unit: string; language: string }> = ({ points, unit, language }) => {
  const [ref, width] = useWidth();
  const [active, setActive] = useState(points.length - 1);
  useEffect(() => setActive(points.length - 1), [points.length]);

  const h = 200, padL = 40, padR = 14, padT = 44, padB = 26;
  const values = points.map(p => p.value);
  const rawMin = Math.min(...values), rawMax = Math.max(...values);
  const span = Math.max(rawMax - rawMin, rawMax * 0.05, 1);
  const lo = Math.max(0, rawMin - span * 0.25), hi = rawMax + span * 0.25;
  const x = (i: number) => padL + (points.length === 1 ? (width - padL - padR) / 2 : (i / (points.length - 1)) * (width - padL - padR));
  const y = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * (h - padT - padB);
  const ticks = [lo + (hi - lo) * 0.1, (lo + hi) / 2, hi - (hi - lo) * 0.1];

  const pick = (clientX: number, el: SVGSVGElement) => {
    const left = el.getBoundingClientRect().left;
    let best = 0;
    points.forEach((_, i) => { if (Math.abs(x(i) - (clientX - left)) < Math.abs(x(best) - (clientX - left))) best = i; });
    setActive(best);
  };

  const p = points[active];
  const tipX = width ? Math.min(Math.max(x(active), padL + 56), width - 60) : 0;

  return (
    <div ref={ref} className="relative select-none">
      {width > 0 && (
        <svg
          width={width} height={h}
          className="block touch-pan-y"
          onPointerDown={e => pick(e.clientX, e.currentTarget)}
          onPointerMove={e => { if (e.buttons || e.pointerType === 'mouse') pick(e.clientX, e.currentTarget); }}
          role="img"
          aria-label={points.map(pt => `${formatDate(pt.date, language)}: ${pt.label}`).join(', ')}
        >
          {ticks.map(tv => (
            <g key={tv}>
              <line x1={padL} x2={width - padR} y1={y(tv)} y2={y(tv)} className="stroke-line" strokeWidth={1} strokeDasharray="2 4" />
              <text x={padL - 8} y={y(tv) + 4} textAnchor="end" className="fill-faint text-[11px] tabular">{Math.round(tv)}</text>
            </g>
          ))}
          <polyline
            points={points.map((pt, i) => `${x(i)},${y(pt.value)}`).join(' ')}
            fill="none" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" className="stroke-accent"
          />
          {points.length <= 24 && points.map((pt, i) => (
            <circle key={i} cx={x(i)} cy={y(pt.value)} r={3} className="fill-surface stroke-accent" strokeWidth={2} />
          ))}
          <line x1={x(active)} x2={x(active)} y1={padT - 4} y2={h - padB} className="stroke-muted/50" strokeWidth={1} />
          <circle cx={x(active)} cy={y(p.value)} r={6} className="fill-accent stroke-surface" strokeWidth={2} />
          <text x={padL} y={h - 6} className="fill-faint text-[11px]">{formatDate(points[0].date, language)}</text>
          {points.length > 1 && <text x={width - padR} y={h - 6} textAnchor="end" className="fill-faint text-[11px]">{formatDate(points[points.length - 1].date, language)}</text>}
        </svg>
      )}
      {width > 0 && (
        <div className="pointer-events-none absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-lg border border-line bg-raised px-2.5 py-1 text-center shadow-lg" style={{ left: tipX }}>
          <p className="text-sm font-semibold tabular">{formatNumber(p.value, language)} {unit}</p>
          <p className="text-[11px] text-muted">{formatDate(p.date, language)} · {p.label}</p>
        </div>
      )}
    </div>
  );
};

/* ---------- Exercise detail ---------- */

const ExerciseDetailSheet: React.FC<{ item: ExerciseProgress; onClose: () => void }> = ({ item, onClose }) => {
  const { t, language } = useLanguage();
  const unit = item.mode === 'e1rm' ? 'kg' : t('an_reps_unit');
  const setLabel = (s: { weight: number; reps: number }) => (item.mode === 'e1rm' ? `${formatNumber(s.weight, language, 2)} kg × ${s.reps}` : `${s.reps} ${t('an_reps_unit')}`);
  const points = item.sessions.map(s => ({ date: s.date, value: s.value, label: setLabel(s) }));
  const T = item.trend ? trendStyle[item.trend] : null;

  return (
    <Sheet title={item.exercise.name} onClose={onClose} size="lg">
      <div className="space-y-5">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-xs text-muted">{item.mode === 'e1rm' ? t('e1rm_label') : t('an_max_reps')}</p>
            <p className="font-display text-5xl font-bold leading-none tabular">
              {formatNumber(item.current, language)}<span className="ml-1 font-sans text-sm font-semibold text-muted">{unit}</span>
            </p>
          </div>
          {T && item.changePct != null && (
            <p className={cx('flex items-center gap-1 text-sm font-semibold', T.className)}>
              <T.icon className="h-4 w-4" /> {signed(item.changePct, language)}% <span className="font-normal text-muted">{t('an_in_period')}</span>
            </p>
          )}
        </div>

        <Card className="p-3">
          <TrendChart points={points} unit={unit} language={language} />
        </Card>

        <div className="grid grid-cols-3 gap-2">
          {[
            { label: t('an_detail_best'), value: `${formatNumber(item.best, language)} ${unit}`, sub: formatDate(item.bestSession.date, language) },
            { label: t('an_best_set'), value: setLabel(item.bestSession), sub: '' },
            { label: t('an_detail_sessions'), value: String(item.totalSessions), sub: '' },
          ].map(s => (
            <Card key={s.label} className="px-3 py-3">
              <p className="text-[11px] text-muted">{s.label}</p>
              <p className="mt-1 text-sm font-semibold tabular">{s.value}</p>
              {s.sub && <p className="text-[11px] text-faint">{s.sub}</p>}
            </Card>
          ))}
        </div>

        {item.sessionsSinceBest >= 3 && (
          <Card className="flex gap-3 border-warmup/30 bg-warmup/10 p-3.5 text-sm">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-warmup" />
            <p>{t('an_stall_tip', { n: item.sessionsSinceBest })}</p>
          </Card>
        )}

        <section>
          <SectionTitle>{t('an_detail_history')}</SectionTitle>
          <Card className="divide-y divide-line/60">
            {[...item.sessions].reverse().slice(0, 8).map(s => (
              <div key={s.date} className="flex items-center justify-between px-4 py-3 text-sm">
                <span className="text-muted">{formatDate(s.date, language, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                <span className="tabular">{setLabel(s)}{item.mode === 'e1rm' && <span className="ml-2 text-faint">≈ {formatNumber(s.value, language, 0)}</span>}</span>
              </div>
            ))}
          </Card>
        </section>
      </div>
    </Sheet>
  );
};

/* ---------- Screen ---------- */

const AnalyticsScreen: React.FC<AnalyticsScreenProps> = ({ onOpenAiAssistant }) => {
  const { state } = useFitness();
  const { t, tCategory, language } = useLanguage();
  const [period, setPeriod] = useState<Period>('3m');
  const [detail, setDetail] = useState<ExerciseProgress | null>(null);
  const [showAllProgress, setShowAllProgress] = useState(false);
  const isAiEnabled = (import.meta as any).env.VITE_GEMINI_API_KEY;

  const a: Analytics = useMemo(() => computeAnalytics(state.history, state.exercises, period), [state.history, state.exercises, period]);

  const periods: { key: Period; label: string }[] = [
    { key: '4w', label: t('period_4w') },
    { key: '3m', label: t('period_3m') },
    { key: '12m', label: t('period_12m') },
    { key: 'all', label: t('period_all') },
  ];

  const handleAiAnalysis = () => {
    const muscle = Object.fromEntries(a.muscleSets.map(m => [tCategory(m.category), m.perWeek]));
    const prSummary = a.progress.slice(0, 6).map(p => `${p.exercise.name}: ${formatNumber(p.current, 'en')} ${p.mode === 'e1rm' ? 'kg e1RM' : 'reps'}${p.changePct != null ? ` (${p.changePct > 0 ? '+' : ''}${p.changePct.toFixed(1)}%)` : ''}`).join(', ') || 'N/A';
    onOpenAiAssistant(t('ai_analysis_prompt_v3', {
      timePeriod: periods.find(p => p.key === period)!.label,
      totalWorkouts: a.workouts,
      totalSets: a.workingSets,
      categorySetsDistribution: JSON.stringify(muscle),
      personalRecords: prSummary,
    }));
  };

  const renderAi = () => {
    if (!isAiEnabled) return null;
    if (state.profile?.is_pro) return <Button size="lg" block onClick={handleAiAnalysis}><Sparkles className="h-5 w-5" /> {t('get_ai_analysis_button')}</Button>;
    return (
      <Card className="flex items-start gap-3 p-4">
        <Lock className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
        <div><p className="font-semibold">{t('premium_feature_title')}</p><p className="text-sm text-muted">{t('premium_feature_description')}</p></div>
      </Card>
    );
  };

  const maxBucket = Math.max(1, ...a.buckets.map(b => b.count));
  const volumeMax = Math.max(24, ...a.muscleSets.map(m => m.perWeek));
  const progressShown = showAllProgress ? a.progress : a.progress.slice(0, 6);
  const workoutDelta = a.previousWorkouts != null ? a.workouts - a.previousWorkouts : null;

  return (
    <div className="mx-auto max-w-3xl">
      <ScreenHeader title={t('analytics_title')} />
      <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-1">
        {periods.map(p => <Chip key={p.key} active={period === p.key} onClick={() => setPeriod(p.key)}>{p.label}</Chip>)}
      </div>

      <div className="mt-5 space-y-7 px-4">
        {a.workouts === 0 ? (
          <EmptyState icon={BarChart3} title={t('no_analytics_title')} text={t('no_analytics_data')} />
        ) : (
          <>
            {/* Summary */}
            <div className="grid grid-cols-3 gap-2">
              <Card className="px-3 py-4">
                <p className="font-display text-4xl font-bold leading-none tabular">{a.workouts}</p>
                <p className="mt-2 text-xs leading-tight text-muted">{t('total_workouts_label')}</p>
                {workoutDelta != null && (
                  <p className={cx('mt-1 text-[11px] font-semibold tabular', workoutDelta > 0 ? 'text-accent' : workoutDelta < 0 ? 'text-danger' : 'text-faint')}>
                    {t('an_vs_prev', { delta: signed(workoutDelta, language) })}
                  </p>
                )}
              </Card>
              <Card className="px-3 py-4">
                <p className="font-display text-4xl font-bold leading-none tabular">{formatNumber(a.perWeek, language)}</p>
                <p className="mt-2 text-xs leading-tight text-muted">{t('an_per_week_label')}</p>
              </Card>
              <Card className="px-3 py-4">
                <p className="font-display text-4xl font-bold leading-none tabular">{Math.round(a.avgDuration / 60)}<span className="ml-1 font-sans text-xs font-semibold text-muted">min</span></p>
                <p className="mt-2 text-xs leading-tight text-muted">{t('an_avg_duration')}</p>
              </Card>
            </div>

            {renderAi()}

            {/* Progress per exercise */}
            {a.progress.length > 0 && (
              <section>
                <SectionTitle>{t('an_progress_title')}</SectionTitle>
                <Card className="divide-y divide-line/60">
                  {progressShown.map(p => {
                    const T = p.trend ? trendStyle[p.trend] : null;
                    const stalled = p.sessionsSinceBest >= 3;
                    return (
                      <button key={p.exercise.id} type="button" onClick={() => setDetail(p)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors active:bg-raised">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold">{p.exercise.name}</p>
                          <p className="mt-0.5 flex items-center gap-1.5 text-xs">
                            {T && p.changePct != null ? (
                              <span className={cx('flex items-center gap-1 font-semibold', T.className)}><T.icon className="h-3.5 w-3.5" />{signed(p.changePct, language)}%</span>
                            ) : <span className="text-faint">{t('an_need_more')}</span>}
                            {stalled && <span className="rounded-full bg-warmup/15 px-1.5 py-0.5 text-[10px] font-semibold text-warmup">{t('an_stalled', { n: p.sessionsSinceBest })}</span>}
                          </p>
                        </div>
                        <Sparkline values={p.sessions.map(s => s.value)} trend={p.trend} />
                        <p className="w-16 shrink-0 text-right font-display text-2xl font-bold tabular">
                          {formatNumber(p.current, language, 0)}<span className="ml-0.5 font-sans text-[11px] font-semibold text-muted">{p.mode === 'e1rm' ? 'kg' : t('an_reps_unit')}</span>
                        </p>
                        <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
                      </button>
                    );
                  })}
                </Card>
                {a.progress.length > 6 && (
                  <Button variant="ghost" size="sm" className="mt-2" onClick={() => setShowAllProgress(v => !v)}>
                    {showAllProgress ? t('an_show_less') : t('an_show_all', { n: a.progress.length })}
                  </Button>
                )}
                <p className="mt-2 text-xs leading-relaxed text-faint">{t('an_progress_hint')}</p>
              </section>
            )}

            {/* Recent PRs */}
            <section>
              <SectionTitle>{t('an_prs_title')}</SectionTitle>
              {a.prs.length > 0 ? (
                <Card className="divide-y divide-line/60">
                  {a.prs.map(pr => (
                    <div key={pr.exercise.id + pr.date} className="flex items-center gap-3 px-4 py-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent"><Trophy className="h-4 w-4" /></span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{pr.exercise.name}</p>
                        <p className="text-xs text-muted">
                          {pr.mode === 'e1rm' ? `${formatNumber(pr.weight, language, 2)} kg × ${pr.reps}` : `${pr.reps} ${t('an_reps_unit')}`} · {formatDate(pr.date, language)}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-display text-2xl font-bold tabular">{formatNumber(pr.value, language, 0)}<span className="ml-0.5 font-sans text-[11px] font-semibold text-muted">{pr.mode === 'e1rm' ? 'kg' : t('an_reps_unit')}</span></p>
                        <p className="text-[11px] font-semibold text-accent tabular">+{formatNumber(pr.value - pr.previous, language)}</p>
                      </div>
                    </div>
                  ))}
                </Card>
              ) : <Card className="p-4 text-sm text-muted">{t('an_no_prs')}</Card>}
            </section>

            {/* Weekly sets per muscle */}
            <section>
              <SectionTitle>{t('an_volume_title')}</SectionTitle>
              <Card className="space-y-3 p-4">
                <div className="flex items-center gap-3 text-[11px] text-faint">
                  <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-4 rounded-sm bg-accent/15 ring-1 ring-accent/30" />{t('an_volume_band')}</span>
                </div>
                {a.muscleSets.map(m => {
                  const status = m.perWeek < 10 ? 'low' : m.perWeek > 20 ? 'high' : 'ok';
                  return (
                    <div key={m.category}>
                      <div className="mb-1.5 flex items-baseline justify-between text-sm">
                        <span className="font-semibold">{tCategory(m.category as ExerciseCategory)}</span>
                        <span className="tabular">
                          <span className="font-semibold">{formatNumber(m.perWeek, language)}</span>
                          <span className={cx('ml-2 text-xs', status === 'ok' ? 'text-accent' : status === 'low' ? 'text-warmup' : 'text-cardio')}>
                            {t(status === 'ok' ? 'an_volume_ok' : status === 'low' ? 'an_volume_low' : 'an_volume_high')}
                          </span>
                        </span>
                      </div>
                      <div className="relative h-2.5 rounded-full bg-raised">
                        <div className="absolute inset-y-0 bg-accent/15 ring-1 ring-inset ring-accent/30" style={{ left: `${(10 / volumeMax) * 100}%`, width: `${(10 / volumeMax) * 100}%` }} />
                        <div
                          className={cx('absolute inset-y-0 left-0 rounded-full', status === 'ok' ? 'bg-accent' : status === 'low' ? 'bg-warmup' : 'bg-cardio')}
                          style={{ width: `${Math.min(100, (m.perWeek / volumeMax) * 100)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </Card>
              <p className="mt-2 text-xs leading-relaxed text-faint">{t('an_volume_hint')}</p>
            </section>

            {/* Consistency */}
            <section>
              <SectionTitle>{t('an_consistency_title')}</SectionTitle>
              <Card className="p-4">
                <div className="mb-4 flex items-center gap-3">
                  <span className={cx('flex h-10 w-10 items-center justify-center rounded-xl', a.streakWeeks > 0 ? 'bg-warmup/15 text-warmup' : 'bg-raised text-faint')}><Flame className="h-5 w-5" /></span>
                  <div>
                    <p className="font-display text-2xl font-bold leading-none tabular">{a.streakWeeks} <span className="font-sans text-sm font-semibold text-muted">{t(a.streakWeeks === 1 ? 'an_week_singular' : 'an_week_plural')}</span></p>
                    <p className="text-xs text-muted">{t('an_streak_label')}</p>
                  </div>
                </div>
                <p className="mb-2 text-xs text-muted">{t(a.bucketUnit === 'week' ? 'an_per_week_chart' : 'an_per_month_chart')}</p>
                <div className="flex h-32 items-end gap-[2px]">
                  {a.buckets.map((b, i) => {
                    const showLabel = a.buckets.length <= 6 || (a.buckets.length - 1 - i) % Math.ceil(a.buckets.length / 4) === 0;
                    return (
                      <div key={b.key} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${formatDate(b.date.toISOString(), language)}: ${b.count}`}>
                        {b.count > 0 && a.buckets.length <= 16 && <span className="text-[11px] font-semibold text-muted tabular">{b.count}</span>}
                        <div className={cx('w-full max-w-8 rounded-t', b.count > 0 ? 'bg-accent' : 'bg-raised')} style={{ height: b.count > 0 ? `${(b.count / maxBucket) * 80}%` : 3 }} />
                        <span className="h-3 whitespace-nowrap text-center text-[10px] text-faint">
                          {showLabel ? formatDate(b.date.toISOString(), language, a.bucketUnit === 'week' ? { day: 'numeric', month: 'numeric' } : { month: 'short' }) : ''}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </Card>
            </section>

            {/* Cardio */}
            {a.cardio.length > 0 && (
              <section>
                <SectionTitle>{t('an_cardio_title')}</SectionTitle>
                <Card className="divide-y divide-line/60">
                  {a.cardio.map(c => (
                    <div key={c.exercise.id} className="px-4 py-3.5">
                      <div className="mb-2 flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cardio/15 text-cardio"><Zap className="h-4 w-4" /></span>
                        <p className="min-w-0 flex-1 truncate font-semibold">{c.exercise.name}</p>
                        <span className="text-xs text-muted">{t('an_sessions', { n: c.sessions })}</span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-center">
                        {[
                          { label: t('an_total_distance'), value: c.totalDistance > 0 ? `${formatNumber(c.totalDistance, language)} km` : '—' },
                          { label: t('an_total_time'), value: formatWorkoutDuration(c.totalDuration) },
                          { label: t('an_best_pace'), value: c.bestPace ? `${formatPace(c.bestPace)} /km` : '—' },
                        ].map(s => (
                          <div key={s.label} className="rounded-xl bg-raised px-2 py-2">
                            <p className="text-sm font-semibold tabular">{s.value}</p>
                            <p className="text-[10px] text-muted">{s.label}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </Card>
              </section>
            )}
          </>
        )}
      </div>

      {detail && <ExerciseDetailSheet item={detail} onClose={() => setDetail(null)} />}
    </div>
  );
};

export default AnalyticsScreen;
