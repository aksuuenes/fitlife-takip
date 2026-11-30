import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Droplet, Flame, Loader2, Scale, Target, TrendingDown, TrendingUp } from 'lucide-react';
import { useNutritionRange } from '../../hooks/useNutrition';
import {
  BodyStats, Goals, NutritionSettings, KCAL_PER_KG, actualWeeklyTrend, addDays, projectWeight, targetStreak, toDateKey,
} from '../../lib/nutrition';
import {
  DaySummary, DayStatus, PeriodStats, dayStatus, daysInMonth, periodStats, rangeDays, startOfMonth, startOfWeek,
  waterGoalFor, weightChange,
} from '../../lib/summaries';
import { MealType } from '../../types';

type Period = 'day' | 'week' | 'month';
const WEEKDAYS = ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'];
const MEAL_LABELS: Record<MealType, string> = { breakfast: 'Kahvaltı', lunch: 'Öğle', dinner: 'Akşam', snack: 'Ara öğün' };
const STATUS_BG: Record<DayStatus, string> = {
  on: 'bg-emerald-500 text-white',
  under: 'bg-amber-400 text-white',
  over: 'bg-rose-400 text-white',
  today: 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300',
  none: 'bg-slate-100 dark:bg-slate-800 text-slate-400',
};
const fmtL = (ml: number) => `${(ml / 1000).toFixed(1).replace('.', ',')} L`;
const card = 'bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 p-5';

export default function NutritionSummary({ goals, body, records, settings, onEditGoal, onOpenDay }: {
  goals: Goals;
  body: BodyStats;
  records: { date: string; weight: number }[];
  settings: NutritionSettings;
  onEditGoal: () => void;
  onOpenDay: (d: Date) => void;
}) {
  const [period, setPeriod] = useState<Period>('week');
  const [anchor, setAnchor] = useState(() => new Date());
  const todayKey = toDateKey(new Date());

  const { start, length } = useMemo(() => {
    if (period === 'day') return { start: new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate()), length: 1 };
    // Hafta: seçili günle biten son 7 gün (pazartesi günleri de dolu görünsün)
    if (period === 'week') return { start: addDays(new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate()), -6), length: 7 };
    return { start: startOfMonth(anchor), length: daysInMonth(anchor) };
  }, [period, anchor]);
  const end = addDays(start, length - 1);
  const dates = useMemo(() => rangeDays(start, length), [start, length]);
  const days = useNutritionRange(dates);
  const waterGoal = waterGoalFor(body.weight);
  const stats = useMemo(() => (days ? periodStats(days, goals, waterGoal) : null), [days, goals, waterGoal]);
  const isCurrent = toDateKey(end) >= todayKey;

  const shift = (dir: -1 | 1) => {
    const d = new Date(anchor);
    if (period === 'day') d.setDate(d.getDate() + dir);
    else if (period === 'week') d.setDate(d.getDate() + dir * 7);
    else { d.setDate(1); d.setMonth(d.getMonth() + dir); }
    if (toDateKey(d) > todayKey) return;
    setAnchor(d);
  };

  const label = period === 'day'
    ? (toDateKey(start) === todayKey ? 'Bugün' : start.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'short' }))
    : period === 'week'
      ? `${start.getDate()}${start.getMonth() !== end.getMonth() ? ' ' + start.toLocaleDateString('tr-TR', { month: 'short' }) : ''} – ${end.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })}`
      : start.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });

  return (
    <div className="space-y-4">
      {/* Dönem seçici */}
      <div className="space-y-2">
        <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-slate-900">
          {([['day', 'Gün'], ['week', 'Hafta'], ['month', 'Ay']] as const).map(([v, l]) => (
            <button key={v} onClick={() => { setPeriod(v); setAnchor(new Date()); }}
              className={`py-2 rounded-xl text-xs font-black transition-colors ${period === v ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'}`}>
              {l}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between">
          <button onClick={() => shift(-1)} className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 text-slate-500" aria-label="Önceki">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-black text-slate-800 dark:text-slate-100 capitalize">{label}</span>
          <button onClick={() => shift(1)} disabled={isCurrent} className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 text-slate-500 disabled:opacity-30" aria-label="Sonraki">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {!days || !stats ? (
        <div className={`${card} h-48 flex items-center justify-center`}><Loader2 className="w-5 h-5 text-emerald-500 animate-spin" /></div>
      ) : period === 'day' ? (
        <DayView day={days[0]} goals={goals} waterGoal={waterGoal} onOpen={() => onOpenDay(start)} />
      ) : (
        <>
          {period === 'week'
            ? <WeekChart days={days} start={start} goals={goals} onOpenDay={onOpenDay} streak={isCurrent ? targetStreak(days, goals) : null} />
            : <MonthCalendar days={days} start={start} length={length} goals={goals} onOpenDay={onOpenDay} />}
          <StatGrid stats={stats} goals={goals} waterGoal={waterGoal} weight={weightChange(records, start, end)} />
          {stats.loggedDays > 0 && <MacroAndMeals stats={stats} />}
          {period === 'month' && <WeeklyAverages days={days} goals={goals} />}
          {period === 'month' && stats.topFoods.length > 0 && <TopFoods stats={stats} />}
          {period === 'week' && isCurrent && (
            <WeightGoalCard body={body} records={records} settings={settings} goals={goals} onEditGoal={onEditGoal} />
          )}
        </>
      )}
    </div>
  );
}

/* ---------------- Gün ---------------- */

function DayView({ day, goals, waterGoal, onOpen }: { day: DaySummary; goals: Goals; waterGoal: number; onOpen: () => void }) {
  const status = dayStatus(day, goals);
  const pct = Math.min(100, Math.round((day.kcal / goals.kcal) * 100));
  const statusText: Record<DayStatus, string> = {
    on: 'Hedefte', under: 'Hedefin altında', over: 'Hedefin üstünde', today: 'Gün devam ediyor', none: 'Kayıt yok',
  };
  const macroKcal = day.protein * 4 + day.carbs * 4 + day.fat * 9 || 1;
  return (
    <>
      <div className={`${card} space-y-4`}>
        <div className="flex items-end justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-400">Alınan</p>
            <p className="text-3xl font-display font-black text-slate-900 dark:text-white tabular-nums">
              {day.kcal.toLocaleString('tr-TR')} <span className="text-sm text-slate-400">/ {goals.kcal} kcal</span>
            </p>
          </div>
          <span className={`text-[11px] font-black px-2.5 py-1 rounded-full ${STATUS_BG[status]}`}>{statusText[status]}</span>
        </div>
        <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div className={`h-full rounded-full ${status === 'over' ? 'bg-rose-400' : 'bg-emerald-500'}`} style={{ width: `${pct}%` }} />
        </div>

        {day.kcal > 0 && (
          <>
            <MacroBar p={Math.round((day.protein * 4 / macroKcal) * 100)} c={Math.round((day.carbs * 4 / macroKcal) * 100)} f={Math.round((day.fat * 9 / macroKcal) * 100)}
              grams={{ p: day.protein, c: day.carbs, f: day.fat }} />
            <MealBars values={day.byMeal} total={day.kcal} unit="kcal" />
          </>
        )}

        <WaterRow ml={day.water} goal={waterGoal} />
      </div>
      <button onClick={onOpen} className="w-full py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 text-sm font-black text-slate-600 dark:text-slate-300">
        Bu günün öğünlerini aç
      </button>
    </>
  );
}

/* ---------------- Hafta ---------------- */

function WeekChart({ days, start, goals, onOpenDay, streak }: {
  days: DaySummary[]; start: Date; goals: Goals; onOpenDay: (d: Date) => void; streak: number | null;
}) {
  const todayKey = toDateKey(new Date());
  const slots = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(start, i);
    return { date: d, key: toDateKey(d), day: days.find(x => x.key === toDateKey(d)) };
  });
  const maxKcal = Math.max(goals.kcal * 1.3, ...days.map(d => d.kcal), 1);
  return (
    <div className={card}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-display font-black text-slate-900 dark:text-white">Günlük kalori</h3>
        {streak !== null && (
          <span className={`flex items-center gap-1 text-xs font-black px-2.5 py-1 rounded-full ${streak > 0 ? 'bg-orange-50 dark:bg-orange-500/10 text-orange-500' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}`}>
            <Flame className="w-3.5 h-3.5" /> {streak} gün seri
          </span>
        )}
      </div>
      <div className="relative h-40 flex items-end gap-2">
        <div className="absolute inset-x-0 border-t-2 border-dashed border-emerald-300/70 dark:border-emerald-500/40" style={{ bottom: `${(goals.kcal / maxKcal) * 100}%` }}>
          <span className="absolute left-0 -top-4 text-[9px] font-black text-emerald-500 bg-white dark:bg-slate-900 pr-1">hedef {goals.kcal}</span>
        </div>
        {slots.map(s => {
          const kcal = s.day?.kcal || 0;
          const st = s.day ? dayStatus(s.day, goals) : 'none';
          const bar = { on: 'bg-emerald-500', under: 'bg-amber-400', over: 'bg-rose-400', today: 'bg-emerald-200 dark:bg-emerald-500/30', none: 'bg-slate-100 dark:bg-slate-800' }[st];
          return (
            <button key={s.key} disabled={!s.day} onClick={() => onOpenDay(s.date)} className="flex-1 h-full flex flex-col justify-end items-center gap-1" aria-label={`${s.date.toLocaleDateString('tr-TR')} günü`}>
              {kcal > 0 && <span className="text-[9px] font-bold text-slate-400 tabular-nums">{kcal}</span>}
              <div className={`w-full rounded-lg ${bar}`} style={{ height: kcal === 0 ? '4px' : `${Math.max((kcal / maxKcal) * 100, 4)}%` }} />
            </button>
          );
        })}
      </div>
      <div className="flex gap-2 mt-1.5">
        {slots.map(s => (
          <span key={s.key} className={`flex-1 text-center text-[10px] font-black ${s.key === todayKey ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>
            {s.key === todayKey ? 'Bugün' : WEEKDAYS[(s.date.getDay() + 6) % 7]}
          </span>
        ))}
      </div>
      <Legend />
    </div>
  );
}

function Legend() {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 mt-3 text-[10px] font-bold text-slate-400">
      <span className="flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-emerald-500" /> hedefte</span>
      <span className="flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-amber-400" /> az</span>
      <span className="flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-rose-400" /> fazla</span>
      <span className="flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-emerald-200 dark:bg-emerald-500/30" /> bugün</span>
    </div>
  );
}

/* ---------------- Ay ---------------- */

function MonthCalendar({ days, start, length, goals, onOpenDay }: {
  days: DaySummary[]; start: Date; length: number; goals: Goals; onOpenDay: (d: Date) => void;
}) {
  const lead = (start.getDay() + 6) % 7;
  const todayKey = toDateKey(new Date());
  return (
    <div className={card}>
      <h3 className="font-display font-black text-slate-900 dark:text-white mb-3">Takvim</h3>
      <div className="grid grid-cols-7 gap-1.5">
        {WEEKDAYS.map(w => <span key={w} className="text-center text-[10px] font-black text-slate-400">{w}</span>)}
        {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length }, (_, i) => {
          const d = addDays(start, i);
          const key = toDateKey(d);
          const day = days.find(x => x.key === key);
          const future = key > todayKey;
          const st: DayStatus = day ? dayStatus(day, goals) : 'none';
          return (
            <button key={key} disabled={future} onClick={() => onOpenDay(d)}
              className={`aspect-square rounded-xl flex flex-col items-center justify-center text-xs font-black ${future ? 'bg-transparent text-slate-300 dark:text-slate-700' : STATUS_BG[st]} ${key === todayKey ? 'ring-2 ring-emerald-500' : ''}`}>
              {d.getDate()}
              {day && day.water > 0 && !future && <Droplet className="w-2.5 h-2.5 opacity-70" />}
            </button>
          );
        })}
      </div>
      <Legend />
    </div>
  );
}

function WeeklyAverages({ days, goals }: { days: DaySummary[]; goals: Goals }) {
  const weeks = new Map<string, DaySummary[]>();
  for (const d of days) {
    const k = toDateKey(startOfWeek(d.date));
    weeks.set(k, [...(weeks.get(k) || []), d]);
  }
  const rows = [...weeks.entries()].map(([k, list]) => {
    const logged = list.filter(d => d.kcal > 0);
    const avg = logged.length ? Math.round(logged.reduce((s, d) => s + d.kcal, 0) / logged.length) : 0;
    const first = list[0].date, last = list[list.length - 1].date;
    const label = first.getDate() === last.getDate() ? `${first.getDate()}` : `${first.getDate()}–${last.getDate()}`;
    return { k, avg, label, logged: logged.length };
  });
  const max = Math.max(goals.kcal * 1.2, ...rows.map(r => r.avg), 1);
  return (
    <div className={card}>
      <h3 className="font-display font-black text-slate-900 dark:text-white mb-3">Haftalık ortalamalar</h3>
      <div className="space-y-2.5">
        {rows.map(r => (
          <div key={r.k} className="flex items-center gap-3">
            <span className="w-12 text-[11px] font-black text-slate-400 tabular-nums">{r.label}</span>
            <div className="flex-1 h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden relative">
              <div className={`h-full rounded-full ${r.avg > goals.kcal * 1.1 ? 'bg-rose-400' : 'bg-emerald-500'}`} style={{ width: `${(r.avg / max) * 100}%` }} />
              <div className="absolute top-0 bottom-0 w-0.5 bg-slate-400/60" style={{ left: `${(goals.kcal / max) * 100}%` }} />
            </div>
            <span className="w-20 text-right text-xs font-black text-slate-700 dark:text-slate-200 tabular-nums">{r.avg ? `${r.avg} kcal` : '—'}</span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[10px] text-slate-400">Dikey çizgi: günlük hedef ({goals.kcal} kcal). Ortalamaya yalnızca kayıt girilen günler katılır.</p>
    </div>
  );
}

function TopFoods({ stats }: { stats: PeriodStats }) {
  return (
    <div className={card}>
      <h3 className="font-display font-black text-slate-900 dark:text-white mb-3">En çok yediklerin</h3>
      <ol className="space-y-2">
        {stats.topFoods.map((f, i) => (
          <li key={f.name} className="flex items-center gap-3 text-sm">
            <span className="w-5 text-xs font-black text-slate-400">{i + 1}.</span>
            <span className="flex-1 font-bold text-slate-800 dark:text-slate-100 truncate">{f.name}</span>
            <span className="text-xs font-bold text-slate-400 tabular-nums">{f.count} kez · {Math.round(f.kcal)} kcal</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ---------------- Ortak parçalar ---------------- */

function StatGrid({ stats, goals, waterGoal, weight }: {
  stats: PeriodStats; goals: Goals; waterGoal: number; weight: { diff: number } | null;
}) {
  const items: { label: string; value: string; sub: string; tone?: string }[] = [
    { label: 'Ort. kalori', value: stats.avgKcal ? stats.avgKcal.toLocaleString('tr-TR') : '—', sub: `hedef ${goals.kcal}` },
    { label: 'Hedefte', value: `${stats.onTargetDays}/${stats.days}`, sub: 'gün' },
    { label: 'Ort. protein', value: stats.avgProtein ? `${stats.avgProtein} g` : '—', sub: `hedef ${goals.protein} g` },
    { label: 'Ort. su', value: stats.avgWater ? fmtL(stats.avgWater) : '—', sub: `hedef ${fmtL(waterGoal)}` },
    { label: 'Su hedefi', value: `${stats.waterGoalDays}/${stats.days}`, sub: 'gün' },
    {
      label: 'Kilo', value: weight ? `${weight.diff > 0 ? '+' : ''}${String(weight.diff).replace('.', ',')} kg` : '—',
      sub: weight ? 'bu dönemde' : 'en az 2 tartı gerekli',
      tone: weight ? (weight.diff < 0 ? 'text-emerald-600 dark:text-emerald-400' : weight.diff > 0 ? 'text-amber-600 dark:text-amber-400' : undefined) : undefined,
    },
  ];
  return (
    <div className="grid grid-cols-3 gap-2">
      {items.map(it => (
        <div key={it.label} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 p-3 text-center">
          <p className="text-[10px] font-black uppercase tracking-wide text-slate-400">{it.label}</p>
          <p className={`text-lg font-display font-black tabular-nums mt-0.5 ${it.tone || 'text-slate-900 dark:text-white'}`}>{it.value}</p>
          <p className="text-[10px] font-bold text-slate-400">{it.sub}</p>
        </div>
      ))}
    </div>
  );
}

function MacroAndMeals({ stats }: { stats: PeriodStats }) {
  return (
    <div className={`${card} space-y-4`}>
      <MacroBar p={stats.macroPct.protein} c={stats.macroPct.carbs} f={stats.macroPct.fat}
        grams={{ p: stats.avgProtein, c: stats.avgCarbs, f: stats.avgFat }} avg />
      <MealBars values={stats.mealPct} total={100} unit="%" />
    </div>
  );
}

function MacroBar({ p, c, f, grams, avg }: { p: number; c: number; f: number; grams: { p: number; c: number; f: number }; avg?: boolean }) {
  return (
    <div>
      <p className="text-xs font-black text-slate-700 dark:text-slate-200 mb-2">Kalorinin dağılımı{avg ? ' (ortalama)' : ''}</p>
      <div className="h-3 rounded-full overflow-hidden flex bg-slate-100 dark:bg-slate-800">
        <div className="bg-sky-500" style={{ width: `${p}%` }} />
        <div className="bg-amber-400" style={{ width: `${c}%` }} />
        <div className="bg-rose-400" style={{ width: `${f}%` }} />
      </div>
      <div className="grid grid-cols-3 mt-2 text-[11px] font-bold">
        <span className="text-sky-600 dark:text-sky-400">Protein %{p} · {grams.p} g</span>
        <span className="text-amber-600 dark:text-amber-400 text-center">Karb. %{c} · {grams.c} g</span>
        <span className="text-rose-500 text-right">Yağ %{f} · {grams.f} g</span>
      </div>
    </div>
  );
}

function MealBars({ values, total, unit }: { values: Record<MealType, number>; total: number; unit: 'kcal' | '%' }) {
  return (
    <div>
      <p className="text-xs font-black text-slate-700 dark:text-slate-200 mb-2">Öğünlere göre</p>
      <div className="space-y-1.5">
        {(Object.keys(MEAL_LABELS) as MealType[]).map(m => {
          const v = Math.round(values[m] || 0);
          const w = total ? (v / total) * 100 : 0;
          return (
            <div key={m} className="flex items-center gap-2">
              <span className="w-16 text-[11px] font-bold text-slate-500 dark:text-slate-400">{MEAL_LABELS[m]}</span>
              <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, w)}%` }} />
              </div>
              <span className="w-16 text-right text-[11px] font-black text-slate-600 dark:text-slate-300 tabular-nums">{unit === '%' ? `%${v}` : `${v} kcal`}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function WaterRow({ ml, goal }: { ml: number; goal: number }) {
  const pct = Math.min(100, Math.round((ml / goal) * 100));
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <p className="text-xs font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5"><Droplet className="w-3.5 h-3.5 text-sky-500" /> Su</p>
        <p className="text-xs font-black text-slate-600 dark:text-slate-300 tabular-nums">{fmtL(ml)} / {fmtL(goal)}</p>
      </div>
      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
        <div className="h-full rounded-full bg-sky-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/* ---------------- Kilo hedefi kartı ---------------- */

function WeightGoalCard({ body, records, settings, goals, onEditGoal }: {
  body: BodyStats; records: { date: string; weight: number }[]; settings: NutritionSettings; goals: Goals; onEditGoal: () => void;
}) {
  const trend = useMemo(() => actualWeeklyTrend(records), [records]);

  if (!settings.targetWeight || !body.weight) {
    return (
      <button onClick={onEditGoal}
        className="w-full bg-white dark:bg-slate-900 rounded-3xl border border-dashed border-slate-200 dark:border-slate-700 p-5 flex items-center gap-3 text-left active:scale-[0.99] transition-transform">
        <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0"><Scale className="w-5 h-5" /></div>
        <div>
          <p className="font-display font-black text-slate-900 dark:text-white">Kilo hedefi belirle</p>
          <p className="text-xs text-slate-400">Ne zaman ulaşacağını ve günlük kaloriyi hesaplayalım</p>
        </div>
      </button>
    );
  }

  const target = settings.targetWeight;
  const planRate = settings.weeklyRate || 0.5;
  // Kalori alt sınıra dayandıysa gerçek hız daha yavaş
  const rate = goals.direction === 'lose' ? Math.min(planRate, Math.max(0.05, ((goals.tdee - goals.kcal) * 7) / KCAL_PER_KG)) : planRate;
  const capped = rate < planRate - 0.02;
  const p = projectWeight(body.weight, target, planRate, settings.startWeight);
  const pReal = capped ? projectWeight(body.weight, target, rate, settings.startWeight) : null;
  const fmtRate = (r: number) => String(Math.round(r * 100) / 100).replace('.', ',');
  const start = settings.startWeight ?? body.weight;
  const wantLose = target < start;
  const trendGood = trend !== null && (wantLose ? trend < -0.05 : trend > 0.05);
  const trendEta = trendGood && !p.done ? addDays(new Date(), Math.ceil((Math.abs(p.remaining) / Math.abs(trend!)) * 7)) : null;
  const fmt = (d: Date) => d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div className={`${card} space-y-4`}>
      <div className="flex items-center justify-between">
        <h3 className="font-display font-black text-slate-900 dark:text-white flex items-center gap-2"><Target className="w-4 h-4 text-emerald-500" /> Kilo hedefi</h3>
        <button onClick={onEditGoal} className="text-[11px] font-black text-emerald-600 dark:text-emerald-400">Düzenle</button>
      </div>

      <div>
        <div className="flex justify-between items-end mb-1.5">
          <div><p className="text-[10px] font-bold text-slate-400">Başlangıç</p><p className="text-sm font-black text-slate-500 tabular-nums">{start} kg</p></div>
          <div className="text-center"><p className="text-[10px] font-bold text-slate-400">Şu an</p><p className="text-2xl font-display font-black text-slate-900 dark:text-white tabular-nums">{body.weight} kg</p></div>
          <div className="text-right"><p className="text-[10px] font-bold text-slate-400">Hedef</p><p className="text-sm font-black text-emerald-600 dark:text-emerald-400 tabular-nums">{target} kg</p></div>
        </div>
        <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-lime-400 transition-all" style={{ width: `${p.progress}%` }} />
        </div>
        <p className="mt-1 text-right text-[10px] font-black text-slate-400">%{p.progress} tamamlandı</p>
      </div>

      {p.done ? (
        <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">🎉 Hedefine ulaştın! Kilonu korumak için günlük {goals.kcal} kcal civarında kal.</p>
      ) : (
        <div className="space-y-2 text-sm">
          <Row icon={wantLose ? TrendingDown : TrendingUp} label={`Plana göre (haftada ${fmtRate(planRate)} kg)`} value={fmt(p.eta)} />
          {pReal && (
            <Row icon={TrendingDown} label={`${goals.kcal} kcal ile gerçekçi (haftada ${fmtRate(rate)} kg)`} value={fmt(pReal.eta)} muted />
          )}
          {trend !== null && (
            <Row icon={trend < 0 ? TrendingDown : TrendingUp}
              label={`Gerçek gidişat: haftada ${trend > 0 ? '+' : ''}${String(trend).replace('.', ',')} kg`}
              value={trendEta ? fmt(trendEta) : 'hedefe doğru değil'} muted={!trendEta} />
          )}
          {trend === null && (
            <p className="text-[11px] text-slate-400">Gerçek gidişatı görmek için en az bir hafta arayla iki kilo kaydı gir.</p>
          )}
        </div>
      )}
    </div>
  );
}

function Row({ icon: Icon, label, value, muted }: { icon: React.ElementType; label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <Icon className={`w-4 h-4 shrink-0 ${muted ? 'text-slate-300' : 'text-emerald-500'}`} />
      <span className="flex-1 text-xs text-slate-500 dark:text-slate-400">{label}</span>
      <span className={`text-xs font-black ${muted ? 'text-slate-400' : 'text-slate-800 dark:text-slate-100'}`}>{value}</span>
    </div>
  );
}
