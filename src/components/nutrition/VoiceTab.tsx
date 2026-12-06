import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Droplet, Loader2, Mic, Scale, Square } from 'lucide-react';
import type { MealEntry, MealType } from '../../types';
import { analyzeFoodText } from '../../services/aiService';
import { TURKISH_FOODS, unitStep } from '../../lib/turkishFoods';
import { round1 } from '../../lib/nutrition';
import { FoodReviewList, ReviewItem, scaleItem } from './FoodReview';

type NewEntry = Omit<MealEntry, 'id' | 'createdAt'>;
const MEALS: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack', 'dessert'];

/** Tarayıcının konuşma tanıma özelliği (Chrome, Edge, Safari/iPhone). Yoksa klavyedeki mikrofonla yazdırılır. */
const SpeechRecognitionCtor: any = typeof window !== 'undefined'
  ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
  : undefined;

const MIC_ERRORS: Record<string, string> = {
  'not-allowed': 'Mikrofon izni verilmedi. Tarayıcı ya da telefon ayarlarından FitLife için mikrofona izin ver.',
  'service-not-allowed': 'Bu tarayıcıda konuşma tanıma kapalı. Klavyedeki mikrofon simgesiyle yazdırabilirsin.',
  'audio-capture': 'Mikrofon bulunamadı.',
  'network': 'Konuşma tanıma için internet bağlantısı gerekiyor.',
};

/** Sesle ekle: konuş (ya da yaz) → yediklerin besin listesine çevrilir → kontrol edip ekle. */
export default function VoiceTab({ meal, onAddMany, onAddWater, onAddWeight, autoStart }: {
  meal: MealType;
  onAddMany: (e: NewEntry[]) => void;
  onAddWater: (ml: number) => void;
  onAddWeight: (kg: number) => void;
  autoStart?: boolean;
}) {
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [error, setError] = useState('');
  const [note, setNote] = useState<string | undefined>();
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [waterMl, setWaterMl] = useState(0);
  const [addWater, setAddWater] = useState(true);
  const [weightKg, setWeightKg] = useState(0);
  const [addWeight, setAddWeight] = useState(true);
  const recRef = useRef<any>(null);
  const finalRef = useRef('');
  const textRef = useRef('');
  textRef.current = text;

  const analyze = async (input = textRef.current) => {
    if (!input.trim()) return;
    setStatus('loading'); setError(''); setItems([]); setNote(undefined); setWaterMl(0); setWeightKg(0);
    try {
      const catalog = TURKISH_FOODS.map(f => `${f.id}|${f.name}|${f.portion}`);
      const result = await analyzeFoodText(input, meal, catalog);
      const list: ReviewItem[] = (result.items || []).map((it, i) => {
        const food = it.foodId ? TURKISH_FOODS.find(f => f.id === it.foodId) : undefined;
        const step = unitStep(food?.unit);
        const servings = Math.min(20, Math.max(step, Math.round((Number(it.servings) || 1) / step) * step));
        return {
          ...it,
          name: food?.name || it.name,
          portion: food?.portion || it.portion || '1 porsiyon',
          kcal: Number(it.kcal) || 0, protein: Number(it.protein) || 0,
          carbs: Number(it.carbs) || 0, fat: Number(it.fat) || 0,
          sugar: it.sugar != null && Number.isFinite(Number(it.sugar)) ? Number(it.sugar) : undefined,
          servings, baseServings: servings, aiServings: servings, personalized: false,
          meal: MEALS.includes(it.meal as MealType) ? (it.meal as MealType) : meal,
          food, key: `${i}-${it.name}`, checked: true,
        };
      });
      setItems(list);
      setWaterMl(result.waterMl || 0);
      setAddWater(true);
      setWeightKg(result.weightKg || 0);
      setAddWeight(true);
      setNote(result.note);
      setStatus('done');
    } catch (e: any) {
      setError(e?.message || 'Hesaplanamadı');
      setStatus('error');
    }
  };

  const stop = () => recRef.current?.stop();

  const start = () => {
    if (!SpeechRecognitionCtor) return;
    setError('');
    if (status !== 'idle') { setStatus('idle'); setItems([]); setWaterMl(0); }
    const rec = new SpeechRecognitionCtor();
    rec.lang = 'tr-TR';
    rec.interimResults = true;
    rec.continuous = true;
    finalRef.current = textRef.current ? textRef.current.trim() + ' ' : '';
    rec.onresult = (ev: any) => {
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const r = ev.results[i];
        if (r.isFinal) finalRef.current += r[0].transcript.trim() + ' ';
        else interim += r[0].transcript;
      }
      setText((finalRef.current + interim).trimStart());
    };
    rec.onerror = (ev: any) => {
      if (ev.error === 'no-speech' || ev.error === 'aborted') return;
      setError(MIC_ERRORS[ev.error] || `Ses tanınamadı (${ev.error}).`);
    };
    rec.onend = () => {
      setListening(false);
      recRef.current = null;
      const said = finalRef.current.trim() || textRef.current.trim();
      if (said) { setText(said); analyze(said); }
    };
    recRef.current = rec;
    try { rec.start(); setListening(true); }
    catch (e: any) { setError(e?.message || 'Mikrofon açılamadı'); }
  };

  // Kısayoldan açıldıysa hemen dinlemeye başla
  useEffect(() => {
    if (autoStart && SpeechRecognitionCtor) start();
    return () => { try { recRef.current?.abort(); } catch { /* yoksay */ } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = (key: string, patch: Partial<ReviewItem>) =>
    setItems(list => list.map(it => (it.key === key ? { ...it, ...patch } : it)));

  const selected = items.filter(i => i.checked);
  const total = selected.reduce((s, it) => s + scaleItem(it).kcal, 0);
  const water = addWater ? waterMl : 0;
  const weight = addWeight ? weightKg : 0;

  const save = () => {
    if (water > 0) onAddWater(water);
    if (weight > 0) onAddWeight(weight);
    onAddMany(selected.map(it => {
      const v = scaleItem(it);
      return {
        meal: it.meal || meal, foodId: it.food?.id, name: it.name, portion: it.food ? it.food.portion : it.portion, unit: it.food?.unit,
        servings: it.food ? it.servings : 1,
        kcal: round1(v.kcal), protein: round1(v.protein), carbs: round1(v.carbs), fat: round1(v.fat),
        ...(v.sugar != null ? { sugar: round1(v.sugar) } : {}),
        source: 'voice' as const,
      };
    }));
  };

  const reset = () => { setText(''); setItems([]); setWaterMl(0); setWeightKg(0); setStatus('idle'); setError(''); setNote(undefined); };

  return (
    <div className="px-5 pb-5 overflow-y-auto space-y-4">
      {status !== 'done' && (
        <div className="rounded-3xl border-2 border-dashed border-slate-200 dark:border-slate-700 p-5 text-center space-y-4">
          {SpeechRecognitionCtor ? (
            <>
              <button onClick={listening ? stop : start} disabled={status === 'loading'}
                aria-label={listening ? 'Dinlemeyi bitir' : 'Konuşmaya başla'}
                className={`relative w-20 h-20 mx-auto rounded-full flex items-center justify-center text-white transition-colors disabled:opacity-50 ${listening ? 'bg-rose-500' : 'bg-emerald-500 active:bg-emerald-600'}`}>
                {listening && <span className="absolute inset-0 rounded-full bg-rose-500/40 animate-ping" />}
                {listening ? <Square className="w-7 h-7 relative" fill="currentColor" /> : <Mic className="w-8 h-8" />}
              </button>
              <div>
                <p className="font-display font-black text-slate-900 dark:text-white">
                  {listening ? 'Dinliyorum… bitince dokun' : 'Dokun ve ne yediğini söyle'}
                </p>
                <p className="text-xs text-slate-400 mt-1">Örn: "Kahvaltıda iki yumurta, bir simit ve şekersiz çay, öğlen yarım tabak pilav yedim, iki bardak su içtim, kilom 82,4"</p>
              </div>
            </>
          ) : (
            <div className="flex items-start gap-2 text-left rounded-2xl bg-slate-50 dark:bg-slate-800 p-3">
              <Mic className="w-5 h-5 text-emerald-500 shrink-0" />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Bu tarayıcıda doğrudan ses kaydı yok. Aşağıdaki kutuya dokunup <b>klavyedeki mikrofon</b> simgesiyle konuşarak yazdırabilirsin.
              </p>
            </div>
          )}

          <div className="text-left space-y-1.5">
            <label htmlFor="voice-text" className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Söylediklerin (düzeltebilirsin)</label>
            <textarea id="voice-text" rows={3} maxLength={800} value={text} onChange={e => setText(e.target.value)}
              placeholder="Ne yediğini ve ne kadar yediğini anlat…"
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 text-base text-slate-900 dark:text-white resize-none outline-none focus:ring-2 focus:ring-emerald-500/40" />
          </div>

          {status === 'loading' ? (
            <div className="flex items-center justify-center gap-2 py-2 text-sm font-bold text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-500" /> Kaloriler hesaplanıyor…
            </div>
          ) : (
            <button onClick={() => analyze()} disabled={!text.trim() || listening}
              className="w-full py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-black disabled:opacity-40">
              Kaloriyi hesapla
            </button>
          )}
        </div>
      )}

      {error && (
        <div className="rounded-2xl bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 p-4 text-sm flex gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p className="flex-1 text-xs">{error}</p>
        </div>
      )}

      {status === 'done' && (
        <>
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-3">
            <p className="text-[11px] font-bold text-slate-400">Söylediğin</p>
            <p className="text-sm text-slate-700 dark:text-slate-200">"{text}"</p>
          </div>

          {items.length === 0 && waterMl === 0 && weightKg === 0 ? (
            <div className="text-center text-sm text-slate-400 py-4">
              {note || 'Söylediklerinde yiyecek bulunamadı.'}
              <button onClick={reset} className="block mx-auto mt-2 text-emerald-600 font-bold underline">Tekrar dene</button>
            </div>
          ) : (
            <>
              {items.length > 0 && (
                <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-100 dark:border-amber-500/20 p-3 flex gap-2.5">
                  <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-800 dark:text-amber-300 leading-snug">
                    <b>Kontrol et:</b> miktarı − / + ile değiştir, yanlış anlaşılan kalemin işaretini kaldır.
                  </p>
                </div>
              )}
              <FoodReviewList items={items} onUpdate={update} />
              {waterMl > 0 && (
                <button onClick={() => setAddWater(v => !v)}
                  className={`w-full flex items-center gap-2.5 rounded-2xl border p-3 text-left ${addWater ? 'border-sky-200 dark:border-sky-500/30 bg-sky-50/60 dark:bg-sky-500/5' : 'border-slate-100 dark:border-slate-800 opacity-50'}`}>
                  <span className={`w-6 h-6 rounded-lg flex items-center justify-center ${addWater ? 'bg-sky-500 text-white' : 'bg-slate-200 dark:bg-slate-700'}`}><Droplet className="w-3.5 h-3.5" /></span>
                  <span className="flex-1 text-sm font-bold text-slate-800 dark:text-slate-100">Su</span>
                  <span className="text-sm font-black tabular-nums text-slate-700 dark:text-slate-200">{waterMl} ml</span>
                </button>
              )}
              {weightKg > 0 && (
                <button onClick={() => setAddWeight(v => !v)}
                  className={`w-full flex items-center gap-2.5 rounded-2xl border p-3 text-left ${addWeight ? 'border-violet-200 dark:border-violet-500/30 bg-violet-50/60 dark:bg-violet-500/5' : 'border-slate-100 dark:border-slate-800 opacity-50'}`}>
                  <span className={`w-6 h-6 rounded-lg flex items-center justify-center ${addWeight ? 'bg-violet-500 text-white' : 'bg-slate-200 dark:bg-slate-700'}`}><Scale className="w-3.5 h-3.5" /></span>
                  <span className="flex-1 text-sm font-bold text-slate-800 dark:text-slate-100">Bugünkü kilo</span>
                  <span className="text-sm font-black tabular-nums text-slate-700 dark:text-slate-200">{String(weightKg).replace('.', ',')} kg</span>
                </button>
              )}
              {note && <p className="text-[11px] text-slate-400">{note}</p>}
              <div className="flex gap-2">
                <button onClick={reset} className="py-3.5 px-4 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-black text-sm">Yeniden</button>
                <button onClick={save} disabled={selected.length === 0 && water === 0 && weight === 0}
                  className="flex-1 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white font-black disabled:opacity-40">
                  {selected.length > 0 ? `${selected.length} besini ekle · ${Math.round(total)} kcal` : 'Ekle'}{water > 0 ? ` + ${water} ml su` : ''}{weight > 0 ? ` + kilo` : ''}
                </button>
              </div>
              <p className="text-[10px] text-center text-slate-400">Anlatılandan tahminler yaklaşıktır; miktarları kontrol etmeyi unutma.</p>
            </>
          )}
        </>
      )}
    </div>
  );
}
