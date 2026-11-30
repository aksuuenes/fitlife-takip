import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Dumbbell, Flame, Lightbulb, Loader2, Share2, Utensils } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { firebaseService } from '../../services/firebaseService';
import { storageService } from '../../services/storageService';
import { useNutritionGoals, useNutritionRange } from '../../hooks/useNutrition';
import { Goals, toDateKey } from '../../lib/nutrition';
import {
  DaySummary, adaptiveTdee, avgKcalWhere, dayStatus, lastPeriodDays, periodStats, waterGoalFor, weightSlope,
} from '../../lib/summaries';

const PERIODS = [7, 30, 90] as const;
const card = 'bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 p-5';
const fmtL = (ml: number) => `${(ml / 1000).toFixed(1).replace('.', ',')} L`;
const fmtD = (d: Date) => d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });

/** Analiz sayfasındaki beslenme raporu: dönem seçimi, gidişat, karşılaştırmalar, gerçek harcama tahmini, öneriler. */
export default function NutritionReport() {
  const { user, activeProfileId } = useAuth();
  const { goals, body, records, loading } = useNutritionGoals();
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>(30);
  const dates = useMemo(() => lastPeriodDays(period), [period]);
  const days = useNutritionRange(dates);
  const [workoutDays, setWorkoutDays] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = user && activeProfileId
          ? await firebaseService.getWorkoutHistory(user.uid, activeProfileId)
          : activeProfileId ? storageService.getWorkoutHistory(activeProfileId) : [];
        if (!cancelled) setWorkoutDays(new Set(list.filter((w: any) => w?.completed !== false).map((w: any) => String(w.date).slice(0, 10))));
      } catch { /* antrenman verisi olmadan da rapor çalışır */ }
    })();
    return () => { cancelled = true; };
  }, [user, activeProfileId]);

  const waterGoal = waterGoalFor(body.weight);
  const from = dates[0], to = dates[dates.length - 1];

  const r = useMemo(() => {
    if (!days) return null;
    const stats = periodStats(days, goals, waterGoal);
    const slope = weightSlope(records, from, to);
    const finishedLogged = days.filter(d => d.kcal > 0 && d.key !== toDateKey(new Date())).length;
    const tdee = adaptiveTdee(stats.avgKcal, finishedLogged, slope);
    const weekend = avgKcalWhere(days, d => d.date.getDay() === 0 || d.date.getDay() === 6);
    const weekday = avgKcalWhere(days, d => d.date.getDay() !== 0 && d.date.getDay() !== 6);
    const train = avgKcalWhere(days, d => workoutDays.has(d.key));
    const rest = avgKcalWhere(days, d => !workoutDays.has(d.key));
    const trainCount = days.filter(d => workoutDays.has(d.key)).length;
    const proteinPerKg = body.weight && stats.avgProtein ? Math.round((stats.avgProtein / body.weight) * 10) / 10 : null;
    const diff = stats.avgKcal ? stats.avgKcal - goals.kcal : null;
    return { stats, slope, tdee, weekend, weekday, train, rest, trainCount, proteinPerKg, diff, finishedLogged };
  }, [days, goals, waterGoal, records, from, to, workoutDays, body.weight]);

  const tips = useMemo(() => (r ? buildTips(r, goals, waterGoal) : []), [r, goals, waterGoal]);

  const shareText = r ? [
    `FitLife beslenme raporu · ${fmtD(from)} – ${fmtD(to)}`,
    `Kayıt girilen gün: ${r.stats.loggedDays}/${r.stats.days}`,
    `Ortalama: ${r.stats.avgKcal} kcal (hedef ${goals.kcal}), protein ${r.stats.avgProtein} g`,
    `Hedefte geçen gün: ${r.stats.onTargetDays}`,
    `Makro dağılımı: protein %${r.stats.macroPct.protein}, karbonhidrat %${r.stats.macroPct.carbs}, yağ %${r.stats.macroPct.fat}`,
    r.stats.avgWater ? `Su: ortalama ${fmtL(r.stats.avgWater)}, hedefe ulaşılan gün ${r.stats.waterGoalDays}` : '',
    r.slope ? `Kilo gidişatı: haftada ${fmtKg(r.slope.perDay * 7)} kg` : '',
    r.tdee ? `Tahmini gerçek günlük harcama: ${r.tdee} kcal` : '',
  ].filter(Boolean).join('\n') : '';

  const share = async () => {
    try {
      if (navigator.share) { await navigator.share({ title: 'Beslenme raporu', text: shareText }); return; }
    } catch { /* kullanıcı vazgeçti */ return; }
    try { await navigator.clipboard.writeText(shareText); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* yoksay */ }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-slate-900">
        {PERIODS.map(p => (
          <button key={p} onClick={() => setPeriod(p)}
            className={`py-2 rounded-xl text-xs font-black ${period === p ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'}`}>
            Son {p} gün
          </button>
        ))}
      </div>

      {loading || !r ? (
        <div className={`${card} h-48 flex items-center justify-center`}><Loader2 className="w-5 h-5 text-emerald-500 animate-spin" /></div>
      ) : r.stats.loggedDays === 0 ? (
        <div className={`${card} text-center text-sm text-slate-500`}>
          Bu dönemde öğün kaydı yok. Beslenme sayfasından öğün ekledikçe rapor burada oluşur.
        </div>
      ) : (
        <>
          {/* Genel bakış */}
          <div className={`${card} space-y-4`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold text-slate-400">{fmtD(from)} – {fmtD(to)}</p>
                <h3 className="font-display font-black text-slate-900 dark:text-white text-lg">Genel bakış</h3>
              </div>
              <button onClick={share} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-black text-slate-600 dark:text-slate-300">
                {copied ? <><Check className="w-3.5 h-3.5" /> Kopyalandı</> : navigator.share ? <><Share2 className="w-3.5 h-3.5" /> Paylaş</> : <><Copy className="w-3.5 h-3.5" /> Kopyala</>}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Big label="Ortalama kalori" value={`${r.stats.avgKcal.toLocaleString('tr-TR')}`} sub={r.diff === null ? '' : `hedefin ${Math.abs(r.diff)} kcal ${r.diff > 0 ? 'üstü' : 'altı'}`} />
              <Big label="Kayıt düzeni" value={`${r.stats.loggedDays}/${r.stats.days}`} sub={`gün · %${Math.round((r.stats.loggedDays / r.stats.days) * 100)}`} />
              <Big label="Hedefte geçen" value={`${r.stats.onTargetDays} gün`} sub={`%${Math.round((r.stats.onTargetDays / Math.max(1, r.stats.loggedDays)) * 100)} kayıtlı günün`} />
              <Big label="Kilo gidişatı" value={r.slope ? `${fmtKg(r.slope.perDay * 7)} kg` : '—'} sub={r.slope ? 'haftada' : '10+ gün arayla 2 tartı gerekli'} />
            </div>
          </div>

          {/* Kalori grafiği */}
          <div className={card}>
            <h3 className="font-display font-black text-slate-900 dark:text-white mb-3">Günlük kalori</h3>
            <KcalBars days={days!} goalKcal={goals.kcal} goals={goals} />
          </div>

          {/* Gerçek harcama */}
          <div className={`${card} space-y-2`}>
            <h3 className="font-display font-black text-slate-900 dark:text-white flex items-center gap-2"><Flame className="w-4 h-4 text-orange-500" /> Gerçek günlük harcaman</h3>
            {r.tdee ? (
              <>
                <p className="text-3xl font-display font-black text-slate-900 dark:text-white tabular-nums">≈ {r.tdee.toLocaleString('tr-TR')} <span className="text-sm text-slate-400">kcal</span></p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Girdiğin kalori ile tartıdaki değişimden hesaplandı. Formülle tahmin {goals.tdee.toLocaleString('tr-TR')} kcal;
                  {Math.abs(r.tdee - goals.tdee) < 150 ? ' ikisi birbirine yakın, hedefin doğru görünüyor.'
                    : r.tdee < goals.tdee ? ' gerçek harcaman daha düşük görünüyor (ya da bazı öğünler eksik/az girilmiş olabilir).'
                      : ' gerçek harcaman daha yüksek görünüyor; hedefi biraz yükseltebilirsin.'}
                </p>
              </>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Hesaplamak için bu dönemde en az 10 gün öğün kaydı ve en az 10 gün arayla 2 tartı kaydı gerekiyor
                (şu an {r.finishedLogged} gün kayıt{r.slope ? '' : ', tartı yetersiz'}). 30 günlük görünüm en iyi sonucu verir.
              </p>
            )}
          </div>

          {/* Makro ve su */}
          <div className={`${card} space-y-4`}>
            <div>
              <p className="text-xs font-black text-slate-700 dark:text-slate-200 mb-2">Makro dağılımı (ortalama)</p>
              <div className="h-3 rounded-full overflow-hidden flex bg-slate-100 dark:bg-slate-800">
                <div className="bg-sky-500" style={{ width: `${r.stats.macroPct.protein}%` }} />
                <div className="bg-amber-400" style={{ width: `${r.stats.macroPct.carbs}%` }} />
                <div className="bg-rose-400" style={{ width: `${r.stats.macroPct.fat}%` }} />
              </div>
              <div className="grid grid-cols-3 mt-2 text-[11px] font-bold">
                <span className="text-sky-600 dark:text-sky-400">Protein %{r.stats.macroPct.protein}</span>
                <span className="text-amber-600 dark:text-amber-400 text-center">Karb. %{r.stats.macroPct.carbs}</span>
                <span className="text-rose-500 text-right">Yağ %{r.stats.macroPct.fat}</span>
              </div>
            </div>
            <Line label="Ortalama protein" value={`${r.stats.avgProtein} g${r.proteinPerKg ? ` · ${String(r.proteinPerKg).replace('.', ',')} g/kg` : ''}`} hint={`hedef ${goals.protein} g`} />
            <Line label="Ortalama su" value={r.stats.avgWater ? fmtL(r.stats.avgWater) : '—'} hint={`hedefe ulaşılan ${r.stats.waterGoalDays}/${r.stats.days} gün`} />
          </div>

          {/* Karşılaştırmalar */}
          <div className={`${card} space-y-3`}>
            <h3 className="font-display font-black text-slate-900 dark:text-white">Karşılaştırmalar</h3>
            <Compare icon={Utensils} a={{ label: 'Hafta içi', v: r.weekday }} b={{ label: 'Hafta sonu', v: r.weekend }} />
            <Compare icon={Dumbbell} a={{ label: `Antrenman günü (${r.trainCount})`, v: r.train }} b={{ label: 'Dinlenme günü', v: r.rest }} />
          </div>

          {/* Öneriler */}
          {tips.length > 0 && (
            <div className={`${card} space-y-2.5`}>
              <h3 className="font-display font-black text-slate-900 dark:text-white flex items-center gap-2"><Lightbulb className="w-4 h-4 text-amber-500" /> Öneriler</h3>
              <ul className="space-y-2">
                {tips.map(t => (
                  <li key={t} className="text-sm text-slate-600 dark:text-slate-300 flex gap-2"><span className="text-emerald-500 font-black">•</span><span>{t}</span></li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function fmtKg(v: number) {
  const r = Math.round(v * 10) / 10;
  return `${r > 0 ? '+' : ''}${String(r).replace('.', ',')}`;
}

type ReportData = {
  stats: ReturnType<typeof periodStats>;
  slope: { perDay: number } | null;
  tdee: number | null;
  weekend: { avg: number; n: number } | null;
  weekday: { avg: number; n: number } | null;
  proteinPerKg: number | null;
  finishedLogged: number;
};

function buildTips(r: ReportData, goals: Goals, waterGoal: number) {
  const tips: string[] = [];
  const s = r.stats;
  if (s.days >= 7 && s.loggedDays / s.days < 0.6) tips.push('Günlerin yarısından azında kayıt var. Kayıt düzeni arttıkça rapor ve tahminler daha doğru olur.');
  if (s.avgProtein && s.avgProtein < goals.protein * 0.8) tips.push(`Protein ortalaman hedefin altında (${s.avgProtein} / ${goals.protein} g). Yumurta, yoğurt, tavuk, mercimek gibi kaynakları artırabilirsin.`);
  if (r.weekend && r.weekday && r.weekend.n >= 2 && r.weekend.avg > r.weekday.avg * 1.2)
    tips.push(`Hafta sonu ortalama ${r.weekend.avg - r.weekday.avg} kcal daha fazla yiyorsun. Haftalık açığın büyük kısmı burada kapanıyor olabilir.`);
  if (s.waterLoggedDays > 0 && s.avgWater < waterGoal * 0.75) tips.push(`Su ortalaman (${fmtL(s.avgWater)}) hedefin (${fmtL(waterGoal)}) belirgin altında.`);
  if (s.macroPct.fat > 40) tips.push(`Kalorinin %${s.macroPct.fat}'i yağdan geliyor. Kızartma ve yağlı soslarda azaltma kaloriyi en kolay düşüren adım olabilir.`);
  if (r.tdee && goals.direction === 'lose' && r.slope && r.slope.perDay >= 0)
    tips.push('Kayıtlara göre hedefin altında yiyorsun ama kilo düşmüyor. Bazı yemekler eksik ya da az girilmiş olabilir; porsiyonları kontrol et.');
  return tips.slice(0, 4);
}

function Big({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-3">
      <p className="text-[10px] font-black uppercase tracking-wide text-slate-400">{label}</p>
      <p className="text-xl font-display font-black text-slate-900 dark:text-white tabular-nums">{value}</p>
      <p className="text-[10px] font-bold text-slate-400">{sub}</p>
    </div>
  );
}

function Line({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-xs font-black text-slate-700 dark:text-slate-200">{label}</p>
        <p className="text-[10px] font-bold text-slate-400">{hint}</p>
      </div>
      <p className="text-sm font-black text-slate-900 dark:text-white tabular-nums">{value}</p>
    </div>
  );
}

function Compare({ icon: Icon, a, b }: {
  icon: React.ElementType; a: { label: string; v: { avg: number } | null }; b: { label: string; v: { avg: number } | null };
}) {
  const max = Math.max(a.v?.avg || 0, b.v?.avg || 0, 1);
  return (
    <div className="space-y-1.5">
      {[a, b].map((x, i) => (
        <div key={x.label} className="flex items-center gap-2">
          {i === 0 ? <Icon className="w-3.5 h-3.5 text-slate-400 shrink-0" /> : <span className="w-3.5 shrink-0" />}
          <span className="w-36 text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">{x.label}</span>
          <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div className={`h-full rounded-full ${i === 0 ? 'bg-emerald-500' : 'bg-indigo-400'}`} style={{ width: `${((x.v?.avg || 0) / max) * 100}%` }} />
          </div>
          <span className="w-16 text-right text-[11px] font-black text-slate-700 dark:text-slate-200 tabular-nums">{x.v ? `${x.v.avg} kcal` : '—'}</span>
        </div>
      ))}
    </div>
  );
}

function KcalBars({ days: list, goalKcal, goals }: { days: DaySummary[]; goalKcal: number; goals: Goals }) {
  const max = Math.max(goalKcal * 1.3, ...list.map(d => d.kcal), 1);
  const color = { on: 'bg-emerald-500', under: 'bg-amber-400', over: 'bg-rose-400', today: 'bg-emerald-200 dark:bg-emerald-500/30', none: 'bg-slate-100 dark:bg-slate-800' };
  return (
    <>
      <div className="relative h-32 flex items-end" style={{ gap: list.length > 40 ? 1 : 3 }}>
        <div className="absolute inset-x-0 border-t-2 border-dashed border-emerald-300/70 dark:border-emerald-500/40" style={{ bottom: `${(goalKcal / max) * 100}%` }} />
        {list.map(d => (
          <div key={d.key} className={`flex-1 rounded-sm ${color[dayStatus(d, goals)]}`} style={{ height: d.kcal ? `${Math.max((d.kcal / max) * 100, 3)}%` : '3px' }} />
        ))}
      </div>
      <div className="flex justify-between mt-1.5 text-[10px] font-bold text-slate-400">
        <span>{fmtD(list[0].date)}</span><span>hedef {goalKcal} kcal</span><span>{fmtD(list[list.length - 1].date)}</span>
      </div>
    </>
  );
}
