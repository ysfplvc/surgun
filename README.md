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

## Kontroller (şimdilik)

| | Masaüstü | Mobil |
|---|---|---|
| Kaydırma | Sürükle, WASD veya oklar | Tek parmakla sürükle |
| Yakınlaştırma | Fare tekerleği | İki parmak |
| Döndürme | Q / E | Sağdaki ↺ ↻ düğmeleri |
| Hız | Boşluk (duraklat), 1 / 2 / 3 | Üstteki hız düğmeleri |

## Diğer komutlar

```
npm test                 # testler
npm run sim -- 100 42    # 100 yılı grafiksiz simüle et (tohum 42)
npm run build            # üretim derlemesi → dist/
```
