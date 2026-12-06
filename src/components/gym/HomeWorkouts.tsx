import React, { Suspense, lazy, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Play, BookOpen, ClipboardList, Flower2 } from 'lucide-react';
import { EXERCISE_DATABASE } from '../../constants';
import { Exercise } from '../../types';
import { Loader2 } from 'lucide-react';

// Alt sayfalar yalnızca açıldığında yüklenir
const YogaPosterStudio = lazy(() => import('../YogaPosterStudio'));
const CustomWorkoutPlanner = lazy(() => import('../CustomWorkoutPlanner'));
const ExerciseLibrary = lazy(() => import('../ExerciseLibrary'));

const SubLoader = () => <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-emerald-500" /></div>;

type Focus = 'full' | 'upper' | 'lower' | 'core';
const FOCUS: [Focus, string][] = [['full', 'Tüm vücut'], ['upper', 'Üst vücut'], ['lower', 'Alt vücut'], ['core', 'Karın']];
const LENGTH: [number, string, string][] = [[4, 'Kısa', '≈5 dk'], [6, 'Orta', '≈8 dk'], [8, 'Uzun', '≈12 dk']];

const YOGA = ['y_easy_sitting', 'y_lotus', 'y_low_lunge', '42', '40', 'y_calf_stretch_block', '45'];

const pick = (ids: string[]) => ids.map(id => EXERCISE_DATABASE.find(x => x.id === id)).filter((x): x is Exercise => !!x);

/** Ev: ekipmansız, süreyle akan antrenmanlar. Tek ekranda odak + süre seçip başlanır. */
export default function HomeWorkouts() {
  const navigate = useNavigate();
  const [focus, setFocus] = useState<Focus>('full');
  const [size, setSize] = useState(6);
  const [sub, setSub] = useState<'main' | 'planner' | 'library' | 'yoga'>('main');

  const run = (list: Exercise[], title: string, params: Record<string, string> = {}) => {
    if (!list.length) return;
    sessionStorage.setItem('current_workout', JSON.stringify(list));
    sessionStorage.setItem('workout_params', JSON.stringify({ goal: 'get_fit', level: 'intermediate', energy: 'medium', ...params, title }));
    navigate('/workout-active');
  };

  const startQuick = () => {
    const pool = EXERCISE_DATABASE.filter(ex =>
      ex.equipment.every(e => e === 'none') && ex.category !== 'yoga' && !ex.id.startsWith('sp_') &&
      (focus === 'full' ? true : ex.category === focus));
    const label = FOCUS.find(f => f[0] === focus)![1];
    // Hareket az olan bölgelerde liste tur tur tekrar eder (devre antrenmanı gibi)
    const list = Array.from({ length: size }, (_, i) => {
      const ex = pool[i % pool.length];
      return i < pool.length ? ex : { ...ex, id: `${ex.id}-tur${Math.floor(i / pool.length) + 1}` };
    });
    run(list, `${label} · ${size} hareket`);
  };

  if (sub !== 'main') {
    return (
      <div className="space-y-4">
        <button onClick={() => setSub('main')} className="flex items-center gap-1 text-sm font-bold text-slate-500"><ChevronLeft className="w-4 h-4" /> Ev antrenmanı</button>
        <Suspense fallback={<SubLoader />}>
          {sub === 'planner' && <CustomWorkoutPlanner />}
          {sub === 'library' && <ExerciseLibrary />}
          {sub === 'yoga' && <YogaPosterStudio />}
        </Suspense>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 p-5 space-y-4">
        <div>
          <h2 className="text-lg font-display font-black">Hızlı antrenman</h2>
          <p className="text-sm text-slate-500">Ekipmansız. Hareketler süreyle akar, aralarda kısa dinlenme olur.</p>
        </div>
        <div>
          <p className="text-xs font-bold text-slate-500 mb-2">Bölge</p>
          <div className="grid grid-cols-2 gap-2">
            {FOCUS.map(([id, label]) => (
              <button key={id} onClick={() => setFocus(id)}
                className={`py-2.5 rounded-xl text-sm font-bold border ${focus === id ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'}`}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="text-xs font-bold text-slate-500 mb-2">Süre</p>
          <div className="grid grid-cols-3 gap-2">
            {LENGTH.map(([n, label, min]) => (
              <button key={n} onClick={() => setSize(n)}
                className={`py-2 rounded-xl border ${size === n ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'}`}>
                <span className="block text-sm font-bold">{label}</span>
                <span className={`block text-[11px] ${size === n ? 'opacity-70' : 'text-slate-400'}`}>{n} hareket · {min}</span>
              </button>
            ))}
          </div>
        </div>
        <button onClick={startQuick} className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-black flex items-center justify-center gap-2">
          <Play className="w-4 h-4 fill-current" /> Başla
        </button>
      </section>

      <section>
        <h2 className="font-display font-black text-lg mb-2">Hazır akış</h2>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 divide-y divide-slate-50 dark:divide-slate-800/70">
          {[
            { title: 'Yoga akışı', desc: 'Esneme ve rahatlama · 7 duruş', onClick: () => run(pick(YOGA), 'Yoga akışı', { level: 'beginner' }) },
          ].map(f => (
            <button key={f.title} onClick={f.onClick} className="w-full text-left px-4 py-3.5 flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0"><Play className="w-4 h-4 fill-current" /></span>
              <span className="flex-1 min-w-0"><span className="block font-bold text-sm">{f.title}</span><span className="block text-xs text-slate-400">{f.desc}</span></span>
              <ChevronRight className="w-4 h-4 text-slate-300" />
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2 className="font-display font-black text-lg mb-2">Diğer</h2>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 divide-y divide-slate-50 dark:divide-slate-800/70">
          {([
            ['planner', 'Kendi planım', 'Hareketleri seçip kendi ev programını oluştur', ClipboardList],
            ['library', 'Hareket kütüphanesi', 'Ev hareketlerinin yapılışı', BookOpen],
            ['yoga', 'Yoga duruşları', 'Duruşları tek tek incele', Flower2],
          ] as const).map(([id, title, desc, Icon]) => (
            <button key={id} onClick={() => setSub(id)} className="w-full text-left px-4 py-3.5 flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center shrink-0"><Icon className="w-4 h-4" /></span>
              <span className="flex-1 min-w-0"><span className="block font-bold text-sm">{title}</span><span className="block text-xs text-slate-400">{desc}</span></span>
              <ChevronRight className="w-4 h-4 text-slate-300" />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
