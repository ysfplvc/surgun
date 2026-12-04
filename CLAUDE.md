# Sürgün — Claude için proje rehberi

Askersiz, ekonomi yönetimi tabanlı, 3D izometrik ortaçağ şehir kurma ve hayatta kalma oyunu. Web ve mobil tarayıcıda çalışır.

- **Kullanıcıyla Türkçe konuş.** Kod içi yorumlar ve oyun metinleri de Türkçe.
- **Tasarımın tek doğru kaynağı:** [docs/GDD.md](docs/GDD.md). Kod ile GDD çelişirse önce GDD güncellenir ya da kullanıcıya sorulur. Yeni bir tasarım kararı alındığında GDD'deki karar günlüğüne (Bölüm 23) işlenir.
- **Referans prototip:** [reference/prototip-gemini.html](reference/prototip-gemini.html). Kod tabanı değil; arayüz stili, veri tabloları ve fikirler için kaynak. Üzerinde değişiklik yapılmaz.

## Komutlar

| Komut | Ne yapar |
|---|---|
| `npm run dev` | Geliştirme sunucusu (http://localhost:5173, aynı ağdaki telefondan da açılır) |
| `npm test` | Birim ve mimari testleri |
| `npm run typecheck` | TypeScript tip kontrolü |
| `npm run sim -- <yıl> <tohum>` | Grafiksiz simülasyon koşucusu (denge testi) |
| `npm run build` | Tip kontrolü + üretim derlemesi (`dist/`) |

Bir işi bitirmeden önce en az `npm run typecheck` ve `npm test` geçmeli.

## Mimari

```
src/
  sim/      Simülasyon çekirdeği: saf TypeScript, deterministik, sabit adımlı
  data/     Veri tanımları: takvim, binalar, kaynaklar, tarifler (denge sayıları burada)
  render/   Three.js görselleştirme: durumu OKUR, asla değiştirmez
  ui/       HTML/CSS arayüz
  save/     Kayıt: serileştirme, sürüm dönüştürme
  i18n/     Metinler (tr.ts). Görünür her metin buradan gelir
  main.ts   Yalnızca katmanları birbirine bağlar
tools/      Node betikleri (sim-runner)
tests/      Vitest testleri
```

## Kurallar (tests/architecture.test.ts bunların bir kısmını denetler)

1. **`src/sim` ve `src/data` tarayıcıdan bağımsızdır.** Bu klasörler `three`, `document`, `window` veya `render/`, `ui/` kullanamaz. Aynı kod Node'daki denge koşucusunda da çalışır.
2. **Simülasyonda `Math.random()` yok.** Tüm rastgelelik `sim/rng.ts` üzerinden ve `GameState.rng` ile yapılır. Aynı tohum aynı sonucu vermeli.
3. **`GameState` yalnızca düz veridir.** Nesne referansı, sınıf, Map/Set, fonksiyon olmaz. Varlıklar kimlik numarasıyla birbirine bağlanır. Durum `JSON.stringify` ile kayıpsız kaydedilebilmeli.
4. **`GameState` yapısı değişirse** `save/version.ts` içindeki `SAVE_VERSION` artırılır ve `save/serialize.ts` içine bir dönüştürme adımı eklenir.
5. **Zaman tek takvime bağlıdır.** Süreler tick ile ifade edilir; dönüşümler için `sim/calendar.ts` kullanılır (`yearsToTicks`, `dateFromTick`…). 1x hızda 1 ay = 60 sn.
6. **Kaynak korunumu.** Hiçbir tarif yoktan kaynak üretemez; her dönüşümün girdisi ve çıktısı veri dosyasında açıkça tanımlıdır (GDD 7.3).
7. **Denge sayıları kodun içine gömülmez.** `src/data/` altındaki tanımlarda durur.
8. **Görünür metinler `t('anahtar')` ile yazılır.** Yeni metin önce `i18n/tr.ts`'e eklenir.
9. **Mobil öncelikli.** Dokunma hedefleri en az ~36 px. Her özellik tek elle ve birkaç dokunuşla kullanılabilmeli. Performans hedefi: orta segment telefonda 30+ FPS.

## Yol haritası durumu

GDD Bölüm 22'deki aşamalar. **Şu an: M0 (kurulum) tamamlandı → sırada M1 (simülasyon çekirdeği).**
