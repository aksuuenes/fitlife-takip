import React, { useMemo, useState } from 'react';
import { Loader2, Trophy, TrendingUp } from 'lucide-react';
import { useGym } from '../../hooks/useGym';
import { GymSession, PR, exerciseHistory, findPRs, fmtKg, sessionSetCount, sessionVolume, trainedExercises } from '../../lib/gym';
import { gymExercise } from '../../lib/gymExercises';
import { toDateKey } from '../../lib/nutrition';

const shortDate = (key: string) => new Date(key + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });

function weekStart(d: Date) { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }

/** Salon ilerlemesi: haftalık düzen, hareket bazında gelişim ve rekorlar. */
export default function GymProgress() {
  const gym = useGym();
  const sessions = gym.sessions;
  const trained = useMemo(() => trainedExercises(sessions), [sessions]);
  const [selected, setSelected] = useState<string | null>(null);
  const exId = selected ?? trained[0]?.id ?? null;

  const weeks = useMemo(() => {
    const start = weekStart(new Date());
    return Array.from({ length: 8 }, (_, i) => {
      const from = new Date(start); from.setDate(from.getDate() - 7 * (7 - i));
      const to = new Date(from); to.setDate(to.getDate() + 6);
      const fk = toDateKey(from), tk = toDateKey(to);
      const list = sessions.filter(s => s.date >= fk && s.date <= tk);
      return { label: shortDate(fk), count: list.length, sets: list.reduce((n, s) => n + sessionSetCount(s), 0), volume: list.reduce((v, s) => v + sessionVolume(s), 0) };
    });
  }, [sessions]);
  const thisWeek = weeks[weeks.length - 1];

  const recentPRs = useMemo(() => {
    const chrono = [...sessions].sort((a, b) => a.date.localeCompare(b.date) || a.startedAt.localeCompare(b.startedAt));
    const out: (PR & { date: string })[] = [];
    chrono.forEach((s, i) => findPRs(s, chrono.slice(0, i)).forEach(p => out.push({ ...p, date: s.date })));
    return out.reverse().slice(0, 6);
  }, [sessions]);

  if (gym.loading) return <div className="py-10 flex justify-center text-slate-400"><Loader2 className="w-5 h-5 animate-spin" /></div>;

  if (!sessions.length) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
        <TrendingUp className="w-6 h-6 mx-auto mb-2 text-slate-300" />
        Salon antrenmanlarını kaydettikçe hareket bazında gelişimin ve rekorların burada görünecek.
      </div>
    );
  }

  const maxCount = Math.max(1, ...weeks.map(w => w.count));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 divide-x divide-slate-100 dark:divide-slate-800">
        {[
          ['Bu hafta', `${thisWeek.count} antrenman`],
          ['Set', String(thisWeek.sets)],
          ['Kaldırılan', `${Math.round(thisWeek.volume).toLocaleString('tr-TR')} kg`],
        ].map(([l, v]) => (
          <div key={l} className="py-3.5 text-center px-1">
            <p className="font-black tabular-nums">{v}</p>
            <p className="text-[11px] text-slate-400 font-bold">{l}</p>
          </div>
        ))}
      </div>

      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 p-4">
        <h2 className="font-bold mb-3">Haftalık antrenman sayısı</h2>
        <div className="flex items-end gap-2 h-28" role="img" aria-label={`Son 8 hafta: ${weeks.map(w => w.count).join(', ')} antrenman`}>
          {weeks.map((w, i) => (
            <div key={i} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
              <span className="text-[11px] font-bold text-slate-500 tabular-nums">{w.count || ''}</span>
              <div className={`w-full rounded-md ${i === weeks.length - 1 ? 'bg-emerald-500' : 'bg-emerald-200 dark:bg-emerald-500/40'}`} style={{ height: `${(w.count / maxCount) * 70 + (w.count ? 6 : 2)}%` }} />
            </div>
          ))}
        </div>
        <div className="flex gap-2 mt-1.5">
          {weeks.map((w, i) => <span key={i} className="flex-1 text-center text-[10px] text-slate-400">{i % 2 === 1 ? w.label : ''}</span>)}
        </div>
      </section>

      {trained.length > 0 && exId && (
        <ExerciseTrend sessions={sessions} exId={exId} trained={trained} onSelect={setSelected} />
      )}

      {recentPRs.length > 0 && (
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 p-4">
          <h2 className="font-bold flex items-center gap-2 mb-2"><Trophy className="w-4 h-4 text-amber-500" /> Son rekorlar</h2>
          <ul className="divide-y divide-slate-50 dark:divide-slate-800/70">
            {recentPRs.map((p, i) => (
              <li key={i} className="py-2 flex items-center gap-3 text-sm">
                <span className="flex-1 min-w-0"><span className="font-bold">{p.name}</span><span className="block text-xs text-slate-500">{p.text}</span></span>
                <span className="text-xs text-slate-400">{shortDate(p.date)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function ExerciseTrend({ sessions, exId, trained, onSelect }: {
  sessions: GymSession[]; exId: string; trained: { id: string; name: string; count: number }[]; onSelect: (id: string) => void;
}) {
  const points = useMemo(() => exerciseHistory(sessions, exId), [sessions, exId]);
  const weighted = points.some(p => p.maxKg > 0);
  const bw = gymExercise(exId)?.kind === 'bw' && !weighted;
  const values = points.map(p => p.best);
  const first = values[0], last = values[values.length - 1];
  const change = values.length > 1 ? last - first : 0;
  const unit = bw ? 'tekrar' : 'kg';

  // Basit çizgi grafik
  const W = 320, H = 120, P = 8;
  const lo = Math.min(...values), hi = Math.max(...values);
  const span = hi - lo || 1;
  const xy = values.map((v, i) => [P + (values.length === 1 ? (W - 2 * P) / 2 : (i * (W - 2 * P)) / (values.length - 1)), H - P - ((v - lo) / span) * (H - 2 * P)]);

  return (
    <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold shrink-0">Gelişim</h2>
        <select value={exId} onChange={e => onSelect(e.target.value)} aria-label="Hareket seç"
          className="max-w-[58%] h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-bold">
          {trained.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </div>
      <div>
        <p className="text-xs text-slate-400">{bw ? 'En çok tekrar' : 'Tahmini 1 tekrar maksimum'}</p>
        <p className="text-2xl font-black tabular-nums">{fmtKg(last)} {unit}
          {values.length > 1 && <span className={`ml-2 text-sm font-bold ${change >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>{change >= 0 ? '+' : '−'}{fmtKg(Math.abs(change))} {unit}</span>}
        </p>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-32" role="img" aria-label={`${points.length} antrenmandaki gelişim`}>
        <polyline fill="none" stroke="#4c9a72" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" points={xy.map(p => p.join(',')).join(' ')} />
        {xy.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3.5" fill="#4c9a72" />)}
      </svg>
      <div className="flex justify-between text-[11px] text-slate-400">
        <span>{points[0] && shortDate(points[0].date)}</span>
        <span>{points.length} antrenman</span>
        <span>{points[points.length - 1] && shortDate(points[points.length - 1].date)}</span>
      </div>
      {weighted && (
        <p className="text-xs text-slate-500">En ağır set: {fmtKg(Math.max(...points.map(p => p.maxKg)))} kg · Tahmini 1 tekrar maksimum, yaptığın ağırlık ve tekrardan hesaplanır.</p>
      )}
    </section>
  );
}
