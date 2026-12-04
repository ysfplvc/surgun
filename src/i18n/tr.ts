/**
 * Türkçe metinler. Oyundaki TÜM görünür metinler buradan gelir.
 * Yeni dil eklemek için aynı anahtarlarla yeni bir dosya yazılır (ör. en.ts).
 */
export const tr = {
  'game.title': 'Sürgün',

  'season.spring': 'İlkbahar',
  'season.summer': 'Yaz',
  'season.autumn': 'Sonbahar',
  'season.winter': 'Kış',

  'month.march': 'Mart',
  'month.april': 'Nisan',
  'month.may': 'Mayıs',
  'month.june': 'Haziran',
  'month.july': 'Temmuz',
  'month.august': 'Ağustos',
  'month.september': 'Eylül',
  'month.october': 'Ekim',
  'month.november': 'Kasım',
  'month.december': 'Aralık',
  'month.january': 'Ocak',
  'month.february': 'Şubat',

  'hud.year': 'Yıl {year}',
  'hud.date': '{day} {month}',
  'hud.pause': 'Duraklat',
  'hud.speed': '{speed}x hız',

  'camera.rotateLeft': 'Sola döndür',
  'camera.rotateRight': 'Sağa döndür',
  'camera.zoomIn': 'Yakınlaştır',
  'camera.zoomOut': 'Uzaklaştır',
  'camera.reset': 'Kamerayı sıfırla',

  'm0.notice': 'M0 iskeleti — mekanikler M1 ile gelecek',
} as const;

export type TextKey = keyof typeof tr;
