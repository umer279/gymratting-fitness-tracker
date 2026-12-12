import React, { useMemo, useState } from 'react';
import { useFitness } from '../context/FitnessContext';
import { ExerciseType, ExerciseCategory, Exercise } from '../types';
import { Sparkles, Lock, Trophy, Zap, BarChart3 } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { Button, Card, Chip, EmptyState, ScreenHeader, SectionTitle } from './ui';
import { formatDate, formatDuration, startOfWeek } from '../lib/format';

interface AnalyticsScreenProps {
    onOpenAiAssistant: (prompt: string) => void;
}

interface PersonalRecord {
    exerciseId: string;
    exerciseName: string;
    maxWeight: number;
    date: string;
    e1RM: number;
}

interface CardioBest {
    exerciseId: string;
    exerciseName: string;
    longestDuration: { value: number; date: string };
    maxDistance: { value: number; date: string };
}

interface AnalyticsData {
    totalWorkouts: number;
    totalSets: number;
    workoutDensity: number;
    categorySetsDistribution: Record<string, number>;
    weeklyFrequency: Record<string, number>; // Always last 4 weeks, independent of filter
    personalRecords: PersonalRecord[];
    cardioBests: CardioBest[];
}

type TimeFilter = 'all' | 'month' | 'week' | 'day';

const AnalyticsScreen: React.FC<AnalyticsScreenProps> = ({ onOpenAiAssistant }) => {
    const { state } = useFitness();
    const { t, tCategory, language } = useLanguage();
    const [timeFilter, setTimeFilter] = useState<TimeFilter>('all');
    const isAiEnabled = (import.meta as any).env.VITE_GEMINI_API_KEY;

    const filteredHistory = useMemo(() => {
        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        
        switch (timeFilter) {
            case 'day':
                return state.history.filter(h => new Date(h.date) >= startOfToday);
            case 'week':
                return state.history.filter(h => new Date(h.date) >= startOfWeek(now));
            case 'month':
                const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
                return state.history.filter(h => new Date(h.date) >= startOfMonth);
            case 'all':
            default:
                return state.history;
        }
    }, [state.history, timeFilter]);

    const analytics: AnalyticsData = useMemo(() => {
        const history = filteredHistory;
        const { exercises } = state;

        if (history.length === 0) {
            return {
                totalWorkouts: 0,
                totalSets: 0,
                workoutDensity: 0,
                categorySetsDistribution: {},
                weeklyFrequency: {},
                personalRecords: [],
                cardioBests: [],
            };
        }
        
        let totalVolume = 0;
        let totalSets = 0;
        const totalDuration = history.reduce((acc, workout) => acc + workout.duration, 0);
        
        const categorySets: Record<string, number> = {};
        const exercisePerformance: Record<string, { volume: number; count: number; maxWeightSet: { weight: number; reps: number; date: string } }> = {};
        const cardioPerformance: Record<string, { count: number; longestDuration: { value: number; date: string }; maxDistance: { value: number; date: string } }> = {};
        
        history.forEach(workout => {
            workout.exercises.forEach(performedEx => {
                const exerciseDetails = exercises.find(e => e.id === performedEx.exerciseId);
                if (!exerciseDetails) return;

                if (exerciseDetails.exerciseType === ExerciseType.STRENGTH && performedEx.sets) {
                    const workingSets = performedEx.sets.filter(set => !set.isWarmup);
                    
                    if (workingSets.length > 0) {
                        totalSets += workingSets.length;
                        categorySets[exerciseDetails.category] = (categorySets[exerciseDetails.category] || 0) + workingSets.length;
                
                        let sessionVolume = 0;
                        let sessionMaxWeightSet = { weight: 0, reps: 0 };
                
                        workingSets.forEach(set => {
                            const weight = set.weight || 0;
                            const reps = set.reps || 0;
                            sessionVolume += weight * reps;
                            if (weight > sessionMaxWeightSet.weight) {
                                sessionMaxWeightSet = { weight, reps };
                            }
                        });
                
                        totalVolume += sessionVolume;
                
                        const current = exercisePerformance[exerciseDetails.id] || { volume: 0, count: 0, maxWeightSet: { weight: 0, reps: 0, date: '' } };
                        const newMaxWeightSet = sessionMaxWeightSet.weight > current.maxWeightSet.weight ? { ...sessionMaxWeightSet, date: workout.date } : current.maxWeightSet;
                        
                        exercisePerformance[exerciseDetails.id] = {
                            volume: current.volume + sessionVolume,
                            count: current.count + 1,
                            maxWeightSet: newMaxWeightSet,
                        };
                    }
                } else if (exerciseDetails.exerciseType === ExerciseType.CARDIO && performedEx.cardioPerformance) {
                    const { duration, distance } = performedEx.cardioPerformance;
                    const current = cardioPerformance[exerciseDetails.id] || { count: 0, longestDuration: { value: 0, date: '' }, maxDistance: { value: 0, date: '' } };
                    cardioPerformance[exerciseDetails.id] = {
                        count: current.count + 1,
                        longestDuration: duration > current.longestDuration.value ? { value: duration, date: workout.date } : current.longestDuration,
                        maxDistance: (distance || 0) > current.maxDistance.value ? { value: distance || 0, date: workout.date } : current.maxDistance,
                    };
                }
            });
        });

        // Calculate PRs
        const personalRecords = Object.entries(exercisePerformance)
            .map(([exerciseId, data]) => {
                const { weight, reps } = data.maxWeightSet;
                const e1RM = weight > 0 && reps > 0 ? Math.round(weight * (1 + reps / 30)) : 0;
                return { exerciseId, exerciseName: exercises.find(e => e.id === exerciseId)?.name || 'Unknown', maxWeight: weight, date: data.maxWeightSet.date, e1RM };
            })
            .filter(pr => pr.maxWeight > 0)
            .sort((a,b) => b.e1RM - a.e1RM)
            .slice(0, 3);
        
        // Calculate Cardio Bests
        const topCardioExercises = Object.entries(cardioPerformance).sort(([, a], [, b]) => b.count - a.count).slice(0, 2);
        const cardioBests = topCardioExercises.map(([exerciseId, data]) => ({ exerciseId, exerciseName: exercises.find(e => e.id === exerciseId)?.name || 'Unknown', ...data }));

        // Weekly Frequency (always last 4 weeks, independent of filter)
        const weeklyFrequency: Record<string, number> = {};
        const thisWeek = startOfWeek(new Date());
        for (let i = 3; i >= 0; i--) {
            const w = new Date(thisWeek);
            w.setDate(thisWeek.getDate() - i * 7);
            weeklyFrequency[w.toISOString()] = 0;
        }
        state.history.forEach(workout => {
            const key = startOfWeek(new Date(workout.date)).toISOString();
            if (key in weeklyFrequency) weeklyFrequency[key] += 1;
        });

        return {
            totalWorkouts: history.length,
            totalSets: totalSets,
            workoutDensity: totalDuration > 0 ? Math.round(totalVolume / (totalDuration / 60)) : 0,
            categorySetsDistribution: categorySets,
            weeklyFrequency,
            personalRecords,
            cardioBests,
        };
    }, [filteredHistory, state.exercises, state.history]);

    const handleAiAnalysis = () => {
        const translatedCategoryDistribution = Object.entries(analytics.categorySetsDistribution).reduce((acc, [key, value]) => {
            acc[tCategory(key as ExerciseCategory)] = value;
            return acc;
        }, {} as Record<string, number>);

        const prSummary = analytics.personalRecords.length > 0 
            ? analytics.personalRecords.map(pr => `${pr.exerciseName}: ${pr.maxWeight}kg (Est. 1RM: ${pr.e1RM}kg)`).join(', ')
            : 'N/A';
        
        const prompt = t('ai_analysis_prompt_v3', {
            timePeriod: t(`filter_${timeFilter}`),
            totalWorkouts: analytics.totalWorkouts,
            totalSets: analytics.totalSets,
            categorySetsDistribution: JSON.stringify(translatedCategoryDistribution),
            personalRecords: prSummary,
        });
        onOpenAiAssistant(prompt);
    };
    
    const renderAiAnalysisButton = () => {
        if (!isAiEnabled) return null;
        if (state.profile?.is_pro) {
            return <Button size="lg" block onClick={handleAiAnalysis}><Sparkles className="h-5 w-5" /> {t('get_ai_analysis_button')}</Button>;
        }
        return (
            <Card className="flex items-start gap-3 p-4">
                <Lock className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
                <div><p className="font-semibold">{t('premium_feature_title')}</p><p className="text-sm text-muted">{t('premium_feature_description')}</p></div>
            </Card>
        );
    };

    const filterButtons: { key: TimeFilter; label: string }[] = [
        { key: 'all', label: t('filter_all_time') },
        { key: 'month', label: t('filter_month') },
        { key: 'week', label: t('filter_week') },
        { key: 'day', label: t('filter_day') },
    ];

    const weeks = Object.entries(analytics.weeklyFrequency);
    const maxWeek = Math.max(1, ...weeks.map(([, c]) => c));
    const categoryTotal = Object.values(analytics.categorySetsDistribution).reduce((a, b) => a + b, 0);

    return (
        <div className="mx-auto max-w-3xl">
            <ScreenHeader title={t('analytics_title')} />
            <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-1">
                {filterButtons.map(btn => (
                    <Chip key={btn.key} active={timeFilter === btn.key} onClick={() => setTimeFilter(btn.key)}>{btn.label}</Chip>
                ))}
            </div>

            <div className="mt-5 space-y-6 px-4">
                {filteredHistory.length === 0 ? (
                    <EmptyState icon={BarChart3} title={t('no_analytics_title')} text={t('no_analytics_data')} />
                ) : (
                    <>
                        <div className="grid grid-cols-3 gap-2">
                            {[
                                { value: analytics.totalWorkouts, label: t('total_workouts_label') },
                                { value: analytics.totalSets.toLocaleString(), label: t('total_sets_label') },
                                { value: analytics.workoutDensity, unit: 'kg/min', label: t('workout_density_label') },
                            ].map(s => (
                                <Card key={s.label} className="px-3 py-4">
                                    <p className="font-display text-4xl font-bold leading-none tabular">{s.value}{s.unit && <span className="ml-1 font-sans text-xs font-semibold text-muted">{s.unit}</span>}</p>
                                    <p className="mt-2 text-xs leading-tight text-muted">{s.label}</p>
                                </Card>
                            ))}
                        </div>

                        {renderAiAnalysisButton()}

                        <section>
                            <SectionTitle>{t('analytics_pr_title')}</SectionTitle>
                            {analytics.personalRecords.length > 0 ? (
                                <Card className="divide-y divide-line/60">
                                    {analytics.personalRecords.map((pr, i) => (
                                        <div key={pr.exerciseId} className="flex items-center gap-3 px-4 py-3.5">
                                            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${i === 0 ? 'bg-accent text-accent-ink' : 'bg-raised text-muted'}`}>
                                                <Trophy className="h-4 w-4" />
                                            </span>
                                            <div className="min-w-0 flex-1">
                                                <p className="truncate font-semibold">{pr.exerciseName}</p>
                                                <p className="text-xs text-muted">{t('e1rm_label')} {pr.e1RM} kg · {formatDate(pr.date, language)}</p>
                                            </div>
                                            <p className="shrink-0 font-display text-3xl font-bold tabular">{pr.maxWeight}<span className="ml-0.5 font-sans text-xs font-semibold text-muted">kg</span></p>
                                        </div>
                                    ))}
                                </Card>
                            ) : <Card className="p-4 text-sm text-muted">{t('no_prs_yet')}</Card>}
                        </section>

                        <section>
                            <SectionTitle>{t('workout_frequency_title')}</SectionTitle>
                            <Card className="p-4">
                                <div className="flex h-36 items-end gap-3">
                                    {weeks.map(([week, count]) => (
                                        <div key={week} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                                            <span className="font-display text-xl font-bold tabular">{count}</span>
                                            <div className="w-full rounded-lg bg-raised" style={{ height: '100%', maxHeight: '5.5rem', position: 'relative' }}>
                                                <div className="absolute inset-x-0 bottom-0 rounded-lg bg-accent transition-[height]" style={{ height: `${(count / maxWeek) * 100}%` }} />
                                            </div>
                                            <span className="text-[11px] text-faint">{formatDate(week, language)}</span>
                                        </div>
                                    ))}
                                </div>
                            </Card>
                        </section>

                        {categoryTotal > 0 && (
                            <section>
                                <SectionTitle>{t('analytics_sets_distribution_title')}</SectionTitle>
                                <Card className="space-y-3.5 p-4">
                                    {Object.entries(analytics.categorySetsDistribution).sort(([, a], [, b]) => b - a).map(([category, count]) => {
                                        const pct = (count / categoryTotal) * 100;
                                        return (
                                            <div key={category}>
                                                <div className="mb-1.5 flex justify-between text-sm">
                                                    <span className="font-semibold">{tCategory(category as ExerciseCategory)}</span>
                                                    <span className="text-muted tabular">{count} {t('sets_label')} · {Math.round(pct)}%</span>
                                                </div>
                                                <div className="h-2 rounded-full bg-raised"><div className="h-2 rounded-full bg-accent" style={{ width: `${pct}%` }} /></div>
                                            </div>
                                        );
                                    })}
                                </Card>
                            </section>
                        )}

                        {analytics.cardioBests.length > 0 && (
                            <section>
                                <SectionTitle>{t('analytics_cardio_bests_title')}</SectionTitle>
                                <Card className="divide-y divide-line/60">
                                    {analytics.cardioBests.map(cb => (
                                        <div key={cb.exerciseId} className="flex items-center gap-3 px-4 py-3.5">
                                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cardio/15 text-cardio"><Zap className="h-4 w-4" /></span>
                                            <p className="min-w-0 flex-1 truncate font-semibold">{cb.exerciseName}</p>
                                            <div className="shrink-0 text-right text-sm tabular">
                                                <p className="font-semibold">{formatDuration(cb.longestDuration.value)}</p>
                                                {cb.maxDistance.value > 0 && <p className="text-muted">{cb.maxDistance.value} km</p>}
                                            </div>
                                        </div>
                                    ))}
                                </Card>
                            </section>
                        )}
                    </>
                )}
            </div>
        </div>
    );
};

export default AnalyticsScreen;