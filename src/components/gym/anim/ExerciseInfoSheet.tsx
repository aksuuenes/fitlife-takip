import React, { useCallback, useState } from 'react';
import { Pause, Play, Gauge, X } from 'lucide-react';
import BottomSheet from '../../ui/BottomSheet';
import ExerciseAnim from './ExerciseAnim';
import { MUSCLE_TR, animFor } from './specs';

/** Hareketin animasyonu, çalışan kaslar ve yapılışı. */
export default function ExerciseInfoSheet({ id, name, onClose }: { id: string; name: string; onClose: () => void }) {
  const spec = animFor(id);
  const [paused, setPaused] = useState(false);
  const [slow, setSlow] = useState(false);
  const [phase, setPhase] = useState<[string, string]>(['Hazır', '']);
  const onPhase = useCallback((p: string, b: string) => setPhase([p, b]), []);
  if (!spec) return null;
  return (
    <BottomSheet onClose={onClose}>
      <div className="px-5 pt-5 pb-5 space-y-4 overflow-y-auto">
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <h3 className="text-xl font-display font-black text-slate-900 dark:text-white">{name}</h3>
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {spec.muscles.map(m => (
                <span key={m} className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">{MUSCLE_TR[m]}</span>
              ))}
            </div>
          </div>
          <button onClick={onClose} className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Kapat"><X className="w-5 h-5" /></button>
        </div>

        <div className="relative rounded-2xl bg-slate-50 dark:bg-slate-100 border border-slate-100 dark:border-slate-200 overflow-hidden">
          <ExerciseAnim id={id} paused={paused} speed={slow ? 0.4 : 1} onPhase={onPhase} className="w-full h-64 block" />
          <div className="absolute left-3 top-3 px-2.5 py-1 rounded-lg bg-white/90 text-slate-800 text-sm font-bold">{phase[0]}</div>
          {phase[1] && <div className="absolute right-3 top-3 px-2.5 py-1 rounded-lg bg-white/90 text-slate-500 text-xs font-bold">{phase[1]}</div>}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => setPaused(p => !p)} className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 font-bold text-sm flex items-center justify-center gap-2 text-slate-700 dark:text-slate-200">
            {paused ? <><Play className="w-4 h-4" /> Oynat</> : <><Pause className="w-4 h-4" /> Durdur</>}
          </button>
          <button onClick={() => setSlow(s => !s)} aria-pressed={slow} className={`h-11 rounded-xl border font-bold text-sm flex items-center justify-center gap-2 ${slow ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400' : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'}`}>
            <Gauge className="w-4 h-4" /> Yavaş çekim
          </button>
        </div>

        <ol className="space-y-2">
          {spec.steps.map((s, i) => (
            <li key={i} className="flex gap-3 text-sm text-slate-600 dark:text-slate-300">
              <span className="w-6 h-6 shrink-0 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-black flex items-center justify-center text-slate-500">{i + 1}</span>
              <span className="pt-0.5">{s}</span>
            </li>
          ))}
        </ol>
      </div>
    </BottomSheet>
  );
}
