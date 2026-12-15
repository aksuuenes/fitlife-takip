// Hatırlatma bildirimleri (istemci tarafı). Sunucu: api/push.ts
// Ayarlar ve cihaz abonelikleri: users/{uid}/push/config
import { deleteField, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db } from './firebase';

export interface ReminderConfig {
  profileId?: string;
  tz?: string;
  med: { on: boolean; times: string[] };
  sup: { on: boolean; times: string[] };
  water: { on: boolean; from: string; to: string; every: number; goal?: number };
  /** Tartılma: son tartıdan "every" gün geçtiyse "time"da hatırlatır */
  weigh: { on: boolean; time: string; every: number };
  subs?: Record<string, { endpoint: string; device?: string; at?: string }>;
}

export const DEFAULT_REMINDERS: ReminderConfig = {
  med: { on: false, times: ['09:00', '21:00'] },
  sup: { on: false, times: ['10:00'] },
  water: { on: false, from: '10:00', to: '22:00', every: 2 },
  weigh: { on: false, time: '08:00', every: 7 },
};

const ref = (uid: string) => doc(db, 'users', uid, 'push', 'config');

export const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (window.navigator as any).standalone === true;
export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent);

/** Bu tarayıcı bildirim alabilir mi? iPhone'da yalnızca ana ekrana eklenmiş uygulamada. */
export function pushSupport(): 'ok' | 'install' | 'unsupported' {
  if (isIOS() && !isStandalone()) return 'install';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  return 'ok';
}

export async function serverStatus(): Promise<{ enabled: boolean; publicKey: string | null }> {
  try {
    const r = await fetch('/api/push', { cache: 'no-store' });
    if (!r.ok) return { enabled: false, publicKey: null };
    return await r.json();
  } catch {
    return { enabled: false, publicKey: null };
  }
}

/** Uç noktadan kısa, sabit bir kimlik (Firestore alan adı olarak güvenli). */
export function subId(endpoint: string) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < endpoint.length; i++) {
    const c = endpoint.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 'd' + (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

const urlB64ToUint8 = (b64: string) => {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
};

const deviceName = () => {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua)) return 'iPad';
  if (/Android/.test(ua)) return 'Android';
  if (/Mac/.test(ua)) return 'Mac';
  if (/Windows/.test(ua)) return 'Windows';
  return 'Tarayıcı';
};

export async function loadReminders(uid: string): Promise<ReminderConfig> {
  const snap = await getDoc(ref(uid));
  const d = (snap.data() || {}) as Partial<ReminderConfig>;
  return {
    ...DEFAULT_REMINDERS,
    ...d,
    med: { ...DEFAULT_REMINDERS.med, ...(d.med || {}) },
    sup: { ...DEFAULT_REMINDERS.sup, ...(d.sup || {}) },
    water: { ...DEFAULT_REMINDERS.water, ...(d.water || {}) },
    weigh: { ...DEFAULT_REMINDERS.weigh, ...(d.weigh || {}) },
  };
}

/** Saat ve açık/kapalı ayarlarını kaydeder (abonelikler ve gönderim kayıtları korunur). */
export async function saveReminders(uid: string, profileId: string, cfg: ReminderConfig) {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Istanbul';
  const sortT = (t: string[]) => [...new Set(t.filter(x => /^\d{2}:\d{2}$/.test(x)))].sort();
  await setDoc(ref(uid), {
    profileId, tz,
    med: { on: cfg.med.on, times: sortT(cfg.med.times) },
    sup: { on: cfg.sup.on, times: sortT(cfg.sup.times) },
    water: { on: cfg.water.on, from: cfg.water.from, to: cfg.water.to, every: cfg.water.every, goal: cfg.water.goal || 2500 },
    weigh: { on: cfg.weigh.on, time: /^\d{2}:\d{2}$/.test(cfg.weigh.time) ? cfg.weigh.time : '08:00', every: Math.max(1, Math.round(cfg.weigh.every || 7)) },
  }, { merge: true });
}

/** Bu cihazın aboneliği (varsa). */
export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== 'ok') return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) || null;
}

/** İzin ister, bu cihazı abone eder ve hesaba kaydeder. */
export async function enableOnThisDevice(uid: string, publicKey: string): Promise<void> {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error(perm === 'denied'
    ? 'Bildirim izni kapalı. Telefonun Ayarlar → Bildirimler → FitLife bölümünden açabilirsin.'
    : 'Bildirim izni verilmedi.');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    try {
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8(publicKey) });
    } catch (e: any) {
      // Brave varsayılan olarak Google'ın bildirim servisini kapatır → "Registration failed - push service error"
      if (/push service/i.test(String(e?.message)) || e?.name === 'AbortError') {
        const brave = !!(navigator as any).brave;
        throw new Error(brave
          ? "Brave'de bildirim servisi kapalı. brave://settings/privacy adresinde \"Use Google services for push messaging\" (Anlık mesajlaşma için Google hizmetlerini kullan) seçeneğini aç, Brave'i yeniden başlat ve tekrar dene."
          : 'Tarayıcı bildirim servisine bağlanamadı. İnternet bağlantını ya da reklam/DNS engelleyicini kontrol edip tekrar dene; olmazsa Chrome veya telefonda ana ekran uygulamasını kullan.');
      }
      throw e;
    }
  }
  const json = sub.toJSON();
  await setDoc(ref(uid), {
    subs: { [subId(sub.endpoint)]: { endpoint: sub.endpoint, keys: json.keys, device: deviceName(), at: new Date().toISOString() } },
  }, { merge: true });
}

export async function disableOnThisDevice(uid: string): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  const id = subId(sub.endpoint);
  await sub.unsubscribe().catch(() => undefined);
  await updateDoc(ref(uid), { [`subs.${id}`]: deleteField() }).catch(() => undefined);
}

export async function sendTest(user: User): Promise<number> {
  const token = await user.getIdToken();
  const r = await fetch('/api/push', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ action: 'test' }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data?.error || `Deneme gönderilemedi (${r.status})`);
  return data.sent || 0;
}
