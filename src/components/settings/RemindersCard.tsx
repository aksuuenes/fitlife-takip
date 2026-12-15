import React, { useEffect, useRef, useState } from 'react';
import { Bell, BellOff, Droplet, Loader2, Pill, Plus, Scale, Send, Sparkles, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useBodyStats } from '../../hooks/useNutrition';
import { waterGoalFor } from '../../lib/summaries';
import {
  DEFAULT_REMINDERS, ReminderConfig, currentSubscription, disableOnThisDevice, enableOnThisDevice,
  loadReminders, pushSupport, saveReminders, sendTest, serverStatus, subId,
} from '../../lib/reminders';

const card = 'bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 p-4';
const timeInput = 'h-9 px-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-bold text-slate-800 dark:text-slate-100 tabular-nums';

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${on ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-700'}`}>
      <span className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : ''}`} />
    </button>
  );
}

function TimeList({ times, onChange }: { times: string[]; onChange: (t: string[]) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2 mt-3">
      {times.map((t, i) => (
        <div key={i} className="flex items-center gap-1">
          <input type="time" value={t} className={timeInput}
            onChange={e => onChange(times.map((x, j) => (j === i ? e.target.value : x)))} />
          {times.length > 1 && (
            <button onClick={() => onChange(times.filter((_, j) => j !== i))} aria-label="Saati kaldır"
              className="w-7 h-7 rounded-lg text-slate-400 flex items-center justify-center"><X className="w-4 h-4" /></button>
          )}
        </div>
      ))}
      {times.length < 4 && (
        <button onClick={() => onChange([...times, '12:00'])}
          className="h-9 px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-500 flex items-center gap-1">
          <Plus className="w-3.5 h-3.5" /> Saat ekle
        </button>
      )}
    </div>
  );
}

function Row({ icon, color, title, desc, on, onToggle, children }: {
  icon: React.ReactNode; color: string; title: string; desc: string; on: boolean; onToggle: (v: boolean) => void; children?: React.ReactNode;
}) {
  return (
    <div className="py-3.5">
      <div className="flex items-center gap-3">
        <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${color}`}>{icon}</div>
        <div className="flex-1 min-w-0">
          <p className="font-bold text-[15px] text-slate-900 dark:text-white">{title}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{desc}</p>
        </div>
        <Toggle on={on} onChange={onToggle} label={title} />
      </div>
      {on && children}
    </div>
  );
}

export default function RemindersCard() {
  const { user, activeProfileId } = useAuth();
  const { body } = useBodyStats();
  const support = pushSupport();
  const [server, setServer] = useState<{ enabled: boolean; publicKey: string | null } | null>(null);
  const [cfg, setCfg] = useState<ReminderConfig | null>(null);
  const [deviceOn, setDeviceOn] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    let cancelled = false;
    serverStatus().then(s => { if (!cancelled) setServer(s); });
    if (user) loadReminders(user.uid).then(c => { if (!cancelled) setCfg(c); }).catch(() => { if (!cancelled) setCfg(DEFAULT_REMINDERS); });
    currentSubscription().then(async s => {
      if (cancelled || !s || !user) return;
      const c = await loadReminders(user.uid).catch(() => null);
      setDeviceOn(!!c?.subs?.[subId(s.endpoint)]);
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [user]);

  const waterGoal = waterGoalFor(body.weight);

  const update = (next: ReminderConfig) => {
    setCfg(next);
    if (!user || !activeProfileId) return;
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      saveReminders(user.uid, activeProfileId, { ...next, water: { ...next.water, goal: waterGoal } })
        .catch(e => setMsg({ ok: false, text: 'Kaydedilemedi: ' + (e?.message || e) }));
    }, 600);
  };

  // Kilo değişince su hedefini sunucuda da güncel tut
  useEffect(() => {
    if (user && activeProfileId && cfg?.water.on && cfg.water.goal !== waterGoal) update({ ...cfg, water: { ...cfg.water, goal: waterGoal } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waterGoal, cfg?.water.on]);

  const run = async (key: string, fn: () => Promise<string | void>) => {
    setBusy(key); setMsg(null);
    try { const t = await fn(); if (t) setMsg({ ok: true, text: t }); }
    catch (e: any) { setMsg({ ok: false, text: e?.message || String(e) }); }
    finally { setBusy(null); }
  };

  const header = (
    <div className="flex items-center gap-2 mb-1">
      <Bell className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
      <h2 className="font-display font-black text-lg text-slate-900 dark:text-white">Hatırlatmalar</h2>
    </div>
  );

  if (!user) {
    return <section className={card}>{header}<p className="text-sm text-slate-500 dark:text-slate-400">Hatırlatmalar için hesapla giriş yapman gerekiyor; misafir modunda veriler sadece bu cihazda duruyor.</p></section>;
  }
  if (server && !server.enabled) {
    return <section className={card}>{header}<p className="text-sm text-slate-500 dark:text-slate-400">Bildirim sunucusu henüz kurulmadı. Kurulum tamamlanınca burada açabileceksin.</p></section>;
  }

  return (
    <section className={card}>
      {header}
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
        Seçtiğin saatlerde telefona bildirim gelir. O gün zaten işaretlediysen bildirim gönderilmez.
      </p>

      {/* Bu cihaz */}
      {support === 'install' ? (
        <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 text-sm p-3">
          iPhone'da bildirim almak için FitLife'ı ana ekrandan açman gerekiyor: Safari'de <b>Paylaş → Ana Ekrana Ekle</b>, sonra ana ekrandaki simgeden aç.
        </div>
      ) : support === 'unsupported' ? (
        <div className="rounded-2xl bg-slate-50 dark:bg-slate-800 text-sm text-slate-600 dark:text-slate-300 p-3">Bu tarayıcı bildirimleri desteklemiyor.</div>
      ) : (
        <div className="flex items-center gap-2 rounded-2xl bg-slate-50 dark:bg-slate-950/60 p-3">
          {deviceOn ? <Bell className="w-5 h-5 text-emerald-500" /> : <BellOff className="w-5 h-5 text-slate-400" />}
          <p className="flex-1 text-sm font-bold text-slate-700 dark:text-slate-200">{deviceOn ? 'Bu cihaza bildirim gelecek' : 'Bu cihazda bildirimler kapalı'}</p>
          {deviceOn ? (
            <>
              <button disabled={!!busy} onClick={() => run('test', async () => `Deneme gönderildi (${await sendTest(user)} cihaz).`)}
                className="h-9 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                {busy === 'test' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />} Dene
              </button>
              <button disabled={!!busy} onClick={() => run('off', async () => { await disableOnThisDevice(user.uid); setDeviceOn(false); })}
                className="h-9 px-3 rounded-xl text-xs font-bold text-rose-600">Kapat</button>
            </>
          ) : (
            <button disabled={!!busy || !server?.publicKey} onClick={() => run('on', async () => {
              await enableOnThisDevice(user.uid, server!.publicKey!);
              setDeviceOn(true);
              if (activeProfileId && cfg) await saveReminders(user.uid, activeProfileId, { ...cfg, water: { ...cfg.water, goal: waterGoal } });
              return 'Bildirimler açıldı.';
            })}
              className="h-9 px-4 rounded-xl bg-emerald-600 active:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 disabled:opacity-50">
              {busy === 'on' || !server ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bell className="w-3.5 h-3.5" />} Aç
            </button>
          )}
        </div>
      )}
      {msg && <p className={`text-xs font-bold mt-2 ${msg.ok ? 'text-emerald-600' : 'text-rose-600'}`}>{msg.text}</p>}

      {!cfg ? (
        <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800 mt-1">
          <Row icon={<Pill className="w-5 h-5" />} color="bg-indigo-50 dark:bg-indigo-500/10 text-indigo-500"
            title="İlaçlar" desc="Alınmayan ilaç varsa hatırlatır" on={cfg.med.on}
            onToggle={on => update({ ...cfg, med: { ...cfg.med, on } })}>
            <TimeList times={cfg.med.times} onChange={times => update({ ...cfg, med: { ...cfg.med, times } })} />
          </Row>
          <Row icon={<Sparkles className="w-5 h-5" />} color="bg-orange-50 dark:bg-orange-500/10 text-orange-500"
            title="Takviyeler" desc="İşaretlenmeyen takviye varsa hatırlatır" on={cfg.sup.on}
            onToggle={on => update({ ...cfg, sup: { ...cfg.sup, on } })}>
            <TimeList times={cfg.sup.times} onChange={times => update({ ...cfg, sup: { ...cfg.sup, times } })} />
          </Row>
          <Row icon={<Droplet className="w-5 h-5" />} color="bg-sky-50 dark:bg-sky-500/10 text-sky-500"
            title="Su" desc={`Geride kaldıysan hatırlatır · hedef ${(waterGoal / 1000).toFixed(1).replace('.', ',')} L`} on={cfg.water.on}
            onToggle={on => update({ ...cfg, water: { ...cfg.water, on } })}>
            <div className="flex flex-wrap items-center gap-2 mt-3 text-xs font-bold text-slate-500">
              <input type="time" value={cfg.water.from} className={timeInput} onChange={e => update({ ...cfg, water: { ...cfg.water, from: e.target.value } })} />
              <span>ile</span>
              <input type="time" value={cfg.water.to} className={timeInput} onChange={e => update({ ...cfg, water: { ...cfg.water, to: e.target.value } })} />
              <span>arası,</span>
              <select value={cfg.water.every} className={timeInput} onChange={e => update({ ...cfg, water: { ...cfg.water, every: Number(e.target.value) } })}>
                {[1, 2, 3, 4].map(h => <option key={h} value={h}>{h} saatte bir</option>)}
              </select>
            </div>
          </Row>
          <Row icon={<Scale className="w-5 h-5" />} color="bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600"
            title="Tartılma" desc={`Son tartıdan ${cfg.weigh.every} gün geçince hatırlatır`} on={cfg.weigh.on}
            onToggle={on => update({ ...cfg, weigh: { ...cfg.weigh, on } })}>
            <div className="flex flex-wrap items-center gap-2 mt-3 text-xs font-bold text-slate-500">
              <select value={cfg.weigh.every} className={timeInput} onChange={e => update({ ...cfg, weigh: { ...cfg.weigh, every: Number(e.target.value) } })}>
                {[3, 7, 14].map(d => <option key={d} value={d}>{d === 7 ? 'Haftada bir' : d === 14 ? 'İki haftada bir' : `${d} günde bir`}</option>)}
              </select>
              <span>saat</span>
              <input type="time" value={cfg.weigh.time} className={timeInput} onChange={e => update({ ...cfg, weigh: { ...cfg.weigh, time: e.target.value } })} />
            </div>
          </Row>
        </div>
      )}
    </section>
  );
}
