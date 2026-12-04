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

  'hud.population': 'Nüfus',
  'hud.populationDetail': '{children} çocuk · {adults} yetişkin · {elders} yaşlı',
  'hud.food': 'Gıda',
  'hud.foodMonths': '{months} ay yeter',
  'hud.firewood': 'Yakacak',
  'hud.logs': 'Kütük',
  'hud.stone': 'Taş',
  'hud.health': 'Sağlık',
  'm1.notice': 'M1 önizleme — köyü şimdilik "makul oyuncu" botu yönetiyor',

  // Kaynaklar
  'res.wheat': 'Buğday',
  'res.vegetable': 'Sebze',
  'res.fruit': 'Meyve',
  'res.meat': 'Et',
  'res.fish': 'Balık',
  'res.logs': 'Kütük',
  'res.firewood': 'Yakacak',
  'res.stone': 'Taş',

  // Meslekler
  'job.farmer': 'Çiftçi',
  'job.gatherer': 'Toplayıcı',
  'job.hunter': 'Avcı',
  'job.fisher': 'Balıkçı',
  'job.woodcutter': 'Oduncu',
  'job.splitter': 'Yakacak kesici',
  'job.quarrier': 'Taşçı',

  // Binalar
  'building.town_square': 'Köy meydanı',
  'building.tent': 'Çadır',
  'building.house': 'Ahşap ev',
  'building.gatherer_hut': 'Toplayıcı kulübesi',
  'building.hunter_cabin': 'Avcı kulübesi',
  'building.fishing_dock': 'Balıkçı iskelesi',
  'building.field': 'Tarla',
  'building.woodcutter_camp': 'Oduncu kampı',
  'building.firewood_splitter': 'Yakacak kesme yeri',
  'building.quarry': 'Taş ocağı',
  'building.granary': 'Ambar',

  'crop.wheat': 'Buğday',
  'crop.vegetable': 'Sebze',

  'difficulty.easy': 'Kolay',
  'difficulty.normal': 'Normal',
  'difficulty.hard': 'Zor',

  'cmd.cannotBuild': 'Bu yapı inşa edilemez.',
  'cmd.notEnoughMaterials': 'Yeterli malzeme yok.',
  'cmd.noSuchBuilding': 'Bina bulunamadı.',
  'cmd.notAField': 'Bu bir tarla değil.',
  'cmd.fieldBusy': 'Tarla şu an ekili; ürün ancak hasattan sonra değiştirilebilir.',

  // Köy günlüğü
  'log.arrival': '{families} sürgün aile ({people} kişi) vadiye ulaştı.',
  'log.constructionStarted': '{building} inşaatı başladı.',
  'log.constructionDone': '{building} tamamlandı.',
  'log.weather.dry': 'Bahar kurak geçiyor; hasat zayıf olabilir.',
  'log.weather.wet': 'Bahar çok yağışlı; hasat biraz zarar görebilir.',
  'log.weather.harshWinter': 'Yaşlılar bu kışın sert geçeceğini söylüyor. Yakacak biriktirin!',
  'log.weather.mildWinter': 'Yaşlılar bu kışın olağan geçeceğini söylüyor.',
  'log.field.partlySown': 'Ekim dönemi bitti; tarlanın yalnızca %{percent}\'i ekilebildi.',
  'log.field.rotted': 'Hasat yetişmedi: {amount} birim ürün tarlada çürüdü.',
  'log.death.oldAge': '{name} ({age}) yaşlılıktan hayatını kaybetti.',
  'log.death.illness': '{name} ({age}) hastalıktan hayatını kaybetti.',
  'log.death.infant': 'Küçük {name} ({age}) hayatını kaybetti.',
  'log.death.starvation': '{name} ({age}) açlıktan hayatını kaybetti.',
  'log.death.cold': '{name} ({age}) soğuktan hayatını kaybetti.',
  'log.death.childbirth': '{name} ({age}) doğum sırasında hayatını kaybetti.',
  'log.stillbirth': '{mother} ölü bir bebek dünyaya getirdi.',
  'log.birth': '{family} ailesinin {name} adında bir bebeği oldu.',
  'log.marriage': '{groom} ile {bride} evlendi ve {family} hanesini kurdu.',
  'log.movedIn': '{family} ailesi yeni evine yerleşti.',
  'log.movedUp': '{family} ailesi daha geniş bir eve taşındı.',
  'log.orphansAdopted': 'Yetim kalan {count} çocuğu {family} ailesi yanına aldı.',
} as const;

export type TextKey = keyof typeof tr;
