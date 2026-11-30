import React, { useState } from 'react';
import { Minus, Plus, Trash2, X } from 'lucide-react';
import { MealEntry, MealType } from '../../types';
import { servingsText, unitStep } from '../../lib/turkishFoods';
import { round1 } from '../../lib/nutrition';
import BottomSheet from '../ui/BottomSheet';

const MEAL_LABELS: { type: MealType; label: string }[] = [
  { type: 'breakfast', label: 'Kahvaltı' },
  { type: 'lunch', label: 'Öğle' },
  { type: 'dinner', label: 'Akşam' },
  { type: 'snack', label: 'Ara Öğün' },
];

/** Eklenmiş bir besinin miktarını / öğününü değiştirir ya da siler. Değerler miktarla orantılı ölçeklenir. */
export default function EditEntrySheet({ entry, onSave, onDelete, onClose }: {
  entry: MealEntry;
  onSave: (next: MealEntry) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const base = entry.servings > 0 ? entry.servings : 1;
  const step = unitStep(entry.unit);
  const [servings, setServings] = useState(base);
  const [text, setText] = useState(String(base).replace('.', ','));
  const [meal, setMeal] = useState<MealType>(entry.meal);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const ratio = servings / base;
  const scaled = {
    kcal: entry.kcal * ratio,
    protein: entry.protein * ratio,
    carbs: entry.carbs * ratio,
    fat: entry.fat * ratio,
  };
  const valid = servings > 0;
  const changed = servings !== base || meal !== entry.meal;

  const setValue = (n: number) => {
    const v = Math.max(step, Math.round(n / step) * step);
    setServings(v);
    setText(String(v).replace('.', ','));
  };

  const onType = (raw: string) => {
    setText(raw);
    const n = parseFloat(raw.replace(',', '.'));
    setServings(Number.isFinite(n) && n > 0 ? Math.min(n, 99) : 0);
  };

  const save = () => {
    if (!valid) return;
    onSave({
      ...entry,
      meal,
      servings: Math.round(servings * 100) / 100,
      kcal: Math.round(scaled.kcal),
      protein: round1(scaled.protein),
      carbs: round1(scaled.carbs),
      fat: round1(scaled.fat),
    });
  };

  return (
    <BottomSheet onClose={onClose}>
      <div className="overflow-y-auto p-5 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-lg font-display font-black text-slate-900 dark:text-white truncate">{entry.name}</h3>
            <p className="text-xs text-slate-400">1 birim: {entry.portion}</p>
          </div>
          <button onClick={onClose} className="p-2 -m-1 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Kapat">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div>
          <p className="text-xs font-bold text-slate-500 mb-2">Miktar</p>
          <div className="flex items-center gap-3">
            <button onClick={() => setValue(servings - step)} disabled={servings <= step}
              className="w-11 h-11 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 disabled:opacity-30" aria-label="Azalt">
              <Minus className="w-4 h-4" />
            </button>
            <input value={text} onChange={e => onType(e.target.value)} onBlur={() => valid && setValue(servings)}
              inputMode="decimal" aria-label="Miktar"
              className="flex-1 h-11 text-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-black text-slate-900 dark:text-white tabular-nums" />
            <button onClick={() => setValue(servings + step)}
              className="w-11 h-11 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300" aria-label="Artır">
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-400 text-center">{valid ? servingsText(servings, entry.unit, entry.portion) : 'Geçerli bir miktar gir'}</p>
        </div>

        <div>
          <p className="text-xs font-bold text-slate-500 mb-2">Öğün</p>
          <div className="grid grid-cols-4 gap-1.5">
            {MEAL_LABELS.map(m => (
              <button key={m.type} onClick={() => setMeal(m.type)}
                className={`h-9 rounded-xl text-xs font-bold border transition-colors ${meal === m.type
                  ? 'bg-emerald-500 border-emerald-500 text-white'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'}`}>
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2 rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-3 text-center">
          <div><p className="text-base font-black text-slate-900 dark:text-white tabular-nums">{Math.round(scaled.kcal)}</p><p className="text-[11px] text-slate-400">kcal</p></div>
          <div><p className="text-base font-black text-slate-900 dark:text-white tabular-nums">{round1(scaled.protein)}</p><p className="text-[11px] text-slate-400">Protein</p></div>
          <div><p className="text-base font-black text-slate-900 dark:text-white tabular-nums">{round1(scaled.carbs)}</p><p className="text-[11px] text-slate-400">Karb.</p></div>
          <div><p className="text-base font-black text-slate-900 dark:text-white tabular-nums">{round1(scaled.fat)}</p><p className="text-[11px] text-slate-400">Yağ</p></div>
        </div>

        <div className="flex gap-2">
          <button onClick={() => (confirmDelete ? onDelete() : setConfirmDelete(true))}
            className={`h-12 px-4 rounded-xl text-sm font-bold flex items-center gap-1.5 transition-colors ${confirmDelete
              ? 'bg-rose-500 text-white'
              : 'border border-slate-200 dark:border-slate-700 text-rose-500'}`}>
            <Trash2 className="w-4 h-4" /> {confirmDelete ? 'Emin misin? Sil' : 'Sil'}
          </button>
          <button onClick={save} disabled={!valid || !changed}
            className="flex-1 h-12 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold disabled:opacity-40">
            Kaydet
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
