import React, { useState } from 'react';
import { CheckCircle2, Download, FileSpreadsheet, Loader2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { collectLocal, collectRemote, downloadZip, summarize } from '../../lib/exportData';

/** Verilerim: tüm kayıtları Excel tabloları + yedek olarak indir. */
export default function ExportCard() {
  const { user, activeProfileId, currentProfile } = useAuth();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    if (!activeProfileId) return;
    setBusy(true); setError(null); setDone(null);
    try {
      const data = user
        ? await collectRemote(user.uid, activeProfileId, currentProfile?.name)
        : collectLocal(activeProfileId, currentProfile?.name);
      await downloadZip(data);
      const s = summarize(data);
      setDone(`${s.records} ölçüm, ${s.mealDays} günlük öğün, ${s.gym} antrenman, ${s.notes} not indirildi.`);
    } catch (e: any) {
      setError('İndirilemedi: ' + (e?.message || e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 p-4">
      <div className="flex items-center gap-2 mb-1">
        <FileSpreadsheet className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
        <h2 className="font-display font-black text-lg text-slate-900 dark:text-white">Verilerim</h2>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
        Kilo, öğün, su, antrenman, ilaç ve takviye kayıtlarının tamamı tek bir dosyada. Tablolar Excel'de açılır; içindeki
        <b> yedek.json</b> bütün verilerin yedeğidir.
      </p>
      <button onClick={run} disabled={busy || !activeProfileId}
        className="w-full h-12 rounded-2xl bg-emerald-600 active:bg-emerald-700 text-white font-bold text-[15px] flex items-center justify-center gap-2 disabled:opacity-60">
        {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Download className="w-5 h-5" />}
        {busy ? 'Hazırlanıyor…' : 'Verilerimi indir'}
      </button>
      {done && <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-600 mt-2"><CheckCircle2 className="w-4 h-4" />{done}</p>}
      {error && <p className="text-xs font-bold text-rose-600 mt-2">{error}</p>}
      <p className="text-[11px] text-slate-400 mt-2">{user ? 'Hesabındaki' : 'Bu cihazdaki'} {currentProfile?.name ? `"${currentProfile.name}" profilinin` : 'profilin'} verileri indirilir.</p>
    </section>
  );
}
