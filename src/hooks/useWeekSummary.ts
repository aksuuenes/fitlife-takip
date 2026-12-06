import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { firebaseService } from '../services/firebaseService';
import { storageService } from '../services/storageService';
import { lastPeriodDays, periodStats, waterGoalFor, weightChange } from '../lib/summaries';
import { toDateKey } from '../lib/nutrition';
import { useNutritionGoals, useNutritionRange } from './useNutrition';

const DEFAULT_SUPPLEMENT_IDS = ['protein', 'creatine', 'collagen', 'vitamin'];

export interface WeekSummary {
  days: { key: string; date: Date; trained: boolean }[];
  trainedDays: number;
  avgKcal: number | null;
  kcalGoal: number;
  waterGoalDays: number;
  /** İlaç listesi varsa ilaç, yoksa takviye uyumu */
  adherence: { label: 'İlaç' | 'Takviye'; fullDays: number; elapsed: number } | null;
  weight: { diff: number; goodDirection: -1 | 1 | 0 } | null;
}

/** Ana sayfa haftalık özeti: son 7 günün antrenman, kalori, su, ilaç/takviye ve kilo verisi. */
export function useWeekSummary(): WeekSummary | null {
  const { user, activeProfileId } = useAuth();
  const { goals, body, records, settings } = useNutritionGoals();
  const dates = useMemo(() => lastPeriodDays(7), []);
  const nutrition = useNutritionRange(dates);
  const [extra, setExtra] = useState<{ trained: Set<string>; adherence: WeekSummary['adherence'] } | null>(null);

  useEffect(() => {
    if (!activeProfileId) return;
    let cancelled = false;
    const pid = activeProfileId;
    const keys = dates.map(toDateKey);
    (async () => {
      try {
        const history: any[] = user ? await firebaseService.getWorkoutHistory(user.uid, pid) : storageService.getWorkoutHistory(pid);
        const trained = new Set(history.filter(w => w?.completed).map(w => w.date as string));

        const meds = user ? await firebaseService.getMedicationList(user.uid, pid) : storageService.getMedicationList(pid);
        let label: 'İlaç' | 'Takviye' = 'İlaç';
        let ids = (meds || []).map(m => m.id);
        let logs: Record<string, boolean>[];
        if (ids.length) {
          logs = await Promise.all(keys.map(k => (user ? firebaseService.getMedicationLogs(user.uid, pid, k) : Promise.resolve(storageService.getMedicationLogs(k, pid)))));
        } else {
          label = 'Takviye';
          const list = user ? await firebaseService.getSupplementList(user.uid, pid) : storageService.getSupplementList(pid);
          ids = list ? list.map(s => s.id) : DEFAULT_SUPPLEMENT_IDS;
          logs = await Promise.all(keys.map(k => (user ? firebaseService.getSupplements(user.uid, pid, k) : Promise.resolve(storageService.getSupplements(k, pid)))));
        }
        const fullDays = ids.length ? logs.filter(t => ids.every(id => t?.[id])).length : 0;
        // Hiç işaret yoksa (takip edilmiyorsa) kutucuğu gösterme
        const anyLogged = logs.some(t => t && Object.values(t).some(Boolean));
        if (!cancelled) setExtra({ trained, adherence: ids.length && anyLogged ? { label, fullDays, elapsed: keys.length } : null });
      } catch (e) {
        console.error('Haftalık özet okunamadı:', e);
        if (!cancelled) setExtra({ trained: new Set(), adherence: null });
      }
    })();
    return () => { cancelled = true; };
  }, [user, activeProfileId, dates]);

  return useMemo(() => {
    if (!nutrition || !extra) return null;
    const waterGoal = waterGoalFor(body.weight);
    const s = periodStats(nutrition, goals, waterGoal);
    const wc = weightChange(records, dates[0], dates[dates.length - 1]);
    const target = settings.targetWeight;
    const goodDirection: -1 | 1 | 0 = target && body.weight ? (target < body.weight - 0.3 ? -1 : target > body.weight + 0.3 ? 1 : 0) : 0;
    const days = dates.map(d => ({ key: toDateKey(d), date: d, trained: extra.trained.has(toDateKey(d)) }));
    return {
      days,
      trainedDays: days.filter(d => d.trained).length,
      avgKcal: s.loggedDays ? s.avgKcal : null,
      kcalGoal: goals.kcal,
      waterGoalDays: s.waterGoalDays,
      adherence: extra.adherence,
      weight: wc ? { diff: wc.diff, goodDirection } : null,
    };
  }, [nutrition, extra, body.weight, goals, records, dates, settings.targetWeight]);
}
