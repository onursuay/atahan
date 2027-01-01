import * as THREE from 'three';
import { sound } from './audio.js';
import { getFoodImage, foodThumbHtml } from './foodimages.js';

// ─────────────────────────────────────────────────────────────────────────────
// EVRENSEL PAKET SERVİS [R] • ARAÇ İÇİ YEME/İÇME • DÖKÜLME FİZİĞİ • BEL ÇANTASI
// ─────────────────────────────────────────────────────────────────────────────

export const TAKEAWAY_CATALOG = {
  cafe: {
    title: '☕ STARBEANS & TATLI PAKET SERVİSİ',
    accent: '#00704a',
    items: [
      { id: 'rainbow_cake', name: 'Gökkuşağı Pastası', type: 'food', price: 145, heal: 26, bites: 4, icon: '🌈', desc: '6 katlı renkli sünger kek & krema', colors: [0xef4444, 0xf97316, 0xfacc15, 0x22c55e, 0x3b82f6, 0xa855f7] },
      { id: 'strawberry_cheesecake', name: 'Çilekli Cheesecake', type: 'food', price: 135, heal: 24, bites: 4, icon: '🍓', desc: 'Taze çilek soslu kadife cheesecake', colors: [0xd97706, 0xfef3c7, 0xe11d48] },
      { id: 'banana_cheesecake', name: 'Muzlu Cheesecake', type: 'food', price: 130, heal: 22, bites: 4, icon: '🍌', desc: 'Karamel muz dolgulu cheesecake', colors: [0xd97706, 0xfef08a, 0x78350f] },
      { id: 'classic_cheesecake', name: 'Klasik Cheesecake', type: 'food', price: 120, heal: 20, bites: 4, icon: '🍰', desc: 'San Sebastian / fırın cheesecake', colors: [0xb45309, 0xfef9c3, 0x92400e] },
      { id: 'triangle_cake', name: 'Üçgen Çikolatalı Pasta', type: 'food', price: 110, heal: 20, bites: 3, icon: '🔺', desc: 'Üç kat ganajlı üçgen dilim pasta', colors: [0x451a03, 0x78350f, 0xfde68a] },
      { id: 'brownie', name: 'Beyaz & Sütlü Brownie', type: 'food', price: 95, heal: 18, bites: 3, icon: '🍫', desc: 'Akışkan çikolata parçacıklı brownie', colors: [0x3b180b, 0xfef3c7, 0x5c2b12] },
      { id: 'cookie', name: 'Dev Çikolatalı Cookie', type: 'food', price: 75, heal: 15, bites: 3, icon: '🍪', desc: 'Yumuşak fırınlanmış damla çikolatalı', colors: [0xd97706, 0x451a03] },
      { id: 'waffle_cup', name: 'Bardakta Waffle', type: 'food', price: 250, heal: 28, bites: 4, icon: '🧇', desc: 'Meyveli & üç soslu sıcak waffle', colors: [0xeab308, 0xf43f5e, 0x451a03] },
      { id: 'latte', name: 'Karamel Buzlu Latte', type: 'coffee', price: 95, heal: 14, sips: 4, icon: '🥤', desc: 'Espresso, soğuk süt & karamel', cupColor: 0x00704a, liqColor: 0xc28550 },
      { id: 'americano', name: 'Sıcak Americano', type: 'coffee', price: 75, heal: 12, sips: 4, icon: '☕', desc: 'Çift shot kavrulmuş çekirdek', cupColor: 0x14532d, liqColor: 0x2c1608 },
      { id: 'turkish_coffee', name: 'Köpüklü Türk Kahvesi', type: 'coffee', price: 80, heal: 14, sips: 3, icon: '🫖', desc: 'Orta şekerli bol köpüklü paket', cupColor: 0x78350f, liqColor: 0x3b1e08 },
      { id: 'white_choco', name: 'Beyaz Sıcak Çikolata', type: 'coffee', price: 105, heal: 16, sips: 4, icon: '🥛', desc: 'Kremalı beyaz çikolata', cupColor: 0x0f766e, liqColor: 0xfef9c3 }
    ]
  },
  doner: {
    title: '🥙 DÖNER & KEBAP PAKET SERVİSİ',
    accent: '#dc2626',
    items: [
      { id: 'et_durum', name: 'Hatay Usulü Et Döner', type: 'food', price: 160, heal: 30, bites: 4, icon: '🌯', desc: 'Özel soslu, turşulu ince lavaş', colors: [0xe7c89b, 0x7c2d12, 0x22c55e] },
      { id: 'tavuk_durum', name: 'Tombik Tavuk Döner', type: 'food', price: 120, heal: 24, bites: 4, icon: '🥙', desc: 'Çıtır ekmek arası soslu tavuk', colors: [0xfde68a, 0xd97706, 0xef4444] },
      { id: 'adana_durum', name: 'Adana Kebap Dürüm', type: 'food', price: 185, heal: 32, bites: 4, icon: '🍢', desc: 'Zırh kıyması, sumaklı soğan', colors: [0xe7c89b, 0x991b1b, 0xa855f7] },
      { id: 'kunefe_slice', name: 'Paket Künefe Tatlısı', type: 'food', price: 115, heal: 20, bites: 3, icon: '🧀', desc: 'Fıstıklı sıcak peynir tatlısı', colors: [0xd97706, 0xfacc15, 0x22c55e] },
      { id: 'ayran', name: 'Köpüklü Ayran (Bardak)', type: 'coffee', price: 35, heal: 10, sips: 3, icon: '🥛', desc: 'Soğuk yayık ayranı', cupColor: 0x2563eb, liqColor: 0xf8fafc },
      { id: 'turkish_tea', name: 'Demli Rize Çayı (Karton)', type: 'coffee', price: 30, heal: 8, sips: 4, icon: '🍵', desc: 'Sıcak kapaklı çay', cupColor: 0xb91c1c, liqColor: 0x7f1d1d }
    ]
  },
  fastfood: {
    title: '🍔 BURGER & PİZZA PAKET SERVİSİ',
    accent: '#ea580c',
    items: [
      { id: 'double_burger', name: 'Double Cheeseburger', type: 'food', price: 155, heal: 28, bites: 4, icon: '🍔', desc: 'Çift köfte, cheddar & karamelize soğan', colors: [0xd97706, 0x5c2b12, 0xfacc15, 0x22c55e] },
      { id: 'pepperoni_pizza', name: 'Pepperoni Dilim Kutu', type: 'food', price: 140, heal: 26, bites: 4, icon: '🍕', desc: 'Bol mozzarellalı sıcak dilim', colors: [0xfde68a, 0xfacc15, 0xdc2626] },
      { id: 'donut_box', name: 'Çikolata & Çilek Donut', type: 'food', price: 90, heal: 18, bites: 3, icon: '🍩', desc: 'Ten hamur üzeri taze soslu', colors: [0xe6c29f, 0x451a03, 0xf472b6] },
      { id: 'iced_cola', name: 'Buzlu Büyük Kola', type: 'coffee', price: 45, heal: 10, sips: 4, icon: '🥤', desc: 'Kapaklı soğuk içecek', cupColor: 0xdc2626, liqColor: 0x1c0d07 },
      { id: 'milkshake', name: 'Çilekli Milkshake', type: 'coffee', price: 75, heal: 14, sips: 4, icon: '🍓', desc: 'Kremşantili soğuk shake', cupColor: 0xf43f5e, liqColor: 0xfbcfe8 }
    ]
  },
  soup: {
    title: '🍲 ÇORBACI PAKET SERVİSİ',
    accent: '#b45309',
    items: [
      { id: 'mercimek_cup', name: 'Kapaklı Mercimek Çorbası', type: 'coffee', price: 85, heal: 22, sips: 4, icon: '🍲', desc: 'Limon & tereyağ soslu sıcak kase', cupColor: 0xd97706, liqColor: 0xf59e0b },
      { id: 'tost_bread', name: 'Tereyağlı Kızarmış Ekmek', type: 'food', price: 45, heal: 14, bites: 3, icon: '🥖', desc: 'Kıtır sıcak paket ekmek', colors: [0xd97706, 0xfef3c7] },
      { id: 'trilece', name: 'Karamelli Trileçe', type: 'food', price: 95, heal: 18, bites: 3, icon: '🍮', desc: 'Sütlü & karamelli tatlı', colors: [0xfef3c7, 0xb45309] },
      { id: 'ayran_s', name: 'Soğuk Ayran', type: 'coffee', price: 30, heal: 10, sips: 3, icon: '🥛', desc: 'Kapaklı bardak ayran', cupColor: 0x0284c7, liqColor: 0xf8fafc }
    ]
  },
  market: {
    title: '🛒 MARKET & BAKKAL PAKET SERVİSİ',
    accent: '#16a34a',
    items: [
      { id: 'club_sandwich', name: 'Paketli Sandviç', type: 'food', price: 65, heal: 18, bites: 3, icon: '🥪', desc: 'Üçgen ambalajlı kaşarlı sandviç', colors: [0xfef3c7, 0x22c55e, 0xef4444, 0xfacc15] },
      { id: 'croissant', name: 'Çikolatalı Kruvasan', type: 'food', price: 55, heal: 14, bites: 3, icon: '🥐', desc: 'Taze ambalajlı kruvasan', colors: [0xd97706, 0x451a03] },
      { id: 'market_rainbow', name: 'Mini Gökkuşağı Kek', type: 'food', price: 85, heal: 18, bites: 3, icon: '🌈', desc: 'Ambalajlı renkli pasta dilimi', colors: [0xef4444, 0xfacc15, 0x3b82f6] },
      { id: 'cold_coffee_can', name: 'Soğuk Latte Bardak', type: 'coffee', price: 60, heal: 12, sips: 3, icon: '🧊', desc: 'Pipetli soğuk kahve', cupColor: 0x1e293b, liqColor: 0xb48458 },
      { id: 'fruit_juice', name: 'Şeftali Meyve Suyu', type: 'coffee', price: 40, heal: 10, sips: 3, icon: '🍑', desc: 'Soğuk paket içecek', cupColor: 0xf97316, liqColor: 0xfdba74 }
    ]
  },
  baklava: {
    title: '🍯 GAZİANTEP BAKLAVACISI & TATLILAR',
    accent: '#eab308',
    isBaklava: true,
    items: [
      { id: 'fistikli_baklava', name: 'Fıstıklı Baklava', type: 'food', price: 35, isBaklavaSlice: true, defaultSlices: 4, icon: '🍯', desc: '40 kat ince yufka & bol Antep fıstığı (Dilim seç)', colors: [0xd97706, 0x22c55e, 0xfbbf24] },
      { id: 'sobiyet', name: 'Kaymaklı Şöbiyet', type: 'food', price: 40, isBaklavaSlice: true, defaultSlices: 4, icon: '🥧', desc: 'Taze manda kaymağı & fıstık dolgulu (Dilim seç)', colors: [0xf59e0b, 0xfef3c7, 0x16a34a] },
      { id: 'soguk_baklava', name: 'Sütlü Soğuk Baklava', type: 'food', price: 42, isBaklavaSlice: true, defaultSlices: 4, icon: '🥛', desc: 'Çikolata tozlu hafif sütlü baklava (Dilim seç)', colors: [0x78350f, 0xf8fafc, 0x22c55e] },
      { id: 'havuc_dilimi', name: 'Havuç Dilimi Baklava', type: 'food', price: 55, isBaklavaSlice: true, defaultSlices: 2, icon: '🔺', desc: 'Çıtır büyük boy Antep havuç dilimi (Dilim seç)', colors: [0xd97706, 0x15803d, 0xfde047] },
      { id: 'cay_baklava', name: 'Demli Rize Çayı', type: 'coffee', price: 25, heal: 10, sips: 4, icon: '🍵', desc: 'Sıcak ince belli lezzet eşlikçisi', cupColor: 0xb91c1c, liqColor: 0x7f1d1d },
      { id: 'turk_kahvesi_b', name: 'Köpüklü Türk Kahvesi', type: 'coffee', price: 45, heal: 14, sips: 3, icon: '☕', desc: 'Baklava yanına bol köpüklü sade/orta', cupColor: 0x78350f, liqColor: 0x2c1608 }
    ]
  },
  ayakkabi: {
    title: '👟 AYAKKABI & SNEAKER MAĞAZASI',
    accent: '#0284c7',
    items: [
      { id: 'sneaker_run', name: 'Koşu Sneaker Pro', type: 'retail', retailKind: 'shoe', price: 420, heal: 0, bites: 1, icon: '👟', desc: 'Hava tabanlı hafif koşu ayakkabısı', colors: [0x0284c7, 0xf8fafc, 0x38bdf8] },
      { id: 'leather_boot', name: 'Deri Kışlık Bot', type: 'retail', retailKind: 'shoe', price: 580, heal: 0, bites: 1, icon: '🥾', desc: 'Su geçirmez hakiki nubuk deri bot', colors: [0x78350f, 0x451a03, 0x92400e] },
      { id: 'daily_sport', name: 'Günlük Spor Ayakkabı', type: 'retail', retailKind: 'shoe', price: 360, heal: 0, bites: 1, icon: '👟', desc: 'Beyaz tabanlı şık şehir sneakerı', colors: [0xe2e8f0, 0x0f172a, 0x94a3b8] },
      { id: 'basket_shoe', name: 'Basketbol Ayakkabısı', type: 'retail', retailKind: 'shoe', price: 510, heal: 0, bites: 1, icon: '🏀', desc: 'Yüksek bilek destekli salon ayakkabısı', colors: [0xdc2626, 0x0f172a, 0xfacc15] },
      { id: 'classic_loafer', name: 'Klasik Süet Loafer', type: 'retail', retailKind: 'shoe', price: 460, heal: 0, bites: 1, icon: '👞', desc: 'Resmi davetler için İtalyan kesim', colors: [0x1e293b, 0x713f12, 0x0f172a] }
    ]
  },
  oyuncak: {
    title: '🧸 RENKLİ OYUNCAKÇI',
    accent: '#ec4899',
    items: [
      { id: 'plush_bear', name: 'Peluş Ayıcık XL', type: 'retail', retailKind: 'toy', price: 140, heal: 0, bites: 1, icon: '🧸', desc: 'Yumuşacık fiyonklu oyuncak ayı', colors: [0xd97706, 0xec4899, 0xfef3c7] },
      { id: 'rc_car', name: 'Uzaktan Kumandalı Araba', type: 'retail', retailKind: 'toy', price: 320, heal: 0, bites: 1, icon: '🏎️', desc: 'Yüksek hızlı şarjlı drift aracı', colors: [0xef4444, 0xfacc15, 0x0f172a] },
      { id: 'block_set', name: 'Yapı Blokları Seti (240 Parça)', type: 'retail', retailKind: 'toy', price: 260, heal: 0, bites: 1, icon: '🧱', desc: 'Renkli şehir kurma küp blokları', colors: [0x3b82f6, 0xef4444, 0x22c55e, 0xfacc15] },
      { id: 'hero_fig', name: 'Süper Kahraman Figür', type: 'retail', retailKind: 'toy', price: 190, heal: 0, bites: 1, icon: '🦸', desc: 'Eklem hareketli koleksiyon figürü', colors: [0x2563eb, 0xdc2626, 0xfbbf24] },
      { id: 'board_game', name: 'Renkli Aile Masa Oyunu', type: 'retail', retailKind: 'toy', price: 220, heal: 0, bites: 1, icon: '🎲', desc: 'Strateji ve zeka kutu oyunu', colors: [0xa855f7, 0x06b6d4, 0xfacc15] }
    ]
  },
  giyim: {
    title: '👕 MODA & GİYİM BUTİĞİ',
    accent: '#7c3aed',
    items: [
      { id: 'oversize_hoodie', name: 'Oversize Hoodie', type: 'retail', retailKind: 'clothes', price: 290, heal: 0, bites: 1, icon: '🧥', desc: 'Kalın 3 iplik pamuk kapüşonlu', colors: [0x7c3aed, 0xf8fafc, 0x1e293b] },
      { id: 'denim_jacket', name: 'Vintage Kot Ceket', type: 'retail', retailKind: 'clothes', price: 440, heal: 0, bites: 1, icon: '👕', desc: 'Yıkanmış indigo denim ceket', colors: [0x1d4ed8, 0x60a5fa, 0xf59e0b] },
      { id: 'cotton_tee', name: 'Pamuklu Tasarım Tişört', type: 'retail', retailKind: 'clothes', price: 160, heal: 0, bites: 1, icon: '👚', desc: 'Nefes alan %100 organik pamuk', colors: [0xf8fafc, 0x0f172a, 0x94a3b8] },
      { id: 'track_suit', name: 'Spor Eşofman Takımı', type: 'retail', retailKind: 'clothes', price: 310, heal: 0, bites: 1, icon: '👖', desc: 'Esnek antrenman & günlük takım', colors: [0x0f172a, 0x22c55e, 0xe2e8f0] }
    ]
  },
  elektronik: {
    title: '💻 TEKNOLOJİ & ELEKTRONİK',
    accent: '#2563eb',
    items: [
      { id: 'wireless_hp', name: 'Kablosuz ANC Kulaklık', type: 'retail', retailKind: 'tech', price: 480, heal: 0, bites: 1, icon: '🎧', desc: 'Aktif gürültü engelleme & 40 saat pil', colors: [0x1e293b, 0x38bdf8, 0x94a3b8] },
      { id: 'smart_watch', name: 'Akıllı Titanyum Saat', type: 'retail', retailKind: 'tech', price: 650, heal: 0, bites: 1, icon: '⌚', desc: 'OLED ekranlı GPS spor saati', colors: [0x0f172a, 0x3b82f6, 0x22c55e] },
      { id: 'mech_kb', name: 'RGB Mekanik Klavye', type: 'retail', retailKind: 'tech', price: 520, heal: 0, bites: 1, icon: '⌨️', desc: 'Red switch alüminyum kasa klavye', colors: [0x1e1b4b, 0xec4899, 0x38bdf8] },
      { id: 'powerbank_20k', name: 'Powerbank 20.000mAh', type: 'retail', retailKind: 'tech', price: 240, heal: 0, bites: 1, icon: '🔋', desc: 'Hızlı şarj USB-C taşınabilir pil', colors: [0x334155, 0x22c55e, 0xf8fafc] }
    ]
  },
  kitap: {
    title: '📚 KİTABEVİ & KIRTASİYE',
    accent: '#0f766e',
    items: [
      { id: 'scifi_novel', name: 'Bilim Kurgu Romanı', type: 'retail', retailKind: 'book', price: 95, heal: 0, bites: 1, icon: '📖', desc: 'Çok satan uzay operası özel baskı', colors: [0x0f766e, 0xfef3c7, 0x38bdf8] },
      { id: 'comic_vol', name: 'Çizgi Roman Koleksiyon Cildi', type: 'retail', retailKind: 'book', price: 110, heal: 0, bites: 1, icon: '📓', desc: 'Renkli kuşe kağıt sert kapak', colors: [0xe11d48, 0xfacc15, 0x1e293b] },
      { id: 'sketch_pad', name: 'Tasarım Eskiz Defteri', type: 'retail', retailKind: 'book', price: 80, heal: 0, bites: 1, icon: '📒', desc: '160g asitsiz çizim sayfaları', colors: [0xd97706, 0xf8fafc, 0x451a03] },
      { id: 'fountain_pen', name: 'Dolma Kalem Hediye Seti', type: 'retail', retailKind: 'book', price: 150, heal: 0, bites: 1, icon: '✒️', desc: 'Altın uçlu kutulu imza kalemi', colors: [0x0f172a, 0xeab308, 0xf8fafc] }
    ]
  },
  mucevher_shop: {
    title: '💎 MÜCEVHER & SAAT BUTİĞİ',
    accent: '#ca8a04',
    items: [
      { id: 'gold_necklace', name: '18 Ayar Altın Kolye', type: 'retail', retailKind: 'jewelry', price: 1250, heal: 0, bites: 1, icon: '📿', desc: 'Sertifikalı kadife kutulu zarif kolye', colors: [0xfacc15, 0x78350f, 0xfef08a] },
      { id: 'silver_ring', name: 'Safir Taşlı Gümüş Yüzük', type: 'retail', retailKind: 'jewelry', price: 480, heal: 0, bites: 1, icon: '💍', desc: '925 ayar el işçiliği yüzük', colors: [0xe2e8f0, 0x2563eb, 0x94a3b8] },
      { id: 'lux_watch', name: 'Kronograf Lüks Kol Saati', type: 'retail', retailKind: 'jewelry', price: 1850, heal: 0, bites: 1, icon: '⌚', desc: 'Safir cam otomatik mekanizma', colors: [0xca8a04, 0x0f172a, 0xf8fafc] }
    ]
  },
  kozmetik: {
    title: '💄 KOZMETİK & PARFÜMERİ',
    accent: '#db2777',
    items: [
      { id: 'wood_perfume', name: 'Odunsu & Amber Parfüm', type: 'retail', retailKind: 'cosmetic', price: 390, heal: 0, bites: 1, icon: '🧴', desc: '100ml kalıcı niş parfüm şişesi', colors: [0xdb2777, 0xfde68a, 0x1e293b] },
      { id: 'hydra_set', name: 'Nemlendirici Bakım Seti', type: 'retail', retailKind: 'cosmetic', price: 260, heal: 0, bites: 1, icon: '✨', desc: 'Gece serumu ve yüz kremi kutusu', colors: [0xf472b6, 0xf8fafc, 0x38bdf8] },
      { id: 'soap_box', name: 'Doğal Sabun Paketi', type: 'retail', retailKind: 'cosmetic', price: 120, heal: 0, bites: 1, icon: '🧼', desc: 'Lavanta ve zeytinyağlı el yapımı', colors: [0xa855f7, 0x22c55e, 0xfef3c7] }
    ]
  },
  eczane: {
    title: '💊 ECZANE & SAĞLIK',
    accent: '#dc2626',
    items: [
      { id: 'vit_pack', name: 'Multivitamin Takviyesi', type: 'food', price: 85, heal: 35, bites: 2, icon: '💊', desc: 'C + D3 bağışıklık ve enerji desteği', colors: [0xf97316, 0xf8fafc, 0xdc2626] },
      { id: 'first_aid', name: 'İlk Yardım Sağlık Kiti', type: 'food', price: 150, heal: 65, bites: 1, icon: '🩹', desc: 'Tam donanımlı acil can yenileme seti', colors: [0xdc2626, 0xf8fafc, 0xef4444] },
      { id: 'herbal_drop', name: 'Okaliptüs Bitki Pastili', type: 'food', price: 55, heal: 20, bites: 3, icon: '🌿', desc: 'Ferahlatıcı boğaz & nefes pastili', colors: [0x16a34a, 0x86efac, 0xf8fafc] }
    ]
  },
  mobilya: {
    title: '🛋️ EV DEKOR & MOBİLYA',
    accent: '#92400e',
    items: [
      { id: 'desk_lamp', name: 'Tasarım Masa Lambası', type: 'retail', retailKind: 'home', price: 280, heal: 0, bites: 1, icon: '🛋️', desc: 'Sıcak LED pirinç ayaklı abajur', colors: [0xfbbf24, 0x78350f, 0xf8fafc] },
      { id: 'decor_vase', name: 'Seramik Sanat Vazosu', type: 'retail', retailKind: 'home', price: 190, heal: 0, bites: 1, icon: '🏺', desc: 'El sırlı minimalist salon vazosu', colors: [0x0f766e, 0xe2e8f0, 0xd97706] },
      { id: 'velvet_pillow', name: 'Kadife Kırlent Seti (2li)', type: 'retail', retailKind: 'home', price: 210, heal: 0, bites: 1, icon: '🛏️', desc: 'Yumuşak dokulu koltuk yastıkları', colors: [0x92400e, 0xf59e0b, 0xfef3c7] }
    ]
  },
  dondurma: {
    title: '🍦 DONDURMA & GELATO',
    accent: '#06b6d4',
    items: [
      { id: 'maras_cup', name: '3 Top Maraş Dondurma', type: 'food', price: 75, heal: 20, bites: 3, icon: '🍨', desc: 'Keçi sütlü klasik dövme dondurma', colors: [0xfef3c7, 0xf43f5e, 0x78350f] },
      { id: 'antep_gelato', name: 'Antep Fıstıklı Gelato', type: 'food', price: 85, heal: 22, bites: 3, icon: '🍦', desc: 'Kavrulmuş fıstık parçacıklı gelato', colors: [0x22c55e, 0x16a34a, 0xfef3c7] },
      { id: 'choco_cone', name: 'Çikolata Soslu Külah', type: 'food', price: 65, heal: 18, bites: 3, icon: '🍫', desc: 'Kıtır kornet & Belçika çikolatası', colors: [0x451a03, 0xd97706, 0xfef3c7] }
    ]
  },
  pastane: {
    title: '🧁 PASTANE & FIRIN',
    accent: '#f43f5e',
    items: [
      { id: 'cilek_tart', name: 'Çilekli Taze Tart', type: 'food', price: 95, heal: 24, bites: 3, icon: '🍓', desc: 'Pastacı kremalı çıtır tart', colors: [0xf43f5e, 0xfef3c7, 0xd97706] },
      { id: 'simit_pogaca', name: 'Sıcak Simit & Kaşarlı Poğaça', type: 'food', price: 50, heal: 16, bites: 3, icon: '🥨', desc: 'Fırından yeni çıkmış susamlı set', colors: [0xd97706, 0xfbbf24, 0x78350f] },
      { id: 'ekler_box', name: 'Çikolatalı Ekler Kutusu', type: 'food', price: 120, heal: 28, bites: 4, icon: '🍩', desc: '6 adet kremalı mini ekler', colors: [0x451a03, 0xfef3c7, 0x92400e] },
      { id: 'pastane_kahve', name: 'Taze Filtre Kahve', type: 'coffee', price: 55, heal: 12, sips: 4, icon: '☕', desc: 'Orta kavrum yumuşak içim', cupColor: 0xbe123c, liqColor: 0x2c1608 }
    ]
  },
  spor: {
    title: '🏋️ SPOR & OUTDOOR MAĞAZASI',
    accent: '#f97316',
    items: [
      { id: 'basket_ball', name: 'Pro Basketbol Topu', type: 'retail', retailKind: 'toy', price: 320, heal: 0, bites: 1, icon: '🏀', desc: 'Salon ve sokak uyumlu resmi boy top', colors: [0xea580c, 0x0f172a, 0xf8fafc] },
      { id: 'run_sneaker', name: 'Karbon Koşu Ayakkabısı', type: 'retail', retailKind: 'shoe', price: 540, heal: 0, bites: 1, icon: '👟', desc: 'Ultra hafif yastıklamalı koşu ayakkabısı', colors: [0xf97316, 0x0f172a, 0x38bdf8] },
      { id: 'gym_bag', name: 'Su Geçirmez Spor Çantası', type: 'retail', retailKind: 'clothes', price: 290, heal: 0, bites: 1, icon: '🎒', desc: 'Ayakkabı bölmeli antrenman çantası', colors: [0x0f172a, 0xf97316, 0x94a3b8] },
      { id: 'sport_flask', name: 'Çelik Sporcu Matarası', type: 'coffee', price: 110, heal: 18, sips: 4, icon: '🥤', desc: 'Elektrolitli soğuk izotonik içecek', cupColor: 0x0f172a, liqColor: 0x38bdf8 },
      { id: 'protein_bar', name: 'Fıstık Ezmeli Protein Bar', type: 'food', price: 65, heal: 22, bites: 2, icon: '🍫', desc: '24g proteinli enerji barı', colors: [0x78350f, 0xd97706, 0xfef3c7] }
    ]
  },
  mexican: {
    title: '🌮 CASA MEXICANA — MEKSİKA MUTFAĞI',
    accent: '#ef4444',
    items: [
      { id: 'tacos_pastor', name: 'Tacos al Pastor (3 Adet)', type: 'food', price: 155, heal: 30, bites: 3, icon: '🌮', desc: 'Ananas, kişniş ve acı salsa soslu mısır taco', colors: [0xfacc15, 0xb91c1c, 0x22c55e] },
      { id: 'mex_burrito', name: 'Tavuklu & Avokadolu Burrito', type: 'food', price: 175, heal: 34, bites: 4, icon: '🌯', desc: 'Siyah fasulye, pirinç ve guacamole dolgulu', colors: [0xfde68a, 0x16a34a, 0xdc2626] },
      { id: 'nachos_guac', name: 'Nachos & Guacamole', type: 'food', price: 130, heal: 26, bites: 4, icon: '🧀', desc: 'Eritilmiş cheddar, jalapeno ve taze avokado', colors: [0xfacc15, 0x22c55e, 0xef4444] },
      { id: 'quesadilla', name: 'Acılı Peynirli Quesadilla', type: 'food', price: 145, heal: 28, bites: 3, icon: '🫓', desc: 'Izgara tortilla arasında baharatlı et & peynir', colors: [0xd97706, 0xfef08a, 0x991b1b] },
      { id: 'churros_choc', name: 'Tarçınlı Churros & Çikolata', type: 'food', price: 95, heal: 20, bites: 3, icon: '🥨', desc: 'Sıcak çikolata soslu çıtır İspanyol tatlısı', colors: [0xd97706, 0x451a03, 0xfde68a] },
      { id: 'agua_fresca', name: 'Limonlu Agua Fresca', type: 'coffee', price: 55, heal: 14, sips: 4, icon: '🍹', desc: 'Naneli serinletici Meksika limonatası', cupColor: 0x16a34a, liqColor: 0x86efac }
    ]
  },
  donut: {
    title: '🍩 DONAT & PASTA KÖŞESİ',
    accent: '#ec4899',
    items: [
      { id: 'd_choco_box', name: 'Çikolatalı Donat', type: 'food', price: 65, heal: 18, bites: 3, icon: '🍩', desc: 'Belçika çikolatası kaplı taze donat', colors: [0xe5b887, 0x451a03, 0xd97706] },
      { id: 'd_straw_box', name: 'Çilekli Donat', type: 'food', price: 65, heal: 18, bites: 3, icon: '🍓', desc: 'Pembe çilek glazürlü renkli donat', colors: [0xe5b887, 0xf472b6, 0xf8fafc] },
      { id: 'd_banana_box', name: 'Muzlu Donat', type: 'food', price: 65, heal: 18, bites: 3, icon: '🍌', desc: 'Sarı muz kremalı yumuşak donat', colors: [0xe5b887, 0xfacc15, 0x78350f] },
      { id: 'd_blue_box', name: 'Yaban Mersinli Donat', type: 'food', price: 70, heal: 20, bites: 3, icon: '🫐', desc: 'Mor yaban mersini soslu özel donat', colors: [0xe5b887, 0x4338ca, 0xe0e7ff] },
      { id: 'd_hot_choc', name: 'Sıcak Çikolata', type: 'coffee', price: 75, heal: 14, sips: 4, icon: '🍫', desc: 'Kremalı sıcak kakao içeceği', cupColor: 0xec4899, liqColor: 0x451a03 }
    ]
  },
  genel: {
    title: '🛍️ MAĞAZA ALIŞVERİŞİ',
    accent: '#38bdf8',
    items: [
      { id: 'gift_pack', name: 'Özel Hediye Paketi', type: 'retail', retailKind: 'toy', price: 180, heal: 0, bites: 1, icon: '🎁', desc: 'Kurdeleli mağaza hediye kutusu', colors: [0x38bdf8, 0xfacc15, 0xf8fafc] },
      { id: 'shop_tote', name: 'Alışveriş Bez Çantası', type: 'retail', retailKind: 'clothes', price: 120, heal: 0, bites: 1, icon: '🛍️', desc: 'AVM özel tasarım bez çanta', colors: [0xf8fafc, 0x0f172a, 0x38bdf8] },
      { id: 'cold_water', name: 'Soğuk Doğal Su', type: 'coffee', price: 25, heal: 10, sips: 3, icon: '💧', desc: 'Buz gibi kaynak suyu', cupColor: 0x0284c7, liqColor: 0xe0f2fe }
    ]
  }
};

function _normTr(str) {
  return String(str || '')
    .replace(/İ/g, 'i').replace(/I/g, 'ı')
    .toLowerCase()
    .replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u')
    .replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c');
}

export function _mapCategory(rawKind = '', name = '', shopType = '') {
  const s = _normTr(shopType);
  if (s) {
    if (s.includes('baklava')) return 'baklava';
    if (s.includes('mexican') || s.includes('meksika') || s.includes('taco')) return 'mexican';
    if (s.includes('donut') || s.includes('donat')) return 'donut';
    if (s.includes('spor') || s.includes('kort') || s.includes('fit') || s.includes('arena')) return 'spor';
    if (s.includes('ayakkabi') || s.includes('shoe')) return 'ayakkabi';
    if (s.includes('oyuncak') || s.includes('toy')) return 'oyuncak';
    if (s.includes('giyim') || s.includes('moda') || s.includes('butik') || s.includes('tisort') || s.includes('jean')) return 'giyim';
    if (s.includes('elektronik') || s.includes('teknoloji') || s.includes('tekno')) return 'elektronik';
    if (s.includes('kitap')) return 'kitap';
    if (s.includes('mucevher') || s.includes('kuyumcu')) return 'mucevher_shop';
    if (s.includes('kozmetik') || s.includes('parfum')) return 'kozmetik';
    if (s.includes('eczane')) return 'eczane';
    if (s.includes('mobilya') || s.includes('dekor')) return 'mobilya';
    if (s.includes('dondurma')) return 'dondurma';
    if (s.includes('pastane') || s.includes('firin')) return 'pastane';
    if (s.includes('kahve') || s.includes('waffle') || s.includes('espresso') || s.includes('starbeans')) return 'cafe';
    if (s.includes('doner') || s.includes('kebap') || s.includes('lahmacun') || s.includes('cigkofte') || s.includes('steak')) return 'doner';
    if (s.includes('burger') || s.includes('pizza') || s.includes('sushi') || s.includes('tavuk') || s.includes('kumpir')) return 'fastfood';
    if (s.includes('corba')) return 'soup';
    if (s.includes('market') || s.includes('bakkal') || s.includes('manav') || s.includes('gross')) return 'market';
  }
  const k = _normTr(rawKind);
  const n = _normTr(name);
  if (k.includes('baklava') || n.includes('baklava') || n.includes('sobiyet') || n.includes('kunefe')) return 'baklava';
  if (k.includes('mexican') || k.includes('meksika') || n.includes('meksika') || n.includes('mexican') || n.includes('taco')) return 'mexican';
  if (k.includes('donut') || k.includes('donat') || n.includes('donut') || n.includes('donat')) return 'donut';
  if (k.includes('spor') || k.includes('kort') || n.includes('spor') || n.includes('kort') || n.includes('arena')) return 'spor';
  if (k.includes('ayakkab') || n.includes('ayakkab') || n.includes('sneaker') || n.includes('bot')) return 'ayakkabi';
  if (k.includes('oyuncak') || n.includes('oyuncak') || n.includes('pelus')) return 'oyuncak';
  if (k.includes('giyim') || k.includes('moda') || k.includes('tisort') || k.includes('jean') || n.includes('giyim') || n.includes('moda') || n.includes('butik') || n.includes('denim')) return 'giyim';
  if (k.includes('elektronik') || k.includes('teknoloji') || n.includes('elektronik') || n.includes('teknoloji') || n.includes('tekno') || n.includes('gaming')) return 'elektronik';
  if (k.includes('kitap') || n.includes('kitap') || n.includes('kirtasiye')) return 'kitap';
  if (k.includes('mucevher') || n.includes('mucevher') || n.includes('kuyumcu') || n.includes('saat')) return 'mucevher_shop';
  if (k.includes('kozmetik') || n.includes('kozmetik') || n.includes('parfum') || n.includes('guzellik')) return 'kozmetik';
  if (k.includes('eczane') || n.includes('eczane')) return 'eczane';
  if (k.includes('mobilya') || n.includes('mobilya') || n.includes('dekor')) return 'mobilya';
  if (k.includes('dondurma') || n.includes('dondurma') || n.includes('gelato') || n.includes('waffle')) return 'dondurma';
  if (k.includes('pastane') || n.includes('pastane') || n.includes('firin')) return 'pastane';
  if (k.includes('kahve') || n.includes('starbeans') || n.includes('kahve') || n.includes('espresso') || n.includes('coffee')) return 'cafe';
  if (k.includes('corba') || n.includes('corba')) return 'soup';
  if (k.includes('doner') || k.includes('kebap') || k.includes('lahmacun') || k.includes('cigkofte') || n.includes('doner') || n.includes('kebap') || n.includes('lahmacun') || n.includes('cig kofte')) return 'doner';
  if (k.includes('burger') || k.includes('pizza') || k.includes('tavuk') || k.includes('kumpir') || k.includes('sushi') || n.includes('burger') || n.includes('pizza') || n.includes('tavuk') || n.includes('kumpir') || n.includes('sushi')) return 'fastfood';
  if (k.includes('market') || k.includes('bakkal') || k.includes('chips') || n.includes('market') || n.includes('bakkal')) return 'market';
  return 'genel';
}
export const mapTakeawayCategory = _mapCategory;

export class TakeawayManager {
  constructor(ctx) {
    this.ctx = ctx; // { scene, camera, voxelWorld, character, cars, handWeapons, getMoney, spendMoney, healPlayer, notify, lockPointer, isInCar, isFirstPerson }
    this.bags = [];     // Envanterdeki tatlı / yiyecekler { ...item, wrapped: true, bitesLeft }
    this.coffees = [];  // Envanterdeki kahveler / içecekler { ...item, sipsLeft, maxSips }

    this.counterOrders = []; // Tezgahta bekleyen 3D paketler { pos, group, bags:[], coffees:[], life }
    this.cart = [];

    // Araç içi veya yürürken aktif tutulan eşyalar
    this.heldCoffee = null; // { ...item, sipsLeft, maxSips, phase:'idle'|'sipping'|'holster', animT, swayAngle }
    this.heldFood = null;   // { ...item, wrapped, bitesLeft, maxBites, phase:'idle'|'biting'|'dropped', animT, dropTimer }
    this.crumpledBagShown = false;
    this.emptyCupInHolder = false;
    this._unpackSeq = null;       // { t, dur, hasFood, hasCoffee }
    this._emptyCupState = null;   // { item, waitTrash: true }
    this._loweringRightHandT = 0; // Sağ el tatlı bitince yumuşakça inme süresi
    this._fpMealGroup = null;     // Birinci şahıs sol/sağ el & cep poşeti grubu
    this._fpLeftArm = null;
    this._fpRightArm = null;
    this._fpBagMesh = null;
    this._fpCoffeeMesh = null;
    this._fpFoodMesh = null;
    this._tossedTrashCups = [];

    // Direksiyon sert dönüş dökülme takibi
    this._sharpSteerTime = 0;
    this._prevSteerSign = 0;
    this._spillLocked = false;
    this._spilledCoffee = null; // { timer }
    this._spilledFood = null;   // { timer, autoRecover }

    // Yürürken bel çantası / termos kılıfı (3. şahıs karakter gövdesinde)
    this._onFootWearGroup = null;
    this._onFootBagMesh = null;
    this._onFootThermosMesh = null;

    // Araç içi dinamik 3D grup (aktif arabaya eklenir)
    this._carAttachTarget = null;
    this._carPropGroup = null;
    this._carMeshes = {};
    this._spillMeshes = [];

    this._lastWarnAt = 0;
    this._menuVenue = null;

    this._createDOM();
    this._ensureOnFootGear();
  }

  _createDOM() {
    if (typeof document === 'undefined') return;
    const oldHud = document.getElementById('takeaway-hud');
    if (oldHud) oldHud.remove();
    this._bagBtn = null;
    this._coffeeBtn = null;
    this._hudEl = null;

    if (!document.getElementById('takeaway-red-warn')) {
      const warn = document.createElement('div');
      warn.id = 'takeaway-red-warn';
      warn.style.cssText = [
        'position:fixed', 'top:62px', 'left:50%', 'transform:translateX(-50%)',
        'z-index:10050', 'padding:7px 14px', 'border-radius:8px',
        'background:rgba(127,29,29,0.92)', 'border:1px solid #f87171',
        'color:#fecaca', 'font:700 12.5px system-ui,sans-serif',
        'pointer-events:none', 'opacity:0', 'transition:opacity 0.25s',
        'box-shadow:0 6px 20px rgba(0,0,0,0.5)', 'white-space:nowrap'
      ].join(';');
      document.body.appendChild(warn);
      this._warnEl = warn;
    }

    if (!document.getElementById('takeaway-menu-ui')) {
      const modal = document.createElement('div');
      modal.id = 'takeaway-menu-ui';
      modal.style.cssText = [
        'position:fixed', 'inset:0', 'z-index:10020', 'display:none',
        'align-items:center', 'justify-content:center',
        'background:rgba(2,6,23,0.68)', 'backdrop-filter:blur(4px)'
      ].join(';');
      modal.innerHTML = `
        <div id="tw-card" style="width:min(760px,94vw);max-height:86vh;display:flex;flex-direction:column;background:#0f172a;border:2px solid #38bdf8;border-radius:16px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,0.8);color:#f8fafc;font-family:system-ui,sans-serif;">
          <div id="tw-header" style="padding:14px 18px;display:flex;justify-content:space-between;align-items:center;background:#1e293b;border-bottom:1px solid #334155;">
            <div>
              <div id="tw-title" style="font-size:17px;font-weight:800;letter-spacing:.3px;">🛍️ PAKET SERVİS</div>
              <div id="tw-sub" style="font-size:12px;color:#94a3b8;">İstediğin tatlıları, yemekleri ve içecekleri seç — tezgâha bırakılacak</div>
            </div>
            <button id="tw-close" type="button" style="background:#334155;color:#fff;border:none;border-radius:8px;padding:6px 12px;font-weight:700;cursor:pointer;">✖ Kapat</button>
          </div>
          <div id="tw-err" style="display:none;padding:7px 16px;background:#7f1d1d;color:#fecaca;font-size:12px;font-weight:700;text-align:center;"></div>
          <div id="tw-grid" style="padding:14px 18px;overflow-y:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(195px,1fr));gap:10px;"></div>
          <div style="padding:12px 18px;background:#1e293b;border-top:1px solid #334155;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
            <div id="tw-cart-info" style="font-size:13px;color:#cbd5e1;">Sepet boş (En fazla 6 paket + 4 kahve)</div>
            <div style="display:flex;gap:8px;align-items:center;">
              <button id="tw-clear" type="button" style="background:#334155;color:#f8fafc;border:none;border-radius:8px;padding:8px 12px;font-weight:700;cursor:pointer;">Temizle</button>
              <button id="tw-submit" type="button" style="background:#16a34a;color:#fff;border:none;border-radius:8px;padding:8px 16px;font-weight:800;cursor:pointer;">🛍️ Paketi Hazırla</button>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
      this._menuEl = modal;

      modal.querySelector('#tw-close').addEventListener('click', () => this.closeMenu());
      modal.querySelector('#tw-clear').addEventListener('click', () => { this.cart = []; this._renderCart(); });
      modal.querySelector('#tw-submit').addEventListener('click', () => this._submitOrder());
      modal.addEventListener('click', (e) => { if (e.target === modal) this.closeMenu(); });
    }

    this._syncHUD();
  }

  _syncHUD() {
    if (this._bagBtn && this._coffeeBtn) {
      const bagCount = this.bags.length + (this.heldFood ? 1 : 0);
      const cofCount = this.coffees.length + (this.heldCoffee ? 1 : 0);
      const bagBadge = this._bagBtn.querySelector('.tw-badge');
      const cofBadge = this._coffeeBtn.querySelector('.tw-badge');
      if (bagBadge) bagBadge.textContent = String(bagCount);
      if (cofBadge) cofBadge.textContent = String(cofCount);
      this._bagBtn.style.opacity = bagCount > 0 ? '1' : '0.68';
      this._coffeeBtn.style.opacity = cofCount > 0 ? '1' : '0.68';
      this._bagBtn.style.borderColor = this.heldFood ? '#facc15' : 'rgba(255,255,255,0.28)';
      this._coffeeBtn.style.borderColor = this.heldCoffee ? '#38bdf8' : 'rgba(255,255,255,0.28)';
    }
    this._syncOnFootGear();
  }

  _showTwoHandRedWarning() {
    if (!this._warnEl) return;
    this._lastWarnAt = performance.now();
    this._warnEl.textContent = 'Üzgünüz, iki elinizi kullanırsanız direksiyonu kontrol edemezsiniz.';
    this._warnEl.style.opacity = '1';
    clearTimeout(this._warnTimer);
    this._warnTimer = setTimeout(() => {
      if (this._warnEl) this._warnEl.style.opacity = '0';
    }, 2600);
  }

  // ── MEKAN & TEZGAH TARAMASI (Market, Kafe, Döner, Waffle, Çorba, Burger, Pizza, Donut) ──
  getNearestCounter(playerPos) {
    if (!playerPos || !this.ctx?.voxelWorld) return null;
    const vw = this.ctx.voxelWorld;
    let best = null, bd = 5.6;

    const test = (x, y, z, name, catKey, hasOrderE = false, extra = null) => {
      const d = Math.hypot(playerPos.x - x, playerPos.z - z);
      if (d < bd && Math.abs(playerPos.y - (y ?? 0.5)) < 4.5) {
        bd = d;
        best = { x, y: y ?? 0.5, z, name, catKey, hasOrderE, ...(extra || {}) };
      }
    };

    for (const c of vw.coffeehouses || []) {
      test(c.counterX, 0.5, c.counterZ, c.name || 'STARBEANS', 'cafe', true);
    }
    for (const v of vw.diningVenues || []) {
      const cp = v.counterPos || { x: v.x, y: 0.5, z: v.z };
      test(cp.x, cp.y, cp.z, v.name || 'RESTORAN', _mapCategory(v.type, v.name, v.shopType), false, { shopType: v.shopType || '' });
    }
    if (vw.bazaarManager?.interactables) {
      for (const it of vw.bazaarManager.interactables) {
        test(it.x, 0.5, it.z, it.label?.replace(/^\[E\]\s*/, '').split(':')[0] || 'ÇARŞI', _mapCategory(it.buyKind, it.label), true);
      }
    }
    for (const rz of vw.robberyZones || []) {
      if (rz.kind === 'bank') continue;
      const cp = rz.counterPos || rz.dropPos;
      if (cp) test(cp.x, cp.y ?? 0.5, cp.z, rz.name || 'MARKET', _mapCategory(rz.kind, rz.name, rz.shopType), false, { shopType: rz.shopType || '', workerRef: rz.workerRef || null });
    }
    return best;
  }

  _getNearestReadyOrder(playerPos) {
    if (!playerPos || !this.counterOrders.length) return null;
    let best = null, bd = 6.2;
    for (const o of this.counterOrders) {
      const d = Math.hypot(playerPos.x - o.pos.x, playerPos.z - o.pos.z);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  _findNearestTrashBin(playerPos, maxDist = 4.0) {
    const bins = this.ctx?.voxelWorld?.trashBins;
    if (!playerPos || !bins || !bins.length) return null;
    let best = null, bd = maxDist;
    for (let i = 0; i < bins.length; i++) {
      const b = bins[i];
      if (Math.abs((b.y ?? 0.5) - playerPos.y) > 4.2) continue;
      const d = Math.hypot(playerPos.x - b.x, playerPos.z - b.z);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  getPrompt(playerPos) {
    if (this.isMenuOpen()) return '';
    if (this.ctx.isInCar && this.ctx.isInCar()) {
      if (this.heldCoffee && this.heldFood) return '[Sol Tık] Kahve Yudumla • [Sağ Tık] Tatlı Isır • [E] Pakete Koy';
      if (this.heldCoffee) return '[Sol Tık] Kahve Yudumla • [E] Bardaklığa/Pakete Koy';
      if (this.heldFood) return '[Sağ Tık] Tatlı Isır • [E] Pakete Koy';
      return '';
    }
    if (this.isHoldingOnFoot() || this._emptyCupState) {
      const nearBin = this._findNearestTrashBin(playerPos, 4.0);
      if (nearBin && (this._emptyCupState || (this.heldCoffee && this.heldCoffee.sipsLeft <= 0))) {
        return '[E] 🗑️ Boş Bardağı En Yakındaki Çöpe At';
      }
      const parts = [];
      if (this.heldCoffee && this.heldCoffee.sipsLeft > 0) parts.push('[Sol Tık] Yudumla');
      else if (this._emptyCupState) parts.push('☕ Bardak bitti — Çöp kutusuna yaklaş [E] at');
      if (this.heldFood && this.heldFood.bitesLeft > 0) parts.push('[Sağ Tık] Isır');
      parts.push('[E] Paketi Kapat (Silahları Aç)');
      return parts.join(' • ');
    }
    const ready = this._getNearestReadyOrder(playerPos);
    const c = this.getNearestCounter(playerPos);
    if (ready && c) return `[E] Hazır Paketi Al (${c.name}) • [R] Yeni Paket Servis`;
    if (ready) return '[E] Hazır Paketi Al';
    if (c) return c.hasOrderE
      ? `[E] Sipariş Ver (${c.name}) • [R] Paket Servis`
      : `[R] Paket Servis (${c.name})`;
    return '';
  }

  isMenuOpen() {
    return !!(this._menuEl && this._menuEl.style.display === 'flex');
  }

  tryOpenMenu(playerPos) {
    const c = this.getNearestCounter(playerPos);
    if (!c) return false;
    this._menuVenue = c;
    this.cart = [];
    this._openMenuUI(c);
    return true;
  }

  _openMenuUI(venue) {
    if (!this._menuEl) return;
    const cat = TAKEAWAY_CATALOG[venue.catKey] || TAKEAWAY_CATALOG.genel;
    this._menuEl.querySelector('#tw-title').textContent = `${cat.title} — ${venue.name}`;
    this._menuEl.querySelector('#tw-card').style.borderColor = cat.accent;
    const grid = this._menuEl.querySelector('#tw-grid');
    grid.innerHTML = '';

    for (const item of cat.items) {
      const card = document.createElement('div');
      card.style.cssText = 'background:#1e293b;border:1px solid #334155;border-radius:12px;padding:10px;display:flex;flex-direction:column;justify-content:space-between;gap:8px;';
      const swatch = (item.colors || [item.cupColor || 0x38bdf8, item.liqColor || 0xfef3c7])
        .slice(0, 4)
        .map(col => `<span style="width:12px;height:12px;border-radius:3px;background:#${col.toString(16).padStart(6, '0')};display:inline-block;border:1px solid rgba(255,255,255,0.2)"></span>`)
        .join('');
      const sliceChoices = item.isBaklavaSlice ? [2, 4, 6, 8, 12] : null;
      let selectedSlices = item.isBaklavaSlice ? (item.defaultSlices || 4) : 1;
      const sliceRowHtml = sliceChoices ? `
        <div class="tw-slice-row" style="display:flex;gap:4px;margin-top:6px;flex-wrap:wrap;align-items:center;">
          <span style="font-size:10px;color:#fcd34d;font-weight:700;">Dilim:</span>
          ${sliceChoices.map(n => `<button type="button" class="tw-slc" data-n="${n}" style="padding:2px 6px;border-radius:5px;border:1px solid ${n === selectedSlices ? '#eab308' : '#475569'};background:${n === selectedSlices ? '#eab308' : '#0f172a'};color:${n === selectedSlices ? '#0f172a' : '#e2e8f0'};font-size:10.5px;font-weight:800;cursor:pointer;">${n}</button>`).join('')}
        </div>` : '';
      const imgUrl = getFoodImage(item.id);
      card.innerHTML = `
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:8px;">
            ${imgUrl ? foodThumbHtml(imgUrl, 54) : `<span style="font-size:24px;">${item.icon}</span>`}
            <span style="display:flex;gap:3px;">${swatch}</span>
          </div>
          <div style="font-weight:800;font-size:13px;color:#f8fafc;">${item.name}</div>
          <div style="font-size:11px;color:#94a3b8;margin-top:2px;">${item.desc}</div>
          ${sliceRowHtml}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;">
          <span class="tw-price" style="font-weight:800;color:#4ade80;font-size:13px;">${item.price * selectedSlices} BR</span>
          <button type="button" class="tw-add" style="background:${cat.accent};color:#fff;border:none;border-radius:7px;padding:5px 10px;font-weight:700;cursor:pointer;font-size:11.5px;">+ Ekle</button>
        </div>
      `;
      if (sliceChoices) {
        const priceEl = card.querySelector('.tw-price');
        card.querySelectorAll('.tw-slc').forEach(btn => {
          btn.addEventListener('click', () => {
            selectedSlices = Number(btn.dataset.n) || 4;
            priceEl.textContent = `${item.price * selectedSlices} BR`;
            card.querySelectorAll('.tw-slc').forEach(b => {
              const act = Number(b.dataset.n) === selectedSlices;
              b.style.background = act ? '#eab308' : '#0f172a';
              b.style.color = act ? '#0f172a' : '#e2e8f0';
              b.style.borderColor = act ? '#eab308' : '#475569';
            });
          });
        });
      }
      card.querySelector('.tw-add').addEventListener('click', () => {
        const curFood = this.cart.filter(x => x.type === 'food' || x.type === 'retail').length + this.bags.length;
        const curCof = this.cart.filter(x => x.type === 'coffee').length + this.coffees.length;
        if ((item.type === 'food' || item.type === 'retail') && curFood >= 6) {
          this.ctx.notify?.('⚠️ En fazla 6 paket/ürün taşıyabilirsin!');
          return;
        }
        if (item.type === 'coffee' && curCof >= 4) {
          this.ctx.notify?.('⚠️ En fazla 4 kahve/içecek taşıyabilirsin!');
          return;
        }
        if (item.isBaklavaSlice) {
          this.cart.push({
            ...item,
            slices: selectedSlices,
            price: item.price * selectedSlices,
            name: `${item.name} (${selectedSlices} Dilim)`,
            bites: Math.min(8, Math.max(2, Math.ceil(selectedSlices / 2))),
            heal: Math.min(60, selectedSlices * 6)
          });
        } else {
          this.cart.push({ ...item });
        }
        this._renderCart();
      });
      grid.appendChild(card);
    }

    this._renderCart();
    this._menuEl.style.display = 'flex';
    if (typeof document !== 'undefined' && document.pointerLockElement && document.exitPointerLock) {
      document.exitPointerLock();
    }
  }

  _renderCart() {
    if (!this._menuEl) return;
    const total = this.cart.reduce((s, it) => s + it.price, 0);
    const bagsCount = this.cart.filter(x => x.type === 'food' || x.type === 'retail').length;
    const cofs = this.cart.filter(x => x.type === 'coffee').length;
    const info = this._menuEl.querySelector('#tw-cart-info');
    info.innerHTML = this.cart.length
      ? `<strong>${bagsCount} Paket/Ürün</strong>, <strong>${cofs} İçecek</strong> • Toplam: <span style="color:#4ade80;font-weight:800">${total} BR</span>`
      : 'Sepet boş (Ürün veya içecek ekle)';
  }

  closeMenu() {
    if (this._menuEl) this._menuEl.style.display = 'none';
    this._menuVenue = null;
    this.ctx.lockPointer?.();
  }

  _submitOrder() {
    const errEl = this._menuEl ? this._menuEl.querySelector('#tw-err') : null;
    if (errEl) errEl.style.display = 'none';
    if (!this.cart.length) {
      if (errEl) { errEl.style.display = 'block'; errEl.textContent = '⚠️ Sepetin boş! Önce en az bir ürünün "+ Ekle" butonuna bas.'; }
      this.ctx.notify?.('⚠️ Önce en az bir tatlı veya kahve ekle!');
      return;
    }
    if (!this._menuVenue) return;
    const total = this.cart.reduce((s, it) => s + it.price, 0);
    if (!this.ctx.spendMoney(total)) {
      if (errEl) { errEl.style.display = 'block'; errEl.textContent = `❌ Yetersiz Börü! (${total} BR gerekli)`; }
      this.ctx.notify?.(`❌ Yetersiz Börü! (${total} BR gerekli)`);
      return;
    }
    if (sound.playMoneySpend) sound.playMoneySpend();
    if (sound.playPaperRustle) sound.playPaperRustle();

    const bags = this.cart.filter(x => x.type === 'food' || x.type === 'retail').map(x => ({ ...x, wrapped: true, bitesLeft: x.bites || 3, maxBites: x.bites || 3 }));
    const coffees = this.cart.filter(x => x.type === 'coffee').map(x => ({ ...x, sipsLeft: x.sips || 4, maxSips: x.sips || 4 }));
    const pos = new THREE.Vector3(this._menuVenue.x, (this._menuVenue.y ?? 0.5) + 0.95, this._menuVenue.z);

    const baklavaItems = bags.filter(x => x.isBaklavaSlice);
    const retailItems = bags.filter(x => x.type === 'retail');
    const totalBaklavaSlices = baklavaItems.reduce((s, x) => s + (x.slices || 4), 0);
    if (baklavaItems.length > 0 && this._menuVenue.workerRef) {
      this._menuVenue.workerRef.cutAnimT = 1.85;
    }

    // Tezgahta 3D paket torbası / şeffaf baklava kutusu / mağaza kutusu & bardak oluştur
    const grp = new THREE.Group();
    grp.position.copy(pos);
    if (baklavaItems.length > 0) {
      const boxMesh = this._buildClearBaklavaBoxMesh(totalBaklavaSlices, baklavaItems[0].colors);
      boxMesh.position.set(coffees.length ? -0.13 : 0, 0.04, 0);
      grp.add(boxMesh);
    } else if (retailItems.length > 0) {
      const retMesh = this._buildRetailBoxMesh(retailItems[0].colors);
      retMesh.position.set(coffees.length ? -0.12 : 0, 0.11, 0);
      grp.add(retMesh);
    } else if (bags.length > 0) {
      const bagMesh = this._buildPaperBagMesh(false);
      bagMesh.position.set(coffees.length ? -0.11 : 0, 0.14, 0);
      grp.add(bagMesh);
    }
    if (coffees.length > 0) {
      const cup = this._buildCoffeeCupMesh(coffees[0]);
      cup.position.set(bags.length ? 0.13 : 0, 0.11, 0);
      grp.add(cup);
    }
    this.ctx.scene.add(grp);
    this.counterOrders.push({ pos, group: grp, bags, coffees, life: 120 });

    if (baklavaItems.length > 0) {
      this.ctx.notify?.(`🍯 Usta ${totalBaklavaSlices} dilim baklavayı kesip şeffaf plastik kutuya koydu! [E] ile al.`);
    } else if (retailItems.length > 0) {
      this.ctx.notify?.('🛍️ Siparişin şık kutuya paketlendi! [E] ile teslim al.');
    } else {
      this.ctx.notify?.('🛍️ Paket servisin tezgâha kondu! [E] ile teslim al.');
    }
    this.closeMenu();
  }

  tryInteract(playerPos) {
    // 1. Boş bardak varken çöp kutusunun yanındaysak çöpe at!
    if ((this._emptyCupState || (this.heldCoffee && this.heldCoffee.sipsLeft <= 0)) && !this.ctx.isInCar?.()) {
      const bin = this._findNearestTrashBin(playerPos, 4.0);
      if (bin) {
        this._throwEmptyCupIntoBin(bin);
        return true;
      }
    }
    // 2. Yürürken elde yemek/içecek varsa cebine/kılıfına kapat (silah kilidi açılır)
    if (this.isHoldingOnFoot() || this._emptyCupState || this._unpackSeq) {
      this._stowOnFoot();
      return true;
    }
    // 3. Tezgahta bekleyen hazır paketi al
    const ready = this._getNearestReadyOrder(playerPos);
    if (!ready) return false;

    for (const b of ready.bags) this.bags.push(b);
    for (const c of ready.coffees) this.coffees.push(c);
    this.ctx.scene.remove(ready.group);
    const idx = this.counterOrders.indexOf(ready);
    if (idx !== -1) this.counterOrders.splice(idx, 1);

    if (sound.playPaperRustle) sound.playPaperRustle();
    this._syncHUD();
    this.ctx.notify?.('🛍️ Paket envanterine alındı! [I] Envanter > Paket & Kahve veya Çantam üzerinden çıkarıp yiyebilirsin.');
    return true;
  }

  // ── 3D MODEL YAPICILARI ──
  _buildCoffeeCupMesh(item) {
    const g = new THREE.Group();
    const cupCol = item?.cupColor || 0x00704a;
    const liqCol = item?.liqColor || 0x5c3317;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.032, 0.13, 14), new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
    body.position.y = 0.065;
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.036, 0.062, 14), new THREE.MeshLambertMaterial({ color: cupCol }));
    sleeve.position.y = 0.062;
    const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.030, 0.10, 12), new THREE.MeshLambertMaterial({ color: liqCol }));
    liquid.position.y = 0.060;
    liquid.name = 'liquid';
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.018, 14), new THREE.MeshLambertMaterial({ color: 0x1e293b }));
    lid.position.y = 0.135;
    lid.name = 'lid';
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.014, 8), new THREE.MeshLambertMaterial({ color: 0x0f172a }));
    rim.position.set(0.025, 0.146, 0);
    lid.add(rim);
    g.add(body, sleeve, liquid, lid);
    return g;
  }

  _buildClearBaklavaBoxMesh(sliceCount = 4, colors = [0xd97706, 0x22c55e, 0xfbbf24]) {
    const g = new THREE.Group();
    const count = Math.max(1, Math.min(12, Math.round(sliceCount)));
    const cols = count <= 2 ? count : count <= 6 ? 3 : 4;
    const rows = Math.ceil(count / cols);
    const boxW = Math.max(0.18, cols * 0.068 + 0.04);
    const boxD = Math.max(0.14, rows * 0.064 + 0.04);
    const boxH = 0.065;

    // İçi dışarıdan net görünen şeffaf plastik kap & kapak
    const clearPlastic = new THREE.MeshPhongMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.24,
      shininess: 95,
      specular: 0xffffff,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const baseTray = new THREE.Mesh(new THREE.BoxGeometry(boxW, 0.01, boxD), clearPlastic);
    baseTray.position.y = 0.005;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(boxW, boxH, boxD), clearPlastic);
    shell.position.y = boxH * 0.5 + 0.005;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(boxW + 0.01, 0.012, boxD + 0.01), clearPlastic);
    lid.position.y = boxH + 0.01;
    const rim = new THREE.Mesh(
      new THREE.BoxGeometry(boxW + 0.012, 0.006, boxD + 0.012),
      new THREE.MeshLambertMaterial({ color: 0xeab308, transparent: true, opacity: 0.55 })
    );
    rim.position.y = boxH + 0.002;
    g.add(baseTray, shell, lid, rim);

    const filoMat = new THREE.MeshLambertMaterial({ color: colors[0] || 0xd97706 });
    const syrupMat = new THREE.MeshLambertMaterial({ color: colors[2] || 0xfbbf24 });
    const pistachioMat = new THREE.MeshLambertMaterial({ color: colors[1] || 0x22c55e });
    for (let i = 0; i < count; i++) {
      const c = i % cols;
      const r = Math.floor(i / cols);
      const sx = (c - (cols - 1) * 0.5) * 0.062;
      const sz = (r - (rows - 1) * 0.5) * 0.058;
      const slice = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.030, 0.048), filoMat);
      slice.position.set(sx, 0.025, sz);
      const topGlaze = new THREE.Mesh(new THREE.BoxGeometry(0.050, 0.006, 0.046), syrupMat);
      topGlaze.position.set(sx, 0.042, sz);
      const nut = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.006, 0.022), pistachioMat);
      nut.position.set(sx, 0.047, sz);
      g.add(slice, topGlaze, nut);
    }
    g.userData = { isClearBaklavaBox: true, sliceCount: count };
    return g;
  }

  _buildRetailBoxMesh(colors = [0x0284c7, 0xf8fafc]) {
    const g = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.12, 0.13),
      new THREE.MeshLambertMaterial({ color: colors[0] || 0x0284c7 })
    );
    box.position.y = 0.06;
    const ribbon = new THREE.Mesh(
      new THREE.BoxGeometry(0.186, 0.025, 0.136),
      new THREE.MeshLambertMaterial({ color: colors[1] || 0xf8fafc })
    );
    ribbon.position.y = 0.11;
    g.add(box, ribbon);
    return g;
  }

  _buildPaperBagMesh(crumpled = false) {
    const g = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ color: 0xb08968 });
    const darkKraft = new THREE.MeshLambertMaterial({ color: 0x8d6748 });
    if (crumpled) {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.055, 0), mat);
      m.scale.set(1.25, 0.72, 0.95);
      const m2 = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.03, 0.04), darkKraft);
      m2.rotation.set(0.4, 0.7, 0.2);
      g.add(m, m2);
      return g;
    }
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.08), mat);
    bag.position.y = 0.08;
    const fold = new THREE.Mesh(new THREE.BoxGeometry(0.114, 0.024, 0.084), darkKraft);
    fold.position.y = 0.155;
    const hL = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.005, 6, 10, Math.PI), darkKraft);
    hL.position.set(0, 0.168, 0.032);
    const hR = hL.clone();
    hR.position.z = -0.032;
    g.add(bag, fold, hL, hR);
    return g;
  }

  _buildDessertMesh(item) {
    const g = new THREE.Group();
    const cols = item?.colors || [0xd97706, 0xfef3c7, 0xe11d48];
    const edible = new THREE.Group();
    edible.name = 'edible';
    if (item?.id === 'rainbow_cake' || item?.id === 'market_rainbow') {
      const layerH = 0.016;
      cols.forEach((c, idx) => {
        const sl = new THREE.Mesh(new THREE.BoxGeometry(0.10, layerH, 0.075), new THREE.MeshLambertMaterial({ color: c }));
        sl.position.y = 0.01 + idx * layerH;
        edible.add(sl);
      });
    } else if (item?.id === 'triangle_cake' || (item?.id || '').includes('cheesecake') || item?.id === 'tiramisu') {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.018, 3), new THREE.MeshLambertMaterial({ color: cols[0] }));
      base.position.y = 0.01;
      const mid = new THREE.Mesh(new THREE.CylinderGeometry(0.063, 0.065, 0.042, 3), new THREE.MeshLambertMaterial({ color: cols[1] || 0xfef3c7 }));
      mid.position.y = 0.04;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.012, 3), new THREE.MeshLambertMaterial({ color: cols[2] || 0xe11d48 }));
      top.position.y = 0.066;
      edible.add(base, mid, top);
    } else if ((item?.id || '').includes('durum')) {
      const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.030, 0.16, 10), new THREE.MeshLambertMaterial({ color: cols[0] }));
      wrap.rotation.z = Math.PI / 2;
      wrap.position.y = 0.032;
      const meat = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.166, 8), new THREE.MeshLambertMaterial({ color: cols[1] || 0x7c2d12 }));
      meat.rotation.z = Math.PI / 2;
      meat.position.y = 0.032;
      edible.add(wrap, meat);
    } else if (item?.id === 'cookie' || item?.id === 'donut_box') {
      const dough = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.022, 12), new THREE.MeshLambertMaterial({ color: cols[0] }));
      dough.position.y = 0.014;
      edible.add(dough);
      for (let i = 0; i < 4; i++) {
        const chip = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.012, 0.014), new THREE.MeshLambertMaterial({ color: cols[1] || 0x3b180b }));
        const a = (i / 4) * Math.PI * 2;
        chip.position.set(Math.cos(a) * 0.028, 0.026, Math.sin(a) * 0.028);
        edible.add(chip);
      }
    } else {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.046, 0.075), new THREE.MeshLambertMaterial({ color: cols[0] }));
      body.position.y = 0.026;
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.090, 0.014, 0.070), new THREE.MeshLambertMaterial({ color: cols[1] || 0xfef3c7 }));
      top.position.y = 0.054;
      edible.add(body, top);
    }

    const foil = new THREE.Mesh(
      new THREE.BoxGeometry(0.115, 0.075, 0.095),
      new THREE.MeshLambertMaterial({ color: 0xfef3c7, transparent: true, opacity: 0.72 })
    );
    foil.position.y = 0.038;
    foil.name = 'wrapper';
    foil.visible = !!item?.wrapped;
    g.add(edible, foil);
    return g;
  }

  // ── YÜRÜRKEN BEL TERMOSU & ÇAPRAZ ÇANTA (3. ŞAHIS — SİLAHLARI ENGELLEMEZ) ──
  _ensureOnFootGear() {
    const ch = this.ctx?.character;
    if (!ch || !ch.torso || this._onFootWearGroup) return;
    const grp = new THREE.Group();

    // Sağ kalçada yalıtımlı termos kılıfı
    const holster = new THREE.Group();
    holster.position.set(0.28, -0.26, 0.02);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.20, 10), new THREE.MeshLambertMaterial({ color: 0x0f172a }));
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.052, 0.22, 10), new THREE.MeshLambertMaterial({ color: 0x00704a }));
    mug.position.y = 0.04;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.03, 10), new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }));
    cap.position.y = 0.16;
    holster.add(sleeve, mug, cap);
    holster.visible = false;

    // Sırtta çapraz kurye / paket taşıma çantası
    const pack = new THREE.Group();
    pack.position.set(0, -0.05, -0.22);
    const bagBody = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.34, 0.14), new THREE.MeshLambertMaterial({ color: 0x92400e }));
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.08, 0.15), new THREE.MeshLambertMaterial({ color: 0xb45309 }));
    flap.position.y = 0.14;
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.56, 0.36), new THREE.MeshLambertMaterial({ color: 0x1e293b }));
    strap.rotation.z = 0.55;
    strap.position.set(0.02, 0.06, 0.12);
    pack.add(bagBody, flap, strap);
    pack.visible = false;

    grp.add(holster, pack);
    ch.torso.add(grp);
    this._onFootWearGroup = grp;
    this._onFootThermosMesh = holster;
    this._onFootBagMesh = pack;
  }

  _syncOnFootGear() {
    this._ensureOnFootGear();
    if (!this._onFootWearGroup) return;
    const inCar = !!(this.ctx.isInCar && this.ctx.isInCar());
    const fp = !!(this.ctx.isFirstPerson && this.ctx.isFirstPerson());
    this._onFootWearGroup.visible = !inCar && !fp;
    if (this._onFootThermosMesh) this._onFootThermosMesh.visible = this.coffees.length > 0;
    if (this._onFootBagMesh) this._onFootBagMesh.visible = this.bags.length > 0;
  }

  isHoldingOnFoot() {
    if (this.ctx.isInCar && this.ctx.isInCar()) return false;
    return !!(this.heldCoffee || this.heldFood);
  }

  isWeaponsLocked() {
    if (this.ctx.isInCar && this.ctx.isInCar()) return false;
    return !!(this.isHoldingOnFoot() || this._unpackSeq || this._emptyCupState || this._loweringRightHandT > 0);
  }

  _inferDrinkVisuals(name = '', icon = '') {
    const n = _normTr(name);
    if (n.includes('ayran') || n.includes('sut')) return { cupColor: 0x2563eb, liqColor: 0xf8fafc, icon: '🥛', sips: 3 };
    if (n.includes('limonata') || n.includes('portakal')) return { cupColor: 0xf59e0b, liqColor: 0xfef08a, icon: '🍋', sips: 4 };
    if (n.includes('cay')) return { cupColor: 0xb91c1c, liqColor: 0x7f1d1d, icon: '🍵', sips: 4 };
    if (n.includes('kola') || n.includes('soda') || n.includes('gazoz')) return { cupColor: 0xdc2626, liqColor: 0x1c0d07, icon: '🥤', sips: 4 };
    if (n.includes('salgam')) return { cupColor: 0x991b1b, liqColor: 0x450a0a, icon: '🥤', sips: 3 };
    if (n.includes('matcha')) return { cupColor: 0x15803d, liqColor: 0x4ade80, icon: '🍵', sips: 4 };
    if (n.includes('beyaz') || n.includes('milk')) return { cupColor: 0x0f766e, liqColor: 0xfef9c3, icon: icon || '🥛', sips: 4 };
    return { cupColor: 0x00704a, liqColor: 0x451a03, icon: icon || '☕', sips: 4 };
  }

  _buildBiteableFoodMesh(item) {
    const g = new THREE.Group();
    const cols = item?.colors || [0xd97706, 0xfef3c7, 0xe11d48];
    const edible = new THREE.Group();
    edible.name = 'edible';
    const maxBites = Math.max(2, item?.maxBites || item?.bites || 4);
    const id = item?.id || '';
    const nm = _normTr(item?.name || '');

    const addBite = (idx, mesh) => {
      mesh.name = `bite_${idx}`;
      edible.add(mesh);
    };

    if (id === 'rainbow_cake' || id === 'market_rainbow' || nm.includes('gokkusagi')) {
      for (let i = 0; i < maxBites; i++) {
        const sub = new THREE.Group();
        const xOff = (i - (maxBites - 1) * 0.5) * (0.10 / maxBites);
        cols.forEach((c, l) => {
          const sl = new THREE.Mesh(
            new THREE.BoxGeometry(0.10 / maxBites, 0.014, 0.075),
            new THREE.MeshLambertMaterial({ color: c })
          );
          sl.position.set(xOff, 0.01 + l * 0.014, 0);
          sub.add(sl);
        });
        addBite(i, sub);
      }
    } else if (id === 'triangle_cake' || id.includes('cheesecake') || id === 'tiramisu' || nm.includes('pasta') || nm.includes('cheesecake') || nm.includes('tiramisu') || nm.includes('pizza')) {
      for (let i = 0; i < maxBites; i++) {
        const sub = new THREE.Group();
        const t = i / maxBites;
        const t2 = (i + 1) / maxBites;
        const z0 = THREE.MathUtils.lerp(-0.055, 0.055, t);
        const z1 = THREE.MathUtils.lerp(-0.055, 0.055, t2);
        const zMid = (z0 + z1) * 0.5;
        const sliceLen = Math.max(0.018, z1 - z0);
        const wFactor = THREE.MathUtils.lerp(0.32, 1.0, (t + t2) * 0.5);
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.095 * wFactor, 0.016, sliceLen), new THREE.MeshLambertMaterial({ color: cols[0] }));
        base.position.set(0, 0.01, zMid);
        const mid = new THREE.Mesh(new THREE.BoxGeometry(0.092 * wFactor, 0.036, sliceLen), new THREE.MeshLambertMaterial({ color: cols[1] || 0xfef3c7 }));
        mid.position.set(0, 0.036, zMid);
        const top = new THREE.Mesh(new THREE.BoxGeometry(0.090 * wFactor, 0.012, sliceLen), new THREE.MeshLambertMaterial({ color: cols[2] || 0xe11d48 }));
        top.position.set(0, 0.060, zMid);
        sub.add(base, mid, top);
        addBite(i, sub);
      }
    } else if (id.includes('durum') || id.includes('tost') || nm.includes('durum') || nm.includes('iskender') || nm.includes('kebap')) {
      for (let i = 0; i < maxBites; i++) {
        const sub = new THREE.Group();
        const segLen = 0.16 / maxBites;
        const xOff = (i - (maxBites - 1) * 0.5) * segLen;
        const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.030, segLen * 1.04, 10), new THREE.MeshLambertMaterial({ color: cols[0] }));
        wrap.rotation.z = Math.PI / 2;
        wrap.position.set(xOff, 0.032, 0);
        const meat = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, segLen * 1.06, 8), new THREE.MeshLambertMaterial({ color: cols[1] || 0x7c2d12 }));
        meat.rotation.z = Math.PI / 2;
        meat.position.set(xOff, 0.032, 0);
        sub.add(wrap, meat);
        addBite(i, sub);
      }
    } else if (id === 'cookie' || id === 'donut_box' || nm.includes('cookie') || nm.includes('kurabiye') || nm.includes('simit') || nm.includes('donut')) {
      for (let i = 0; i < maxBites; i++) {
        const sub = new THREE.Group();
        const a0 = (i / maxBites) * Math.PI * 2;
        const segAng = (Math.PI * 2) / maxBites;
        const dough = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.024, 8, 1, false, a0, segAng + 0.06), new THREE.MeshLambertMaterial({ color: cols[0] }));
        dough.position.y = 0.015;
        const chip = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.010, 0.014), new THREE.MeshLambertMaterial({ color: cols[1] || 0x3b180b }));
        const am = a0 + segAng * 0.5;
        chip.position.set(Math.sin(am) * 0.028, 0.027, Math.cos(am) * 0.028);
        sub.add(dough, chip);
        addBite(i, sub);
      }
    } else {
      for (let i = 0; i < maxBites; i++) {
        const sub = new THREE.Group();
        const segW = 0.10 / maxBites;
        const xOff = (i - (maxBites - 1) * 0.5) * segW;
        const body = new THREE.Mesh(new THREE.BoxGeometry(segW * 1.03, 0.044, 0.075), new THREE.MeshLambertMaterial({ color: cols[0] }));
        body.position.set(xOff, 0.025, 0);
        const top = new THREE.Mesh(new THREE.BoxGeometry(segW * 1.03, 0.014, 0.072), new THREE.MeshLambertMaterial({ color: cols[1] || 0xfef3c7 }));
        top.position.set(xOff, 0.052, 0);
        sub.add(body, top);
        addBite(i, sub);
      }
    }

    edible.userData.maxBites = maxBites;
    g.add(edible);
    return g;
  }

  _updateBiteableVisual(foodMesh, foodItem) {
    if (!foodMesh || !foodItem) return;
    const edible = foodMesh.getObjectByName('edible');
    if (!edible) return;
    const maxB = edible.userData.maxBites || Math.max(1, foodItem.maxBites || 3);
    const left = Math.max(0, foodItem.bitesLeft ?? maxB);
    const eaten = Math.max(0, maxB - left);
    for (let i = 0; i < maxB; i++) {
      const ch = edible.getObjectByName(`bite_${i}`);
      if (ch) ch.visible = i >= eaten;
    }
    const sc = left <= 0 ? 0.01 : Math.max(0.35, 0.55 + 0.45 * (left / maxB));
    edible.scale.setScalar(sc);
  }

  startOnFootMeal({ foodItem = null, coffeeItem = null, pullBoth = true } = {}) {
    if (this.ctx.isInCar && this.ctx.isInCar()) return false;
    if (this.heldCoffee) { this.coffees.unshift({ ...this.heldCoffee, phase: 'idle', animT: 0 }); this.heldCoffee = null; }
    if (this.heldFood) { this.bags.unshift({ ...this.heldFood, phase: 'idle', animT: 0 }); this.heldFood = null; }
    this._emptyCupState = null;
    this._loweringRightHandT = 0;

    let f = foodItem;
    let c = coffeeItem;
    if (!f && (pullBoth || !c) && this.bags.length) f = this.bags.shift();
    if (!c && (pullBoth || !f) && this.coffees.length) c = this.coffees.shift();
    if (!f && !c) {
      this.ctx.notify?.('🛍️ Çantanda yiyecek veya içecek yok!');
      return false;
    }

    if (f) {
      const maxB = f.maxBites || f.bites || 4;
      this.heldFood = { ...f, wrapped: false, bitesLeft: f.bitesLeft ?? maxB, maxBites: maxB, phase: 'idle', animT: 0 };
    }
    if (c) {
      const maxS = c.maxSips || c.sips || 4;
      this.heldCoffee = { ...c, sipsLeft: c.sipsLeft ?? maxS, maxSips: maxS, fillFrac: c.fillFrac ?? 1, phase: 'idle', animT: 0 };
    }

    this._clearOnFootHeldMesh();
    this._unpackSeq = { t: 0, dur: 1.55, hasFood: !!this.heldFood, hasCoffee: !!this.heldCoffee };
    if (this.ctx.handWeapons) this.ctx.handWeapons.fireHeld = false;
    if (sound.playPaperRustle) sound.playPaperRustle();
    this._syncHUD();
    this.ctx.notify?.('🛍️ Paket cebinden çıkarılıyor — [Sol Tık] İç • [Sağ Tık] Ye • [E] Kapat');
    return true;
  }

  startOnFootMealFromInventoryItem(invItem) {
    if (!invItem || (this.ctx.isInCar && this.ctx.isInCar())) return false;
    const n = _normTr(invItem.name || invItem.id || '');
    const isDrink = invItem.type === 'coffee' || n.includes('limonata') || n.includes('kahve') || n.includes('cay') || n.includes('ayran') || n.includes('kola') || n.includes('su');
    if (isDrink) {
      const vis = this._inferDrinkVisuals(invItem.name, invItem.icon);
      const cof = {
        id: invItem.id || 'inv_drink',
        name: invItem.name || 'İçecek',
        icon: invItem.icon || vis.icon,
        type: 'coffee',
        heal: invItem.heal || 18,
        sips: vis.sips,
        maxSips: vis.sips,
        sipsLeft: vis.sips,
        cupColor: vis.cupColor,
        liqColor: vis.liqColor
      };
      return this.startOnFootMeal({ coffeeItem: cof, foodItem: this.bags.length ? this.bags.shift() : null, pullBoth: false });
    }
    const food = {
      id: invItem.propKind || invItem.id || 'inv_food',
      name: invItem.name || 'Yiyecek',
      icon: invItem.icon || '🥐',
      type: 'food',
      heal: invItem.heal || 24,
      bites: 4,
      maxBites: 4,
      bitesLeft: 4,
      colors: invItem.color ? [parseInt(String(invItem.color).replace('#', ''), 16) || 0xd97706, 0xfef3c7, 0xe11d48] : [0xd97706, 0xfef3c7, 0xe11d48]
    };
    return this.startOnFootMeal({ foodItem: food, coffeeItem: this.coffees.length ? this.coffees.shift() : null, pullBoth: false });
  }

  rotateHeldOnFoot(dx, dy) {
    if (!this.isHoldingOnFoot()) return false;
    this.onFootRotY = (this.onFootRotY || 0) + dx * 0.008;
    this.onFootRotX = THREE.MathUtils.clamp((this.onFootRotX || 0) + dy * 0.008, -Math.PI, Math.PI);
    return true;
  }

  adjustOnFootDist(delta) {
    if (!this.isHoldingOnFoot()) return false;
    this.onFootZoom = THREE.MathUtils.clamp((this.onFootZoom ?? 0.42) + delta, 0.22, 0.72);
    return true;
  }

  _clearOnFootHeldMesh() {
    if (this._fpMealGroup && this._fpMealGroup.parent) {
      this._fpMealGroup.parent.remove(this._fpMealGroup);
    }
    this._fpMealGroup = null;
    this._fpLeftArm = null;
    this._fpRightArm = null;
    this._fpBagMesh = null;
    this._fpCoffeeMesh = null;
    this._fpFoodMesh = null;
    this._fpKey = null;
  }

  _buildFpHandArm(isLeft) {
    const arm = new THREE.Group();
    const sleeveMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
    const skinMat = new THREE.MeshLambertMaterial({ color: 0xf1c27d });
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.068, 0.26), sleeveMat);
    sleeve.position.set(isLeft ? -0.02 : 0.02, -0.03, 0.14);
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.054, 0.075), skinMat);
    palm.position.set(0, -0.01, 0.015);
    arm.add(sleeve, palm);
    return arm;
  }

  _throwEmptyCupIntoBin(bin) {
    const item = this._emptyCupState?.item || this.heldCoffee || { cupColor: 0x00704a, liqColor: 0x1e293b };
    this._emptyCupState = null;
    if (this.heldCoffee && this.heldCoffee.sipsLeft <= 0) this.heldCoffee = null;
    const cam = this.ctx.camera;
    if (cam && this.ctx.scene) {
      const start = cam.position.clone();
      const fwd = new THREE.Vector3();
      cam.getWorldDirection(fwd);
      start.addScaledVector(fwd, 0.45);
      start.y -= 0.18;
      const cup = this._buildCoffeeCupMesh(item);
      const liq = cup.getObjectByName('liquid');
      if (liq) liq.visible = false;
      cup.position.copy(start);
      this.ctx.scene.add(cup);
      this._tossedTrashCups.push({
        mesh: cup,
        start,
        end: new THREE.Vector3(bin.x, (bin.y ?? 0.5) + 0.92, bin.z),
        t: 0,
        dur: 0.42
      });
    }
    if (sound.playPaperRustle) sound.playPaperRustle();
    this._clearOnFootHeldMesh();
    this._syncHUD();
    this.ctx.notify?.('🗑️ Boş bardak en yakındaki çöp kutusuna atıldı!');
  }

  _syncOnFootHeldMesh(dt) {
    const inCar = !!(this.ctx.isInCar && this.ctx.isInCar());
    const cam = this.ctx.camera;
    if (this._loweringRightHandT > 0) {
      this._loweringRightHandT = Math.max(0, this._loweringRightHandT - dt);
    }
    const activeMeal = this.heldCoffee || this.heldFood || this._emptyCupState || this._unpackSeq || this._loweringRightHandT > 0;
    if (inCar || !cam || !activeMeal) {
      this._clearOnFootHeldMesh();
      return;
    }

    const cupItem = this.heldCoffee || this._emptyCupState?.item || null;
    const kindKey = `${cupItem ? `${cupItem.id}_${cupItem.sipsLeft || 0}` : 'noC'}|${this.heldFood ? this.heldFood.id : 'noF'}|${this._emptyCupState ? 'eC' : ''}|${this._loweringRightHandT > 0 ? 'lR' : ''}`;
    if (!this._fpMealGroup || this._fpKey !== kindKey) {
      this._clearOnFootHeldMesh();
      const root = new THREE.Group();
      root.name = 'fpMealGroup';

      const lArm = this._buildFpHandArm(true);
      lArm.position.set(-0.22, -0.17, -0.38);
      if (cupItem) {
        const cup = this._buildCoffeeCupMesh(cupItem);
        cup.scale.setScalar(1.15);
        cup.position.set(0, 0.015, -0.01);
        lArm.add(cup);
        this._fpCoffeeMesh = cup;
      } else {
        lArm.visible = false;
      }

      const rArm = this._buildFpHandArm(false);
      rArm.position.set(0.22, -0.17, -0.38);
      if (this.heldFood) {
        const food = this._buildBiteableFoodMesh(this.heldFood);
        food.scale.setScalar(1.22);
        food.position.set(0, 0.018, -0.015);
        this._updateBiteableVisual(food, this.heldFood);
        rArm.add(food);
        this._fpFoodMesh = food;
      } else if (this._loweringRightHandT <= 0) {
        rArm.visible = false;
      }

      const bag = this._buildPaperBagMesh(false);
      bag.scale.setScalar(1.25);
      bag.visible = false;
      root.add(lArm, rArm, bag);
      cam.add(root);
      this._fpMealGroup = root;
      this._fpLeftArm = lArm;
      this._fpRightArm = rArm;
      this._fpBagMesh = bag;
      this._fpKey = kindKey;
    }

    // Paket çıkarma & açma & cebine koyma animasyonu
    if (this._unpackSeq) {
      const seq = this._unpackSeq;
      seq.t += dt;
      const u = Math.min(1, seq.t / seq.dur);
      if (this._fpBagMesh) {
        this._fpBagMesh.visible = true;
        if (u < 0.32) {
          const p = u / 0.32;
          this._fpBagMesh.position.set(0, THREE.MathUtils.lerp(-0.48, -0.14, p), -0.44);
          this._fpBagMesh.rotation.set(0.18 * (1 - p), 0.12, 0);
        } else if (u < 0.65) {
          const p = (u - 0.32) / 0.33;
          this._fpBagMesh.position.set(0, -0.14, -0.44);
          this._fpBagMesh.rotation.set(0, 0.12, Math.sin(p * Math.PI * 2) * 0.08);
          this._fpBagMesh.scale.set(1.25 + p * 0.16, 1.25, 1.25 + p * 0.18);
        } else {
          const p = (u - 0.65) / 0.35;
          this._fpBagMesh.position.set(THREE.MathUtils.lerp(0, -0.18, p), THREE.MathUtils.lerp(-0.14, -0.58, p), -0.42);
          this._fpBagMesh.rotation.set(-0.35 * p, 0.25 * p, 0.3 * p);
        }
      }
      const handOut = THREE.MathUtils.clamp((u - 0.35) / 0.35, 0, 1);
      if (this._fpLeftArm && (this.heldCoffee || this._emptyCupState)) {
        this._fpLeftArm.visible = u >= 0.32;
        this._fpLeftArm.position.set(
          THREE.MathUtils.lerp(0, -0.22, handOut),
          THREE.MathUtils.lerp(-0.12, -0.17, handOut),
          THREE.MathUtils.lerp(-0.44, -0.38, handOut)
        );
      }
      if (this._fpRightArm && this.heldFood) {
        this._fpRightArm.visible = u >= 0.32;
        this._fpRightArm.position.set(
          THREE.MathUtils.lerp(0, 0.22, handOut),
          THREE.MathUtils.lerp(-0.12, -0.17, handOut),
          THREE.MathUtils.lerp(-0.44, -0.38, handOut)
        );
      }
      if (u >= 1) {
        this._unpackSeq = null;
        if (this._fpBagMesh) this._fpBagMesh.visible = false;
      }
      return;
    }

    if (this._fpBagMesh) this._fpBagMesh.visible = false;

    // Sol el: Kahve / İçecek (Sol tıkta ağza götür + iç + bitince "Bardak bitti")
    if (this._fpLeftArm) {
      if (this.heldCoffee) {
        this._fpLeftArm.visible = true;
        if (this.heldCoffee.phase === 'sipping') {
          this.heldCoffee.animT += dt;
          const u = Math.sin(Math.min(1, this.heldCoffee.animT / 0.52) * Math.PI);
          this._fpLeftArm.position.set(
            THREE.MathUtils.lerp(-0.22, -0.04, u),
            THREE.MathUtils.lerp(-0.17, -0.03, u),
            THREE.MathUtils.lerp(-0.38, -0.20, u)
          );
          this._fpLeftArm.rotation.set(u * 0.42, 0, -u * 0.34);
          if (this.heldCoffee.animT >= 0.52) {
            this.heldCoffee.phase = 'idle';
            this.heldCoffee.animT = 0;
            this.heldCoffee.fillFrac = Math.max(0, this.heldCoffee.sipsLeft / Math.max(1, this.heldCoffee.maxSips));
            if (this.heldCoffee.sipsLeft <= 0) {
              const finished = { ...this.heldCoffee };
              this.heldCoffee = null;
              this._emptyCupState = { item: finished };
              this._syncHUD();
              this.ctx.notify?.('☕ Bardak bitti! En yakındaki çöpe [E] ile atabilirsin.');
            }
          }
        } else {
          this._fpLeftArm.position.set(-0.22, -0.17, -0.38);
          this._fpLeftArm.rotation.set(this.onFootRotX || 0, this.onFootRotY || 0, 0);
        }
        if (this._fpCoffeeMesh && this.heldCoffee) {
          const liq = this._fpCoffeeMesh.getObjectByName('liquid');
          if (liq) {
            const frac = Math.max(0, this.heldCoffee.sipsLeft / Math.max(1, this.heldCoffee.maxSips));
            liq.visible = frac > 0.01;
            liq.scale.y = Math.max(0.03, frac);
          }
        }
      } else if (this._emptyCupState) {
        this._fpLeftArm.visible = true;
        this._fpLeftArm.position.set(-0.22, -0.21, -0.38);
        this._fpLeftArm.rotation.set(0.14, 0, 0.06);
        if (this._fpCoffeeMesh) {
          const liq = this._fpCoffeeMesh.getObjectByName('liquid');
          if (liq) liq.visible = false;
        }
      } else {
        this._fpLeftArm.visible = false;
      }
    }

    // Sağ el: Tatlı / Yemek (Sağ tıkta ağza götür + lokma eksilerek yok olsun + bitince el yumuşakça insin)
    if (this._fpRightArm) {
      if (this.heldFood) {
        this._fpRightArm.visible = true;
        if (this.heldFood.phase === 'biting') {
          this.heldFood.animT += dt;
          const u = Math.sin(Math.min(1, this.heldFood.animT / 0.46) * Math.PI);
          this._fpRightArm.position.set(
            THREE.MathUtils.lerp(0.22, 0.04, u),
            THREE.MathUtils.lerp(-0.17, -0.04, u),
            THREE.MathUtils.lerp(-0.38, -0.19, u)
          );
          this._fpRightArm.rotation.set(u * 0.34, 0, u * 0.25);
          if (this.heldFood.animT >= 0.20 && !this.heldFood._biteVisualUpdated) {
            this.heldFood._biteVisualUpdated = true;
            if (this._fpFoodMesh) this._updateBiteableVisual(this._fpFoodMesh, this.heldFood);
          }
          if (this.heldFood.animT >= 0.46) {
            this.heldFood.phase = 'idle';
            this.heldFood.animT = 0;
            this.heldFood._biteVisualUpdated = false;
            if (this.heldFood.bitesLeft <= 0) {
              this.heldFood = null;
              this._loweringRightHandT = 0.48;
              this._syncHUD();
              this.ctx.notify?.('😋 Tatlın bitti! Sağ elini indirdin.');
            }
          }
        } else {
          this._fpRightArm.position.set(0.22, -0.17, -0.38);
          this._fpRightArm.rotation.set(this.onFootRotX || 0, this.onFootRotY || 0, 0);
          if (this._fpFoodMesh) this._updateBiteableVisual(this._fpFoodMesh, this.heldFood);
        }
      } else if (this._loweringRightHandT > 0) {
        const p = 1 - (this._loweringRightHandT / 0.48);
        this._fpRightArm.visible = true;
        this._fpRightArm.position.set(0.22, THREE.MathUtils.lerp(-0.17, -0.58, p), -0.38);
        this._fpRightArm.rotation.set(-p * 0.45, 0, 0);
      } else {
        this._fpRightArm.visible = false;
      }
    }
  }

  _stowOnFoot() {
    if (this.heldCoffee) {
      if (this.heldCoffee.sipsLeft > 0) this.coffees.unshift({ ...this.heldCoffee, phase: 'idle', animT: 0 });
      this.heldCoffee = null;
    }
    if (this.heldFood) {
      if (this.heldFood.bitesLeft > 0) this.bags.unshift({ ...this.heldFood, wrapped: true, phase: 'idle', animT: 0 });
      this.heldFood = null;
    }
    this._emptyCupState = null;
    this._unpackSeq = null;
    this._loweringRightHandT = 0;
    this._clearOnFootHeldMesh();
    if (sound.playPaperRustle) sound.playPaperRustle();
    this._syncHUD();
    this.ctx.notify?.('🎒 Paket & bardak kapatılıp cebine kondu — silahlar tekrar açılabilir!');
  }

  // ── SAĞ ÜST SİMGE TIKLAMALARI ──
  onCoffeeIconClick() {
    const inCar = !!(this.ctx.isInCar && this.ctx.isInCar());
    const car = this.ctx.cars?.driven;

    if (inCar && car) {
      if (this.heldCoffee) {
        this.coffees.unshift({ ...this.heldCoffee });
        this.heldCoffee = null;
        if (sound.playPaperRustle) sound.playPaperRustle();
        this._rebuildCarProps();
        this._syncHUD();
        return;
      }
      if (!this.coffees.length) {
        this.ctx.notify?.('☕ Çantanda kahve yok — bir kafeden [R] ile paket al!');
        return;
      }
      if (Math.abs(car.speed) > 1.2 && this.heldFood) {
        this._showTwoHandRedWarning();
        return;
      }
      const next = this.coffees.shift();
      this.heldCoffee = { ...next, phase: 'pull', animT: 0, swayAngle: 0 };
      if (sound.playPaperRustle) sound.playPaperRustle();
      this._rebuildCarProps();
      this._syncHUD();
      return;
    }

    if (this.heldCoffee) {
      this.coffees.unshift({ ...this.heldCoffee, phase: 'idle', animT: 0 });
      this.heldCoffee = null;
      this._clearOnFootHeldMesh();
      this._syncHUD();
    } else if (this.coffees.length) {
      this.startOnFootMeal({ coffeeItem: this.coffees.shift(), foodItem: this.heldFood, pullBoth: false });
    } else {
      this.ctx.notify?.('☕ Kahven yok — kafeden [R] ile paket al!');
    }
  }

  onBagIconClick() {
    const inCar = !!(this.ctx.isInCar && this.ctx.isInCar());
    const car = this.ctx.cars?.driven;

    if (inCar && car) {
      if (this.heldFood) {
        this.bags.unshift({ ...this.heldFood });
        this.heldFood = null;
        this.crumpledBagShown = false;
        if (sound.playPaperRustle) sound.playPaperRustle();
        this._rebuildCarProps();
        this._syncHUD();
        return;
      }
      if (!this.bags.length) {
        this.ctx.notify?.('🛍️ Paketinde tatlı/yemek yok — [R] ile paket servis al!');
        return;
      }
      const moving = Math.abs(car.speed) > 1.2;
      if (moving && this.heldCoffee) {
        this._showTwoHandRedWarning();
        return;
      }
      const next = this.bags.shift();
      if (!moving && this.heldCoffee) {
        this.heldCoffee.phase = 'dash_place_then_pick';
        this.heldCoffee.animT = 0;
      }
      this.heldFood = { ...next, wrapped: moving, phase: 'pull', animT: 0 };
      this.crumpledBagShown = true;
      if (sound.playPaperRustle) sound.playPaperRustle();
      this._rebuildCarProps();
      this._syncHUD();
      return;
    }

    if (this.heldFood) {
      this.bags.unshift({ ...this.heldFood, wrapped: true, phase: 'idle', animT: 0 });
      this.heldFood = null;
      this._clearOnFootHeldMesh();
      this._syncHUD();
    } else if (this.bags.length) {
      this.startOnFootMeal({ foodItem: this.bags.shift(), coffeeItem: this.heldCoffee, pullBoth: false });
    } else {
      this.ctx.notify?.('🛍️ Paketinde yiyecek yok!');
    }
  }

  // ── TIKLAMALAR & [E] İLE GERİ KOYMA ──
  onLeftClick() {
    const inCar = !!(this.ctx.isInCar && this.ctx.isInCar());
    if (!inCar) {
      if (this._unpackSeq) return true;
      if (this._emptyCupState) {
        this.ctx.notify?.('☕ Bardak bitti! En yakındaki çöpe [E] ile atabilirsin.');
        return true;
      }
      if (!this.heldCoffee || this.heldCoffee.phase === 'sipping' || this.heldCoffee.sipsLeft <= 0) {
        return !!(this.heldFood || this._loweringRightHandT > 0);
      }
      this.heldCoffee.phase = 'sipping';
      this.heldCoffee.animT = 0;
      this.heldCoffee.sipsLeft--;
      if (sound.playSip) sound.playSip();
      this.ctx.healPlayer?.(5);
      return true;
    }

    if (!this.heldCoffee || this.heldCoffee.phase === 'sipping') return false;
    if (this.heldCoffee.sipsLeft <= 0) return false;
    this.heldCoffee.phase = 'sipping';
    this.heldCoffee.animT = 0;
    this.heldCoffee.sipsLeft--;
    if (sound.playSip) sound.playSip();
    this.ctx.healPlayer?.(4);

    if (this.heldCoffee.sipsLeft <= 0) {
      setTimeout(() => {
        if (this.heldCoffee && this.heldCoffee.sipsLeft <= 0) {
          this.heldCoffee = null;
          this.emptyCupInHolder = true;
          this._rebuildCarProps();
          this._syncHUD();
        }
      }, 460);
    }
    return true;
  }

  onRightClick() {
    const inCar = !!(this.ctx.isInCar && this.ctx.isInCar());
    if (!inCar) {
      if (this._unpackSeq) return true;
      if (!this.heldFood || this.heldFood.phase === 'biting' || this.heldFood.bitesLeft <= 0) {
        return !!(this.heldCoffee || this._emptyCupState || this._loweringRightHandT > 0);
      }
      this.heldFood.wrapped = false;
      this.heldFood.phase = 'biting';
      this.heldFood.animT = 0;
      this.heldFood._biteVisualUpdated = false;
      this.heldFood.bitesLeft--;
      if (sound.playBite) sound.playBite();
      this.ctx.healPlayer?.(8);
      return true;
    }

    if (!this.heldFood) return false;
    if (this.heldFood.bitesLeft <= 0) return false;
    if (this.heldFood.wrapped) {
      this.heldFood.wrapped = false;
      if (sound.playPaperRustle) sound.playPaperRustle();
      this._rebuildCarProps();
      return true;
    }
    if (this.heldFood.phase === 'biting') return false;
    this.heldFood.phase = 'biting';
    this.heldFood.animT = 0;
    this.heldFood.bitesLeft--;
    if (sound.playBite) sound.playBite();
    this.ctx.healPlayer?.(6);

    if (this.heldFood.bitesLeft <= 0) {
      setTimeout(() => {
        if (this.heldFood && this.heldFood.bitesLeft <= 0) {
          this.heldFood = null;
          this._rebuildCarProps();
          this._syncHUD();
        }
      }, 420);
    }
    return true;
  }

  hasActiveInCarItems() {
    return !!(this.heldCoffee || this.heldFood);
  }

  stowInCar() {
    if (!this.hasActiveInCarItems()) return false;
    if (this.heldFood && this.heldFood.phase === 'dropped') {
      this.heldFood.phase = 'pull';
      this.heldFood.animT = 0;
      this.heldFood.wrapped = false;
      if (sound.playPaperRustle) sound.playPaperRustle();
      this._rebuildCarProps();
      return true;
    }
    if (this.heldCoffee) {
      this.coffees.unshift({ ...this.heldCoffee, phase: 'idle', animT: 0 });
      this.heldCoffee = null;
    }
    if (this.heldFood) {
      this.bags.unshift({ ...this.heldFood, wrapped: true, phase: 'idle', animT: 0 });
      this.heldFood = null;
    }
    this.crumpledBagShown = false;
    if (sound.playPaperRustle) sound.playPaperRustle();
    this._rebuildCarProps();
    this._syncHUD();
    this.ctx.notify?.('📦 Kahve bardak tutucuya & tatlı poşete geri kondu.');
    return true;
  }

  onEnterCar(car) {
    this._emptyCupState = null;
    this._unpackSeq = null;
    this._loweringRightHandT = 0;
    this._clearOnFootHeldMesh();
    this._attachCarPropGroup(car);
    this._syncHUD();
  }

  onExitCar() {
    if (this.heldCoffee) {
      this.coffees.unshift({ ...this.heldCoffee, phase: 'idle', animT: 0 });
      this.heldCoffee = null;
    }
    if (this.heldFood) {
      this.bags.unshift({ ...this.heldFood, wrapped: true, phase: 'idle', animT: 0 });
      this.heldFood = null;
    }
    this.crumpledBagShown = false;
    this.emptyCupInHolder = false;
    this._emptyCupState = null;
    this._unpackSeq = null;
    this._loweringRightHandT = 0;
    this._clearCarPropGroup();
    this._clearOnFootHeldMesh();
    this.onFootRotX = 0; this.onFootRotY = 0; this.onFootZoom = 0.42;
    this._syncHUD();
  }

  // ── ARAÇ İÇİ 3D GRUP & YÜZEYE UYGUN DÖKÜLME FİZİĞİ ──
  _attachCarPropGroup(car) {
    if (!car || !car.g) return;
    if (this._carAttachTarget === car.g && this._carPropGroup) return;
    this._clearCarPropGroup();
    const grp = new THREE.Group();
    grp.name = 'takeawayCarProps';
    car.g.add(grp);
    this._carAttachTarget = car.g;
    this._carPropGroup = grp;
    this._rebuildCarProps();
  }

  _clearCarPropGroup() {
    if (this._carPropGroup && this._carAttachTarget) {
      this._carAttachTarget.remove(this._carPropGroup);
    }
    this._carAttachTarget = null;
    this._carPropGroup = null;
    this._carMeshes = {};
    this._spillMeshes = [];
  }

  _rebuildCarProps() {
    if (!this._carPropGroup || !this._carAttachTarget) return;
    while (this._carPropGroup.children.length > 0) {
      this._carPropGroup.remove(this._carPropGroup.children[0]);
    }
    this._carMeshes = {};
    this._spillMeshes = [];

    const cab = this._carAttachTarget.userData?.cabin || {
      seatX: -0.1, seatZ: -0.32, eyeY: 1.25,
      cupHolder: { x: 0.01, y: 0.68, z: 0 },
      dashLedge: { x: 0.50, y: 0.92, z: -0.18 },
      sideCrumplePos: { x: 0.08, y: 0.45, z: 0.42 },
      consoleTopY: 0.68, floorY: 0.42
    };

    if (this.emptyCupInHolder) {
      const emptyCup = this._buildCoffeeCupMesh({ cupColor: 0x00704a, liqColor: 0x1e293b });
      const liq = emptyCup.getObjectByName('liquid');
      if (liq) liq.visible = false;
      emptyCup.position.set(cab.cupHolder.x, cab.cupHolder.y, cab.cupHolder.z);
      this._carPropGroup.add(emptyCup);
    }

    if (this.crumpledBagShown) {
      const cr = this._buildPaperBagMesh(true);
      cr.position.set(cab.sideCrumplePos.x, cab.sideCrumplePos.y, cab.sideCrumplePos.z);
      this._carPropGroup.add(cr);
      this._carMeshes.crumpled = cr;
    }

    if (this.heldCoffee) {
      const cup = this._buildCoffeeCupMesh(this.heldCoffee);
      const liq = cup.getObjectByName('liquid');
      if (liq) liq.scale.y = Math.max(0.05, this.heldCoffee.sipsLeft / Math.max(1, this.heldCoffee.maxSips));
      // Sürücü elinde ön-sol konum
      cup.position.set(cab.seatX + 0.34, cab.eyeY - 0.30, cab.seatZ + 0.14);
      this._carPropGroup.add(cup);
      this._carMeshes.coffee = cup;
    }

    if (this.heldFood) {
      const food = this._buildDessertMesh(this.heldFood);
      const edible = food.getObjectByName('edible');
      if (edible) {
        const sc = Math.max(0.25, this.heldFood.bitesLeft / Math.max(1, this.heldFood.maxBites));
        edible.scale.set(sc, 1, sc);
      }
      food.position.set(cab.seatX + 0.32, cab.eyeY - 0.31, cab.seatZ - 0.12);
      this._carPropGroup.add(food);
      this._carMeshes.food = food;
    }
  }

  // Vites & El Freni üzerine dökülmeden konsola oturan sıvı ve düşen kap fiziği
  _resolveInteriorObstacle(cab, x, z) {
    const sh = cab.shifterPos || { x: cab.seatX + 0.26, y: cab.consoleTopY, z: 0, h: 0.23, r: 0.065 };
    const hb = cab.handbrakePos || { x: cab.seatX + 0.12, y: cab.consoleTopY, z: 0.03, r: 0.055 };
    let ox = x, oz = z, oy = Math.abs(z) < 0.12 ? (cab.consoleTopY || 0.68) : (cab.floorY || 0.42);
    // Vitesin içine geçmesini engelle: ya yanına kaydır ya da vites topuzu üzerine sıçrat
    const dSh = Math.hypot(ox - sh.x, oz - sh.z);
    if (dSh < sh.r + 0.03) {
      const a = Math.atan2(oz - sh.z, ox - sh.x) || 0.6;
      ox = sh.x + Math.cos(a) * (sh.r + 0.045);
      oz = sh.z + Math.sin(a) * (sh.r + 0.045);
    }
    const dHb = Math.hypot(ox - hb.x, oz - hb.z);
    if (dHb < hb.r + 0.025) {
      oz = hb.z + (oz >= hb.z ? 1 : -1) * (hb.r + 0.035);
    }
    oy = Math.abs(oz) < 0.13 ? (cab.consoleTopY || 0.68) : (cab.floorY || 0.42);
    return { x: ox, y: oy, z: oz };
  }

  _triggerCoffeeSpill(car, steer) {
    if (!this.heldCoffee || !this._carPropGroup) return;
    const cab = car.g.userData?.cabin || { seatX: -0.1, consoleTopY: 0.68, floorY: 0.42 };
    const liqColor = this.heldCoffee.liqColor || 0x451a03;
    const cupColor = this.heldCoffee.cupColor || 0x00704a;
    this.heldCoffee = null;
    this._rebuildCarProps();
    this._syncHUD();

    // Kapağı açılıp devrilen bardak (vites/el freni üzerine doğru ama içine girmeden yerleşir!)
    const hit = this._resolveInteriorObstacle(cab, cab.seatX + 0.24, steer * 0.06);
    const cup = this._buildCoffeeCupMesh({ cupColor, liqColor });
    const lid = cup.getObjectByName('lid');
    if (lid) lid.visible = false;
    cup.position.set(hit.x, hit.y + 0.042, hit.z);
    cup.rotation.set(0.3, 0.5, Math.PI * 0.48);
    this._carPropGroup.add(cup);

    const looseLid = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.016, 12), new THREE.MeshLambertMaterial({ color: 0x1e293b }));
    const lidPos = this._resolveInteriorObstacle(cab, hit.x - 0.09, hit.z + 0.07);
    looseLid.position.set(lidPos.x, lidPos.y + 0.01, lidPos.z);
    looseLid.rotation.z = 0.18;
    this._carPropGroup.add(looseLid);

    // Dökülen kahve lekeleri (vites/el freninin şeklini takip eden damlalar)
    const spillMat = new THREE.MeshLambertMaterial({ color: liqColor });
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * Math.PI * 2;
      const rr = 0.04 + (k % 3) * 0.035;
      const p = this._resolveInteriorObstacle(cab, hit.x + Math.cos(ang) * rr, hit.z + Math.sin(ang) * rr);
      const blob = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.044, 0.008, 10), spillMat);
      blob.position.set(p.x, p.y + 0.005, p.z);
      this._carPropGroup.add(blob);
      this._spillMeshes.push(blob);
    }
    this._spillMeshes.push(cup, looseLid);
    this._spilledCoffee = { timer: 4.5 };

    if (sound.playCoffeeSpill) sound.playCoffeeSpill();
    if (sound.playSpillOhNo) sound.playSpillOhNo(); // Yalnızca sesli "Olamaz!", ekranda yazı YOK!
  }

  _triggerFoodDrop(car, steer) {
    if (!this.heldFood || !this._carPropGroup) return;
    const cab = car.g.userData?.cabin || { seatX: -0.1, consoleTopY: 0.68, floorY: 0.42 };
    const wasWrapped = !!this.heldFood.wrapped;
    const saved = { ...this.heldFood };
    this.heldFood = null;
    this._rebuildCarProps();

    const dropPos = this._resolveInteriorObstacle(cab, cab.seatX + 0.22, -0.14 + steer * 0.06);
    const mesh = wasWrapped ? this._buildPaperBagMesh(false) : this._buildDessertMesh(saved);
    mesh.position.set(dropPos.x, dropPos.y + 0.03, dropPos.z);
    mesh.rotation.set(0.25, 0.4, 0.55);
    this._carPropGroup.add(mesh);

    if (sound.playPaperRustle) sound.playPaperRustle();
    // Tatlı ambalajındaysa sadece ambalajı düşer, karakter biraz sonra otomatik yerden alır ve sürmeye devam eder!
    this._spilledFood = {
      timer: 1.35,
      autoRecover: true,
      item: saved,
      mesh
    };
  }

  // ── HER KARE GÜNCELLEME ──
  update(dt, inputState) {
    // 1. Tezgahta sahipsiz kalan eski paketleri temizle
    for (let i = this.counterOrders.length - 1; i >= 0; i--) {
      this.counterOrders[i].life -= dt;
      if (this.counterOrders[i].life <= 0) {
        this.ctx.scene.remove(this.counterOrders[i].group);
        this.counterOrders.splice(i, 1);
      }
    }

    // 2. Dökülen kahve lekelerini birkaç saniye sonra temizle
    if (this._spilledCoffee) {
      this._spilledCoffee.timer -= dt;
      if (this._spilledCoffee.timer <= 0) {
        for (const m of this._spillMeshes) this._carPropGroup?.remove(m);
        this._spillMeshes = [];
        this._spilledCoffee = null;
      }
    }

    // 3. Düşen ambalajlı tatlıyı otomatik yerden al
    if (this._spilledFood) {
      this._spilledFood.timer -= dt;
      if (this._spilledFood.timer <= 0) {
        if (this._spilledFood.mesh) this._carPropGroup?.remove(this._spilledFood.mesh);
        if (this._spilledFood.autoRecover && this._spilledFood.item) {
          this.bags.unshift(this._spilledFood.item);
          if (sound.playPaperRustle) sound.playPaperRustle();
          this._syncHUD();
        }
        this._spilledFood = null;
      }
    }

    // 4. Çöpe fırlatılan boş bardakların düşme yayı
    for (let i = this._tossedTrashCups.length - 1; i >= 0; i--) {
      const tc = this._tossedTrashCups[i];
      tc.t += dt;
      const u = Math.min(1, tc.t / tc.dur);
      tc.mesh.position.lerpVectors(tc.start, tc.end, u);
      tc.mesh.position.y += Math.sin(u * Math.PI) * 0.45;
      tc.mesh.rotation.x += dt * 7.5;
      tc.mesh.rotation.z += dt * 5.2;
      if (u >= 1) {
        this.ctx.scene?.remove(tc.mesh);
        this._tossedTrashCups.splice(i, 1);
      }
    }

    const inCar = !!(this.ctx.isInCar && this.ctx.isInCar());
    this._syncOnFootHeldMesh(dt);
    const car = this.ctx.cars?.driven;
    if (!inCar || !car) return;

    const cab = car.g.userData?.cabin || {
      seatX: -0.1, seatZ: -0.32, eyeY: 1.25,
      dashLedge: { x: 0.50, y: 0.92, z: -0.18 }
    };

    const steer = ((inputState?.right ? 1 : 0) - (inputState?.left ? 1 : 0));
    const spd = Math.abs(car.speed || 0);

    // Kahve kutusunun dönüşe göre hafifçe sallanması
    if (this.heldCoffee && this._carMeshes.coffee) {
      const targetSway = THREE.MathUtils.clamp(-steer * Math.min(1.6, spd * 0.08), -0.32, 0.32);
      this.heldCoffee.swayAngle = THREE.MathUtils.lerp(this.heldCoffee.swayAngle || 0, targetSway, Math.min(1, dt * 8));

      this.heldCoffee.animT += dt;
      if (this.heldCoffee.phase === 'dash_place_then_pick') {
        // Önce direksiyon arkasındaki alana bırak, sonra tekrar eline al
        const t = this.heldCoffee.animT;
        if (t < 0.75) {
          this._carMeshes.coffee.position.set(cab.dashLedge.x, cab.dashLedge.y, cab.dashLedge.z);
        } else {
          this.heldCoffee.phase = 'idle';
          this._carMeshes.coffee.position.set(cab.seatX + 0.34, cab.eyeY - 0.30, cab.seatZ + 0.14);
        }
      } else if (this.heldCoffee.phase === 'sipping') {
        const u = Math.sin(Math.min(1, this.heldCoffee.animT / 0.44) * Math.PI);
        this._carMeshes.coffee.position.set(
          THREE.MathUtils.lerp(cab.seatX + 0.34, cab.seatX + 0.10, u),
          THREE.MathUtils.lerp(cab.eyeY - 0.30, cab.eyeY - 0.06, u),
          THREE.MathUtils.lerp(cab.seatZ + 0.14, cab.seatZ + 0.04, u)
        );
        this._carMeshes.coffee.rotation.z = -u * 0.45;
        if (this.heldCoffee.animT >= 0.45) {
          this.heldCoffee.phase = 'idle';
          this._rebuildCarProps();
        }
      } else {
        this._carMeshes.coffee.position.set(cab.seatX + 0.34, cab.eyeY - 0.30, cab.seatZ + 0.14);
        this._carMeshes.coffee.rotation.set(0, 0, this.heldCoffee.swayAngle);
      }
    }

    if (this.heldFood && this._carMeshes.food) {
      this.heldFood.animT += dt;
      if (this.heldFood.phase === 'biting') {
        const u = Math.sin(Math.min(1, this.heldFood.animT / 0.40) * Math.PI);
        this._carMeshes.food.position.set(
          THREE.MathUtils.lerp(cab.seatX + 0.32, cab.seatX + 0.10, u),
          THREE.MathUtils.lerp(cab.eyeY - 0.31, cab.eyeY - 0.08, u),
          THREE.MathUtils.lerp(cab.seatZ - 0.12, cab.seatZ - 0.02, u)
        );
        if (this.heldFood.animT >= 0.42) {
          this.heldFood.phase = 'idle';
          this._rebuildCarProps();
        }
      } else {
        this._carMeshes.food.position.set(cab.seatX + 0.32, cab.eyeY - 0.31, cab.seatZ - 0.12);
        this._carMeshes.food.rotation.z = THREE.MathUtils.clamp(-steer * Math.min(1, spd * 0.05), -0.2, 0.2);
      }
    }

    // Araç hareket halindeyken ani ve sert direksiyon kırılırsa dökülme/düşme! (Dururken dökülmez)
    if (spd > 4.8 && steer !== 0 && (this.heldCoffee || this.heldFood)) {
      const reversed = this._prevSteerSign !== 0 && this._prevSteerSign !== steer;
      this._sharpSteerTime += dt + (reversed ? 0.14 : 0);
      if (this._sharpSteerTime >= 0.24 && !this._spillLocked) {
        this._spillLocked = true;
        if (this.heldCoffee) this._triggerCoffeeSpill(car, steer);
        else if (this.heldFood) this._triggerFoodDrop(car, steer);
      }
    } else {
      this._sharpSteerTime = Math.max(0, this._sharpSteerTime - dt * 2.5);
      if (steer === 0) this._spillLocked = false;
    }
    if (steer !== 0) this._prevSteerSign = steer;
  }

  reset() {
    this.bags = [];
    this.coffees = [];
    this.heldCoffee = null;
    this.heldFood = null;
    this.crumpledBagShown = false;
    this.emptyCupInHolder = false;
    this._unpackSeq = null;
    this._emptyCupState = null;
    this._loweringRightHandT = 0;
    for (const tc of this._tossedTrashCups) this.ctx.scene?.remove(tc.mesh);
    this._tossedTrashCups = [];
    this._spilledCoffee = null;
    this._spilledFood = null;
    for (const o of this.counterOrders) this.ctx.scene.remove(o.group);
    this.counterOrders = [];
    this._clearCarPropGroup();
    this._clearOnFootHeldMesh();
    this.onFootRotX = 0; this.onFootRotY = 0; this.onFootZoom = 0.42;
    this._syncHUD();
  }
}
