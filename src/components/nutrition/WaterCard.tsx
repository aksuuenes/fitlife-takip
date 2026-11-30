import React, { useEffect, useState } from 'react';
import { CheckCircle2, Droplet, Minus, Plus } from 'lucide-react';
import { useWaterStore } from '../../hooks/useNutrition';
import { toDateKey } from '../../lib/nutrition';
import { waterGoalFor } from '../../lib/summaries';

const GLASS = 200;

/** Beslenme günlüğündeki su satırı. Ana sayfadaki su kartıyla aynı veriyi (water/{tarih}) kullanır. */
export default function WaterCard({ date, weight }: { date: Date; weight?: number }) {
  const store = useWaterStore();
  const key = toDateKey(date);
  const [ml, setMl] = useState<number | null>(null);
  const goal = waterGoalFor(weight);

  useEffect(() => {
    if (!store.ready) return;
    let cancelled = false;
    setMl(null);
    store.load(key).then(v => { if (!cancelled) setMl(v || 0); }).catch(() => { if (!cancelled) setMl(0); });
    return () => { cancelled = true; };
  }, [store, key]);

  const change = (delta: number) => {
    if (ml === null) return;
    const next = Math.max(0, Math.min(10000, ml + delta));
    setMl(next);
    store.save(key, next).catch(err => console.error('Su kaydedilemedi:', err));
  };

  const value = ml ?? 0;
  const pct = Math.min(100, Math.round((value / goal) * 100));
  const done = value >= goal;

  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 p-4 flex items-center gap-3">
      <div className="w-11 h-11 rounded-2xl bg-sky-50 dark:bg-sky-500/10 text-sky-500 flex items-center justify-center shrink-0">
        {done ? <CheckCircle2 className="w-5 h-5 text-emerald-500" /> : <Droplet className="w-5 h-5" />}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline justify-between gap-2">
          <p className="font-display font-black text-slate-900 dark:text-white">Su</p>
          <p className="text-xs font-black text-slate-500 dark:text-slate-400 tabular-nums">
            {ml === null ? '…' : `${(value / 1000).toFixed(1).replace('.', ',')}`} / {(goal / 1000).toFixed(1).replace('.', ',')} L
          </p>
        </div>
        <div className="h-2 mt-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div className="h-full rounded-full bg-sky-500 transition-all" style={{ width: `${pct}%` }} />
        </div>
        <p className="text-[10px] font-bold text-slate-400 mt-1">{Math.floor(value / GLASS)} bardak · 1 bardak {GLASS} ml</p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button onClick={() => change(-GLASS)} disabled={!value} aria-label="1 bardak çıkar"
          className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center disabled:opacity-30">
          <Minus className="w-4 h-4" />
        </button>
        <button onClick={() => change(GLASS)} aria-label="1 bardak ekle"
          className="h-9 px-3 rounded-xl bg-emerald-600 active:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1">
          <Plus className="w-3.5 h-3.5" /> {GLASS} ml
        </button>
      </div>
    </div>
  );
}
