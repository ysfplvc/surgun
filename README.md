# Sürgün

Sürgün edilmiş bir avuç aile, ıssız bir vadide sıfırdan bir köy kurar. Askersiz, ekonomi yönetimi tabanlı, 3D izometrik ortaçağ şehir kurma ve hayatta kalma oyunu. Tarayıcıda ve mobilde oynanır.

Tasarım belgesi: [docs/GDD.md](docs/GDD.md)

## Çalıştırma

Gereken: [Node.js](https://nodejs.org) 22 veya üstü.

```
npm install
npm run dev
```

Tarayıcıda http://localhost:5173 adresini aç. Telefondan denemek için bilgisayarla aynı Wi-Fi ağındayken terminalde görünen "Network" adresini aç.

## Kontroller

| | Masaüstü | Mobil |
|---|---|---|
| Kaydırma | Sürükle, WASD veya oklar | Tek parmakla sürükle |
| Yakınlaştırma | Fare tekerleği | İki parmak |
| Döndürme | Q / E | Sağdaki ↺ ↻ düğmeleri |
| Hız | Boşluk (duraklat), 1 / 2 / 3 | Üstteki hız düğmeleri |
| İnşa et | B veya sağ alttaki 🔨 | 🔨 İnşa et |
| Yerleştirme | Tıkla: yeri seç, R: döndür, Enter: onayla, Esc: iptal | Dokun: yeri seç, ↻ ✓ ✕ düğmeleri |
| Tarla çizme | İki köşeye tıkla, Enter | İki köşeye dokun, ✓ |
| Yol / köprü | Y veya İnşa et → Yollar; başa ve sona tıkla, Enter | İnşa et → Yollar; başa ve sona dokun, ✓ |
| Bina bilgisi | Binaya tıkla | Binaya dokun |
| Menü (kaydet / yükle) | Esc veya ☰ | ☰ |

Oyun her mevsim başında otomatik kaydeder (3 dönen yuva). Elle kayıt için 5 yuva vardır; kayıtlar dosyaya aktarılıp başka cihazda açılabilir.

## Diğer komutlar

```
npm test                 # testler
npm run sim              # denge koşucusu: 4 bot × 8 tohum × 100 yıl → reports/denge-raporu.html
npm run build            # üretim derlemesi → dist/
```
