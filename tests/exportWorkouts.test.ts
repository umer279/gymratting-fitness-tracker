import { describe, expect, it } from 'vitest';
import { buildWorkoutExport } from '../lib/exportWorkouts';
import { ExerciseType } from '../types';
import { daysAgo, exercise, run, workout } from './helpers';

const exercises = [exercise('run', 'Corsa', ExerciseType.CARDIO), exercise('bench', 'Panca piana')];

const detailedRun = run(daysAgo(1), 8.51, 400, {
  elapsedTime: 3500, elevationGain: 31, elevLow: 120, elevHigh: 145, avgHeartRate: 152, maxHeartRate: 171,
  avgCadence: 155, maxSpeed: 4.2, calories: 572, device: 'Nike', gear: 'Pegasus 41', gearDistance: 320,
  workoutType: 'long', sufferScore: 48, perceivedExertion: 6, startLocal: '2026-06-29T15:37:17',
  privateNote: 'gamba destra un po\' dura', detailVersion: 2,
  splits: [
    { km: 1, distance: 1003, movingTime: 409, elevationDiff: 2.6, avgHeartRate: 140, gapPace: 400, paceZone: 2 },
    { km: 2, distance: 1000, movingTime: 394, elevationDiff: -4.4, avgHeartRate: 150 },
    { km: 9, distance: 510, movingTime: 195, elevationDiff: -4 },
  ],
  laps: [
    { index: 1, name: 'Riscaldamento', distance: 2000, movingTime: 820, avgHeartRate: 138 },
    { index: 2, name: 'Lap 2', distance: 400, movingTime: 100, avgHeartRate: 172, maxHeartRate: 178 },
  ],
  bestEfforts: [{ name: '1K', distance: 1000, time: 390, prRank: 1 }, { name: '5K', distance: 5000, time: 1983, prRank: 2 }],
});

describe('buildWorkoutExport, runs', () => {
  const text = buildWorkoutExport({
    history: [run(daysAgo(9), 5, 360), detailedRun], exercises, plans: [], language: 'it', includePrompt: true,
  });

  it('uses the running prompt and running totals', () => {
    expect(text).toMatch(/^Analizza queste corse come un allenatore di corsa/);
    expect(text).toContain('- Corse: 2');
    expect(text).toContain('- Km di corsa: 13.5');
    expect(text).not.toContain('Serie allenanti');
  });

  it('has every stat of the run', () => {
    for (const bit of [
      'distanza 8.51 km', 'tempo in movimento 56:44', 'tempo totale 58:20 (pause 01:36)', 'passo medio 6:40/km',
      'passo più veloce 3:58/km', 'dislivello +31 m', 'quota 120–145 m', 'FC media/max 152/171 bpm', 'cadenza 155 spm',
      '572 kcal', 'sforzo percepito 6/10', 'Relative Effort Strava 48', 'Scarpe: Pegasus 41 (320 km)', 'Dispositivo: Nike',
      'Lungo', '15:37', 'Note private: gamba destra',
    ]) expect(text).toContain(bit);
  });

  it('prints splits, laps and best efforts', () => {
    expect(text).toContain('Parziali per km:');
    expect(text).toMatch(/\| 1 \| 1\.00 \| 06:49 \| 6:48 \| 6:40 \| 140 \| \+3 \| 2 \|/);
    expect(text).toMatch(/\| 9 \| 0\.51 \| 03:15 \| 6:22 \| – \| – \| -4 \| – \|/);
    expect(text).toContain('Giri (lap):');
    expect(text).toMatch(/\| 1 Riscaldamento \| 2\.00 \|/);
    expect(text).toMatch(/\| 2 \| 0\.40 \| 01:40 \| 4:10 \| 172 \| 178 \|/);
    expect(text).toContain('1K 06:30 (6:30/km) (record personale)');
    expect(text).toContain('5K 33:03 (6:37/km) (2° miglior tempo di sempre)');
  });

  it('has a weekly running volume table', () => {
    expect(text).toContain('Volume di corsa per settimana');
    expect(text).toContain('| settimana dal | corse | km | tempo | passo medio | lungo (km) |');
  });

  it('leaves out laps that are just the km splits', () => {
    const r = run(daysAgo(1), 2, 300, {
      splits: [{ km: 1, distance: 1000, movingTime: 300 }, { km: 2, distance: 1000, movingTime: 300 }],
      laps: [{ index: 1, distance: 1000, movingTime: 300 }, { index: 2, distance: 1000, movingTime: 300 }],
    });
    const t = buildWorkoutExport({ history: [r], exercises, plans: [], language: 'it', includePrompt: false });
    expect(t).toContain('Parziali per km');
    expect(t).not.toContain('Giri');
  });
});

describe('buildWorkoutExport, mixed', () => {
  it('uses the strength and running prompt, and keeps strength stats', () => {
    const gym = workout(daysAgo(2), [{ exerciseId: 'bench', sets: [{ weight: 40, reps: 10, isWarmup: true }, { weight: 80, reps: 8 }] }]);
    const text = buildWorkoutExport({ history: [gym, detailedRun], exercises, plans: [], language: 'en', includePrompt: true });
    expect(text).toMatch(/^Analyse these workouts as an experienced strength and running coach/);
    expect(text).toContain('W1) 40×10, 1) 80×8');
    expect(text).toContain('- Working sets: 1');
    expect(text).toContain('Splits per km:');
  });
});
