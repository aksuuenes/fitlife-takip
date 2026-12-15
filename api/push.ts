// Vercel sunucu fonksiyonu: hatırlatma bildirimleri (Web Push).
//
//   GET  /api/push                         → { enabled, publicKey }  (ayarlar eksikse enabled:false, arayüz gizlenir)
//   POST /api/push  { action:'test' }      → giriş yapmış kullanıcının cihazlarına deneme bildirimi (Authorization: Bearer <Firebase ID token>)
//   GET  /api/push?cron=1                  → zamanı gelen hatırlatmaları gönderir (Authorization: Bearer <CRON_SECRET>)
//                                            GitHub Actions (.github/workflows/hatirlatma.yml) her 15 dakikada bir çağırır.
//
// Ortam değişkenleri (Vercel):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY   — web-push anahtar çifti
//   FIREBASE_SERVICE_ACCOUNT              — Firebase hizmet hesabı JSON'u (tek satır)
//   CRON_SECRET                           — zamanlayıcının gizli anahtarı
//
// Veri: users/{uid}/push/config  (istemci yazar; bkz. src/lib/reminders.ts)

// Ağır kütüphaneler yalnızca gerektiğinde yüklenir: GET durum sorgusu onlarsız çalışır,
// yükleme hatası olursa da 500 yanıtında mesajı görünür.
import type { Firestore } from 'firebase-admin/firestore';

type Req = { method?: string; headers: Record<string, string | string[] | undefined>; body?: any; query?: Record<string, any>; url?: string };
type Res = { status: (c: number) => Res; json: (b: unknown) => void; setHeader: (k: string, v: string) => void };

interface Sub { endpoint: string; keys: { p256dh: string; auth: string }; device?: string; at?: string }
interface PushConfig {
  profileId?: string;
  tz?: string;
  subs?: Record<string, Sub>;
  med?: { on?: boolean; times?: string[] };
  sup?: { on?: boolean; times?: string[] };
  water?: { on?: boolean; from?: string; to?: string; every?: number; goal?: number };
  weigh?: { on?: boolean; time?: string; every?: number };
  sent?: Record<string, string>;
}

const DEFAULT_SUPPLEMENT_IDS = ['protein', 'creatine', 'collagen', 'vitamin'];
const WINDOW_MIN = 90; // gecikmeli çalışan zamanlayıcı yine de göndersin

const configured = () =>
  !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.FIREBASE_SERVICE_ACCOUNT);

type Lib = {
  db: Firestore;
  webpush: typeof import('web-push');
  FieldValue: typeof import('firebase-admin/firestore').FieldValue;
  verifyIdToken: (t: string) => Promise<{ uid: string }>;
};
let lib: Lib | null = null;
async function admin(): Promise<Lib> {
  if (lib) return lib;
  const [{ cert, getApps, initializeApp }, { getAuth }, fsMod, wpMod] = await Promise.all([
    import('firebase-admin/app'), import('firebase-admin/auth'), import('firebase-admin/firestore'), import('web-push'),
  ]);
  if (!getApps().length) {
    const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || '{}');
    if (sa.private_key) sa.private_key = String(sa.private_key).replace(/\\n/g, '\n');
    initializeApp({ credential: cert(sa) });
  }
  const webpush = ((wpMod as any).default || wpMod) as typeof import('web-push');
  webpush.setVapidDetails('https://fitlife-takip.vercel.app', process.env.VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
  lib = { db: fsMod.getFirestore(), webpush, FieldValue: fsMod.FieldValue, verifyIdToken: t => getAuth().verifyIdToken(t) };
  return lib;
}

const bearer = (req: Req) => String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');

/** Saat dilimine göre bugünün anahtarı (YYYY-MM-DD) ve gece yarısından beri geçen dakika. */
export function localNow(tz: string, now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(now).map(p => [p.type, p.value]),
  );
  return { day: `${parts.year}-${parts.month}-${parts.day}`, min: Number(parts.hour) * 60 + Number(parts.minute) };
}

const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + (m || 0); };
const toHHMM = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** Su hatırlatma saatleri: başlangıçtan bitişe "every" saatte bir. */
export function waterSlots(from = '10:00', to = '22:00', every = 2): string[] {
  const out: string[] = [];
  const step = Math.max(1, every) * 60;
  for (let m = toMin(from) + step; m <= toMin(to); m += step) out.push(toHHMM(m));
  return out;
}

const isDue = (nowMin: number, hhmm: string, windowMin = WINDOW_MIN) => {
  const t = toMin(hhmm);
  return nowMin >= t && nowMin < t + windowMin;
};

const list = (names: string[]) => (names.length <= 2 ? names.join(' ve ') : `${names.slice(0, 2).join(', ')} ve ${names.length - 2} tane daha`);

async function sendAll(webpush: Lib["webpush"], cfg: PushConfig, payload: object): Promise<{ sent: number; dead: string[] }> {
  let sent = 0;
  const dead: string[] = [];
  for (const [id, sub] of Object.entries(cfg.subs || {})) {
    try {
      await webpush.sendNotification(sub, JSON.stringify(payload), { TTL: 60 * 60, urgency: 'normal' });
      sent++;
    } catch (e: any) {
      if (e?.statusCode === 404 || e?.statusCode === 410) dead.push(id);
      else console.error('push hata', e?.statusCode, e?.body || e?.message);
    }
  }
  return { sent, dead };
}

/** Bir kullanıcının zamanı gelen hatırlatmaları. Gönderilecek bildirimleri ve "gönderildi" işaretlerini döndürür. */
export async function dueReminders(fs: Firestore, uid: string, cfg: PushConfig, day: string, nowMin: number) {
  const pid = cfg.profileId;
  const base = `users/${uid}/profiles/${pid}`;
  const sent = cfg.sent || {};
  const marks: Record<string, string> = {};
  const notes: { title: string; body: string; url: string; tag: string }[] = [];
  if (!pid) return { notes, marks };

  // İlaçlar
  const medKeys = (cfg.med?.on ? cfg.med.times || [] : []).filter(t => isDue(nowMin, t) && sent[`med@${t}`] !== day);
  if (medKeys.length) {
    medKeys.forEach(t => (marks[`med@${t}`] = day));
    const [cfgSnap, logSnap] = await Promise.all([fs.doc(`${base}/medicationConfig/list`).get(), fs.doc(`${base}/medicationLogs/${day}`).get()]);
    const meds: { id: string; name: string }[] = (cfgSnap.data()?.list as any[]) || [];
    const taken: Record<string, boolean> = logSnap.data()?.taken || {};
    const left = meds.filter(m => !taken[m.id]);
    if (left.length) notes.push({ title: 'İlaç vakti', body: `${list(left.map(m => m.name))} henüz alınmadı.`, url: '/', tag: 'med' });
  }

  // Takviyeler
  const supKeys = (cfg.sup?.on ? cfg.sup.times || [] : []).filter(t => isDue(nowMin, t) && sent[`sup@${t}`] !== day);
  if (supKeys.length) {
    supKeys.forEach(t => (marks[`sup@${t}`] = day));
    const [listSnap, logSnap] = await Promise.all([fs.doc(`${base}/supplementSettings/list`).get(), fs.doc(`${base}/supplements/${day}`).get()]);
    const items: { id: string; name: string }[] = listSnap.exists
      ? ((listSnap.data()?.items as any[]) || [])
      : DEFAULT_SUPPLEMENT_IDS.map(id => ({ id, name: { protein: 'Protein tozu', creatine: 'Kreatin', collagen: 'Kolajen', vitamin: 'Multivitamin' }[id]! }));
    const taken: Record<string, boolean> = logSnap.data()?.taken || {};
    const left = items.filter(s => !taken[s.id]);
    if (left.length) notes.push({ title: 'Takviye hatırlatması', body: `${list(left.map(s => s.name))} bugün henüz işaretlenmedi.`, url: '/', tag: 'sup' });
  }

  // Su
  if (cfg.water?.on) {
    const { from = '10:00', to = '22:00', every = 2, goal = 2500 } = cfg.water;
    const slots = waterSlots(from, to, every).filter(t => isDue(nowMin, t, Math.min(WINDOW_MIN, every * 60)) && sent[`water@${t}`] !== day);
    if (slots.length) {
      slots.forEach(t => (marks[`water@${t}`] = day));
      const amount = Number((await fs.doc(`${base}/water/${day}`).get()).data()?.amount || 0);
      const span = Math.max(1, toMin(to) - toMin(from));
      const expected = Math.round((goal * Math.min(1, Math.max(0, nowMin - toMin(from)) / span)) / 100) * 100;
      if (amount < goal && amount < expected) {
        notes.push({ title: 'Su içme zamanı', body: `Bugün ${amount} ml içtin, şu saate kadar ${expected} ml olmalıydı. Hedef ${goal} ml.`, url: '/nutrition', tag: 'water' });
      }
    }
  }

  // Tartılma: son ölçümden bu yana "every" gün geçtiyse (ya da hiç ölçüm yoksa)
  if (cfg.weigh?.on) {
    const { time = '08:00', every = 7 } = cfg.weigh;
    if (isDue(nowMin, time) && sent[`weigh@${time}`] !== day) {
      marks[`weigh@${time}`] = day;
      const snap = await fs.collection(`${base}/records`).orderBy('date', 'desc').limit(1).get();
      const last = snap.docs[0]?.data() as { date?: string; weight?: number } | undefined;
      const since = last?.date ? daysBetween(last.date, day, cfg.tz || 'Europe/Istanbul') : null;
      if (since === null || since >= every) {
        const kg = last?.weight ? ` (${String(last.weight).replace('.', ',')} kg)` : '';
        notes.push({
          title: 'Tartılma zamanı',
          body: since === null
            ? 'Henüz tartı kaydın yok. Sabah, kahvaltıdan önce tartılıp kaydet.'
            : `Son tartılman ${since} gün önceydi${kg}. Kahvaltıdan önce tartılıp kaydet.`,
          url: '/add',
          tag: 'weigh',
        });
      }
    }
  }
  return { notes, marks };
}

/** ISO tarihten (UTC) verilen yerel güne kadar geçen tam gün sayısı. */
export function daysBetween(iso: string, day: string, tz: string) {
  const from = localNow(tz, new Date(iso)).day;
  return Math.round((Date.parse(day) - Date.parse(from)) / 86400000);
}

async function runCron(res: Res) {
  const { db: fs, webpush, FieldValue } = await admin();
  const snap = await fs.collectionGroup('push').get();
  let users = 0, pushes = 0;
  for (const d of snap.docs) {
    if (d.id !== 'config') continue;
    const uid = d.ref.parent.parent?.id;
    const cfg = d.data() as PushConfig;
    if (!uid || !cfg.subs || !Object.keys(cfg.subs).length) continue;
    users++;
    try {
      const { day, min } = localNow(cfg.tz || 'Europe/Istanbul');
      const { notes, marks } = await dueReminders(fs, uid, cfg, day, min);
      const dead = new Set<string>();
      for (const n of notes) {
        const r = await sendAll(webpush, cfg, n);
        pushes += r.sent;
        r.dead.forEach(x => dead.add(x));
      }
      if (Object.keys(marks).length || dead.size) {
        // Sadece bugünün işaretlerini tut
        const keep = Object.fromEntries(Object.entries(cfg.sent || {}).filter(([, v]) => v === day));
        const update: Record<string, any> = { sent: { ...keep, ...marks } };
        dead.forEach(id => (update[`subs.${id}`] = FieldValue.delete()));
        await d.ref.update(update);
      }
    } catch (e: any) {
      console.error('hatırlatma hata', uid, e?.message || e);
    }
  }
  res.status(200).json({ ok: true, users, pushes });
}

async function runTest(req: Req, res: Res) {
  const { db: fs, webpush, FieldValue, verifyIdToken } = await admin();
  const token = bearer(req);
  if (!token) { res.status(401).json({ error: 'Giriş gerekli' }); return; }
  let uid: string;
  try { uid = (await verifyIdToken(token)).uid; } catch { res.status(401).json({ error: 'Geçersiz giriş' }); return; }
  const ref = fs.doc(`users/${uid}/push/config`);
  const cfg = ((await ref.get()).data() || {}) as PushConfig;
  if (!cfg.subs || !Object.keys(cfg.subs).length) { res.status(400).json({ error: 'Bu hesapta bildirime izin veren cihaz yok' }); return; }
  const r = await sendAll(webpush, cfg, { title: 'FitLife', body: 'Bildirimler çalışıyor. Hatırlatmalar seçtiğin saatlerde gelecek.', url: '/settings', tag: 'test' });
  if (r.dead.length) await ref.update(Object.fromEntries(r.dead.map(id => [`subs.${id}`, FieldValue.delete()])));
  res.status(200).json({ ok: true, sent: r.sent });
}

export default async function handler(req: Req, res: Res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const isCron = String(req.query?.cron || '') === '1' || /[?&]cron=1/.test(req.url || '');
    if (req.method === 'GET' && !isCron) {
      res.status(200).json({ enabled: configured(), publicKey: process.env.VAPID_PUBLIC_KEY || null });
      return;
    }
    if (!configured()) { res.status(503).json({ error: 'Bildirimler sunucuda ayarlanmamış' }); return; }
    if (isCron) {
      if (!process.env.CRON_SECRET || bearer(req) !== process.env.CRON_SECRET) { res.status(401).json({ error: 'Yetkisiz' }); return; }
      await runCron(res);
      return;
    }
    if (req.method === 'POST' && req.body?.action === 'test') { await runTest(req, res); return; }
    res.status(405).json({ error: 'Desteklenmeyen istek' });
  } catch (e: any) {
    console.error(e);
    res.status(500).json({ error: e?.message || 'Sunucu hatası' });
  }
}
