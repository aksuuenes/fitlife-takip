# FitLife — proje notları

Kişisel sağlık/fitness takip uygulaması. Sahibi Enes Aksu (aksuuenes). Türkçe arayüz; kullanıcıyla Türkçe konuşulur.
Kullanıcı siteyi çoğunlukla **iPhone'da ana ekran uygulaması (PWA)** olarak kullanır, mobil görünüm önceliklidir.
Önceden Google AI Studio (Gemini) ile yazıldı; Kasım 2026'dan itibaren Claude ile geliştiriliyor. AI Studio'nun GitHub erişimi kaldırıldı.

## Teknoloji
- React 19 + Vite + TypeScript + Tailwind v4, `motion/react` animasyonlar, `lucide-react` ikonlar, `recharts` grafikler
- Firebase Auth + Firestore (proje: `fitlife-5cc6c`, varsayılan veritabanı). Ayar: `src/firebase.ts`, `src/lib/firebase.ts`
- Misafir modu: veriler `localStorage`'da (`src/services/storageService.ts`)
- Yayın: Vercel (`fitlife-takip.vercel.app`), `master` dalına her push otomatik yayınlanır
- PWA: `vite-plugin-pwa` (`vite.config.ts`), iPhone simge/açılış ekranları `public/` ve `public/splash/`

## Yapay zeka
- Tüm AI çağrıları `api/ai.ts` (Vercel sunucu fonksiyonu) üzerinden Claude API'ye gider; anahtar tarayıcıya inmez.
- Ortam değişkenleri (Vercel): `ANTHROPIC_API_KEY` (zorunlu), `CLAUDE_MODEL`, `ALLOWED_ORIGINS` (isteğe bağlı).
- Anahtar Vercel'de tanımlı (kullanıcı 5 $ kredi yükledi, otomatik yükleme kapalı). Anahtar yoksa `GET /api/ai` → `{enabled:false}`,
  Fotoğraf sekmesi gizlenir, Analizler yerel yedek analizi gösterir.
- Görevler: `health-analysis`, `food-text`, `food-photo` (fotoğraf + isteğe bağlı açıklama; model önce referans nesnelerle gram hesaplar).
  Kişisel porsiyon hafızası `NutritionSettings.portionMemory` (foodId → katsayı); yalnızca kase/tabak gibi hacimli porsiyonlarda,
  açıklama yazılmadığında öğrenilir/uygulanır (`learnPortions`). Fotoğrafla eklenen öğün `MealEntry.source = 'photo'`.
- **Sesle ekle** (`food-text`): Beslenme sayfasındaki "Sesle ekle" kısayolu / besin ekleme sayfasının "Sesle" sekmesi (`nutrition/VoiceTab.tsx`).
  Tarayıcının konuşma tanıma özelliği (`webkitSpeechRecognition`, `tr-TR`) metne çevirir; yoksa klavye mikrofonuyla yazdırılır. Sunucu metni
  kalemlere + öğüne ("kahvaltıda…") + sade su ml'sine ayırır; su günün suyuna eklenir; söylenen tartı kilosu (`weightKg`) yeni ölçüm kaydı olur. Kayıt `source = 'voice'`.
  Ana sayfadaki beslenme kartında mikrofon → `/nutrition?voice=1` (adres `history.replaceState` ile temizlenir; router ile temizlemek sayfayı yeniden kurar). Kontrol listesi fotoğrafla ortak: `nutrition/FoodReview.tsx`. İstemci tarafı: `src/services/aiService.ts`.
- `npm run dev` `/api` fonksiyonlarını çalıştırmaz; AI'yi yerelde denemek için `npx vercel dev`.

## Hatırlatma bildirimleri (Web Push)
- Ayarlar sayfası (`/settings`, `src/components/Settings.tsx`) → `settings/RemindersCard`: ilaç / takviye / su hatırlatmaları.
- İstemci `src/lib/reminders.ts`; ayar + cihaz abonelikleri `users/{uid}/push/config` (`subs.{id}`, `med`, `sup`, `water`, `sent`).
- Sunucu `api/push.ts`: `GET` → `{enabled, publicKey}`; `POST {action:'test'}` (Firebase ID token) deneme; `GET ?cron=1` (Bearer `CRON_SECRET`)
  zamanı gelenleri gönderir. O gün işaretlenmişse (ilaç/takviye) ya da su hedefin gerisinde değilse bildirim gitmez.
- Zamanlayıcı: `.github/workflows/hatirlatma.yml` her 15 dk (depo herkese açık → ücretsiz). Repo gizli `CRON_SECRET` tanımlı.
- Vercel ortam değişkenleri: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `FIREBASE_SERVICE_ACCOUNT` (hizmet hesabı JSON), `CRON_SECRET`.
  Eksikse `enabled:false`, kart "sunucu kurulmadı" der. Bildirim gösterme kodu `public/push-sw.js` (Workbox `importScripts`).
- iPhone'da yalnızca ana ekrana eklenmiş uygulamada çalışır (iOS 16.4+).

## Verilerim (dışa aktarma)
- Ayarlar → `settings/ExportCard` → `src/lib/exportData.ts`: hesapta Firestore'dan (`collectRemote`), misafirde localStorage'dan (`collectLocal`) okur;
  tek ZIP (`fflate`, tembel yüklenir): Excel CSV'leri (`;` ayraç, virgüllü ondalık, BOM) + `yedek.json`. iPhone'da paylaşım sayfası açılır.
  Yeni veri türü eklenirse buraya da ekle.

## Veri yolları (Firestore)
`users/{uid}/profiles/{profileId}/` altında: `records`, `water/{date}`, `workouts`, `routines`, `notes`,
`supplements/{date}`, `medicationConfig`, `medicationLogs/{date}`, `supplementSettings/**`.
- **Öğünler (Beslenme):** `supplementSettings/meals/days/{date}` → `{ entries: MealEntry[] }`.
- **Beslenme ayarları:** `supplementSettings/nutrition` → favoriler, son yenenler, hedef kilo, haftalık hız, elle kcal (`NutritionSettings`).
  Misafirde `localStorage` `fitlife_nutrition_settings_{profileId}`.
  (Tarihsel nedenle `supplementSettings` altında; artık kural tüm `users/{uid}/**` ağacını kapsıyor.)
- **Firestore veritabanı 27 Kasım 2026'ya kadar HİÇ OLUŞTURULMAMIŞTI** (proje `fitlife-5cc6c`). O tarihe kadar veriler
  sadece her cihazın tarayıcı önbelleğinde (bekleyen yazmalar) duruyordu; cihazlar arası veri farkı bundandı.
  27 Kasım'da `(default)` veritabanı `eur3` konumunda oluşturuldu, bilgisayardaki bekleyen yazmalar sunucuya gitti.
- `firestore.rules` = konsolda yayınlı kural (kullanıcı yalnızca `users/{uid}/**`). Otomatik yüklenmez; değişirse
  Firebase konsolu → Firestore → Rules'tan elle yayınlanmalı.
- iOS / ana ekran uygulamasında Firestore `memoryLocalCache` (IndexedDB yok); masaüstünde `persistentMultipleTabManager`.
- Teşhis: Daha Fazla / yan menüdeki **Bağlantı testi** (token, REST, SDK okuması). 403 = kural/veritabanı sorunu.

## Önemli dosyalar
- `src/components/Layout.tsx` — masaüstü yan menü + mobil üst çubuk ve 5 sekmeli alt menü ("Daha Fazla" sayfası)
- `src/components/Nutrition.tsx` — Beslenme (Günlük / Hafta / Plan sekmeleri, besin ekleme sayfası)
- `src/components/nutrition/` — `GoalSheet` (hedef kilo/kalori), `NutritionSummary` (Özet sekmesi: Gün / son 7 gün / Ay,
  takvim, ortalamalar, kilo hedefi kartı), `WaterCard` (Günlük ekranda su), `BarcodeTab` (barkod okuma), `NutritionReport`
  (Analiz → Beslenme raporu), `NutritionPlan` (7 günlük menü + alışveriş listesi), `NutritionTodayCard` (ana sayfa kartı)
- `src/lib/summaries.ts` — dönem özetleri (`periodStats`), su hedefi (`waterGoalFor`, 35 ml/kg), kilo eğimi ve gerçek harcama
  tahmini (`weightSlope`, `adaptiveTdee`). Veri: `useNutritionRange(dates)` (gün başına öğün + su okuması).
- `src/lib/barcode.ts` — Open Food Facts (ücretsiz, anahtarsız) barkod araması; tarama `@zxing/browser` ile, sekme açılınca
  lazy yüklenir. Ürünler `NutritionSettings.products` (barkod → 100 g değerleri) = "Ürünlerim".
- `src/lib/turkishFoods.ts` — ~370 besin (temel liste + `foodsExtra.ts`); değerler **1 birim** içindir. `unit`: adet/dilim/bardak/… tam sayı adımlı,
  kase/tabak/porsiyon/avuç yarım adımlı (`unitStep`, `servingsText`)
- **Öğün birleştirme:** `mergeEntries` (`src/lib/nutrition.ts`) aynı öğündeki aynı besini tek kayıtta toplar (anahtar: öğün + `foodId` + porsiyon;
  kimliksiz/elle girilenler birleşmez). Barkodlu ürünlerde `foodId = barcode:{kod}`, gramlar toplanır. Kayıt dokununca/kalemle `EntryEditor` (miktar, öğün, kcal) açılır.
- **Şeker:** `MealEntry.sugar?` (eski kayıtlarda yok → `withSugar` besin listesinden tamamlar). `FoodItem.sugar` 1 birim için. Üst sınır = günlük kcal'nin %10'u.
- `src/lib/nutrition.ts` — hedef kalori (Mifflin-St Jeor ×1,375), kilo tahmini, seri; `src/lib/mealPlans.ts` — menü kombinasyonları
- `src/hooks/useNutrition.ts` — `useMealStore`, `useBodyStats`, `useNutritionSettings`, `useNutritionGoals`
- `src/components/ui/BottomSheet.tsx` — alttan açılan sayfa: `document.body`'ye portal + klavyeye göre yükseklik
- `src/index.css` — en altta `@media (max-width: 767px)` mobil sıkılaştırma kuralları (`.app-main` altında)
- `src/components/DailyChecklist.tsx` — Günlük İlaçlar / Takviyeler ortak listesi (dokun = alındı, ⋯ = düzenle/sil sayfası, ekle).
  Takviye listesi `supplementSettings/list` (misafirde `fitlife_supplement_list_{profileId}`); kayıt yoksa varsayılan 4 takviye.
- `src/lib/bodyComp.ts` — yağ % (Deurenberg, cinsiyetli), iskelet kası, BMR. Cinsiyet Profil sayfasından seçilir;
  bilinmiyorsa erkek varsayılır. Erkek profilde "Döngü" menüden gizlenir.
- Günlük tarih anahtarı için `toDateKey(new Date())` kullan (yerel saat); `toISOString()` UTC olduğu için gece 00–03 arası önceki günü verir.
- `src/components/WeightChart.tsx` — recharts ana pakete girmesin diye ayrı, lazy yüklenir

- **Antrenman (Spora Başla, `/workout`):** `WorkoutSelection` = Salon / Ev / İlerleme sekmeleri (`src/components/gym/`).
  Salon: hazır programlar (`src/lib/gymPrograms.ts`), hareketler (`src/lib/gymExercises.ts`), set/tekrar/kg kaydı `/gym-session`
  (`GymSessionPage`, Layout dışında tam ekran). Yarım antrenman telefonda taslak (`gymDraft`, `fitlife_gym_active_{pid}`).
  Kayıt: `users/{uid}/profiles/{pid}/gymSessions/{id}`, ayar `gym/settings` (program, sıradaki gün, özel hareketler);
  misafirde `fitlife_gym_sessions_{pid}` / `fitlife_gym_settings_{pid}`. Bitince `workouts/{date}` de işaretlenir (takvim/seri).
  Hesaplar `src/lib/gym.ts` (Epley 1TM, önceki performans, öneri, rekorlar). Ev: eski süreli akış (`/workout-active`).
  Hareket animasyonları `src/components/gym/anim/`: `rig.ts` (iskelet, IK, çizim; yan görünüş, figür sağa bakar),
  `specs.ts` (`ANIMS[id].frame(t)`, kaslar, aşama/nefes, yapılış), `ExerciseAnim` (SVG, görünüm kutusu karelerden hesaplanır),
  `ExerciseInfoSheet` (animasyon + yapılış). Yeni hareket eklerken /tmp'de kare kare çizip kontrol et.

## Dikkat
- **Profil yükleme (AuthContext):** Firestore okuması başarısız/zaman aşımı olursa profil ASLA yeniden oluşturulmaz ya da
  üzerine yazılmaz; sadece tekrar denenir. Yeni profil yalnızca sunucu kesin "yok" derse (`!metadata.fromCache`) ve `merge: true` ile yazılır.
  Son bilinen profil `localStorage` `fitlife_user_profile_{uid}`'de tutulur. (Eskiden 4 sn zaman aşımında boş profil yazılıp bilgiler sıfırlanıyordu.)
- **Google girişi:** Ana ekran uygulamasında (standalone) `signInWithRedirect` + `authDomain = fitlife-takip.vercel.app`;
  `/__/auth` ve `/__/firebase` `vercel.json` ile `fitlife-5cc6c.firebaseapp.com`'a aktarılır. Google Cloud OAuth istemcisinde
  `https://fitlife-takip.vercel.app/__/auth/handler` yönlendirme adresi kayıtlı olmalı. Tarayıcıda popup kullanılır.
- **Aktif profil:** Hesaptaki `activeProfileId` önceliklidir (cihazlar aynı profili göstersin).
- **Metinler:** Kullanıcı sitenin "yapay zeka ile yapılmış" gibi görünmesini istemiyor. Arayüzde "AI", "yapay zeka", "Claude",
  "Wellness AI", "PRO/Elit/Premium", "biyometrik" gibi ifadeler kullanma; sade Türkçe yaz ("Kişisel rapor", "Öneriler").
- Açılır pencereleri/alt sayfaları `BottomSheet` (portal) ile yap; `main` içinde `fixed` kullanılırsa alt menünün altında kalabilir.
  Layout'taki sayfa geçişi bu yüzden sadece opaklık animasyonu kullanıyor (transform yok).
- Kancalardan dönen nesneleri `useMemo` ile sabitle; `useEffect` bağımlılığında yeni nesne sonsuz yükleme döngüsü yapar.
- Hook'ları erken `return`'lerden önce çağır (Analysis'ta React #310 çökmesi bu yüzdendi).
- Görselleri service worker önbelleğine (`globPatterns`) ekleme; `public/images` çalışma anında önbelleğe alınıyor. Yeni görselleri ≤640px ve sıkıştırılmış ekle.
- **Koyu tema = koyu cam** (`src/index.css` sonundaki blok): `html.dark` altında vurgu skalası (emerald/indigo/blue/purple/violet) camgöbeğine,
  slate 700–950 laciverte bağlanır; `--glass-*` değişkenleri yüzeyler. Layout sınıfları `app-root/app-topbar/app-tabbar/app-sidebar/app-sheet`.
  Açılır pencere paneli `.fixed` içinde ya da `app-sheet` olmalı (opak kalsın). Camgöbeği dolgulu butonda beyaz yazı otomatik koyulaşır. Açık temada siyah / koyuda beyaz (`dark:bg-white`, `dark:bg-slate-100`) düğme ve bağlantılar koyuda camgöbeği tonlu cama çevrilir.
- Mobilde input yazı boyutu 16px (iOS yakınlaştırmasını önler) — `index.css`.
- Değişiklikleri ayrı dalda yap, PR aç; `master`'a birleştirmeden önce kullanıcıya sor (birleştirme = canlı yayın).
- Build kontrolü: `npm run build` ve `npx tsc --noEmit`.
