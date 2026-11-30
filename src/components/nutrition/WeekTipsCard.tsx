import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Droplet, Scale, Utensils } from 'lucide-react';
import { useNutritionGoals, useNutritionRange } from '../../hooks/useNutrition';
import { lastPeriodDays, periodStats, waterGoalFor } from '../../lib/summaries';

/** Ana sayfa: son 7 günün gerçek verisinden kısa özet ve öneriler. */
export default function WeekTipsCard({ weightChange }: { weightChange: number | null }) {
  const { goals, body } = useNutritionGoals();
  const dates = useMemo(() => lastPeriodDays(7), []);
  const days = useNutritionRange(dates);
  const waterGoal = waterGoalFor(body.weight);
  const s = useMemo(() => (days ? periodStats(days, goals, waterGoal) : null), [days, goals, waterGoal]);
  const L = (ml: number) => `${(ml / 1000).toFixed(1).replace('.', ',')} L`;

  const items: { icon: React.ElementType; color: string; title: string; text: string }[] = [];

  items.push({
    icon: Scale, color: 'border-indigo-400', title: 'Kilo',
    text: weightChange === null
      ? 'Gidişatı görmek için haftada bir tartılıp "Yeni Giriş"ten kaydet.'
      : weightChange === 0
        ? 'Son iki tartın arasında değişim yok. Hedefin kilo vermekse birkaç gün öğünlerini eksiksiz kaydedip kaloriyi kontrol et.'
        : `Son iki tartın arasında ${Math.abs(weightChange).toFixed(1).replace('.', ',')} kg ${weightChange < 0 ? 'verdin' : 'aldın'}.`,
  });

  if (s) {
    if (s.loggedDays === 0) {
      items.push({ icon: Utensils, color: 'border-emerald-500', title: 'Beslenme', text: 'Bu hafta öğün kaydı yok. Kaydettikçe burada ortalaman ve hedefe uyumun görünür.' });
    } else {
      const diff = s.avgKcal - goals.kcal;
      const proteinLow = s.avgProtein < goals.protein * 0.8;
      items.push({
        icon: Utensils, color: 'border-emerald-500', title: 'Beslenme',
        text: `Son 7 günde ortalama ${s.avgKcal.toLocaleString('tr-TR')} kcal (hedef ${goals.kcal.toLocaleString('tr-TR')}), ${s.onTargetDays} gün hedefteydin.`
          + (diff > goals.kcal * 0.1 ? ` Ortalaman hedefin ${diff} kcal üstünde.` : '')
          + (s.avgKcal < goals.kcal * 0.6 ? ' Ortalaman çok düşük; bazı öğünler eksik girilmiş olabilir.' : '')
          + (proteinLow ? ` Protein düşük kalıyor (${s.avgProtein}/${goals.protein} g).` : ''),
      });
    }
    items.push({
      icon: Droplet, color: 'border-sky-400', title: 'Su',
      text: s.waterLoggedDays === 0
        ? `Günlük hedefin ${L(waterGoal)}. İçtikçe su kartından ekle.`
        : `Ortalama ${L(s.avgWater)} içtin (hedef ${L(waterGoal)}); ${s.waterGoalDays}/${s.days} gün hedefe ulaştın.`,
    });
  }

  return (
    <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/70 dark:border-slate-800 p-6 shadow-sm flex flex-col justify-between">
      <div>
        <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white mb-5">Bu hafta</h2>
        <div className="space-y-4">
          {items.map(it => (
            <div key={it.title} className={`border-l-2 ${it.color} pl-3.5 py-0.5 rounded-none`}>
              <div className="text-sm font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-1.5"><it.icon className="w-3.5 h-3.5 text-slate-400" /> {it.title}</div>
              <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">{it.text}</p>
            </div>
          ))}
          {!s && <div className="h-16 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />}
        </div>
      </div>
      <Link to="/analysis?tab=beslenme"
        className="mt-6 w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold text-sm text-center active:scale-98 transition-all">
        Beslenme raporunu aç
      </Link>
    </section>
  );
}
