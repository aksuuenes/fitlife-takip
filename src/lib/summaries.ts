// Beslenme özetleri (Özet sekmesi ve Raporlar aynı hesapları kullanır).
import { MealEntry, MealType } from '../types';
import { Goals, addDays, dayOnTarget, sumEntries, toDateKey } from './nutrition';

export interface DaySummary {
  key: string;
  date: Date;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  /** ml */
  water: number;
  byMeal: Record<MealType, number>;
  entries: MealEntry[];
}

/** Kilo başına günlük su hedefi (35 ml/kg, 100 ml'ye yuvarlı). */
export const waterGoalFor = (weight?: number) => {
  const g = Math.round(((weight || 70) * 35) / 100) * 100;
  return g > 0 ? g : 2500;
};

export function buildDay(date: Date, entries: MealEntry[], water: number): DaySummary {
  const t = sumEntries(entries);
  const byMeal: Record<MealType, number> = { breakfast: 0, lunch: 0, dinner: 0, snack: 0, dessert: 0 };
  for (const e of entries) byMeal[e.meal] = (byMeal[e.meal] || 0) + (e.kcal || 0);
  return {
    key: toDateKey(date), date, entries, water: water || 0,
    kcal: Math.round(t.kcal), protein: Math.round(t.protein), carbs: Math.round(t.carbs), fat: Math.round(t.fat),
    byMeal,
  };
}

/** Pazartesi başlangıçlı hafta. */
export function startOfWeek(d: Date) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dow = (x.getDay() + 6) % 7; // Pzt=0
  return addDays(x, -dow);
}
export const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
export const daysInMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();

/** Bir aralığın gün listesi (gelecekteki günler hariç). */
export function rangeDays(from: Date, count: number): Date[] {
  const today = toDateKey(new Date());
  const out: Date[] = [];
  for (let i = 0; i < count; i++) {
    const d = addDays(from, i);
    if (toDateKey(d) > today) break;
    out.push(d);
  }
  return out;
}

export interface PeriodStats {
  days: number;
  loggedDays: number;
  avgKcal: number;
  avgProtein: number;
  avgCarbs: number;
  avgFat: number;
  onTargetDays: number;
  /** Makroların kaloriye oranı (%) */
  macroPct: { protein: number; carbs: number; fat: number };
  /** ml, yalnızca su girilen günler */
  avgWater: number;
  waterGoalDays: number;
  waterLoggedDays: number;
  /** Öğünlerin toplam kaloriye oranı (%) */
  mealPct: Record<MealType, number>;
  topFoods: { name: string; count: number; kcal: number }[];
}

export function periodStats(days: DaySummary[], goals: Goals, waterGoal: number): PeriodStats {
  // Bugün henüz bitmediği için ortalamalara katma (bugün tek kayıtlı gün değilse)
  const todayKey = toDateKey(new Date());
  const finished = days.filter(d => d.key !== todayKey);
  const base = finished.some(d => d.kcal > 0) ? finished : days;
  const logged = base.filter(d => d.kcal > 0);
  const n = logged.length || 1;
  const sum = (f: (d: DaySummary) => number) => logged.reduce((s, d) => s + f(d), 0);

  const p = sum(d => d.protein) * 4, c = sum(d => d.carbs) * 4, fa = sum(d => d.fat) * 9;
  const macroTotal = p + c + fa || 1;

  const totalKcal = sum(d => d.kcal) || 1;
  const mealPct = { breakfast: 0, lunch: 0, dinner: 0, snack: 0, dessert: 0 } as Record<MealType, number>;
  for (const k of Object.keys(mealPct) as MealType[]) mealPct[k] = Math.round((sum(d => d.byMeal[k]) / totalKcal) * 100);

  const waterDays = days.filter(d => d.water > 0);
  const foods = new Map<string, { name: string; count: number; kcal: number }>();
  for (const d of days) for (const e of d.entries) {
    const key = e.foodId || e.name.toLocaleLowerCase('tr-TR');
    const cur = foods.get(key) || { name: e.name, count: 0, kcal: 0 };
    cur.count++; cur.kcal += e.kcal || 0;
    foods.set(key, cur);
  }

  return {
    days: days.length,
    loggedDays: days.filter(d => d.kcal > 0).length,
    avgKcal: logged.length ? Math.round(sum(d => d.kcal) / n) : 0,
    avgProtein: logged.length ? Math.round(sum(d => d.protein) / n) : 0,
    avgCarbs: logged.length ? Math.round(sum(d => d.carbs) / n) : 0,
    avgFat: logged.length ? Math.round(sum(d => d.fat) / n) : 0,
    onTargetDays: days.filter(d => dayOnTarget(d.kcal, goals)).length,
    macroPct: { protein: Math.round((p / macroTotal) * 100), carbs: Math.round((c / macroTotal) * 100), fat: Math.round((fa / macroTotal) * 100) },
    avgWater: waterDays.length ? Math.round(waterDays.reduce((s, d) => s + d.water, 0) / waterDays.length) : 0,
    waterGoalDays: days.filter(d => d.water >= waterGoal).length,
    waterLoggedDays: waterDays.length,
    mealPct,
    topFoods: [...foods.values()].sort((a, b) => b.count - a.count || b.kcal - a.kcal).slice(0, 5),
  };
}

/** Kayıt tarihinin yerel gün anahtarı. Kayıtlar UTC ISO metni olarak tutulur; ilk 10 karakter
 *  gece 00–03 arası önceki günü verir. Sadece tarih içeren (YYYY-MM-DD) değerler olduğu gibi kalır. */
export function recordDayKey(date: string): string {
  if (date.length <= 10) return date;
  const d = new Date(date);
  return Number.isNaN(d.getTime()) ? date.slice(0, 10) : toDateKey(d);
}

/** Aralıktaki ilk ve son kilo kaydı arasındaki değişim. */
export function weightChange(records: { date: string; weight: number }[], from: Date, to: Date) {
  const a = toDateKey(from), b = toDateKey(to);
  const inRange = records.filter(r => r.weight > 0 && recordDayKey(r.date) >= a && recordDayKey(r.date) <= b)
    .sort((x, y) => (x.date < y.date ? -1 : 1));
  if (inRange.length < 2) return null;
  return { from: inRange[0].weight, to: inRange[inRange.length - 1].weight, diff: Math.round((inRange[inRange.length - 1].weight - inRange[0].weight) * 10) / 10 };
}

export type DayStatus = 'none' | 'on' | 'under' | 'over' | 'today';
export function dayStatus(d: DaySummary, goals: Goals): DayStatus {
  if (d.kcal <= 0) return d.key === toDateKey(new Date()) ? 'today' : 'none';
  if (dayOnTarget(d.kcal, goals)) return 'on';
  if (d.key === toDateKey(new Date())) return 'today';
  return d.kcal > goals.kcal ? 'over' : 'under';
}

/** Aralıktaki kilo kayıtlarından doğrusal eğim (kg/gün). En az 2 kayıt ve 10 gün aralık gerekir. */
export function weightSlope(records: { date: string; weight: number }[], from: Date, to: Date) {
  const a = toDateKey(from), b = toDateKey(to);
  const pts = records
    .filter(r => r.weight > 0 && recordDayKey(r.date) >= a && recordDayKey(r.date) <= b)
    .map(r => ({ t: new Date(recordDayKey(r.date) + 'T12:00:00').getTime() / 86400000, w: r.weight }))
    .filter(p => Number.isFinite(p.t));
  if (pts.length < 2) return null;
  const span = Math.max(...pts.map(p => p.t)) - Math.min(...pts.map(p => p.t));
  if (span < 10) return null;
  const mt = pts.reduce((s, p) => s + p.t, 0) / pts.length;
  const mw = pts.reduce((s, p) => s + p.w, 0) / pts.length;
  const num = pts.reduce((s, p) => s + (p.t - mt) * (p.w - mw), 0);
  const den = pts.reduce((s, p) => s + (p.t - mt) ** 2, 0);
  return den ? { perDay: num / den, points: pts.length, span: Math.round(span) } : null;
}

/** Girilen kalori + kilo değişiminden gerçek günlük harcama tahmini (kcal). */
export function adaptiveTdee(avgIntake: number, loggedDays: number, slope: { perDay: number } | null) {
  if (!slope || loggedDays < 10 || avgIntake <= 0) return null;
  const est = Math.round((avgIntake - slope.perDay * 7700) / 10) * 10;
  return est > 800 && est < 6000 ? est : null;
}

/** Koşula uyan ve kayıt girilmiş günlerin ortalama kalorisi. */
export function avgKcalWhere(days: DaySummary[], pred: (d: DaySummary) => boolean) {
  const list = days.filter(d => d.kcal > 0 && d.key !== toDateKey(new Date()) && pred(d));
  return list.length ? { avg: Math.round(list.reduce((s, d) => s + d.kcal, 0) / list.length), n: list.length } : null;
}

/** Bugünle biten son n gün. */
export function lastPeriodDays(n: number): Date[] {
  const t = new Date();
  const today = new Date(t.getFullYear(), t.getMonth(), t.getDate());
  return Array.from({ length: n }, (_, i) => addDays(today, i - n + 1));
}
