// "Verilerimi indir": tüm kayıtları tek bir ZIP dosyasında verir.
// İçinde Excel'de açılan CSV tabloları (Türkçe Excel için ; ayraçlı, virgüllü ondalık, UTF-8 BOM) ve tam yedek (JSON) var.
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { db } from './firebase';
import type { HealthRecord, MealEntry } from '../types';
import type { GymSession } from './gym';
import { recordDayKey } from './summaries';

type Named = { id: string; name: string };
type DayMap<T> = Record<string, T>;

export interface ExportData {
  exportedAt: string;
  profile: { id: string; name?: string };
  records: HealthRecord[];
  meals: DayMap<MealEntry[]>;
  water: DayMap<number>;
  workouts: DayMap<any>;
  gymSessions: GymSession[];
  medications: Named[];
  medicationLogs: DayMap<Record<string, boolean>>;
  supplements: Named[] | null;
  supplementLogs: DayMap<Record<string, boolean>>;
  notes: any[];
  routines: any[];
  nutritionSettings: any;
}

const DEFAULT_SUPPLEMENTS: Named[] = [
  { id: 'protein', name: 'Protein tozu' }, { id: 'creatine', name: 'Kreatin' },
  { id: 'collagen', name: 'Kolajen' }, { id: 'vitamin', name: 'Multivitamin / Omega 3' },
];

/** Hesaptaki (Firestore) veriler. */
export async function collectRemote(uid: string, pid: string, profileName?: string): Promise<ExportData> {
  const base = `users/${uid}/profiles/${pid}`;
  const all = async (path: string) => (await getDocs(collection(db, path))).docs.map(d => ({ id: d.id, data: d.data() as any }));
  const one = async (path: string) => (await getDoc(doc(db, path))).data() as any;
  const byDay = <T,>(rows: { id: string; data: any }[], pick: (d: any) => T) => Object.fromEntries(rows.map(r => [r.id, pick(r.data)])) as DayMap<T>;

  const [records, meals, water, workouts, gym, medList, medLogs, supList, supLogs, notes, routines, nutrition] = await Promise.all([
    all(`${base}/records`), all(`${base}/supplementSettings/meals/days`), all(`${base}/water`), all(`${base}/workouts`),
    all(`${base}/gymSessions`), one(`${base}/medicationConfig/list`), all(`${base}/medicationLogs`),
    one(`${base}/supplementSettings/list`), all(`${base}/supplements`), all(`${base}/notes`), all(`${base}/routines`),
    one(`${base}/supplementSettings/nutrition`),
  ]);
  return {
    exportedAt: new Date().toISOString(),
    profile: { id: pid, name: profileName },
    records: records.map(r => ({ ...r.data, id: r.id })),
    meals: byDay(meals, d => (d.entries || []) as MealEntry[]),
    water: byDay(water, d => Number(d.amount) || 0),
    workouts: byDay(workouts, d => d),
    gymSessions: gym.map(r => ({ ...r.data, id: r.id })),
    medications: medList?.list || [],
    medicationLogs: byDay(medLogs, d => d.taken || {}),
    supplements: supList ? supList.items || [] : null,
    supplementLogs: byDay(supLogs, d => d.taken || {}),
    notes: notes.map(r => ({ ...r.data, id: r.id })),
    routines: routines.map(r => ({ ...r.data, id: r.id })),
    nutritionSettings: nutrition || null,
  };
}

/** Misafir modunda bu cihazdaki (localStorage) veriler. */
export function collectLocal(pid: string, profileName?: string): ExportData {
  const read = (k: string, fb: any) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? fb; } catch { return fb; } };
  return {
    exportedAt: new Date().toISOString(),
    profile: { id: pid, name: profileName },
    records: read(`fitlife_records_${pid}`, []),
    meals: read(`fitlife_meals_${pid}`, {}),
    water: read(`fitlife_water_${pid}`, {}),
    workouts: read(`fitlife_workout_${pid}`, {}),
    gymSessions: read(`fitlife_gym_sessions_${pid}`, []),
    medications: read(`fitlife_medication_list_${pid}`, []),
    medicationLogs: read(`fitlife_medication_logs_${pid}`, {}),
    supplements: read(`fitlife_supplement_list_${pid}`, null),
    supplementLogs: read(`fitlife_supplements_${pid}`, {}),
    notes: read(`fitlife_notes_${pid}`, []),
    routines: read(`fitlife_custom_routines_${pid}`, []),
    nutritionSettings: read(`fitlife_nutrition_settings_${pid}`, null),
  };
}

// ---------- CSV ----------

const MEAL_TR: Record<string, string> = { breakfast: 'Kahvaltı', lunch: 'Öğle', dinner: 'Akşam', snack: 'Ara öğün', dessert: 'Tatlı' };

const cell = (v: unknown): string => {
  if (v === null || v === undefined || v === '') return '';
  if (typeof v === 'number') return Number.isFinite(v) ? String(Math.round(v * 100) / 100).replace('.', ',') : '';
  if (typeof v === 'boolean') return v ? 'Evet' : 'Hayır';
  const s = String(v);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (head: string[], rows: unknown[][]) =>
  '﻿' + [head, ...rows].map(r => r.map(cell).join(';')).join('\r\n') + '\r\n';

const dayOf = (iso: string) => (iso ? recordDayKey(iso) : '');
const sortDesc = <T,>(a: [string, T][]) => a.sort((x, y) => y[0].localeCompare(x[0]));

export function buildFiles(d: ExportData): Record<string, string> {
  const files: Record<string, string> = {};

  files['kilo-ve-olcumler.csv'] = toCsv(
    ['Tarih', 'Kilo (kg)', 'Boy (cm)', 'BMI', 'Yağ (%)', 'Kas (kg)', 'Uyku (saat)', 'Adım', 'Nabız', 'Not'],
    [...d.records].sort((a, b) => (b.date || '').localeCompare(a.date || ''))
      .map(r => [dayOf(r.date), r.weight, r.height, r.bmi, r.bodyFat, r.muscleMass, r.sleepHours, r.steps, r.heartRate, r.notes]),
  );

  files['ogunler.csv'] = toCsv(
    ['Tarih', 'Öğün', 'Besin', 'Miktar', 'Kalori (kcal)', 'Protein (g)', 'Karbonhidrat (g)', 'Yağ (g)', 'Şeker (g)'],
    sortDesc(Object.entries(d.meals)).flatMap(([day, list]) =>
      (list || []).map(e => [day, MEAL_TR[e.meal] || e.meal, e.name, e.portion, e.kcal, e.protein, e.carbs, e.fat, e.sugar])),
  );

  const meds = d.medications || [];
  const sups = d.supplements ?? DEFAULT_SUPPLEMENTS;
  const gymByDay: Record<string, GymSession[]> = {};
  d.gymSessions.forEach(s => (gymByDay[s.date] ||= []).push(s));
  const days = new Set([...Object.keys(d.meals), ...Object.keys(d.water), ...Object.keys(d.workouts),
    ...Object.keys(d.medicationLogs), ...Object.keys(d.supplementLogs), ...Object.keys(gymByDay)]);
  const count = (taken: Record<string, boolean> | undefined, list: Named[]) =>
    list.length ? `${list.filter(x => taken?.[x.id]).length}/${list.length}` : '';
  files['gunluk-ozet.csv'] = toCsv(
    ['Tarih', 'Kalori (kcal)', 'Protein (g)', 'Karbonhidrat (g)', 'Yağ (g)', 'Su (ml)', 'İlaç', 'Takviye', 'Antrenman'],
    [...days].filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k)).sort().reverse().map(day => {
      const m = d.meals[day] || [];
      const sum = (f: keyof MealEntry) => m.reduce((t, e) => t + (Number(e[f]) || 0), 0);
      const w = d.workouts[day];
      const trained = !!gymByDay[day]?.length || w === true || !!w?.completed;
      return [day, m.length ? sum('kcal') : '', m.length ? sum('protein') : '', m.length ? sum('carbs') : '', m.length ? sum('fat') : '',
        d.water[day] || '', count(d.medicationLogs[day], meds), count(d.supplementLogs[day], sups), trained];
    }),
  );

  files['antrenmanlar.csv'] = toCsv(
    ['Tarih', 'Antrenman', 'Hareket', 'Set', 'Kg', 'Tekrar'],
    [...d.gymSessions].sort((a, b) => b.date.localeCompare(a.date)).flatMap(s =>
      s.exercises.flatMap(ex => ex.sets.filter(st => st.done).map((st, i) => [s.date, s.title, ex.name, i + 1, st.kg, st.reps]))),
  );

  const nameOf = (list: Named[], id: string) => list.find(x => x.id === id)?.name || id;
  files['ilac-ve-takviye.csv'] = toCsv(
    ['Tarih', 'Tür', 'Ad', 'Alındı'],
    [
      ...Object.entries(d.medicationLogs).flatMap(([day, t]) => Object.entries(t || {}).map(([id, v]) => [day, 'İlaç', nameOf(meds, id), v])),
      ...Object.entries(d.supplementLogs).flatMap(([day, t]) => Object.entries(t || {}).map(([id, v]) => [day, 'Takviye', nameOf(sups, id), v])),
    ].sort((a, b) => String(b[0]).localeCompare(String(a[0]))),
  );

  files['yedek.json'] = JSON.stringify(d, null, 2);
  return files;
}

/** ZIP'i oluşturur; telefonda paylaşım sayfasını (Dosyalara Kaydet), olmazsa indirmeyi açar. */
export async function downloadZip(d: ExportData) {
  const { zipSync, strToU8 } = await import('fflate');
  const files = buildFiles(d);
  const zip = zipSync(Object.fromEntries(Object.entries(files).map(([n, c]) => [n, strToU8(c)])), { level: 6 });
  const name = `fitlife-verilerim-${new Date().toISOString().slice(0, 10)}.zip`;
  const file = new File([zip], name, { type: 'application/zip' });
  const nav = navigator as Navigator & { canShare?: (d: any) => boolean };
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title: name }); return; }
    catch (e: any) { if (e?.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Özet: kaç kayıt var (karttaki bilgi satırı için). */
export const summarize = (d: ExportData) => ({
  records: d.records.length,
  mealDays: Object.keys(d.meals).length,
  gym: d.gymSessions.length,
  notes: d.notes.length,
});
