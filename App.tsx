import React, { useCallback, useEffect, useState } from 'react';
import { FitnessProvider, useFitness } from './context/FitnessContext';
import PlansScreen from './components/PlansScreen';
import HistoryScreen from './components/HistoryScreen';
import ExercisesScreen from './components/ExercisesScreen';
import WorkoutSession, { readSavedSessionPlanId } from './components/WorkoutSession';
import { Home, ClipboardList, CalendarDays, BarChart3, Dumbbell, Sparkles } from 'lucide-react';
import { WorkoutPlan } from './types';
import Dashboard from './components/Dashboard';
import AuthScreen from './components/AuthScreen';
import AiAssistantModal from './components/AiAssistantModal';
import AnalyticsScreen from './components/AnalyticsScreen';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { FeedbackProvider, useFeedback, cx } from './components/ui';
import { stravaCall } from './lib/strava';
import { IS_DEMO } from './lib/demo';

export type Screen = 'home' | 'plans' | 'history' | 'progress' | 'exercises';
const SCREENS: Screen[] = ['home', 'plans', 'history', 'progress', 'exercises'];

const screenFromHash = (): Screen => {
  const hash = window.location.hash.replace('#', '') as Screen;
  return SCREENS.includes(hash) ? hash : 'home';
};

const App: React.FC = () => (
  <LanguageProvider>
    <FeedbackProvider>
      <FitnessProvider>
        <AppContent />
      </FitnessProvider>
    </FeedbackProvider>
  </LanguageProvider>
);

const AppContent: React.FC = () => {
  const { state } = useFitness();
  const { t } = useLanguage();

  if (state.isLoading) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-6" role="status" aria-label={t('loading')}>
        <img src="/icon-192.png" alt="" className="h-20 w-20 animate-pulse" />
        <p className="sr-only">{t('loading')}</p>
      </div>
    );
  }

  if (!state.session || !state.profile) {
    return <AuthScreen />;
  }

  return <MainApp />;
};

const MainApp: React.FC = () => {
  const { state } = useFitness();
  const { t } = useLanguage();
  const { toast } = useFeedback();
  const [activeScreen, setActiveScreenState] = useState<Screen>(screenFromHash);
  const [activeWorkoutPlan, setActiveWorkoutPlan] = useState<WorkoutPlan | null>(null);
  const [showAiAssistant, setShowAiAssistant] = useState(false);
  const [aiInitialPrompt, setAiInitialPrompt] = useState<string | undefined>(undefined);
  const isAiEnabled = (import.meta as any).env.VITE_GEMINI_API_KEY;

  // Tabs live in the URL hash, so the phone's back button/gesture moves between
  // them instead of closing the app.
  const setActiveScreen = useCallback((screen: Screen) => {
    if (screen !== screenFromHash()) {
      window.history.pushState(null, '', `#${screen}`);
    }
    setActiveScreenState(screen);
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    const onPop = () => {
      setActiveScreenState(screenFromHash());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Strava: show the result of the authorization round-trip, then import new runs
  // (silently on every app start; the function answers "not connected" if there is no link).
  const { refetchUserData } = useFitness();
  useEffect(() => {
    if (IS_DEMO) return;
    const params = new URLSearchParams(window.location.search);
    const result = params.get('strava');
    if (result) {
      window.history.replaceState(null, '', window.location.pathname + window.location.hash);
      if (result !== 'connected') toast(t('strava_connect_failed'), 'error');
    }
    let lastSync = 0;
    const sync = (first: boolean) => {
      lastSync = Date.now();
      stravaCall<{ connected: boolean; imported: number; enriched?: number }>('sync')
        .then(r => {
          if (first && result === 'connected') toast(t('strava_connected_toast', { count: r.imported }));
          else if (r.imported > 0) toast(t('strava_imported_toast', { count: r.imported }));
          if (r.imported > 0 || (r.enriched ?? 0) > 0) refetchUserData();
        })
        .catch(e => {
          console.warn('Strava sync failed', e);
          if (first && result === 'connected') toast(t('strava_sync_failed'), 'error');
        });
    };
    sync(true);
    // The app often stays open in the background: when it comes back (e.g. after a run),
    // import again, so new runs and details Strava finished processing show up.
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastSync > 2 * 60 * 1000) sync(false);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A workout in progress survives closing the app; offer to resume it.
  const savedPlanId = readSavedSessionPlanId();
  const resumablePlan = !activeWorkoutPlan && savedPlanId ? state.plans.find(p => p.id === savedPlanId) ?? null : null;

  const handleStartWorkout = (plan: WorkoutPlan) => {
    setActiveWorkoutPlan(plan);
    window.scrollTo({ top: 0 });
  };

  const handleFinishWorkout = (saved: boolean) => {
    setActiveWorkoutPlan(null);
    if (saved) {
      setActiveScreen('history');
      toast(t('workout_saved_toast'));
    }
  };

  const handleOpenAiAssistant = (prompt?: string) => {
    setAiInitialPrompt(prompt);
    setShowAiAssistant(true);
  };

  const handleAiButtonClick = () => {
    if (state.profile?.is_pro) {
      handleOpenAiAssistant();
    } else {
      toast(`${t('premium_feature_title')}: ${t('premium_feature_description')}`, 'error');
    }
  };

  if (activeWorkoutPlan) {
    return <WorkoutSession plan={activeWorkoutPlan} onFinish={handleFinishWorkout} />;
  }

  const navItems: { name: Screen; icon: React.ElementType; label: string }[] = [
    { name: 'home', icon: Home, label: t('nav_home') },
    { name: 'plans', icon: ClipboardList, label: t('nav_plans') },
    { name: 'history', icon: CalendarDays, label: t('nav_history') },
    { name: 'progress', icon: BarChart3, label: t('nav_analytics') },
    { name: 'exercises', icon: Dumbbell, label: t('nav_exercises') },
  ];

  const renderScreen = () => {
    switch (activeScreen) {
      case 'plans':
        return <PlansScreen onStartWorkout={handleStartWorkout} />;
      case 'history':
        return <HistoryScreen />;
      case 'exercises':
        return <ExercisesScreen />;
      case 'progress':
        return <AnalyticsScreen onOpenAiAssistant={handleOpenAiAssistant} />;
      default:
        return <Dashboard setActiveScreen={setActiveScreen} onStartWorkout={handleStartWorkout} resumablePlan={resumablePlan} />;
    }
  };

  return (
    <div className="min-h-[100dvh] md:flex">
      {/* Desktop side rail */}
      <nav className="sticky top-0 hidden h-[100dvh] w-60 shrink-0 flex-col border-r border-line/60 bg-surface p-4 md:flex">
        <div className="mb-8 flex items-center gap-3 px-2 pt-2">
          <img src="/icon-192.png" alt="" className="h-10 w-10" />
          <span className="font-display text-2xl font-bold uppercase tracking-tight">Gymratting</span>
        </div>
        {navItems.map(item => (
          <button
            key={item.name}
            onClick={() => setActiveScreen(item.name)}
            className={cx(
              'my-0.5 flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold transition-colors',
              activeScreen === item.name ? 'bg-accent text-accent-ink' : 'text-muted hover:bg-raised hover:text-ink',
            )}
          >
            <item.icon className="h-5 w-5" />
            {item.label}
          </button>
        ))}
      </nav>

      <main className="min-w-0 flex-1 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-10">
        {renderScreen()}
      </main>

      {/* Phone tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line/60 bg-surface/95 backdrop-blur-md pb-safe md:hidden">
        <div className="mx-auto flex max-w-lg">
          {navItems.map(item => {
            const active = activeScreen === item.name;
            return (
              <button
                key={item.name}
                onClick={() => setActiveScreen(item.name)}
                aria-current={active ? 'page' : undefined}
                className="flex h-16 flex-1 flex-col items-center justify-center gap-1"
              >
                <span className={cx(
                  'flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-200',
                  active ? 'bg-accent text-accent-ink' : 'text-muted',
                )}>
                  <item.icon className="h-[20px] w-[20px]" strokeWidth={active ? 2.4 : 2} />
                </span>
                <span className={cx('text-[11px] font-semibold leading-none', active ? 'text-ink' : 'text-faint')}>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {showAiAssistant && (
        <AiAssistantModal
          onClose={() => { setShowAiAssistant(false); setAiInitialPrompt(undefined); }}
          initialPrompt={aiInitialPrompt}
        />
      )}

      {isAiEnabled && (
        <button
          onClick={handleAiButtonClick}
          className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-4 z-40 flex h-14 w-14 items-center justify-center rounded-2xl bg-raised text-accent shadow-xl shadow-black/40 ring-1 ring-line transition-transform active:scale-90 md:bottom-8 md:right-8"
          aria-label={t('ai_modal_title')}
        >
          <Sparkles className="h-6 w-6" />
        </button>
      )}
    </div>
  );
};

export default App;
