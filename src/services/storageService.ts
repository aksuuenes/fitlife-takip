import { HealthRecord, UserProfile, Note, MealEntry } from '../types';
import type { NutritionSettings } from '../lib/nutrition';
import type { GymSession, GymSettings } from '../lib/gym';

// Mock/LocalStorage Fallback Service
const STORAGE_KEY_RECORDS = 'fitlife_records';
const STORAGE_KEY_PROFILE = 'fitlife_profile';
const STORAGE_KEY_WATER = 'fitlife_water';
const STORAGE_KEY_WORKOUT = 'fitlife_workout';
const STORAGE_KEY_MEALS = 'fitlife_meals';

export const storageService = {
  getRecords: (profileId: string = 'local'): HealthRecord[] => {
    const key = `${STORAGE_KEY_RECORDS}_${profileId}`;
    const data = localStorage.getItem(key);
    try { return data ? JSON.parse(data) : []; } catch (e) { return []; }
  },
  saveRecord: (record: HealthRecord, profileId: string = 'local') => {
    const records = storageService.getRecords(profileId);
    const existingIndex = records.findIndex(r => r.id === record.id);
    if (existingIndex > -1) {
      records[existingIndex] = record;
    } else {
      records.push(record);
    }
    localStorage.setItem(`${STORAGE_KEY_RECORDS}_${profileId}`, JSON.stringify(records));
  },
  deleteRecord: (id: string, profileId: string = 'local') => {
    const records = storageService.getRecords(profileId).filter(r => r.id !== id);
    localStorage.setItem(`${STORAGE_KEY_RECORDS}_${profileId}`, JSON.stringify(records));
  },
  getProfile: (): UserProfile | null => {
    const data = localStorage.getItem(STORAGE_KEY_PROFILE);
    try { return data ? JSON.parse(data) : null; } catch (e) { return null; }
  },
  saveProfile: (profile: UserProfile) => {
    localStorage.setItem(STORAGE_KEY_PROFILE, JSON.stringify(profile));
  },
  getMeals: (date: string, profileId: string = 'local'): MealEntry[] => {
    const key = `${STORAGE_KEY_MEALS}_${profileId}`;
    let all: Record<string, MealEntry[]> = {};
    try { all = JSON.parse(localStorage.getItem(key) || '{}'); } catch (e) { all = {}; }
    return all[date] || [];
  },
  saveMeals: (date: string, entries: MealEntry[], profileId: string = 'local') => {
    const key = `${STORAGE_KEY_MEALS}_${profileId}`;
    let all: Record<string, MealEntry[]> = {};
    try { all = JSON.parse(localStorage.getItem(key) || '{}'); } catch (e) { all = {}; }
    all[date] = entries;
    localStorage.setItem(key, JSON.stringify(all));
  },
  getNutritionSettings: (profileId: string = 'local'): Partial<NutritionSettings> | null => {
    try { return JSON.parse(localStorage.getItem(`fitlife_nutrition_settings_${profileId}`) || 'null'); } catch { return null; }
  },
  saveNutritionSettings: (settings: NutritionSettings, profileId: string = 'local') => {
    localStorage.setItem(`fitlife_nutrition_settings_${profileId}`, JSON.stringify(settings));
  },
  getWaterIntake: (date: string, profileId: string = 'local'): number => {
    const key = `${STORAGE_KEY_WATER}_${profileId}`;
    let all = {};
    try { all = JSON.parse(localStorage.getItem(key) || '{}'); } catch (e) { all = {}; }
    return all[date] || 0;
  },
  saveWaterIntake: (date: string, amount: number, profileId: string = 'local') => {
    const key = `${STORAGE_KEY_WATER}_${profileId}`;
    let all = {};
    try { all = JSON.parse(localStorage.getItem(key) || '{}'); } catch (e) { all = {}; }
    all[date] = amount;
    localStorage.setItem(key, JSON.stringify(all));
  },
  getWorkoutStatus: (date: string, profileId: string = 'local'): boolean => {
    const key = `${STORAGE_KEY_WORKOUT}_${profileId}`;
    let all = {};
    try { all = JSON.parse(localStorage.getItem(key) || '{}'); } catch (e) { all = {}; }
    const entry = all[date];
    if (typeof entry === 'object' && entry !== null) {
      return !!entry.completed;
    }
    return !!entry;
  },
  getWorkoutDetails: (date: string, profileId: string = 'local'): { completed: boolean; mood?: string; note?: string } | null => {
    const key = `${STORAGE_KEY_WORKOUT}_${profileId}`;
    let all = {};
    try { all = JSON.parse(localStorage.getItem(key) || '{}'); } catch (e) { all = {}; }
    const entry = all[date];
    if (typeof entry === 'object' && entry !== null) {
      return entry;
    } else if (entry) {
      return { completed: true, mood: '', note: '' };
    }
    return null;
  },
  getWorkoutHistory: (profileId: string = 'local'): any[] => {
    const key = `${STORAGE_KEY_WORKOUT}_${profileId}`;
    let all = {};
    try { all = JSON.parse(localStorage.getItem(key) || '{}'); } catch (e) { all = {}; }
    return Object.entries(all).map(([date, val]: [string, any]) => {
      if (typeof val === 'object' && val !== null) {
        return { date, ...val };
      }
      return { date, completed: !!val, mood: '', note: '' };
    }).sort((a, b) => b.date.localeCompare(a.date));
  },
  saveWorkoutStatus: (date: string, completed: boolean, profileId: string = 'local', mood?: string, note?: string, workoutTitle?: string, exercises?: string[]) => {
    const key = `${STORAGE_KEY_WORKOUT}_${profileId}`;
    let all = {};
    try { all = JSON.parse(localStorage.getItem(key) || '{}'); } catch (e) { all = {}; }
    all[date] = { 
      completed, 
      mood: mood || '', 
      note: note || '',
      workoutTitle: workoutTitle || 'Profesyonel Antrenman',
      exercises: exercises || [],
      lastUpdated: new Date().toISOString()
    };
    localStorage.setItem(key, JSON.stringify(all));
  },
  getCustomWorkoutRoutines: (profileId: string = 'local'): any[] => {
    const key = `fitlife_custom_routines_${profileId}`;
    try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch (e) { return []; }
  },
  saveCustomWorkoutRoutine: (profileId: string = 'local', routine: any) => {
    const key = `fitlife_custom_routines_${profileId}`;
    const routines = storageService.getCustomWorkoutRoutines(profileId);
    const existingIndex = routines.findIndex(r => r.id === routine.id);
    if (existingIndex > -1) {
      routines[existingIndex] = routine;
    } else {
      routines.push(routine);
    }
    localStorage.setItem(key, JSON.stringify(routines));
  },
  deleteCustomWorkoutRoutine: (profileId: string = 'local', routineId: string) => {
    const key = `fitlife_custom_routines_${profileId}`;
    const routines = storageService.getCustomWorkoutRoutines(profileId).filter(r => r.id !== routineId);
    localStorage.setItem(key, JSON.stringify(routines));
  },
  getSupplements: (date: string, profileId: string = 'local'): { [key: string]: boolean } => {
    const key = `fitlife_supplements_${profileId}`;
    let all = {};
    try { all = JSON.parse(localStorage.getItem(key) || '{}'); } catch (e) { all = {}; }
    return all[date] || {};
  },
  saveSupplements: (date: string, supplements: { [key: string]: boolean }, profileId: string = 'local') => {
    const key = `fitlife_supplements_${profileId}`;
    let all = {};
    try { all = JSON.parse(localStorage.getItem(key) || '{}'); } catch (e) { all = {}; }
    all[date] = supplements;
    localStorage.setItem(key, JSON.stringify(all));
  },
  getSupplementDosages: (profileId: string = 'local'): { [key: string]: string } => {
    const key = `fitlife_supplement_dosages_${profileId}`;
    try { return JSON.parse(localStorage.getItem(key) || '{}'); } catch (e) { return {}; }
  },
  saveSupplementDosages: (dosages: { [key: string]: string }, profileId: string = 'local') => {
    const key = `fitlife_supplement_dosages_${profileId}`;
    localStorage.setItem(key, JSON.stringify(dosages));
  },
  getNotes: (profileId: string = 'local'): Note[] => {
    const key = `fitlife_notes_${profileId}`;
    const data = localStorage.getItem(key);
    try { return data ? JSON.parse(data) : []; } catch (e) { return []; }
  },
  saveNote: (note: Note, profileId: string = 'local') => {
    const notes = storageService.getNotes(profileId);
    const existingIndex = notes.findIndex(n => n.id === note.id);
    if (existingIndex > -1) {
      notes[existingIndex] = note;
    } else {
      notes.unshift(note);
    }
    localStorage.setItem(`fitlife_notes_${profileId}`, JSON.stringify(notes));
  },
  deleteNote: (noteId: string, profileId: string = 'local') => {
    const notes = storageService.getNotes(profileId).filter(n => n.id !== noteId);
    localStorage.setItem(`fitlife_notes_${profileId}`, JSON.stringify(notes));
  },
  getSupplementList: (profileId: string = 'local'): { id: string, name: string, dosage: string }[] | null => {
    const raw = localStorage.getItem(`fitlife_supplement_list_${profileId}`);
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { return null; }
  },
  saveSupplementList: (items: { id: string, name: string, dosage: string }[], profileId: string = 'local') => {
    localStorage.setItem(`fitlife_supplement_list_${profileId}`, JSON.stringify(items));
  },
  getMedicationList: (profileId: string = 'local'): { id: string, name: string, dosage: string }[] => {
    const key = `fitlife_medication_list_${profileId}`;
    try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch (e) { return []; }
  },
  saveMedicationList: (list: { id: string, name: string, dosage: string }[], profileId: string = 'local') => {
    const key = `fitlife_medication_list_${profileId}`;
    localStorage.setItem(key, JSON.stringify(list));
  },
  getMedicationLogs: (date: string, profileId: string = 'local'): { [key: string]: boolean } => {
    const key = `fitlife_medication_logs_${profileId}`;
    let all = {};
    try { all = JSON.parse(localStorage.getItem(key) || '{}'); } catch (e) { all = {}; }
    return all[date] || {};
  },
  saveMedicationLogs: (date: string, logs: { [key: string]: boolean }, profileId: string = 'local') => {
    const key = `fitlife_medication_logs_${profileId}`;
    let all = {};
    try { all = JSON.parse(localStorage.getItem(key) || '{}'); } catch (e) { all = {}; }
    all[date] = logs;
    localStorage.setItem(key, JSON.stringify(all));
  },

  // ---- Salon antrenmanları ----
  getGymSessions: (profileId: string = 'local'): GymSession[] => {
    try {
      const list: GymSession[] = JSON.parse(localStorage.getItem(`fitlife_gym_sessions_${profileId}`) || '[]');
      return list.sort((a, b) => b.date.localeCompare(a.date) || b.startedAt.localeCompare(a.startedAt));
    } catch { return []; }
  },
  saveGymSession: (session: GymSession, profileId: string = 'local') => {
    const list = storageService.getGymSessions(profileId).filter(s => s.id !== session.id);
    localStorage.setItem(`fitlife_gym_sessions_${profileId}`, JSON.stringify([session, ...list]));
  },
  deleteGymSession: (id: string, profileId: string = 'local') => {
    const list = storageService.getGymSessions(profileId).filter(s => s.id !== id);
    localStorage.setItem(`fitlife_gym_sessions_${profileId}`, JSON.stringify(list));
  },
  getGymSettings: (profileId: string = 'local'): GymSettings | null => {
    try { return JSON.parse(localStorage.getItem(`fitlife_gym_settings_${profileId}`) || 'null'); } catch { return null; }
  },
  saveGymSettings: (settings: GymSettings, profileId: string = 'local') => {
    localStorage.setItem(`fitlife_gym_settings_${profileId}`, JSON.stringify(settings));
  }
};
