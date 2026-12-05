# Sürgün — Claude için proje rehberi

Askersiz, ekonomi yönetimi tabanlı, 3D izometrik ortaçağ şehir kurma ve hayatta kalma oyunu. Web ve mobil tarayıcıda çalışır.

- **Kullanıcıyla Türkçe konuş.** Kod içi yorumlar ve oyun metinleri de Türkçe.
- **Tasarımın tek doğru kaynağı:** [docs/GDD.md](docs/GDD.md). Kod ile GDD çelişirse önce GDD güncellenir ya da kullanıcıya sorulur. Yeni bir tasarım kararı alındığında GDD'deki karar günlüğüne (Bölüm 23) işlenir.
- **Referans prototip:** [reference/prototip-gemini.html](reference/prototip-gemini.html). Kod tabanı değil; arayüz stili, veri tabloları ve fikirler için kaynak. Üzerinde değişiklik yapılmaz.

## Komutlar

| Komut | Ne yapar |
|---|---|
| `npm run dev` | Geliştirme sunucusu (http://localhost:5173, aynı ağdaki telefondan da açılır). 5173 başka bir projeyle doluysa önizleme `.claude/launch.json`'daki `surgun-dev-alt` (port 5179) ile açılır |
| `npm test` | Birim ve mimari testleri |
| `npm run typecheck` | TypeScript tip kontrolü |
| `npm run sim` | Denge koşucusu: 4 bot × 8 tohum × 100 yıl, denetimler + `reports/denge-raporu.html` |
| `npm run sim -- --years 60 --seeds 4 --bot reasonable --difficulty hard` | Koşucunun seçenekleri |
| `npx tsx tools/debug/trace.ts <tohum> <bot> <zorluk> <yıl> <ay-aralığı>` | Tek bir köyün yıllarını satır satır döker (teşhis) |
| `npx tsx tools/debug/month-trace.ts <tohum> <başlangıç-yılı> <bitiş-yılı> [bot]` | Aylık nüfus, gıda, iş dağılımı ve günlüğü döker (çöküş teşhisi) |
| `npx tsx tools/debug/progress-probe.ts <tohum> [yıl]` | Kademe, teknoloji ve lord isteklerinin seyri (M6) |
| `npm run build` | Tip kontrolü + üretim derlemesi (`dist/`, service worker `pwa/sw.js` şablonundan üretilir) |
| `npx vite preview --port 4179` | Derlenmiş sürümü dener (service worker yalnızca burada çalışır; `.claude/launch.json`'da `surgun-preview`) |

Bir işi bitirmeden önce en az `npm run typecheck` ve `npm test` geçmeli. Simülasyon veya `src/data/` sayıları değiştiyse `npm run sim` de çalıştırılır ve tüm denetimler geçmeli; geçmeyen bir denetim kullanıcıya söylenir.

## Mimari

```
src/
  sim/      Simülasyon çekirdeği: saf TypeScript, deterministik, sabit adımlı
    systems/  Günlük/aylık sistemler (iş gücü, üretim, tarım, inşaat, tüketim, sağlık, yaşam döngüsü...)
    commands.ts  Oyuncu komutları: arayüz ve botlar durumu YALNIZCA bunlarla değiştirir
    queries.ts   Durumu okuyan yardımcılar
  data/     Veri tanımları: takvim, binalar, kaynaklar, meslekler, nüfus sabitleri (denge sayıları burada)
  ai/       Denge testi botları (tarayıcıda M1 önizlemesini de yönetir)
  render/   Three.js görselleştirme: durumu OKUR, asla değiştirmez
  audio/    Web Audio ile sentezlenen ses ve müzik: durumu OKUR, asla değiştirmez
  ui/       HTML/CSS arayüz
  save/     Kayıt: serileştirme, sürüm dönüştürme, IndexedDB yuvaları, dosyaya aktarma
  i18n/     Metinler (tr.ts). Görünür her metin buradan gelir
  app.ts    Oyun oturumu: sim + render + ui + save bağlantısı (menüler, yerleştirme, otomatik kayıt)
  main.ts   Yalnızca App'i sayfaya bağlar
tools/      Node betikleri: sim-runner, balance/ (koşu, denetimler, HTML rapor), debug/
tests/      Vitest testleri
```

## Kurallar (tests/architecture.test.ts bunların bir kısmını denetler)

1. **`src/sim` ve `src/data` tarayıcıdan bağımsızdır.** Bu klasörler `three`, `document`, `window` veya `render/`, `ui/` kullanamaz. Aynı kod Node'daki denge koşucusunda da çalışır.
2. **Simülasyonda `Math.random()` yok.** Tüm rastgelelik `sim/rng.ts` üzerinden ve `GameState.rng` ile yapılır. Aynı tohum aynı sonucu vermeli.
3. **`GameState` yalnızca düz veridir.** Nesne referansı, sınıf, Map/Set, fonksiyon olmaz. Varlıklar kimlik numarasıyla birbirine bağlanır. Durum `JSON.stringify` ile kayıpsız kaydedilebilmeli.
4. **`GameState` yapısı değişirse** `save/version.ts` içindeki `SAVE_VERSION` artırılır ve `save/serialize.ts` içine bir dönüştürme adımı eklenir. İlk halka açık sürüme (M8) kadar ortada korunacak kayıt olmadığından sürüm 1'de kalır ve dönüştürme yazılmaz.
5. **Zaman tek takvime bağlıdır.** Süreler tick ile ifade edilir; dönüşümler için `sim/calendar.ts` kullanılır (`yearsToTicks`, `dateFromTick`…). 1x hızda 1 ay = 60 sn.
6. **Kaynak korunumu.** Hiçbir tarif yoktan kaynak üretemez; her dönüşümün girdisi ve çıktısı veri dosyasında açıkça tanımlıdır (GDD 7.3).
7. **Denge sayıları kodun içine gömülmez.** `src/data/` altındaki tanımlarda durur.
8. **Görünür metinler `t('anahtar')` ile yazılır.** Yeni metin önce `i18n/tr.ts`'e eklenir.
9. **Mobil öncelikli.** Dokunma hedefleri en az ~36 px. Her özellik tek elle ve birkaç dokunuşla kullanılabilmeli. Performans hedefi: orta segment telefonda 30+ FPS.

## Yol haritası durumu

GDD Bölüm 22'deki aşamalar. **Şu an: M0–M4 tamamlandı (M4 Galaxy S24 Ultra'da dikey ve yatay denendi). M5 (hayatın dokusu) ve M6 (ilerleme) kodlandı ve denge denetimlerinden geçti. Kullanıcı M5 ve M6 tarayıcı denemesini atlayıp doğrudan M7'ye geçti. M7 (grafik ve ses) commit edildi. M8 sürüyor: PWA, öğretici rehber ve kare hızı izleme kodlandı; oyun GitHub Pages'te yayında (https://ysfplvc.github.io/surgun/). Telefonda FPS ölçümü ve kullanıcının denemesi bekleniyor.**

**Yayın:** Depo github.com/ysfplvc/surgun (herkese açık). `main`'e her `git push` `.github/workflows/deploy.yml` ile test + derleme + Pages yayını yapar; yani gönderim = yayın, kullanıcı istemeden push yapılmaz. Commit e-postası depo ayarında GitHub noreply adresidir; kişisel e-posta commit'e girmemeli. `gh` bu makinede `C:Program FilesGitHub CLIgh.exe` (Git Bash PATH'inde olmayabilir).

Harita GameState'te saklanmaz; `sim/map.ts` tohumdan üretir ve önbelleğe alır. Yerleşimden türeyen ızgaralar (doluluk, engel, yol) `sim/placement.ts` içinde `layoutVersion`'a göre önbelleğe alınır: bina kurulunca, bitince, yıkılınca ya da yol değişince `state.layoutVersion` artırılmalı. Yürüme mesafeleri (`sim/systems/logistics.ts`) de aynı sürümle önbelleğe alınır.

M4 arayüzü: telefon ve masaüstü aynı koddan, 900 px kırılımıyla (`styles.css`). Paneller `ui/panel.ts` tabanından türer (aynı anda tek panel; içerik yalnızca `key()` değişince çizilir). Alt çubuk `ui/nav-bar.ts`; tahmin ve uyarılar `sim/forecast.ts` (durumdan türetilir); grafik geçmişi `GameState.history` (`sim/systems/history.ts`, ay başı örnek, son 10 yıl aylık + tüm oyun yıllık).

M3'te eklenen önemli parçalar: `sim/storage.ts` (depo kapasitesi, `store()`), `sim/trees.ts` + `sim/systems/nature.ts` (orman, av, balık), `sim/systems/wear.ts` (alet/giysi), `sim/systems/logistics.ts` (yürüme verimi), `sim/roads.ts` (yol/köprü planı), `sim/siting.ts` (botlar ve başlangıç için akıllı yer seçimi). Önbellekler durumun parçası değildir; sonucu etkileyen her şey durumdan türetilmeli (ör. `Building.nearTrees` durumda tutulur ki kayıttan sonra da aynı sonuç çıksın).

M5'te eklenen önemli parçalar: `data/society.ts` (hastalık, mutluluk, bayram, göç, yangın, keşiş sayıları), `data/trade.ts` (değerler, tüccarlar), `sim/systems/services.ts` (kuyu/şapel/meyhane yarıçapı, şifacı kapasitesi; günlük hizmet kapsamı), `disease.ts`, `happiness.ts` (etken listesi köylü kartında da kullanılır), `events.ts` (bayram ve göç kararları, tüccar, ayrılanlar), `fire.ts`, `sim/trade.ts` (fiyat ve doygunluk). Oyuncu kararları `GameState.decisions`'ta durur; arayüz `ui/decision-dialog.ts` ile sorar ve oyun durur. Takas `ui/trade-panel.ts` (panel kimliği 'trade', kısayol T; tüccar gelince HUD'da ⚖️ çipi çıkar). Komutlar: `resolveDecision`, `tradeWithMerchant`.

M6'da eklenen önemli parçalar: `data/progress.ts` (kademe şartları, bilgi, eğitim, hizmet çarpanları, lord istekleri, iyilik ödülleri, vergi, başarımlar), `data/tech.ts` (13 teknoloji ve özel etkileri), `data/livestock.ts`. `sim/progress.ts` sorgular (`hasTech`, `buildingLock`, `techProblem`, `tierRequirements`); `sim/systems/progress.ts` (bilgi, okul, kademe atlama, lord istekleri, iyilik harcama, başarımlar; aylık `monthlyProgress`); `sim/systems/livestock.ts` (sürü `Building.herd`, bahçe olgunluğu `b.stock`). İlerleme durumu `GameState.progress`'te. Bina kilidi `BuildingDef.tier`/`tech`; ev yükseltme `BuildingDef.upgrade` + `Building.upgrade` (inşaat sisteminde işlenir). Tariflerde `altInput` (ör. terzi kumaş, biracı buğday). Gümüş 'currency' türündedir, depoda yer tutmaz. Arayüz: `ui/progress-panel.ts` (panel kimliği 'progress', kısayol P); lord kararı `decision-dialog`'da iki seçenekle. Komutlar: `unlockTech`, `deliverToLord`, `spendFavor`, `upgradeBuilding`, `setPastureAnimal`.

M7'de eklenen önemli parçalar: `render/kit.ts` (ModelBuilder: parçaları malzemeye göre birleştirir; ortak gölgelendirici yaması `shared.snow`/`shared.wind`/`shared.time` ile kar ve rüzgâr), `render/materials.ts` (palet; `SEASONAL` malzemeleri arazi görünümü boyar), `buildings-view.ts` (42 binanın kodla modeli, iskele, yangın), `terrain-view.ts` (nehir yatağı, tepeler, iki tür ağaç, ot/çiçek, kar), `effects.ts` (duman, kar/yağmur/yaprak; `weatherFor`), `animals-view.ts`, `quality.ts` (düşük/orta/yüksek, `surgun.quality`). Render ve audio Math.random kullanabilir (yalnızca süs; sonuca etkisi yok). `audio/engine.ts` (AudioContext ilk dokunuşta, müzik/efekt/ortam kanalları, `surgun.audio`), `synth.ts` (sesler), `music.ts` (üretken müzik), `game-audio.ts` (ortam döngüleri, kameraya yakın iş sesleri, günlükten olay sesleri, düğme tıkı). Ayarlar penceresi `ui/menus.ts` içinde `SettingsPanel` (ana menü ve oyun menüsünden). Telefonda kaynak çipleri kaydırılmaz, tek sırada simge + değer (`styles.css` sonundaki telefon üst çubuğu bloğu).


M8'de eklenen önemli parçalar: `public/manifest.webmanifest` + `public/icons/` (simge SVG'si ve ondan çizilmiş PNG'ler), `pwa/sw.js` (service worker şablonu; `vite.config.ts` içindeki eklenti sürüm ve dosya listesini doldurur, yer tutucular yalnızca koddaki `'__VERSION__'` ve `= __FILES__;`), `src/pwa.ts` (kayıt; yalnızca üretimde). `ui/tutorial.ts` (rehber adımları durumdan tamamlanır; ilerleme `surgun.tutorial` anahtarında tohuma göre, oyun durumuna girmez; `NavBar.setHint` düğmeyi parlatır). `ui/perf-monitor.ts` (FPS göstergesi `surgun.fps`; kalite seçilmediyse yavaşlıkta `App.lowerQuality`).

Bilinen konular:
- Vadinin ormanı ve av kaynakları ~200 kişiyi zor taşıyor; makul bot bu yüzden 150 nüfusta ev kurmayı ve kapasite 165'i geçince ev yükseltmeyi bırakıyor. Oyuncu daha büyük köy isterse ormancıyı artırmalı ve tüccardan alım yapmalı.
- Bot, nehrin öte yakasına köprü kurmayı bilmiyor; yalnızca köyün yakasını kullanıyor.
- Büyük köyde (65 bina) ~430 çizim çağrısı ve ~410 bin üçgen var; telefonda yavaşsa ilk aday bina parçalarını tek ağa birleştirmek ve ot tutamlarını azaltmak.
- Köylü yürüyüşü ve görünen işi (`render/citizens-view.ts`: rol başına görev zinciri, alet ve yük ağları) görseldir; üretime etkisi `logistics.ts`'deki formülle hesaplanır (tek tek taşıma yok). Ormanda çalışanlar ağaç taçlarının altında kalıp yukarıdan az görünür.
