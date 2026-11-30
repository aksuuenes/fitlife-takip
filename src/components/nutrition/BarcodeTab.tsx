import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Camera, CameraOff, Loader2, PackageSearch, ScanBarcode } from 'lucide-react';
import { PackagedProduct } from '../../lib/nutrition';
import { isValidBarcode, lookupBarcode, productTotals } from '../../lib/barcode';

export interface BarcodeAdd {
  code: string;
  name: string;
  portion: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  sugar?: number;
}

type Stage =
  | { kind: 'scan' }
  | { kind: 'loading'; code: string }
  | { kind: 'found'; product: PackagedProduct }
  | { kind: 'form'; code: string; name?: string; brand?: string; reason: 'missing' | 'incomplete' | 'edit'; base?: PackagedProduct }
  | { kind: 'error'; code: string; message: string };

const input = 'w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 text-base font-medium text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500/40';

/** Barkod okut → Ürünlerim / Open Food Facts → miktar seç → ekle. */
export default function BarcodeTab({ products, onSaveProduct, onAdd }: {
  products: Record<string, PackagedProduct>;
  onSaveProduct: (p: PackagedProduct) => void;
  onAdd: (e: BarcodeAdd) => void;
}) {
  const [stage, setStage] = useState<Stage>({ kind: 'scan' });
  const [manual, setManual] = useState('');

  const lookup = async (raw: string) => {
    const code = raw.replace(/\D/g, '');
    if (!isValidBarcode(code)) return;
    const mine = products[code];
    if (mine) { setStage({ kind: 'found', product: mine }); return; }
    setStage({ kind: 'loading', code });
    try {
      const res = await lookupBarcode(code);
      if (!res) setStage({ kind: 'form', code, reason: 'missing' });
      else if (res.incomplete) setStage({ kind: 'form', code, name: res.product.name, brand: res.product.brand, reason: 'incomplete', base: res.product });
      else setStage({ kind: 'found', product: res.product });
    } catch (e: any) {
      setStage({ kind: 'error', code, message: e instanceof TypeError ? 'Bağlantı kurulamadı' : e?.message || 'Bağlantı hatası' });
    }
  };

  return (
    <div className="px-5 pb-5 overflow-y-auto space-y-4">
      {stage.kind === 'scan' && (
        <>
          <Scanner onCode={lookup} />
          <form onSubmit={e => { e.preventDefault(); lookup(manual); }} className="flex gap-2">
            <input inputMode="numeric" value={manual} onChange={e => setManual(e.target.value.replace(/\D/g, '').slice(0, 14))}
              placeholder="ya da barkod numarasını yaz" className={input} />
            <button type="submit" disabled={!isValidBarcode(manual)} className="px-4 rounded-xl bg-emerald-500 text-white text-sm font-black disabled:opacity-40">Ara</button>
          </form>
          {Object.keys(products).length > 0 && (
            <div>
              <p className="text-[11px] font-black text-slate-400 mb-2">Ürünlerim</p>
              <div className="space-y-1.5">
                {Object.values(products).slice(-8).reverse().map(p => (
                  <button key={p.code} onClick={() => setStage({ kind: 'found', product: p })}
                    className="w-full flex items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-left">
                    <span className="min-w-0">
                      <span className="block text-sm font-bold text-slate-800 dark:text-slate-100 truncate">{p.name}</span>
                      <span className="block text-[11px] text-slate-400 truncate">{p.brand ? `${p.brand} · ` : ''}{p.kcal} kcal / 100 g</span>
                    </span>
                    <PackageSearch className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {stage.kind === 'loading' && (
        <div className="py-10 flex flex-col items-center gap-2 text-sm font-bold text-slate-500">
          <Loader2 className="w-6 h-6 text-emerald-500 animate-spin" /> {stage.code} aranıyor…
        </div>
      )}

      {stage.kind === 'error' && (
        <div className="rounded-2xl bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 p-4 text-sm flex gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-bold">Ürün aranamadı</p>
            <p className="text-xs opacity-80">{stage.message}. İnternet bağlantını kontrol et.</p>
            <div className="flex gap-3 mt-2 text-xs font-black">
              <button onClick={() => lookup(stage.code)} className="underline">Tekrar dene</button>
              <button onClick={() => setStage({ kind: 'form', code: stage.code, reason: 'missing' })} className="underline">Elle gir</button>
            </div>
          </div>
        </div>
      )}

      {stage.kind === 'found' && (
        <AmountPicker product={stage.product}
          onBack={() => setStage({ kind: 'scan' })}
          onEdit={() => setStage({ kind: 'form', code: stage.product.code, name: stage.product.name, brand: stage.product.brand, reason: 'edit', base: stage.product })}
          onAdd={(grams, label) => {
            onSaveProduct(stage.product);
            const t = productTotals(stage.product, grams);
            onAdd({ code: stage.product.code, name: stage.product.brand ? `${stage.product.name} (${stage.product.brand})` : stage.product.name, portion: label, ...t });
          }} />
      )}

      {stage.kind === 'form' && (
        <ProductForm stage={stage} onCancel={() => setStage({ kind: 'scan' })}
          onSave={p => { onSaveProduct(p); setStage({ kind: 'found', product: p }); }} />
      )}
    </div>
  );
}

/* ---------------- Kamera ---------------- */

function Scanner({ onCode }: { onCode: (code: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<'starting' | 'running' | 'denied' | 'unsupported'>('starting');
  const doneRef = useRef(false);
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;

  useEffect(() => {
    let controls: { stop: () => void } | undefined;
    let cancelled = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setState('unsupported'); return; }
      try {
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
          import('@zxing/browser'), import('@zxing/library'),
        ]);
        if (cancelled || !videoRef.current) return;
        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E]);
        const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 150 });
        controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false },
          videoRef.current,
          result => {
            if (result && !doneRef.current) {
              doneRef.current = true;
              try { navigator.vibrate?.(60); } catch { /* yoksay */ }
              controls?.stop();
              onCodeRef.current(result.getText());
            }
          },
        );
        if (cancelled) controls.stop(); else setState('running');
      } catch (e: any) {
        if (!cancelled) setState(e?.name === 'NotAllowedError' ? 'denied' : 'unsupported');
      }
    })();
    return () => { cancelled = true; controls?.stop(); };
  }, []);

  return (
    <div className="relative rounded-3xl overflow-hidden bg-slate-900 aspect-[4/3]">
      <video ref={videoRef} playsInline muted autoPlay className="w-full h-full object-cover" />
      {state === 'running' && (
        <>
          <div className="absolute inset-x-8 top-1/2 -translate-y-1/2 h-24 border-2 border-white/80 rounded-2xl pointer-events-none" />
          <div className="absolute inset-x-10 top-1/2 h-0.5 bg-rose-500/80 animate-pulse pointer-events-none" />
          <p className="absolute bottom-3 inset-x-0 text-center text-[11px] font-bold text-white/90">Barkodu çerçevenin içine getir</p>
        </>
      )}
      {state !== 'running' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center text-white">
          {state === 'starting' && <><Camera className="w-7 h-7 opacity-80" /><p className="text-xs font-bold">Kamera açılıyor…</p></>}
          {state === 'denied' && <><CameraOff className="w-7 h-7 opacity-80" /><p className="text-xs font-bold">Kamera izni verilmedi.</p><p className="text-[11px] opacity-80">Ayarlar → Safari → Kamera'dan izin ver ya da barkod numarasını aşağıya yaz.</p></>}
          {state === 'unsupported' && <><CameraOff className="w-7 h-7 opacity-80" /><p className="text-xs font-bold">Kamera açılamadı.</p><p className="text-[11px] opacity-80">Barkod numarasını aşağıya yazabilirsin.</p></>}
        </div>
      )}
    </div>
  );
}

/* ---------------- Miktar seçimi ---------------- */

function AmountPicker({ product, onBack, onEdit, onAdd }: {
  product: PackagedProduct; onBack: () => void; onEdit: () => void; onAdd: (grams: number, label: string) => void;
}) {
  const presets: { label: string; grams: number }[] = [];
  if (product.serving) presets.push({ label: `1 porsiyon (${product.serving} g)`, grams: product.serving });
  if (product.pack) presets.push({ label: `1 paket (${product.pack} g)`, grams: product.pack });
  presets.push({ label: '100 g', grams: 100 });
  const [grams, setGrams] = useState(String(presets[0].grams));
  const g = Number(grams.replace(',', '.'));
  const valid = g > 0 && g <= 5000;
  const t = productTotals(product, valid ? g : 0);
  const preset = presets.find(p => p.grams === g);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-emerald-50/60 dark:bg-emerald-500/5 border border-emerald-100 dark:border-emerald-500/20 p-4">
        <div className="flex items-start gap-3">
          <ScanBarcode className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <p className="font-display font-black text-slate-900 dark:text-white leading-tight">{product.name}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{product.brand ? `${product.brand} · ` : ''}{product.code}</p>
          </div>
          <button onClick={onEdit} className="text-[11px] font-black text-emerald-600 dark:text-emerald-400 shrink-0">Düzenle</button>
        </div>
        <p className="mt-3 text-[11px] font-bold text-slate-500 dark:text-slate-400">
          100 g'da: {product.kcal} kcal · P {product.protein} · K {product.carbs} · Y {product.fat}
        </p>
      </div>

      <div>
        <p className="text-xs font-black text-slate-700 dark:text-slate-200 mb-2">Ne kadar yedin?</p>
        <div className="flex flex-wrap gap-1.5 mb-2">
          {presets.map(p => (
            <button key={p.label} onClick={() => setGrams(String(p.grams))}
              className={`px-3 py-2 rounded-xl text-xs font-black border ${g === p.grams ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'}`}>
              {p.label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2">
          <input inputMode="decimal" value={grams} onChange={e => setGrams(e.target.value.replace(/[^0-9.,]/g, '').slice(0, 5))}
            className={`${input.replace('w-full ', '')} w-28 text-center font-black`} />
          <span className="text-sm font-bold text-slate-500">gram</span>
        </label>
      </div>

      <div className="flex gap-2">
        <button onClick={onBack} className="py-3.5 px-4 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-black text-sm">Yeniden okut</button>
        <button disabled={!valid} onClick={() => onAdd(g, preset && preset.grams !== 100 ? preset.label : `${String(g).replace('.', ',')} g`)}
          className="flex-1 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white font-black disabled:opacity-40">
          Ekle · {Math.round(t.kcal)} kcal
        </button>
      </div>
      {product.source === 'off' && (
        <p className="text-[10px] text-center text-slate-400">Bilgiler Open Food Facts'ten. Paketle uyuşmuyorsa "Düzenle"ye bas.</p>
      )}
    </div>
  );
}

/* ---------------- Ürün formu (bulunamayan / eksik / düzenleme) ---------------- */

function ProductForm({ stage, onCancel, onSave }: {
  stage: Extract<Stage, { kind: 'form' }>; onCancel: () => void; onSave: (p: PackagedProduct) => void;
}) {
  const b = stage.base;
  const [f, setF] = useState({
    name: stage.name || '', brand: stage.brand || '',
    kcal: b && stage.reason === 'edit' ? String(b.kcal) : '',
    protein: b?.protein ? String(b.protein) : '', carbs: b?.carbs ? String(b.carbs) : '', fat: b?.fat ? String(b.fat) : '',
    pack: b?.pack ? String(b.pack) : '', serving: b?.serving ? String(b.serving) : '',
  });
  const n = (v: string) => Number(v.replace(',', '.'));
  const valid = f.name.trim().length > 0 && f.kcal !== '' && n(f.kcal) >= 0 && n(f.kcal) <= 900;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const title = stage.reason === 'missing' ? 'Ürün bulunamadı' : stage.reason === 'incomplete' ? 'Besin değerleri eksik' : 'Ürünü düzenle';
  return (
    <form className="space-y-3" onSubmit={e => {
      e.preventDefault();
      if (!valid) return;
      onSave({
        code: stage.code, name: f.name.trim(), brand: f.brand.trim() || undefined,
        kcal: n(f.kcal), protein: n(f.protein) || 0, carbs: n(f.carbs) || 0, fat: n(f.fat) || 0,
        pack: n(f.pack) || undefined, serving: n(f.serving) || undefined, source: 'user',
      });
    }}>
      <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-100 dark:border-amber-500/20 p-3">
        <p className="text-sm font-black text-amber-800 dark:text-amber-300">{title}</p>
        <p className="text-xs text-amber-700/90 dark:text-amber-300/80 mt-0.5">
          Paketin arkasındaki <b>100 g</b> değerlerini bir kez yaz. Ürünlerim'e kaydedilir, bir dahakine barkodu okutunca direkt gelir.
        </p>
      </div>
      <input value={f.name} onChange={set('name')} placeholder="Ürün adı (örn. Tam buğday kraker)" className={input} />
      <input value={f.brand} onChange={set('brand')} placeholder="Marka (isteğe bağlı)" className={input} />
      <p className="text-[11px] font-black text-slate-400 pt-1">100 g için</p>
      <div className="grid grid-cols-2 gap-2">
        {([['kcal', 'Kalori (kcal)'], ['protein', 'Protein (g)'], ['carbs', 'Karbonhidrat (g)'], ['fat', 'Yağ (g)']] as const).map(([k, l]) => (
          <label key={k} className="space-y-1">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{l}</span>
            <input inputMode="decimal" value={f[k]} onChange={set(k)} className={input} />
          </label>
        ))}
        <label className="space-y-1">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Paket (g, isteğe bağlı)</span>
          <input inputMode="decimal" value={f.pack} onChange={set('pack')} className={input} />
        </label>
        <label className="space-y-1">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Porsiyon (g, isteğe bağlı)</span>
          <input inputMode="decimal" value={f.serving} onChange={set('serving')} className={input} />
        </label>
      </div>
      <p className="text-[10px] text-slate-400">Barkod: {stage.code}</p>
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} className="py-3.5 px-4 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-black text-sm">Vazgeç</button>
        <button type="submit" disabled={!valid} className="flex-1 py-3.5 rounded-2xl bg-emerald-500 text-white font-black disabled:opacity-40">Kaydet</button>
      </div>
    </form>
  );
}
