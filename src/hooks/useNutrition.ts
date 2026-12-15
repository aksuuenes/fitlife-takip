// Beslenme ekranlarının ortak veri kancaları: vücut bilgileri, beslenme ayarları, öğün okuma/yazma.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { firebaseService } from '../services/firebaseService';
import { storageService } from '../services/storageService';
import { MealEntry } from '../types';
import {
  BodyStats, DEFAULT_SETTINGS, NutritionSettings, ageFrom, computeGoals, toDateKey,
} from '../lib/nutrition';
import { DaySummary, buildDay } from '../lib/summaries';

/** Bir günün öğünlerini okuyan/yazan fonksiyonlar (giriş yapılmışsa Firestore, değilse telefon). */
export function useMealStore() {
  const { user, activeProfileId } = useAuth();
  const load = useCallback(async (dateKey: string): Promise<MealEntry[]> => {
    if (user && activeProfileId) return firebaseService.getMeals(user.uid, activeProfileId, dateKey);
    if (activeProfileId) return storageService.getMeals(dateKey, activeProfileId);
    return [];
  }, [user, activeProfileId]);
  const save = useCallback(async (dateKey: string, entries: MealEntry[]) => {
    if (user && activeProfileId) await firebaseService.saveMeals(user.uid, activeProfileId, dateKey, entries);
    else if (activeProfileId) storageService.saveMeals(dateKey, entries, activeProfileId);
  }, [user, activeProfileId]);
  const ready = !!activeProfileId;
  return useMemo(() => ({ load, save, ready }), [load, save, ready]);
}

/** Son kayıttaki kilo/boy/yaş ve tüm kilo kayıtları (eskiden yeniye). */
export function useBodyStats() {
  const { user, profile, activeProfileId, currentProfile } = useAuth();
  const [records, setRecords] = useState<{ date: string; weight: number; height?: number; age?: number }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        let list: any[] = [];
        if (user && activeProfileId) list = await firebaseService.getHealthRecords(user.uid, activeProfileId);
        else if (activeProfileId) list = storageService.getRecords(activeProfileId);
        const sorted = [...list].filter(r => r?.date).sort((a, b) => (a.date < b.date ? -1 : 1));
        if (!cancelled) setRecords(sorted);
      } catch (e) {
        console.error('Body data error:', e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [user, activeProfileId]);

  const body: BodyStats = useMemo(() => {
    const latest = records[records.length - 1];
    return {
      weight: latest?.weight || currentProfile?.initialWeight || profile?.initialWeight,
      height: latest?.height || currentProfile?.initialHeight || profile?.initialHeight,
      age: latest?.age || ageFrom(currentProfile?.birthDate || profile?.birthDate),
      gender: currentProfile?.gender || profile?.gender,
    };
  }, [records, currentProfile, profile]);

  return { body, records, loading };
}

/** Favoriler, son yenenler ve hedef ayarları. */
export function useNutritionSettings() {
  const { user, activeProfileId } = useAuth();
  const [settings, setSettings] = useState<NutritionSettings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const ref = useRef(settings);
  ref.current = settings;
  // Ayarlar yüklenene kadar yapılan değişiklikler bekler; yoksa varsayılanlar kaydedilip
  // hedef kilo / elle kalori / ürünler silinir. true = belge okunabildi.
  const loadRef = useRef<Promise<boolean>>(Promise.resolve(true));

  useEffect(() => {
    let cancelled = false;
    setLoaded(false);
    loadRef.current = (async () => {
      let stored: Partial<NutritionSettings> | null = null;
      let ok = true;
      try {
        if (user && activeProfileId) stored = await firebaseService.getNutritionSettings(user.uid, activeProfileId);
        else if (activeProfileId) stored = storageService.getNutritionSettings(activeProfileId);
      } catch (e) {
        ok = false;
        console.error('Nutrition settings error:', e);
      }
      // Eski sürümde telefonda tutulan elle hedefi taşı
      let legacyKcal: number | null = null;
      try {
        const v = localStorage.getItem(`fitlife_kcal_goal_${activeProfileId || 'local'}`);
        legacyKcal = v ? Number(v) : null;
      } catch { /* yoksay */ }
      if (!cancelled) {
        const next = {
          ...DEFAULT_SETTINGS,
          ...(stored || {}),
          favorites: stored?.favorites || [],
          recents: stored?.recents || [],
          customKcal: stored?.customKcal ?? legacyKcal ?? null,
        };
        ref.current = next;
        setSettings(next);
        setLoaded(true);
      }
      return ok;
    })();
    return () => { cancelled = true; };
  }, [user, activeProfileId]);

  const update = useCallback((patch: Partial<NutritionSettings> | ((s: NutritionSettings) => Partial<NutritionSettings>)) => {
    (async () => {
      const ok = await loadRef.current;
      const prev = ref.current;
      const delta = typeof patch === 'function' ? patch(prev) : patch;
      const next = { ...prev, ...delta };
      ref.current = next;
      setSettings(next);
      try {
        if (user && activeProfileId) {
          // Okunamadıysa tüm belgeyi ezme, yalnızca değişen alanları yaz
          if (ok) await firebaseService.saveNutritionSettings(user.uid, activeProfileId, next);
          else await firebaseService.patchNutritionSettings(user.uid, activeProfileId, delta);
        } else if (activeProfileId) storageService.saveNutritionSettings(next, activeProfileId);
        localStorage.removeItem(`fitlife_kcal_goal_${activeProfileId || 'local'}`);
      } catch (e) {
        console.error('Nutrition settings save error:', e);
      }
    })();
  }, [user, activeProfileId]);

  return { settings, update, loaded };
}

/** Vücut bilgisi + ayarlardan günlük hedefler. */
export function useNutritionGoals() {
  const { body, records, loading } = useBodyStats();
  const { settings, update, loaded } = useNutritionSettings();
  const goals = useMemo(() => computeGoals(body, settings), [body, settings]);
  return { goals, body, records, settings, update, loading: loading || !loaded };
}

/** Bir günün su miktarını (ml) okuyan/yazan fonksiyonlar. Ana sayfadaki su kartıyla aynı veri. */
export function useWaterStore() {
  const { user, activeProfileId } = useAuth();
  const load = useCallback(async (dateKey: string): Promise<number> => {
    if (user && activeProfileId) return firebaseService.getWaterIntake(user.uid, activeProfileId, dateKey);
    if (activeProfileId) return storageService.getWaterIntake(dateKey, activeProfileId);
    return 0;
  }, [user, activeProfileId]);
  const save = useCallback(async (dateKey: string, ml: number) => {
    if (user && activeProfileId) await firebaseService.updateWaterIntake(user.uid, activeProfileId, dateKey, ml);
    else if (activeProfileId) storageService.saveWaterIntake(dateKey, ml, activeProfileId);
  }, [user, activeProfileId]);
  const ready = !!activeProfileId;
  return useMemo(() => ({ load, save, ready }), [load, save, ready]);
}

/** Verilen günlerin öğün + su özetleri. `dates` değişince yeniden yükler. */
export function useNutritionRange(dates: Date[]) {
  const meals = useMealStore();
  const water = useWaterStore();
  const [days, setDays] = useState<DaySummary[] | null>(null);
  const keySig = dates.map(d => toDateKey(d)).join(',');

  useEffect(() => {
    if (!meals.ready) return;
    let cancelled = false;
    setDays(null);
    (async () => {
      const result = await Promise.all(dates.map(async d => {
        const k = toDateKey(d);
        const [m, w] = await Promise.all([meals.load(k).catch(() => []), water.load(k).catch(() => 0)]);
        return buildDay(d, m, w);
      }));
      if (!cancelled) setDays(result);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keySig, meals, water]);

  return days;
}
