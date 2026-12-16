import React, { createContext, useContext, useReducer, useEffect, ReactNode, useCallback } from 'react';
import { Exercise, WorkoutPlan, WorkoutHistory, Profile } from '../types';
import { supabase } from '../lib/supabaseClient';
import { Session, User } from '@supabase/supabase-js';
import { AVATARS } from '../constants';
import { buildMockData } from '../lib/mockData';
import { IS_DEMO } from '../lib/demo';
import { useLanguage } from './LanguageContext';
import { addPending, mergePending, readPending, removePending } from '../lib/offlineQueue';

// Combined state
interface FitnessState {
  isLoading: boolean;
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  exercises: Exercise[];
  plans: WorkoutPlan[];
  history: WorkoutHistory[];
  deferredPrompt: any | null;
  showIosInstallInstructions: boolean;
  showAndroidInstallInstructions: boolean;
}

type FitnessAction =
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'SET_SESSION_AND_PROFILE'; payload: { session: Session | null; profile: Profile | null } }
  | { type: 'SET_USER_DATA'; payload: { exercises: Exercise[]; plans: WorkoutPlan[]; history: WorkoutHistory[] } }
  | { type: 'UPDATE_PROFILE_LOCALLY'; payload: Partial<Profile> }
  | { type: 'ADD_EXERCISE'; payload: Exercise }
  | { type: 'UPDATE_EXERCISE'; payload: Exercise }
  | { type: 'DELETE_EXERCISE'; payload: string }
  | { type: 'ADD_PLAN'; payload: WorkoutPlan }
  | { type: 'UPDATE_PLAN'; payload: WorkoutPlan }
  | { type: 'DELETE_PLAN'; payload: string }
  | { type: 'ADD_WORKOUT_TO_HISTORY'; payload: WorkoutHistory }
  | { type: 'DELETE_WORKOUT_FROM_HISTORY'; payload: string }
  | { type: 'LOG_OUT' }
  | { type: 'SET_DEFERRED_PROMPT'; payload: any | null }
  | { type: 'SET_IOS_INSTALL_INSTRUCTIONS'; payload: boolean }
  | { type: 'SET_ANDROID_INSTALL_INSTRUCTIONS'; payload: boolean };

const initialState: FitnessState = {
  isLoading: true,
  session: null,
  user: null,
  profile: null,
  exercises: [],
  plans: [],
  history: [],
  deferredPrompt: null,
  showIosInstallInstructions: false,
  showAndroidInstallInstructions: false,
};

const fitnessReducer = (state: FitnessState, action: FitnessAction): FitnessState => {
  switch (action.type) {
    case 'SET_LOADING':
      return { ...state, isLoading: action.payload };
    case 'SET_SESSION_AND_PROFILE':
      return { ...state, isLoading: false, session: action.payload.session, user: action.payload.session?.user ?? null, profile: action.payload.profile };
    case 'SET_USER_DATA':
      return { ...state, ...action.payload };
    case 'LOG_OUT':
        return {
            ...initialState, 
            isLoading: false,
            // Preserve device-specific PWA state across logouts
            deferredPrompt: state.deferredPrompt,
            showIosInstallInstructions: state.showIosInstallInstructions,
            showAndroidInstallInstructions: state.showAndroidInstallInstructions,
        };
    case 'UPDATE_PROFILE_LOCALLY':
      return { ...state, profile: state.profile ? { ...state.profile, ...action.payload } : null };
    case 'ADD_EXERCISE':
      return { ...state, exercises: [...state.exercises, action.payload] };
    case 'UPDATE_EXERCISE':
      return { ...state, exercises: state.exercises.map(ex => ex.id === action.payload.id ? action.payload : ex) };
    case 'DELETE_EXERCISE':
      return { ...state, exercises: state.exercises.filter(ex => ex.id !== action.payload) };
    case 'ADD_PLAN':
      return { ...state, plans: [...state.plans, action.payload] };
    case 'UPDATE_PLAN':
      return { ...state, plans: state.plans.map(p => p.id === action.payload.id ? action.payload : p) };
    case 'DELETE_PLAN':
      return { ...state, plans: state.plans.filter(p => p.id !== action.payload) };
    case 'ADD_WORKOUT_TO_HISTORY':
      return { ...state, history: [action.payload, ...state.history.filter(h => h.id !== action.payload.id)].sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime()) };
    case 'DELETE_WORKOUT_FROM_HISTORY':
      return { ...state, history: state.history.filter(h => h.id !== action.payload) };
    case 'SET_DEFERRED_PROMPT':
      if (action.payload) {
        return { ...state, deferredPrompt: action.payload, showAndroidInstallInstructions: false };
      }
      return { ...state, deferredPrompt: null };
    case 'SET_IOS_INSTALL_INSTRUCTIONS':
        return { ...state, showIosInstallInstructions: action.payload };
    case 'SET_ANDROID_INSTALL_INSTRUCTIONS':
        if (state.deferredPrompt) {
            return state;
        }
        return { ...state, showAndroidInstallInstructions: action.payload };
    default:
      return state;
  }
};

const FitnessContext = createContext<{
  state: FitnessState;
  dispatch: React.Dispatch<FitnessAction>;
  updateProfile: (id: string, name: string, avatar: string) => Promise<void>;
  addExercise: (exercise: Omit<Exercise, 'id' | 'user_id'>) => Promise<Exercise | null>;
  updateExercise: (exercise: Exercise) => Promise<void>;
  deleteExercise: (id: string) => Promise<void>;
  addPlan: (plan: Omit<WorkoutPlan, 'id' | 'user_id'>) => Promise<void>;
  updatePlan: (plan: WorkoutPlan) => Promise<void>;
  deletePlan: (id: string) => Promise<void>;
  /** 'queued' = kept on the device and sent later (no network or server error). */
  addWorkoutToHistory: (workout: Omit<WorkoutHistory, 'id' | 'user_id'>) => Promise<'saved' | 'queued'>;
  restoreBackup: (rows: { exercises: Exercise[]; plans: WorkoutPlan[]; history: WorkoutHistory[] }) => Promise<void>;
  deleteWorkoutFromHistory: (id: string) => Promise<void>;
  deleteAccount: () => Promise<void>;
  refetchUserData: () => Promise<void>;
  triggerInstallPrompt: () => Promise<void>;
  getAiFitnessCoachResponse: (prompt: string) => Promise<string>;
} | undefined>(undefined);

/** Sample data in memory, no Supabase: local development mock, or the public demo. */
const isMockMode = () => {
  const env = (import.meta as any).env;
  return IS_DEMO || (env.MODE === 'development' && env.VITE_MOCK_USER_ENABLED === 'true');
};

export const FitnessProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [state, dispatch] = useReducer(fitnessReducer, initialState);
  const { language, t } = useLanguage();

  useEffect(() => {
    // --- START: Local Development Mock / public demo ---
    if (isMockMode()) {
      console.log(IS_DEMO ? 'DEMO MODE: sample data, nothing is saved.' : 'DEV MODE: Bypassing login with mock user.');
      const mockUser: User = {
        id: '8a584173-d52d-487e-a1c9-efe13833d135',
        email: 'local-dev@gymrat.com',
        app_metadata: { provider: 'email' }, user_metadata: {}, aud: 'authenticated', created_at: new Date().toISOString(),
      };
      const mockSession: Session = {
        access_token: 'mock-access-token', refresh_token: 'mock-refresh-token', user: mockUser, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600,
      };
      const mockProfile: Profile = IS_DEMO
        ? { id: mockUser.id, name: 'Alex', avatar: '💪', is_pro: false }
        : { id: mockUser.id, name: 'Local Dev', avatar: '🏆', is_pro: true };
      dispatch({ type: 'SET_SESSION_AND_PROFILE', payload: { session: mockSession, profile: mockProfile } });
      dispatch({ type: 'SET_USER_DATA', payload: buildMockData(mockUser.id, language) });
      return;
    }
    // --- END: Local Development Mock ---

    const checkSession = async () => {
        try {
            const { data: { session } } = await supabase.auth.getSession();

            if (!session) {
                dispatch({ type: 'LOG_OUT' });
                return;
            }

            const { data: profile, error } = await supabase
                .from('profiles')
                .select('*')
                .eq('id', session.user.id)
                .single();

            if (error && error.code !== 'PGRST116') { // PGRST116 means no rows found
                throw error;
            }

            if (profile) {
                dispatch({ type: 'SET_SESSION_AND_PROFILE', payload: { session, profile } });
            } else {
                // No profile found, let's create one.
                const { data: newProfile, error: insertError } = await supabase
                    .from('profiles')
                    .insert({
                        id: session.user.id,
                        name: session.user.email?.split('@')[0] || 'Gymrat',
                        avatar: AVATARS[Math.floor(Math.random() * AVATARS.length)]
                    })
                    .select()
                    .single();

                if (insertError) {
                    throw insertError;
                }
                dispatch({ type: 'SET_SESSION_AND_PROFILE', payload: { session, profile: newProfile } });
            }
        } catch (error) {
            console.error("Session check failed, signing out.", error);
            await supabase.auth.signOut();
            // The onAuthStateChange listener below will then trigger a LOG_OUT dispatch.
        }
    };

    checkSession();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_OUT') {
            dispatch({ type: 'LOG_OUT' });
        } else if (event === 'SIGNED_IN') {
            // When a user signs in (e.g., from the auth form), re-run the check to fetch their profile.
            checkSession();
        }
    });

    return () => {
        subscription?.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      dispatch({ type: 'SET_DEFERRED_PROMPT', payload: e });
    };

    const handleAppInstalled = () => {
      // Clear all install-related state once the app is installed
      dispatch({ type: 'SET_DEFERRED_PROMPT', payload: null });
      dispatch({ type: 'SET_ANDROID_INSTALL_INSTRUCTIONS', payload: false });
      dispatch({ type: 'SET_IOS_INSTALL_INSTRUCTIONS', payload: false });
    };

    const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
    
    // Only set up install prompts if the app is NOT already installed (standalone)
    if (!isStandalone) {
        window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
        window.addEventListener('appinstalled', handleAppInstalled);

        const ua = window.navigator.userAgent;
        // A more robust check for iOS
        const isIOS = /iPad|iPhone|iPod/.test(ua) && !(window as any).MSStream;
        const isAndroid = /android/i.test(ua);

        if (isIOS) {
            dispatch({ type: 'SET_IOS_INSTALL_INSTRUCTIONS', payload: true });
        } else if (isAndroid) {
            // This is a fallback. If beforeinstallprompt fires, the reducer will hide this.
            dispatch({ type: 'SET_ANDROID_INSTALL_INSTRUCTIONS', payload: true });
        }
    }

    // Return a cleanup function to remove listeners if they were added
    return () => {
      if (!isStandalone) {
        window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
        window.removeEventListener('appinstalled', handleAppInstalled);
      }
    };
  }, []);


  /** Sends workouts saved on the device while offline. Returns how many were sent. */
  const flushPending = useCallback(async (): Promise<number> => {
    if (isMockMode() || !state.user) return 0;
    const pending = readPending(state.user.id);
    if (pending.length === 0) return 0;
    const { error } = await supabase.from('history').upsert(pending, { onConflict: 'id', ignoreDuplicates: true });
    if (error) {
      console.error('Pending workouts not sent yet', error);
      return 0;
    }
    removePending(pending.map(w => w.id));
    return pending.length;
  }, [state.user]);

  const fetchUserData = useCallback(async () => {
      // Sample data lives in memory only: never replace it with a database read.
      if (isMockMode()) return;
      if (!state.user) {
        dispatch({ type: 'SET_USER_DATA', payload: { exercises: [], plans: [], history: [] } });
        return;
      }
      
      const [exercisesRes, plansRes, historyRes] = await Promise.all([
          supabase.from('exercises').select('*').eq('user_id', state.user.id),
          supabase.from('plans').select('*').eq('user_id', state.user.id),
          supabase.from('history').select('*').eq('user_id', state.user.id)
      ]);

      const results = [exercisesRes, plansRes, historyRes];
      for (const res of results) {
          if (res.error && (res.status === 401 || res.error.message.includes('JWT'))) {
              console.error('Invalid session detected during data fetch. Signing out.');
              await supabase.auth.signOut();
              return;
          }
      }

      if (exercisesRes.error || plansRes.error || historyRes.error) {
          console.error('Error fetching user data', exercisesRes.error, plansRes.error, historyRes.error);
          return;
      }

      dispatch({ type: 'SET_USER_DATA', payload: {
          exercises: exercisesRes.data || [],
          plans: plansRes.data || [],
          // Workouts still waiting to be sent stay visible.
          history: mergePending(historyRes.data || [], readPending(state.user.id)),
      }});
    }, [state.user]);

  // Demo: show the sample data in the language the visitor picks (in-memory changes start over).
  useEffect(() => {
    if (IS_DEMO && state.user) dispatch({ type: 'SET_USER_DATA', payload: buildMockData(state.user.id, language) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language]);

  useEffect(() => {
    // In mock/demo mode, don't fetch data from supabase, just use local state
    if (isMockMode()) return;
    (async () => {
      await flushPending();
      await fetchUserData();
    })();
  }, [state.user, fetchUserData, flushPending]);

  // Send queued workouts as soon as the network is back.
  useEffect(() => {
    if (isMockMode()) return;
    const onOnline = async () => { if (await flushPending()) await fetchUserData(); };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [flushPending, fetchUserData]);
  
  const triggerInstallPrompt = async () => {
    if (state.deferredPrompt) {
      state.deferredPrompt.prompt();
      // The prompt can only be used once.
      dispatch({ type: 'SET_DEFERRED_PROMPT', payload: null });
    }
  };


  const getAiFitnessCoachResponse = async (prompt: string): Promise<string> => {
    const apiKey = (import.meta as any).env.VITE_GEMINI_API_KEY;
    if (!apiKey) {
        return t('ai_error_no_key');
    }
    // Loaded on demand: the SDK is large and most sessions never use it.
    const { GoogleGenAI } = await import('@google/genai');
    const ai = new GoogleGenAI({ apiKey });

    const systemInstruction = language === 'it' ? t('ai_system_prompt_it') : t('ai_system_prompt_en');
    
    // Sanitize and structure user data for the prompt
    const userDataContext = JSON.stringify({
      plans: state.plans.map(p => ({ name: p.name, exercises: p.exercises.length })),
      recentHistory: state.history.slice(0, 5).map(h => ({ planName: h.planName, date: h.date, exercises: h.exercises.length })),
      availableExercises: state.exercises.map(e => e.name)
    });
    
    const fullPrompt = `User Data Context: ${userDataContext}\n\nUser Question: "${prompt}"`;
    
    try {
        const response = await ai.models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: fullPrompt,
            config: {
                systemInstruction: systemInstruction,
            },
        });
        return response.text;
    } catch (error) {
        console.error("Error calling Gemini API:", error);
        return t('ai_error_generic');
    }
  };

  const updateProfile = async (id: string, name: string, avatar: string) => {
    dispatch({ type: 'UPDATE_PROFILE_LOCALLY', payload: { name, avatar }});
    if (isMockMode()) {
        console.log("DEV MODE: Updating profile locally.");
        return;
    }
    const { error } = await supabase.from('profiles').update({ name, avatar }).eq('id', id);
    if (error) console.error("Error updating profile", error);
  };
  
  const addExercise = async (exercise: Omit<Exercise, 'id' | 'user_id'>): Promise<Exercise | null> => {
    if (!state.user) return null;
    if (isMockMode()) {
        console.log("DEV MODE: Adding exercise locally.");
        const newExercise: Exercise = { ...exercise, id: crypto.randomUUID(), user_id: state.user.id };
        dispatch({ type: 'ADD_EXERCISE', payload: newExercise });
        return newExercise;
    }
    const { data, error } = await supabase.from('exercises').insert({ ...exercise, user_id: state.user.id }).select().single();
    if (error) {
        console.error("Error adding exercise", error);
        return null;
    }
    if (data) {
        dispatch({ type: 'ADD_EXERCISE', payload: data });
        return data;
    }
    return null;
  };

  const updateExercise = async (exercise: Exercise) => {
    dispatch({ type: 'UPDATE_EXERCISE', payload: exercise });
    if (isMockMode()) {
        console.log("DEV MODE: Updating exercise locally.");
        return;
    }
    const { id, user_id, ...updateData } = exercise;
    const { error } = await supabase.from('exercises').update(updateData).eq('id', id);
    if (error) console.error("Error updating exercise", error);
  };
  
  const deleteExercise = async (id: string) => {
    dispatch({ type: 'DELETE_EXERCISE', payload: id });
    if (isMockMode()) {
        console.log("DEV MODE: Deleting exercise locally.");
        return;
    }
    const { error } = await supabase.from('exercises').delete().eq('id', id);
    if (error) console.error("Error deleting exercise", error);
  };

  const addPlan = async (plan: Omit<WorkoutPlan, 'id' | 'user_id'>) => {
    if (!state.user) return;
    if (isMockMode()) {
        console.log("DEV MODE: Adding plan locally.");
        const newPlan: WorkoutPlan = { ...plan, id: crypto.randomUUID(), user_id: state.user.id };
        dispatch({ type: 'ADD_PLAN', payload: newPlan });
        return;
    }
    const { data, error } = await supabase.from('plans').insert({ ...plan, user_id: state.user.id }).select().single();
    if (error) console.error("Error adding plan", error);
    else if (data) dispatch({ type: 'ADD_PLAN', payload: data });
  };
  
  const updatePlan = async (plan: WorkoutPlan) => {
    dispatch({ type: 'UPDATE_PLAN', payload: plan });
    if (isMockMode()) {
        console.log("DEV MODE: Updating plan locally.");
        return;
    }
    const { id, user_id, ...planData } = plan;
    const { error } = await supabase.from('plans').update(planData).eq('id', id);
    if (error) console.error("Error updating plan", error);
  };

  const deletePlan = async (id: string) => {
    dispatch({ type: 'DELETE_PLAN', payload: id });
    if (isMockMode()) {
        console.log("DEV MODE: Deleting plan locally.");
        return;
    }
    const { error } = await supabase.from('plans').delete().eq('id', id);
    if (error) console.error("Error deleting plan", error);
  };

  const addWorkoutToHistory = async (workout: Omit<WorkoutHistory, 'id' | 'user_id'>): Promise<'saved' | 'queued'> => {
    if (!state.user) return 'queued';
    // The id is made here, so sending the same workout again later can't create a duplicate.
    const row: WorkoutHistory = { ...workout, id: crypto.randomUUID(), user_id: state.user.id };
    if (isMockMode()) {
        dispatch({ type: 'ADD_WORKOUT_TO_HISTORY', payload: row });
        return 'saved';
    }
    // Keep it on the device first: if the page closes mid-request, nothing is lost.
    addPending(row);
    dispatch({ type: 'ADD_WORKOUT_TO_HISTORY', payload: row });
    try {
      // Weak signal in the gym: don't keep the user waiting, the queue sends it later anyway.
      const request = supabase.from('history').upsert(row, { onConflict: 'id', ignoreDuplicates: true }).select().maybeSingle();
      const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 10000));
      const { data, error } = await Promise.race([request, timeout]);
      if (error) throw error;
      removePending([row.id]);
      if (data) dispatch({ type: 'ADD_WORKOUT_TO_HISTORY', payload: data });
      return 'saved';
    } catch (e) {
      console.error('Workout kept on the device, will be sent later', e);
      return 'queued';
    }
  };

  /** Adds the rows of a backup (only ones the account doesn't have yet), then reloads everything. */
  const restoreBackup = async (rows: { exercises: Exercise[]; plans: WorkoutPlan[]; history: WorkoutHistory[] }) => {
    if (!state.user) return;
    const mine = <T extends { user_id: string }>(xs: T[]) => xs.map(x => ({ ...x, user_id: state.user!.id }));
    if (isMockMode()) {
      dispatch({ type: 'SET_USER_DATA', payload: {
        exercises: [...state.exercises, ...mine(rows.exercises)],
        plans: [...state.plans, ...mine(rows.plans)],
        history: mergePending(state.history, mine(rows.history)),
      }});
      return;
    }
    // Exercises first: plans and workouts refer to them.
    for (const [table, data] of [['exercises', rows.exercises], ['plans', rows.plans], ['history', rows.history]] as const) {
      if (data.length === 0) continue;
      const { error } = await supabase.from(table).upsert(mine(data as any[]), { onConflict: 'id', ignoreDuplicates: true });
      if (error) throw error;
    }
    await fetchUserData();
  };
  
  const deleteWorkoutFromHistory = async (id: string) => {
    dispatch({ type: 'DELETE_WORKOUT_FROM_HISTORY', payload: id });
    removePending([id]);
    if (isMockMode()) {
        console.log("DEV MODE: Deleting workout from history locally.");
        return;
    }
    const { error } = await supabase.from('history').delete().eq('id', id);
    if (error) console.error("Error deleting workout", error);
  };
  
  const deleteAccount = async () => {
    if (!state.user) return;
    if (isMockMode()) {
        console.log("DEV MODE: Deleting account locally (logging out).");
        if (IS_DEMO) { sessionStorage.removeItem('gymratting_demo'); window.location.replace('/'); return; }
        dispatch({ type: 'LOG_OUT' });
        return;
    }
    console.log("Deleting all data for user:", state.user.id);
    await supabase.from('history').delete().eq('user_id', state.user.id);
    await supabase.from('plans').delete().eq('user_id', state.user.id);
    await supabase.from('exercises').delete().eq('user_id', state.user.id);
    await supabase.from('profiles').delete().eq('id', state.user.id);

    const { error } = await supabase.auth.signOut();
    if(error) console.error("Error signing out after data deletion", error);
  };

  return (
    <FitnessContext.Provider value={{ state, dispatch, updateProfile, addExercise, updateExercise, deleteExercise, addPlan, updatePlan, deletePlan, addWorkoutToHistory, restoreBackup, deleteWorkoutFromHistory, deleteAccount, refetchUserData: fetchUserData, triggerInstallPrompt, getAiFitnessCoachResponse }}>
      {children}
    </FitnessContext.Provider>
  );
};

export const useFitness = () => {
  const context = useContext(FitnessContext);
  if (context === undefined) {
    throw new Error('useFitness must be used within a FitnessProvider');
  }
  return context;
};