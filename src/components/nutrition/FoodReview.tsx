import React from 'react';
import { Check, Minus, Plus } from 'lucide-react';
import type { MealType } from '../../types';
import type { PhotoFoodItem } from '../../services/aiService';
import { FoodItem, portionAmount, servingsText, unitStep } from '../../lib/turkishFoods';

export const MEAL_LABEL: Record<MealType, string> = { breakfast: 'Kahvaltı', lunch: 'Öğle', dinner: 'Akşam', snack: 'Ara öğün', dessert: 'Tatlı' };

/** Fotoğraftan ya da sesten tahmin edilen, kullanıcının kontrol edeceği kalem. `meal` yalnızca sesle eklemede dolu. */
export type ReviewItem = PhotoFoodItem & { key: string; checked: boolean; baseServings: number; aiServings: number; personalized: boolean; food?: FoodItem; meal?: MealType };

/** Kişisel porsiyon hafızası yalnızca hacimle ölçülen porsiyonlar için (kase, tabak, porsiyon, avuç). */
export const learnable = (food: FoodItem) => unitStep(food.unit) < 1 && !/\badet\b/i.test(food.portion);

export function scaleItem(it: ReviewItem) {
  if (it.food) {
    return {
      kcal: it.food.kcal * it.servings, protein: it.food.protein * it.servings,
      carbs: it.food.carbs * it.servings, fat: it.food.fat * it.servings, sugar: it.food.sugar * it.servings as number | undefined,
    };
  }
  const k = it.baseServings > 0 ? it.servings / it.baseServings : 1;
  return { kcal: it.kcal * k, protein: it.protein * k, carbs: it.carbs * k, fat: it.fat * k, sugar: it.sugar != null ? it.sugar * k : undefined };
}

/** Tahmin edilen kalemlerin kontrol listesi: seç/kaldır, miktarı − / + ile değiştir. */
export function FoodReviewList({ items, onUpdate: update }: { items: ReviewItem[]; onUpdate: (key: string, patch: Partial<ReviewItem>) => void }) {
  return (
    <ul className="space-y-2">
      {items.map(it => {
        const v = scaleItem(it);
        const unsure = it.confidence === 'düşük';
        const portionText = it.food ? it.food.portion : it.portion;
        const amt = portionAmount(portionText);
        const amountFactor = it.food ? it.servings : it.baseServings > 0 ? it.servings / it.baseServings : 1;
        return (
          <li key={it.key} className={`rounded-2xl border p-3 transition-opacity ${!it.checked ? 'border-slate-100 dark:border-slate-800 opacity-50' : unsure ? 'border-amber-300 dark:border-amber-500/40 bg-amber-50/50 dark:bg-amber-500/5' : 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/40 dark:bg-emerald-500/5'}`}>
           <div className="flex items-center gap-2.5">
            <button onClick={() => update(it.key, { checked: !it.checked })}
              className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${it.checked ? 'bg-emerald-500 text-white' : 'bg-slate-200 dark:bg-slate-700'}`} aria-label="Seç">
              {it.checked && <Check className="w-4 h-4" />}
            </button>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold leading-tight text-slate-800 dark:text-slate-100 line-clamp-2">{it.name}</p>
              <p className="text-[11px] text-slate-400 truncate">
                {it.meal && <span className="font-black text-emerald-600 dark:text-emerald-400">{MEAL_LABEL[it.meal]} · </span>}{unsure && <span className="font-black text-amber-600 dark:text-amber-400">emin değil · </span>}{portionText}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button onClick={() => update(it.key, { servings: Math.max(unitStep(it.food?.unit), it.servings - unitStep(it.food?.unit)) })} className="w-7 h-7 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center" aria-label="Azalt"><Minus className="w-3 h-3" /></button>
              <span className="w-7 text-center text-xs font-black tabular-nums">{String(it.servings).replace('.', ',')}</span>
              <button onClick={() => update(it.key, { servings: Math.min(20, it.servings + unitStep(it.food?.unit)) })} className="w-7 h-7 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center" aria-label="Artır"><Plus className="w-3 h-3" /></button>
            </div>
            <span className="w-10 text-right text-sm font-black tabular-nums text-slate-700 dark:text-slate-200">{Math.round(v.kcal)}</span>
           </div>
           <p className="mt-1.5 pl-8 text-[11px] font-bold text-slate-500 dark:text-slate-400">
             {it.personalized && <span className="text-emerald-600 dark:text-emerald-400">Senin porsiyonuna göre ayarlandı · </span>}
             Toplam: {it.food ? servingsText(it.servings, it.food.unit, it.food.portion) : `${String(it.servings).replace('.', ',')} porsiyon`}
             {amt && ` ≈ ${Math.round(amt.value * amountFactor)} ${amt.unit}`} · {Math.round(v.kcal)} kcal
           </p>
          </li>
        );
      })}
    </ul>
  );
}
