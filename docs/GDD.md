# SÜRGÜN — Oyun Tasarım Belgesi (GDD)

> **Sürüm:** 0.2 (taslak) · **Tarih:** 2026-12-04 · *0.2: Açık sorular karara bağlandı (Bölüm 23).*
> Bu canlı bir belgedir. Kararlar değiştikçe güncellenir. Kod ile belge çelişirse belge esas alınır ya da önce belge güncellenir.
>
> **Etiketler:**
> - ✅ **Karar**: Netleşti.
> - 💡 **Öneri**: Varsayılan; itiraz edilmezse uygulanır.
> - ❓ **Açık**: Kullanıcı kararı bekliyor.
>
> **Sayılar hakkında:** Belgedeki tüm sayılar **başlangıç değerleridir**. Kesin değerler denge testleriyle (Bölüm 17) belirlenir.

---

## 1. Vizyon

**Tek cümle:** Sürgün edilmiş bir avuç aile, ıssız bir vadide sıfırdan bir köy kurar. Oyuncu onları nesiller boyunca açlığa, soğuğa ve hastalığa karşı hayatta tutar ve bir kasabaya dönüştürür.

- ✅ **Tür:** Askersiz, ekonomi yönetimi tabanlı şehir kurma ve hayatta kalma.
- ✅ **İlham kaynakları:**
  - *Banished*: Hayatta kalma ve nüfus dinamiği.
  - *Foundation*: Organik büyüme, köylülerin canlılığı.
  - *Manor Lords*: Ortaçağ atmosferi, tarla verimi.
- ✅ **Tema:** Klasik Avrupa ortaçağı. Hikâye kancası "sürgün": Geri dönüş yok, düşman savaş değil, doğa ve kıtlık.
- ✅ **Platform:** Web tarayıcısı (masaüstü ve mobil). Telefona uygulama gibi yüklenebilir (PWA).
- ✅ **Oturum yapısı:** Saatlerce süren tek bir şehir, kayıt dosyasıyla devam edilir.

### 1.1 Tasarım sütunları
Her yeni özellik bu dört sütundan en az birine hizmet etmeli.

1. **Her kriz önceden görülebilir.** Kıtlık sürpriz bir ceza değil, planlama sınavıdır. Oyuncu tehlikeyi en az bir mevsim önce görebilmeli.
2. **Bolluk kalıcı değildir.** Yiyecek bozulur, alet aşınır, orman tükenir. Fazlalık daima bir yere akar.
3. **İnsanlar sayı değil, kişidir.** Her köylünün adı, yaşı, ailesi, sağlığı ve hikâyesi var. Ölümler hissedilir.
4. **Mobilde rahat oynanır.** Her işlem parmakla, tek elle ve birkaç dokunuşla yapılabilir.

---

## 2. Oyun döngüsü

**Saniyeler / dakikalar:**
1. Ekonomiyi gözlemle (uyarılar, tahminler).
2. Bina yerleştir, iş gücünü yeniden dağıt.
3. Köylülerin işlerini izle.

**Mevsim:**
- **İlkbahar:** Ekim yarışı.
- **Yaz:** İnşaat ve hazırlık.
- **Sonbahar:** Hasat yarışı, kış stoğu.
- **Kış:** Hayatta kalma, planlama.

**Yıllar / nesiller:**
- Evler, evlilikler, doğumlar.
- Yeni teknolojiler.
- Köyün kademe atlaması (Bölüm 14).
- Kurucuların ölümü ve torunların devralması.

**Oturum hedefi:** 3 saatlik oyun yaklaşık 15 oyun yılı eder, yani kabaca bir nesil. 20–40 saatlik bir kayıtta köy kasabaya dönüşür.

---

## 3. Zaman ve takvim

- 💡 **1 yıl = 12 ay, 1 ay = 30 gün.**
- 💡 **1x hızda 1 ay = 60 sn**, yani **1 yıl ≈ 12 dakika**. 1 gün = 2 saniye.
- 💡 **Hız seçenekleri:** ⏸ / 1x / 2x / 4x. Masaüstünde 8x de olabilir (performans izin verirse).
- ✅ **Tutarlılık kuralı:** Yaşlanma, gebelik, bozulma ve aşınma **aynı oyun takvimine** bağlıdır. (Prototipte insanlar takvimden 7,5 kat hızlı yaşlanıyordu.)
- 💡 **Mevsimler:**

| Mevsim | Aylar | Soğuk katsayısı | Özellik |
|---|---|---|---|
| İlkbahar | Mart–Mayıs | 0,2 (Mart) → 0 | Ekim penceresi: Mart–Nisan |
| Yaz | Haziran–Ağustos | 0 | Büyüme, toplayıcılık zirvesi |
| Sonbahar | Eylül–Kasım | 0 → 0,5 | Hasat penceresi: Eylül–Ekim |
| Kış | Aralık–Şubat | 1,0 | Yakacak tüketimi, hastalık riski artar |

- 💡 **Hava durumu:** Her yıl rastgele bir "yıl karakteri" seçilir: normal, kurak, yağışlı, sert kış. Yaz sonunda bir **tahmin** yayınlanır ("Yaşlılar bu kışın sert geçeceğini söylüyor"). Bu, Sütun 1'e hizmet eder.

---

## 4. Harita ve arazi

- 💡 **Boyut:** 128×128 karo, 1 karo ≈ 2 m. Mobil performans testine göre 96 veya 160 olabilir.
- 💡 **Prosedürel üretim, tohumlu:** Aynı tohum aynı haritayı verir. Kayıt ve test için gerekli.
- 💡 **Arazi katmanları:**
  - Yükseklik
  - Su (nehir, göl)
  - Toprak verimi (0–100)
  - Orman yoğunluğu
  - Taş ve demir yatakları
  - Yabani yiyecek (meyve, mantar)
  - Av hayvanı yoğunluğu
- 💡 **Binalar çok karolu ve döndürülebilir.** Örneğin ev 2×2, pazar 4×4.
- 💡 **Tarlalar ve otlaklar oyuncunun çizdiği alanlardır** (örneğin 4×4 ile 12×12 arası). Verim, alan ve toprak veriminden hesaplanır.
- 💡 **Yollar:** Toprak yol yürüme hızını +%30, taş yol +%60 artırır. Lojistiğin temel aracı yollardır.
- 💡 **Yenilenebilir kaynaklar:**
  - **Orman:** Kesilen ağaç ormancı dikmezse çok yavaş geri gelir. Fidanın olgunlaşması 4–6 yıl sürer.
  - **Av hayvanı:** Nüfus fazla avlanırsa azalır.
  - **Balık:** Stok aşırı avda düşer ve yavaşça toparlanır.
  - **Toprak verimi:** Aynı ürün her yıl ekilirse düşer. Nadas veya ürün değişimi (münavebe) toparlar.
  - **Maden:** Yatak sonludur ama büyüktür.

---

## 5. Nüfus ve yaşam döngüsü

Her köylü ayrı bir varlık olarak simüle edilir. Mobil hedef 500 köylü, masaüstünde daha fazlası.

### 5.1 Köylü özellikleri
- Ad, soyad, cinsiyet, doğum tarihi
- Aile ve ev
- Meslek ve beceri: Eğitimli mi? Deneyim kazanır mı?
- Sağlık (0–100), tokluk (0–100), sıcaklık durumu, mutluluk (0–100)
- Aleti var mı (dayanıklılığı), giysisi var mı (dayanıklılığı)
- Hastalık durumu
- Kısa yaşam günlüğü: Doğdu, evlendi, çocuğu oldu, hastalandı…

### 5.2 Yaş evreleri

| Evre | Yaş | Tüketim (yetişkin = 1,0) | İş |
|---|---|---|---|
| Bebek | 0–4 | 0,4 | Yok |
| Çocuk | 5–11 | 0,6 | Okul varsa öğrenci, yoksa küçük ev işleri |
| Çırak | 12–15 | 0,8 | Yarım verimle çalışır veya okula devam eder |
| Yetişkin | 16–54 | 1,0 | Tam verim |
| Yaşlı | 55+ | 0,8 | Verim yıl başına %3 düşer. İsterse emekli olur ve aile içinde çocuk bakımına katkı sağlar. |

### 5.3 Evlilik
- 💡 **Koşullar:**
  - İki taraf da en az 18 yaşında ve bekâr.
  - Yaş farkı en fazla 12.
  - Kardeş veya birinci derece kuzen değiller (soy ağacından kontrol edilir).
  - **Boş bir ev var.** Banished'ın nüfus freni: Doğum oranını oyuncu dolaylı olarak ev inşa ederek yönetir.
- Evlenen çift baba evinden ayrılıp yeni eve taşınır ve yeni bir hane kurar.
- ✅ **Daha iyi eve taşınma (M1):** Çadırda ya da dolu bir evde yaşayan aile, daha geniş bir boş ev bulunca oraya taşınır. Boşalan konut yeni evliler için kullanılabilir.
- 💡 **Dul kalanlar** bir yıllık yas süresinden sonra yeniden evlenebilir.
- 💡 **Köyde uygun eş yoksa evlilik durur.** Bu, göçmen kabulüne (Bölüm 5.6) bir sebep verir.

### 5.4 Doğum
- 💡 Kadın 18–44 yaş arasında ve evli olmalı.
- ✅ **Yıllık gebe kalma ihtimali** temel olarak %60 (M1 denge testiyle; %35 nüfusu eritiyordu). Ortalama doğum aralığı ~2,5–3 yıl olur. Çarpanlar:
  - Yaş: 35'ten sonra azalır, 42'den sonra çok düşer.
  - Hane doluluğu: Ev kapasitesine yaklaştıkça hızla düşer.
  - Hanenin tokluğu: Aç hane çocuk yapmaz.
  - Sağlık ve mutluluk.
- **Gebelik 9 ay sürer.** Gebeliğin son 2 ayında anne yarım verimle çalışır.
- **İki doğum arası en az 18 ay**, gebelik dahil (yani doğumdan sonra 9 ay emzirme, sonra yeniden gebelik mümkün).
- 💡 **Doğumda ölüm riski:** Anne için %1–3, bebek için %3–8. Şifacı ve ebe (ileri teknoloji) riski düşürür.
- 💡 **Ev kapasitesi:** Ahşap ev 6 kişi, taş ev 8 kişi. Kapasite aşılırsa mutluluk ve sağlık cezası uygulanır.

### 5.5 Ölüm
💡 Her ay, her köylü için bir **ölüm riski** hesaplanır:

`aylık risk = taban risk (yaşa göre, Gompertz eğrisi) × sağlık çarpanı + hastalık riski + açlık riski + soğuk riski + kaza riski`

- **Taban risk (yıllık):**

| Yaş | Yıllık ölüm ihtimali |
|---|---|
| 0–4 | ~%3 (bebek ve çocuk ölümü yüksek) |
| 5–14 | ~%0,5 |
| 30 | ~%0,4 |
| 40 | ~%0,8 |
| 50 | ~%1,9 |
| 60 | ~%4,5 |
| 70 | ~%11 |
| 80 | ~%27 |

*(M1'de güncellendi: ilk tablo 16 yaşını görenlere ortalama 54 yıl ömür veriyordu; bu tablo ideal koşullarda ~61 verir.)*

- 💡 **Hedef yaşam süresi:** 16 yaşını gören bir köylü iyi koşullarda ortalama 60–65 yaşına kadar yaşar. Doğumdaki ortalama ömür, çocuk ölümleri yüzünden 40–50 olur. Bu tarihe uygundur ama oyunu fazla acımasız yapmaz.
- **Ölüm sebepleri:** Yaşlılık, hastalık, açlık, soğuk, doğum, iş kazası (madenci, oduncu ve inşaatçı için daha yüksek).
- **Açlık bireyseldir.** Köylü yiyecek bulamadığı her gün tokluk kaybeder. Tokluk sıfıra yakınken sağlık düşer, birkaç hafta sonra ölüm gelir. Ölmeden önce mutlaka uyarı çıkar.
- **Mezarlık:** Ölüleri gömmek gerekir. Mezarlık yoksa ya da doluysa yakınların mutluluğu uzun süre düşük kalır.

### 5.6 Göç (sürgün teması)
- 💡 **Yeni sürgünler gelir:** Köy itibarı (mutluluk, nüfus, boş ev sayısı) yeterliyse arada bir yeni bir sürgün kafilesi gelir (3–10 kişi). Oyuncu kabul eder veya reddeder.
  - Kabulün getirisi: Yeni iş gücü, evlilik havuzunun genişlemesi.
  - Kabulün riski: Hastalık getirebilirler. Yiyecek ve ev yükü artar.
- 💡 **Köyden ayrılma:** Mutluluk uzun süre çok düşükse genç bekârlar köyü terk edebilir.

---

## 6. İş gücü ve meslekler

- 💡 **Atama modeli Banished tarzıdır:** Oyuncu her bina için işçi sayısı belirler. Kimin gideceğini oyun seçer: en yakın evde oturan, eğitimli olan önce. Mobil için en kolay model bu.
- 💡 **Genel işler:** Atanmamış yetişkinler taşıma, inşaat ve hasat yardımı yapar. Bu yüzden "boşta" köylü israf değildir.
- 💡 **Deneyim:** Aynı meslekte yıllarca çalışan köylü %20'ye kadar verim kazanır. Meslek değiştirmek bu birikimi kaybettirir. Sık işçi kaydırmanın gizli bir maliyeti olur.
- ✅ **Eğitim (M6):** Okuldan mezun olanlar +%20 verimlidir. 6–12 yaş arası, evi okul yarıçapında olan çocuk okula gider (öğretmen başına 15 öğrenci); 600 okul gününde mezun olur. Bazı meslekler eğitim ister: öğretmen, şifacı, rahip/bilge.
- **Çalışma döngüsü:** İş, yemek (eve veya pazara gider), dinlenme ve kışın ısınma. Yürüme mesafesi doğrudan verimi etkiler; şehir planlamasının anlamı burada.

**Meslek listesi (ilk sürüm):**
- Çiftçi, çoban, toplayıcı, avcı, balıkçı
- Ormancı, oduncu (yakacak kesen), taşçı, madenci
- Değirmenci, fırıncı, kasap/tütsücü, bira ustası
- Marangoz, demirci, dökümcü, dabbağ (deri işleyici), dokumacı, terzi
- Pazarcı, taşıyıcı
- İnşaatçı, öğretmen, şifacı, rahip, bilge

---

## 7. Kaynaklar ve ekonomi

### 7.1 Kaynak listesi

| Grup | Kaynaklar |
|---|---|
| Ham gıda | Buğday, arpa, sebze (lahana, şalgam), meyve, mantar, yabani et, balık, süt, yumurta, bal |
| İşlenmiş gıda | Un, ekmek, tütsülenmiş et/balık, peynir, bira |
| Yapı malzemesi | Kütük, kereste, taş, kil, tuğla |
| Yakacak | Yakacak odun, kömür (ileride) |
| Metal | Demir cevheri, demir külçe |
| Tekstil | Post, deri, yün, keten, kumaş |
| Eşya | Alet, giysi, şifalı bitki, mum (ileride) |

### 7.2 Örnek üretim zincirleri
- Buğday → (değirmen) un → (fırın + yakacak) ekmek
- Arpa → (bira evi) bira (mutluluk)
- Kütük → (oduncu) yakacak odun
- Kütük → (bıçkıhane) kereste
- Av / çiftlik hayvanı → et + post → (dabbağ) deri → (terzi) giysi
- Koyun → yün → (dokumacı) kumaş → (terzi) giysi
- Demir cevheri → (izabe ocağı + yakacak) külçe → (demirci + kütük) alet
- Kil → (fırın + yakacak) tuğla

- ✅ **M6 malları:** arpa (ara ürün; bira ve hayvan yemi), yün, kumaş, kereste, kil, tuğla, süt, yumurta, peynir, tütsülenmiş et, gümüş (para; depoda yer tutmaz). Keten, mantar, bal, un ve kömür henüz yok.
- ✅ **M6 tarifleri (günlük, işçi başına):** kil kazıcı 1,2 kil; tuğlacı 1 kil + 0,25 yakacak → 1 tuğla; bıçkıcı 1,2 kütük → 1,2 kereste; dokumacı 0,4 yün → 0,4 kumaş; tütsücü 3 et (ya da balık) + 0,3 yakacak → 3 tütsülenmiş; peynirci 4 süt → 4 peynir; biracı 5 arpa (ya da buğday) + 0,3 yakacak → 5 bira; terzi deri yerine 0,25 kumaş da kullanabilir; bahçıvan mevsimine göre ~3 meyve (bahçe 3 yılda olgunlaşır).

### 7.3 Kaynak korunumu kuralı
✅ **Hiçbir tarif yoktan kaynak üretemez.** Her dönüşümde girdi ve çıktı açıkça tanımlıdır. Tarifler tek bir veri dosyasında tutulur ve otomatik testle doğrulanır.
- ✅ Örnek (M3): fırıncı günde 8 un + 0,5 yakacak → 8 ekmek. Birim sayısı artmaz; değer doyuruculuktan gelir (1 ekmek = 1,4 öğün). Ekmek tahıldan çabuk bozulur (%8/ay), bu yüzden ihtiyaç kadar pişirilir.
- Prototipteki "un ekmeğe 2,2 kat dönüşür" kaçağı bu kuralla engellenir.

### 7.4 Depolama
- 💡 **Envanter modeli: Banished tarzı "küresel ama yerleşik".**
  - Kaynaklar fiziksel depolarda (stok alanı, ambar, depo) durur ve kapasite sınırlıdır.
  - Herkes her depodaki malı kullanabilir, ama **yürüme mesafesi** gerçektir. Uzak depo, zaman kaybı demektir.
  - ✅ Bu model seçildi: Hem gerçekçi hem yönetilebilir. Her malın tek tek taşındığı tam lojistik yapılmayacak.
- **Depo türleri:**
  - **Açık stok alanı:** Ucuz. Yiyecek burada hızlı bozulur.
  - **Ambar:** Yiyecek için; bozulmayı yarıya indirir.
  - **Depo:** Eşya ve malzeme için.
  - **Kiler:** İleride; tütsülenmiş ve tuzlanmış gıdayı uzun korur.
- ✅ **M3 kapasiteleri:** köy meydanı 1000 (genel), stok alanı 800 (genel, 4×4, ucuz), ambar 1500 (yalnızca gıda, bozulma yarıya iner), depo 1500 (yalnızca mal). Depo dolunca üretim durur, var olan stok silinmez. Avcının postu gibi yan ürünler sığmazsa atılır ama işi durdurmaz.

### 7.5 Bozulma
💡 Aylık bozulma oranları (bolluğun ana dengeleyicisi):

| Gıda | Açıkta | Ambarda |
|---|---|---|
| Meyve, mantar | %12 | %6 |
| Taze et, balık, süt | %10 | %5 |
| Ekmek | %8 | %4 |
| Sebze | %5 | %2,5 |
| Peynir, tütsülenmiş et | %2 | %1 |
| Tahıl, un | %1 | %0,5 |

Doğal sonuç:
- Kışa taze meyveyle girilmez. Tahıl ve işlenmiş gıda stratejik değer kazanır.
- Aşırı stok kendiliğinden erir; sınırsız birikim olmaz.

### 7.6 Aşınma
- ✅ **Alet:** Her işçinin kendi aleti olur; 900 çalışma günü dayanır (~2,5 yıl). Biten alet stoktan yenilenir. Aletsiz işçi **%50 verimle** çalışır.
- ✅ **Giysi:** Herkesin giysisi 720 gün dayanır (çocuklar %30 yavaş eskitir). Giysisiz köylü kışın ısınan evde de üşür (soğuk hasarının %30'u); evi soğuksa ya da evsizse hasar +%50 artar.
- ✅ **Başlangıç:** Sürgünler eskimiş alet ve giysilerle gelir (kalan ömür rastgele). Stok: Kolay 12/12, Normal 6/6, Zor 2 alet / 0 giysi.
- ✅ **Binalar bakım istemez** (şimdilik). Denge testlerinde malzeme bolluğu görülürse ayarlardan açılabilen bir seçenek olarak eklenebilir.

---

## 8. Gıda ve beslenme

- 💡 **Tüketim:** Yetişkin ayda **10 gıda birimi** (yılda 120). Çocuk ve yaşlılar Bölüm 5.2'deki çarpanla.
- Köylü acıkınca evine gider. Evde yoksa en yakın pazara ya da ambara gidip hanesine erzak alır. Her hanenin kendi küçük kileri vardır.
- 💡 **Çeşitlilik:** Gıda 4 gruba ayrılır: tahıl/ekmek, sebze/meyve, et/balık, süt/yumurta. Bir hanenin son 3 ayda yediği grup sayısı:
  - 1 grup: Sağlık yavaşça düşer.
  - 2 grup: Nötr.
  - 3 grup: Sağlık ve mutluluk artar.
  - 4 grup: Daha fazla artar.
- 💡 **Verimlilik hedefi:** Normal bir yılda bir çiftçi kendisi dahil yaklaşık **4 kişiyi** besler. Sağlıklı bir köyde gıda üretimi iş gücünün **%35–45'ini** gerektirir. Bu, temel denge hedefidir.
- 💡 **Tarla verimi:**
  - Formül: alan × toprak verimi × hava katsayısı × ürün katsayısı × iş gücü yeterliliği.
  - Ekim veya hasat penceresi kaçarsa kayıp olur. Prototipteki mekanik korunur ama kısmi verimle: hasat yarıda kalırsa yarısı alınır, kalan çürür.
- 💡 **Ürünler:**
  - **Buğday:** Yüksek değer, bozulmaz, ekmeğe dönüşür.
  - **Arpa:** Bira ve hayvan yemi.
  - **Sebze:** Hızlı yetişir ama bozulur.
  - **Keten:** Gıda değil; kumaşa dönüşür.
- ✅ **M6:** Süt/yumurta grubu eklendi (süt, yumurta, peynir). 4 grubun hepsini yiyen hanenin sağlık kazancı 1,5 kat, mutluluk +10. Arpa köy kademesinde açılır (karo başına 15).
- ✅ **Hayvancılık (M6):** Otlak (6×6, 2 çoban) koyun, inek ya da tavuk besler. Sürü otlakta tutulur: kapasite koyun 12 / inek 6 / tavuk 30; Mart–Ağustos arası ürer (aylık %6 / %4 / %10), kapasiteyi aşan hayvan kesilir (koyun 12 et + 1 post, inek 30 et + 2 post, tavuk 2 et). Günlük ürün: koyun 0,025 yün, inek 0,3 süt, tavuk 0,05 yumurta; çoban başına bakılan hayvan 8 / 4 / 20 (az çobanda verim düşer). Kışın hayvan başına aylık yem (önce arpa, sonra buğday): 0,08 / 0,25 / 0,015; yem yetmezse aç kalan payın %20'si ölür. Kurtlar ayda %3 olasılıkla sürünün %30'unu alır.

---

## 9. Isınma ve giyim

- ✅ **Yakacak tüketimi:** Her ev ayda soğuk katsayısı × 12 yakacak harcar (ahşap ev; yılda ~47). Çadır %30 fazla, taş ev %50 daha az harcar. Sonbahar sonu ve ilkbahar başında da az miktarda tüketim olur.
- ✅ **Kütük yakma (M1):** Yakacak bitince köylüler kütüğü doğrudan yakar: 1 kütük = 1 yakacak. Kesme yerinde 1 kütükten 3 yakacak çıktığı için bu israftır, ama ilk kışı donmadan geçirmeyi mümkün kılar.
- Yakacağı olmayan evde oturanlar üşür. Üşüyen köylünün sağlığı her gün düşer; giysi düşüşü yavaşlatır, giysisizlik hızlandırır.
- Çalışan köylü dışarıda üşür ve kısa aralarla eve ısınmaya gider. Böylece kışın verim doğal olarak düşer.
- 💡 **Sert kış** yakacak ihtiyacını ×1,5 yapar ve yaz sonunda önceden duyurulur.

---

## 10. Sağlık ve hastalık

- **Sağlık kişiseldir** (0–100). Düşük sağlık ölüm riskini, verimi ve doğurganlığı etkiler.
- 💡 **Hastalık türleri:**
  - **Kış öksürüğü:** Sık görülür, hafiftir. Yaşlı ve bebek için tehlikeli.
  - **İshal (dizanteri):** Kuyu yoksa ve nüfus yoğunsa çıkar.
  - **Salgın / veba:** Nadir ve ağırdır. Tüccarlar veya göçmenlerle gelir, bulaşıcıdır.
- **Önlemler:**
  - **Kuyu:** İshal riskini azaltır.
  - **Şifacı + şifalı bitki:** İyileşmeyi hızlandırır, ölüm riskini düşürür.
  - **Temizlik / hamam:** İleri teknoloji.
  - **Karantina:** Göçmenleri reddetmek ya da tüccar karakolunu geçici kapatmak.
- Bulaşıcı hastalık aynı ev içinde ve kalabalık iş yerlerinde yayılır.
- ✅ **M5 uygulaması:** Öksürük soğuk aylarda kişi başına (ayın soğukluğuyla), ishal 25+ nüfusta hane başına (kalabalıkla artar, kuyu yarıçapında %85 azalır) kendiliğinden çıkar. Salgın yalnızca tüccar ve göçmenle gelir; köy içinde de yayılır, hastayı yatağa düşürür. Şifacı günde 8 hastaya bakar, hasta başı günde 0,1 şifalı ot harcar; bakılan hasta %35 hasar alır ve 1,6 kat hızlı iyileşir. İyileşen bağışıklık kazanır (öksürük 1, ishal 2, salgın 30 yıl). Şifalı ot toplayıcılardan (az), keşişten ve aktardan gelir.

---

## 11. Mutluluk

💡 Kişisel mutluluk (0–100) şunlardan oluşur:

| Etken | Etki |
|---|---|
| Gıda çeşitliliği | − / + |
| Ev kalitesi ve kalabalığı | − / + |
| Sıcaklık (kış) | − |
| Sağlık | − / + |
| Yakının ölümü | Büyük − (1 yıl boyunca azalarak) |
| Mezarlık varlığı | Yas cezasını azaltır |
| Şapel / kilise | + (dini ihtiyaç, Bölüm 11.1) |
| Meyhane + bira | + |
| Pazar erişimi | + |
| Bayram / festival (yıllık olay) | Geçici + |
| Aşırı çalışma, uzun yürüme | − |

### 11.1 Din
✅ Orta derinlikte:
- **Şapel → kilise:** Mutluluk verir. Çalışması için bir **rahip** gerekir.
- **Rahip** evlilik törenlerini ve cenazeleri yönetir. Rahip yoksa evlilikler yine olur ama mutluluk bonusu olmaz; cenazesiz ölümde yas uzar.
- **Bayramlar:** Yılda 1–2 kez (örneğin hasat bayramı, kış ortası bayramı). Oyuncu kutlamaya karar verirse belirli miktarda yiyecek (ve bira) harcanır, bütün köyün morali bir süre yükselir. Kutlanmazsa küçük bir moral cezası olur. Bu aynı zamanda bolluk için bir harcama kanalıdır (Sütun 2).
- Derin din sistemi (bağış, ondalık vergi, manastır ekonomisi) yapılmayacak.

**Mutluluğun etkileri:**
- Verim: ±%15
- Doğurganlık
- Köyden ayrılma riski
- Göçmen çekme (itibar)

✅ **M5 uygulaması:** Mutluluk 55 tabandan etkenlerin toplamıyla bir hedefe günde en çok 1,5 puan yaklaşır. Etkenler köylü kartında listelenir. Şapel (rahipli) ve meyhane (birası olan) yarıçaplarındaki evlere hizmet eder; meyhane kişi başı günde 0,03 bira harcar. 40+ nüfusta şapelsiz yetişkinler eksiklik hisseder. Yas ve sevinç bir "anı" olarak tutulur ve söner; mezarlık yası iki kat hızlı söndürür, rahip cenazede yası %30 hafifletir, rahipli düğün çifti sevindirir. Doğurganlık çarpanı 0,6 + 0,5 × mutluluk/100. Ortalaması 20'nin altındaki haneler ayda %8 olasılıkla köyü terk eder.

---

## 12. Binalar

### 12.0 Başlangıç ve zorluk seviyeleri
✅ Oyuncu yeni oyunda zorluk seçer:

| Zorluk | Başlangıç |
|---|---|
| **Kolay** | 4 hazır ahşap ev, stok alanı, bol erzak (yaklaşık 1,5 yıllık), alet ve giysi |
| **Normal** | Çadırlar, stok alanı, yaklaşık 1 yıllık erzak, temel aletler |
| **Zor** | Yalnızca bir el arabası dolusu erzak ve alet; çadırlar bile kurulmalı |

💡 Zorluk ayrıca lord isteklerinin sertliğini ve kriz sıklığını da etkiler.

### 12.1 Kademe 0 — Sürgün kampı (başlangıç)
- Kamp ateşi / köy meydanı
- Çadır (geçici ev: soğuk, kalabalık)
- Açık stok alanı
- Toplayıcı kulübesi, avcı kulübesi, oduncu kulübesi
- Ahşap ev, tarla, inşaatçı barakası (inşaat hızını artırır)

✅ **M6 uygulaması (tasarımdan sapmalar):** Ambar, depo, ormancı, taş ocağı, balıkçı iskelesi, kuyu ve mezarlık kampta (kademe 0) açıktır; maden, izabe ocağı, bira evi, meyhane ve ticaret karakolu köy kademesinde (1) açılır; dokumacı köy kademesinde dokumacılık teknolojisiyle gelir. Taş yol henüz yok. Bina tanımında `tier` ve `tech` alanları (src/data/buildings.ts) geçerlidir.

### 12.2 Kademe 1 — Köy
- Ambar, depo, pazar
- Ormancı kulübesi, taş ocağı
- Balıkçı iskelesi, otlak (inek, koyun, tavuk)
- Kuyu, şifacı kulübesi, mezarlık
- Değirmen, fırın
- Dabbağ, terzi, demirci
- Şapel, okul

### 12.3 Kademe 2 — Kasaba
- Taş ev, bıçkıhane, tuğla fırını
- Maden, izabe ocağı, dokumacı
- Bira evi, meyhane, tütsühane, peynirhane
- Tüccar karakolu
- Kilise, manastır (bilgi üretimi)
- Taş yol, hamam

### 12.4 Bina özellikleri
Her binanın veri tanımı şunları içerir:
- Maliyet, inşaat işi, boyut
- İşçi sınırı ve tarifler
- Gereken teknoloji
- Konum şartları: su kenarı, dağ yamacı, orman içi gibi.

---

## 13. Lojistik ve köylü yapay zekâsı

- **Görev sistemi:** Bina ve işler görev üretir (taşı, inşa et, hasat et, üret). Köylüler bunları mesafeye ve önceliğe göre alır.
- **Öncelik sırası:**
  1. Hayatta kalma: yemek, ısınma, hastalıkta dinlenme.
  2. Atanmış iş.
  3. Genel işler: inşaat, taşıma.
  4. Boş zaman: pazar, meyhane, şapel.
- **Yol bulma:** Karo ızgarasında A*, yolları tercih eder. Sık kullanılan rotalar önbelleğe alınır.
- ✅ **Yürüme verimi (M3):** Köylünün günü 600 karo yürüyüşe yeter. Evden işe gidip gelme ve ürünü en yakın depoya taşıma bu süreden düşülür: verim = 1 − (2·ev→iş + 2·sefer·iş→depo) / 600, en az %30. Ulaşılamayan iş yerinde (köprüsüz nehrin öte yakası) çalışılamaz. Şantiyeye malzeme en yakın depodan taşınır.
- ✅ **Yollar ve köprüler (M3):** Toprak yol ücretsiz ve anında açılır, yürüyüşü %30 hızlandırır; üstüne bina kurulamaz. Su üstündeki yol köprüdür: karo başına 6 kütük + 2 taş, en fazla 8 karo, karada bitmeli. Yol kaldırılınca köprü malzemesi geri gelir.
- **Optimizasyon:** Ekranda görünmeyen köylülerin animasyonu durur ama simülasyonu sürer.

---

## 14. İlerleme

- 💡 **Köy kademeleri:** Sürgün kampı → Köy → Kasaba. Kademe atlama şartları nüfus, belirli binalar ve ortalama mutluluktur. Her kademe yeni binalar, yeni ev seviyeleri ve yeni olaylar açar.
- 💡 **Bilgi ve teknoloji:**
  - Bilgi puanı şapel/manastır, okul ve bilge tarafından üretilir. Teknolojiler bu puanla açılır.
  - Prototipteki "Bilgelik Ocağı" fikri burada yaşar.
  - Örnek teknolojiler: Değirmencilik, taş ustalığı, münavebe (toprak verimi), demir işçiliği, ebelik (doğum riski), tütsüleme (bozulma), dokumacılık.
- 💡 **Ev yükseltme (Foundation/Anno tarzı):** Ev, hanenin ihtiyaçları karşılanınca bir üst seviyeye geçebilir. Daha iyi ev daha az yakacak ister, daha mutlu eder ama yükseltme maliyeti vardır.
- ✅ **Uzun vadeli hedef:** Serbest oyun + başarımlar temeldir. Üstüne lord istekleri gelir (Bölüm 14.1). Senaryolar ilk sürümde yok.
- ✅ **M6 uygulaması — kademeler:** Kademe şartları her ay denetlenir, sağlanınca kendiliğinden atlanır. Köy: 15 nüfus, 5 ev, ortalama mutluluk 45, bir tarla. Kasaba: 90 nüfus, 15 ev, mutluluk 55, şapel ya da kilise, okul, pazar, ambar, ticaret karakolu ve lorddan alınan kasaba hakları. Kilitli bina yapı menüsünde gerekçesiyle görünür.
- ✅ **M6 uygulaması — bilgi:** Günlük bilgi işçi emeği başına şapel 0,02, kilise 0,04, okul 0,05, manastır (bilge) 0,15; Bilgi teknolojisi ×1,3. 13 teknoloji (maliyet / kademe): münavebe 25/1, değirmencilik 20/1 (değirmenci, fırıncı ×1,3), taş ustalığı 40/1 (taşçı ×1,3), demir işçiliği 40/1 (izabe, demirci ×1,25; alet 1,5 kat dayanır), ebelik 35/1 (doğum ölümü ×0,5, bebek ölümü ×0,75), şifalı otlar 25/1 (ot ×2, şifacı kapasitesi ×1,5), dokumacılık 30/1, hayvancılık 30/1 (üreme ×1,5, kurt ×0,5), tütsüleme 35/1, tuğlacılık 50/2, peynircilik 40/2 (hayvancılık ister), mimarlık 60/2 (taş ustalığı ister; inşaat ×1,3), bilgi 60/2. Münavebe: aynı ürün yorgunluğu yarıya iner, nöbet ve nadas kazancı iki katına çıkar.
- ✅ **M6 uygulaması — ev yükseltme:** Ahşap ev, kasaba kademesinde ve taş ustalığıyla taş eve yükseltilebilir (18 taş + 10 tuğla + 8 kereste, yeni inşaatın %60'ı kadar iş). Taş ev 6 kişilik, ısı ihtiyacı yarı, mutluluk +6. Aile yükseltme sırasında evde kalır.
- ✅ **M6 uygulaması — hizmetler:** İnşaatçı barakası (kampta açık, 3 inşaatçı; emeği ×1,5 inşaata gider). Pazar (yarıçap 24): kapsadığı hanelerde işçiler %5 verimli, mutluluk +5. Okul (yarıçap 30, 2 öğretmen). Kilise (yarıçap 40; şapel sayılır, mutluluk +4). Manastır (4 bilge). Hamam (yarıçap 24, günde 0,6 yakacak; öksürük ve ishal olasılığı ×0,6, mutluluk +5).
- ✅ **M6 uygulaması — başarımlar:** 17 başarım (ilk kış; 50, 100, 200 nüfus; köy ve kasaba olmak; ilk ve tüm teknolojiler; 5 ve 15 lord isteği; 10 taş ev; dört gıda grubu; 10 eğitimli; 50 hayvan; 10 bayram; 20 takas; yüzüncü yıl) her ay denetlenir; İlerleme panelinde (🏰, kısayol P) listelenir.

### 14.1 Lord istekleri
Sürgün edilen aileler, vadinin bağlı olduğu bir lordun topraklarına yerleşmiştir. Lord askeri değil, ekonomik bir güçtür.
- 💡 **İlk yıllar (sürgün kampı):** Lord hiçbir şey istemez. "Önce ayakta kalın."
- 💡 **Köy kademesinden itibaren:** Lord her ilkbaharda bir **istek** bildirir; teslim tarihi sonbahar sonudur.
  - Örnekler: "120 buğday", "30 alet", "Köyde bir şapel inşa edin", "Kasabama 2 eğitimli işçi gönderin".
  - İstekler köyün mevcut üretim kapasitesine göre ölçeklenir. Hiçbir zaman köyü açlığa itecek kadar büyük olmaz (denge testinde doğrulanır).
  - Oyuncu her yıl iki seçenekten birini seçer; böylece köyün güçlü yanlarına göre oynayabilir.
- 💡 **Ödül:** İyilik puanı. Puanla şunlar alınabilir: yeni tohum veya hayvan türü, tüccar indirimi, yeni bir göçmen kafilesi, kasaba hakları (kademe atlama şartlarından biri), özel binalar.
- 💡 **İhmal:** İyilik puanı düşer. Tüccarlar daha az gelir, bir sonraki istek ağırlaşır veya ek vergi gelir. Hiçbir zaman oyun sonu getirmez.
- 💡 **Kasaba kademesinde** yıllık gümüş vergisi eklenir (Bölüm 15).
- ✅ **M6 uygulaması:** Köy kademesinden itibaren her Mart iki seçenek sunulur (oyun durur, 30 gün içinde seçilmezse ilki geçerli); teslim son günü Aralık başıdır. Teslim isteği nüfusla ölçeklenir (ör. kişi başı 4 buğday, en az 80; 3 kütük; 1,5 taş; 3 yakacak; 0,12 alet ya da giysi; 2 ekmek; 1 bira; 0,25 yün; kasabada peynir, kereste, tuğla) ve yalnızca köyün üretebildiği mallardan seçilir; Kolay ×0,7, Zor ×1,3. Diğer tür "şu binayı kurun"dur. Teslim, oyuncu düğmeye bastıkça stoktan parça parça yapılır. Ödül: teslim +3, bina +4 iyilik. Başarısızlık: −3 iyilik ve ihmal sayacı +1; her ihmal sonraki isteği %25 büyütür (en çok 2 kat). İyilik −10 ile 40 arasıdır; eksiye düşünce tüccar yarı sıklıkta gelir.
- ✅ **İyilik harcamaları:** erzak (15 buğday + 15 kütük) 3, hayvan (otlağa 4 hayvan) 3, tüccar çağırmak 2, 3 yıllık tüccar indirimi (alış ×0,85, satış ×1,1) 4, göçmen kafilesi 5, kasaba hakları 10.

---

## 15. Ticaret

- 💡 **Tüccar karakolu** nehir veya yol kenarına kurulur. Tüccarlar mevsimlik gelir (yılda 2–4 kez). Her tüccar farklı mallar getirir: tohum, hayvan, alet, tuz, şifalı bitki.
- ✅ **Önce takas, sonra gümüş:** Köy kademesine kadar ticaret takasla yapılır; her malın bir değeri vardır. **Kasaba kademesinde gümüş para** gelir ve tüccarlarla alışverişte ve lordun yıllık vergisinde kullanılır.
- 💡 **Doygunluk:** Aynı malı çok satarsan fiyatı düşer ve yavaşça toparlanır. Fazlanın akabileceği bir yer olur ama sınırsız kâr kapısı olmaz.
- Tüccarlar hastalık getirebilir (Bölüm 10).
- ✅ **Gümüş (M6):** Kasaba kademesindeki tüccarlar 60–160 gümüş taşır. Gümüşün değeri sabit 1'dir (doygunluk ve takas kesintisi yok), depoda yer tutmaz. Lord her Aralık nüfus × 0,3 gümüş vergi alır; ödenemezse −2 iyilik.
- Yeni ürün ve hayvan türleri ilk kez tüccar aracılığıyla edinilebilir (Banished tarzı).
- ✅ **M5 uygulaması:** Karakol (bir kenarı suya ya da yola değmeli) varsa Nisan, Temmuz ve Ekim'de %85 olasılıkla bir tüccar gelir ve 30 gün kalır: demir tüccarı, erzak tüccarı, aktar (şifalı ot, giysi, deri) ya da malzeme tüccarı. Köyün sattığı mal değerinin %75'i, aldığı %125'i sayılır; satılan her birim o malın fiyatını düşürür (400 birimde en çok %75 düşüş), doygunluk ayda %15 toparlanır. Tüccarın %6'sı salgın taşır (varışta duyurulur); onunla takas yapılırsa %60 olasılıkla bir köylüye bulaşır.

---

## 16. Olaylar ve krizler

**Kural:** Olumsuz olaylar ya önceden duyurulur ya da oyuncunun önlem alabileceği bir yapısı olur (kuyu, şifacı, yangın kovası…).

| Olay | Sıklık | Önlem |
|---|---|---|
| Sert kış | Yaz sonunda duyurulur | Yakacak, taş ev, giysi |
| Kuraklık | İlkbaharda belirtisi görülür | Ürün çeşitliliği, sulama (ileride), stok |
| Salgın | Nadir | Kuyu, şifacı, karantina |
| Yangın | Kalabalık ahşap yapılarda | Kuyu, aralıklı yerleşim |
| Kurtlar | Otlak hayvanlarına saldırır | Çit, çoban |
| Bereketli yıl | Olumlu | — |
| Göçmen kafilesi | Olumlu / riskli | Kabul veya ret |
| Gezgin keşiş | Olumlu: bilgi veya şifa | — |

✅ **M5 uygulaması:**
- **Kararlar:** Bayram (Eylül hasat bayramı, Ocak kış ortası şenliği) ve göçmen kafilesi oyuncuya sorulur, oyun durur. 20 gün içinde cevap verilmezse bayram kutlanmamış, kafile reddedilmiş sayılır. Kutlama kişi başı 4 yiyecek ve 1 bira harcar, 60 gün (bira yetmezse daha kısa) +12 mutluluk verir; kutlanmazsa 30 gün −6.
- **Göç:** Ortalama mutluluk 45 ve üstündeyse, son kafileden 2 yıl geçtiyse, Nisan–Ağustos arası ayda %12 olasılıkla 1–3 aile gelir. Pencerede kişiler ve yaşları, %12 olasılıkla salgın belirtisi görünür. "Sağlıklı göçmenleri her zaman kabul et" ayarı var. Kabul edilen kafile kişi başı 20 buğday getirir.
- **Yangın:** Ahşap bina günde 0,0004% olasılıkla tutuşur (kışın 2 kat, 2 karo içindeki her ahşap komşu için +%25). Yanan bina 4 gün sonra çöker; her gün kovayla %25, kuyu yarıçapındaysa ayrıca %50 söndürülür, her ahşap komşuya %6 sıçrar. Yanan depo, kapasite payı kadar stoğu da yakar. Taş ve açık yapılar (kuyu, mezarlık, tarla, meydan, taş ocağı, maden) yanmaz.
- **Bereketli yıl** (%8): ekin ×1,2, yabani yiyecek ×1,15. **Gezgin keşiş:** Mart'ta yılda %8 olasılıkla 15 şifalı ot bırakır ve moral verir.

---

## 17. Denge felsefesi ve test düzeneği

### 17.1 Hedef eğriler
Makul oynayan bir köy için:
- **Gıda stoğu:** 3. yıldan sonra 0,5–1,5 yıllık tüketim düzeyinde dalgalanır. Bozulma sayesinde sınırsız büyümez.
- **Nüfus artışı:** Koşullar iyiyken yılda %2–4. Ev yetersizse yatay seyreder.
- **Doğum ve ölüm dengesi:** Kurucu neslin yaşlanmasıyla 25–40. yıllarda bir "nüfus dalgası" oluşur. Oyuncu bunu önceden görebilmeli (yaş piramidi grafiği).
- **Kıtlık:** Ancak oyuncu kararlarının sonucu olarak çıkar ve **en az bir mevsim önce** uyarı verir.

### 17.2 Otomatik denge testi
- Simülasyon grafiksiz (Node.js) koşar. Aynı tohumla aynı sonucu verir.
- **Bot stratejileriyle** 50–100 yıllık oyunlar oynatılır:
  - **Pasif oyuncu** (hiçbir şey yapmaz): Yavaş çöküş beklenir.
  - **Makul oyuncu** (basit kurallarla genişler): Sağlıklı büyüme beklenir.
  - **Açgözlü genişleyici:** Kriz ve toparlanma beklenir.
  - **Gıda ihmalcisi:** Kıtlık uyarısı ve ardından açlık beklenir.
- Her koşu nüfus, gıda, yakacak, ölüm sebepleri ve yaş piramidi grafikleri üretir. Hedef eğrilerden sapma otomatik olarak işaretlenir.

### 17.3 Oyuncuya görünen tahminler
Mobilde ekonomiyi okumayı kolaylaştırmak için (✅ Ekonomi → Tahminler, M4):
- "Mevcut stokla kışa **X ay** yiyecek ve **Y ay** yakacak var."
- "Aletlerin %Z'si bu yıl eskiyecek."
- "Önümüzdeki 5 yılda N kişi emeklilik yaşına girecek."

---

## 18. Kamera, kontroller ve arayüz

- ✅ **Görünüm:** 3D, **izometrik ortografik kamera**.
- 💡 **Kamera:** 90° adımlarla döner, yakınlaştırma 3 kademe + serbest. Mobilde düşük bir eğim ayarı da olabilir.
- 💡 **Dokunmatik:**
  - Tek parmak sürükle: kaydır.
  - İki parmak: yakınlaştır ve döndür.
  - Dokun: seç.
  - Uzun bas: bilgi.
- ✅ **Masaüstü:** WASD/oklar, fare tekerleği, Q/E ile döndürme. Kısayollar: B inşa, J işler, K köy, G ekonomi, N bildirimler, Y yol, Esc menü/kapat.
- ✅ **İki düzen, tek kod:** Ekran 900 px'ten darsa telefon düzeni (alt sekme çubuğu ekrana yayılır, paneller alttan çekmece olarak açılır, aynı anda tek şey görünür). Genişse masaüstü düzeni (paneller sağa yaslanır, bina kartı solda, köy günlüğü sol altta; harita ile yan yana kullanılır). Yatay telefonda (yükseklik 500 px'ten az) üst çubuk ve kaynak çipleri tek satıra iner, alt çubuk küçülüp ortaya toplanır, paneller sağdan açılır.
- ✅ **Üst çubuk tek düzende (M7):** Kaynak çipleri hiçbir ekranda yana kaydırılmaz; hepsi aynı anda görünür. Masaüstünde çip simge + etiket + değer + ayrıntı satırıyla tek sırada durur. Telefonda (dikey ve yatay) çipler eşit genişlikte tek sıraya dizilir: simge üstte, değer altta; etiket ve ayrıntı satırı gizlenir, dokununca ilgili panel açılır. Tarih ve hız düğmeleri her düzende en üst sırada.
- 💡 **Arayüz** prototipin parşömen stilini korur:
  - **Üst çubuk:** Tarih/mevsim, hız, kritik kaynaklar, uyarı zili.
  - ✅ **Alt menü:** İnşa, İşler (meslek başına − / + ile işçi isteği), Köy (özet, yaş piramidi, köylü listesi), Ekonomi (stoklar ve 12 aylık değişim, tahminler, grafikler), Bildirimler, Menü. Teknoloji M6'da eklenecek.
  - ✅ **Kaynak çipleri** dokunulabilir: ilgili paneli açar.
  - **Bina yerleştirme:** Hayalet önizleme, geçersiz konum kırmızı, onayla/iptal düğmeleri (mobilde parmağın altı görünmediği için).
  - **Köylü kartı:** ✅ Kişisel bilgi, iş, ev, sağlık, tokluk, alet/giysi, eş, anne-baba ve çocuklar (dokunarak gezilir), haritada göster. 💡 Yaşam günlüğü ve takip et sonraya.
- ✅ **Bildirim önceliği:**
  - Kritik: açlık, gıdanın 2 aydan az kalması, soğukta yakacağın bitmesi, kışın evsiz aile (salgın ve yangın da kritik). Yeni bir kritik uyarıda oyun kendiliğinden duraklar (varsayılan açık, Bildirimler panelinden kapatılır); haritanın üstünde kırmızı şerit görünür.
  - Uyarı: gıda 6 aydan az, yakacak önümüzdeki kışa yetmiyor, depo dolu, aletsiz çalışan, giysisiz köylü, inşaat için boşta işçi yok.
  - Önemli: doğum, ölüm, evlilik.
  - Bilgi.

### 18.1 Öğretici rehber (M8)

- ✅ **Biçim:** Ayrı bir eğitim haritası yok; yeni oyunda köşede kısa bir **rehber kartı** belirir. Oyun durmaz, oyuncu istediği an kapatır (✕).
- ✅ **Adımlar (13):** Hoş geldin → kamera → kaynak çipleri → ahşap ev kur → inşaatı bekle (boştaki köylü inşaat yapar) → yakacak kesme yeri → tarla → çiftçi ata → ambar → Ekonomi'de tahminler → uyarılar ve kış → Gelişme paneli → bitiş. Eylem adımları durumdan kendiliğinden tamamlanır (ör. haritada bir ev varsa geçer); bilgi adımları "Tamam" ile geçer. Kolay başlangıçta zaten olan şeylerin adımı kendiliğinden atlanır.
- ✅ **Yönlendirme:** Önerilen alt menü düğmesi nabız gibi parlar. Telefonda kart alt çubuğun üstünde, masaüstünde sol altta (günlüğün yerinde), yatay telefonda sol üstte. Yerleştirme sırasında ve telefonda panel ya da bina kartı açıkken gizlenir.
- ✅ **Ayar:** Yeni oyun ekranında "Rehber: açık/kapalı" (varsayılan açık). Oyun menüsünde "Rehberi baştan göster". Rehber oyun durumuna girmez; hangi adımda kalındığı tarayıcıda köy tohumuna göre saklanır. Rehber kaydı olmayan eski kayıtlarda rehber kapalı başlar.

---

## 19. Görsel ve ses yönü

- ✅ Grafikler mekanikler oturduktan sonra (M7) geliştirildi.
- ✅ **Stil:** Sıcak renkli, okunaklı low-poly ortaçağ; düz gölgeli (köşeli) yüzeyler, ortak bir renk paleti (render/materials.ts).
- ✅ **Modeller kodla üretilir (M7 kararı):** İndirilen paket yok. 42 binanın hepsi Three.js ile basit parçalardan (kutu, beşik çatı, koni, silindir) kurulur ve malzemeye göre birleştirilir. Telif sorunu yok, indirme boyutu küçük, renkler tek paletten. Dönen değirmen, alevler gibi hareketli parçalar ayrı kalır.
- ✅ **İnşaat ve yangın görseli:** Şantiye ahşap iskele içinde ilerlemeye göre yükselir (yükseltmede de iskele kurulur). Yanan bina kömürleşir, üstünde alev ve yoğun duman olur.
- ✅ **Arazi:** Nehir yatağı çukur, su parıldar ve dalgalanır. Vadiyi seyrek ormanlı tepeler çevreler. Ağaçlar iğne yapraklı ve yapraklı iki türdür, rüzgârda sallanır. Çimende ot tutamı ve çiçek (bahar-yaz), kesilen ormanda kütük.
- ✅ **Mevsim görselleri:** Çimen, yaprak ve gökyüzü renkleri mevsime göre değişir (sonbaharda sarı-kızıl). Kışın çatı, ağaç ve zemin karla örtülür; kar lekeler hâlinde gelip gider, nehir donuk görünür. Işık mevsime göre değişir.
- ✅ **Hava (görsel):** Kışın kar, ıslak yıllarda yağmur, sonbaharda düşen yaprak. Hava üç günlük bloklar hâlinde tohumdan belirlenir. Evlerin (soğukta daha çok), ateşli atölyelerin (işçi varken) ve meydanın bacası tüter.
- ✅ **Görünen iş (M8):** Köylüler ortalıkta dolaşmaz, rollerine göre görev zinciri izler:
  - Oduncu ormanda balta sallar, kütüğü omzunda depoya taşır. Yakacakçı kapıda odun yarar, demeti depoya götürür.
  - Toplayıcı eğilip toplar, sepeti başında ambara götürür. Balıkçı iskelede olta tutar. Avcı ormana gidip çuvalla döner.
  - Çiftçi tarlada çapa vurur; hasat mevsiminde çuvalı ambara taşır. Taş ocağı ve madende kazma sallanır, taş kucakta taşınır.
  - İnşaatçı (ve boştaki işçi) depodan kütük ya da taş alıp şantiyeye taşır, şantiyenin kenarında çekiç sallar.
  - Atölye işçisi içeride çalışır, arada malı depoya götürür ve girdi getirir.
  - Ev halkı ve yaşlılar kuyudan (kuyu yoksa nehirden) kovayla su, depodan erzak, soğuk mevsimde yakacak taşır. Çocuklar evin çevresinde oynar.
  - Gıda en yakın ambara, mal en yakın depoya gider (yoksa stok alanı ya da meydan).
  - Bu yalnızca görseldir: üretim yine simülasyonda hesaplanır, tek tek taşıma yoktur (Bölüm 7.4). Denge değişmez.
- ✅ **Köylü ve hayvan:** Köylüler bacak sallayarak yürür ve yöne döner; kadınlarda etek, saç rengi kişiye göre. Otlakta koyun, inek ve tavuk otlayarak dolaşır (yalnızca görsel; sürü büyüklüğü simülasyondan).
- ✅ **Grafik kalitesi:** Düşük (gölge ve süs yok, piksel oranı 1), orta (telefon varsayılanı), yüksek (masaüstü varsayılanı). Ayarlar penceresinden değişir, tarayıcıda saklanır.
- ✅ **Gece/gündüz yok.** Hep gündüz ışığı; okunaklılık öncelikli. Köylüler uyku döngüsü olmadan çalışır; dinlenme ihtiyacı kısa molalarla karşılanır.
- ✅ **Ses tarayıcıda sentezlenir (M7 kararı):** Ses dosyası yok; Web Audio ile üretilir. Telif sorunu yok, indirme yok. Ses ilk dokunuşta açılır (tarayıcı kuralı), sekme gizlenince durur.
  - **Ortam:** Rüzgâr (kışın sert, esintili), nehir (kamera suya yakınsa; kışın kısık), yağmur, bahar ve yazın kuşlar.
  - **Dünya:** Kameranın baktığı yerdeki işçili atölyelerin sesi (balta, örs, taş, testere) ve şantiyelerde çekiç; otlak hayvanları. Uzaklıkla kısılır, kameraya göre sola-sağa yerleşir. Oyun duraklatılınca iş sesleri susar.
  - **Olaylar:** Doğumda ince çan, ölümde derin çan, biten inşaatta kısa ud ezgisi, kademe/başarım/teknolojide boru ve ezgi, lord habercisinde boru, tüccarda çan, yangında alarm çanı. Hızlı sarmada üst üste binmesin diye aynı anda en fazla birkaç ses.
  - **Arayüz:** Düğme tıkı, bina yerleştirmede tok bir ses.
  - **Müzik:** Üretken ortaçağ müziği: ud arpejleri, kaval ezgisi, dem. Mevsim makamı ve hızı belirler (kış ağır ve hüzünlü). Parçalar arasında 25–60 sn sessizlik bırakılır.
  - **Ayarlar:** Müzik, efekt ve ortam seviyeleri, sesi kapat. Tarayıcıda saklanır.

---

## 20. Kayıt sistemi

- ✅ Kayıt şart. Oyun saatlerce sürer.
- 💡 **Otomatik kayıt:** Her mevsim başında, 3 dönen yuva.
- 💡 **Elle kayıt:** 5 yuva, isim ve küçük önizleme görseliyle.
- 💡 **Dışa ve içe aktarma:** Kayıt dosyası olarak (sıkıştırılmış JSON). Cihaz değiştirmek veya yedeklemek için.
- 💡 **Depolama:** Tarayıcıda IndexedDB.
- ✅ **Mimari kural:** Oyun durumu yalnızca düz veriden oluşur, nesne referansı tutmaz (kimlik numaralarıyla bağlanır). Böylece kayıt basit ve güvenilir olur.
- 💡 **Kayıt sürümü:** Kayıtta sürüm numarası tutulur. Oyun güncellenince eski kayıtlar dönüştürme adımlarıyla yeni sürüme taşınır.

---

## 21. Teknik mimari

- 💡 **Dil ve araçlar:** TypeScript + Vite. Çıktı statik bir site olur (GitHub Pages veya Cloudflare Pages).
- ✅ **3D:** Three.js (güncel sürüm).
- 💡 **Katmanlar:**
  1. **Simülasyon:** Saf TypeScript, tarayıcıya bağımlı değil. Sabit adımlı ve deterministiktir (tohumlu rastgele sayı). İleride Web Worker'a taşınabilir.
  2. **Veri tanımları:** Bina, kaynak, tarif, meslek ve teknoloji tanımları ayrı veri dosyalarında durur. Denge ayarı kod değiştirmeden yapılır.
  3. **Görselleştirme:** Three.js simülasyon durumunu okur ve çizer. Simülasyonu değiştirmez.
  4. **Arayüz:** HTML/CSS katmanı. Tailwind CDN yerine derleme zamanında üretilen CSS.
     - ✅ **Dil:** Oyun şimdilik yalnızca Türkçe. Ama tüm metinler en baştan ayrı bir dil dosyasında tutulur, kodun içine yazılmaz. Böylece İngilizce sonradan kolayca eklenir.
  5. **Kayıt:** Serileştirme, sürüm dönüştürme, IndexedDB.
  6. **Test:** Birim testleri (Vitest), grafiksiz denge koşucusu, grafik raporları.
- 💡 **Performans hedefleri:**
  - Orta segment telefonda 500 köylü ve 30+ FPS.
  - Masaüstünde 60 FPS.
  - Teknikler: InstancedMesh, kalite ayarları (gölge, çizim mesafesi, piksel oranı), görünmeyen nesnelerin güncellenmemesi.
  - ✅ **Kare hızı izleme (M8):** Ayarlar'dan açılan FPS göstergesi. Oyuncu kaliteyi kendisi seçmediyse ve oyun 8 saniye üst üste 24 FPS'in altında akarsa kalite bir kademe düşer ve bildirilir. Arka planda kısılan kareler ölçülmez.
  - ✅ **Paketleme:** Three.js ayrı dosyada (gzip ~136 KB), oyun kodu ayrı (gzip ~95 KB). Oyun güncellenince Three.js yeniden inmez.
- ✅ **PWA (M8):** Telefona uygulama gibi yüklenir (tam ekran, simge), internetsiz açılır. Ek paket yok: derlemede küçük bir Vite eklentisi oyunun dosya listesini service worker'a yazar. Yeni sürüm arka planda iner ve oyun ortasında sayfa yenilenmez; bir sonraki açılışta etkin olur. Yazı tipleri ilk açılışta önbelleğe girer.

---

## 22. Yol haritası

| Aşama | İçerik | Bitti sayılması için |
|---|---|---|
| **M0 — Kurulum** | Git, Vite + TS, klasör yapısı, GDD, CLAUDE.md | Boş proje tarayıcıda açılıyor |
| **M1 — Simülasyon çekirdeği** | Takvim, köylüler, yaşam döngüsü, gıda, yakacak, temel binalar (soyut), denge koşucusu | 100 yıllık grafiksiz koşu, grafiklerde hedef eğriler |
| **M2 — Dünya ve 3D** | Harita üretimi, ortografik kamera, dokunmatik kontroller, bina yerleştirme, köylü hareketi (yer tutucu modeller), kayıt altyapısı | Haritada köy kurup kaydedip geri yüklenebiliyor |
| **M3 — Ekonomi derinliği** | Üretim zincirleri, depolama, bozulma, aşınma, lojistik, tarla alanları, toprak verimi | Denge testleri tüm zincirlerle geçiyor |
| **M4 — Mobil arayüz** | Tüm paneller, tahminler, grafikler, bildirimler | Telefonda baştan sona oynanabilir |
| **M5 — Hayatın dokusu** | Hastalık, mutluluk, şapel/meyhane, göç, olaylar, ticaret | 3 saatlik oyun testi ilginç geçiyor |
| **M6 — İlerleme** | Kademeler, teknoloji ağacı, ev yükseltme, uzun vadeli hedef | 20 saatlik kayıtta hedef kalıyor |
| **M7 — Grafik ve ses** | Kodla üretilen low-poly modeller, mevsim ve hava görselleri, ışık, sentezlenmiş ses ve müzik, ayarlar | Telefonda 30+ FPS, tüm binalar ve mevsimler okunaklı |
| **M8 — Cila ve yayın** | PWA, performans, öğretici rehber, yayın | İlk halka açık sürüm |

---

## 23. Karar günlüğü

**2026-12-04 (v0.2):**
1. **Uzun vadeli hedef:** Serbest oyun + başarımlar, üstüne lord istekleri (Bölüm 14.1). Senaryolar yok.
2. **Başlangıç:** 3 zorluk seviyesi: Kolay, Normal, Zor (Bölüm 12.0).
3. **Lojistik:** Banished tarzı "küresel ama yerleşik" envanter (Bölüm 7.4).
4. **Bina bakımı:** Şimdilik yok (Bölüm 7.6).
5. **Gece/gündüz:** Yok; hep gündüz (Bölüm 19).
6. **Din:** Orta derinlik: şapel/kilise, rahip, bayramlar (Bölüm 11.1).
7. **Para:** Önce takas, kasaba kademesinde gümüş (Bölüm 15).
8. **Dil:** Türkçe, çeviriye hazır altyapıyla (Bölüm 21).

**2026-12-04 (M1 sırasında, denge testleriyle):**
- Gebe kalma ihtimali %35 → %60; doğum aralığı kuralı gebeliği içerecek şekilde düzeltildi (Bölüm 5.4).
- Ölüm eğrisi hafifletildi: 16 yaşını görenler ideal koşullarda ortalama ~61 yaşına kadar yaşar (Bölüm 5.5).
- Aileler daha geniş boş evlere taşınır (Bölüm 5.3).
- Yakacak tüketimi ev başına ayda soğuk × 12; yakacak bitince kütük yakılır (Bölüm 9).
- Köylü isimleri klasik ortaçağ Avrupası isimleri (src/data/names.ts); istenirse kolayca değiştirilir.

**2026-12-04 (M2 sırasında):**
- Harita 128×128 karo, tohumdan üretilir ve kayda yazılmaz (aynı tohum aynı harita). Bir nehir haritayı kuzeyden güneye böler; 1–2 göl, 5–8 kayalık yatak, gürültüyle orman. Başlangıç nehrin bir yakasında, açıklıkta; yakınında taş yatağı garanti (Bölüm 4).
- Arazi şimdilik düz; tepeler ve yükseklik görsel aşamada (M7) gelir (Bölüm 4).
- Bina boyutları (karo): çadır 2×2, ev 3×2, kulübeler 2×2, iskele 2×3, taş ocağı ve ambar 3×3, tarla 8×8, meydan 4×4. Binalar 90° döndürülebilir (Bölüm 12.4).
- Konum şartları: iskelenin bir kenarı suya değer; taş ocağı kayalığa en fazla 3 karo; oduncu 6, avcı 8, toplayıcı 10 karo içinde orman ister (Bölüm 12.4).
- Ormana bina kurulabilir; ağaçlar kesilir ama kütük vermez (M3'te verebilir).
- Yıkma: bitmemiş inşaatın malzemesi tamamen geri gelir, biten binadan bir şey dönmez. Evdeki aile boş bir konuta taşınır.
- Köylü yürüyüşü şimdilik yalnızca görseldir; yürüme mesafesinin üretime etkisi lojistikle (M3) gelir. Köprü ve yol M3'te; o zamana kadar nehrin karşı yakası kullanılamaz (Bölüm 13).
- Kâhya: isteğe bağlı otomatik yönetici; açıkken köyü her ay "makul oyuncu" botu yönetir (öğrenme ve test için, varsayılan kapalı).
- Kayıt: IndexedDB; her mevsim başı otomatik kayıt (3 dönen yuva), 5 elle kayıt yuvası (önizleme görseliyle), gzip sıkıştırılmış dosyaya dışa/içe aktarma (Bölüm 20).

**2026-12-04 (M3 sırasında):**
- Zincirler: tam demir zinciri (maden → izabe ocağı + yakacak → demirci + kütük → alet), deri zinciri (avcı postu → tabakhane → terzi → giysi), ekmek zinciri (tarla → değirmen → fırın + yakacak). Tarifler src/data/jobs.ts'te.
- Ekmek 1,4 doyurur; tüketim doyuruculuk birimiyle ölçülür (Bölüm 7.3).
- Depolama kapasiteleri ve "dolunca üretim durur" kuralı (Bölüm 7.4). Normal başlangıca bir stok alanı, Kolay başlangıca bir ambar eklendi.
- Aşınma sayıları (Bölüm 7.6).
- Orman: ağaçlı karo 30 kütük verir; oduncu 10 karo yarıçapta en yakın ağaçları keser. Kesilen orman kendiliğinden 30 yılda, ormancının diktiği fidan 5 yılda olgunlaşır. Ormancı günde 0,25 karo diker, önce kesilmiş karoları doldurur (Bölüm 4).
- Yabani yiyecek: toplayıcının verimi 10 karo içindeki ağaç sayısına bağlı (60 ağaçlı karoda tam). Av ve balık her binada kendi stoğuyla tutulur (kapasite çevredeki orman/suya bağlı, aylık lojistik toparlanma); stok yarının altına inince av zorlaşır.
- Toprak: tarla verimi = haritadaki ortalama verim / 60 (0,6–1,4 arası) × toprak yorgunluğu. Aynı ürün art arda ekilirse yorgunluk −0,1, ürün değişirse +0,05, nadasta +0,15 (en az 0,5).
- Tarla alanını oyuncu iki dokunuşla çizer: kenarlar 4–12 karo; her 16 karo için 1 çiftçi ve 1 kütük.
- Yürüme verimi, yollar ve köprüler (Bölüm 13). Köprü sayesinde nehrin öte yakası kullanılabilir.
- Haritada demir yatakları: başlangıç yakasında 20–32 karo uzakta bir yatak garanti. Maden yatağa en fazla 2 karo olmalı.
- Botlar kaynak binalarını ulaşılabilir orman kenarına kurar, depo doldukça stok alanı/ambar/depo yapar, ormancı çalıştırır, zincirleri ihtiyaç kadar işletir ve tarlalarda ürün nöbeti uygular.
- Yeni denge denetimleri: "alet ve giysi" (aletsiz/giysisiz oranı %5 altında) ve "üretim zincirleri çalışır" (30 yılı gören her köyde alet, giysi ve ekmek üretilir).

**2026-12-04 (M4 sırasında):**
- Arayüz hem telefon hem masaüstü tarayıcıya uygun olacak (kullanıcı kararı). Tek kod, 900 px kırılım (Bölüm 18).
- Grafikler için geçmiş kayda yazılır: her ay başı bir örnek (son 10 yıl) ve her yıl başı bir örnek (tüm oyun). Nüfus, gıda, yakacak, kütük, taş, alet, giysi, sağlık, doğum ve ölüm toplamları.
- Tahminler (Bölüm 17.3) ve uyarılar durumdan türetilir, kayda yazılmaz. Yakacak tahmini "önümüzdeki 12 ayın (bir kışın) ihtiyacı"na göre verilir; yakacak uyarısı sonbahar ve kışta ihtiyacın tamamı, yazın yarısı karşılanmıyorsa çıkar.
- Uyarı eşikleri src/data/economy.ts'te (gıda kritik 2 ay, düşük 6 ay, depo %95).
- İşler panelinde işçi isteği meslek başına verilir; artış en boş binaya, azalış en kalabalık binaya dağıtılır (komut: setJobWorkers).
- Grafik renkleri parşömen zeminde renk körlüğü ve kontrast denetiminden geçti (mavi #2f6fb0, kiremit #c0532a).

**2026-12-04 (M5 sırasında):**
- Kullanıcı kararları: ticaret **tam takas** (karakol, yılda 2–4 tüccar, değere dayalı takas ekranı, doygunluk, tüccar hastalık getirebilir); **bira buğdaydan** (bira imalathanesi: 5 buğday + 0,3 yakacak → 5 bira; meyhane ve bayram harcar); **yangın var** (nadir, komşuya sıçrar, kuyu yardım eder, yanan bina ve stok kaybolur); **göçte kabul/ret sorusu** (oyun durur, "her zaman kabul et" seçeneği).
- Yeni binalar: kuyu, şifacı kulübesi, şapel, mezarlık, bira imalathanesi, meyhane, ticaret karakolu ("Hizmetler" sekmesi). Yeni mallar: bira, şifalı ot. Yeni meslekler: biracı, şifacı, rahip, meyhaneci. Yeni ölüm sebebi: salgın (hastalık hasarıyla ölüm).
- Hastalık, mutluluk, ticaret, olay ve yangın sayıları src/data/society.ts ve src/data/trade.ts'te (Bölüm 10, 11, 15, 16).
- Denge sırasında: göçle yeni eşler gelince evlilik tıkanıklığı çözüldü ve nüfus hızlandı; doğurganlığın mutluluk çarpanı 0,6–1,1'e indirildi. Öksürük hasarı günde 0,5, ishal 1,3 sağlık oldu. Toplayıcının şifalı ot verimi günde 0,015.
- Makul bot artık hizmet binalarını kurar (kuyu 20, mezarlık 25, şapel ve şifacı 30, karakol 35, bira ve meyhane 40 nüfusta), bayramı yiyecek bolsa kutlar, salgınsız kafileyi 120 nüfusa kadar kabul eder, tüccarla fazlasını alet/giysi/ota takas eder. Vadinin ormanı sınırlı olduğundan 150 nüfusta yeni ev kurmayı bırakır (evlilik boş ev ister), her oduncu kampının yanına ormancı koyar, yakacağı tahmin modülündeki kış ihtiyacına göre planlar, gıda stoğu eriyince işçi artırır ve zanaatkâr sayısını nüfusla ölçekler.
- Bilinen konu çözüldü: küçük nüfusta evlilik tıkanması göçle aşılıyor (8 tohumun hepsi 100 yılı görüyor).

**2026-12-05 (M6 sırasında):**
- Kullanıcı kararları: M5 oyun testi atlandı, M6'nın sonunda grafik dışında mekanik olarak tam bir oyun denenecek. Kapsam: hayvancılık, gelişmiş yapı malzemesi (kereste, kil, tuğla, taş ev), yeni ürünler ve gıda işleme (arpa, bahçe, tütsü, peynir), pazar/okul/inşaatçı barakası. Teknoloji: **bilgi puanı + ağaç**. Hedef: **lord istekleri + başarımlar**.
- Kademeler, bilgi ve teknolojiler, eğitim, hayvancılık, ev yükseltme, lord istekleri ve iyilik, gümüş ve vergi, başarımlar (Bölüm 6, 7, 8, 12, 14, 14.1, 15). Sayılar src/data/progress.ts, tech.ts, livestock.ts'te.
- Denge sırasında: kademe 1 nüfus şartı 25 → 15 (alet, giysi ve şifacı zinciri köy kademesinde açıldığından küçük kalan köy ölüm sarmalına giriyordu), ev şartı 4 → 5 (Kolay başlangıç hemen köy olmasın). Ambar ve depo kampa alındı (gıda açıkta çürüyordu).
- Makul bot: araştırma sırası, lord isteklerini seçme ve teslim (gıda isteğini ancak teslimden sonra bir yıllık gıda kalıyorsa yapar), iyilikle önce erzak sonra kasaba hakları, inşaatçı barakası (30), okul (35), pazar (50), otlaklar, kasabada kereste/tuğla/kilise/manastır/hamam/peynirhane ve kapasite 165'i aşmayacak şekilde ayda bir ev yükseltme.
- Yeni denge denetimleri: "kademe ilerlemesi" (tohumların %75'inde 15. yılda köy, 50. yılda kasaba) ve "lord istekleri" (en az %70'i yerine getirilir).

**2026-12-05 (M7 sırasında):**
- Kullanıcı kararları: modeller **kodla üretilen low-poly** (paket indirilmez), ses **tarayıcıda sentez** (dosya yok), M6 tarayıcı denemesi atlanıp doğrudan M7'ye geçildi (Bölüm 19).
- Üst çubuk tek düzende: telefonda yana kaydırılan kaynak çipleri kaldırıldı, hepsi tek sırada eşit genişlikte görünür (simge + değer). Masaüstü düzeni aynen kaldı (Bölüm 18).
- Grafik kalitesi üç kademe; telefonda orta, masaüstünde yüksek varsayılan. Ses ve grafik ayarları oyun kaydına değil tarayıcıya yazılır (Bölüm 19).
- Görsel hava ve kar örtüsü durumdan türetilir (tohum + tarih + yıl türü), simülasyonu etkilemez ve kayda girmez.

**2026-12-05 (M8 sırasında):**
- Öğretici ayrı bir eğitim haritası değil, yeni oyunda beliren ve durumdan kendiliğinden ilerleyen 13 adımlık bir rehber kartı; varsayılan açık (Bölüm 18.1).
- PWA ek paket olmadan, kendi service worker'ımızla. Yeni sürüm oyun ortasında devreye girmez (Bölüm 21).
- Kalite otomatik yalnızca aşağı iner ve yalnızca oyuncu kaliteyi kendisi seçmediyse (Bölüm 21).
- Köylüler artık görünür iş yapar (alet sallama, depoya taşıma, şantiyeye malzeme, kuyudan su). Kullanıcı isteği; GDD 7.4'teki "tam lojistik yok" kararı korunarak yalnızca görsel yapıldı (Bölüm 19).
- Yayın yeri: **GitHub Pages** (https://ysfplvc.github.io/surgun/). Depo herkese açık (github.com/ysfplvc/surgun); commit e-postası GitHub'ın gizli noreply adresine çevrildi. main dalına her gönderimde GitHub Actions test eder, derler ve yayınlar.

## 24. Açık sorular

Şu an açık soru yok. Yeni sorular çıktıkça buraya eklenecek.
