// Salon antrenmanı verileri: geçmiş antrenmanlar, program ayarı ve yarıda kalan antrenman taslağı.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { firebaseService } from '../services/firebaseService';
import { storageService } from '../services/storageService';
import { GymSession, GymSettings, doneSets } from '../lib/gym';

const draftKey = (pid: string) => `fitlife_gym_active_${pid}`;

/** Yarıda kalan antrenman (uygulama kapansa da kaybolmasın diye telefonda tutulur). */
export const gymDraft = {
  get(pid: string | null): GymSession | null {
    if (!pid) return null;
    try { return JSON.parse(localStorage.getItem(draftKey(pid)) || 'null'); } catch { return null; }
  },
  set(pid: string | null, s: GymSession) {
    if (pid) try { localStorage.setItem(draftKey(pid), JSON.stringify(s)); } catch { /* dolu */ }
  },
  clear(pid: string | null) {
    if (pid) localStorage.removeItem(draftKey(pid));
  },
};

export function useGym() {
  const { user, activeProfileId } = useAuth();
  const [sessions, setSessions] = useState<GymSession[]>([]);
  const [settings, setSettings] = useState<GymSettings>({});
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    if (!activeProfileId) return;
    setLoading(true);
    try {
      if (user) {
        const [list, st] = await Promise.all([
          firebaseService.getGymSessions(user.uid, activeProfileId),
          firebaseService.getGymSettings(user.uid, activeProfileId),
        ]);
        setSessions(list);
        setSettings(st || {});
      } else {
        setSessions(storageService.getGymSessions(activeProfileId));
        setSettings(storageService.getGymSettings(activeProfileId) || {});
      }
    } finally {
      setLoading(false);
    }
  }, [user, activeProfileId]);

  useEffect(() => { reload(); }, [reload]);

  const saveSettings = useCallback(async (next: GymSettings) => {
    setSettings(next);
    if (!activeProfileId) return;
    if (user) await firebaseService.saveGymSettings(user.uid, activeProfileId, next);
    else storageService.saveGymSettings(next, activeProfileId);
  }, [user, activeProfileId]);

  /** Biten antrenmanı kaydeder; takvim ve seri için günü "antrenman yapıldı" olarak da işaretler. */
  const saveSession = useCallback(async (s: GymSession) => {
    if (!activeProfileId) return;
    const clean: GymSession = { ...s, exercises: s.exercises.map(l => ({ ...l, sets: l.sets.filter(t => t.done) })).filter(l => l.sets.length) };
    const names = clean.exercises.map(l => `${l.name} (${doneSets(l).length} set)`);
    if (user) {
      await firebaseService.saveGymSession(user.uid, activeProfileId, clean);
      await firebaseService.updateWorkoutStatus(user.uid, activeProfileId, clean.date, true, undefined, clean.note, clean.title, names);
    } else {
      storageService.saveGymSession(clean, activeProfileId);
      storageService.saveWorkoutStatus(clean.date, true, activeProfileId, undefined, clean.note, clean.title, names);
    }
    setSessions(prev => [clean, ...prev.filter(x => x.id !== clean.id)]
      .sort((a, b) => b.date.localeCompare(a.date) || b.startedAt.localeCompare(a.startedAt)));
    return clean;
  }, [user, activeProfileId]);

  const deleteSession = useCallback(async (id: string) => {
    if (!activeProfileId) return;
    if (user) await firebaseService.deleteGymSession(user.uid, activeProfileId, id);
    else storageService.deleteGymSession(id, activeProfileId);
    setSessions(prev => prev.filter(x => x.id !== id));
  }, [user, activeProfileId]);

  return useMemo(() => ({ sessions, settings, loading, reload, saveSettings, saveSession, deleteSession, profileId: activeProfileId }),
    [sessions, settings, loading, reload, saveSettings, saveSession, deleteSession, activeProfileId]);
}
