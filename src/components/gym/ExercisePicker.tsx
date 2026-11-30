import React, { useMemo, useState } from 'react';
import { Search, Plus, X } from 'lucide-react';
import BottomSheet from '../ui/BottomSheet';
import ExerciseAnim from './anim/ExerciseAnim';
import { hasAnim } from './anim/specs';
import { EQUIPMENT_LABELS, GYM_EXERCISES, GymExercise, MUSCLE_LABELS, MuscleGroup, searchGymExercises } from '../../lib/gymExercises';

/** Salon hareketi seçme sayfası: arama, bölge filtresi ve listede olmayanı adıyla ekleme. */
export default function ExercisePicker({ title = 'Hareket ekle', custom = [], onPick, onAddCustom, onClose }: {
  title?: string;
  custom?: GymExercise[];
  onPick: (ex: GymExercise) => void;
  onAddCustom: (name: string, group: MuscleGroup) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState('');
  const [group, setGroup] = useState<MuscleGroup | 'all'>('all');
  const all = useMemo(() => [...custom, ...GYM_EXERCISES], [custom]);
  const list = useMemo(() => {
    const base = searchGymExercises(q, all);
    return group === 'all' ? base : base.filter(e => e.group === group);
  }, [q, group, all]);

  return (
    <BottomSheet onClose={onClose} className="h-[85vh]">
      <div className="px-5 pt-5 pb-3 space-y-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-display font-black text-slate-900 dark:text-white">{title}</h3>
          <button onClick={onClose} className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Kapat"><X className="w-5 h-5" /></button>
        </div>
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Hareket ara (örn. bench, squat)"
            className="w-full pl-10 pr-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none font-medium" />
        </div>
        <div className="flex gap-1.5 overflow-x-auto -mx-5 px-5 pb-1 no-scrollbar">
          {(['all', ...Object.keys(MUSCLE_LABELS)] as (MuscleGroup | 'all')[]).map(g => (
            <button key={g} onClick={() => setGroup(g)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold border ${group === g ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'}`}>
              {g === 'all' ? 'Tümü' : MUSCLE_LABELS[g]}
            </button>
          ))}
        </div>
      </div>
      <ul className="flex-1 overflow-y-auto px-2 py-2">
        {list.map(ex => (
          <li key={ex.id}>
            <button onClick={() => onPick(ex)} className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-3">
              <span className="w-12 h-12 shrink-0 rounded-xl bg-slate-50 dark:bg-slate-100 border border-slate-100 dark:border-slate-200 overflow-hidden">
                {hasAnim(ex.id) && <ExerciseAnim id={ex.id} still={0.6} className="w-full h-full" />}
              </span>
              <span className="flex-1 min-w-0">
                <span className="block font-bold text-slate-800 dark:text-slate-100 truncate">{ex.name}</span>
                <span className="block text-xs text-slate-400">{MUSCLE_LABELS[ex.group]} · {EQUIPMENT_LABELS[ex.equipment]}</span>
              </span>
              <Plus className="w-4 h-4 text-slate-400" />
            </button>
          </li>
        ))}
        {q.trim().length > 1 && (
          <li className="px-3 py-3">
            <button onClick={() => onAddCustom(q.trim(), group === 'all' ? 'gogus' : group)}
              className="w-full py-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-600 dark:text-slate-300">
              “{q.trim()}” adıyla yeni hareket ekle
            </button>
          </li>
        )}
      </ul>
    </BottomSheet>
  );
}
