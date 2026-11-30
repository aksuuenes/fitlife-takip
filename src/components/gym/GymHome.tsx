import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence } from 'motion/react';
import { ChevronRight, Dumbbell, Play, Plus, Trash2, Check, Loader2 } from 'lucide-react';
import BottomSheet from '../ui/BottomSheet';
import { gymDraft, useGym } from '../../hooks/useGym';
import { GymSession, doneSets, newId, sessionFromDay, sessionMinutes, sessionSetCount, sessionVolume, setText } from '../../lib/gym';
import { gymExercise } from '../../lib/gymExercises';
import { GYM_PROGRAMS, GymProgram, gymProgram } from '../../lib/gymPrograms';
import { toDateKey } from '../../lib/nutrition';
import ExerciseAnim from './anim/ExerciseAnim';
import { hasAnim } from './anim/specs';

const dayLabel = (key: string) => {
  const today = toDateKey(new Date());
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (key === today) return 'Bugün';
  if (key === toDateKey(y)) return 'Dün';
  return new Date(key + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'short' });
};

/** Salon: program, sıradaki gün, boş antrenman ve son antrenmanlar. */
export default function GymHome() {
  const navigate = useNavigate();
  const gym = useGym();
  const [choosing, setChoosing] = useState(false);
  const [preview, setPreview] = useState<GymProgram | null>(null);
  const [detail, setDetail] = useState<GymSession | null>(null);
  const [draft, setDraft] = useState(() => gymDraft.get(gym.profileId));

  const program = gymProgram(gym.settings.programId);
  const dayIndex = program ? (gym.settings.nextDay ?? 0) % program.days.length : 0;
  const day = program?.days[dayIndex];

  const start = (s: GymSession) => {
    if (draft && !window.confirm('Yarım kalan antrenmanın silinip yenisi başlatılsın mı?')) return;
    gymDraft.set(gym.profileId, s);
    navigate('/gym-session');
  };
  const startDay = (p: GymProgram, i: number) =>
    start(sessionFromDay(p.days[i].name, p.days[i].exercises, gym.sessions, toDateKey(new Date()), { programId: p.id, dayIndex: i }));
  const startEmpty = () =>
    start({ id: newId(), date: toDateKey(new Date()), startedAt: new Date().toISOString(), title: 'Serbest antrenman', exercises: [] });

  const choose = async (p: GymProgram) => {
    await gym.saveSettings({ ...gym.settings, programId: p.id, nextDay: 0 });
    setPreview(null);
    setChoosing(false);
  };

  const recent = gym.sessions.slice(0, 8);
  const weekCount = useMemo(() => {
    const d = new Date(); const dow = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dow);
    const from = toDateKey(d);
    return gym.sessions.filter(s => s.date >= from).length;
  }, [gym.sessions]);

  return (
    <div className="space-y-5">
      {draft && (
        <div className="bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-2xl p-4 flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <p className="font-bold text-sm">Yarım kalan antrenman</p>
            <p className="text-xs text-slate-500 truncate">{draft.title} · {sessionSetCount(draft)} set yapıldı</p>
          </div>
          <button onClick={() => { gymDraft.clear(gym.profileId); setDraft(null); }} className="w-10 h-10 rounded-xl text-slate-400 flex items-center justify-center" aria-label="Yarım kalan antrenmanı sil"><Trash2 className="w-4 h-4" /></button>
          <button onClick={() => navigate('/gym-session')} className="h-10 px-4 rounded-xl bg-amber-500 text-white font-bold text-sm">Devam et</button>
        </div>
      )}

      {gym.loading ? (
        <div className="py-10 flex justify-center text-slate-400"><Loader2 className="w-5 h-5 animate-spin" /></div>
      ) : program && day && !choosing ? (
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 overflow-hidden">
          <div className="p-5 pb-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-400">{program.name} · {program.perWeek}</p>
              <button onClick={() => setChoosing(true)} className="text-xs font-bold text-emerald-600 dark:text-emerald-400">Programı değiştir</button>
            </div>
            <h2 className="text-xl font-display font-black mt-1">Sıradaki: {day.name}</h2>
            <p className="text-xs text-slate-400 mt-0.5">{program.days.length} günlük döngünün {dayIndex + 1}. günü · bu hafta {weekCount} antrenman</p>
          </div>
          <ul className="border-t border-slate-100 dark:border-slate-800 divide-y divide-slate-50 dark:divide-slate-800/70">
            {day.exercises.map(e => (
              <li key={e.id} className="px-5 py-2 flex items-center justify-between gap-3 text-sm">
                <span className="w-9 h-9 shrink-0 rounded-lg bg-slate-50 dark:bg-slate-100 overflow-hidden">{hasAnim(e.id) && <ExerciseAnim id={e.id} still={0.6} className="w-full h-full" />}</span>
                <span className="flex-1 font-medium text-slate-700 dark:text-slate-200 truncate">{gymExercise(e.id)?.name}</span>
                <span className="text-slate-400 tabular-nums shrink-0">{e.sets} × {e.reps[0]}–{e.reps[1]}{e.id === 'plank' ? ' sn' : ''}</span>
              </li>
            ))}
          </ul>
          <div className="p-4 grid grid-cols-[1fr_auto] gap-2">
            <button onClick={() => startDay(program, dayIndex)} className="h-12 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-black flex items-center justify-center gap-2">
              <Play className="w-4 h-4 fill-current" /> Antrenmana başla
            </button>
            <DayMenu program={program} current={dayIndex} onPick={i => gym.saveSettings({ ...gym.settings, nextDay: i })} />
          </div>
        </section>
      ) : (
        <section className="space-y-3">
          <div>
            <h2 className="text-lg font-display font-black">Bir program seç</h2>
            <p className="text-sm text-slate-500">Program günleri sırayla gelir; her harekette geçen seferki ağırlığın hazır yazılır.</p>
          </div>
          {GYM_PROGRAMS.map(p => (
            <button key={p.id} onClick={() => setPreview(p)}
              className={`w-full text-left bg-white dark:bg-slate-900 rounded-2xl border p-4 flex items-center gap-3 ${p.id === program?.id ? 'border-emerald-500' : 'border-slate-100 dark:border-slate-800'}`}>
              <div className="flex-1 min-w-0">
                <p className="font-bold">{p.name}</p>
                <p className="text-xs text-slate-400 mt-0.5">{p.perWeek} · {p.level}</p>
                <p className="text-sm text-slate-500 mt-1">{p.short}</p>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
            </button>
          ))}
          {choosing && <button onClick={() => setChoosing(false)} className="w-full py-2 text-sm font-bold text-slate-500">Vazgeç</button>}
        </section>
      )}

      <button onClick={startEmpty} className="w-full h-12 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-bold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-2">
        <Plus className="w-4 h-4" /> Programsız başla
      </button>

      <section>
        <h2 className="font-display font-black text-lg mb-2">Son antrenmanlar</h2>
        {recent.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-sm text-slate-500">
            <Dumbbell className="w-6 h-6 mx-auto mb-2 text-slate-300" />
            İlk salon antrenmanını kaydettiğinde burada görünecek.
          </div>
        ) : (
          <ul className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 divide-y divide-slate-50 dark:divide-slate-800/70">
            {recent.map(s => (
              <li key={s.id}>
                <button onClick={() => setDetail(s)} className="w-full text-left px-4 py-3 flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm truncate">{s.title}</p>
                    <p className="text-xs text-slate-400">{dayLabel(s.date)} · {sessionSetCount(s)} set{sessionMinutes(s) ? ` · ${sessionMinutes(s)} dk` : ''}</p>
                  </div>
                  <span className="text-xs font-bold text-slate-500 tabular-nums">{Math.round(sessionVolume(s)).toLocaleString('tr-TR')} kg</span>
                  <ChevronRight className="w-4 h-4 text-slate-300" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <AnimatePresence>
        {preview && (
          <BottomSheet onClose={() => setPreview(null)}>
            <div className="px-5 pt-5 pb-5 space-y-4 overflow-y-auto">
              <div>
                <h3 className="text-xl font-display font-black">{preview.name}</h3>
                <p className="text-sm text-slate-500">{preview.perWeek} · {preview.level}</p>
                <p className="text-sm text-slate-500 mt-1">{preview.short}</p>
              </div>
              {preview.days.map((d, i) => (
                <div key={i} className="bg-slate-50 dark:bg-slate-800 rounded-2xl p-3">
                  <p className="font-bold text-sm mb-1.5">{i + 1}. gün · {d.name}</p>
                  <ul className="space-y-1">
                    {d.exercises.map(e => (
                      <li key={e.id} className="flex justify-between gap-3 text-sm">
                        <span className="text-slate-600 dark:text-slate-300 truncate">{gymExercise(e.id)?.name}</span>
                        <span className="text-slate-400 tabular-nums shrink-0">{e.sets} × {e.reps[0]}–{e.reps[1]}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <button onClick={() => choose(preview)} className="w-full py-3.5 rounded-2xl bg-emerald-500 text-white font-black flex items-center justify-center gap-2">
                <Check className="w-4 h-4" /> Bu programı seç
              </button>
            </div>
          </BottomSheet>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {detail && (
          <BottomSheet onClose={() => setDetail(null)}>
            <div className="px-5 pt-5 pb-5 space-y-3 overflow-y-auto">
              <div>
                <h3 className="text-xl font-display font-black">{detail.title}</h3>
                <p className="text-sm text-slate-500">{dayLabel(detail.date)} · {sessionSetCount(detail)} set · {Math.round(sessionVolume(detail)).toLocaleString('tr-TR')} kg{sessionMinutes(detail) ? ` · ${sessionMinutes(detail)} dk` : ''}</p>
              </div>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {detail.exercises.map((l, i) => (
                  <li key={i} className="py-2.5">
                    <p className="font-bold text-sm">{l.name}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{doneSets(l).map(s => setText(s)).join(' · ')}</p>
                  </li>
                ))}
              </ul>
              <button onClick={async () => { if (window.confirm('Bu antrenman silinsin mi?')) { await gym.deleteSession(detail.id); setDetail(null); } }}
                className="w-full py-3 rounded-2xl text-rose-500 font-bold flex items-center justify-center gap-1.5"><Trash2 className="w-4 h-4" /> Antrenmanı sil</button>
            </div>
          </BottomSheet>
        )}
      </AnimatePresence>
    </div>
  );
}

function DayMenu({ program, current, onPick }: { program: GymProgram; current: number; onPick: (i: number) => void }) {
  return (
    <select aria-label="Başka bir günü seç" value={current} onChange={e => onPick(Number(e.target.value))}
      className="h-12 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-bold text-slate-600 dark:text-slate-300 max-w-[120px]">
      {program.days.map((d, i) => <option key={i} value={i}>{d.name.split(' (')[0]}</option>)}
    </select>
  );
}
