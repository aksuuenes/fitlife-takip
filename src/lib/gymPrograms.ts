// Hazır salon programları. Her gün sırayla yapılır; program kaldığın günden devam eder.

export interface ProgramExercise {
  id: string; // gymExercises id
  sets: number;
  reps: [number, number]; // hedef tekrar aralığı
}

export interface ProgramDay {
  name: string;
  exercises: ProgramExercise[];
}

export interface GymProgram {
  id: string;
  name: string;
  short: string;
  perWeek: string;
  level: string;
  days: ProgramDay[];
}

const e = (id: string, sets: number, min: number, max: number): ProgramExercise => ({ id, sets, reps: [min, max] });

export const GYM_PROGRAMS: GymProgram[] = [
  {
    id: 'full-body',
    name: 'Tüm vücut',
    short: 'Her antrenmanda tüm vücut; A ve B günleri dönüşümlü.',
    perWeek: 'Haftada 3 gün',
    level: 'Başlangıç–orta',
    days: [
      { name: 'Tüm vücut A', exercises: [e('squat', 3, 6, 10), e('bench', 3, 6, 10), e('barbell-row', 3, 8, 10), e('lateral-raise', 2, 12, 15), e('plank', 2, 30, 60)] },
      { name: 'Tüm vücut B', exercises: [e('rdl', 3, 8, 10), e('ohp', 3, 6, 10), e('lat-pulldown', 3, 10, 12), e('leg-press', 2, 10, 12), e('db-curl', 2, 10, 12), e('pushdown', 2, 10, 12)] },
    ],
  },
  {
    id: 'machines',
    name: 'Makinelerle başlangıç',
    short: 'Salona yeni başlayanlar için güvenli, makine ağırlıklı program.',
    perWeek: 'Haftada 3 gün',
    level: 'Başlangıç',
    days: [
      { name: 'Makine A', exercises: [e('chest-press', 3, 10, 12), e('lat-pulldown', 3, 10, 12), e('leg-press', 3, 10, 12), e('shoulder-machine', 2, 10, 12), e('plank', 2, 20, 40)] },
      { name: 'Makine B', exercises: [e('seated-row', 3, 10, 12), e('pec-deck', 3, 12, 15), e('leg-curl', 3, 10, 12), e('leg-ext', 2, 12, 15), e('cable-curl', 2, 12, 15), e('pushdown', 2, 12, 15)] },
    ],
  },
  {
    id: 'upper-lower',
    name: 'Üst / Alt',
    short: 'Üst vücut ve bacak günleri dönüşümlü; her bölge haftada 2 kez.',
    perWeek: 'Haftada 4 gün',
    level: 'Orta',
    days: [
      { name: 'Üst A', exercises: [e('bench', 4, 6, 8), e('barbell-row', 4, 6, 10), e('db-shoulder', 3, 8, 10), e('lat-pulldown', 3, 10, 12), e('db-curl', 2, 10, 12), e('pushdown', 2, 10, 12)] },
      { name: 'Alt A', exercises: [e('squat', 4, 6, 8), e('rdl', 3, 8, 10), e('leg-press', 3, 10, 12), e('leg-curl', 3, 10, 12), e('calf-raise', 3, 12, 15)] },
      { name: 'Üst B', exercises: [e('incline-db', 4, 8, 10), e('pullup', 3, 6, 10), e('ohp', 3, 6, 10), e('seated-row', 3, 10, 12), e('lateral-raise', 3, 12, 15), e('hammer-curl', 2, 10, 12)] },
      { name: 'Alt B', exercises: [e('deadlift', 3, 4, 6), e('bulgarian', 3, 8, 10), e('leg-ext', 3, 12, 15), e('hip-thrust', 3, 8, 12), e('leg-raise', 3, 10, 15)] },
    ],
  },
  {
    id: 'ppl',
    name: 'Push / Pull / Legs',
    short: 'İtiş, çekiş ve bacak günleri. 3 gün ya da iki tur yapıp 6 gün.',
    perWeek: 'Haftada 3–6 gün',
    level: 'Orta–ileri',
    days: [
      { name: 'Push (göğüs, omuz, arka kol)', exercises: [e('bench', 4, 6, 8), e('incline-db', 3, 8, 10), e('db-shoulder', 3, 8, 10), e('lateral-raise', 3, 12, 15), e('pushdown', 3, 10, 12), e('oh-triceps', 2, 10, 12)] },
      { name: 'Pull (sırt, ön kol)', exercises: [e('deadlift', 3, 4, 6), e('pullup', 3, 6, 10), e('barbell-row', 3, 8, 10), e('face-pull', 3, 12, 15), e('barbell-curl', 3, 8, 10), e('hammer-curl', 2, 10, 12)] },
      { name: 'Legs (bacak)', exercises: [e('squat', 4, 6, 8), e('rdl', 3, 8, 10), e('leg-press', 3, 10, 12), e('leg-curl', 3, 10, 12), e('calf-raise', 4, 12, 15)] },
    ],
  },
];

export const gymProgram = (id?: string | null) => GYM_PROGRAMS.find(p => p.id === id);
