// Salon antrenmanı kayıtları: set/tekrar/kg, önceki performans, rekorlar ve ilerleme hesapları.
import { gymExercise } from './gymExercises';

export interface GymSet {
  kg: number | null; // vücut ağırlığı hareketlerinde boş olabilir (ek ağırlık)
  reps: number | null;
  done: boolean;
}

export interface GymExerciseLog {
  exerciseId: string;
  name: string; // kayıt anındaki ad (liste değişse de geçmiş okunur)
  sets: GymSet[];
  target?: [number, number]; // programdan gelen tekrar aralığı
}

export interface GymSession {
  id: string;
  date: string; // YYYY-MM-DD (yerel)
  startedAt: string; // ISO
  finishedAt?: string;
  title: string;
  programId?: string;
  dayIndex?: number;
  exercises: GymExerciseLog[];
  note?: string;
}

export interface GymSettings {
  programId?: string;
  /** Programda sıradaki günün sırası */
  nextDay?: number;
  /** Kullanıcının eklediği hareketler */
  customExercises?: { id: string; name: string; group: string; equipment: string; kind?: 'bw' }[];
}

/** Epley formülü ile tahmini 1 tekrar maksimum. */
export const e1rm = (kg: number, reps: number) => (reps <= 1 ? kg : kg * (1 + reps / 30));

const r1 = (n: number) => Math.round(n * 10) / 10;

export const doneSets = (log: GymExerciseLog) => log.sets.filter(s => s.done && (s.reps ?? 0) > 0);

/** Hareketteki en iyi set (tahmini 1TM'ye göre; ağırlıksızda en çok tekrar). */
export function bestSet(log: GymExerciseLog): GymSet | null {
  const sets = doneSets(log);
  if (!sets.length) return null;
  return sets.reduce((best, s) => (score(s) > score(best) ? s : best));
}
const score = (s: GymSet) => ((s.kg ?? 0) > 0 ? e1rm(s.kg!, s.reps ?? 0) : (s.reps ?? 0) / 1000);

export const exerciseVolume = (log: GymExerciseLog) =>
  doneSets(log).reduce((v, s) => v + (s.kg ?? 0) * (s.reps ?? 0), 0);
export const sessionVolume = (s: GymSession) => s.exercises.reduce((v, l) => v + exerciseVolume(l), 0);
export const sessionSetCount = (s: GymSession) => s.exercises.reduce((n, l) => n + doneSets(l).length, 0);
export const sessionMinutes = (s: GymSession) =>
  s.finishedAt ? Math.max(1, Math.round((Date.parse(s.finishedAt) - Date.parse(s.startedAt)) / 60000)) : 0;

/** Bu hareketin son yapıldığı antrenmandaki setler (yeniden eskiye sıralı geçmiş varsayılır). */
export function lastPerformance(history: GymSession[], exerciseId: string, excludeId?: string): GymSet[] | null {
  for (const s of history) {
    if (s.id === excludeId) continue;
    const log = s.exercises.find(l => l.exerciseId === exerciseId);
    if (log && doneSets(log).length) return doneSets(log);
  }
  return null;
}

/**
 * Basit ilerleme önerisi: geçen sefer tüm setlerde hedef aralığın üstüne ulaşıldıysa ağırlığı artır,
 * yoksa aynı ağırlıkla tekrar sayısını artırmaya çalış.
 */
export function suggestion(last: GymSet[] | null, target?: [number, number], exerciseId?: string): string | null {
  if (!last || !last.length || !target) return null;
  const weighted = last.some(s => (s.kg ?? 0) > 0);
  if (!weighted) return null;
  const top = Math.max(...last.map(s => s.kg ?? 0));
  const topSets = last.filter(s => (s.kg ?? 0) === top);
  const hitTop = topSets.every(s => (s.reps ?? 0) >= target[1]);
  if (!hitTop) return `${fmtKg(top)} kg ile ${target[1]} tekrara ulaşmaya çalış`;
  const ex = exerciseId ? gymExercise(exerciseId) : undefined;
  const step = ex && (ex.group === 'bacak' || ex.id === 'deadlift') && ex.equipment === 'barbell' ? 5 : 2.5;
  return `Ağırlığı artır: ${fmtKg(top + step)} kg dene`;
}

export const fmtKg = (n: number) => String(r1(n)).replace('.', ',');

export function setText(s: GymSet, bw?: boolean) {
  const reps = s.reps ?? 0;
  if ((s.kg ?? 0) > 0) return `${fmtKg(s.kg!)} kg × ${reps}`;
  return bw ? `${reps} tekrar` : `${reps} tekrar`;
}

export interface PR { exerciseId: string; name: string; kind: 'e1rm' | 'kg' | 'reps'; value: number; text: string }

/** Bu antrenmanda kırılan rekorlar (önceki tüm antrenmanlara göre). İlk kez yapılan hareket rekor sayılmaz. */
export function findPRs(session: GymSession, history: GymSession[]): PR[] {
  const prs: PR[] = [];
  for (const log of session.exercises) {
    const sets = doneSets(log);
    if (!sets.length) continue;
    const prev = history.filter(h => h.id !== session.id && h.date <= session.date)
      .flatMap(h => h.exercises.filter(l => l.exerciseId === log.exerciseId).flatMap(doneSets));
    if (!prev.length) continue;
    const weighted = sets.some(s => (s.kg ?? 0) > 0);
    if (weighted) {
      const maxKg = Math.max(...sets.map(s => s.kg ?? 0));
      const prevMaxKg = Math.max(...prev.map(s => s.kg ?? 0));
      const best = Math.max(...sets.filter(s => (s.kg ?? 0) > 0).map(s => e1rm(s.kg!, s.reps!)));
      const prevBest = Math.max(0, ...prev.filter(s => (s.kg ?? 0) > 0).map(s => e1rm(s.kg!, s.reps!)));
      if (maxKg > prevMaxKg) prs.push({ exerciseId: log.exerciseId, name: log.name, kind: 'kg', value: maxKg, text: `En ağır: ${fmtKg(maxKg)} kg` });
      else if (best > prevBest + 0.01) prs.push({ exerciseId: log.exerciseId, name: log.name, kind: 'e1rm', value: best, text: `Tahmini 1 tekrar maks.: ${fmtKg(best)} kg` });
    } else {
      const maxReps = Math.max(...sets.map(s => s.reps ?? 0));
      const prevMax = Math.max(...prev.map(s => s.reps ?? 0));
      if (maxReps > prevMax) prs.push({ exerciseId: log.exerciseId, name: log.name, kind: 'reps', value: maxReps, text: `En çok tekrar: ${maxReps}` });
    }
  }
  return prs;
}

export interface ExercisePoint { date: string; best: number; maxKg: number; volume: number }

/** Bir hareketin antrenman başına gelişimi (eskiden yeniye). best = tahmini 1TM ya da ağırlıksızda en çok tekrar. */
export function exerciseHistory(history: GymSession[], exerciseId: string): ExercisePoint[] {
  return history
    .map(s => ({ s, log: s.exercises.find(l => l.exerciseId === exerciseId) }))
    .filter(x => x.log && doneSets(x.log).length)
    .map(({ s, log }) => {
      const sets = doneSets(log!);
      const weighted = sets.some(t => (t.kg ?? 0) > 0);
      return {
        date: s.date,
        best: r1(weighted ? Math.max(...sets.filter(t => (t.kg ?? 0) > 0).map(t => e1rm(t.kg!, t.reps!))) : Math.max(...sets.map(t => t.reps ?? 0))),
        maxKg: Math.max(...sets.map(t => t.kg ?? 0)),
        volume: Math.round(exerciseVolume(log!)),
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Geçmişte yapılmış hareketler, en sık yapılandan aza. */
export function trainedExercises(history: GymSession[]): { id: string; name: string; count: number; last: string }[] {
  const map = new Map<string, { id: string; name: string; count: number; last: string }>();
  for (const s of history) for (const l of s.exercises) {
    if (!doneSets(l).length) continue;
    const m = map.get(l.exerciseId);
    if (m) { m.count++; if (s.date > m.last) m.last = s.date; }
    else map.set(l.exerciseId, { id: l.exerciseId, name: l.name, count: 1, last: s.date });
  }
  return [...map.values()].sort((a, b) => b.count - a.count || b.last.localeCompare(a.last));
}

export const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

/** Programdaki bir günden boş antrenman oluşturur; setler geçen seferki ağırlıkla önceden doldurulur. */
export function sessionFromDay(
  title: string, items: { id: string; sets: number; reps?: [number, number] }[], history: GymSession[],
  date: string, extra: Partial<GymSession> = {},
): GymSession {
  return {
    id: newId(), date, startedAt: new Date().toISOString(), title, ...extra,
    exercises: items.map(it => {
      const ex = gymExercise(it.id);
      const last = lastPerformance(history, it.id);
      return {
        exerciseId: it.id, name: ex?.name || it.id, target: it.reps,
        sets: Array.from({ length: it.sets }, (_, i) => ({ kg: last?.[Math.min(i, last.length - 1)]?.kg ?? null, reps: null, done: false })),
      };
    }),
  };
}
