import { 
  collection, 
  doc, 
  getDocs as firebaseGetDocs, 
  getDoc as firebaseGetDoc, 
  getDocFromCache,
  getDocsFromCache,
  setDoc, 
  query, 
  where, 
  orderBy,
  onSnapshot,
  deleteDoc
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { HealthRecord, UserProfile, Note, MealEntry } from '../types';
import type { NutritionSettings } from '../lib/nutrition';
import type { GymSession, GymSettings } from '../lib/gym';

const TIMEOUT_MS = 2000;

const withTimeout = <T>(promise: Promise<T>, ms: number = TIMEOUT_MS): Promise<T> => {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => 
      setTimeout(() => reject(new Error("Timeout")), ms)
    )
  ]);
};

// Optimistic Write Wrapper: Resolves successfully if network takes too long, allowing UI to proceed while Firebase syncs in background.
const withWriteTimeout = <T>(promise: Promise<T>, ms: number = 1500): Promise<T | void> => {
  return Promise.race([
    promise,
    new Promise<void>((resolve) => 
      setTimeout(() => {
        console.warn("Write queued for background sync (optimistic UI)");
        resolve(); 
      }, ms)
    )
  ]);
};

const getDoc = async (ref: any) => {
  try {
    return await withTimeout(firebaseGetDoc(ref), TIMEOUT_MS);
  } catch (error) {
    console.warn("Network slow, falling back to cache for getDoc");
    return await getDocFromCache(ref);
  }
};

const getDocs = async (ref: any) => {
  try {
    return await withTimeout(firebaseGetDocs(ref), TIMEOUT_MS);
  } catch (error) {
    console.warn("Network slow, falling back to cache for getDocs");
    return await getDocsFromCache(ref);
  }
};

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  
  // GET ve LIST işlemlerinde uygulamayı kilitlememek için hata fırlatmayalım
  if (operationType !== OperationType.GET && operationType !== OperationType.LIST) {
    throw new Error(JSON.stringify(errInfo));
  }
}

export function sanitizeData(data: any): any {
  if (Array.isArray(data)) {
    return data.map(sanitizeData);
  }
  if (data !== null && typeof data === 'object') {
    return Object.entries(data).reduce((acc, [key, value]) => {
      if (value !== undefined) {
        acc[key] = sanitizeData(value);
      }
      return acc;
    }, {} as any);
  }
  return data;
}

export const firebaseService = {
  getUserProfile: async (userId: string): Promise<UserProfile | null> => {
    const path = `users/${userId}`;
    try {
      const docRef = doc(db, path);
      const docSnap = await getDoc(docRef);
      return docSnap.exists() ? (docSnap.data() as UserProfile) : null;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
      return null;
    }
  },

  saveHealthRecord: async (userId: string, profileId: string, record: HealthRecord) => {
    const path = `users/${userId}/profiles/${profileId}/records/${record.id}`;
    const sanitizedRecord = sanitizeData(record);
    try {
      await withWriteTimeout(setDoc(doc(db, path), sanitizedRecord));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  getHealthRecords: async (userId: string, profileId: string): Promise<HealthRecord[]> => {
    const path = `users/${userId}/profiles/${profileId}/records`;
    try {
      const q = query(collection(db, path), orderBy('date', 'desc'));
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(doc => doc.data() as HealthRecord);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
      return [];
    }
  },

  getWaterIntake: async (userId: string, profileId: string, date: string): Promise<number> => {
    const path = `users/${userId}/profiles/${profileId}/water/${date}`;
    try {
      const docRef = doc(db, path);
      const docSnap = await getDoc(docRef);
      return docSnap.exists() ? (docSnap.data() as { amount: number }).amount : 0;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
      return 0;
    }
  },

  updateWaterIntake: async (userId: string, profileId: string, date: string, amount: number) => {
    const path = `users/${userId}/profiles/${profileId}/water/${date}`;
    try {
      await withWriteTimeout(setDoc(doc(db, path), { amount, lastUpdated: new Date().toISOString() }));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  getMeals: async (userId: string, profileId: string, date: string): Promise<MealEntry[]> => {
    // Mevcut Firestore kurallarında izinli olan supplementSettings altında saklanır (kural değişikliği gerekmez)
    const path = `users/${userId}/profiles/${profileId}/supplementSettings/meals/days/${date}`;
    try {
      const docSnap = await getDoc(doc(db, path));
      return docSnap.exists() ? ((docSnap.data() as { entries?: MealEntry[] }).entries || []) : [];
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
      return [];
    }
  },

  saveMeals: async (userId: string, profileId: string, date: string, entries: MealEntry[]) => {
    // Mevcut Firestore kurallarında izinli olan supplementSettings altında saklanır (kural değişikliği gerekmez)
    const path = `users/${userId}/profiles/${profileId}/supplementSettings/meals/days/${date}`;
    try {
      await withWriteTimeout(setDoc(doc(db, path), sanitizeData({ entries, lastUpdated: new Date().toISOString() })));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  getNutritionSettings: async (userId: string, profileId: string): Promise<Partial<NutritionSettings> | null> => {
    const path = `users/${userId}/profiles/${profileId}/supplementSettings/nutrition`;
    try {
      const snap = await getDoc(doc(db, path));
      return snap.exists() ? (snap.data() as Partial<NutritionSettings>) : null;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
      // Okunamadı: "belge yok" (null) ile karıştırılmasın, yoksa kaydedilen varsayılanlar hedefi siler
      throw error;
    }
  },

  /** Yalnızca verilen alanları yazar; belgedeki diğer alanlar (hedef, ürünler…) korunur. */
  patchNutritionSettings: async (userId: string, profileId: string, patch: Partial<NutritionSettings>) => {
    const path = `users/${userId}/profiles/${profileId}/supplementSettings/nutrition`;
    try {
      await withWriteTimeout(setDoc(doc(db, path), sanitizeData({ ...patch, updatedAt: new Date().toISOString() }), { merge: true }));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  saveNutritionSettings: async (userId: string, profileId: string, settings: NutritionSettings) => {
    const path = `users/${userId}/profiles/${profileId}/supplementSettings/nutrition`;
    try {
      await withWriteTimeout(setDoc(doc(db, path), sanitizeData({ ...settings, updatedAt: new Date().toISOString() })));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  getWorkoutStatus: async (userId: string, profileId: string, date: string): Promise<boolean> => {
    const path = `users/${userId}/profiles/${profileId}/workouts/${date}`;
    try {
      const docRef = doc(db, path);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const data = docSnap.data() as any;
        return !!data.completed;
      }
      return false;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
      return false;
    }
  },

  getWorkoutDetails: async (userId: string, profileId: string, date: string): Promise<{ completed: boolean; mood?: string; note?: string } | null> => {
    const path = `users/${userId}/profiles/${profileId}/workouts/${date}`;
    try {
      const docRef = doc(db, path);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const data = docSnap.data() as any;
        return {
          completed: !!data.completed,
          mood: data.mood || '',
          note: data.note || ''
        };
      }
      return null;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
      return null;
    }
  },

  getWorkoutHistory: async (userId: string, profileId: string): Promise<any[]> => {
    const path = `users/${userId}/profiles/${profileId}/workouts`;
    try {
      const q = query(collection(db, path));
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(doc => ({
        date: doc.id,
        ...(doc.data() as any)
      })).sort((a, b) => b.date.localeCompare(a.date));
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
      return [];
    }
  },

  updateWorkoutStatus: async (userId: string, profileId: string, date: string, completed: boolean, mood?: string, note?: string, workoutTitle?: string, exercises?: string[]) => {
    const path = `users/${userId}/profiles/${profileId}/workouts/${date}`;
    try {
      await withWriteTimeout(setDoc(doc(db, path), { 
        completed, 
        mood: mood || '', 
        note: note || '', 
        workoutTitle: workoutTitle || 'Profesyonel Antrenman',
        exercises: exercises || [],
        lastUpdated: new Date().toISOString() 
      }, { merge: true }));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  deleteHealthRecord: async (userId: string, profileId: string, recordId: string) => {
    const path = `users/${userId}/profiles/${profileId}/records/${recordId}`;
    try {
      await withWriteTimeout(deleteDoc(doc(db, path)));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  saveCustomWorkoutRoutine: async (userId: string, profileId: string, routine: any) => {
    const path = `users/${userId}/profiles/${profileId}/routines/${routine.id}`;
    const sanitized = sanitizeData(routine);
    try {
      await withWriteTimeout(setDoc(doc(db, path), sanitized));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  getCustomWorkoutRoutines: async (userId: string, profileId: string): Promise<any[]> => {
    const path = `users/${userId}/profiles/${profileId}/routines`;
    try {
      const q = query(collection(db, path));
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...(doc.data() as any)
      }));
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
      return [];
    }
  },

  deleteCustomWorkoutRoutine: async (userId: string, profileId: string, routineId: string) => {
    const path = `users/${userId}/profiles/${profileId}/routines/${routineId}`;
    try {
      await withWriteTimeout(deleteDoc(doc(db, path)));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  getNotes: async (userId: string, profileId: string): Promise<Note[]> => {
    const path = `users/${userId}/profiles/${profileId}/notes`;
    try {
      const q = query(collection(db, path), orderBy('createdAt', 'desc'));
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(doc => doc.data() as Note);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
      return [];
    }
  },

  saveNote: async (userId: string, profileId: string, note: Note) => {
    const path = `users/${userId}/profiles/${profileId}/notes/${note.id}`;
    const sanitized = sanitizeData(note);
    try {
      await withWriteTimeout(setDoc(doc(db, path), sanitized));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  deleteNote: async (userId: string, profileId: string, noteId: string) => {
    const path = `users/${userId}/profiles/${profileId}/notes/${noteId}`;
    try {
      await withWriteTimeout(deleteDoc(doc(db, path)));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  getSupplements: async (userId: string, profileId: string, date: string): Promise<{ [key: string]: boolean }> => {
    const path = `users/${userId}/profiles/${profileId}/supplements/${date}`;
    try {
      const docRef = doc(db, path);
      const docSnap = await getDoc(docRef);
      return docSnap.exists() ? (docSnap.data() as { taken: { [key: string]: boolean } }).taken : {};
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
      return {};
    }
  },

  updateSupplements: async (userId: string, profileId: string, date: string, taken: { [key: string]: boolean }) => {
    const path = `users/${userId}/profiles/${profileId}/supplements/${date}`;
    try {
      await withWriteTimeout(setDoc(doc(db, path), { taken, lastUpdated: new Date().toISOString() }));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  getSupplementDosages: async (userId: string, profileId: string): Promise<{ [key: string]: string }> => {
    const path = `users/${userId}/profiles/${profileId}/supplementSettings/customDosages`;
    try {
      const docRef = doc(db, path);
      const docSnap = await getDoc(docRef);
      return docSnap.exists() ? (docSnap.data() as { dosages: { [key: string]: string } }).dosages : {};
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
      return {};
    }
  },

  saveSupplementDosages: async (userId: string, profileId: string, dosages: { [key: string]: string }) => {
    const path = `users/${userId}/profiles/${profileId}/supplementSettings/customDosages`;
    try {
      await withWriteTimeout(setDoc(doc(db, path), { dosages, lastUpdated: new Date().toISOString() }));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  /** Kullanıcının takviye listesi; hiç kaydedilmemişse null (varsayılan liste gösterilir). */
  getSupplementList: async (userId: string, profileId: string): Promise<{ id: string, name: string, dosage: string }[] | null> => {
    const path = `users/${userId}/profiles/${profileId}/supplementSettings/list`;
    try {
      const snap = await getDoc(doc(db, path));
      return snap.exists() ? ((snap.data() as { items?: { id: string, name: string, dosage: string }[] }).items || []) : null;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
      return null;
    }
  },

  saveSupplementList: async (userId: string, profileId: string, items: { id: string, name: string, dosage: string }[]) => {
    const path = `users/${userId}/profiles/${profileId}/supplementSettings/list`;
    try {
      await withWriteTimeout(setDoc(doc(db, path), sanitizeData({ items, lastUpdated: new Date().toISOString() })));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  getMedicationList: async (userId: string, profileId: string): Promise<{ id: string, name: string, dosage: string }[]> => {
    const path = `users/${userId}/profiles/${profileId}/medicationConfig/list`;
    try {
      const docRef = doc(db, path);
      const docSnap = await getDoc(docRef);
      return docSnap.exists() ? (docSnap.data() as { list: { id: string, name: string, dosage: string }[] }).list : [];
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
      return [];
    }
  },

  saveMedicationList: async (userId: string, profileId: string, list: { id: string, name: string, dosage: string }[]) => {
    const path = `users/${userId}/profiles/${profileId}/medicationConfig/list`;
    try {
      await withWriteTimeout(setDoc(doc(db, path), { list, lastUpdated: new Date().toISOString() }));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  getMedicationLogs: async (userId: string, profileId: string, date: string): Promise<{ [key: string]: boolean }> => {
    const path = `users/${userId}/profiles/${profileId}/medicationLogs/${date}`;
    try {
      const docRef = doc(db, path);
      const docSnap = await getDoc(docRef);
      return docSnap.exists() ? (docSnap.data() as { taken: { [key: string]: boolean } }).taken : {};
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
      return {};
    }
  },

  updateMedicationLogs: async (userId: string, profileId: string, date: string, taken: { [key: string]: boolean }) => {
    const path = `users/${userId}/profiles/${profileId}/medicationLogs/${date}`;
    try {
      await withWriteTimeout(setDoc(doc(db, path), { taken, lastUpdated: new Date().toISOString() }));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  // ---- Salon antrenmanları ----
  getGymSessions: async (userId: string, profileId: string): Promise<GymSession[]> => {
    const path = `users/${userId}/profiles/${profileId}/gymSessions`;
    try {
      const snap = await getDocs(query(collection(db, path)));
      return snap.docs.map(d => ({ ...(d.data() as GymSession), id: d.id }))
        .sort((a, b) => b.date.localeCompare(a.date) || b.startedAt.localeCompare(a.startedAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
      return [];
    }
  },

  saveGymSession: async (userId: string, profileId: string, session: GymSession) => {
    const path = `users/${userId}/profiles/${profileId}/gymSessions/${session.id}`;
    try {
      await withWriteTimeout(setDoc(doc(db, path), sanitizeData(session)));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  deleteGymSession: async (userId: string, profileId: string, id: string) => {
    const path = `users/${userId}/profiles/${profileId}/gymSessions/${id}`;
    try {
      await withWriteTimeout(deleteDoc(doc(db, path)));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  getGymSettings: async (userId: string, profileId: string): Promise<GymSettings | null> => {
    const path = `users/${userId}/profiles/${profileId}/gym/settings`;
    try {
      const snap = await getDoc(doc(db, path));
      return snap.exists() ? (snap.data() as GymSettings) : null;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
      return null;
    }
  },

  saveGymSettings: async (userId: string, profileId: string, settings: GymSettings) => {
    const path = `users/${userId}/profiles/${profileId}/gym/settings`;
    try {
      await withWriteTimeout(setDoc(doc(db, path), sanitizeData({ ...settings, updatedAt: new Date().toISOString() })));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
};
