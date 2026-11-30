// Salon hareketleri. Adlar salonlarda yaygın kullanılan haliyle (Türkçe + bilinen adı).

export type MuscleGroup = 'gogus' | 'sirt' | 'omuz' | 'bacak' | 'kol' | 'karin';
export type Equipment = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight';

export interface GymExercise {
  id: string;
  name: string;
  group: MuscleGroup;
  equipment: Equipment;
  /** 'bw' = vücut ağırlığı (kg alanı ek ağırlık için, isteğe bağlı) */
  kind?: 'bw';
}

export const MUSCLE_LABELS: Record<MuscleGroup, string> = {
  gogus: 'Göğüs', sirt: 'Sırt', omuz: 'Omuz', bacak: 'Bacak', kol: 'Kol', karin: 'Karın',
};

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  barbell: 'Halter', dumbbell: 'Dambıl', machine: 'Makine', cable: 'Kablo', bodyweight: 'Vücut ağırlığı',
};

const x = (id: string, name: string, group: MuscleGroup, equipment: Equipment, kind?: 'bw'): GymExercise =>
  ({ id, name, group, equipment, ...(kind ? { kind } : {}) });

export const GYM_EXERCISES: GymExercise[] = [
  // Göğüs
  x('bench', 'Bench press (düz bank)', 'gogus', 'barbell'),
  x('incline-bench', 'Eğimli bench press', 'gogus', 'barbell'),
  x('db-bench', 'Dambıl bench press', 'gogus', 'dumbbell'),
  x('incline-db', 'Eğimli dambıl press', 'gogus', 'dumbbell'),
  x('chest-press', 'Chest press makinesi', 'gogus', 'machine'),
  x('db-fly', 'Dambıl fly', 'gogus', 'dumbbell'),
  x('cable-fly', 'Kablo crossover', 'gogus', 'cable'),
  x('pec-deck', 'Pec deck (kelebek)', 'gogus', 'machine'),
  x('dips', 'Dips (paralel bar)', 'gogus', 'bodyweight', 'bw'),
  x('pushup', 'Şınav', 'gogus', 'bodyweight', 'bw'),
  // Sırt
  x('deadlift', 'Deadlift', 'sirt', 'barbell'),
  x('barbell-row', 'Barbell row (eğilerek çekiş)', 'sirt', 'barbell'),
  x('db-row', 'Tek kol dambıl row', 'sirt', 'dumbbell'),
  x('lat-pulldown', 'Lat pulldown (önden çekiş)', 'sirt', 'cable'),
  x('seated-row', 'Kablo row (oturarak çekiş)', 'sirt', 'cable'),
  x('pullup', 'Barfiks', 'sirt', 'bodyweight', 'bw'),
  x('tbar-row', 'T-bar row', 'sirt', 'barbell'),
  x('machine-row', 'Row makinesi', 'sirt', 'machine'),
  x('face-pull', 'Face pull', 'sirt', 'cable'),
  x('back-ext', 'Hyperextension (bel)', 'sirt', 'bodyweight', 'bw'),
  // Omuz
  x('ohp', 'Overhead press (ayakta omuz press)', 'omuz', 'barbell'),
  x('db-shoulder', 'Dambıl omuz press', 'omuz', 'dumbbell'),
  x('shoulder-machine', 'Omuz press makinesi', 'omuz', 'machine'),
  x('lateral-raise', 'Yana açış (lateral raise)', 'omuz', 'dumbbell'),
  x('cable-lateral', 'Kablo yana açış', 'omuz', 'cable'),
  x('rear-delt', 'Arka omuz (reverse fly)', 'omuz', 'dumbbell'),
  x('shrug', 'Shrug (trapez)', 'omuz', 'dumbbell'),
  // Bacak
  x('squat', 'Squat', 'bacak', 'barbell'),
  x('front-squat', 'Front squat', 'bacak', 'barbell'),
  x('leg-press', 'Leg press', 'bacak', 'machine'),
  x('rdl', 'Romanian deadlift', 'bacak', 'barbell'),
  x('lunge', 'Dambıl lunge', 'bacak', 'dumbbell'),
  x('bulgarian', 'Bulgarian split squat', 'bacak', 'dumbbell'),
  x('leg-ext', 'Leg extension (ön bacak)', 'bacak', 'machine'),
  x('leg-curl', 'Leg curl (arka bacak)', 'bacak', 'machine'),
  x('hip-thrust', 'Hip thrust', 'bacak', 'barbell'),
  x('goblet', 'Goblet squat', 'bacak', 'dumbbell'),
  x('calf-raise', 'Kalf (baldır) raise', 'bacak', 'machine'),
  // Kol
  x('barbell-curl', 'Barbell curl', 'kol', 'barbell'),
  x('db-curl', 'Dambıl curl', 'kol', 'dumbbell'),
  x('hammer-curl', 'Hammer curl', 'kol', 'dumbbell'),
  x('cable-curl', 'Kablo curl', 'kol', 'cable'),
  x('pushdown', 'Triceps pushdown (kablo)', 'kol', 'cable'),
  x('skull', 'Skull crusher', 'kol', 'barbell'),
  x('oh-triceps', 'Baş üstü triceps', 'kol', 'dumbbell'),
  x('close-bench', 'Dar tutuş bench press', 'kol', 'barbell'),
  // Karın
  x('plank', 'Plank (sn yaz)', 'karin', 'bodyweight', 'bw'),
  x('crunch', 'Crunch', 'karin', 'bodyweight', 'bw'),
  x('leg-raise', 'Asılı bacak kaldırma', 'karin', 'bodyweight', 'bw'),
  x('cable-crunch', 'Kablo crunch', 'karin', 'cable'),
  x('ab-wheel', 'Ab wheel (tekerlek)', 'karin', 'bodyweight', 'bw'),
];

const BY_ID = new Map(GYM_EXERCISES.map(e => [e.id, e]));
export const gymExercise = (id: string): GymExercise | undefined => BY_ID.get(id);

/** Kullanıcının eklediği hareketler dahil arama (Türkçe büyük/küçük harf duyarsız). */
export function searchGymExercises(query: string, list: GymExercise[] = GYM_EXERCISES): GymExercise[] {
  const q = query.trim().toLocaleLowerCase('tr-TR');
  if (!q) return list;
  return list.filter(e => e.name.toLocaleLowerCase('tr-TR').includes(q) || MUSCLE_LABELS[e.group].toLocaleLowerCase('tr-TR').includes(q));
}
