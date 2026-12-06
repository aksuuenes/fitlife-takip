// Vercel sunucu fonksiyonu: tüm yapay zeka çağrıları buradan Claude API'ye gider.
// ANTHROPIC_API_KEY yalnızca Vercel ortam değişkenlerinde durur, tarayıcıya hiç inmez.
//
// Gerekli ortam değişkenleri (Vercel > Project > Settings > Environment Variables):
//   ANTHROPIC_API_KEY   — zorunlu
//   CLAUDE_MODEL        — isteğe bağlı (varsayılan: claude-sonnet-5-5)
//   ALLOWED_ORIGINS     — isteğe bağlı, virgülle ayrılmış (örn. https://fitlife-takip.vercel.app)

const DEFAULT_MODEL = 'claude-sonnet-5-5';
const MAX_IMAGE_BASE64 = 3_500_000; // ~2.6 MB görüntü
const ALLOWED_MEDIA = ['image/jpeg', 'image/png', 'image/webp'];

type Req = { method?: string; headers: Record<string, string | string[] | undefined>; body?: any };
type Res = { status: (c: number) => Res; json: (b: unknown) => void; setHeader: (k: string, v: string) => void };

async function callClaude(system: string, content: unknown[], maxTokens: number): Promise<string> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error('ANTHROPIC_API_KEY tanımlı değil');
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: process.env.CLAUDE_MODEL || DEFAULT_MODEL,
      max_tokens: maxTokens,
      system,
      messages: [{ role: 'user', content }],
    }),
  });
  if (!r.ok) {
    const text = await r.text();
    throw new Error(`Claude API ${r.status}: ${text.slice(0, 300)}`);
  }
  const data = await r.json();
  return (data.content || [])
    .filter((b: any) => b.type === 'text')
    .map((b: any) => b.text)
    .join('');
}

function extractJson(text: string): any {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('Yanıtta JSON bulunamadı');
  return JSON.parse(text.slice(start, end + 1));
}

function originAllowed(req: Req): boolean {
  const allowed = (process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  if (allowed.length === 0) return true;
  const origin = String(req.headers.origin || req.headers.referer || '');
  return allowed.some(a => origin.startsWith(a));
}

// ---------- Görevler ----------

async function healthAnalysis(body: any) {
  const records = Array.isArray(body.records) ? body.records.slice(-10) : [];
  const profile = body.profile ?? {};
  const last = records[records.length - 1];
  const prev = records[records.length - 2];
  const weightTrend = last && prev ? (last.weight - prev.weight).toFixed(1) : '0';
  const avgSleep = records.length
    ? (records.reduce((a: number, r: any) => a + (Number(r.sleepHours) || 0), 0) / records.length).toFixed(1)
    : 'Bilinmiyor';

  const system = `Sen deneyimli bir performans koçu ve beslenme danışmanısın. Türkçe, samimi ama profesyonel yazarsın.
Tıbbi teşhis koymazsın; ciddi sağlık riski görürsen doktora danışmayı önerirsin.
Yanıtını YALNIZCA geçerli JSON olarak verirsin, başka metin eklemezsin.`;

  const prompt = `Kullanıcı profili: ${JSON.stringify(profile)}
Son sağlık kayıtları: ${JSON.stringify(records)}
Ortalama uyku: ${avgSleep} saat
Kısa dönem kilo değişimi (son kayıt - önceki): ${weightTrend} kg

Şunları analiz et:
1. Fiziksel aktivite: BMI, sakatlık geçmişi ve enerji seviyesine göre egzersiz şiddeti ve türü. Sakatlık varsa uyarlamalar.
2. Beslenme ve hidrasyon: kilo trendine göre makro dağılımı, kilo başına su, önerilen besin grupları (Türk mutfağından örnekler ver).
3. Toparlanma ve uyku: uyku kalitesine göre 2-3 uygulanabilir madde.

Şu formatta JSON döndür:
{
  "suggestion": "Bu haftanın en kritik tek cümlelik önerisi",
  "feedback": "Mevcut durum, kilo trendi ve riskler hakkında detaylı analiz",
  "score": 0-100 arası tam sayı,
  "categories": [
    {"title": "Fiziksel Aktivite", "content": "...", "status": "pozitif" | "nötr" | "uyarı"},
    {"title": "Beslenme & Hidrasyon", "content": "...", "status": "pozitif" | "nötr" | "uyarı"},
    {"title": "Toparlanma & Uyku", "content": "...", "status": "pozitif" | "nötr" | "uyarı"}
  ],
  "trend": "yukarı" | "aşağı" | "stabil"
}`;

  const text = await callClaude(system, [{ type: 'text', text: prompt }], 2000);
  return extractJson(text);
}

async function foodPhoto(body: any) {
  const image = String(body.image || '');
  const mediaType = String(body.mediaType || 'image/jpeg');
  if (!image || image.length > MAX_IMAGE_BASE64) throw Object.assign(new Error('Görsel eksik veya çok büyük'), { status: 400 });
  if (!ALLOWED_MEDIA.includes(mediaType)) throw Object.assign(new Error('Desteklenmeyen görsel türü'), { status: 400 });

  // İstemci veritabanındaki besinleri "id|ad|porsiyon" satırları olarak yollar.
  const description = String(body.description || '').trim().slice(0, 300);
  const catalog = Array.isArray(body.catalog)
    ? body.catalog.slice(0, 300).map((s: unknown) => String(s).slice(0, 120)).join('\n')
    : '';

  const system = `Sen yemek fotoğraflarından besin değeri tahmin eden bir beslenme uzmanısın. Türk mutfağını çok iyi tanırsın.
Yanıtını YALNIZCA geçerli JSON olarak verirsin, başka metin eklemezsin.`;

  const prompt = `Fotoğraftaki her yemeği/içeceği ayrı ayrı belirle ve yenen miktarı gram olarak tahmin et.
${description ? `\nKullanıcının açıklaması (öncelikli bilgi; fotoğrafla çelişirse açıklamaya güven): "${description}"\n` : ''}
Miktarı şu adımlarla tahmin et:
1. Ölçek için referans nesneleri bul: çatal (~19 cm), yemek kaşığı (~4 cm genişlik), standart yemek tabağı (~26 cm), kase (~250–300 ml),
   su bardağı (200 ml), çay bardağı (~100 ml), ekmek dilimi, el. Yoksa tabağı standart kabul et.
2. Her yemeğin tabakta kapladığı alanı ve yüksekliğini bu ölçeğe göre değerlendirip gramını (içeceklerde ml) hesapla.
3. Görünmeyen yağı unutma: kızartma, zeytinyağlı ve tereyağlı yemeklerde yağ katalog değerine zaten dahildir; ekstra yağ/sos görüyorsan ayrı kalem yaz.
4. Katalogdan eşleşen besini bul. Eşleşme varsa "foodId" alanına id'yi, "servings" alanına hesapladığın gramın katalog porsiyon gramına oranını yaz
   (0.5'in katlarına yuvarla; adet/dilim gibi sayılabilenlerde tam sayı). Katalogda yoksa "foodId": null yaz ve değerleri kendin hesapla.

Katalog (id|ad|porsiyon):
${catalog}

Fotoğrafta yiyecek yoksa "items" boş dizi olsun ve "note" alanında nedenini yaz.

JSON formatı (önce "analysis" alanında 2–4 cümleyle referansları ve gram hesabını yaz, sonra kalemleri ver):
{
  "analysis": "kısa hesap",
  "items": [
    {"foodId": "mercimek-corbasi" | null, "name": "Türkçe ad", "grams": sayı, "portion": "tahmini porsiyon açıklaması", "servings": 1,
     "kcal": sayı, "protein": sayı, "carbs": sayı, "fat": sayı, "sugar": sayı, "confidence": "yüksek" | "orta" | "düşük"}
  ],
  "note": "kullanıcıya kısa not (isteğe bağlı)"
}
Not: kcal/protein/carbs/fat/sugar değerleri TOPLAM değerlerdir (servings dahil). sugar = toplam şeker (g), doğal şekerler dahil.`;

  const text = await callClaude(
    system,
    [
      { type: 'image', source: { type: 'base64', media_type: mediaType, data: image } },
      { type: 'text', text: prompt },
    ],
    2500,
  );
  const parsed = extractJson(text);
  const items = Array.isArray(parsed.items) ? parsed.items.slice(0, 15) : [];
  return { items, note: typeof parsed.note === 'string' ? parsed.note : undefined };
}

const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack', 'dessert'];

/** Sesle/yazıyla anlatılan öğünleri besin kalemlerine çevirir (konuşma metni → kalemler + su). */
async function foodText(body: any) {
  const text = String(body.text || '').trim().slice(0, 800);
  if (!text) throw Object.assign(new Error('Metin boş'), { status: 400 });
  const meal = MEAL_TYPES.includes(body.meal) ? body.meal : 'snack';
  const hour = Number.isFinite(Number(body.hour)) ? Number(body.hour) : 12;
  const catalog = Array.isArray(body.catalog)
    ? body.catalog.slice(0, 300).map((s: unknown) => String(s).slice(0, 120)).join('\n')
    : '';

  const system = `Sen Türk mutfağını çok iyi bilen bir beslenme uzmanısın. Kullanıcının sesle anlattığı (konuşmadan yazıya çevrilmiş,
yazım hataları olabilen) metinden yediklerini ve içtiklerini çıkarır, besin değerlerini hesaplarsın.
Yanıtını YALNIZCA geçerli JSON olarak verirsin, başka metin eklemezsin.`;

  const prompt = `Kullanıcının söylediği: "${text}"

Bağlam: şu an saat ${hour}:00, kullanıcı "${meal}" öğününe ekliyor.

Kurallar:
1. Söylenen her yiyecek/içeceği ayrı kalem yap. Miktar söylenmişse ("2 dilim", "yarım tabak", "bir kase", "200 gram") onu kullan;
   söylenmemişse o yemeğin tek, ortalama porsiyonunu varsay ve "confidence": "orta" yaz.
2. Katalogdan eşleşen besini bul. Eşleşme varsa "foodId" alanına id'yi, "servings" alanına söylenen miktarın katalog porsiyonuna oranını yaz
   (0.5'in katları; adet/dilim/bardak gibi sayılabilenlerde tam sayı). Katalogda yoksa "foodId": null yaz, değerleri kendin hesapla,
   "portion" alanına söylenen miktarı ("2 dilim (≈60 g)") yaz.
3. Öğün: kalem için öğün söylenmişse ("kahvaltıda", "öğlen", "akşam yemeğinde", "ara öğün", "tatlı olarak") "meal" alanına
   breakfast | lunch | dinner | snack | dessert yaz; söylenmemişse "${meal}" yaz.
4. Sade su içtiyse yiyecek kalemi YAPMA; toplam ml'yi "waterMl" alanına yaz (1 bardak su = 200 ml, 1 şişe = 500 ml). Çay, kahve, ayran gibi
   içecekler normal kalemdir.
5. Kullanıcı bir şey yemediğini söylüyor ya da metinde yiyecek yoksa "items" boş dizi olsun ve "note" alanında nedenini yaz.
6. Şekeri unutma: "şekerli çay", "bal" gibi ifadeleri hesaba kat.
7. Kullanıcı kendi tartı kilosunu söylerse ("kilom 82,4", "bu sabah tartıda 82 geldim") "weightKg" alanına yaz; söylemezse 0.
   Yemek miktarındaki kiloyu ("yarım kilo karpuz") bununla karıştırma.

Katalog (id|ad|porsiyon):
${catalog}

JSON formatı:
{
  "items": [
    {"foodId": "simit" | null, "name": "Türkçe ad", "portion": "porsiyon açıklaması", "servings": 1, "meal": "breakfast",
     "kcal": sayı, "protein": sayı, "carbs": sayı, "fat": sayı, "sugar": sayı, "confidence": "yüksek" | "orta" | "düşük"}
  ],
  "waterMl": 0,
  "weightKg": 0,
  "note": "kullanıcıya kısa not (isteğe bağlı)"
}
Not: kcal/protein/carbs/fat/sugar değerleri TOPLAM değerlerdir (servings dahil).`;

  const out = await callClaude(system, [{ type: 'text', text: prompt }], 2000);
  const parsed = extractJson(out);
  const items = (Array.isArray(parsed.items) ? parsed.items.slice(0, 20) : [])
    .map((it: any) => ({ ...it, meal: MEAL_TYPES.includes(it?.meal) ? it.meal : meal }));
  const waterMl = Math.max(0, Math.min(5000, Math.round(Number(parsed.waterMl) || 0)));
  const w = Number(parsed.weightKg);
  const weightKg = w >= 25 && w <= 300 ? Math.round(w * 10) / 10 : 0;
  return { items, waterMl, weightKg, note: typeof parsed.note === 'string' ? parsed.note : undefined };
}

// ---------- Handler ----------

export default async function handler(req: Req, res: Res) {
  res.setHeader('Cache-Control', 'no-store');
  // GET: yapay zeka özelliklerinin açık olup olmadığını bildirir (anahtar yoksa arayüz gizler)
  if (req.method === 'GET') return res.status(200).json({ enabled: !!process.env.ANTHROPIC_API_KEY });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Yalnızca POST' });
  if (!originAllowed(req)) return res.status(403).json({ error: 'İzin verilmeyen kaynak' });

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  try {
    switch (body.task) {
      case 'health-analysis':
        return res.status(200).json(await healthAnalysis(body));
      case 'food-photo':
        return res.status(200).json(await foodPhoto(body));
      case 'food-text':
        return res.status(200).json(await foodText(body));
      default:
        return res.status(400).json({ error: 'Bilinmeyen görev' });
    }
  } catch (e: any) {
    console.error('AI error:', e?.message || e);
    return res.status(e?.status || 500).json({ error: e?.status ? e.message : 'Yapay zeka isteği başarısız oldu' });
  }
}
