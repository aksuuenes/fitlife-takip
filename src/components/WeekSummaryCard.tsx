import React from 'react';
import { Check, TrendingDown, TrendingUp, Minus } from 'lucide-react';
import { useWeekSummary } from '../hooks/useWeekSummary';
import { toDateKey } from '../lib/nutrition';

const DAY_TR = ['Pz', 'Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct'];
const fmt = (n: number) => n.toLocaleString('tr-TR');

function Tile({ label, value, sub, subTone = 'muted' }: { label: string; value: React.ReactNode; sub?: React.ReactNode; subTone?: 'muted' | 'good' | 'bad' }) {
  const tone = subTone === 'good' ? 'text-emerald-600 dark:text-emerald-400' : subTone === 'bad' ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400';
  return (
    <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/60 px-3.5 py-3 min-w-0">
      <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{label}</p>
      <p className="font-display font-black text-xl text-slate-900 dark:text-white tabular-nums mt-0.5 truncate">{value}</p>
      {sub && <p className={`text-[11px] font-bold mt-0.5 flex items-center gap-1 ${tone}`}>{sub}</p>}
    </div>
  );
}

/** Ana sayfa: son 7 günün tek bakışta özeti. */
export default function WeekSummaryCard() {
  const w = useWeekSummary();
  const today = toDateKey(new Date());

  return (
    <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 p-4 md:p-6">
      <div className="flex items-baseline justify-between mb-3">
        <h2 className="font-display font-black text-lg text-slate-900 dark:text-white">Son 7 gün</h2>
        {w && <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{w.trainedDays} gün antrenman</p>}
      </div>

      {!w ? (
        <div className="space-y-3">
          <div className="h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
          <div className="h-20 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
        </div>
      ) : (
        <>
          {/* Antrenman günleri */}
          <div className="grid grid-cols-7 gap-1.5 mb-3" role="list" aria-label="Antrenman yapılan günler">
            {w.days.map(d => (
              <div key={d.key} role="listitem" className="flex flex-col items-center gap-1"
                aria-label={`${d.date.toLocaleDateString('tr-TR', { weekday: 'long' })}: ${d.trained ? 'antrenman yapıldı' : 'antrenman yok'}`}>
                <span className={`text-[10px] font-bold ${d.key === today ? 'text-slate-900 dark:text-white' : 'text-slate-400'}`}>{DAY_TR[d.date.getDay()]}</span>
                <span className={`w-8 h-8 rounded-full flex items-center justify-center ${d.trained
                  ? 'bg-emerald-500 text-white'
                  : d.key === today ? 'border-2 border-dashed border-slate-300 dark:border-slate-600' : 'bg-slate-100 dark:bg-slate-800'}`}>
                  {d.trained && <Check className="w-4 h-4" strokeWidth={3} />}
                </span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            <Tile label="Ortalama kalori"
              value={w.avgKcal === null ? '—' : fmt(w.avgKcal)}
              sub={w.avgKcal === null ? 'Öğün kaydı yok' : `Hedef ${fmt(w.kcalGoal)} kcal`} />
            <Tile label="Su hedefi" value={`${w.waterGoalDays}/7 gün`} sub="Hedefe ulaşılan" />
            {w.adherence ? (
              <Tile label={w.adherence.label} value={`${w.adherence.fullDays}/${w.adherence.elapsed} gün`}
                sub="Hepsi alınan gün"
                subTone={w.adherence.fullDays >= w.adherence.elapsed - 1 ? 'good' : 'muted'} />
            ) : (
              <Tile label="İlaç / takviye" value="—" sub="Bu hafta işaret yok" />
            )}
            {w.weight ? (() => {
              const { diff, goodDirection } = w.weight;
              const good = goodDirection !== 0 && diff !== 0 && Math.sign(diff) === goodDirection;
              const bad = goodDirection !== 0 && diff !== 0 && Math.sign(diff) === -goodDirection;
              const Icon = diff < 0 ? TrendingDown : diff > 0 ? TrendingUp : Minus;
              return (
                <Tile label="Kilo değişimi"
                  value={`${diff > 0 ? '+' : diff < 0 ? '−' : ''}${Math.abs(diff).toFixed(1).replace('.', ',')} kg`}
                  sub={<><Icon className="w-3.5 h-3.5" />{good ? 'Hedef yönünde' : bad ? 'Hedefin tersi yönde' : 'Bu hafta'}</>}
                  subTone={good ? 'good' : bad ? 'bad' : 'muted'} />
              );
            })() : (
              <Tile label="Kilo değişimi" value="—" sub="Bu hafta 2 tartı gerekli" />
            )}
          </div>
        </>
      )}
    </section>
  );
}
