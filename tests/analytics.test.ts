import { describe, expect, it } from 'vitest';
import { computeAnalytics, estimate1RM, formatPace, formatRaceTime } from '../lib/analytics';
import { ExerciseType } from '../types';
import { NOW, daysAgo, exercise, run, workout } from './helpers';

describe('estimate1RM', () => {
  it('uses Epley and returns the weight itself for a single', () => {
    expect(estimate1RM(100, 1)).toBe(100);
    expect(estimate1RM(100, 10)).toBeCloseTo(133.33, 1);
  });
  it('ignores sets it cannot estimate', () => {
    expect(estimate1RM(0, 5)).toBeNull();
    expect(estimate1RM(100, 0)).toBeNull();
    expect(estimate1RM(100, 13)).toBeNull();
  });
});

describe('formatting', () => {
  it('formats pace and race times', () => {
    expect(formatPace(330)).toBe('5:30');
    expect(formatPace(359.6)).toBe('6:00');
    expect(formatRaceTime(1325)).toBe('22:05');
    expect(formatRaceTime(5400)).toBe('1:30:00');
  });
});

describe('strength progress', () => {
  const bench = exercise('b', 'Bench');
  const session = (d: number, weight: number, reps: number) =>
    workout(daysAgo(d), [{ exerciseId: 'b', sets: [{ weight: 40, reps: 10, isWarmup: true }, { weight, reps }, { weight: weight - 10, reps }] }]);

  it('reports trend, best and PRs from working sets only', () => {
    const history = [session(40, 80, 5), session(30, 82.5, 5), session(20, 85, 5), session(10, 87.5, 5)];
    const a = computeAnalytics(history, [bench], '3m', NOW);
    const p = a.progress[0];
    expect(p.sessions).toHaveLength(4);
    expect(p.trend).toBe('up');
    expect(p.best).toBeCloseTo(87.5 * (1 + 5 / 30), 5);
    expect(p.sessionsSinceBest).toBe(0);
    expect(a.prs.map(pr => pr.weight)).toEqual([87.5, 85, 82.5]);
  });

  it('flags a stall after three sessions without a new best', () => {
    const history = [session(40, 90, 5), session(30, 85, 5), session(20, 85, 5), session(10, 85, 5)];
    const p = computeAnalytics(history, [bench], 'all', NOW).progress[0];
    expect(p.sessionsSinceBest).toBe(3);
  });

  it('leaves out workouts before the period', () => {
    const history = [session(200, 60, 5), session(10, 80, 5)];
    const a = computeAnalytics(history, [bench], '4w', NOW);
    expect(a.workouts).toBe(1);
    expect(a.progress[0].sessions).toHaveLength(1);
    expect(a.progress[0].best).toBeCloseTo(80 * (1 + 5 / 30), 5);
  });
});

describe('running', () => {
  const runEx = exercise('run', 'Corsa', ExerciseType.CARDIO);

  it('groups runs by distance band and measures pace change', () => {
    const history = [
      run(daysAgo(50), 6, 360), run(daysAgo(40), 6.5, 355), run(daysAgo(30), 7, 345), run(daysAgo(20), 6, 340),
      run(daysAgo(25), 10, 370), run(daysAgo(15), 15, 380),
      run(daysAgo(5), 1.5, 420), // too short: left out
    ];
    const { running } = computeAnalytics(history, [runEx], '3m', NOW);
    expect(running.runs).toBe(6);
    expect(running.bands.map(b => b.key)).toEqual(['5-8', '8-12', '12-18']);
    const band = running.bands[0];
    expect(band.runs).toHaveLength(4);
    expect(band.bestPace).toBe(340);
    // First two runs average 357.5 s/km, last two 342.5: 4.2% faster.
    expect(band.changePct).toBeCloseTo(((357.5 - 342.5) / 357.5) * 100, 1);
    expect(band.trend).toBe('up');
    expect(running.bands[1].changePct).toBeNull();
  });

  it('computes beats per km when heart rate is there', () => {
    const history = [run(daysAgo(20), 6, 360, { avgHeartRate: 160 }), run(daysAgo(10), 6, 360, { avgHeartRate: 150 })];
    const band = computeAnalytics(history, [runEx], '3m', NOW).running.bands[0];
    expect(band.beatsPerKm).toBeCloseTo((160 * 6 + 150 * 6) / 2, 5);
    expect(band.beatsChangePct).toBeCloseTo(6.25, 5);
  });

  it('builds records from best efforts and whole runs, with their progression', () => {
    const history = [
      run(daysAgo(300), 5, 330), // whole 5K run: 27:30
      run(daysAgo(200), 8, 320, { bestEfforts: [{ name: '5K', distance: 5000, time: 1600 }, { name: '1K', distance: 1000, time: 300 }] }),
      run(daysAgo(10), 10.05, 330, { bestEfforts: [{ name: '5K', distance: 5000, time: 1620 }] }), // slower 5K: not a record
    ];
    const { records } = computeAnalytics(history, [runEx], '4w', NOW).running;
    const fiveK = records.find(r => r.key === '5K')!;
    expect(fiveK.time).toBe(1600);
    expect(fiveK.history.map(h => h.time)).toEqual([1650, 1600]);
    expect(fiveK.inPeriod).toBe(false);
    const tenK = records.find(r => r.key === '10K')!;
    expect(tenK.time).toBe(Math.round(10.05 * 330));
    expect(tenK.inPeriod).toBe(true);
    expect(records.find(r => r.key === 'half')).toBeUndefined();
  });

  it('counts Strava imports even when the exercise has another name', () => {
    const other = exercise('run', 'Outdoor', ExerciseType.CARDIO);
    const { running } = computeAnalytics([run(daysAgo(3), 6, 360)], [other], '4w', NOW);
    expect(running.runs).toBe(1);
  });
});
