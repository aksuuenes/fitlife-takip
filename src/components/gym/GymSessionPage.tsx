import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence } from 'motion/react';
import { Check, ChevronLeft, MoreHorizontal, Plus, Trophy, Trash2, Repeat, Loader2 } from 'lucide-react';
import BottomSheet from '../ui/BottomSheet';
import ExercisePicker from './ExercisePicker';
import { gymDraft, useGym } from '../../hooks/useGym';
import {
  GymExerciseLog, GymSession, GymSet, PR, doneSets, findPRs, fmtKg, lastPerformance, newId, sessionMinutes,
  sessionSetCount, sessionVolume, setText, suggestion,
} from '../../lib/gym';
import { GymExercise, gymExercise } from '../../lib/gymExercises';
import { gymProgram } from '../../lib/gymPrograms';
import ExerciseAnim from './anim/ExerciseAnim';
import ExerciseInfoSheet from './anim/ExerciseInfoSheet';
import { hasAnim } from './anim/specs';

const num = (v: string): number | null => {
  const n = Number(v.replace(',', '.'));
  return v.trim() === '' || !Number.isFinite(n) || n < 0 ? null : n;
};

/** Salonda set set kayıt ekranı. Her değişiklik telefona taslak olarak yazılır; uygulama kapansa da kaybolmaz. */
export default function GymSessionPage() {
  const navigate = useNavigate();
  const gym = useGym();
  const [session, setSession] = useState<GymSession | null>(() => gymDraft.get(gym.profileId));
  const [picker, setPicker] = useState<{ mode: 'add' } | { mode: 'swap'; index: number } | null>(null);
  const [menu, setMenu] = useState<number | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ session: GymSession; prs: PR[] } | null>(null);
  const [now, setNow] = useState(Date.now());

  // Profil geç yüklenirse taslağı sonra oku
  useEffect(() => { if (!session && gym.profileId) setSession(gymDraft.get(gym.profileId)); }, [gym.profileId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (session && !result) gymDraft.set(gym.profileId, session); }, [session, gym.profileId, result]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);

  const custom = useMemo(() => (gym.settings.customExercises || []) as GymExercise[], [gym.settings.customExercises]);
  const history = gym.sessions;

  if (result) return <Summary result={result} onDone={() => navigate('/workout')} />;

  if (!session) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-slate-500">Devam eden bir antrenman yok.</p>
        <button onClick={() => navigate('/workout')} className="px-5 py-3 rounded-2xl bg-emerald-500 text-white font-bold">Antrenmana dön</button>
      </div>
    );
  }

  const elapsed = Math.max(0, Math.floor((now - Date.parse(session.startedAt)) / 1000));
  const clock = `${Math.floor(elapsed / 3600) ? `${Math.floor(elapsed / 3600)}:` : ''}${String(Math.floor(elapsed / 60) % 60).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`;
  const doneCount = sessionSetCount(session);

  const update = (fn: (s: GymSession) => GymSession) => setSession(s => (s ? fn(s) : s));
  const updateLog = (i: number, fn: (l: GymExerciseLog) => GymExerciseLog) =>
    update(s => ({ ...s, exercises: s.exercises.map((l, j) => (j === i ? fn(l) : l)) }));
  const updateSet = (i: number, k: number, patch: Partial<GymSet>) =>
    updateLog(i, l => ({ ...l, sets: l.sets.map((t, j) => (j === k ? { ...t, ...patch } : t)) }));

  const addExercise = (ex: GymExercise) => {
    const last = lastPerformance(history, ex.id);
    update(s => ({
      ...s,
      exercises: [...s.exercises, {
        exerciseId: ex.id, name: ex.name,
        sets: Array.from({ length: 3 }, (_, i) => ({ kg: last?.[Math.min(i, last.length - 1)]?.kg ?? null, reps: null, done: false })),
      }],
    }));
    setPicker(null);
  };
  const swapExercise = (i: number, ex: GymExercise) => {
    const last = lastPerformance(history, ex.id);
    updateLog(i, l => ({ ...l, exerciseId: ex.id, name: ex.name, sets: l.sets.map((t, k) => ({ ...t, kg: t.done ? t.kg : last?.[Math.min(k, last.length - 1)]?.kg ?? null })) }));
    setPicker(null);
  };
  const addCustom = (name: string, group: string) => {
    const ex = { id: `custom:${newId()}`, name, group, equipment: 'machine' } as GymExercise;
    gym.saveSettings({ ...gym.settings, customExercises: [...custom, ex] });
    if (picker?.mode === 'swap') swapExercise(picker.index, ex); else addExercise(ex);
  };

  const finish = async () => {
    setSaving(true);
    try {
      const ended: GymSession = { ...session, finishedAt: new Date().toISOString() };
      const saved = await gym.saveSession(ended);
      if (!saved) return;
      const prs = findPRs(saved, history);
      const program = gymProgram(saved.programId);
      if (program && saved.dayIndex != null) {
        await gym.saveSettings({ ...gym.settings, programId: program.id, nextDay: (saved.dayIndex + 1) % program.days.length });
      }
      gymDraft.clear(gym.profileId);
      setResult({ session: saved, prs });
    } finally {
      setSaving(false);
      setConfirmEnd(false);
    }
  };

  const discard = () => {
    gymDraft.clear(gym.profileId);
    navigate('/workout');
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white">
      {/* Üst çubuk */}
      <header className="sticky top-0 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-100 dark:border-slate-800"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="max-w-2xl mx-auto flex items-center gap-2 px-3 h-14">
          <button onClick={() => navigate('/workout')} className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Geri (antrenman kaydedilmeye devam eder)">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="flex-1 min-w-0">
            <p className="font-bold truncate leading-tight">{session.title}</p>
            <p className="text-xs text-slate-400 tabular-nums">{clock} · {doneCount} set</p>
          </div>
          <button onClick={() => setConfirmEnd(true)} className="h-10 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-sm">Bitir</button>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-3 py-4 space-y-4 pb-32">
        {session.exercises.map((log, i) => (
          <React.Fragment key={`${log.exerciseId}-${i}`}>
          <ExerciseCard log={log} history={history} sessionId={session.id}
            onSet={(k, patch) => updateSet(i, k, patch)}
            onAddSet={() => updateLog(i, l => ({ ...l, sets: [...l.sets, { kg: l.sets[l.sets.length - 1]?.kg ?? null, reps: null, done: false }] }))}
            onRemoveSet={(k) => updateLog(i, l => ({ ...l, sets: l.sets.filter((_, j) => j !== k) }))}
            onMenu={() => setMenu(i)} />
          </React.Fragment>
        ))}

        <button onClick={() => setPicker({ mode: 'add' })}
          className="w-full py-4 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-bold flex items-center justify-center gap-2 hover:bg-white dark:hover:bg-slate-900">
          <Plus className="w-4 h-4" /> Hareket ekle
        </button>

        <button onClick={discard} className="w-full py-3 text-sm font-bold text-rose-500">Antrenmanı iptal et</button>
      </main>

      <AnimatePresence>
        {picker && (
          <ExercisePicker title={picker.mode === 'swap' ? 'Hareketi değiştir' : 'Hareket ekle'} custom={custom}
            onPick={ex => (picker.mode === 'swap' ? swapExercise(picker.index, ex) : addExercise(ex))}
            onAddCustom={addCustom} onClose={() => setPicker(null)} />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {menu != null && (
          <BottomSheet onClose={() => setMenu(null)}>
            <div className="p-5 space-y-2">
              <p className="font-bold text-lg mb-2">{session.exercises[menu]?.name}</p>
              <button onClick={() => { setPicker({ mode: 'swap', index: menu }); setMenu(null); }}
                className="w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold"><Repeat className="w-4 h-4" /> Başka hareketle değiştir</button>
              <button onClick={() => { update(s => ({ ...s, exercises: s.exercises.filter((_, j) => j !== menu) })); setMenu(null); }}
                className="w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl bg-rose-50 dark:bg-rose-500/10 text-rose-600 font-bold"><Trash2 className="w-4 h-4" /> Hareketi kaldır</button>
            </div>
          </BottomSheet>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {confirmEnd && (
          <BottomSheet onClose={() => setConfirmEnd(false)}>
            <div className="p-5 space-y-3">
              <p className="text-lg font-bold">Antrenmanı bitir</p>
              {doneCount === 0 ? (
                <p className="text-sm text-slate-500">Henüz hiç seti işaretlemedin. Yaptığın setlerin yanındaki ✓'ye dokun, sonra bitir.</p>
              ) : (
                <p className="text-sm text-slate-500">{doneCount} set kaydedilecek. İşaretlenmeyen setler kaydedilmez.</p>
              )}
              <button disabled={doneCount === 0 || saving} onClick={finish}
                className="w-full py-3.5 rounded-2xl bg-emerald-500 text-white font-black disabled:opacity-40 flex items-center justify-center gap-2">
                {saving && <Loader2 className="w-4 h-4 animate-spin" />} Kaydet ve bitir
              </button>
              <button onClick={() => setConfirmEnd(false)} className="w-full py-3 rounded-2xl font-bold text-slate-500">Devam et</button>
            </div>
          </BottomSheet>
        )}
      </AnimatePresence>
    </div>
  );
}

function ExerciseCard({ log, history, sessionId, onSet, onAddSet, onRemoveSet, onMenu }: {
  log: GymExerciseLog; history: GymSession[]; sessionId: string;
  onSet: (k: number, patch: Partial<GymSet>) => void; onAddSet: () => void; onRemoveSet: (k: number) => void; onMenu: () => void;
}) {
  const ex = gymExercise(log.exerciseId);
  const bw = ex?.kind === 'bw';
  const last = useMemo(() => lastPerformance(history, log.exerciseId, sessionId), [history, log.exerciseId, sessionId]);
  const tip = suggestion(last, log.target, log.exerciseId);
  const target = log.target ? `${log.sets.length} × ${log.target[0]}–${log.target[1]}` : null;
  const [info, setInfo] = useState(false);
  const anim = hasAnim(log.exerciseId);

  return (
    <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 overflow-hidden">
      <div className="flex items-start gap-3 px-4 pt-4">
        {anim && (
          <button onClick={() => setInfo(true)} aria-label={`${log.name} nasıl yapılır`}
            className="w-14 h-14 shrink-0 rounded-xl bg-slate-50 dark:bg-slate-100 border border-slate-100 dark:border-slate-200 overflow-hidden">
            <ExerciseAnim id={log.exerciseId} still={0.6} className="w-full h-full" />
          </button>
        )}
        <div className="flex-1 min-w-0">
          <h2 className="font-bold text-[17px] leading-snug">{anim ? <button onClick={() => setInfo(true)} className="text-left">{log.name}</button> : log.name}</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {target && <>Hedef {target}{log.exerciseId === 'plank' ? ' sn' : ''} · </>}
            {last ? <>Geçen sefer: {last.map(s => setText(s, bw)).join(', ')}</> : 'İlk kez yapıyorsun'}
          </p>
          {tip && <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-1">{tip}</p>}
          {anim && <button onClick={() => setInfo(true)} className="text-xs font-bold text-slate-500 mt-1 underline underline-offset-2">Nasıl yapılır?</button>}
        </div>
        <button onClick={onMenu} className="w-9 h-9 -mr-1 rounded-xl flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label={`${log.name} seçenekleri`}>
          <MoreHorizontal className="w-5 h-5" />
        </button>
      </div>

      <div className="px-2 pb-2 pt-3">
        <div className="grid grid-cols-[36px_1fr_76px_76px_44px] gap-1.5 px-2 pb-1 text-[11px] font-bold text-slate-400">
          <span className="text-center">Set</span><span>Önceki</span><span className="text-center">{bw ? '+kg' : 'kg'}</span><span className="text-center">Tekrar</span><span />
        </div>
        {log.sets.map((s, k) => {
          const prev = last?.[k];
          const kgPh = prev?.kg != null && prev.kg > 0 ? fmtKg(prev.kg) : bw ? '0' : '';
          const repsPh = prev?.reps != null ? String(prev.reps) : log.target ? String(log.target[0]) : '';
          const toggle = () => {
            if (s.done) return onSet(k, { done: false });
            const reps = s.reps ?? num(repsPh);
            if (!reps) return;
            onSet(k, { done: true, reps, kg: s.kg ?? num(kgPh.replace(',', '.')) });
          };
          return (
            <div key={k} className={`grid grid-cols-[36px_1fr_76px_76px_44px] gap-1.5 items-center px-2 py-1 rounded-xl ${s.done ? 'bg-emerald-50 dark:bg-emerald-500/10' : ''}`}>
              <button onClick={() => !s.done && log.sets.length > 1 && onRemoveSet(k)} className="text-center text-sm font-bold text-slate-500 tabular-nums" aria-label={`${k + 1}. set${!s.done ? ', silmek için dokun' : ''}`}>{k + 1}</button>
              <span className="text-xs text-slate-400 truncate tabular-nums">{prev ? setText(prev, bw) : '—'}</span>
              <input inputMode="decimal" aria-label={`${k + 1}. set ağırlık`} placeholder={kgPh}
                value={s.kg == null ? '' : String(s.kg).replace('.', ',')}
                onChange={e => onSet(k, { kg: num(e.target.value) })}
                className="h-10 w-full rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center font-bold tabular-nums outline-none focus:border-emerald-500" />
              <input inputMode="numeric" aria-label={`${k + 1}. set tekrar`} placeholder={repsPh}
                value={s.reps == null ? '' : String(s.reps)}
                onChange={e => onSet(k, { reps: num(e.target.value) })}
                className="h-10 w-full rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center font-bold tabular-nums outline-none focus:border-emerald-500" />
              <button onClick={toggle} aria-label={s.done ? `${k + 1}. seti geri al` : `${k + 1}. seti tamamla`} aria-pressed={s.done}
                className={`h-10 w-10 rounded-lg flex items-center justify-center transition-colors ${s.done ? 'bg-emerald-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}`}>
                <Check className="w-5 h-5" />
              </button>
            </div>
          );
        })}
        <button onClick={onAddSet} className="mt-1 w-full py-2.5 rounded-xl text-sm font-bold text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center gap-1.5">
          <Plus className="w-4 h-4" /> Set ekle
        </button>
      </div>
      <AnimatePresence>{info && <ExerciseInfoSheet id={log.exerciseId} name={log.name} onClose={() => setInfo(false)} />}</AnimatePresence>
    </section>
  );
}

function Summary({ result, onDone }: { result: { session: GymSession; prs: PR[] }; onDone: () => void }) {
  const { session, prs } = result;
  const vol = sessionVolume(session);
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <main className="max-w-xl w-full mx-auto px-5 py-8 space-y-6 flex-1">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500 text-white flex items-center justify-center"><Check className="w-7 h-7" /></div>
          <h1 className="text-2xl font-display font-black">Antrenman kaydedildi</h1>
          <p className="text-slate-500">{session.title}</p>
        </div>
        <div className="grid grid-cols-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 divide-x divide-slate-100 dark:divide-slate-800">
          {[
            ['Süre', `${sessionMinutes(session)} dk`],
            ['Set', String(sessionSetCount(session))],
            ['Toplam kaldırılan', vol > 0 ? `${Math.round(vol).toLocaleString('tr-TR')} kg` : '—'],
          ].map(([l, v]) => (
            <div key={l} className="py-4 text-center">
              <p className="text-lg font-black tabular-nums">{v}</p>
              <p className="text-[11px] text-slate-400 font-bold">{l}</p>
            </div>
          ))}
        </div>
        {prs.length > 0 && (
          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 p-4">
            <h2 className="font-bold flex items-center gap-2 mb-2"><Trophy className="w-4 h-4 text-amber-500" /> Yeni rekorlar</h2>
            <ul className="space-y-1.5">
              {prs.map(p => <li key={p.exerciseId} className="text-sm"><span className="font-bold">{p.name}</span> <span className="text-slate-500">— {p.text}</span></li>)}
            </ul>
          </section>
        )}
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
          {session.exercises.map(l => (
            <div key={l.exerciseId} className="px-4 py-3">
              <p className="font-bold text-sm">{l.name}</p>
              <p className="text-xs text-slate-500 mt-0.5">{doneSets(l).map(s => setText(s)).join(' · ')}</p>
            </div>
          ))}
        </section>
      </main>
      <div className="max-w-xl w-full mx-auto px-5 pb-8" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 24px)' }}>
        <button onClick={onDone} className="w-full py-4 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-black">Tamam</button>
      </div>
    </div>
  );
}

