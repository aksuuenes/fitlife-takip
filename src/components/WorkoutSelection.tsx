import React, { Suspense, lazy, useState } from 'react';
import { Dumbbell, Home, Loader2, TrendingUp } from 'lucide-react';
import GymHome from './gym/GymHome';
// Ev ve İlerleme sekmeleri yalnızca açıldığında yüklenir
const HomeWorkouts = lazy(() => import('./gym/HomeWorkouts'));
const GymProgress = lazy(() => import('./gym/GymProgress'));

type Tab = 'gym' | 'home' | 'progress';
const TAB_KEY = 'fitlife_workout_tab';

/** Antrenman: Salon (set/tekrar/kg kaydı, programlar), Ev (süreli akışlar), İlerleme. */
export default function WorkoutSelection() {
  const [tab, setTab] = useState<Tab>(() => {
    const t = localStorage.getItem(TAB_KEY);
    return t === 'home' || t === 'progress' ? t : 'gym';
  });
  const select = (t: Tab) => { setTab(t); try { localStorage.setItem(TAB_KEY, t); } catch { /* yok say */ } };

  return (
    <div className="max-w-2xl mx-auto space-y-5 pb-8">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-2xl bg-emerald-500 flex items-center justify-center text-white">
          <Dumbbell className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-2xl font-display font-black tracking-tight text-slate-900 dark:text-white">Antrenman</h1>
          <p className="text-xs text-slate-400 dark:text-slate-500 font-medium">Salonda set set kaydet, evde süreyle çalış</p>
        </div>
      </div>

      <div role="tablist" className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
        {([
          ['gym', 'Salon', Dumbbell],
          ['home', 'Ev', Home],
          ['progress', 'İlerleme', TrendingUp],
        ] as const).map(([v, label, Icon]) => (
          <button key={v} role="tab" aria-selected={tab === v} onClick={() => select(v)}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-black transition-colors ${tab === v ? 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-sm' : 'text-slate-500'}`}>
            <Icon className="w-3.5 h-3.5" /> {label}
          </button>
        ))}
      </div>

      {tab === 'gym' && <GymHome />}
      <Suspense fallback={<div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-emerald-500" /></div>}>
        {tab === 'home' && <HomeWorkouts />}
        {tab === 'progress' && <GymProgress />}
      </Suspense>
    </div>
  );
}
