// ─────────────────────────────────────────────────────────────────────────────
// LÜKS AKILLI OLED TV SİSTEMİ • SİHİRLİ KUMANDA & HAVA FARESİ • 500 YAYINCI
// Uygulamalar: VidiAkış (500 Kanal), SineVizyon (Dizi/Film/Fragman),
//              AtaHaber 24 (Canlı Haber/Spor/Belgesel), HızlıKargo (Kapıya Teslim)
// ─────────────────────────────────────────────────────────────────────────────

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function formatTimeMMSS(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function formatCompactCount(n) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace('.0', '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace('.0', '')}B`;
  return String(n);
}

const FIRST_NAMES = [
  'Kaan', 'Elif', 'Emir', 'Zeynep', 'Bora', 'Defne', 'Kerem', 'Selin', 'Arda', 'Ece',
  'Uras', 'Mina', 'Yigit', 'Lina', 'Atlas', 'Nehir', 'Ege', 'Azra', 'Ruzgar', 'Irem',
  'Cem', 'Sude', 'Tuna', 'Ada', 'Kuzey', 'Miray', 'Ozan', 'Beren', 'Bartu', 'Pelin',
  'Doruk', 'Damla', 'Alp', 'Cansu', 'Mert', 'Yaren', 'Onur', 'Dilara', 'Toprak', 'Asya'
];

const LAST_WORDS = [
  'Kaya', 'Demir', 'Yilmaz', 'Arslan', 'Celik', 'Sahin', 'Yildiz', 'Ozturk', 'Aydin', 'Aksoy',
  'Sari', 'Ersoy', 'Kilic', 'Tekin', 'Kurt', 'Acar', 'Ozkan', 'Turan', 'Aslan', 'Gunes',
  'Yalcin', 'Polat', 'Koc', 'Bozkurt', 'Dincer', 'Ates', 'Kara', 'Sezer', 'Uzun', 'Bulut'
];

const CATEGORIES = ['Oyun', 'Teknoloji', 'Vlog', 'Bilim', 'Muzik', 'Yemek', 'Spor', 'Sinema', 'Otomobil', 'Gezi'];

// Tamamen özgün kurgusal oyun isimleri (gerçek dünyadaki oyunlar yok)
const FICTIONAL_GAMES = [
  'Kivilcim Kralligi', 'Nebula Yorungesi', 'Demir Vadi Yarislari', 'Golge Mimarları',
  'Ruzgar Adasi', 'Kristal Zindan', 'Siber Liman 2099', 'Buzul Kasifi',
  'Yildiz Firini', 'Kanyon Pilotlari', 'Mekanik Bahce', 'Zaman Saatcisi',
  'Bulut Kalesi', 'Okyanus Tuneli', 'Volkan Muhendisleri', 'Pusula Efsanesi',
  'Isik Hirsizi', 'Gece Istasyonu', 'Bakir Kule', 'Safir Filosu'
];

const TOPIC_TEMPLATES = {
  Oyun: (g) => [
    `${g}: Imkansiz Bolum 100% Gecildi!`,
    `${g} Gizli Harita & Boss Rehberi`,
    `${g} Hizli Bitirme Rekoru (24 Dakika)`
  ],
  Teknoloji: () => [
    'Ultra Ince Katlanabilir Ekran Testi',
    'Kendi Mini Robot Kolumu Yaptim',
    '2027 Akilli Ev Otomasyonu Kurulumu'
  ],
  Vlog: () => [
    'Atasehir Sabahi: 24 Saat Kesif',
    'Yeni Studyomu Bastan Kurdum',
    'Takipci Gorevleriyle Bir Gun'
  ],
  Bilim: () => [
    'Derin Denizaltinda Neler Yasaniyor?',
    'Karadelik Simülasyonu & Yerçekimi',
    'Evde Guvenli Kristal Buyutme Deneyi'
  ],
  Muzik: () => [
    'Synthwave Canli Studyo Performansi',
    'Sadece Gunluk Esyalarla Ritim Yaptim',
    'Akustik Gece Konseri - Ozel Kayit'
  ],
  Yemek: () => [
    '40 Kat Ince Antep Baklavasi Sirri',
    'Sadece 3 Malzemeyle Dev Pasta',
    'Seflerle Sokak Lezzetleri Maratonu'
  ],
  Spor: () => [
    'Sehir Maratonu Kamera Arkasi',
    'Refleks ve Denge Antrenmani 101',
    'Final Macindan En Iyi 10 Hareket'
  ],
  Sinema: () => [
    'Bilim Kurgu Sahnesi Nasil Cekilir?',
    'Kamerasiz Isik ve Golge Teknikleri',
    'Kisa Film Yarismasi Birincisi Inceleme'
  ],
  Otomobil: () => [
    'Elektrikli Super Spor Motosiklet Testi',
    'Klasik Araci Bastan Yeniledik!',
    'Gece Otoyolu Sessiz Surus Incelemesi'
  ],
  Gezi: () => [
    'Gun Dogumunda Balon Vadisi Turu',
    'Gizli Deniz Fenerine Yolculuk',
    'Dagin Tepesindeki Cam Teras Macerasi'
  ]
};

const SKIN_TONES = ['#fbdcc4', '#f3c6a5', '#e4ab86', '#c6865c', '#9c623e', '#ffdfc4'];
const HAIR_COLORS = ['#18181b', '#451a03', '#92400e', '#d97706', '#e2e8f0', '#7c2d12', '#2563eb', '#db2777'];
const EYE_COLORS = ['#1e293b', '#3b82f6', '#15803d', '#78350f', '#0d9488', '#4338ca'];
const SHIRT_COLORS = ['#ef4444', '#2563eb', '#16a34a', '#9333ea', '#ea580c', '#0891b2', '#be123c', '#334155', '#eab308'];
const BG_PALETTES = [
  ['#0f172a', '#1d4ed8'], ['#1e1b4b', '#9333ea'], ['#064e3b', '#059669'],
  ['#450a0a', '#dc2626'], ['#172554', '#0284c7'], ['#3b0764', '#db2777'],
  ['#18181b', '#eab308'], ['#042f2e', '#14b8a6']
];

export function generateVidiAkisCreators() {
  const creators = [];
  const usedHandles = new Set();

  // #0: Kendi oyunumuz Atasehir'i oynayan one cikan yayinci
  creators.push({
    index: 0,
    id: 'creator_0',
    name: 'Atasehir Oyuncusu',
    handle: '@atasehir_oyuncusu',
    category: 'Oyun',
    featuredGame: 'Atasehir',
    verified: true,
    subscribers: 1_480_000,
    followers: 920_000,
    totalLikes: 38_400_000,
    subscribed: false,
    bio: 'Atasehir acik dunya voxel sehrinde kesif, soygun, motosiklet yarisleri ve AVM turlari!',
    avatar: {
      skin: '#f3c6a5',
      hairColor: '#18181b',
      hairStyle: 2,
      eyeColor: '#2563eb',
      shirtColor: '#ef4444',
      bg: ['#0f172a', '#2563eb'],
      glasses: false,
      headphones: true,
      beard: false,
      mood: 1
    },
    videos: [
      {
        id: 'vid_0_0',
        title: "Atasehir'de Yeni AVM Turu ve Gizli Baklava Dukkani!",
        gameTitle: 'Atasehir',
        views: 842_100,
        likes: 94_200,
        liked: false,
        durationSec: 495,
        sceneType: 'atasehir_game',
        subtitles: [
          [0, 6, 'Selam arkadaslar! Bugun Atasehir sehrinin yeni AVM bolgesini geziyoruz.'],
          [6, 12, 'Baklavacida taze fistikli dilimleri seffaf kutuda alip sehir turuna cikacagiz!'],
          [12, 999, 'Yeni motosikletlerle sahil yolunda hiz testi basliyor, abone olmayi unutmayin!']
        ]
      },
      {
        id: 'vid_0_1',
        title: 'Atasehir Luks Villa Baskini & Super Motosiklet Kacisi',
        gameTitle: 'Atasehir',
        views: 615_400,
        likes: 71_800,
        liked: false,
        durationSec: 610,
        sceneType: 'atasehir_game',
        subtitles: [
          [0, 7, 'Zengin abinin luks villasindayiz, 8K OLED televizyonu inceliyoruz.'],
          [7, 999, 'Simdi spor motosiklete atlayip Atasehir koprusunden geciyoruz!']
        ]
      },
      {
        id: 'vid_0_2',
        title: 'Atasehir Mikro-Voxel Yikim Fizigi Testi (Inanilmaz Detay)',
        gameTitle: 'Atasehir',
        views: 498_300,
        likes: 58_900,
        liked: false,
        durationSec: 380,
        sceneType: 'atasehir_game',
        subtitles: [
          [0, 8, 'Ates elementi ucusuyla duvarlarin icinden gecerken mikro kupler dagiliyor!'],
          [8, 999, 'Her silah artik en kucuk kuplere gore parcaliyor, goruntuler sahane.']
        ]
      }
    ]
  });
  usedHandles.add('@atasehir_oyuncusu');

  for (let i = 1; i < 500; i++) {
    const rnd = mulberry32(90125 + i * 7919);
    const fn = FIRST_NAMES[i % FIRST_NAMES.length];
    const ln = LAST_WORDS[(Math.floor(i / FIRST_NAMES.length) * 7 + Math.floor(rnd() * 13)) % LAST_WORDS.length];
    const cat = CATEGORIES[(i + Math.floor(rnd() * 3)) % CATEGORIES.length];
    const game = FICTIONAL_GAMES[(i * 3 + Math.floor(rnd() * 5)) % FICTIONAL_GAMES.length];
    let baseHandle = `@${fn.toLowerCase()}_${ln.toLowerCase()}${i}`;
    while (usedHandles.has(baseHandle)) baseHandle += 'x';
    usedHandles.add(baseHandle);

    const subscribers = Math.floor(1500 + Math.pow(rnd(), 2.2) * 8_900_000) + i * 37;
    const followers = Math.floor(subscribers * (0.35 + rnd() * 0.45)) + i;
    const totalLikes = Math.floor(subscribers * (4.5 + rnd() * 18));

    const avatar = {
      skin: SKIN_TONES[Math.floor(rnd() * SKIN_TONES.length)],
      hairColor: HAIR_COLORS[Math.floor(rnd() * HAIR_COLORS.length)],
      hairStyle: Math.floor(rnd() * 6),
      eyeColor: EYE_COLORS[Math.floor(rnd() * EYE_COLORS.length)],
      shirtColor: SHIRT_COLORS[Math.floor(rnd() * SHIRT_COLORS.length)],
      bg: BG_PALETTES[Math.floor(rnd() * BG_PALETTES.length)],
      glasses: rnd() < 0.28,
      headphones: cat === 'Oyun' || cat === 'Muzik' ? rnd() < 0.65 : rnd() < 0.18,
      beard: rnd() < 0.25,
      mood: Math.floor(rnd() * 3)
    };

    const titles = (TOPIC_TEMPLATES[cat] || TOPIC_TEMPLATES.Vlog)(game);
    const vCount = 2 + (i % 2);
    const videos = [];
    for (let v = 0; v < vCount; v++) {
      const views = Math.floor((subscribers * (0.12 + rnd() * 1.4)) + 450 + v * 111);
      const likes = Math.floor(views * (0.04 + rnd() * 0.11));
      const durationSec = 140 + Math.floor(rnd() * 1100);
      videos.push({
        id: `vid_${i}_${v}`,
        title: `${titles[v % titles.length]} #${(i % 40) + 1}`,
        gameTitle: cat === 'Oyun' ? game : cat,
        views,
        likes,
        liked: false,
        durationSec,
        sceneType: cat === 'Oyun' ? 'fictional_game' : cat.toLowerCase(),
        accentColor: avatar.shirtColor,
        subtitles: [
          [0, 8, `Merhaba! ${fn} ${ln} kanalina hos geldiniz — bugun konumuz ${cat === 'Oyun' ? game : cat}!`],
          [8, 16, 'Detayli inceleme, ipuclari ve kamera arkasini kacirmayin.'],
          [16, 999, 'Videoyu begendiyseniz begenmeyi ve kanala abone olmayi unutmayin!']
        ]
      });
    }

    creators.push({
      index: i,
      id: `creator_${i}`,
      name: `${fn} ${ln}`,
      handle: baseHandle,
      category: cat,
      featuredGame: cat === 'Oyun' ? game : '',
      verified: subscribers > 250_000,
      subscribers,
      followers,
      totalLikes,
      subscribed: false,
      bio: `${cat} icerik ureticisi • Haftalik yeni bolumler, canli yayinlar ve ozel seriler.`,
      avatar,
      videos
    });
  }

  return creators;
}

const SINEVIZYON_ITEMS = [
  // Diziler
  { id: 'sv_d1', kind: 'dizi', title: 'Bogazin Golgeleri (3. Sezon)', tag: 'Polisiye / Gizem', durationSec: 2520, year: 2026, palette: ['#0f172a', '#38bdf8', '#f59e0b'], desc: 'Istanbul kiyilarinda kaybolan bir zaman kapsulunun izini suren dedektifler.' },
  { id: 'sv_d2', kind: 'dizi', title: 'Yildiz Istasyonu 7', tag: 'Bilim Kurgu', durationSec: 2940, year: 2027, palette: ['#1e1b4b', '#a855f7', '#22d3ee'], desc: 'Mars yorungesindeki arastirma ussunde sinyal kesilince macera baslar.' },
  { id: 'sv_d3', kind: 'dizi', title: 'Atasehir Konagi', tag: 'Komedi / Aile', durationSec: 1980, year: 2026, palette: ['#451a03', '#f97316', '#fde047'], desc: 'Ayni sitede yasayan dort komsu ailenin eglenceli gundelik maceralari.' },
  { id: 'sv_d4', kind: 'dizi', title: 'Bakir Pusula', tag: 'Tarih / Macera', durationSec: 2760, year: 2025, palette: ['#064e3b', '#10b981', '#fbbf24'], desc: 'Antik Akdeniz limanlarinda kayip haritayi arayan kashif ekibi.' },
  // Filmler
  { id: 'sv_f1', kind: 'film', title: 'Son Kurye: Gece Vardiya', tag: 'Aksiyon / Gerilim', durationSec: 6420, year: 2026, palette: ['#18181b', '#ef4444', '#facc15'], desc: 'Firtinali gecede sehrin diger ucuna sifreli bir paketi ulastirma yarisi.' },
  { id: 'sv_f2', kind: 'film', title: 'Altin Kasa Operasyonu', tag: 'Soygun / Zeka', durationSec: 5880, year: 2026, palette: ['#1e293b', '#eab308', '#38bdf8'], desc: 'Dunya capinda dort dahi muhendisin imkansiz guvenlik sistemini cozme plani.' },
  { id: 'sv_f3', kind: 'film', title: 'Derin Mavi Ruya', tag: 'Dram / Macera', durationSec: 5340, year: 2025, palette: ['#0c4a6e', '#06b6d4', '#f8fafc'], desc: 'Kendi denizaltisini insa eden bir mucidin okyanus derinliklerine yolculugu.' },
  // Fragmanlar
  { id: 'sv_t1', kind: 'fragman', title: 'Siber Liman 2099 — Resmi Fragman', tag: 'Fragman • 2:15', durationSec: 135, year: 2027, palette: ['#3b0764', '#ec4899', '#22d3ee'], desc: 'Yeni nesil animasyon bilim kurgu sinemasindan ilk goruntuler!' },
  { id: 'sv_t2', kind: 'fragman', title: 'Kanyon Pilotlari — IMAX Fragman', tag: 'Fragman • 1:50', durationSec: 110, year: 2027, palette: ['#7c2d12', '#f97316', '#fde047'], desc: 'Ses hizini asan gokyuzu yarislarinin heyecan dolu tanitimi.' }
];

const ATAHABER_CHANNELS = [
  { id: 'ah_1', num: 1, title: 'AtaHaber 24 — Ana Haber Bulteni', anchor: 'Defne Yilmaz', ticker: 'SON DAKIKA: Atasehir AVM yeni dukkanlari ve seffaf cam tasarimiyla tam puan aldi • Motosiklet trafigi sehirde acildi • Borsa Boru endeksi yukseliste...', palette: ['#7f1d1d', '#dc2626', '#f8fafc'] },
  { id: 'ah_2', num: 2, title: 'AtaSpor HD — Sampiyonluk Maci Canli', anchor: 'Kaan Arslan', ticker: 'CANLI SKOR: Atasehir FK 3 - 2 Kadikoy United • 84. Dakika • Stadyumda atmosfer muhtesem!', palette: ['#14532d', '#16a34a', '#fde047'] },
  { id: 'ah_3', num: 3, title: 'Belgesel Dunya — Okyanusun Kalbi', anchor: 'Dr. Selin Kaya', ticker: 'SU ALTI KESFI: Kopru alti mercanlari ve ahtapotlarin gizemli yasami 8K kameralarla goruntulendi.', palette: ['#0c4a6e', '#0284c7', '#67e8f9'] },
  { id: 'ah_4', num: 4, title: 'Ekonomi Plus — Boru Piyasasi', anchor: 'Emir Demir', ticker: 'PIYASALAR: HizliKargo teslimat hacmi %140 artti • Emlak ve Villa yatirimlari rekor seviyede.', palette: ['#1e293b', '#0f766e', '#4ade80'] }
];

export const HIZLIKARGO_CATALOG = [
  { id: 'cargo_console', name: 'Oyun Konsolu Paketi', price: 450, icon: '🎮', propKind: 'desktop_pc', color: 0x1e293b, desc: 'Yeni nesil konsol & kablosuz kol (Kapı teslimi)' },
  { id: 'cargo_fruit', name: 'Taze Meyve & Kahvaltı Kolisi', price: 120, icon: '🍎', propKind: 'produce_crate', color: 0x16a34a, desc: 'Organik elma, portakal ve gurme sepeti' },
  { id: 'cargo_coffee', name: 'Dev Akıllı Ekran Kutusu', price: 380, icon: '📺', propKind: 'tv_box', color: 0x475569, desc: 'HızlıKargo korumalı ambalajlı kutu' },
  { id: 'cargo_plant', name: 'Salon Saksı Bitkisi', price: 220, icon: '🪴', propKind: 'plant', color: 0x4fae45, desc: 'Seramik saksılı dekoratif salon çiçeği' },
  { id: 'cargo_sport', name: 'Ev Spor & Dambıl Seti', price: 310, icon: '🏋️', propKind: 'dumbbell', color: 0x0f172a, desc: 'Döküm çelik ev antrenman seti' },
  { id: 'cargo_mystery', name: 'Sürpriz VIP Kargo Kolisi', price: 590, icon: '📦', propKind: 'box', color: 0x2563eb, desc: 'HızlıKargo özel bantlı VIP teslimat kolisi' }
];

// Yuksek detayli çok parcali yuz cizimi (asla 2 kubik cop adam degil — mikro voksellerden >2x daha ince!)
function drawDetailedPortrait(ctx, x, y, w, h, avatar, animT = 0, speaking = false) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  // Arka plan studyo gradyani + neon seritler
  const bgGrad = ctx.createLinearGradient(x, y, x + w, y + h);
  bgGrad.addColorStop(0, avatar.bg[0]);
  bgGrad.addColorStop(1, avatar.bg[1]);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(x, y, w, h);

  // Studyo LED isik halkasi
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = Math.max(2, w * 0.025);
  ctx.beginPath();
  ctx.arc(x + w * 0.5, y + h * 0.45, Math.min(w, h) * 0.36, 0, Math.PI * 2);
  ctx.stroke();

  const cx = x + w * 0.5;
  const cy = y + h * 0.46 + Math.sin(animT * 2.2) * (h * 0.012);
  const r = Math.min(w, h) * 0.24;

  // Omuzlar & kiyafet (yaka & fermuar detayi ile)
  ctx.fillStyle = avatar.shirtColor;
  ctx.beginPath();
  ctx.ellipse(cx, y + h * 0.94, r * 1.45, r * 0.95, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.35, y + h * 0.72);
  ctx.lineTo(cx, y + h * 0.88);
  ctx.lineTo(cx + r * 0.35, y + h * 0.72);
  ctx.closePath();
  ctx.fill();

  // Boyun + golge
  ctx.fillStyle = avatar.skin;
  ctx.fillRect(cx - r * 0.24, cy + r * 0.7, r * 0.48, r * 0.45);
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.fillRect(cx - r * 0.24, cy + r * 0.7, r * 0.48, r * 0.14);

  // Kulaklar
  ctx.fillStyle = avatar.skin;
  for (const sgn of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + sgn * r * 0.86, cy + r * 0.04, r * 0.16, r * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Kafa (yumusak oval cizim + yanak alligi)
  ctx.fillStyle = avatar.skin;
  ctx.beginPath();
  ctx.ellipse(cx, cy, r * 0.84, r * 0.98, 0, 0, Math.PI * 2);
  ctx.fill();

  // Yanak sicakligi
  ctx.fillStyle = 'rgba(244,63,94,0.14)';
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.44, cy + r * 0.2, r * 0.18, r * 0.1, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + r * 0.44, cy + r * 0.2, r * 0.18, r * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();

  // Gozler: ak, iris, goz bebegi, isik yansimasi & goz kirpma
  const blink = Math.sin(animT * 1.9 + r) > 0.97 ? 0.15 : 1;
  for (const sgn of [-1, 1]) {
    const ex = cx + sgn * r * 0.32;
    const ey = cy - r * 0.05;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ex, ey, r * 0.15, r * 0.11 * blink, 0, 0, Math.PI * 2);
    ctx.fill();
    if (blink > 0.3) {
      ctx.fillStyle = avatar.eyeColor;
      ctx.beginPath();
      ctx.arc(ex, ey, r * 0.075, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.arc(ex, ey, r * 0.038, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex + r * 0.028, ey - r * 0.028, r * 0.022, 0, Math.PI * 2);
      ctx.fill();
    }
    // Kaslar
    ctx.strokeStyle = avatar.hairColor;
    ctx.lineWidth = Math.max(1.5, r * 0.07);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - r * 0.15, ey - r * 0.2);
    ctx.quadraticCurveTo(ex, ey - r * 0.26, ex + r * 0.15, ey - r * 0.19);
    ctx.stroke();
  }

  // Burun kemeri ve ucu
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = Math.max(1.2, r * 0.045);
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.03);
  ctx.lineTo(cx - r * 0.05, cy + r * 0.22);
  ctx.lineTo(cx + r * 0.06, cy + r * 0.25);
  ctx.stroke();

  // Sakal opsiyonu
  if (avatar.beard) {
    ctx.fillStyle = avatar.hairColor;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.56, r * 0.62, r * 0.42, 0, 0, Math.PI);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Agiz / Dudak + konusma animasyonu
  const talkOpen = speaking ? (0.04 + Math.abs(Math.sin(animT * 9)) * 0.11) : 0.03;
  ctx.fillStyle = '#be123c';
  ctx.beginPath();
  if (avatar.mood === 0 || speaking) {
    ctx.ellipse(cx, cy + r * 0.48, r * 0.22, r * talkOpen, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - r * 0.14, cy + r * 0.43, r * 0.28, r * 0.04);
  } else {
    ctx.strokeStyle = '#9f1239';
    ctx.lineWidth = Math.max(1.6, r * 0.06);
    ctx.arc(cx, cy + r * 0.42, r * 0.2, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }

  // Sac stilleri (0..5 farkli kesim)
  ctx.fillStyle = avatar.hairColor;
  ctx.beginPath();
  const hs = avatar.hairStyle % 6;
  if (hs === 0 || hs === 2) {
    ctx.ellipse(cx, cy - r * 0.68, r * 0.88, r * 0.44, -0.06, Math.PI * 0.9, Math.PI * 2.1);
    ctx.fill();
  } else if (hs === 1 || hs === 4) {
    ctx.arc(cx, cy - r * 0.18, r * 0.94, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();
    ctx.fillRect(cx - r * 0.92, cy - r * 0.22, r * 0.18, r * 0.82);
    ctx.fillRect(cx + r * 0.74, cy - r * 0.22, r * 0.18, r * 0.82);
  } else {
    ctx.ellipse(cx, cy - r * 0.75, r * 0.8, r * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Gozluk
  if (avatar.glasses) {
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = Math.max(1.4, r * 0.055);
    ctx.strokeRect(cx - r * 0.52, cy - r * 0.2, r * 0.42, r * 0.28);
    ctx.strokeRect(cx + r * 0.1, cy - r * 0.2, r * 0.42, r * 0.28);
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.1, cy - r * 0.06);
    ctx.lineTo(cx + r * 0.1, cy - r * 0.06);
    ctx.stroke();
  }

  // Oyuncu kulakligi
  if (avatar.headphones) {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = Math.max(2.4, r * 0.11);
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.06, r * 0.98, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(cx - r * 1.06, cy - r * 0.24, r * 0.22, r * 0.48);
    ctx.fillRect(cx + r * 0.84, cy - r * 0.24, r * 0.22, r * 0.48);
  }

  ctx.restore();
}

export class SmartTVSystem {
  constructor({ scene, voxelWorld, props, spendMoney, notify, lockPointer, getPlayerPos } = {}) {
    this.scene = scene || null;
    this.vw = voxelWorld || null;
    this.props = props || null;
    this.spendMoney = spendMoney || (() => true);
    this.notify = notify || (() => {});
    this.lockPointer = lockPointer || (() => {});
    this.getPlayerPos = getPlayerPos || (() => null);

    this.creators = generateVidiAkisCreators();
    this.activeTV = null;
    this.open = false;
    this.mode = 'home'; // 'home' | 'vidiakis' | 'creator' | 'sinevizyon' | 'atahaber' | 'hizlikargo' | 'player'
    this.selectedCategory = 'Tumu';
    this.searchQuery = '';
    this.creatorPage = 0;
    this.selectedCreator = this.creators[0];
    this.sineTab = 'dizi';
    this.newsIdx = 0;
    this.volume = 72;
    this.muted = false;

    // Video Player durumu
    this.activeMedia = null; // { kind, title, subtitle, creator, video, durationSec, sceneType, palette, subtitles }
    this.minimizedMedia = null;
    this.playing = false;
    this.playTime = 0;
    this.playbackSpeed = 1.0;
    this.quality = '4K Ultra';
    this.subtitleLang = 'tr'; // 'off' | 'tr' | 'en'
    this.dubLang = 'tr';      // 'tr' | 'en' | 'studio'
    this.settingsOpen = false;
    this.playerIdleTime = 0;
    this.hudHidden = false;
    this.HUD_HIDE_DELAY = 3.0;

    // Air-Mouse konumu (% cinsinden 0..100 TV icerisinde)
    this.airMouse = { xPct: 50, yPct: 50, active: true };
    this.deliveries = [];

    this._root = null;
    this._canvas = null;
    this._ctx = null;
    this._screenLayer = null;
    this._hudTop = null;
    this._hudBot = null;
    this._cursorEl = null;
    this._bodyEl = null;
    this._subOverlay = null;
    this._animT = 0;
    this._redrawAcc = 0;

    if (typeof document !== 'undefined') {
      this._buildDOM();
    }
  }

  isOpen() {
    return this.open;
  }

  openForTV(tv) {
    if (!tv || tv.broken) return false;
    this.activeTV = tv;
    this.open = true;
    this.playerIdleTime = 0;
    this.hudHidden = false;
    this.settingsOpen = false;
    if (this._root) {
      this._root.style.display = 'flex';
      this._updateTitleBar();
      this._renderScreenUI();
    }
    if (typeof document !== 'undefined' && document.pointerLockElement && document.exitPointerLock) {
      document.exitPointerLock();
    }
    return true;
  }

  close() {
    this.open = false;
    this.settingsOpen = false;
    if (this._root) this._root.style.display = 'none';
    if (this.activeTV && this.activeTV.setCustomRenderer) {
      const media = this.activeMedia || this.minimizedMedia;
      const sys = this;
      if (media) {
        this.activeTV.setCustomRenderer((ctx, w, h, t) => sys._drawLiveMediaScene(ctx, w, h, t, media));
      } else {
        this.activeTV.setCustomRenderer((ctx, w, h, t) => sys._drawHomeStandbyScene(ctx, w, h, t));
      }
    }
    this.lockPointer?.();
  }

  tryInteract(playerPos) {
    if (!playerPos || !this.vw) return false;
    const list = [];
    if (this.vw.homeTV) list.push(this.vw.homeTV);
    if (Array.isArray(this.vw.smartTVs)) list.push(...this.vw.smartTVs);
    let best = null, bd = 5.4;
    for (const tv of list) {
      if (!tv || tv.broken || !tv.isPremium || !tv.pos) continue;
      const d = Math.hypot(playerPos.x - tv.pos.x, playerPos.z - tv.pos.z);
      if (d < bd && Math.abs(playerPos.y - tv.pos.y) < 3.6) {
        bd = d;
        best = tv;
      }
    }
    if (!best) return false;
    return this.openForTV(best);
  }

  openApp(appId) {
    this.notifyPointerActivity();
    this.settingsOpen = false;
    if (appId === 'home') this.mode = 'home';
    else if (appId === 'vidiakis') this.mode = 'vidiakis';
    else if (appId === 'sinevizyon') this.mode = 'sinevizyon';
    else if (appId === 'atahaber') {
      const ch = ATAHABER_CHANNELS[this.newsIdx % ATAHABER_CHANNELS.length];
      this.playMedia({
        kind: 'atahaber',
        title: ch.title,
        subtitle: `Sunucu: ${ch.anchor} • Canlı Yayın`,
        durationSec: 3600,
        sceneType: 'atahaber',
        channelData: ch,
        subtitles: [[0, 9999, ch.ticker]]
      });
      this.mode = 'atahaber';
    } else if (appId === 'hizlikargo') {
      this.mode = 'hizlikargo';
    }
    this._renderScreenUI();
  }

  openCreator(creatorOrIndex) {
    this.notifyPointerActivity();
    const cr = typeof creatorOrIndex === 'number'
      ? this.creators[Math.max(0, Math.min(this.creators.length - 1, creatorOrIndex))]
      : creatorOrIndex;
    if (!cr) return;
    this.selectedCreator = cr;
    this.mode = 'creator';
    this._renderScreenUI();
  }

  playCreatorVideo(creatorIdx, videoIdx = 0) {
    const cr = this.creators[creatorIdx] || this.creators[0];
    const vid = cr.videos[videoIdx] || cr.videos[0];
    this.selectedCreator = cr;
    this.playMedia({
      kind: 'vidiakis',
      title: vid.title,
      subtitle: `${cr.name} (${cr.handle}) • ${vid.gameTitle}`,
      creator: cr,
      video: vid,
      durationSec: vid.durationSec,
      sceneType: vid.sceneType,
      subtitles: vid.subtitles
    });
  }

  playMedia(media) {
    this.activeMedia = media;
    this.minimizedMedia = null;
    this.mode = 'player';
    this.playing = true;
    this.playTime = 0;
    this.settingsOpen = false;
    this.playerIdleTime = 0;
    this.hudHidden = false;
    this._renderScreenUI();
  }

  minimizePlayerToVidiAkis() {
    this.notifyPointerActivity();
    if (!this.activeMedia) return;
    this.minimizedMedia = this.activeMedia;
    this.activeMedia = null;
    this.mode = 'vidiakis';
    this.hudHidden = false;
    this._renderScreenUI();
  }

  restoreMinimizedPlayer() {
    this.notifyPointerActivity();
    if (!this.minimizedMedia) return;
    this.activeMedia = this.minimizedMedia;
    this.minimizedMedia = null;
    this.mode = 'player';
    this.playing = true;
    this.hudHidden = false;
    this._renderScreenUI();
  }

  orderCargo(itemId) {
    this.notifyPointerActivity();
    const item = HIZLIKARGO_CATALOG.find(x => x.id === itemId);
    if (!item) return { ok: false, reason: 'not_found' };
    if (!this.spendMoney(item.price)) {
      this.notify?.(`❌ Yetersiz Boru! (${item.price} BR gerekli)`);
      this._renderScreenUI();
      return { ok: false, reason: 'funds' };
    }
    const baseDoor = this.activeTV?.roomDoorPos || this.getPlayerPos?.() || { x: 0, y: 1.0, z: 0 };
    const offX = (Math.random() - 0.5) * 0.9;
    const offZ = (Math.random() - 0.5) * 0.9;
    const dropPos = {
      x: Number((baseDoor.x + offX).toFixed(2)),
      y: Number(((baseDoor.y ?? 0.5) + 0.45).toFixed(2)),
      z: Number((baseDoor.z + offZ).toFixed(2))
    };
    let spawned = null;
    if (this.props && typeof this.props.add === 'function') {
      spawned = this.props.add(item.propKind, dropPos.x, dropPos.y, dropPos.z, {
        awake: true,
        color: item.color
      });
    } else if (this.props && typeof this.props.spawn === 'function') {
      spawned = this.props.spawn(item.propKind, dropPos.x, dropPos.y, dropPos.z, {
        color: item.color,
        label: item.name
      });
    }
    const record = {
      id: `ord_${Date.now()}_${this.deliveries.length + 1}`,
      item,
      dropPos,
      status: 'Kapıya Teslim Edildi ✅',
      timeLabel: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
    };
    this.deliveries.unshift(record);
    this.notify?.(`📦 ${item.name} bina/daire kapısına teslim edildi!`);
    this._renderScreenUI();
    return { ok: true, dropPos, spawned, record };
  }

  notifyPointerActivity() {
    this.playerIdleTime = 0;
    if (this.hudHidden) {
      this.hudHidden = false;
      this._applyPlayerHudVisibility();
    }
  }

  pressRemote(action) {
    this.notifyPointerActivity();
    if (action === 'power') { this.close(); return; }
    if (action === 'home') { this.openApp('home'); return; }
    if (action === 'back') {
      if (this.mode === 'player') {
        if (this.activeMedia?.kind === 'sinevizyon') this.openApp('sinevizyon');
        else this.minimizePlayerToVidiAkis();
      } else if (this.mode === 'creator') {
        this.openApp('vidiakis');
      } else if (this.mode !== 'home') {
        this.openApp('home');
      } else {
        this.close();
      }
      return;
    }
    if (action === 'vol_up') { this.volume = Math.min(100, this.volume + 8); this.muted = false; this._updateTitleBar(); return; }
    if (action === 'vol_dn') { this.volume = Math.max(0, this.volume - 8); this._updateTitleBar(); return; }
    if (action === 'mute') { this.muted = !this.muted; this._updateTitleBar(); return; }
    if (action === 'ch_up' || action === 'ch_dn') {
      const dir = action === 'ch_up' ? 1 : -1;
      this.newsIdx = (this.newsIdx + dir + ATAHABER_CHANNELS.length) % ATAHABER_CHANNELS.length;
      if (this.mode === 'atahaber' || this.activeMedia?.kind === 'atahaber') this.openApp('atahaber');
      return;
    }
    if (action === 'play_pause') {
      this.playing = !this.playing;
      this._updatePlayerBars();
      return;
    }
    if (action === 'seek_back') {
      this.playTime = Math.max(0, this.playTime - 10);
      this._updatePlayerBars();
      return;
    }
    if (action === 'seek_fwd') {
      const dur = this.activeMedia?.durationSec || 180;
      this.playTime = Math.min(dur, this.playTime + 10);
      this._updatePlayerBars();
      return;
    }
    if (action === 'up' || action === 'down' || action === 'left' || action === 'right') {
      const step = 11;
      if (action === 'up') this.airMouse.yPct = Math.max(4, this.airMouse.yPct - step);
      if (action === 'down') this.airMouse.yPct = Math.min(96, this.airMouse.yPct + step);
      if (action === 'left') this.airMouse.xPct = Math.max(4, this.airMouse.xPct - step);
      if (action === 'right') this.airMouse.xPct = Math.min(96, this.airMouse.xPct + step);
      this._syncAirMouseCursor();
      return;
    }
    if (action === 'ok') {
      this._clickAtAirMouse();
      return;
    }
    if (action === 'app_vidiakis') { this.openApp('vidiakis'); return; }
    if (action === 'app_sinevizyon') { this.openApp('sinevizyon'); return; }
    if (action === 'app_atahaber') { this.openApp('atahaber'); return; }
    if (action === 'app_hizlikargo') { this.openApp('hizlikargo'); return; }
  }

  update(dt) {
    this._animT += dt;
    if (!this.open) return;

    const active = this.activeMedia || this.minimizedMedia;
    if (active && this.playing) {
      this.playTime += dt * this.playbackSpeed;
      if (this.playTime >= (active.durationSec || 180)) {
        this.playTime = 0;
      }
    }

    if (this.mode === 'player' && this.playing) {
      this.playerIdleTime += dt;
      if (this.playerIdleTime >= this.HUD_HIDE_DELAY && !this.hudHidden && !this.settingsOpen) {
        this.hudHidden = true;
        this._applyPlayerHudVisibility();
      }
    } else if (this.hudHidden) {
      this.hudHidden = false;
      this._applyPlayerHudVisibility();
    }

    if (typeof document !== 'undefined' && this._ctx) {
      this._redrawAcc += dt;
      if (this._redrawAcc >= 0.045) {
        this._redrawAcc = 0;
        this._drawCanvasFrame();
        if (this.mode === 'player') this._updatePlayerBars();
      }
    }
  }

  _applyPlayerHudVisibility() {
    if (!this._hudTop || !this._hudBot) return;
    const hide = this.mode === 'player' && this.hudHidden;
    const val = hide ? '0' : '1';
    const pe = hide ? 'none' : 'auto';
    this._hudTop.style.opacity = val;
    this._hudTop.style.pointerEvents = pe;
    this._hudBot.style.opacity = val;
    this._hudBot.style.pointerEvents = pe;
    if (this._cursorEl) this._cursorEl.style.opacity = hide ? '0' : '1';
  }

  _updatePlayerBars() {
    if (!this._hudBot || !this.activeMedia) return;
    const dur = Math.max(1, this.activeMedia.durationSec || 180);
    const cur = Math.min(dur, this.playTime);
    const rem = Math.max(0, dur - cur);
    const timeEl = this._hudBot.querySelector('#stv-time');
    const progEl = this._hudBot.querySelector('#stv-prog');
    const playBtn = this._hudBot.querySelector('#stv-pp');
    if (timeEl) timeEl.textContent = `${formatTimeMMSS(cur)}  •  Kalan -${formatTimeMMSS(rem)}`;
    if (progEl) progEl.style.width = `${Math.min(100, (cur / dur) * 100).toFixed(1)}%`;
    if (playBtn) playBtn.textContent = this.playing ? '⏸ Duraklat' : '▶ Devam Et';

    if (this._subOverlay) {
      if (this.subtitleLang === 'off') {
        this._subOverlay.style.display = 'none';
      } else {
        const subs = this.activeMedia.subtitles || [];
        let line = '';
        for (const [s0, s1, txt] of subs) {
          if (cur >= s0 && cur <= s1) { line = txt; break; }
        }
        if (this.subtitleLang === 'en' && line) {
          line = `[EN] ${line.replace('Selam arkadaslar!', 'Hey everyone!').replace('Abone olmayi unutmayin!', 'Subscribe for more!')}`;
        }
        if (line) {
          this._subOverlay.textContent = line;
          this._subOverlay.style.display = 'block';
        } else {
          this._subOverlay.style.display = 'none';
        }
      }
    }
  }

  _drawHomeStandbyScene(ctx, w, h, t) {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#090d16');
    g.addColorStop(0.5, '#111827');
    g.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(56,189,248,0.12)';
    ctx.beginPath();
    ctx.arc(w * (0.3 + 0.1 * Math.sin(t * 0.4)), h * 0.4, h * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = `bold ${Math.round(h * 0.08)}px system-ui`;
    ctx.fillText('ATAŞEHİR OLED SMART TV', w * 0.08, h * 0.22);
    ctx.fillStyle = '#38bdf8';
    ctx.font = `${Math.round(h * 0.045)}px system-ui`;
    ctx.fillText('[E] Sihirli Kumanda & Hava Faresi ile Kontrol Et', w * 0.08, h * 0.31);
  }

  _drawCanvasFrame() {
    if (!this._ctx || !this._canvas) return;
    const ctx = this._ctx;
    const w = this._canvas.width;
    const h = this._canvas.height;
    const media = this.activeMedia || (this.mode === 'atahaber' ? { sceneType: 'atahaber', channelData: ATAHABER_CHANNELS[this.newsIdx % ATAHABER_CHANNELS.length] } : null);
    if (media && (this.mode === 'player' || this.mode === 'atahaber')) {
      this._drawLiveMediaScene(ctx, w, h, this._animT, media);
    } else {
      this._drawAmbientBackdrop(ctx, w, h, this._animT);
    }
  }

  _drawAmbientBackdrop(ctx, w, h, t) {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#070b14');
    grad.addColorStop(0.55, '#0f172a');
    grad.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(56,189,248,0.06)' : 'rgba(236,72,153,0.05)';
      ctx.beginPath();
      ctx.arc(w * (0.2 + i * 0.22 + Math.sin(t * 0.4 + i) * 0.06), h * (0.35 + Math.cos(t * 0.3 + i) * 0.14), h * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _drawLiveMediaScene(ctx, w, h, t, media) {
    const st = media.sceneType || 'fictional_game';
    ctx.save();
    if (st === 'atasehir_game') {
      // Atasehir gercek oynanis sahnesi + kosede yuz kamerasi (yuz detayli!)
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.65);
      sky.addColorStop(0, '#0284c7');
      sky.addColorStop(1, '#bae6fd');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Sehir silueti (mikro pikselli yapilar)
      for (let i = 0; i < 14; i++) {
        const bx = ((i * 84 - t * 42) % (w + 140) + (w + 140)) % (w + 140) - 70;
        const bh = 95 + ((i * 53) % 130);
        ctx.fillStyle = i % 3 === 0 ? '#1e293b' : i % 3 === 1 ? '#334155' : '#475569';
        ctx.fillRect(bx, h * 0.66 - bh, 64, bh);
        ctx.fillStyle = '#fef08a';
        for (let wy = h * 0.66 - bh + 12; wy < h * 0.64; wy += 16) {
          for (let wx = bx + 8; wx < bx + 54; wx += 14) {
            ctx.fillRect(wx, wy, 7, 9);
          }
        }
      }
      // Asfalt yol & cizgiler
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(0, h * 0.66, w, h * 0.34);
      ctx.fillStyle = '#facc15';
      for (let lx = -(t * 160) % 90; lx < w; lx += 90) {
        ctx.fillRect(lx, h * 0.81, 46, 7);
      }
      // Sari Taksi & Motosiklet
      const motoX = w * 0.45 + Math.sin(t * 2) * 35;
      const motoY = h * 0.77;
      ctx.fillStyle = '#09090b';
      ctx.beginPath(); ctx.arc(motoX - 24, motoY + 14, 14, 0, Math.PI * 2); ctx.arc(motoX + 28, motoY + 14, 14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(motoX - 28, motoY - 6, 56, 16);
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath(); ctx.arc(motoX - 4, motoY - 22, 12, 0, Math.PI * 2); ctx.fill();
      // HUD mini harita
      ctx.fillStyle = 'rgba(15,23,42,0.85)';
      ctx.fillRect(16, 16, 108, 108);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.strokeRect(16, 16, 108, 108);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(28, 32, 34, 42);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.arc(70, 72, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px system-ui';
      ctx.fillText('ATAŞEHİR CANLI', w * 0.42, 32);

      if (media.creator?.avatar) {
        drawDetailedPortrait(ctx, w - 188, h - 146, 164, 120, media.creator.avatar, t, true);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 3;
        ctx.strokeRect(w - 188, h - 146, 164, 120);
      }
    } else if (st === 'atahaber') {
      const ch = media.channelData || ATAHABER_CHANNELS[0];
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, ch.palette[0]);
      g.addColorStop(1, '#090d16');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // Haber masasi ve detaylı spiker portresi
      drawDetailedPortrait(ctx, w * 0.14, h * 0.14, w * 0.34, h * 0.62, this.creators[2].avatar, t, true);
      ctx.fillStyle = 'rgba(15,23,42,0.9)';
      ctx.fillRect(w * 0.08, h * 0.72, w * 0.46, h * 0.12);
      ctx.fillStyle = ch.palette[1];
      ctx.fillRect(w * 0.54, h * 0.16, w * 0.38, h * 0.52);
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${Math.round(h * 0.05)}px system-ui`;
      ctx.fillText(ch.title.slice(0, 32), w * 0.56, h * 0.28);
      ctx.font = `${Math.round(h * 0.036)}px system-ui`;
      ctx.fillText(`SUNUCU: ${ch.anchor}`, w * 0.56, h * 0.38);
      // Alt son dakika bandi
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(0, h * 0.88, w, h * 0.12);
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${Math.round(h * 0.038)}px system-ui`;
      const scrollX = w - ((t * 110) % (w + 900));
      ctx.fillText(ch.ticker, scrollX, h * 0.955);
    } else if (st === 'sinevizyon') {
      const pal = media.palette || ['#0f172a', '#a855f7', '#38bdf8'];
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, pal[0]);
      g.addColorStop(0.6, pal[1]);
      g.addColorStop(1, '#020617');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // Sinematik mektup kutusu (letterbox) + animasyonlu sahne karakterleri
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.arc(((i * 190 + t * 40) % w), h * (0.2 + (i % 3) * 0.22), 26 + (i % 3) * 14, 0, Math.PI * 2);
        ctx.fill();
      }
      drawDetailedPortrait(ctx, w * 0.33, h * 0.18, w * 0.34, h * 0.64, this.creators[(Math.floor(t / 4) % 12) + 1].avatar, t, true);
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h * 0.08);
      ctx.fillRect(0, h * 0.92, w, h * 0.08);
    } else {
      // VidiAkis kurgusal oyun veya icerik sahnesi + yayinci yuzu
      const col = media.creator?.avatar?.shirtColor || '#38bdf8';
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#0f172a');
      bg.addColorStop(1, col);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Kurgusal oyun / tema hareketli vektor manzara
      for (let i = 0; i < 8; i++) {
        const px = ((i * 135 + t * (55 + i * 7)) % (w + 100)) - 50;
        const py = h * 0.45 + Math.sin(t * 2.2 + i) * h * 0.22;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(56,189,248,0.28)';
        ctx.beginPath();
        ctx.arc(px, py, 22 + (i % 4) * 10, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(15,23,42,0.72)';
      ctx.fillRect(24, 24, w * 0.48, 44);
      ctx.fillStyle = '#f8fafc';
      ctx.font = `bold ${Math.round(h * 0.04)}px system-ui`;
      ctx.fillText(media.video?.gameTitle || 'Ozel Yayin', 38, 53);

      // Kosede gercekci detayli yuz kamerasi
      if (media.creator?.avatar) {
        drawDetailedPortrait(ctx, w - 210, h - 165, 186, 140, media.creator.avatar, t, true);
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 3;
        ctx.strokeRect(w - 210, h - 165, 186, 140);
      }
    }
    ctx.restore();
  }

  _buildDOM() {
    const root = document.createElement('div');
    root.id = 'smart-tv-overlay';
    root.style.cssText = [
      'position:fixed', 'inset:0', 'z-index:9600', 'display:none',
      'background:radial-gradient(circle at 38% 50%, rgba(15,23,42,0.96), rgba(2,6,23,0.99))',
      'align-items:center', 'justify-content:center', 'gap:26px', 'padding:22px',
      'font-family:system-ui,-apple-system,sans-serif', 'color:#f8fafc', 'user-select:none'
    ].join(';');

    // SOL / ORTA: ULTRA INCE CERCEVELI OLED TV EKRANI
    const tvShell = document.createElement('div');
    tvShell.style.cssText = [
      'position:relative', 'flex:1', 'max-width:1020px', 'aspect-ratio:16/9',
      'max-height:88vh', 'background:#05070c', 'border:4px solid #334155',
      'border-radius:14px', 'box-shadow:0 0 65px rgba(56,189,248,0.22), 0 25px 60px rgba(0,0,0,0.85)',
      'overflow:hidden', 'cursor:none'
    ].join(';');

    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 540;
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;';
    tvShell.appendChild(canvas);

    const screenLayer = document.createElement('div');
    screenLayer.style.cssText = 'position:absolute;inset:0;display:flex;flex-direction:column;';
    tvShell.appendChild(screenLayer);

    // Top bar
    const hudTop = document.createElement('div');
    hudTop.style.cssText = 'display:flex;align-items:center;justify-content:space-between;padding:10px 16px;background:linear-gradient(180deg,rgba(2,6,23,0.92),rgba(2,6,23,0.35));border-bottom:1px solid rgba(148,163,184,0.18);transition:opacity 0.3s ease;z-index:4;';
    screenLayer.appendChild(hudTop);

    // Body container
    const bodyEl = document.createElement('div');
    bodyEl.style.cssText = 'flex:1;overflow-y:auto;padding:14px 18px;position:relative;z-index:2;';
    screenLayer.appendChild(bodyEl);

    // Subtitle overlay (video izlerken HUD gizlense bile alt yazi gorunur!)
    const subOverlay = document.createElement('div');
    subOverlay.style.cssText = 'position:absolute;bottom:14px;left:50%;transform:translateX(-50%);background:rgba(2,6,23,0.78);padding:6px 14px;border-radius:8px;font-size:14px;font-weight:700;color:#f8fafc;text-align:center;max-width:78%;display:none;z-index:3;pointer-events:none;';
    tvShell.appendChild(subOverlay);

    // Bottom HUD (player controls)
    const hudBot = document.createElement('div');
    hudBot.style.cssText = 'display:none;flex-direction:column;gap:8px;padding:10px 16px 14px;background:linear-gradient(0deg,rgba(2,6,23,0.96),rgba(2,6,23,0.55));border-top:1px solid rgba(148,163,184,0.2);transition:opacity 0.3s ease;z-index:5;';
    screenLayer.appendChild(hudBot);

    // Hava Faresi Imleci (Air-Mouse)
    const cursorEl = document.createElement('div');
    cursorEl.style.cssText = [
      'position:absolute', 'left:50%', 'top:50%', 'width:22px', 'height:22px',
      'margin-left:-11px', 'margin-top:-11px', 'border-radius:50%',
      'border:2.5px solid #38bdf8', 'background:rgba(56,189,248,0.25)',
      'box-shadow:0 0 12px #38bdf8', 'pointer-events:none', 'z-index:20',
      'transition:opacity 0.25s ease'
    ].join(';');
    const dot = document.createElement('div');
    dot.style.cssText = 'width:6px;height:6px;border-radius:50%;background:#ffffff;position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);';
    cursorEl.appendChild(dot);
    tvShell.appendChild(cursorEl);

    // Mouse / Hava Faresi hareketi takibi
    tvShell.addEventListener('mousemove', (e) => {
      const rect = tvShell.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this.airMouse.xPct = Math.max(1, Math.min(99, ((e.clientX - rect.left) / rect.width) * 100));
        this.airMouse.yPct = Math.max(1, Math.min(99, ((e.clientY - rect.top) / rect.height) * 100));
        this._syncAirMouseCursor();
      }
      this.notifyPointerActivity();
    });
    tvShell.addEventListener('mousedown', () => this.notifyPointerActivity());

    // SAG BOS ALAN: DIKEY AKILLI KUMANDA (MAGIC REMOTE)
    const remote = document.createElement('div');
    remote.style.cssText = [
      'width:236px', 'flex-shrink:0', 'background:linear-gradient(180deg,#1e293b,#0f172a)',
      'border:2px solid #475569', 'border-radius:28px', 'padding:16px 14px',
      'display:flex', 'flex-direction:column', 'gap:12px',
      'box-shadow:0 20px 50px rgba(0,0,0,0.75), inset 0 1px 0 rgba(255,255,255,0.1)'
    ].join(';');

    const rBtn = (txt, action, bg = '#334155', extraCss = '') =>
      `<button type="button" data-act="${action}" style="background:${bg};color:#f8fafc;border:1px solid rgba(255,255,255,0.12);border-radius:10px;padding:7px 8px;font-weight:800;font-size:11.5px;cursor:pointer;${extraCss}">${txt}</button>`;

    remote.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;">
        ${rBtn('⏻ Kapat', 'power', '#b91c1c')}
        <span style="font-size:10px;color:#38bdf8;font-weight:800;letter-spacing:0.6px;">SİHİRLİ KUMANDA</span>
      </div>
      <div style="background:rgba(15,23,42,0.85);border:1px solid #334155;border-radius:10px;padding:6px 8px;font-size:10.5px;color:#94a3b8;text-align:center;">
        🖱️ <strong style="color:#e2e8f0">Hava Faresi Aktif</strong><br/>Ekranda gezdir &amp; sol tıkla ya da kumandayı kullan
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        ${rBtn('🏠 Ana Menü', 'home', '#1d4ed8')}
        ${rBtn('↩️ Geri', 'back', '#334155')}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;background:#090d16;padding:10px;border-radius:18px;border:1px solid #334155;">
        <div></div>${rBtn('▲', 'up', '#1e293b')}<div></div>
        ${rBtn('◄', 'left', '#1e293b')}${rBtn('OK', 'ok', '#0284c7')}${rBtn('►', 'right', '#1e293b')}
        <div></div>${rBtn('▼', 'down', '#1e293b')}<div></div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">
        ${rBtn('🔉 -', 'vol_dn')}${rBtn('🔇', 'mute')}${rBtn('🔊 +', 'vol_up')}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
        ${rBtn('CH -', 'ch_dn')}${rBtn('CH +', 'ch_up')}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;padding-top:4px;border-top:1px solid #334155;">
        ${rBtn('▶ VidiAkış', 'app_vidiakis', '#dc2626')}
        ${rBtn('🎬 SineVizyon', 'app_sinevizyon', '#d97706')}
        ${rBtn('📰 AtaHaber 24', 'app_atahaber', '#2563eb')}
        ${rBtn('📦 HızlıKargo', 'app_hizlikargo', '#059669')}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1.2fr 1fr;gap:6px;padding-top:4px;border-top:1px solid #334155;">
        ${rBtn('⏮ -10s', 'seek_back')}${rBtn('⏯', 'play_pause', '#0f766e')}${rBtn('⏭ +10s', 'seek_fwd')}
      </div>
    `;
    remote.querySelectorAll('button[data-act]').forEach(btn => {
      btn.addEventListener('click', () => this.pressRemote(btn.dataset.act));
    });

    root.appendChild(tvShell);
    root.appendChild(remote);
    document.body.appendChild(root);

    this._root = root;
    this._tvShell = tvShell;
    this._canvas = canvas;
    this._ctx = canvas.getContext('2d');
    this._screenLayer = screenLayer;
    this._hudTop = hudTop;
    this._hudBot = hudBot;
    this._bodyEl = bodyEl;
    this._cursorEl = cursorEl;
    this._subOverlay = subOverlay;
  }

  _syncAirMouseCursor() {
    if (!this._cursorEl) return;
    this._cursorEl.style.left = `${this.airMouse.xPct}%`;
    this._cursorEl.style.top = `${this.airMouse.yPct}%`;
  }

  _clickAtAirMouse() {
    if (!this._tvShell || typeof document === 'undefined') return;
    const rect = this._tvShell.getBoundingClientRect();
    const cx = rect.left + (rect.width * this.airMouse.xPct) / 100;
    const cy = rect.top + (rect.height * this.airMouse.yPct) / 100;
    const el = document.elementFromPoint(cx, cy);
    if (el && this._tvShell.contains(el)) {
      const btn = el.closest('button,[data-click]');
      if (btn) btn.click();
    }
  }

  _updateTitleBar() {
    if (!this._hudTop) return;
    const tvName = this.activeTV?.label || 'Lüks Akıllı OLED TV';
    const volStr = this.muted ? '🔇 Sessiz' : `🔊 %${this.volume}`;
    const isPlayer = this.mode === 'player';
    this._hudTop.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px;">
        <span style="font-weight:900;font-size:13px;color:#38bdf8;">📺 ${tvName}</span>
        ${isPlayer && this.activeMedia ? `<span style="font-size:12px;color:#e2e8f0;font-weight:700;">— ${this.activeMedia.title}</span>` : ''}
      </div>
      <div style="display:flex;align-items:center;gap:8px;">
        ${isPlayer ? `<button type="button" id="stv-min-btn" style="background:#0f172a;border:1px solid #38bdf8;color:#38bdf8;border-radius:8px;padding:4px 10px;font-size:11px;font-weight:800;cursor:pointer;">🗕 Küçült &amp; VidiAkış'a Dön</button>` : ''}
        ${this.mode !== 'home' ? `<button type="button" id="stv-home-btn" style="background:#1e293b;border:1px solid #475569;color:#f8fafc;border-radius:8px;padding:4px 10px;font-size:11px;font-weight:700;cursor:pointer;">🏠 Ana Menü</button>` : ''}
        <span style="font-size:11px;color:#94a3b8;font-weight:700;">${volStr}</span>
        <button type="button" id="stv-close-btn" style="background:#991b1b;border:none;color:#fff;border-radius:8px;padding:4px 10px;font-size:11px;font-weight:800;cursor:pointer;">ESC Kapat</button>
      </div>
    `;
    this._hudTop.querySelector('#stv-close-btn')?.addEventListener('click', () => this.close());
    this._hudTop.querySelector('#stv-home-btn')?.addEventListener('click', () => this.openApp('home'));
    this._hudTop.querySelector('#stv-min-btn')?.addEventListener('click', () => this.minimizePlayerToVidiAkis());
  }

  _renderScreenUI() {
    if (!this._bodyEl || !this._hudBot) return;
    this._updateTitleBar();
    this._bodyEl.innerHTML = '';
    this._hudBot.style.display = this.mode === 'player' ? 'flex' : 'none';
    this._applyPlayerHudVisibility();

    if (this.mode === 'home') {
      this._renderHome();
    } else if (this.mode === 'vidiakis') {
      this._renderVidiAkis();
    } else if (this.mode === 'creator') {
      this._renderCreatorProfile();
    } else if (this.mode === 'sinevizyon') {
      this._renderSineVizyon();
    } else if (this.mode === 'atahaber') {
      this._renderAtaHaberOverlay();
    } else if (this.mode === 'hizlikargo') {
      this._renderHizliKargo();
    } else if (this.mode === 'player') {
      this._renderPlayerHUD();
    }
  }

  _renderHome() {
    const feat = this.creators[0];
    this._bodyEl.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;">
        <div style="background:linear-gradient(120deg,rgba(37,99,235,0.35),rgba(15,23,42,0.85));border:1px solid rgba(56,189,248,0.4);border-radius:14px;padding:14px 18px;display:flex;justify-content:space-between;align-items:center;gap:14px;">
          <div>
            <div style="font-size:11px;font-weight:800;color:#38bdf8;letter-spacing:0.6px;">ÖNE ÇIKAN KANAL • VİDİAKIŞ</div>
            <div style="font-size:18px;font-weight:900;margin:3px 0;">${feat.name} — Ataşehir Oynuyor!</div>
            <div style="font-size:12px;color:#cbd5e1;">${feat.videos[0].title} • ${formatCompactCount(feat.subscribers)} Abone</div>
          </div>
          <button type="button" id="stv-play-feat" style="background:#ef4444;color:#fff;border:none;border-radius:10px;padding:10px 16px;font-weight:900;font-size:13px;cursor:pointer;">▶ Hemen İzle</button>
        </div>

        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;">
          <button type="button" data-app="vidiakis" style="background:linear-gradient(160deg,#dc2626,#7f1d1d);border:1px solid rgba(255,255,255,0.2);border-radius:14px;padding:18px 12px;color:#fff;cursor:pointer;text-align:left;">
            <div style="font-size:28px;">▶</div>
            <div style="font-weight:900;font-size:15px;margin-top:6px;">VidiAkış</div>
            <div style="font-size:11px;color:#fecaca;margin-top:2px;">500 Yayıncı &amp; Oyun</div>
          </button>
          <button type="button" data-app="sinevizyon" style="background:linear-gradient(160deg,#d97706,#78350f);border:1px solid rgba(255,255,255,0.2);border-radius:14px;padding:18px 12px;color:#fff;cursor:pointer;text-align:left;">
            <div style="font-size:28px;">🎬</div>
            <div style="font-weight:900;font-size:15px;margin-top:6px;">SineVizyon</div>
            <div style="font-size:11px;color:#fde68a;margin-top:2px;">Diziler, Filmler, Fragman</div>
          </button>
          <button type="button" data-app="atahaber" style="background:linear-gradient(160deg,#2563eb,#1e3a8a);border:1px solid rgba(255,255,255,0.2);border-radius:14px;padding:18px 12px;color:#fff;cursor:pointer;text-align:left;">
            <div style="font-size:28px;">📰</div>
            <div style="font-weight:900;font-size:15px;margin-top:6px;">AtaHaber 24</div>
            <div style="font-size:11px;color:#bfdbfe;margin-top:2px;">Canlı Haber &amp; Spor</div>
          </button>
          <button type="button" data-app="hizlikargo" style="background:linear-gradient(160deg,#059669,#064e3b);border:1px solid rgba(255,255,255,0.2);border-radius:14px;padding:18px 12px;color:#fff;cursor:pointer;text-align:left;">
            <div style="font-size:28px;">📦</div>
            <div style="font-weight:900;font-size:15px;margin-top:6px;">HızlıKargo</div>
            <div style="font-size:11px;color:#a7f3d0;margin-top:2px;">Daire/Villa Kapısına Sipariş</div>
          </button>
        </div>

        <div style="font-size:12px;font-weight:800;color:#94a3b8;margin-top:2px;">POPÜLER VİDİAKIŞ YAYINCILARINDAN SEÇKİLER (TOPLAM 500 KANAL)</div>
        <div id="stv-home-picks" style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;"></div>
      </div>
    `;
    this._bodyEl.querySelector('#stv-play-feat')?.addEventListener('click', () => this.playCreatorVideo(0, 0));
    this._bodyEl.querySelectorAll('button[data-app]').forEach(b => {
      b.addEventListener('click', () => this.openApp(b.dataset.app));
    });
    const picks = this._bodyEl.querySelector('#stv-home-picks');
    for (const idx of [0, 1, 14, 42]) {
      const cr = this.creators[idx];
      const card = document.createElement('button');
      card.type = 'button';
      card.style.cssText = 'background:rgba(15,23,42,0.86);border:1px solid #334155;border-radius:10px;padding:8px;color:#f8fafc;cursor:pointer;text-align:left;';
      card.innerHTML = `<div style="font-weight:800;font-size:12px;">${cr.name}</div><div style="font-size:10.5px;color:#38bdf8;">${cr.handle}</div><div style="font-size:10px;color:#94a3b8;margin-top:3px;">${formatCompactCount(cr.subscribers)} Abone • ${cr.category}</div>`;
      card.addEventListener('click', () => this.openCreator(cr));
      picks.appendChild(card);
    }
  }

  _makeAvatarDataURL(avatar, size = 76) {
    if (typeof document === 'undefined') return '';
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const cx = c.getContext('2d');
    drawDetailedPortrait(cx, 0, 0, size, size, avatar, this._animT, false);
    return c.toDataURL();
  }

  _renderVidiAkis() {
    const q = this.searchQuery.trim().toLowerCase();
    const filtered = this.creators.filter(cr => {
      if (this.selectedCategory !== 'Tumu' && cr.category !== this.selectedCategory) return false;
      if (q && !cr.name.toLowerCase().includes(q) && !cr.handle.toLowerCase().includes(q) && !cr.videos[0].title.toLowerCase().includes(q)) return false;
      return true;
    });

    const pageSize = 18;
    const maxPage = Math.max(0, Math.ceil(filtered.length / pageSize) - 1);
    this.creatorPage = Math.min(this.creatorPage, maxPage);
    const slice = filtered.slice(this.creatorPage * pageSize, (this.creatorPage + 1) * pageSize);

    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:10px;';

    // Uste arama + kategori cubugu
    const bar = document.createElement('div');
    bar.style.cssText = 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;background:rgba(15,23,42,0.85);padding:8px 10px;border-radius:10px;border:1px solid #334155;';
    bar.innerHTML = `
      <span style="font-weight:900;color:#ef4444;font-size:14px;">▶ VidiAkış</span>
      <span style="font-size:11px;color:#94a3b8;">(${filtered.length}/500 Kanal)</span>
      <input id="stv-search" type="text" value="${this.searchQuery.replace(/"/g, '')}" placeholder="Yayıncı veya video ara..." style="background:#020617;color:#f8fafc;border:1px solid #475569;border-radius:7px;padding:4px 9px;font-size:11.5px;width:185px;" />
      <div id="stv-cats" style="display:flex;gap:4px;flex-wrap:wrap;flex:1;"></div>
    `;
    wrap.appendChild(bar);

    const catsEl = bar.querySelector('#stv-cats');
    for (const cat of ['Tumu', ...CATEGORIES]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const active = this.selectedCategory === cat;
      btn.textContent = cat;
      btn.style.cssText = `background:${active ? '#ef4444' : '#1e293b'};color:#f8fafc;border:none;border-radius:6px;padding:3px 8px;font-size:10.5px;font-weight:700;cursor:pointer;`;
      btn.addEventListener('click', () => { this.selectedCategory = cat; this.creatorPage = 0; this._renderScreenUI(); });
      catsEl.appendChild(btn);
    }

    const searchInp = bar.querySelector('#stv-search');
    searchInp.addEventListener('input', () => {
      this.searchQuery = searchInp.value;
      this.creatorPage = 0;
      this._renderScreenUI();
    });

    const grid = document.createElement('div');
    grid.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);gap:10px;';
    for (const cr of slice) {
      const v0 = cr.videos[0];
      const imgUrl = this._makeAvatarDataURL(cr.avatar, 72);
      const card = document.createElement('div');
      card.style.cssText = 'background:rgba(15,23,42,0.9);border:1px solid #334155;border-radius:10px;padding:9px;display:flex;flex-direction:column;gap:7px;';
      card.innerHTML = `
        <div style="display:flex;gap:8px;align-items:center;">
          ${imgUrl ? `<img src="${imgUrl}" width="46" height="46" style="border-radius:50%;border:2px solid ${cr.avatar.shirtColor};flex-shrink:0;" />` : ''}
          <div style="min-width:0;flex:1;">
            <div style="font-weight:800;font-size:12px;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${cr.name} ${cr.verified ? '☑️' : ''}</div>
            <div style="font-size:10px;color:#38bdf8;">${cr.handle} • ${cr.category}</div>
            <div style="font-size:10px;color:#94a3b8;">${formatCompactCount(cr.subscribers)} Abone • 👍 ${formatCompactCount(cr.totalLikes)}</div>
          </div>
        </div>
        <div style="font-size:11px;font-weight:700;color:#e2e8f0;line-height:1.25;">${v0.title}</div>
        <div style="display:flex;gap:6px;margin-top:auto;">
          <button type="button" class="va-play" style="flex:1;background:#dc2626;color:#fff;border:none;border-radius:6px;padding:5px;font-size:11px;font-weight:800;cursor:pointer;">▶ İzle</button>
          <button type="button" class="va-prof" style="background:#1e293b;color:#cbd5e1;border:1px solid #475569;border-radius:6px;padding:5px 8px;font-size:11px;font-weight:700;cursor:pointer;">Profil</button>
        </div>
      `;
      card.querySelector('.va-play').addEventListener('click', () => this.playCreatorVideo(cr.index, 0));
      card.querySelector('.va-prof').addEventListener('click', () => this.openCreator(cr));
      grid.appendChild(card);
    }
    wrap.appendChild(grid);

    // Sayfalama + Mini oynatici (eger kucultulmusse)
    const pager = document.createElement('div');
    pager.style.cssText = 'display:flex;justify-content:space-between;align-items:center;padding:4px 0;';
    pager.innerHTML = `
      <button type="button" id="va-prev" ${this.creatorPage <= 0 ? 'disabled' : ''} style="background:#1e293b;color:#fff;border:1px solid #475569;border-radius:7px;padding:5px 12px;font-size:11px;font-weight:800;cursor:pointer;">◀ Önceki 18</button>
      <span style="font-size:11.5px;color:#cbd5e1;font-weight:700;">Sayfa ${this.creatorPage + 1} / ${maxPage + 1}</span>
      <button type="button" id="va-next" ${this.creatorPage >= maxPage ? 'disabled' : ''} style="background:#1e293b;color:#fff;border:1px solid #475569;border-radius:7px;padding:5px 12px;font-size:11px;font-weight:800;cursor:pointer;">Sonraki 18 ▶</button>
    `;
    pager.querySelector('#va-prev').addEventListener('click', () => { if (this.creatorPage > 0) { this.creatorPage--; this._renderScreenUI(); } });
    pager.querySelector('#va-next').addEventListener('click', () => { if (this.creatorPage < maxPage) { this.creatorPage++; this._renderScreenUI(); } });
    wrap.appendChild(pager);

    if (this.minimizedMedia) {
      const pip = document.createElement('div');
      pip.style.cssText = 'position:sticky;bottom:4px;margin-left:auto;width:270px;background:#0f172a;border:2px solid #ef4444;border-radius:10px;padding:8px 10px;display:flex;justify-content:space-between;align-items:center;gap:8px;box-shadow:0 8px 25px rgba(0,0,0,0.7);';
      pip.innerHTML = `<div style="min-width:0;"><div style="font-size:10px;color:#ef4444;font-weight:800;">KÜÇÜLTÜLMÜŞ OYNATICI</div><div style="font-size:11px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${this.minimizedMedia.title}</div></div><button type="button" style="background:#ef4444;color:#fff;border:none;border-radius:7px;padding:5px 9px;font-size:11px;font-weight:800;cursor:pointer;">Büyüt</button>`;
      pip.querySelector('button').addEventListener('click', () => this.restoreMinimizedPlayer());
      wrap.appendChild(pip);
    }

    this._bodyEl.appendChild(wrap);
  }

  _renderCreatorProfile() {
    const cr = this.selectedCreator || this.creators[0];
    const imgUrl = this._makeAvatarDataURL(cr.avatar, 112);
    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:12px;';
    wrap.innerHTML = `
      <div style="display:flex;align-items:center;gap:16px;background:rgba(15,23,42,0.9);border:1px solid #334155;border-radius:14px;padding:14px 18px;">
        ${imgUrl ? `<img src="${imgUrl}" width="84" height="84" style="border-radius:50%;border:3px solid ${cr.avatar.shirtColor};" />` : ''}
        <div style="flex:1;">
          <div style="font-size:19px;font-weight:900;">${cr.name} ${cr.verified ? '☑️' : ''}</div>
          <div style="font-size:12px;color:#38bdf8;font-weight:700;">${cr.handle} • Kategori: ${cr.category}</div>
          <div style="font-size:11.5px;color:#cbd5e1;margin-top:4px;">${cr.bio}</div>
          <div style="display:flex;gap:14px;margin-top:7px;font-size:11.5px;font-weight:800;color:#e2e8f0;">
            <span>👥 ${formatCompactCount(cr.subscribers)} Abone</span>
            <span>✨ ${formatCompactCount(cr.followers)} Takipçi</span>
            <span>👍 ${formatCompactCount(cr.totalLikes)} Beğeni</span>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:7px;">
          <button type="button" id="cp-sub" style="background:${cr.subscribed ? '#334155' : '#ef4444'};color:#fff;border:none;border-radius:9px;padding:8px 14px;font-weight:800;font-size:12px;cursor:pointer;">${cr.subscribed ? '✔ Abonesin' : '+ Abone Ol'}</button>
          <button type="button" id="cp-back" style="background:#1e293b;color:#cbd5e1;border:1px solid #475569;border-radius:9px;padding:6px 12px;font-weight:700;font-size:11px;cursor:pointer;">← Tüm Kanallar</button>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;">
        ${cr.videos.map((v, idx) => `
          <div style="background:rgba(15,23,42,0.88);border:1px solid #334155;border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:6px;">
            <div style="font-size:10px;color:#38bdf8;font-weight:800;">${v.gameTitle} • ${formatTimeMMSS(v.durationSec)}</div>
            <div style="font-weight:800;font-size:12.5px;line-height:1.3;">${v.title}</div>
            <div style="font-size:10.5px;color:#94a3b8;">👁 ${formatCompactCount(v.views)} • 👍 ${formatCompactCount(v.likes)}</div>
            <div style="display:flex;gap:6px;margin-top:auto;">
              <button type="button" class="cp-play" data-idx="${idx}" style="flex:1;background:#dc2626;color:#fff;border:none;border-radius:7px;padding:6px;font-weight:800;font-size:11.5px;cursor:pointer;">▶ Oynat</button>
              <button type="button" class="cp-like" data-idx="${idx}" style="background:${v.liked ? '#2563eb' : '#1e293b'};color:#fff;border:1px solid #475569;border-radius:7px;padding:6px 10px;font-weight:800;font-size:11px;cursor:pointer;">👍 ${v.liked ? 'Beğenildi' : 'Beğen'}</button>
            </div>
          </div>
        `).join('')}
      </div>
    `;
    wrap.querySelector('#cp-sub').addEventListener('click', () => {
      cr.subscribed = !cr.subscribed;
      cr.subscribers += cr.subscribed ? 1 : -1;
      this._renderScreenUI();
    });
    wrap.querySelector('#cp-back').addEventListener('click', () => this.openApp('vidiakis'));
    wrap.querySelectorAll('.cp-play').forEach(b => b.addEventListener('click', () => this.playCreatorVideo(cr.index, Number(b.dataset.idx))));
    wrap.querySelectorAll('.cp-like').forEach(b => b.addEventListener('click', () => {
      const v = cr.videos[Number(b.dataset.idx)];
      v.liked = !v.liked;
      v.likes += v.liked ? 1 : -1;
      cr.totalLikes += v.liked ? 1 : -1;
      this._renderScreenUI();
    }));
    this._bodyEl.appendChild(wrap);
  }

  _renderSineVizyon() {
    const tabs = [
      { id: 'dizi', label: '📺 Diziler' },
      { id: 'film', label: '🎥 Filmler' },
      { id: 'fragman', label: '🎞️ Fragmanlar' }
    ];
    const items = SINEVIZYON_ITEMS.filter(x => x.kind === this.sineTab);
    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:12px;';
    wrap.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;background:rgba(15,23,42,0.88);padding:10px 14px;border-radius:10px;border:1px solid #334155;">
        <span style="font-weight:900;font-size:15px;color:#f59e0b;">🎬 SineVizyon Sinema &amp; Dizi Platformu</span>
        <div style="display:flex;gap:6px;">
          ${tabs.map(t => `<button type="button" data-tab="${t.id}" style="background:${this.sineTab === t.id ? '#d97706' : '#1e293b'};color:#fff;border:none;border-radius:7px;padding:5px 12px;font-weight:800;font-size:11.5px;cursor:pointer;">${t.label}</button>`).join('')}
        </div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:12px;">
        ${items.map(it => `
          <div style="background:linear-gradient(145deg,${it.palette[0]},#090d16);border:1px solid ${it.palette[1]};border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:6px;">
            <div style="display:flex;justify-content:space-between;font-size:10.5px;color:${it.palette[2]};font-weight:800;">
              <span>${it.tag}</span><span>${it.year} • ${formatTimeMMSS(it.durationSec)}</span>
            </div>
            <div style="font-weight:900;font-size:15px;">${it.title}</div>
            <div style="font-size:11.5px;color:#cbd5e1;line-height:1.35;">${it.desc}</div>
            <button type="button" data-sv="${it.id}" style="margin-top:auto;align-self:flex-start;background:#d97706;color:#fff;border:none;border-radius:8px;padding:7px 14px;font-weight:800;font-size:12px;cursor:pointer;">▶ 4K İzle</button>
          </div>
        `).join('')}
      </div>
    `;
    wrap.querySelectorAll('button[data-tab]').forEach(b => b.addEventListener('click', () => { this.sineTab = b.dataset.tab; this._renderScreenUI(); }));
    wrap.querySelectorAll('button[data-sv]').forEach(b => b.addEventListener('click', () => {
      const it = SINEVIZYON_ITEMS.find(x => x.id === b.dataset.sv);
      if (!it) return;
      this.playMedia({
        kind: 'sinevizyon',
        title: it.title,
        subtitle: `SineVizyon • ${it.tag}`,
        durationSec: it.durationSec,
        sceneType: 'sinevizyon',
        palette: it.palette,
        subtitles: [
          [0, 12, `${it.title} — ${it.desc}`],
          [12, 9999, 'Ozel sahneler ve yuksek cozunurluklu goruntu kalitesiyle keyifli seyirler!']
        ]
      });
    }));
    this._bodyEl.appendChild(wrap);
  }

  _renderAtaHaberOverlay() {
    const ch = ATAHABER_CHANNELS[this.newsIdx % ATAHABER_CHANNELS.length];
    const bar = document.createElement('div');
    bar.style.cssText = 'position:absolute;top:10px;left:16px;right:16px;display:flex;justify-content:space-between;align-items:center;pointer-events:auto;';
    bar.innerHTML = `
      <span style="background:rgba(220,38,38,0.92);padding:4px 10px;border-radius:6px;font-weight:900;font-size:11.5px;">🔴 CANLI • KANAL ${ch.num}</span>
      <div style="display:flex;gap:6px;">
        ${ATAHABER_CHANNELS.map((c, idx) => `<button type="button" data-ch="${idx}" style="background:${idx === this.newsIdx ? '#2563eb' : 'rgba(15,23,42,0.85)'};color:#fff;border:1px solid #475569;border-radius:6px;padding:4px 9px;font-size:11px;font-weight:700;cursor:pointer;">CH ${c.num}</button>`).join('')}
      </div>
    `;
    bar.querySelectorAll('button[data-ch]').forEach(b => b.addEventListener('click', () => {
      this.newsIdx = Number(b.dataset.ch);
      this.openApp('atahaber');
    }));
    this._bodyEl.appendChild(bar);
  }

  _renderHizliKargo() {
    const door = this.activeTV?.roomDoorPos;
    const doorTxt = door ? `Teslimat Konumu: Bina/Daire Girişi (${door.x.toFixed(0)}, ${door.z.toFixed(0)})` : 'Teslimat Konumu: Bulunduğun Bina Kapısı';
    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:12px;';
    wrap.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;background:rgba(6,78,59,0.55);border:1px solid #10b981;border-radius:10px;padding:10px 14px;">
        <div>
          <div style="font-weight:900;font-size:15px;color:#34d399;">📦 HızlıKargo — Televizyondan Anında Kapıya Teslimat</div>
          <div style="font-size:11px;color:#a7f3d0;">${doorTxt}</div>
        </div>
        <span style="font-size:11px;color:#d1fae5;font-weight:700;">Sipariş sayısı: ${this.deliveries.length}</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;">
        ${HIZLIKARGO_CATALOG.map(it => `
          <div style="background:rgba(15,23,42,0.9);border:1px solid #334155;border-radius:10px;padding:11px;display:flex;flex-direction:column;gap:6px;">
            <div style="font-size:26px;">${it.icon}</div>
            <div style="font-weight:800;font-size:13px;">${it.name}</div>
            <div style="font-size:11px;color:#94a3b8;">${it.desc}</div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:auto;">
              <span style="font-weight:900;color:#4ade80;font-size:13px;">${it.price} BR</span>
              <button type="button" data-ord="${it.id}" style="background:#059669;color:#fff;border:none;border-radius:7px;padding:6px 10px;font-weight:800;font-size:11px;cursor:pointer;">Sipariş Ver</button>
            </div>
          </div>
        `).join('')}
      </div>
      ${this.deliveries.length ? `
        <div style="background:rgba(15,23,42,0.85);border:1px solid #334155;border-radius:10px;padding:8px 12px;">
          <div style="font-size:11px;font-weight:800;color:#94a3b8;margin-bottom:4px;">SON TESLİMATLAR</div>
          ${this.deliveries.slice(0, 3).map(d => `<div style="font-size:11.5px;color:#e2e8f0;">• [${d.timeLabel}] ${d.item.icon} ${d.item.name} — <span style="color:#4ade80;">${d.status}</span></div>`).join('')}
        </div>
      ` : ''}
    `;
    wrap.querySelectorAll('button[data-ord]').forEach(b => b.addEventListener('click', () => this.orderCargo(b.dataset.ord)));
    this._bodyEl.appendChild(wrap);
  }

  _renderPlayerHUD() {
    if (!this._hudBot || !this.activeMedia) return;
    const dur = Math.max(1, this.activeMedia.durationSec || 180);
    const subLabels = { off: 'Altyazı: Kapalı', tr: 'Altyazı: Türkçe', en: 'Altyazı: İngilizce' };
    const dubLabels = { tr: 'Ses: Türkçe', en: 'Ses: İngilizce Dublaj', studio: 'Ses: Stüdyo HD' };

    this._hudBot.innerHTML = `
      <div id="stv-seek-wrap" style="width:100%;height:10px;background:#334155;border-radius:99px;cursor:pointer;overflow:hidden;">
        <div id="stv-prog" style="height:100%;width:0%;background:linear-gradient(90deg,#ef4444,#38bdf8);"></div>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:6px;">
          <button type="button" id="stv-rw" style="background:#1e293b;color:#fff;border:1px solid #475569;border-radius:7px;padding:4px 9px;font-size:11px;font-weight:800;cursor:pointer;">⏮ -10s</button>
          <button type="button" id="stv-pp" style="background:#ef4444;color:#fff;border:none;border-radius:7px;padding:4px 12px;font-size:11px;font-weight:900;cursor:pointer;">${this.playing ? '⏸ Duraklat' : '▶ Devam Et'}</button>
          <button type="button" id="stv-fw" style="background:#1e293b;color:#fff;border:1px solid #475569;border-radius:7px;padding:4px 9px;font-size:11px;font-weight:800;cursor:pointer;">⏭ +10s</button>
          <span id="stv-time" style="font-size:11.5px;color:#e2e8f0;font-weight:700;margin-left:6px;">${formatTimeMMSS(this.playTime)}  •  Kalan -${formatTimeMMSS(dur - this.playTime)}</span>
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          <button type="button" id="stv-sub-btn" style="background:#1e293b;color:#f8fafc;border:1px solid #475569;border-radius:7px;padding:4px 9px;font-size:11px;font-weight:700;cursor:pointer;">💬 ${subLabels[this.subtitleLang]}</button>
          <button type="button" id="stv-dub-btn" style="background:#1e293b;color:#f8fafc;border:1px solid #475569;border-radius:7px;padding:4px 9px;font-size:11px;font-weight:700;cursor:pointer;">🎙️ ${dubLabels[this.dubLang]}</button>
          <button type="button" id="stv-set-btn" style="background:${this.settingsOpen ? '#0284c7' : '#1e293b'};color:#f8fafc;border:1px solid #475569;border-radius:7px;padding:4px 9px;font-size:11px;font-weight:700;cursor:pointer;">⚙️ Ayarlar (${this.quality} • ${this.playbackSpeed}x)</button>
        </div>
      </div>
      ${this.settingsOpen ? `
        <div style="display:flex;gap:12px;align-items:center;background:#0f172a;border:1px solid #38bdf8;border-radius:8px;padding:6px 12px;font-size:11px;">
          <span>Kalite:</span>
          ${['4K Ultra', '1080p HD', '720p'].map(q => `<button type="button" class="stv-q" data-q="${q}" style="background:${this.quality === q ? '#0284c7' : '#1e293b'};color:#fff;border:none;border-radius:5px;padding:3px 8px;cursor:pointer;font-weight:700;">${q}</button>`).join('')}
          <span style="margin-left:10px;">Hız:</span>
          ${[0.5, 1, 1.5, 2].map(sp => `<button type="button" class="stv-sp" data-sp="${sp}" style="background:${this.playbackSpeed === sp ? '#0284c7' : '#1e293b'};color:#fff;border:none;border-radius:5px;padding:3px 8px;cursor:pointer;font-weight:700;">${sp}x</button>`).join('')}
        </div>
      ` : ''}
    `;

    this._hudBot.querySelector('#stv-seek-wrap')?.addEventListener('click', (e) => {
      const r = e.currentTarget.getBoundingClientRect();
      if (r.width > 0) {
        const pct = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
        this.playTime = pct * dur;
        this.notifyPointerActivity();
        this._updatePlayerBars();
      }
    });
    this._hudBot.querySelector('#stv-rw')?.addEventListener('click', () => this.pressRemote('seek_back'));
    this._hudBot.querySelector('#stv-pp')?.addEventListener('click', () => { this.pressRemote('play_pause'); this._renderPlayerHUD(); });
    this._hudBot.querySelector('#stv-fw')?.addEventListener('click', () => this.pressRemote('seek_fwd'));
    this._hudBot.querySelector('#stv-sub-btn')?.addEventListener('click', () => {
      this.notifyPointerActivity();
      const order = ['off', 'tr', 'en'];
      this.subtitleLang = order[(order.indexOf(this.subtitleLang) + 1) % order.length];
      this._renderPlayerHUD();
    });
    this._hudBot.querySelector('#stv-dub-btn')?.addEventListener('click', () => {
      this.notifyPointerActivity();
      const order = ['tr', 'en', 'studio'];
      this.dubLang = order[(order.indexOf(this.dubLang) + 1) % order.length];
      this._renderPlayerHUD();
    });
    this._hudBot.querySelector('#stv-set-btn')?.addEventListener('click', () => {
      this.notifyPointerActivity();
      this.settingsOpen = !this.settingsOpen;
      this._renderPlayerHUD();
    });
    this._hudBot.querySelectorAll('.stv-q').forEach(b => b.addEventListener('click', () => { this.quality = b.dataset.q; this._renderPlayerHUD(); }));
    this._hudBot.querySelectorAll('.stv-sp').forEach(b => b.addEventListener('click', () => { this.playbackSpeed = Number(b.dataset.sp) || 1; this._renderPlayerHUD(); }));
    this._updatePlayerBars();
  }
}
