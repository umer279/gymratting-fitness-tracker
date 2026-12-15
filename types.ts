export enum ExerciseCategory {
  CHEST = 'Chest',
  BACK = 'Back',
  BICEPS = 'Biceps',
  TRICEPS = 'Triceps',
  LEGS = 'Legs',
  SHOULDERS = 'Shoulders',
  CARDIO = 'Cardio',
  CORE = 'Core',
}

export enum ExerciseType {
  STRENGTH = 'Strength',
  CARDIO = 'Cardio',
}

export interface Profile {
  id: string; // This MUST match the auth.users.id
  name: string;
  avatar: string;
  is_pro?: boolean;
}

export interface Exercise {
  id: string;
  user_id: string;
  name: string;
  category: ExerciseCategory;
  exerciseType: ExerciseType;
}

export interface PlanExercise {
  exerciseId: string;
  // For Strength
  numberOfWarmupSets?: number;
  numberOfSets?: number;
  repRange?: string;
  targetWeight?: number;
  // For Cardio
  duration?: number; // Target duration in seconds
  // Common notes
  notes?: string;
}

export interface WorkoutPlan {
  id: string;
  user_id: string;
  name: string;
  exercises: PlanExercise[];
}

export interface PerformedSet {
  weight: number;
  reps: number;
  isWarmup?: boolean;
}

export interface CardioSplit {
  km: number; // 1-based index
  distance: number; // metres (the last split can be shorter than 1000)
  movingTime: number; // seconds
  elevationDiff?: number; // metres
  avgHeartRate?: number;
}

export interface CardioBestEffort {
  name: string; // e.g. "1K", "5K", "1 mile"
  distance: number; // metres
  time: number; // seconds
}

export interface CardioPerformance {
  duration: number; // actual duration in seconds (moving time for imported runs)
  distance?: number; // e.g. in km
  // Extra stats, filled for activities imported from Strava.
  elapsedTime?: number; // seconds, pauses included
  elevationGain?: number; // metres
  avgHeartRate?: number; // bpm
  maxHeartRate?: number; // bpm
  avgCadence?: number; // steps per minute
  maxSpeed?: number; // m/s
  calories?: number; // kcal
  splits?: CardioSplit[];
  bestEfforts?: CardioBestEffort[];
  device?: string;
  detailed?: boolean; // true once the full Strava activity was read
}

export interface PerformedExercise {
  exerciseId: string;
  notes?: string; // from the session
  // For Strength
  sets?: PerformedSet[];
  // For Cardio
  cardioPerformance?: CardioPerformance;
}

export interface WorkoutHistory {
  id:string;
  user_id: string;
  planName: string;
  planId: string | null; // null for imported activities (e.g. Strava runs)
  date: string; // ISO string
  exercises: PerformedExercise[];
  duration: number; // in seconds
  strava_activity_id?: number | null;
}