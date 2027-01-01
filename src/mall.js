import * as THREE from 'three';
import { Kit, P } from './kit.js';
import { IS_MOBILE } from './config.js';
import { sound } from './audio.js';

// ─────────────────────────────────────────────────────────────────────────────
// AVM İÇ MEKANI:
//  • Küçük AVM (eğitim haritası) + DEV 5x ATAŞEHİR MEGA AVM (Alt P1 Otopark + 4 Kat)
//  • Doğru zemin hizası: WALK_ROWS = [12, 24, 36, 48] -> y = [6.0, 12.0, 18.0, 24.0] m
//  • Zemin katta 24 m çapında dev silindirik kristal havuz/şelale (yüzülebilir/girilebilir,
//    duvarlarına ve tabanına dolu renkli taşlar, yüzen yapraklar, kırılabilir fıskiyeler,
//    duvarı kırılınca fiziksel Torricelli su taşması)
//  • Üzerine çıkınca çalışan gerçekçi çift yönlü yürüyen merdivenler (P1 -> F0 -> F1 -> F2 -> F3)
//  • Casa Mexicana (Meksika restoranı + Mariachi müziği), manzaralı balkonlar,
//    yemek katında her dükkâna ait peçeteli sandalyeler ve akşamları dolup taşan kalabalık!
// ─────────────────────────────────────────────────────────────────────────────
const COL = [P.BRICK, P.GOLD, P.LAMP_BLUE, P.LAMP_GREEN, P.LAMP_PINK, P.LAMP_ORANGE, P.LAMP_PURPLE, P.WHITE, P.BLACK, P.GRASS];
const FLOOR_ROWS = [1, 14, 26, 38];          // Küçük eğitim AVM'si için kat satırları

// Dükkân türleri: ad, tabela renkleri
const SHOPS = {
  tisort: ['TİŞÖRT & MODA', 0x7c3aed, 0xffffff],
  jean: ['JEAN DÜNYASI', 0x1d4ed8, 0xffffff],
  elektronik: ['TEKNO MARKET', 0x0f172a, 0x38bdf8],
  ayakkabi: ['AYAKKABI', 0xdc2626, 0xffffff],
  market: ['MİNİ MARKET', 0x16a34a, 0xffffff],
  oyuncak: ['OYUNCAK', 0xf59e0b, 0x111827],
  kitap: ['KİTABEVİ', 0x78350f, 0xfef3c7],
  mucevher: ['KUYUMCU', 0x111827, 0xfacc15],
  spor: ['SPOR', 0xea580c, 0xffffff],
  kozmetik: ['GÜZELLİK', 0xdb2777, 0xffffff],
  eczane: ['ECZANE', 0x15803d, 0xffffff],
  mobilya: ['MOBİLYA', 0x92400e, 0xffffff],
  doner: ['DÖNER EVİ', 0xb91c1c, 0xfde68a],
  lahmacun: ['LAHMACUN', 0x9a3412, 0xffffff],
  pizza: ['PİZZA EXPRESS', 0xdc2626, 0xffffff],
  burger: ['BURGER HOUSE', 0xdc2626, 0xfacc15],
  kebap: ['ŞİŞ KEBAP', 0x7c2d12, 0xfef3c7],
  tavuk: ['KIZARMIŞ TAVUK', 0xfacc15, 0xb91c1c],
  dondurma: ['DONDURMA & WAFFLE', 0xf472b6, 0xffffff],
  kahve: ['STARBEANS KAFE', 0x3f2a1d, 0xfef3c7],
  donut: ['DONAT', 0xec4899, 0xffffff],
  baklava: ['BAKLAVA & TATLI', 0xca8a04, 0x3f1d0b],
  kumpir: ['KUMPİR DÜNYASI', 0xd97706, 0xffffff],
  sushi: ['SUSHI & ASYA', 0x111827, 0xf87171],
  cigkofte: ['ÇİĞ KÖFTE', 0x15803d, 0xfef08a],
  mexican: ['CASA MEXICANA', 0xdc2626, 0xfacc15],
  anadolu_moda: ['ANADOLU MODA', 0x0f172a, 0x38bdf8],
  market3x: ['ŞEHİR MARKET 3X', 0x16a34a, 0xfef08a],
  spor_siyah: ['SPOR ARENA', 0x09090b, 0xf97316],
  kort_spor: ['PRO KORT SPOR', 0x09090b, 0x38bdf8]
};

const PLAN = [
  ['tisort', 'elektronik', 'ayakkabi', 'market', 'kahve', 'donut', 'oyuncak', 'kitap', 'kozmetik', 'mucevher', 'donut', 'dondurma'],
  ['jean', 'tisort', 'spor', 'mobilya', 'donut', 'kahve', 'elektronik', 'oyuncak', 'mucevher', 'kozmetik', 'kahve', 'dondurma'],
  ['eczane', 'tisort', 'ayakkabi', 'jean', 'dondurma', 'donut', 'spor', 'market', 'kitap', 'elektronik', 'kahve', 'kahve'],
  ['doner', 'lahmacun', 'pizza', 'burger', 'kahve', 'donut', 'kebap', 'tavuk', 'sushi', 'baklava', 'dondurma', 'kahve']
];

const FOOD = new Set(['doner', 'lahmacun', 'pizza', 'burger', 'kebap', 'tavuk', 'dondurma', 'kahve', 'baklava', 'kumpir', 'sushi', 'cigkofte', 'donut', 'mexican']);
const KITCHEN_HAT = new Set(['doner', 'lahmacun', 'pizza', 'burger', 'kebap', 'tavuk', 'baklava', 'kumpir', 'sushi', 'cigkofte', 'mexican']);

// Gerçekçi yemek fotoğraflı elektronik TV menü verileri (yalnız public/images/food/ altındaki doğrulanmış 14 dosya!)
const FOOD_TV_MENUS = {
  burger:   [
    { name: 'DOUBLE CHEDDAR', price: '175 BR', img: './images/food/double_burger.jpg', bg: '#7f1d1d' },
    { name: 'ÇITIR TAVUK MENÜ', price: '155 BR', img: './images/food/fried_chicken.jpg', bg: '#92400e' }
  ],
  dondurma: [
    { name: 'ÇİKOLATALI WAFFLE', price: '140 BR', img: './images/food/waffle_chocolate.jpg', bg: '#831843' },
    { name: 'MEYVELİ WAFFLE KUP', price: '130 BR', img: './images/food/waffle_cup.jpg', bg: '#9d174d' }
  ],
  kahve: [
    { name: 'TÜRK KAHVESİ', price: '65 BR', img: './images/food/turkish_coffee.jpg', bg: '#451a03' },
    { name: 'ÇİKOLATALI KRUVASAN', price: '85 BR', img: './images/food/croissant_chocolate.jpg', bg: '#713f12' }
  ],
  doner: [
    { name: 'ET DÖNER DÜRÜM', price: '135 BR', img: './images/food/doner_wrap.jpg', bg: '#991b1b' },
    { name: 'TEREYAĞLI İSKENDER', price: '195 BR', img: './images/food/iskender.jpg', bg: '#7c2d12' }
  ],
  kebap: [
    { name: 'ADANA KEBAP', price: '210 BR', img: './images/food/adana_kebap.jpg', bg: '#7c2d12' },
    { name: 'ÖZEL İSKENDER', price: '225 BR', img: './images/food/iskender.jpg', bg: '#991b1b' }
  ],
  tavuk: [
    { name: 'ÇITIR KOVA TAVUK', price: '165 BR', img: './images/food/fried_chicken.jpg', bg: '#b45309' },
    { name: 'CHICKEN BURGER', price: '145 BR', img: './images/food/double_burger.jpg', bg: '#92400e' }
  ],
  donut: [
    { name: 'KARIŞIK DONUT', price: '95 BR', img: './images/food/donut_assorted.jpg', bg: '#9d174d' },
    { name: 'ÇİKOLATALI KRUVASAN', price: '85 BR', img: './images/food/croissant_chocolate.jpg', bg: '#78350f' }
  ],
  baklava: [
    { name: 'TİRAMİSU & TRİLEÇE', price: '115 BR', img: './images/food/tiramisu_trilece.jpg', bg: '#713f12' },
    { name: 'ÇİLEKLİ CHEESECAKE', price: '125 BR', img: './images/food/cheesecake_strawberry.jpg', bg: '#881337' }
  ],
  sushi: [
    { name: 'SOMON SUSHI SET', price: '260 BR', img: './images/food/sushi_set.jpg', bg: '#0f172a' },
    { name: 'ASYA BOWL', price: '165 BR', img: './images/food/kumpir.jpg', bg: '#1e293b' }
  ],
  kumpir: [
    { name: 'KARIŞIK KUMPİR', price: '140 BR', img: './images/food/kumpir.jpg', bg: '#9a3412' },
    { name: 'ÇITIR TAVUK', price: '120 BR', img: './images/food/fried_chicken.jpg', bg: '#b45309' }
  ],
  lahmacun: [
    { name: 'FIRIN KEBAP MENÜ', price: '145 BR', img: './images/food/adana_kebap.jpg', bg: '#9a3412' },
    { name: 'ÖZEL DÜRÜM', price: '130 BR', img: './images/food/doner_wrap.jpg', bg: '#7c2d12' }
  ],
  pizza: [
    { name: 'ŞEF BURGER & PİZZA', price: '180 BR', img: './images/food/double_burger.jpg', bg: '#991b1b' },
    { name: 'ÇITIR KOMBO', price: '160 BR', img: './images/food/fried_chicken.jpg', bg: '#7f1d1d' }
  ],
  mexican: [
    { name: 'TACO & BURRITO SET', price: '165 BR', img: './images/food/doner_wrap.jpg', bg: '#991b1b' },
    { name: 'ACILI IZGARA', price: '195 BR', img: './images/food/adana_kebap.jpg', bg: '#166534' }
  ],
  cigkofte: [
    { name: 'ÇİĞ KÖFTE DÜRÜM', price: '85 BR', img: './images/food/doner_wrap.jpg', bg: '#166534' },
    { name: 'AİLE PORSİYON', price: '150 BR', img: './images/food/kumpir.jpg', bg: '#14532d' }
  ]
};

const _foodMenuImgCache = new Map();
function addElectronicMenuTV(world, { x, y, z, yaw = 0, w = 3.8, h = 1.9, title = 'MENÜ', accentHex = 0xf59e0b, type = 'burger', itemsOffset = 0 }) {
  world.breakableMenus = world.breakableMenus || [];
  const rawItems = FOOD_TV_MENUS[type] || FOOD_TV_MENUS.burger;
  const items = itemsOffset ? [rawItems[1 % rawItems.length], rawItems[0]] : rawItems;
  const accentCss = '#' + (accentHex >>> 0).toString(16).padStart(6, '0');

  const tvGrp = new THREE.Group();
  tvGrp.position.set(x, y, z);
  tvGrp.rotation.y = yaw;

  const frameMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
  const frameMesh = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, h + 0.18, 0.14), frameMat);
  tvGrp.add(frameMesh);

  let canvas = null, ctx = null, tex = null;
  if (typeof document !== 'undefined') {
    canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    ctx = canvas.getContext('2d');
    tex = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  }

  const screenMat = new THREE.MeshBasicMaterial({
    map: tex || null,
    color: tex ? 0xffffff : 0x1e293b,
    toneMapped: false
  });
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), screenMat);
  screenMesh.position.z = 0.085;
  tvGrp.add(screenMesh);

  world.scene.add(tvGrp);
  if (world.decor) world.decor.push(tvGrp);
  tvGrp.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(tvGrp).expandByScalar(0.18);

  const drawMenu = (broken = false, glitchPhase = false, crackPt = null) => {
    if (!ctx || !tex) return;
    if (broken) {
      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, 512, 256);
      if (glitchPhase) {
        for (let i = 0; i < 16; i++) {
          const gy = (i * 17 + 9) % 248;
          ctx.fillStyle = i % 3 === 0 ? 'rgba(56,189,248,0.34)' : (i % 3 === 1 ? 'rgba(244,63,94,0.28)' : 'rgba(255,255,255,0.22)');
          ctx.fillRect((i * 41) % 140, gy, 170 + (i * 29) % 250, 2 + (i % 4));
        }
      }
      const ix = crackPt ? crackPt.x : 256;
      const iy = crackPt ? crackPt.y : 128;
      ctx.strokeStyle = glitchPhase ? '#cbd5e1' : '#64748b';
      ctx.lineWidth = glitchPhase ? 2.6 : 2.0;
      for (let r = 0; r < 9; r++) {
        const ang = (r / 9) * Math.PI * 2 + (r % 2) * 0.18;
        ctx.beginPath();
        ctx.moveTo(ix, iy);
        ctx.lineTo(ix + Math.cos(ang) * 68, iy + Math.sin(ang) * 52);
        ctx.lineTo(ix + Math.cos(ang + 0.15) * 195, iy + Math.sin(ang + 0.15) * 138);
        ctx.stroke();
      }
      ctx.fillStyle = '#000000';
      ctx.beginPath(); ctx.arc(ix, iy, 15, 0, Math.PI * 2); ctx.fill();
      if (glitchPhase) {
        ctx.fillStyle = 'rgba(226,232,240,0.85)';
        ctx.font = 'bold 14px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('NO SIGNAL // EKRAN BOZULDU', 256, 238);
      }
      tex.needsUpdate = true;
      return;
    }

    // Canlı elektronik TV menü arka planı ve başlık çubuğu
    ctx.fillStyle = '#0b1120';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = accentCss;
    ctx.fillRect(0, 0, 512, 42);
    ctx.fillStyle = 'rgba(15,23,42,0.72)';
    ctx.fillRect(0, 0, 512, 42);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 21px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(title, 18, 28);
    ctx.fillStyle = '#4ade80';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'right';
    ctx.fillText('● CANLI MENÜ TV', 494, 26);

    for (let i = 0; i < 2; i++) {
      const it = items[i % items.length];
      const cx = 18 + i * 244;
      const cy = 54;
      const cw = 232, ch = 188;
      ctx.fillStyle = '#111827';
      ctx.fillRect(cx, cy, cw, ch);
      ctx.strokeStyle = accentCss;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(cx, cy, cw, ch);

      // Görsel alanı (yüklenene kadar renkli şık yemek kartı)
      ctx.fillStyle = it.bg || '#1e293b';
      ctx.fillRect(cx + 8, cy + 8, cw - 16, 122);
      const cached = _foodMenuImgCache.get(it.img);
      if (cached && cached.complete && cached.naturalWidth > 0) {
        const iw = cached.naturalWidth, ih = cached.naturalHeight;
        const dw = cw - 16, dh = 122;
        const scale = Math.max(dw / iw, dh / ih);
        const sw = dw / scale, sh = dh / scale;
        ctx.drawImage(cached, (iw - sw) * 0.5, (ih - sh) * 0.5, sw, sh, cx + 8, cy + 8, dw, dh);
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.font = 'bold 15px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(it.name, cx + cw * 0.5, cy + 74);
      }

      // Yemek adı + Beru fiyat etiketi
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(it.name.slice(0, 20), cx + 10, cy + 154);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(cx + 10, cy + 162, 92, 20);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(it.price, cx + 56, cy + 177);
    }
    tex.needsUpdate = true;
  };

  drawMenu(false, false, null);

  const rec = {
    mesh: screenMesh,
    frame: tvGrp,
    box,
    broken: false,
    shopType: type,
    title,
    images: items.map(it => it.img),
    hitAt(_hitPt) {
      if (this.broken) return;
      this.broken = true;
      const crackPt = {
        x: 256 + (Math.random() - 0.5) * 140,
        y: 128 + (Math.random() - 0.5) * 70
      };
      drawMenu(true, true, crackPt);
      screenMat.color.setHex(0x64748b);
      if (typeof setTimeout === 'function') {
        setTimeout(() => {
          drawMenu(true, false, crackPt);
          screenMat.color.setHex(0x1e293b);
        }, 260);
      }
      sound.playGlassBreak && sound.playGlassBreak();
    }
  };
  world.breakableMenus.push(rec);

  // Tarayıcı ortamında gerçek yemek fotoğraflarını asenkron yükle ve kart üzerine çiz
  if (typeof Image !== 'undefined') {
    for (let i = 0; i < items.length; i++) {
      const url = items[i].img;
      let img = _foodMenuImgCache.get(url);
      if (!img) {
        img = new Image();
        img.src = url;
        _foodMenuImgCache.set(url, img);
      }
      if (!img.complete) {
        img.addEventListener('load', () => {
          if (!rec.broken) drawMenu(false, false, null);
        }, { once: true });
      }
    }
  }
  return rec;
}

const PRODUCTS = {
  tisort: [['bag', 3], ['shirt', 3], ['gift', 2]],
  jean: [['bag', 3], ['pants', 3], ['shoe', 3]],
  elektronik: [['phone', 14], ['laptop', 6], ['desktop_pc', 4], ['game_console', 7], ['remote', 4], ['cash_register', 2]],
  ayakkabi: [['shoe', 16], ['box', 3]],
  market: [['can', 18], ['bottle', 8], ['box', 4], ['bag', 3], ['cash_register', 1]],
  oyuncak: [['teddy', 4], ['toycar', 7], ['ball', 4], ['gift', 3]],
  kitap: [['book', 12]],
  mucevher: [['gift', 7]],
  spor: [['dumbbell', 9], ['ball', 10], ['shoe', 6], ['shirt', 4], ['bottle', 3]],
  kozmetik: [['bottle', 9], ['gift', 4]],
  anadolu_moda: [['shirt', 16], ['jacket', 12], ['pants', 14], ['shoe', 10], ['bag', 8], ['gift', 6], ['cash_register', 4]],
  market3x: [['can', 28], ['bottle', 14], ['box', 10], ['bag', 6], ['coffee', 6], ['cash_register', 3]],
  spor_siyah: [['ball', 16], ['dumbbell', 12], ['shoe', 8], ['shirt', 6], ['bottle', 4], ['cash_register', 2]],
  kort_spor: [['ball', 16], ['dumbbell', 10], ['shoe', 8], ['shirt', 6], ['bottle', 4], ['cash_register', 2]],
  eczane: [['bottle', 8], ['gift', 5]],
  mobilya: [['cushion', 3], ['plant', 3], ['book', 2]],
  doner: [['doner_wrap', 6], ['tray', 3], ['ayran', 4]],
  lahmacun: [['lahmacun', 8], ['ayran', 4]],
  pizza: [['pizzaslice', 10], ['pizzabox', 3], ['cola', 4]],
  burger: [['burger', 9], ['cola', 5], ['tray', 3]],
  kebap: [['kebap_plate', 6], ['tray', 2], ['ayran', 4]],
  tavuk: [['tray', 5], ['cola', 4]],
  dondurma: [['donut_strawberry', 5], ['coffee', 4]],
  kahve: [['coffee', 10], ['donut_choco', 4]],
  baklava: [['sweet', 9]],
  kumpir: [['tray', 4], ['cola', 4]],
  sushi: [['tray', 6], ['bottle', 4]],
  cigkofte: [['doner_wrap', 7], ['ayran', 4]],
  donut: [['donut_choco', 8], ['donut_strawberry', 8], ['coffee', 5]],
  mexican: [['doner_wrap', 6], ['lahmacun', 5], ['tray', 4], ['cola', 5]]
};

export function furnishMall(lm, x1, y1, z1, x2, y2, z2, MALL_FLOOR) {
  const kit = new Kit(lm.world), world = lm.world, vox = world.voxels;
  world.workers = world.workers || [];
  world.residents = world.residents || [];
  world.robberyZones = world.robberyZones || [];
  world.escalators = world.escalators || [];
  world.diningVenues = world.diningVenues || [];
  world.mallPools = world.mallPools || [];
  world.mallFountains = world.mallFountains || [];
  world.mexicanMusicZones = world.mexicanMusicZones || [];

  const bX = (u) => Math.round(1.5 * (u - 0.5)), bZ = bX;
  const xc = Math.round((x1 + x2) / 2), zc = Math.round((z1 + z2) / 2);
  const cxV = bX(xc), czV = bZ(zc);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pickOne = (a) => a[Math.floor(Math.random() * a.length)];

  // ══════════════════════════════════════════════════════════════════════════
  // DEV 3x ANKARA KEÇİÖREN AVM (Alt P1 Otopark + 4 Kat + 30 m Silindir Çeşme + Karşılıklı Mağazalar + Giriş Güvenliği)
  // ══════════════════════════════════════════════════════════════════════════
  if ((x2 - x1) >= 70 || (z2 - z1) >= 70) {
    const SLAB_ROWS = [11, 23, 35, 47];
    const WALK_ROWS = [12, 24, 36, 48]; // Exact walk surface y = [6.0, 12.0, 18.0, 24.0] m
    const X0v = bX(x1) + 1, X1v = bX(x2 + 1) - 2;
    const Z0v = bZ(z1) + 1, Z1v = bZ(z2 + 1) - 2;
    const ATRIUM_R = 30; // 30 voxel = 15.0 m yarıçap (30 m çapında Keçiören AVM günışığı galerisi & dev çeşme!)
    const cxM = cxV * 0.5, czM = czV * 0.5;
    world.trashBins = world.trashBins || [];

    // 1. ÜST KAT DÖŞEMELERİNDE GERÇEK SİLİNDİRİK ATRIUM DELİĞİ + CAM KORKULUK
    for (let k = 1; k < 4; k++) {
      const S_row = SLAB_ROWS[k];
      const F_walk = WALK_ROWS[k];
      for (let ix = cxV - ATRIUM_R - 2; ix <= cxV + ATRIUM_R + 2; ix++) {
        for (let iz = czV - ATRIUM_R - 2; iz <= czV + ATRIUM_R + 2; iz++) {
          const d = Math.hypot(ix - cxV, iz - czV);
          if (d <= ATRIUM_R) {
            kit.clr(ix, S_row, iz, ix, S_row, iz);
          } else if (d <= ATRIUM_R + 1.35) {
            kit.put(ix, F_walk, iz, ix, F_walk + 1, iz, P.GLASS);
            kit.put(ix, F_walk + 2, iz, ix, F_walk + 2, iz, P.GOLD);
          }
        }
      }
    }

    // 2. ZEMİN KAT DEV SİLİNDİRİK LAGOON ÇEŞME (24 m Çap • Şelale • Dolu Renkli Taşlar • Yapraklar • Kırılabilir Fıskiye & Fiziksel Taşma)
    {
      const POOL_FLOOR_Y = 5.0;  // iy = 9 top surface
      const INITIAL_WATER_Y = 5.92;
      const rimVoxels = [];

      // Havuz silindir duvarı (iy = 10..12) + Doğu/Batı suya giriş merdiven açıklığı
      for (let ix = cxV - ATRIUM_R - 2; ix <= cxV + ATRIUM_R + 2; ix++) {
        for (let iz = czV - ATRIUM_R - 2; iz <= czV + ATRIUM_R + 2; iz++) {
          const d = Math.hypot(ix - cxV, iz - czV);
          if (d >= ATRIUM_R - 0.3 && d <= ATRIUM_R + 1.2) {
            const isWalkEntry = Math.abs(iz - czV) <= 3 && Math.abs(ix - cxV) >= ATRIUM_R - 2;
            const nx = (ix - cxV) / (d || 1), nz = (iz - czV) / (d || 1);
            if (isWalkEntry) {
              // Suya yürünebilir sığ basamaklı giriş
              kit.put(ix, 10, iz, ix, 10, iz, P.WHITE);
              kit.clr(ix, 11, iz, ix, 13, iz);
            } else {
              kit.put(ix, 10, iz, ix, 12, iz, P.WHITE);
              kit.put(ix, 12, iz, ix, 12, iz, (ix + iz) % 4 === 0 ? P.LAMP_BLUE : P.WHITE);
              rimVoxels.push({ key: `${ix},10,${iz}`, x: ix * 0.5, y: 5.25, z: iz * 0.5, nx, nz });
              rimVoxels.push({ key: `${ix},11,${iz}`, x: ix * 0.5, y: 5.75, z: iz * 0.5, nx, nz });
            }
          }
        }
      }

      // Merkez 3 Kademeli Şelale Kulesi (iy = 10..19)
      const wfCoreKeys = [];
      for (let ix = cxV - 6; ix <= cxV + 6; ix++) {
        for (let iz = czV - 6; iz <= czV + 6; iz++) {
          const d = Math.hypot(ix - cxV, iz - czV);
          if (d <= 5.6) kit.put(ix, 10, iz, ix, 13, iz, P.WHITE);
          if (d <= 3.6) kit.put(ix, 14, iz, ix, 16, iz, d > 2.6 ? P.LAMP_BLUE : P.WHITE);
          if (d <= 1.8) {
            kit.put(ix, 17, iz, ix, 19, iz, P.WHITE);
            kit.put(ix, 20, iz, ix, 20, iz, P.GOLD);
            wfCoreKeys.push(`${ix},18,${iz}`, `${ix},19,${iz}`);
          }
        }
      }

      // 12 adet vurularak kırılabilen fıskiye başlığı (30m atrium havuzunda halka halinde)
      const jets = [];
      for (let ji = 0; ji < 12; ji++) {
        const ang = (ji / 12) * Math.PI * 2;
        const rad = ji % 2 === 0 ? 22.0 : 12.5;
        const jx = Math.round(cxV + Math.cos(ang) * rad);
        const jz = Math.round(czV + Math.sin(ang) * rad);
        kit.put(jx, 10, jz, jx, 11, jz, P.SLATE);
        kit.put(jx, 12, jz, jx, 12, jz, P.LAMP_BLUE);
        const wPos = new THREE.Vector3(jx * 0.5, 6.35, jz * 0.5);
        jets.push({
          x: wPos.x, y: wPos.y, z: wPos.z,
          vx: -Math.cos(ang) * 2.5,
          vy: 4.8 + (ji % 2) * 1.4,
          vz: -Math.sin(ang) * 2.5,
          keys: [`${jx},11,${jz}`, `${jx},12,${jz}`],
          dead: false,
          hitRadius: 1.05
        });
      }

      // Kristal berrak turkuaz su yüzeyi & taban kostik parıltısı (14.8m yarıçap = ~30m gölet)
      const waterGeo = new THREE.CircleGeometry(14.8, 48);
      waterGeo.rotateX(-Math.PI / 2);
      const baseWaterY = new Float32Array(waterGeo.attributes.position.count);
      const wPosAttr = waterGeo.attributes.position;
      for (let i = 0; i < wPosAttr.count; i++) baseWaterY[i] = wPosAttr.getY(i);
      const waterMat = new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.44,
        roughness: 0.05,
        metalness: 0.12,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const waterMesh = new THREE.Mesh(waterGeo, waterMat);
      waterMesh.position.set(cxM, INITIAL_WATER_Y, czM);
      waterMesh.renderOrder = 3;
      world.scene.add(waterMesh);
      world.decor.push(waterMesh);

      const causticMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.28,
        depthWrite: false
      });
      const causticMesh = new THREE.Mesh(new THREE.CircleGeometry(14.7, 40), causticMat);
      causticMesh.rotation.x = -Math.PI / 2;
      causticMesh.position.set(cxM, POOL_FLOOR_Y + 0.025, czM);
      world.scene.add(causticMesh);
      world.decor.push(causticMesh);

      // Şelale akan su perdeleri (3 katmanlı kayan doku)
      const wfCv = document.createElement('canvas');
      wfCv.width = 128; wfCv.height = 128;
      const wfCtx = wfCv.getContext('2d');
      const grad = wfCtx.createLinearGradient(0, 0, 128, 0);
      grad.addColorStop(0, 'rgba(224,242,254,0.25)');
      grad.addColorStop(0.5, 'rgba(56,189,248,0.65)');
      grad.addColorStop(1, 'rgba(224,242,254,0.25)');
      wfCtx.fillStyle = grad; wfCtx.fillRect(0, 0, 128, 128);
      for (let s = 0; s < 24; s++) {
        wfCtx.fillStyle = 'rgba(255,255,255,0.55)';
        wfCtx.fillRect((s * 17) % 120, (s * 29) % 110, 4, 24);
      }
      const wfTex = new THREE.CanvasTexture(wfCv);
      wfTex.wrapS = THREE.RepeatWrapping; wfTex.wrapT = THREE.RepeatWrapping;
      wfTex.repeat.set(4, 2);
      const wfMat = new THREE.MeshBasicMaterial({
        map: wfTex, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false
      });
      const wfCurtain1 = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.82, 2.2, 24, 1, true), wfMat);
      wfCurtain1.position.set(cxM, 9.2, czM);
      const wfCurtain2 = new THREE.Mesh(new THREE.CylinderGeometry(1.90, 2.85, 2.0, 28, 1, true), wfMat);
      wfCurtain2.position.set(cxM, 7.2, czM);
      world.scene.add(wfCurtain1, wfCurtain2);
      world.decor.push(wfCurtain1, wfCurtain2);

      // Havuz duvarları & tabanı tamamen RENKLİ TAŞLARLA ağzına kadar dolu! (InstancedMesh)
      const stoneCount = IS_MOBILE ? 540 : 1380;
      const stoneGeo = new THREE.SphereGeometry(0.24, 7, 5);
      const stoneMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
      const stoneIM = new THREE.InstancedMesh(stoneGeo, stoneMat, stoneCount);
      stoneIM.receiveShadow = true;
      const stonePalette = [0x14b8a6, 0xf43f5e, 0xf59e0b, 0x38bdf8, 0xa855f7, 0x22c55e, 0xf8fafc, 0xfacc15, 0xfb7185, 0x3b82f6, 0xf97316, 0x10b981];
      const dummy = new THREE.Object3D();
      const sCol = new THREE.Color();
      let si = 0;

      // 1) İç silindir duvar boyunca kat kat renkli taş kaplaması (y = 5.10 .. 6.12 m)
      const wallStones = Math.floor(stoneCount * 0.48);
      for (let i = 0; i < wallStones && si < stoneCount; i++) {
        const ang = (i / wallStones) * Math.PI * 2 * 5.0 + (i % 7) * 0.13;
        const wx = Math.cos(ang), wz = Math.sin(ang);
        // Yürünebilir giriş basamaklarını kapatma
        if (Math.abs(wz) < 0.18) continue;
        const rowFrac = (i % 5) / 4;
        const rPos = 14.4 - rowFrac * 0.35;
        const yPos = POOL_FLOOR_Y + 0.12 + rowFrac * 0.92;
        dummy.position.set(cxM + wx * rPos, yPos, czM + wz * rPos);
        dummy.rotation.set(Math.random() * 0.6, ang, Math.random() * 0.6);
        dummy.scale.set(1.2 + Math.random() * 0.7, 0.55 + Math.random() * 0.35, 1.0 + Math.random() * 0.6);
        dummy.updateMatrix();
        stoneIM.setMatrixAt(si, dummy.matrix);
        sCol.setHex(stonePalette[(si * 7 + i) % stonePalette.length]);
        stoneIM.setColorAt(si, sCol);
        si++;
      }
      // 2) Havuz tabanını tamamen kaplayan renkli taş halısı
      while (si < stoneCount) {
        const u = Math.random();
        const rad = 3.2 + Math.sqrt(u) * 10.9;
        const ang = Math.random() * Math.PI * 2;
        dummy.position.set(cxM + Math.cos(ang) * rad, POOL_FLOOR_Y + 0.08 + Math.random() * 0.07, czM + Math.sin(ang) * rad);
        dummy.rotation.set(Math.random() * 0.4, Math.random() * Math.PI * 2, Math.random() * 0.4);
        dummy.scale.set(1.0 + Math.random() * 0.9, 0.45 + Math.random() * 0.35, 0.9 + Math.random() * 0.8);
        dummy.updateMatrix();
        stoneIM.setMatrixAt(si, dummy.matrix);
        sCol.setHex(stonePalette[(si * 5) % stonePalette.length]);
        stoneIM.setColorAt(si, sCol);
        si++;
      }
      stoneIM.count = si;
      stoneIM.instanceMatrix.needsUpdate = true;
      if (stoneIM.instanceColor) stoneIM.instanceColor.needsUpdate = true;
      world.scene.add(stoneIM);
      world.decor.push(stoneIM);

      // Suyun içinde süzülen yapraklar (InstancedMesh)
      const leafCount = IS_MOBILE ? 48 : 120;
      const leafGeo = new THREE.BoxGeometry(0.24, 0.014, 0.14);
      const leafMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
      const leafIM = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
      const leafPalette = [0x22c55e, 0x16a34a, 0x4ade80, 0x84cc16, 0xfacc15, 0xfb923c];
      const leaves = [];
      for (let li = 0; li < leafCount; li++) {
        const ang = Math.random() * Math.PI * 2;
        const rad = 3.0 + Math.random() * 10.8;
        const lObj = { ang, rad, spd: (0.08 + Math.random() * 0.14) * (li % 2 ? 1 : -1), phase: Math.random() * 6.28 };
        leaves.push(lObj);
        sCol.setHex(leafPalette[li % leafPalette.length]);
        leafIM.setColorAt(li, sCol);
      }
      if (leafIM.instanceColor) leafIM.instanceColor.needsUpdate = true;
      world.scene.add(leafIM);
      world.decor.push(leafIM);

      // Çeşme durum nesnesi (vurunca durma + duvar kırılınca fizik & Torricelli akış matematiği)
      const breachPuddles = new Map();
      const puddleMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8, transparent: true, opacity: 0.52, roughness: 0.08, metalness: 0.1, depthWrite: false
      });
      const fountainObj = {
        cx: cxM, cz: czM, radius: 14.8,
        floorY: POOL_FLOOR_Y,
        waterLevel: INITIAL_WATER_Y,
        waterfallDead: false,
        wfCoreKeys,
        jets,
        rimVoxels,
        breaches: [],
        _emitAcc: 0,
        _rippleT: 0,
        onVoxelRemoved(vk, v) {
          if (!this.waterfallDead && this.wfCoreKeys.includes(vk)) {
            this.waterfallDead = true;
            wfCurtain1.visible = false;
            wfCurtain2.visible = false;
          }
          for (const j of this.jets) {
            if (!j.dead && j.keys.includes(vk)) j.dead = true;
          }
        },
        hitAt(pt, radius = 1.05) {
          if (!pt) return false;
          let hit = false;
          for (const j of this.jets) {
            if (!j.dead && Math.hypot(pt.x - j.x, pt.y - j.y, pt.z - j.z) <= (j.hitRadius + radius * 0.45)) {
              j.dead = true;
              hit = true;
            }
          }
          if (!this.waterfallDead && Math.hypot(pt.x - this.cx, pt.z - this.cz) <= 2.2 && pt.y >= 6.8 && pt.y <= 10.6) {
            this.waterfallDead = true;
            wfCurtain1.visible = false;
            wfCurtain2.visible = false;
            hit = true;
          }
          return hit;
        },
        update(dt, playerPos, ps, sm) {
          const near = !playerPos || (Math.hypot(playerPos.x - this.cx, playerPos.z - this.cz) < 78);
          this._rippleT += dt;
          if (near) {
            // 1) Şelale animasyonu & dalga
            if (!this.waterfallDead) {
              wfTex.offset.y -= dt * 1.35;
            }
            const t = this._rippleT;
            for (let i = 0; i < wPosAttr.count; i++) {
              const vx = wPosAttr.getX(i), vz = wPosAttr.getZ(i);
              const rr = Math.hypot(vx, vz);
              wPosAttr.setY(i, baseWaterY[i] + Math.sin(rr * 1.9 - t * 3.4) * 0.025 + Math.cos(vx * 1.2 + t * 2.1) * 0.012);
            }
            wPosAttr.needsUpdate = true;

            // 2) Yüzen yapraklar
            for (let li = 0; li < leaves.length; li++) {
              const lf = leaves[li];
              lf.ang += lf.spd * dt * 0.25;
              const r = lf.rad + Math.sin(t * 0.6 + lf.phase) * 0.25;
              dummy.position.set(this.cx + Math.cos(lf.ang) * r, this.waterLevel + 0.018, this.cz + Math.sin(lf.ang) * r);
              dummy.rotation.set(0, -lf.ang + Math.sin(t + lf.phase) * 0.3, 0);
              dummy.scale.set(1, 1, 1);
              dummy.updateMatrix();
              leafIM.setMatrixAt(li, dummy.matrix);
            }
            leafIM.instanceMatrix.needsUpdate = true;
          }

          // 3) Kırılan duvar boşluklarını kontrol et & Torricelli akış fiziği uygula
          let totalQOut = 0;
          const activeBreaches = [];
          for (let ri = 0; ri < this.rimVoxels.length; ri++) {
            const rv = this.rimVoxels[ri];
            const v = vox.get(rv.key);
            if (!v || !v.active) {
              const head = this.waterLevel - rv.y;
              if (head > 0.03) {
                const vOut = 0.68 * Math.sqrt(2 * 9.81 * head);
                const qOut = 0.25 * vOut;
                totalQOut += qOut;
                activeBreaches.push({ rv, vOut, qOut });
              }
            }
          }

          // Kütle dengesi diferansiyel denklemi: dH/dt = (Q_in - sum Q_out) / (pi * R^2)
          const activeJetCount = this.jets.filter(j => !j.dead).length;
          const qIn = (this.waterfallDead ? 0 : 0.45) + activeJetCount * 0.035;
          const area = Math.PI * this.radius * this.radius;
          const dH = ((qIn - totalQOut * 0.65) / area) * dt * 8.0;
          this.waterLevel = Math.max(this.floorY + 0.08, Math.min(INITIAL_WATER_Y, this.waterLevel + dH));
          waterMesh.position.y = this.waterLevel;
          waterMesh.visible = this.waterLevel > this.floorY + 0.1;

          // Püsküren fıskiyeler + kırık duvardan akan fiziksel su akışı
          this._emitAcc += dt;
          if (near && this._emitAcc >= 0.055 && ps) {
            this._emitAcc = 0;
            const rate = sm ? sm.fx.fountainRate : 1;
            if (rate >= 1 || Math.random() <= rate) {
              // Merkez şelale sıçraması
              if (!this.waterfallDead) {
                ps.createSplash?.(new THREE.Vector3(this.cx + rnd(-2.4, 2.4), this.waterLevel, this.cz + rnd(-2.4, 2.4)), 0.55);
              }
              // 12 fıskiye yayı
              for (const j of this.jets) {
                if (j.dead) continue;
                if (ps.particles.length < ps.maxParticles) {
                  const g = new THREE.Mesh(
                    new THREE.BoxGeometry(0.11, 0.11, 0.11),
                    new THREE.MeshBasicMaterial({ color: Math.random() > 0.4 ? 0xbae6fd : 0xffffff })
                  );
                  g.position.set(j.x, j.y, j.z);
                  world.scene.add(g);
                  ps.particles.push({
                    mesh: g,
                    velocity: new THREE.Vector3(j.vx + rnd(-0.25, 0.25), j.vy + rnd(-0.3, 0.3), j.vz + rnd(-0.25, 0.25)),
                    gravity: -9.81,
                    life: 1.05,
                    maxLife: 1.05
                  });
                }
              }
              // Kırılan havuz duvarından dışarı Torricelli parabolik su akışı + genişleyen zemin su birikintisi!
              for (let bi = 0; bi < Math.min(8, activeBreaches.length); bi++) {
                const { rv, vOut, qOut } = activeBreaches[bi];
                if (ps.particles.length < ps.maxParticles) {
                  const dropM = new THREE.Mesh(
                    new THREE.BoxGeometry(0.14, 0.14, 0.14),
                    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
                  );
                  dropM.position.set(rv.x + rv.nx * 0.25, this.waterLevel - 0.08, rv.z + rv.nz * 0.25);
                  world.scene.add(dropM);
                  ps.particles.push({
                    mesh: dropM,
                    velocity: new THREE.Vector3(rv.nx * vOut * 1.15 + rnd(-0.2, 0.2), 0.35, rv.nz * vOut * 1.15 + rnd(-0.2, 0.2)),
                    gravity: -9.81,
                    life: 0.72,
                    maxLife: 0.72
                  });
                }
                let pd = breachPuddles.get(rv.key);
                if (!pd) {
                  const pm = new THREE.Mesh(new THREE.CircleGeometry(1.0, 20), puddleMat);
                  pm.rotation.x = -Math.PI / 2;
                  pm.position.set(rv.x + rv.nx * 1.25, 6.025, rv.z + rv.nz * 1.25);
                  world.scene.add(pm);
                  world.decor.push(pm);
                  pd = { mesh: pm, vol: 0.08 };
                  breachPuddles.set(rv.key, pd);
                }
                pd.vol = Math.min(2.2, pd.vol + qOut * 0.05);
                const rad = Math.min(7.5, Math.sqrt(pd.vol / (Math.PI * 0.012)));
                pd.mesh.scale.set(rad, rad, 1);
                pd.mesh.position.set(rv.x + rv.nx * (0.9 + rad * 0.45), 6.025, rv.z + rv.nz * (0.9 + rad * 0.45));
              }
            }
          }
        }
      };
      world.mallFountains.push(fountainObj);
      world.mallPools.push({ cx: cxM, cz: czM, radius: 14.6, floorY: POOL_FLOOR_Y, waterY: INITIAL_WATER_Y, fountainRef: fountainObj });

      // Zemin kat havuz çevresinde saksılar & Keçiören AVM iç çöp kutuları
      for (const [bx, bz] of [[cxV - 40, czV], [cxV + 40, czV], [cxV, czV - 36], [cxV, czV + 36]]) {
        kit.prop('plant', 0.5 * (bx - 2), 6.0, 0.5 * bz);
        kit.prop('plant', 0.5 * (bx + 2), 6.0, 0.5 * bz);
      }
      for (const fk of WALK_ROWS) {
        const fyM = 0.5 * fk;
        for (const [tbx, tbz] of [
          [cxV - 44, czV - 38], [cxV + 44, czV - 38],
          [cxV - 44, czV + 38], [cxV + 44, czV + 38]
        ]) {
          kit.put(tbx, fk, tbz, tbx + 1, fk + 1, tbz + 1, P.SLATE);
          kit.put(tbx, fk + 2, tbz, tbx + 1, fk + 2, tbz + 1, P.GOLD);
          world.trashBins.push({ x: 0.5 * (tbx + 0.5), y: fyM, z: 0.5 * (tbz + 0.5) });
        }
      }

      // GİRİŞ GÜVENLİK KONTROL NOKTASI (Güney Giriş Holü: X-Ray Cihazları & Metal Dedektör Sensörleri + Hiçbir İşe Yaramayan Güvenlikler)
      {
        const secZ = Z1v - 14;
        const F0 = WALK_ROWS[0];
        for (const gx of [cxV - 18, cxV - 8, cxV + 8, cxV + 18]) {
          // Yürünebilir geniş güvenlik sensör kemeri
          kit.put(gx - 2, F0, secZ, gx - 2, F0 + 4, secZ, P.BLACK);
          kit.put(gx + 2, F0, secZ, gx + 2, F0 + 4, secZ, P.BLACK);
          kit.put(gx - 2, F0 + 5, secZ, gx + 2, F0 + 5, secZ, P.SLATE);
          kit.put(gx, F0 + 5, secZ, gx, F0 + 5, secZ, P.LAMP_BLUE);
          // Yan X-Ray bagaj tüneli
          kit.put(gx + 4, F0, secZ - 2, gx + 5, F0 + 1, secZ + 2, P.SLATE);
          kit.put(gx + 4, F0 + 2, secZ - 1, gx + 5, F0 + 2, secZ + 1, P.IRON);
          kit.put(gx + 4, F0 + 2, secZ, gx + 5, F0 + 2, secZ, P.LAMP_GREEN);
        }
      }
    }

    // 3. GERÇEKÇİ ÖLÇEKLİ & ÜZERİNE ÇIKINCA ÇALIŞAN YÜRÜYEN MERDİVENLER (P1 -> F0 -> F1 -> F2 -> F3)
    const escStepData = [];
    const escHandrailData = [];
    const transitions = [
      { F0: 1,  F1: 12, S1: 11 }, // P1 Alt Otopark -> Zemin Kat (0)
      { F0: 12, F1: 24, S1: 23 }, // Kat 0 -> Kat 1
      { F0: 24, F1: 36, S1: 35 }, // Kat 1 -> Kat 2
      { F0: 36, F1: 48, S1: 47 }  // Kat 2 -> Kat 3 (Yemek Katı)
    ];
    transitions.forEach(({ F0, F1, S1 }) => {
      const R = F1 - F0;
      const runV = 22; // 11.0 m yatay uzunluk (~28° gerçekçi yürüyen merdiven eğimi)
      const ends = [
        { xStartV: cxV - 66, dirSign: 1 },
        { xStartV: cxV + 66, dirSign: -1 }
      ];
      ends.forEach(({ xStartV, dirSign }) => {
        [
          { zOff: -6, up: true },   // Yukarı çıkan (Yeşil LED)
          { zOff: 3,  up: false }   // Aşağı inen (Turuncu LED)
        ].forEach(({ zOff, up }) => {
          const za = czV + zOff, zb = czV + zOff + 2;
          const xEndV = xStartV + dirSign * (runV - 1);
          const xLo = Math.min(xStartV, xEndV), xHi = Math.max(xStartV, xEndV);
          // Üst kat döşeme deliği ve baş mesafesi
          kit.clr(xLo, F0 + 5, za, xHi, F1 + 2, zb);
          for (let s = 0; s < runV; s++) {
            const xi = xStartV + dirSign * s;
            const sy = F0 + Math.floor((s / (runV - 1)) * (R - 1));
            // Destek kirişi & yan cam korkuluklar
            kit.put(xi, Math.max(F0, sy - 2), za, xi, Math.max(F0, sy - 1), zb, P.IRON);
            kit.put(xi, sy, za, xi, sy, zb, P.SLATE);
            kit.put(xi, sy + 1, za - 1, xi, sy + 2, za - 1, P.GLASS);
            kit.put(xi, sy + 1, zb + 1, xi, sy + 2, zb + 1, P.GLASS);
            kit.put(xi, sy + 3, za - 1, xi, sy + 3, za - 1, up ? P.LAMP_GREEN : P.LAMP_ORANGE);
            kit.put(xi, sy + 3, zb + 1, xi, sy + 3, zb + 1, up ? P.LAMP_GREEN : P.LAMP_ORANGE);
          }

          const yLow = 0.5 * F0, yHigh = 0.5 * F1;
          const xLowM = 0.5 * xStartV, xHighM = 0.5 * xEndV;
          const zMid = 0.25 * (za + zb);
          const sxM = up ? xLowM : xHighM;
          const exM = up ? xHighM : xLowM;
          const spanLen = Math.max(0.5, Math.abs(exM - sxM));
          const escIdx = world.escalators.length;
          const stepStart = escStepData.length;
          const STEPS_PER_ESC = 22;
          for (let st = 0; st < STEPS_PER_ESC; st++) {
            escStepData.push({
              xLo: sxM, xHi: exM, zMid,
              yLow: up ? yLow : yHigh,
              yHigh: up ? yHigh : yLow,
              phase: st / STEPS_PER_ESC
            });
          }
          const railStart = escHandrailData.length;
          const RAIL_MARKERS = 10;
          for (let rm = 0; rm < RAIL_MARKERS; rm++) {
            escHandrailData.push({
              xLo: sxM, xHi: exM,
              zA: 0.5 * (za - 1), zB: 0.5 * (zb + 1),
              yLow: (up ? yLow : yHigh) + 1.45,
              yHigh: (up ? yHigh : yLow) + 1.45,
              phase: rm / RAIL_MARKERS
            });
          }
          world.escalators.push({
            startX: sxM, startZ: zMid,
            dirX: (exM - sxM) / spanLen, dirZ: 0, len: spanLen,
            yStart: up ? yLow : yHigh, yEnd: up ? yHigh : yLow,
            yLow, yHigh,
            minX: 0.5 * xLo - 0.5, maxX: 0.5 * xHi + 0.5,
            minZ: 0.5 * za - 0.4, maxZ: 0.5 * zb + 0.4,
            up, tPhase: 0, activeTimer: 0, speedFactor: 0,
            escIdx, stepStart, stepCount: STEPS_PER_ESC,
            railStart, railCount: RAIL_MARKERS
          });
        });
      });
    });

    // Küçük küp boyutuna göre ölçeklenmiş 3D yürüyen merdiven basamakları & tutamak şeritleri (2 InstancedMesh)
    if (escStepData.length) {
      const treadGeo = new THREE.BoxGeometry(0.40, 0.12, 1.32);
      const treadMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
      const treadIM = new THREE.InstancedMesh(treadGeo, treadMat, escStepData.length);
      treadIM.frustumCulled = false;

      const trimGeo = new THREE.BoxGeometry(0.08, 0.13, 1.33);
      const trimMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
      const trimIM = new THREE.InstancedMesh(trimGeo, trimMat, escStepData.length);
      trimIM.frustumCulled = false;

      const railGeo = new THREE.BoxGeometry(0.24, 0.08, 0.14);
      const railMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
      const railIM = new THREE.InstancedMesh(railGeo, railMat, escHandrailData.length * 2);
      railIM.frustumCulled = false;

      const dummy = new THREE.Object3D();
      const syncEsc = (eObj) => {
        for (let i = 0; i < eObj.stepCount; i++) {
          const idx = eObj.stepStart + i;
          const item = escStepData[idx];
          const u = ((item.phase + eObj.tPhase) % 1 + 1) % 1;
          const px = item.xLo + (item.xHi - item.xLo) * u;
          const py = item.yLow + (item.yHigh - item.yLow) * u + 0.06;
          dummy.position.set(px, py, item.zMid);
          dummy.updateMatrix();
          treadIM.setMatrixAt(idx, dummy.matrix);
          dummy.position.set(px + (eObj.dirX * 0.16), py + 0.01, item.zMid);
          dummy.updateMatrix();
          trimIM.setMatrixAt(idx, dummy.matrix);
        }
        for (let r = 0; r < eObj.railCount; r++) {
          const rIdx = eObj.railStart + r;
          const rd = escHandrailData[rIdx];
          const u = ((rd.phase + eObj.tPhase) % 1 + 1) % 1;
          const px = rd.xLo + (rd.xHi - rd.xLo) * u;
          const py = rd.yLow + (rd.yHigh - rd.yLow) * u;
          dummy.position.set(px, py, rd.zA); dummy.updateMatrix();
          railIM.setMatrixAt(rIdx * 2, dummy.matrix);
          dummy.position.set(px, py, rd.zB); dummy.updateMatrix();
          railIM.setMatrixAt(rIdx * 2 + 1, dummy.matrix);
        }
        treadIM.instanceMatrix.needsUpdate = true;
        trimIM.instanceMatrix.needsUpdate = true;
        railIM.instanceMatrix.needsUpdate = true;
      };
      for (const eObj of world.escalators) {
        eObj.animate = (_dt, esc) => syncEsc(esc);
        syncEsc(eObj);
      }
      world.scene.add(treadIM, trimIM, railIM);
      world.decor.push(treadIM, trimIM, railIM);
    }

    // 4. KUZEY & GÜNEY MAĞAZA KANATLARI (4 Kat • Yemek Katında Casa Mexicana + Balkonlar!)
    const MEGA_NORTH = [
      [
        { uSpan: 72, type: 'anadolu_moda', name: 'ANADOLU MODA' },
        { uSpan: 24, type: 'spor_siyah', name: 'SPOR ARENA' },
        { uSpan: 20, type: 'elektronik', name: 'TEKNO WORLD' },
        { uSpan: 18, type: 'oyuncak', name: 'OYUNCAK SARAYI' }
      ],
      [
        { uSpan: 34, type: 'spor_siyah', name: 'SPOR ARENA PRO' },
        { uSpan: 34, type: 'kort_spor', name: 'PRO KORT SPOR' },
        { uSpan: 24, type: 'tisort', name: 'GÜNLÜK MODA' },
        { uSpan: 22, type: 'kitap', name: 'KİTABEVİ' },
        { uSpan: 20, type: 'mucevher', name: 'ALTIN KUYUMCU' }
      ],
      [
        { uSpan: 32, type: 'jean', name: 'DENİM DÜNYASI', balcony: true },
        { uSpan: 26, type: 'mobilya', name: 'EV MOBİLYA' },
        { uSpan: 24, type: 'ayakkabi', name: 'AYAKKABI MERKEZİ', balcony: true },
        { uSpan: 24, type: 'kozmetik', name: 'GÜZELLİK' },
        { uSpan: 28, type: 'elektronik', name: 'GAMING HUB' }
      ],
      [
        { uSpan: 26, type: 'doner', name: 'DÖNER EVİ', balcony: true },
        { uSpan: 24, type: 'pizza', name: 'PİZZA EXPRESS', balcony: true },
        { uSpan: 28, type: 'mexican', name: 'CASA MEXICANA', balcony: true },
        { uSpan: 26, type: 'burger', name: 'BURGER HOUSE', balcony: true },
        { uSpan: 30, type: 'baklava', name: 'BAKLAVA & TATLI', balcony: true }
      ]
    ];
    const MEGA_SOUTH = [
      [
        { uSpan: 44, type: 'market3x', name: 'ŞEHİR MARKET 3X' },
        { uSpan: 24, type: 'kort_spor', name: 'PRO KORT SPOR' },
        { uSpan: 22, type: 'mucevher', name: 'KRİSTAL KUYUMCU' },
        { uSpan: 22, type: 'eczane', name: 'AVM ECZANESİ' },
        { uSpan: 22, type: 'kahve', name: 'STARBEANS KAFE' }
      ],
      [
        { uSpan: 36, type: 'market3x', name: 'GROSS MARKET 3X' },
        { uSpan: 26, type: 'elektronik', name: 'TEKNO PLUS' },
        { uSpan: 24, type: 'ayakkabi', name: 'SPOR AYAKKABI' },
        { uSpan: 24, type: 'oyuncak', name: 'OYUNCAK' },
        { uSpan: 24, type: 'donut', name: 'DONAT KAFE' }
      ],
      [
        { uSpan: 32, type: 'tisort', name: 'MODA SOKAĞI' },
        { uSpan: 26, type: 'spor_siyah', name: 'BLACK FIT SPOR' },
        { uSpan: 24, type: 'kitap', name: 'BİLGE KİTABEVİ' },
        { uSpan: 24, type: 'kozmetik', name: 'PARFÜM' },
        { uSpan: 28, type: 'kahve', name: 'ESPRESSO BAR' }
      ],
      [
        { uSpan: 26, type: 'lahmacun', name: 'LAHMACUN', balcony: true },
        { uSpan: 26, type: 'tavuk', name: 'KIZARMIŞ TAVUK', balcony: true },
        { uSpan: 26, type: 'kebap', name: 'ŞİŞ KEBAP', balcony: true },
        { uSpan: 26, type: 'sushi', name: 'SUSHI & ASYA', balcony: true },
        { uSpan: 30, type: 'dondurma', name: 'DONDURMA & WAFFLE', balcony: true }
      ]
    ];

    // Peçeteli sandalye + masa + oturan müşteri oluşturucu
    const addMallDiningTable = (txM, tzM, F_walk, ownerSpec, opts = {}) => {
      const baseY = 0.5 * F_walk;
      const ix = Math.round(txM / 0.5), iz = Math.round(tzM / 0.5);
      kit.put(ix, F_walk, iz, ix, F_walk + 1, iz, P.IRON);
      kit.put(ix - 1, F_walk + 1, iz - 1, ix + 1, F_walk + 1, iz + 1, P.WHITE);
      const topY = baseY + 1.02;
      const seats = [];
      const offsets = opts.compact ? [[-0.95, 0], [0.95, 0]] : [[-1.05, 0], [1.05, 0], [0, -1.05], [0, 1.05]];
      const tableColor = ownerSpec ? SHOPS[ownerSpec.type]?.[1] : 0x1e293b;

      offsets.forEach(([dx, dz], i) => {
        const sx = txM + dx, sz = tzM + dz;
        const yawFaceTable = Math.atan2(-dx, -dz);
        kit.prop('chair_napkin', sx, baseY, sz, {
          yaw: yawFaceTable,
          color: i % 2 === 0 ? (tableColor || 0x1e293b) : 0xf3f4f6
        });
        seats.push({ x: sx, y: baseY, z: sz, yaw: yawFaceTable });
      });

      const foodPool = opts.foodPool || ['burger', 'pizzaslice', 'tray', 'doner_plate', 'kebap_plate', 'coffee', 'donut_choco', 'ayran'];
      kit.prop(pickOne(foodPool), txM + (Math.random() - 0.5) * 0.25, topY, tzM + (Math.random() - 0.5) * 0.25, { yaw: Math.random() * 6 });

      if (ownerSpec) {
        const vType = ownerSpec.type === 'doner' ? 'et_doner'
          : (ownerSpec.type === 'donut' ? 'donatci'
            : (ownerSpec.type === 'kahve' ? 'kahve' : ownerSpec.type));
        world.diningVenues.push({
          id: `mall_${ownerSpec.name}_${ix}_${iz}`,
          name: ownerSpec.name,
          type: vType,
          mallShop: true,
          counterPos: { x: txM, y: baseY, z: tzM },
          tables: [{ x: txM, y: baseY, topY, z: tzM, seats }]
        });
      }
      return { seats, topY, baseY };
    };

    const foodCourtShopSpecs = [];

    const buildMegaBay = (k, wing, u0, u1, spec) => {
      const F = WALK_ROWS[k];
      const S_slab = SLAB_ROWS[k];
      const Xi0 = Math.max(X0v + 1, bX(u0));
      const Xi1 = Math.min(X1v - 1, bX(u1) - 1);
      if (Xi1 - Xi0 < 4) return;
      const isNorth = wing === 'n';
      const bayDepth = (k === 3) ? 36 : 20; // Yemek katı restoranları çok daha geniş ve ferah (18m derinlik!)
      const Zi0 = isNorth ? (Z0v + 1) : Math.max(Z0v + 1, Z1v - bayDepth);
      const Zi1 = isNorth ? Math.min(Z1v - 1, Z0v + bayDepth) : (Z1v - 1);
      const frontZ = isNorth ? Zi1 : Zi0;
      const backZ = isNorth ? Zi0 : Zi1;
      const type = spec.type, title = spec.name || SHOPS[type][0];
      const info = [title, SHOPS[type][1], SHOPS[type][2]];
      const isBlackSport = type === 'spor_siyah' || type === 'kort_spor' || type === 'spor';
      const isToy = type === 'oyuncak';
      const isBaklava = type === 'baklava';
      const isMexican = type === 'mexican';
      const shellMat = isBlackSport ? P.BLACK : (isMexican ? P.TERRACOTTA : (isToy ? P.CREAM : P.WHITE));

      // Arka ve yan bölme duvarları
      kit.put(Xi0, F, backZ, Xi1, F + 8, backZ, shellMat);
      if (isBaklava) {
        kit.put(Xi0, F, Zi0, Xi0, F + 7, Zi1, P.GLASS);
        kit.put(Xi1, F, Zi0, Xi1, F + 7, Zi1, P.GLASS);
        kit.put(Xi0, F + 8, Zi0, Xi0, F + 8, Zi1, P.GOLD);
        kit.put(Xi1, F + 8, Zi0, Xi1, F + 8, Zi1, P.GOLD);
      } else {
        kit.put(Xi0, F, Zi0, Xi0, F + 8, Zi1, shellMat);
        kit.put(Xi1, F, Zi0, Xi1, F + 8, Zi1, shellMat);
      }
      if (isBlackSport) {
        kit.put(Xi0 + 1, S_slab, Zi0 + 1, Xi1 - 1, S_slab, Zi1 - 1, P.BLACK);
        kit.put(Xi0 + 1, F + 8, Zi0 + 1, Xi1 - 1, F + 8, Zi1 - 1, P.BLACK);
      } else if (isToy) {
        kit.put(Xi0 + 1, F + 8, Zi0 + 2, Xi1 - 1, F + 8, Zi1 - 2, P.LAMP_PINK);
      }

      // Vitrin camı & geniş kapı açıklığı
      kit.put(Xi0, F, frontZ, Xi1, F + 6, frontZ, P.GLASS);
      const midX = Math.floor((Xi0 + Xi1) / 2);
      const doorHalf = (k === 3) ? 6 : (spec.uSpan >= 34 ? 4 : 3);
      kit.clr(midX - doorHalf, F, frontZ, midX + doorHalf, F + 6, frontZ);
      kit.put(Xi0, F + 7, frontZ, Xi1, F + 8, frontZ, isBlackSport ? P.BLACK : (isMexican ? P.GOLD : (isBaklava ? P.GOLD : (isToy ? P.LAMP_BLUE : P.SLATE))));
      kit.put(Xi0 + 2, F + 8, backZ, Xi1 - 2, F + 8, backZ, isBlackSport ? P.LAMP_ORANGE : (isMexican ? P.LAMP_ORANGE : (isToy ? P.LAMP_GREEN : P.LAMP)));

      // Neon dükkân tabelası
      const sYaw = isNorth ? 0 : Math.PI;
      kit.sign(info[0], { neon: true, color: info[1], fg: info[2], w: Math.min(11.0, (Xi1 - Xi0) * 0.42), h: 1.1 },
        0.5 * midX, 0.5 * (F + 7) + 0.35, 0.5 * frontZ + (isNorth ? 0.3 : -0.3), sYaw);

      const zIn = (offset) => isNorth ? (Zi0 + offset) : (Zi1 - offset);
      const zInRange = (a, b) => [Math.min(zIn(a), zIn(b)), Math.max(zIn(a), zIn(b))];
      const baseY = 0.5 * F;

      let staffX = 0.5 * midX, staffZ = 0.5 * zIn(11);
      let dropX = 0.5 * midX, dropZ = 0.5 * zIn(13);

      // ── YÜRÜNEBİLİR MANZARALI BALKON (Yemek katı & seçili üst kat dükkânları) ──
      if (spec.balcony && (Xi1 - Xi0) >= 14) {
        const outerWallZ = isNorth ? (Z0v - 1) : (Z1v + 1);
        const balZ0 = isNorth ? (Z0v - 8) : (Z1v + 2);
        const balZ1 = isNorth ? (Z0v - 2) : (Z1v + 8);
        const bx0 = Xi0 + 2, bx1 = Xi1 - 2;
        // Arka dükkân duvarı & AVM dış cephe camından balkona geniş cam kapı açıklığı
        kit.clr(midX - 3, F, Math.min(backZ, outerWallZ), midX + 3, F + 5, Math.max(backZ, outerWallZ));
        // Balkon ahşap/mermer döşemesi & etrafında cam korkuluk + turuncu gece ışıkları
        kit.put(bx0, S_slab, balZ0, bx1, S_slab, balZ1, P.WOOD);
        const railEdgeZ = isNorth ? balZ0 : balZ1;
        kit.put(bx0, F, railEdgeZ, bx1, F + 1, railEdgeZ, P.GLASS);
        kit.put(bx0, F + 2, railEdgeZ, bx1, F + 2, railEdgeZ, P.GOLD);
        kit.put(bx0, F, balZ0, bx0, F + 1, balZ1, P.GLASS);
        kit.put(bx1, F, balZ0, bx1, F + 1, balZ1, P.GLASS);
        kit.put(bx0, F + 2, balZ0, bx0, F + 2, balZ1, P.GOLD);
        kit.put(bx1, F + 2, balZ0, bx1, F + 2, balZ1, P.GOLD);
        kit.put(bx0 + 1, F + 2, railEdgeZ, bx0 + 1, F + 2, railEdgeZ, P.LAMP_ORANGE);
        kit.put(bx1 - 1, F + 2, railEdgeZ, bx1 - 1, F + 2, railEdgeZ, P.LAMP_ORANGE);
        // Balkonda manzaralı masa & peçeteli sandalyeler!
        const balMidZ = 0.25 * (balZ0 + balZ1);
        const balTblX = 0.5 * (midX - 4);
        if (bx1 - bx0 >= 12 && FOOD.has(type)) {
          addMallDiningTable(balTblX, balMidZ, F, { type, name: title }, { compact: true });
          kit.prop('plant', 0.5 * (bx1 - 1), baseY, balMidZ);
        } else {
          kit.prop('chair_napkin', 0.5 * (midX - 2), baseY, balMidZ, { yaw: isNorth ? Math.PI : 0 });
          kit.prop('chair_napkin', 0.5 * (midX + 2), baseY, balMidZ, { yaw: isNorth ? Math.PI : 0 });
          world.diningVenues.push({
            id: `balcony_sit_${title}_${k}`,
            name: `${title} Balkonu`,
            freeSit: true,
            tables: [{
              x: 0.5 * midX, y: baseY, z: balMidZ,
              seats: [
                { x: 0.5 * (midX - 2), y: baseY, z: balMidZ, yaw: isNorth ? Math.PI : 0 },
                { x: 0.5 * (midX + 2), y: baseY, z: balMidZ, yaw: isNorth ? Math.PI : 0 }
              ]
            }]
          });
        }
      }

      if (isBlackSport) {
        const [rzA, rzB] = zInRange(1, 2);
        kit.put(Xi0 + 2, F, rzA, Xi1 - 2, F + 6, rzB, P.BLACK);
        for (let vx = Xi0 + 3; vx <= Xi1 - 3; vx += 3) {
          kit.put(vx, F + 2, rzA, vx + 1, F + 4, rzB, vx % 2 === 0 ? P.LAMP_ORANGE : P.LAMP_BLUE);
        }
        const [dA1, dB1] = zInRange(6, 6);
        const [dA2, dB2] = zInRange(9, 9);
        kit.put(Xi0 + 3, F, dA1, Xi1 - 3, F + 1, dB1, P.WHITE);
        kit.put(Xi0 + 3, F, dA2, Xi1 - 3, F + 1, dB2, P.WHITE);
        for (let bx = Xi0 + 4; bx <= Xi1 - 4; bx += 4) {
          kit.prop('ball', 0.5 * bx, baseY + 1.0, 0.5 * zIn(9), { color: bx % 2 === 0 ? 0xea580c : 0xf8fafc });
          kit.prop('dumbbell', 0.5 * (bx + 1), baseY + 1.0, 0.5 * zIn(9));
          kit.prop('shoe', 0.5 * (bx + 1.5), baseY + 1.0, 0.5 * zIn(6), { color: 0xf97316 });
        }
        const [czA, czB] = zInRange(12, 13);
        kit.put(midX - 4, F, czA, midX + 4, F + 1, czB, P.BLACK);
        kit.prop('cash_register', 0.5 * (midX - 2), baseY + 1.0, 0.5 * zIn(12.5), { yaw: isNorth ? 0 : Math.PI });
      } else if (type === 'anadolu_moda') {
        for (let row = 0; row < 3; row++) {
          const [rzA, rzB] = zInRange(3 + row * 4, 3 + row * 4);
          for (let rx = Xi0 + 5; rx <= Xi1 - 12; rx += 9) {
            kit.put(rx, F, rzA, rx, F + 3, rzB, P.IRON);
            kit.put(rx + 6, F, rzA, rx + 6, F + 3, rzB, P.IRON);
            kit.put(rx, F + 3, rzA, rx + 6, F + 3, rzB, P.IRON);
            kit.prop(row === 0 ? 'jacket' : (row === 1 ? 'shirt' : 'pants'), 0.5 * (rx + 1.5), 0.5 * (F + 3.2), 0.5 * rzA, { hung: true });
            kit.prop(row === 2 ? 'shirt' : 'jacket', 0.5 * (rx + 4.5), 0.5 * (F + 3.2), 0.5 * rzA, { hung: true });
          }
        }
        const [plA, plB] = zInRange(15, 16);
        for (let mx = Xi0 + 8; mx <= Xi1 - 8; mx += 12) {
          kit.put(mx - 1, F, plA, mx + 1, F, plB, P.WHITE);
          kit.prop('shoe', 0.5 * mx, baseY + 0.55, 0.5 * zIn(15.5), { color: 0x38bdf8 });
        }
        const [czA, czB] = zInRange(14, 15);
        kit.put(Xi1 - 10, F, czA, Xi1 - 3, F + 1, czB, P.WHITE);
        kit.prop('cash_register', 0.5 * (Xi1 - 6), baseY + 1.0, 0.5 * zIn(14.5), { yaw: isNorth ? 0 : Math.PI });
        staffX = 0.5 * (Xi1 - 6); staffZ = 0.5 * zIn(12); dropX = staffX; dropZ = 0.5 * zIn(16);
      } else if (type === 'market3x') {
        for (let ax = Xi0 + 4; ax <= Xi1 - 10; ax += 6) {
          const [rzA, rzB] = zInRange(3, 13);
          kit.put(ax, F, rzA, ax + 1, F + 3, rzB, P.IRON);
          kit.put(ax, F + 3, rzA, ax + 1, F + 4, rzB, ax % 2 === 0 ? P.LAMP_GREEN : P.GOLD);
          for (let vz = Math.min(rzA, rzB) + 2; vz < Math.max(rzA, rzB); vz += 3) {
            kit.prop(vz % 2 === 0 ? 'can' : 'bottle', 0.5 * (ax + 0.5), 0.5 * (F + 5), 0.5 * vz);
          }
        }
        const [czA, czB] = zInRange(14, 15);
        kit.put(Xi1 - 9, F, czA, Xi1 - 3, F + 1, czB, P.WHITE);
        kit.prop('cash_register', 0.5 * (Xi1 - 6), baseY + 1.0, 0.5 * zIn(14.5), { yaw: isNorth ? 0 : Math.PI });
        staffX = 0.5 * (Xi1 - 6); staffZ = 0.5 * zIn(12); dropX = staffX; dropZ = 0.5 * zIn(16);
      } else if (isToy) {
        const toyMats = [P.LAMP_PINK, P.LAMP_BLUE, P.LAMP_ORANGE, P.LAMP_GREEN, P.GOLD, P.LAMP_PURPLE];
        const [bwA, bwB] = zInRange(1, 2);
        for (const rOff of [1, 3, 5]) {
          kit.put(Xi0 + 2, F + rOff, bwA, Xi1 - 2, F + rOff, bwB, P.WHITE);
          for (let vx = Xi0 + 2; vx <= Xi1 - 2; vx += 2) {
            kit.put(vx, F + rOff + 1, bwA, vx, F + rOff + 1, bwA, toyMats[(vx + rOff) % toyMats.length]);
            if (rOff === 3) kit.prop(vx % 4 === 0 ? 'toycar' : 'teddy', 0.5 * vx, 0.5 * (F + 4.2), 0.5 * bwB);
          }
        }
        const [swA, swB] = zInRange(4, 13);
        for (const rx of [Xi0 + 2, Xi1 - 2]) {
          for (const rOff of [1, 3, 5]) {
            kit.put(rx, F + rOff, swA, rx, F + rOff, swB, P.GOLD);
            kit.put(rx, F + rOff + 1, swA, rx, F + rOff + 1, swB, toyMats[(rx + rOff) % toyMats.length]);
          }
        }
        const [ia, ib] = zInRange(6, 9);
        kit.put(midX - 4, F, ia, midX + 4, F + 1, ib, P.WHITE);
        kit.put(midX - 1, F + 2, ia + 1, midX + 1, F + 4, ib - 1, P.LAMP_BLUE);
        kit.put(midX, F + 5, ia + 1, midX, F + 5, ia + 1, P.GOLD);
        for (let ti = 0; ti < 4; ti++) {
          const px = 0.5 * (midX - 3 + ti * 2);
          kit.prop(ti % 2 === 0 ? 'toycar' : 'ball', px, baseY + 1.0, 0.5 * zIn(7.5), { color: toyMats[ti % 4].color });
          kit.prop('teddy', 0.5 * (Xi0 + 4 + ((ti * 3) % Math.max(4, Xi1 - Xi0 - 8))), baseY + 1.0, 0.5 * zIn(2));
        }
        const [czA, czB] = zInRange(13, 14);
        kit.put(Xi1 - 8, F, czA, Xi1 - 3, F + 1, czB, P.LAMP_BLUE);
        kit.prop('cash_register', 0.5 * (Xi1 - 5.5), baseY + 1.0, 0.5 * zIn(13.5), { yaw: isNorth ? 0 : Math.PI });
        staffX = 0.5 * (Xi1 - 5.5); staffZ = 0.5 * zIn(11); dropX = staffX; dropZ = 0.5 * zIn(15.5);
      } else if (isBaklava) {
        const [kbA, kbB] = zInRange(1, 3);
        kit.put(Xi0 + 2, F, kbA, Xi1 - 2, F + 2, kbB, P.WHITE);
        kit.put(Xi0 + 2, F + 2, kbA, Xi1 - 2, F + 2, kbB, P.GOLD);
        for (let bx = Xi0 + 3; bx <= Xi1 - 3; bx += 2) {
          kit.prop('sweet', 0.5 * bx, 0.5 * (F + 3.2), 0.5 * kbB);
        }
        const tvYaw = isNorth ? 0 : Math.PI;
        const tvZ = 0.5 * kbA + (isNorth ? 0.6 : -0.6);
        const shopW_m = 0.5 * (Xi1 - Xi0);
        const tvW = Math.min(4.2, Math.max(2.6, shopW_m * 0.36));
        addElectronicMenuTV(world, { x: 0.5 * midX - tvW * 0.56, y: baseY + 3.25, z: tvZ, yaw: tvYaw, w: tvW, h: 1.9, title, accentHex: info[1], type, itemsOffset: 0 });
        if (shopW_m >= 9.0) {
          addElectronicMenuTV(world, { x: 0.5 * midX + tvW * 0.56, y: baseY + 3.25, z: tvZ, yaw: tvYaw, w: tvW, h: 1.9, title, accentHex: info[1], type, itemsOffset: 1 });
        }
        const counterDist = (k === 3) ? 12 : 10;
        const [vcA, vcB] = zInRange(counterDist, counterDist + 2);
        kit.put(Xi0 + 2, F, vcA, Xi1 - 2, F + 1, vcB, P.ROOF);
        kit.put(Xi0 + 2, F + 2, vcA, Xi1 - 2, F + 3, vcB, P.GLASS);
        kit.put(Xi0 + 2, F + 2, vcA, Xi1 - 2, F + 2, vcB, P.GOLD);
        for (let tx = Xi0 + 3; tx <= Xi1 - 4; tx += 2) {
          kit.prop('sweet', 0.5 * tx, baseY + 1.5, 0.5 * zIn(counterDist + 1));
        }
        kit.prop('cash_register', 0.5 * (Xi1 - 4), baseY + 1.9, 0.5 * zIn(counterDist + 1.5), { yaw: tvYaw });
        if (k === 3) {
          for (const rowD of [21, 29]) {
            for (const tOff of [-8, 0, 8]) {
              const txV = midX + tOff, tzV = zIn(rowD);
              if (txV > Xi0 + 4 && txV < Xi1 - 4) {
                addMallDiningTable(0.5 * txV, 0.5 * tzV, F, { type, name: title }, { compact: true, foodPool: ['sweet', 'coffee'] });
              }
            }
          }
        }
        staffX = 0.5 * midX; staffZ = 0.5 * zIn(counterDist - 3.5);
        dropX = 0.5 * midX; dropZ = 0.5 * zIn(counterDist + 4.5);
      } else if (isMexican) {
        // ── CASA MEXICANA: Geniş Restoran, Gerçek Fotoğraflı TV Menü, Kaktüsler & Mariachi Müziği ──
        const [kbA, kbB] = zInRange(1, 4);
        kit.put(Xi0 + 2, F, kbA, Xi1 - 2, F + 2, kbB, P.TERRACOTTA);
        kit.put(Xi0 + 2, F + 2, kbA, Xi1 - 2, F + 2, kbB, P.GOLD);
        const tvYaw = isNorth ? 0 : Math.PI;
        const tvZ = 0.5 * kbA + (isNorth ? 0.6 : -0.6);
        const shopW_m = 0.5 * (Xi1 - Xi0);
        const tvW = Math.min(4.2, Math.max(2.6, shopW_m * 0.36));
        addElectronicMenuTV(world, { x: 0.5 * midX - tvW * 0.56, y: baseY + 3.25, z: tvZ, yaw: tvYaw, w: tvW, h: 1.9, title, accentHex: info[1], type, itemsOffset: 0 });
        if (shopW_m >= 9.0) {
          addElectronicMenuTV(world, { x: 0.5 * midX + tvW * 0.56, y: baseY + 3.25, z: tvZ, yaw: tvYaw, w: tvW, h: 1.9, title, accentHex: info[1], type, itemsOffset: 1 });
        }
        // Renkli papel picado bayrak şeritleri
        const bannerCols = [P.BRICK, P.LAMP_GREEN, P.GOLD, P.LAMP_ORANGE, P.LAMP_BLUE];
        for (let vx = Xi0 + 2; vx <= Xi1 - 2; vx += 2) {
          kit.put(vx, F + 6, zIn(8), vx, F + 6, zIn(8), bannerCols[vx % bannerCols.length]);
          kit.put(vx, F + 6, zIn(18), vx, F + 6, zIn(18), bannerCols[(vx + 2) % bannerCols.length]);
        }
        // Saguaro kaktüs saksıları (geniş girişin iki yanında)
        const cactusOff = (k === 3) ? 32 : 17;
        for (const cxK of [Xi0 + 2, Xi1 - 2]) {
          kit.put(cxK, F, zIn(cactusOff), cxK, F + 1, zIn(cactusOff), P.TERRACOTTA);
          kit.put(cxK, F + 2, zIn(cactusOff), cxK, F + 5, zIn(cactusOff), P.CACTUS_GREEN);
        }
        kit.put(midX - 1, F + 2, kbB, midX + 1, F + 4, kbB, P.LAMP_ORANGE);
        const counterDist = (k === 3) ? 12 : 9;
        const [scA, scB] = zInRange(counterDist, counterDist + 2);
        kit.put(Xi0 + 2, F, scA, Xi1 - 2, F + 1, scB, P.TERRACOTTA);
        kit.put(Xi0 + 2, F + 2, scA, Xi1 - 2, F + 2, scB, P.LAMP_GREEN);
        kit.prop('cash_register', 0.5 * (Xi1 - 4), baseY + 1.5, 0.5 * zIn(counterDist + 1), { yaw: tvYaw });
        for (let pi = 0; pi < 5; pi++) {
          const pxU = Xi0 + 4 + pi * 2;
          if (pxU > Xi1 - 6) break;
          kit.prop(pi % 2 === 0 ? 'doner_wrap' : 'lahmacun', 0.5 * pxU, baseY + 1.5, 0.5 * zIn(counterDist + 1));
        }
        const tableRows = (k === 3) ? [21, 29] : [15];
        for (const rowD of tableRows) {
          for (const tOff of (k === 3 ? [-8, 0, 8] : [-4, 4])) {
            const txV = midX + tOff, tzV = zIn(rowD);
            if (txV > Xi0 + 4 && txV < Xi1 - 4) {
              addMallDiningTable(0.5 * txV, 0.5 * tzV, F, { type, name: title }, { compact: true, foodPool: ['doner_wrap', 'lahmacun', 'tray', 'cola'] });
            }
          }
        }
        world.mexicanMusicZones.push({ x: 0.5 * midX, y: baseY, z: 0.5 * zIn(12), radius: 30 });
        staffX = 0.5 * midX; staffZ = 0.5 * zIn(counterDist - 3.2);
        dropX = 0.5 * midX; dropZ = 0.5 * zIn(counterDist + 4.5);
      } else if (FOOD.has(type)) {
        const [kbA, kbB] = zInRange(1, (k === 3) ? 4 : 3);
        kit.put(Xi0 + 2, F, kbA, Xi1 - 2, F + 2, kbB, P.IRON);
        kit.put(Xi0 + 2, F + 2, kbA, Xi1 - 2, F + 2, kbB, P.WHITE);
        // Gerçek yemek fotoğraflı & ateş edince TV gibi bozulan elektronik menü ekranları!
        const tvYaw = isNorth ? 0 : Math.PI;
        const tvZ = 0.5 * kbA + (isNorth ? 0.6 : -0.6);
        const shopW_m = 0.5 * (Xi1 - Xi0);
        const tvW = Math.min(4.2, Math.max(2.6, shopW_m * 0.36));
        if (k === 3 && shopW_m >= 9.0) {
          addElectronicMenuTV(world, { x: 0.5 * midX - tvW * 0.56, y: baseY + 3.25, z: tvZ, yaw: tvYaw, w: tvW, h: 1.9, title, accentHex: info[1], type, itemsOffset: 0 });
          addElectronicMenuTV(world, { x: 0.5 * midX + tvW * 0.56, y: baseY + 3.25, z: tvZ, yaw: tvYaw, w: tvW, h: 1.9, title, accentHex: info[1], type, itemsOffset: 1 });
        } else {
          addElectronicMenuTV(world, { x: 0.5 * midX, y: baseY + 3.25, z: tvZ, yaw: tvYaw, w: Math.min(4.6, shopW_m * 0.72), h: 1.95, title, accentHex: info[1], type, itemsOffset: 0 });
        }
        kit.put(midX - 1, F + 2, kbB, midX + 1, F + 4, kbB, P.LAMP_ORANGE);
        const counterDist = (k === 3) ? 12 : 9;
        const [scA, scB] = zInRange(counterDist, counterDist + 2);
        kit.put(Xi0 + 2, F, scA, Xi1 - 2, F + 1, scB, P.BRICK);
        kit.put(Xi0 + 2, F + 2, scA, Xi1 - 2, F + 2, scB, P.WHITE);
        kit.put(Xi0 + 3, F + 3, scA, Xi1 - 7, F + 3, scA, P.GLASS);
        kit.prop('cash_register', 0.5 * (Xi1 - 4), baseY + 1.5, 0.5 * zIn(counterDist + 1), { yaw: tvYaw });
        const prodList = PRODUCTS[type] || [['tray', 3]];
        for (let pi = 0; pi < 5; pi++) {
          const pxU = Xi0 + 4 + pi * 2;
          if (pxU > Xi1 - 6) break;
          kit.prop(prodList[pi % prodList.length][0], 0.5 * pxU, baseY + 1.5, 0.5 * zIn(counterDist + 1));
        }
        const tableRows = (k === 3) ? [21, 29] : [15];
        for (const rowD of tableRows) {
          for (const tOff of (k === 3 ? [-8, 0, 8] : [-4, 4])) {
            const txV = midX + tOff, tzV = zIn(rowD);
            if (txV > Xi0 + 4 && txV < Xi1 - 4) {
              addMallDiningTable(0.5 * txV, 0.5 * tzV, F, { type, name: title }, { compact: true });
            }
          }
        }
        staffX = 0.5 * midX; staffZ = 0.5 * zIn(counterDist - 3.2);
        dropX = 0.5 * midX; dropZ = 0.5 * zIn(counterDist + 4.5);
      } else {
        const [rzA, rzB] = zInRange(1, 2);
        kit.put(Xi0 + 2, F, rzA, Xi1 - 2, F + 5, rzB, P.WHITE);
        for (const rOff of [1, 3, 5]) {
          kit.put(Xi0 + 2, F + rOff, rzA, Xi1 - 2, F + rOff, rzB, P.IRON);
        }
        const [swA, swB] = zInRange(4, 11);
        for (const sxV of [Xi0 + 2, Xi1 - 2]) {
          kit.put(sxV, F + 1, swA, sxV, F + 1, swB, P.IRON);
          kit.put(sxV, F + 3, swA, sxV, F + 3, swB, P.GOLD);
        }
        const [ia, ib] = zInRange(6, 8);
        kit.put(midX - 4, F, ia, midX + 4, F + 1, ib, type === 'mucevher' ? P.GLASS : P.WHITE);
        const prodList = PRODUCTS[type] || [['gift', 4]];
        for (let pi = 0; pi < Math.min(8, Math.max(4, prodList.length * 2)); pi++) {
          const kName = prodList[pi % prodList.length][0];
          const onTable = (pi % 2 === 0);
          const xU = onTable
            ? (midX - 3 + ((pi * 1.5) % 6))
            : (Xi0 + 3 + ((pi * 2.5) % Math.max(4, Xi1 - Xi0 - 6)));
          const yOff = onTable ? baseY + 1.0 : baseY + 1.5;
          const zU = onTable ? zIn(7) : zIn(1.5);
          kit.prop(kName, 0.5 * xU, yOff, 0.5 * zU);
        }
        const [czA, czB] = zInRange(13, 14);
        kit.put(Xi1 - 8, F, czA, Xi1 - 3, F + 1, czB, P.BLACK);
        kit.put(Xi1 - 8, F + 2, czA, Xi1 - 3, F + 2, czB, P.WHITE);
        kit.prop('cash_register', 0.5 * (Xi1 - 5.5), baseY + 1.5, 0.5 * zIn(13.5), { yaw: isNorth ? 0 : Math.PI });
        staffX = 0.5 * (Xi1 - 5.5); staffZ = 0.5 * zIn(11);
        dropX = staffX; dropZ = 0.5 * zIn(15.5);
      }

      if (k === 3 && FOOD.has(type)) {
        foodCourtShopSpecs.push({ type, name: title, xMidM: 0.5 * midX, isNorth, xi0: Xi0, xi1: Xi1 });
      }

      const wObj = {
        x: staffX, y: baseY, z: staffZ,
        homeX: staffX, homeZ: staffZ,
        yaw: isNorth ? 0 : Math.PI,
        pose: 'stand', style: 'shop', shirt: info[1],
        hat: isBaklava ? 'chef' : (KITCHEN_HAT.has(type) ? 'chef' : 'cap'),
        hatColor: isBaklava ? 0xf8fafc : info[1],
        tool: isBaklava ? 'baklava_cutter' : null,
        livelyClerk: true,
        buildingId: 'AVM',
        cycle: Math.random() * 6, cycleOff: Math.random() * 6
      };
      world.workers.push(wObj);
      world.robberyZones.push({
        kind: 'shop',
        shopType: type,
        name: title,
        workerRef: wObj,
        rich: spec.uSpan >= 30 || type === 'mucevher' || isBlackSport,
        bounds: {
          minX: 0.5 * Xi0, maxX: 0.5 * Xi1,
          minZ: 0.5 * Zi0, maxZ: 0.5 * Zi1,
          minY: baseY - 0.5, maxY: baseY + 5.2
        },
        counterPos: { x: dropX, y: baseY + 0.9, z: dropZ },
        dropPos: { x: dropX, y: baseY + 0.9, z: dropZ },
        reward: spec.uSpan >= 60 ? 2200 : (spec.uSpan >= 30 ? 950 : 450),
        robbed: false,
        cooldown: 0,
        timer: 0
      });
    };

    const availU = (x2 - 4) - (x1 + 4);
    const placeWingRow = (k, wing, specs) => {
      const gap = 2;
      const totalGaps = gap * Math.max(0, specs.length - 1);
      const rawSum = specs.reduce((s, sp) => s + sp.uSpan, 0);
      const scale = rawSum + totalGaps > availU ? (availU - totalGaps) / Math.max(1, rawSum) : 1;
      let curU = x1 + 4;
      for (let idx = 0; idx < specs.length; idx++) {
        const sp = specs[idx];
        const span = Math.max(8, Math.floor(sp.uSpan * scale));
        const endU = Math.min(x2 - 4, curU + span);
        buildMegaBay(k, wing, curU, endU, sp);
        curU = endU + gap;
      }
    };

    for (let k = 0; k < 4; k++) {
      placeWingRow(k, 'n', MEGA_NORTH[k]);
      placeWingRow(k, 's', MEGA_SOUTH[k]);
    }

    // GİRİŞ SOKAĞI KARŞILIKLI DÜKKANLAR (Zemin Kat Güney Giriş Caddesinde Sol ve Sağ Birbirine Bakan Gerçekçi Mağazalar!)
    {
      const F0 = WALK_ROWS[0];
      const baseY0 = 0.5 * F0;
      const buildAvenueShop = (xi0, xi1, zi0, zi1, faceDir, type, title) => {
        const info = [title, SHOPS[type][1], SHOPS[type][2]];
        const midZ = Math.floor((zi0 + zi1) / 2);
        const frontX = faceDir === 'e' ? xi1 : xi0;
        const backX = faceDir === 'e' ? xi0 : xi1;
        kit.put(backX, F0, zi0, backX, F0 + 8, zi1, P.WHITE);
        kit.put(xi0, F0, zi0, xi1, F0 + 8, zi0, P.WHITE);
        kit.put(xi0, F0, zi1, xi1, F0 + 8, zi1, P.WHITE);
        kit.put(frontX, F0, zi0, frontX, F0 + 6, zi1, P.GLASS);
        kit.clr(frontX, F0, midZ - 3, frontX, F0 + 6, midZ + 3);
        kit.put(frontX, F0 + 7, zi0, frontX, F0 + 8, zi1, P.SLATE);
        kit.put(backX, F0 + 8, zi0 + 1, backX, F0 + 8, zi1 - 1, P.LAMP);
        const midX = Math.floor((xi0 + xi1) / 2);
        kit.sign(info[0], { neon: true, color: info[1], fg: info[2], w: 9.0, h: 1.1 },
          0.5 * frontX + (faceDir === 'e' ? 0.3 : -0.3), 0.5 * (F0 + 7) + 0.35, 0.5 * midZ, faceDir === 'e' ? Math.PI / 2 : -Math.PI / 2);
        const cX = 0.5 * (backX + (faceDir === 'e' ? 4 : -4));
        kit.put(Math.round(cX * 2) - 1, F0, midZ - 2, Math.round(cX * 2) + 1, F0 + 1, midZ + 2, P.WHITE);
        kit.prop('cash_register', cX, baseY0 + 1.0, 0.5 * midZ, { yaw: faceDir === 'e' ? -Math.PI / 2 : Math.PI / 2 });
        const prodList = PRODUCTS[type] || [['gift', 4]];
        for (let pi = 0; pi < 6; pi++) {
          kit.prop(prodList[pi % prodList.length][0], 0.5 * (midX + (pi % 2 ? 2 : -2)), baseY0 + 0.5, 0.5 * (zi0 + 3 + pi * 3));
        }
        const clerk = {
          x: 0.5 * (frontX + (faceDir === 'e' ? -5 : 5)), y: baseY0, z: 0.5 * midZ,
          yaw: faceDir === 'e' ? Math.PI / 2 : -Math.PI / 2,
          pose: 'stand', style: 'shop', shirt: info[1], buildingId: 'AVM', cycle: Math.random() * 6
        };
        world.workers.push(clerk);
        world.robberyZones.push({
          kind: 'shop', shopType: type, name: title, workerRef: clerk, rich: true,
          bounds: { minX: 0.5 * xi0, maxX: 0.5 * xi1, minZ: 0.5 * zi0, maxZ: 0.5 * zi1, minY: baseY0 - 0.5, maxY: baseY0 + 5.2 },
          counterPos: { x: 0.5 * (frontX + (faceDir === 'e' ? -4 : 4)), y: baseY0 + 0.9, z: 0.5 * midZ },
          dropPos: { x: 0.5 * (frontX + (faceDir === 'e' ? -2 : 2)), y: baseY0 + 0.9, z: 0.5 * midZ },
          reward: 750, robbed: false, cooldown: 0, timer: 0
        });
      };
      // Güney giriş caddesinde sola ve sağa doğrudan BİRBİRİNE BAKAN 4 mağaza!
      buildAvenueShop(cxV - 44, cxV - 24, Z1v - 54, Z1v - 38, 'e', 'kozmetik', 'GÜZELLİK & PARFÜM');
      buildAvenueShop(cxV + 24, cxV + 44, Z1v - 54, Z1v - 38, 'w', 'elektronik', 'AKILLI TEKNO');
      buildAvenueShop(cxV - 44, cxV - 24, Z1v - 35, Z1v - 23, 'e', 'ayakkabi', 'KEÇİÖREN AYAKKABI');
      buildAvenueShop(cxV + 24, cxV + 44, Z1v - 35, Z1v - 23, 'w', 'mucevher', 'KRİSTAL SAAT & TAKI');
    }

    // 5. YEMEK KATINDA HER DÜKKÂNA AİT PEÇETELİ SANDALYELER & DİNİNG MASALARI (Kat 3: y = 24.0 m)
    {
      const F3 = WALK_ROWS[3];
      const baseY3 = 0.5 * F3;
      const seatedDiners = [];
      const fcXMin = X0v + 24, fcXMax = X1v - 24;
      const fcLanes = [czV - 34, czV + 34]; // Kuzey & Güney yemek katı ana oturma koridorları (atrium dışı, yürüyen merdiven dışı!)
      let tblCount = 0;

      for (const lz of fcLanes) {
        const isN = lz < czV;
        for (let lx = fcXMin; lx <= fcXMax; lx += (IS_MOBILE ? 16 : 10)) {
          // Ortadaki dairesel boşluk (|lx - cxV| <= 26 & |lz - czV| <= 26) dışında kalır, yine de güvenlik kontrolü
          if (Math.hypot(lx - cxV, lz - czV) < ATRIUM_R + 4) continue;
          const txM = 0.5 * lx, tzM = 0.5 * lz;
          // En yakın aynı kanattaki yemek dükkânına bağla!
          let owner = foodCourtShopSpecs.find(sp => sp.isNorth === isN && txM >= 0.5 * sp.xi0 && txM <= 0.5 * sp.xi1);
          if (!owner) {
            owner = foodCourtShopSpecs.filter(sp => sp.isNorth === isN)
              .sort((a, b) => Math.abs(a.xMidM - txM) - Math.abs(b.xMidM - txM))[0] || foodCourtShopSpecs[0];
          }
          const res = addMallDiningTable(txM, tzM, F3, owner, { compact: false });
          // Oturan akşam & gündüz yemek katı müşterileri (akşamları tamamen dolu!)
          res.seats.forEach((st, sIdx) => {
            if (Math.random() < (IS_MOBILE ? 0.45 : 0.72)) {
              const kid = Math.random() < 0.22;
              const isEveningWave = tblCount % 2 === 1 || sIdx >= 2;
              seatedDiners.push({
                kind: 'shopper',
                mall: true,
                foodCourtEvening: isEveningWave,
                x: st.x, y: baseY3, z: st.z,
                yaw: st.yaw,
                pose: 'sit',
                eat: true,
                k: kid ? 0.65 : 1,
                shirt: pickOne([0xef4444, 0x3b82f6, 0xf59e0b, 0x10b981, 0xec4899, 0x8b5cf6, 0xf8fafc])
              });
            }
          });
          tblCount++;
        }
      }
      // Doğu ve Batı yemek katı teras oturma alanları
      for (const sideX of [cxV - 34, cxV + 34]) {
        for (const sideZ of [czV - 18, czV + 18]) {
          const txM = 0.5 * sideX, tzM = 0.5 * sideZ;
          const owner = foodCourtShopSpecs[Math.abs(sideX + sideZ) % Math.max(1, foodCourtShopSpecs.length)];
          const res = addMallDiningTable(txM, tzM, F3, owner, { compact: true });
          if (res.seats[0]) {
            seatedDiners.push({
              kind: 'shopper', mall: true, foodCourtEvening: true,
              x: res.seats[0].x, y: baseY3, z: res.seats[0].z, yaw: res.seats[0].yaw,
              pose: 'sit', eat: true, k: 1
            });
          }
        }
      }
      for (const dSpec of seatedDiners) world.residents.push(dSpec);
    }

    // Alt katlarda oturulabilir dinlenme sandalyeleri (freeSit: true)
    for (let k = 0; k < 3; k++) {
      const F = WALK_ROWS[k];
      const baseY = 0.5 * F;
      const loungeSeats = [];
      for (const sx of [cxV - 34, cxV + 34]) {
        for (const sz of [czV - 20, czV + 20]) {
          const px = 0.5 * sx, pz = 0.5 * sz;
          const yaw = sz < czV ? 0 : Math.PI;
          kit.prop('chair_napkin', px, baseY, pz, { yaw, color: 0x0f172a });
          loungeSeats.push({ x: px, y: baseY, z: pz, yaw });
        }
      }
      world.diningVenues.push({
        id: `mall_lounge_f${k}`,
        name: `AVM Kat ${k} Dinlenme Alanı`,
        freeSit: true,
        tables: [{ x: cxM, y: baseY, z: czM, seats: loungeSeats }]
      });
    }

    // 6. TAKILMAYAN ÇOK KALABALIK KEÇİÖREN AVM MÜŞTERİLERİ (5x ARTIRILDI: ~450+ KİŞİ)
    const walkersPerFloor = IS_MOBILE ? 22 : 75;
    const bagColors = [0xdc2626, 0x2563eb, 0xf59e0b, 0x16a34a, 0xec4899, 0x7c3aed, 0xfacc15];
    for (let k = 0; k < 4; k++) {
      const F = WALK_ROWS[k];
      const baseY = 0.5 * F;
      const padZ = (k === 3) ? 39 : 23;
      const northCorridor = { minX: 0.5 * (X0v + 12), maxX: 0.5 * (X1v - 12), minZ: 0.5 * (Z0v + padZ), maxZ: 0.5 * (czV - ATRIUM_R - 4) };
      const southCorridor = { minX: 0.5 * (X0v + 12), maxX: 0.5 * (X1v - 12), minZ: 0.5 * (czV + ATRIUM_R + 4), maxZ: 0.5 * (Z1v - padZ) };
      const westGallery   = { minX: 0.5 * (X0v + 10), maxX: 0.5 * (cxV - ATRIUM_R - 4), minZ: 0.5 * (Z0v + 24), maxZ: 0.5 * (Z1v - 24) };
      const eastGallery   = { minX: 0.5 * (cxV + ATRIUM_R + 4), maxX: 0.5 * (X1v - 10), minZ: 0.5 * (Z0v + 24), maxZ: 0.5 * (Z1v - 24) };
      const corridors = [northCorridor, southCorridor, westGallery, eastGallery];

      for (let wIdx = 0; wIdx < walkersPerFloor; wIdx++) {
        const b = corridors[wIdx % corridors.length];
        const kid = Math.random() < 0.22;
        const sx = rnd(b.minX + 1.5, b.maxX - 1.5);
        const sz = rnd(b.minZ + 1.5, b.maxZ - 1.5);
        world.residents.push({
          kind: 'shopper',
          mall: true,
          foodCourtEvening: k === 3 && wIdx >= Math.floor(walkersPerFloor * 0.45),
          x: sx, y: baseY, z: sz,
          k: kid ? 0.65 : 1,
          bag: kid ? undefined : pickOne(bagColors),
          bounds: b
        });
      }
    }

    // 7. AVM GÜVENLİK GÖREVLİLERİ (Giriş X-Ray sensörlerinde & katlarda — hiçbir işe yaramayan devriye/nöbet)
    const guardSpots = [
      [cxV - 22, WALK_ROWS[0], Z1v - 12], [cxV - 10, WALK_ROWS[0], Z1v - 12],
      [cxV + 10, WALK_ROWS[0], Z1v - 12], [cxV + 22, WALK_ROWS[0], Z1v - 12],
      [cxV - 14, WALK_ROWS[0], Z1v - 5],  [cxV + 14, WALK_ROWS[0], Z1v - 5],
      [cxV - 36, WALK_ROWS[0], czV],      [cxV + 36, WALK_ROWS[0], czV],
      [cxV - 38, WALK_ROWS[1], czV - 32], [cxV + 38, WALK_ROWS[1], czV + 32],
      [cxV - 38, WALK_ROWS[2], czV + 32], [cxV + 38, WALK_ROWS[3], czV - 32]
    ];
    for (const [gxV, gyR, gzV] of guardSpots) {
      world.workers.push({
        x: 0.5 * gxV, y: 0.5 * gyR, z: 0.5 * gzV,
        yaw: Math.random() * Math.PI * 2,
        pose: 'stand', style: 'guard',
        avmUselessGuard: true,
        cycle: Math.random() * 6, cycleOff: Math.random() * 6
      });
    }
    return;
  }

  // ══════════════════════════════════════════════════════════════════════════
  // KÜÇÜK EĞİTİM AVM'Sİ (Orijinal düzen)
  // ══════════════════════════════════════════════════════════════════════════
  const halves = [[z1 + 3, zc - 8], [zc + 8, z2 - 3]];

  floors.forEach(k => {
    let n = 0;
    halves.forEach(([za, zb]) => {
      const sizes = [11, 11, zb - za + 1 - 22];
      let zs = za;
      sizes.forEach((pitch, si) => {
        ['w', 'e'].forEach(side => buildSlot(k, side, zs, pitch, si < 2, PLAN[Math.min(k, 3)][n++], si === 2));
        zs += pitch;
      });
    });
  });
  corridorFurniture();
  plazaAndStairs();

  function buildSlot(k, side, zs, pitch, hasNext, type, cafe) {
    const xa = side === 'w' ? x1 + 3 : xc + 4, xb = side === 'w' ? xc - 4 : x2 - 3, xf = side === 'w' ? xb : xa;
    const Xi0 = side === 'w' ? bX(xa + 1) : bX(xf + 1), Xi1 = side === 'w' ? bX(xf) - 1 : bX(xb) - 1;
    const Zi0 = bZ(zs + 1), Zi1 = hasNext ? bZ(zs + pitch) - 1 : bZ(zs + pitch - 1) - 1;
    const D = Xi1 - Xi0 + 1, W = Zi1 - Zi0 + 1, F = FLOOR_ROWS[Math.min(k, 3)];
    const ix = (d) => side === 'w' ? Xi0 + d : Xi1 - d;
    const info = SHOPS[type];
    const s = {
      D, W, F, side, kit, type,
      b(d0, d1, v0, v1, r0, r1, m) { const a = ix(d0), c = ix(d1); kit.put(Math.min(a, c), F + r0, Zi0 + v0, Math.max(a, c), F + r1, Zi0 + v1, m); },
      wx: (d) => 0.5 * (side === 'w' ? Xi0 + d : Xi1 - d), wz: (v) => 0.5 * (Zi0 + v), Y: (r) => 0.5 * (F + r),
      prop(kindName, d, v, r, o) { kit.prop(kindName, s.wx(d), s.Y(r), s.wz(v), o); },
      hang(kindName, d, v, r, o = {}) { kit.prop(kindName, s.wx(d), s.Y(r) - 0.3, s.wz(v), { hung: true, yaw: 0, ...o }); }
    };
    const backX0 = side === 'w' ? bX(xa) : Xi1 + 1, backX1 = side === 'w' ? Xi0 - 1 : bX(xb + 1) - 1;
    const frontX0 = side === 'w' ? Xi1 + 1 : bX(xf), frontX1 = side === 'w' ? bX(xf + 1) - 1 : Xi0 - 1;
    const wallTop = F + 8;
    kit.put(backX0, F, Zi0, backX1, wallTop, Zi1, type === 'oyuncak' ? P.CREAM : P.WHITE);
    if (type === 'baklava') {
      kit.put(Math.min(backX0, frontX1), F, bZ(zs), Math.max(backX1, frontX1), wallTop - 1, Zi0 - 1, P.GLASS);
      kit.put(Math.min(backX0, frontX1), wallTop, bZ(zs), Math.max(backX1, frontX1), wallTop, Zi0 - 1, P.GOLD);
      if (!hasNext) kit.put(Math.min(backX0, frontX1), F, Zi1 + 1, Math.max(backX1, frontX1), wallTop - 1, bZ(zs + pitch) - 1, P.GLASS);
    } else {
      kit.put(Math.min(backX0, frontX1), F, bZ(zs), Math.max(backX1, frontX1), wallTop, Zi0 - 1, P.WHITE);
      if (!hasNext) kit.put(Math.min(backX0, frontX1), F, Zi1 + 1, Math.max(backX1, frontX1), wallTop, bZ(zs + pitch) - 1, P.WHITE);
    }
    kit.put(frontX0, F, Zi0, frontX1, F + 6, Zi1, P.GLASS);
    kit.put(frontX0, F + 6, Zi0, frontX1, F + 6, Zi1, type === 'baklava' ? P.GOLD : P.BLACK);
    kit.clr(frontX0, F, Zi0 + Math.floor(W / 2) - 2, frontX1, F + 5, Zi0 + Math.floor(W / 2) + 1);
    kit.put(frontX0, F + 8, Zi0, frontX1, F + 8, Zi1, type === 'baklava' ? P.GOLD : P.BLACK);
    const sx = side === 'w' ? 0.5 * frontX1 + 0.28 : 0.5 * frontX0 - 0.28;
    kit.sign(info[0], { neon: true, color: info[1], fg: info[2], w: Math.min(6.4, W * 0.5 - 0.4), h: 1.05 }, sx, 0.5 * (F + 7) + 0.35, 0.25 * (Zi0 + Zi1), side === 'w' ? Math.PI / 2 : -Math.PI / 2);
    kit.put(backX0, wallTop, Zi0, backX1, wallTop, Zi1, type === 'oyuncak' ? P.LAMP_PINK : P.LAMP);
    [[5, 3], [5, W - 4], [10, 3], [10, W - 4]].forEach(([d, v], li) => {
      if (v > 0 && v < W) s.b(d, d, v, v, 8, 8, type === 'oyuncak' ? [P.LAMP_BLUE, P.LAMP_PINK, P.LAMP_ORANGE, P.LAMP_GREEN][li % 4] : P.LAMP);
    });
    SHOP[type](s);
    if (FOOD.has(type)) {
      addElectronicMenuTV(world, {
        x: s.wx(1.2), y: s.Y(6.2), z: s.wz(W * 0.5),
        yaw: side === 'w' ? Math.PI / 2 : -Math.PI / 2,
        w: Math.min(3.8, W * 0.42), h: 1.75, title: info[0], accentHex: info[1], type
      });
    }
    sprinkle(s, PRODUCTS[type] || []);
    const sRes = staff(s, info, type, cafe);
    world.robberyZones.push({
      kind: 'shop', shopType: type, name: info[0], workerRef: sRes, rich: !cafe,
      bounds: { minX: 0.5 * Xi0, maxX: 0.5 * Xi1, minZ: 0.5 * Zi0, maxZ: 0.5 * Zi1, minY: 0.5 * F - 0.5, maxY: 0.5 * (F + 8) },
      counterPos: { x: sRes ? sRes.x : s.wx(Math.floor(D / 2)), y: 0.5 * (F + 2), z: s.wz(Math.floor(W / 2)) },
      dropPos: { x: s.wx(D - 2), y: 0.5 * (F + 2), z: s.wz(Math.floor(W / 2)) },
      reward: cafe ? 250 : 650, robbed: false, cooldown: 0, timer: 0
    });
  }

  function sprinkle(s, list) {
    const spots = [];
    for (let d = 0; d < s.D - 2; d++) for (let v = 1; v < s.W - 1; v++) {
      const ixv = Math.round(s.wx(d) / 0.5), izv = Math.round(s.wz(v) / 0.5);
      for (let r = 6; r >= 0; r--) {
        const here = vox.get(`${ixv},${s.F + r},${izv}`);
        if (!here) continue;
        if (here.type === P.LAMP || here.type === P.LAMP_BLUE || here.type === P.LAMP_GREEN || here.type === P.LAMP_PINK || here.type === P.LAMP_PURPLE || here.type === P.LAMP_ORANGE) break;
        if (!vox.has(`${ixv},${s.F + r + 1},${izv}`) && !vox.has(`${ixv},${s.F + r + 2},${izv}`)) spots.push({ d, v, r });
        break;
      }
    }
    for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; }
    let at = 0;
    for (const [kind, count] of list) for (let c = 0; c < count && at < spots.length; c++, at++) {
      const sp = spots[at];
      kit.prop(kind, s.wx(sp.d) + rnd(-0.06, 0.06), 0.5 * (s.F + sp.r + 1), s.wz(sp.v) + rnd(-0.06, 0.06), { yaw: Math.random() * Math.PI * 2 });
    }
  }

  function staff(s, info, type, cafe) {
    const food = FOOD.has(type);
    const pref = cafe ? [Math.min(4, s.D - 4), s.W / 2] : food ? [5, s.W / 2] : [4, s.W - 4];
    const free = (d, v) => {
      const x = s.wx(d), z = s.wz(v), hw = 0.38;
      for (let ixv = Math.floor((x - hw) / 0.5 + 0.5); ixv <= Math.floor((x + hw) / 0.5 + 0.5); ixv++)
        for (let izv = Math.floor((z - hw) / 0.5 + 0.5); izv <= Math.floor((z + hw) / 0.5 + 0.5); izv++)
          for (let r = 0; r <= 4; r++) if (vox.has(`${ixv},${s.F + r},${izv}`)) return false;
      return true;
    };
    const cands = [];
    for (let d = 1; d <= s.D - 4; d++) for (let v = 1; v <= s.W - 2; v++) cands.push([d, v, Math.hypot(d - pref[0], (v - pref[1]) * 1.5)]);
    cands.sort((a, b) => a[2] - b[2]);
    const c = cands.find(([d, v]) => free(d, v));
    if (!c) return;
    const hat = cafe ? 'cap' : Math.random() < 0.55 ? (KITCHEN_HAT.has(type) ? 'chef' : 'cap') : null;
    const wObj = { x: s.wx(c[0]), y: 0.5 * s.F, z: s.wz(c[1]), yaw: s.side === 'w' ? Math.PI / 2 : -Math.PI / 2, pose: 'stand', style: 'shop', shirt: info[1], hat: type === 'baklava' ? 'chef' : hat, hatColor: type === 'baklava' ? 0xf8fafc : info[1], tool: type === 'baklava' ? 'baklava_cutter' : null, cycle: Math.random() * 6, cycleOff: Math.random() * 6 };
    world.workers.push(wObj);
    return wObj;
  }

  const floors = [];
  for (let k = 0; y1 + MALL_FLOOR * k < y2 - 2; k++) floors.push(k);

  function diningTable(ix, iz, F, full) {
    const cx = 0.5 * ix, cz = 0.5 * iz, topY = 0.5 * (F + 3);
    kit.put(ix, F, iz, ix, F + 1, iz, P.IRON); kit.put(ix - 1, F + 2, iz - 1, ix + 1, F + 2, iz + 1, P.WHITE);
    [[-1.1, 0], [1.1, 0], [0, -1.1], [0, 1.1]].forEach(([dx, dz], i) => {
      const yaw = Math.atan2(-dx, -dz);
      kit.prop('chair_napkin', cx + dx, 0.5 * F, cz + dz, { yaw, color: i % 2 ? 0x111827 : 0xf3f4f6 });
      if (Math.random() < (full ? 0.85 : 0.5)) {
        const kid = Math.random() < 0.3;
        world.workers.push({ x: cx + dx, y: 0.5 * F, z: cz + dz, yaw, pose: 'sit', style: 'diner', eat: true, k: kid ? 0.65 : 1 });
        kit.prop(pickOne(['burger', 'burger', 'pizzaslice', 'tray', 'coffee', 'donut']), cx + dx * 0.4, topY, cz + dz * 0.4, { yaw: Math.random() * 6 });
      }
    });
  }

  function corridorFurniture() {
    const top = floors.length - 1, F = FLOOR_ROWS[Math.min(top, 3)];
    halves.forEach(([za, zb]) => {
      for (let z = za + 3; z <= zb - 3; z += 6) diningTable(bX(xc - 3), bZ(z), F, true);
    });
    floors.forEach(k => {
      const Fk = FLOOR_ROWS[Math.min(k, 3)];
      halves.forEach(([za, zb]) => { const ix = bX(xc + 3), iz = bZ(Math.round((za + zb) / 2)); kit.put(ix, Fk, iz - 2, ix + 1, Fk, iz + 2, P.WHITE); kit.prop('plant', 0.5 * ix, 0.5 * (Fk + 1), 0.5 * (iz + 3)); });
    });
  }

  function plazaAndStairs() {
    const xMin = bX(x1 + 3), xMax = bX(x2 - 3), zMin = bZ(z1 + 3), zMax = bZ(z2 - 3);
    for (let k = 0; k < floors.length - 1; k++) {
      const F0 = FLOOR_ROWS[Math.min(k, 3)], F1 = FLOOR_ROWS[Math.min(k + 1, 3)], R = F1 - F0;
      (k % 2 === 0 ? [[-6, -1, 1], [1, 6, -1]] : [[-12, -7, -1], [7, 12, 1]]).forEach(([xa, xb, dir]) => {
        const zStart = dir > 0 ? czV - Math.floor(R / 2) : czV + Math.floor(R / 2);
        kit.clr(cxV + xa, F1 - 1, Math.min(zStart, zStart + dir * (R - 1)), cxV + xb, F1 - 1, Math.max(zStart, zStart + dir * (R - 1)));
        for (let j = 1; j <= R; j++) {
          const z = zStart + dir * (j - 1);
          kit.put(cxV + xa + 1, F0, z, cxV + xb - 1, F0 + j - 1, z, P.WHITE);
          kit.put(cxV + xa + 1, F0 + j - 1, z, cxV + xb - 1, F0 + j - 1, z, j % 2 ? P.LAMP_BLUE : P.IRON);
          [cxV + xa, cxV + xb].forEach(rx => kit.put(rx, F0 + j, z, rx, F0 + j + 1, z, P.GLASS));
        }
      });
    }
    floors.forEach(k => {
      const F = FLOOR_ROWS[Math.min(k, 3)], food = k === floors.length - 1;
      const spots = food ? [[-18, -8], [-18, 0], [-18, 8], [18, -8], [18, 0], [18, 8], [0, -9], [0, 9]] : [[-18, -8], [-18, 8], [18, -8], [18, 8]];
      spots.forEach(([dx, dz]) => diningTable(cxV + dx, czV + dz, F, food));
      const walkers = food ? 7 : 5;
      for (let i = 0; i < walkers; i++) {
        const kid = Math.random() < 0.25;
        world.residents.push({
          kind: 'shopper', mall: true, x: 0.5 * (cxV + Math.round(rnd(-22, 22))), z: 0.5 * (czV + Math.round(rnd(-9, 9))), y: 0.5 * F, k: kid ? 0.65 : 1,
          bag: kid ? undefined : pickOne([0xdc2626, 0x2563eb, 0xf59e0b, 0x16a34a, 0xe879f9, 0xf3f4f6, 0xfacc15, 0x0891b2]),
          bounds: { minX: 0.5 * xMin + 1, maxX: 0.5 * xMax - 1, minZ: 0.5 * zMin + 1, maxZ: 0.5 * zMax - 1 }
        });
      }
    });
  }
}

const rack = (s, v, d0, d1, r = 4, color = 0xffffff, kinds = ['shirt']) => {
  s.b(d0, d0, v, v, 0, r, P.IRON); s.b(d1, d1, v, v, 0, r, P.IRON); s.b(d0, d1, v, v, r, r, P.IRON);
  s.b(d0, d1, v, v, 0, 0, P.IRON);
  let i = 0; for (let d = d0 + 0.7; d < d1 - 0.3; d += 1.15) s.hang(kinds[i++ % kinds.length], d, v + 0.25, r, { color: color === 0xffffff ? undefined : color });
};
const shelfWall = (s, d, v0, v1, rows = [1, 3, 5], pal = COL) => {
  rows.forEach((r, ri) => { s.b(d, d + 1, v0, v1, r, r, P.IRON); for (let v = v0; v <= v1; v++) s.b(d, d, v, v, r + 1, r + 1, pal[(v * 3 + ri * 5 + d) % pal.length]); });
};
const counter = (s, d0, d1, v0, v1, top = P.WHITE, base = P.BLACK, h = 1) => { s.b(d0, d1, v0, v1, 0, h - 1, base); s.b(d0, d1, v0, v1, h, h, top); };
const register = (s, d, v) => { s.b(d, d, v, v, 2, 2, P.IRON); s.b(d, d, v, v, 3, 3, P.LAMP_GREEN); };
const mannequin = (s, d, v, color) => { s.b(d, d, v, v, 0, 0, P.WHITE); s.b(d, d, v, v, 1, 2, color); s.b(d, d, v, v, 3, 3, P.WHITE); };
const menu = (s, v0, v1, color = P.BLACK) => { s.b(0, 0, v0, v1, 3, 6, color); for (let v = v0 + 1; v < v1; v += 2) for (let r = 4; r <= 5; r++) s.b(0, 0, v, v, r, r, COL[(v + r) % 6]); };
const kitchenBack = (s) => { s.b(0, 2, 0, s.W - 1, 0, 1, P.IRON); s.b(0, 2, 0, s.W - 1, 2, 2, P.WHITE); };

const SHOP = {
  tisort(s) {
    shelfWall(s, 0, 1, s.W - 2);
    rack(s, 3, 3, 11, 4, undefined, ['shirt', 'shirt', 'jacket']); rack(s, 8, 3, 11, 4, undefined, ['shirt', 'pants', 'shirt']);
    s.b(2, 2, 0, 0, 0, 5, P.LAMP_PURPLE);
    mannequin(s, 13, 1, P.LAMP_PINK); mannequin(s, 13, s.W - 2, P.LAMP_BLUE);
    counter(s, 1, 3, s.W - 5, s.W - 2, P.WHITE, P.BLACK, 1); register(s, 2, s.W - 4); s.b(2, 2, s.W - 2, s.W - 2, 2, 3, P.GOLD);
    s.b(6, 8, 5, 6, 0, 0, P.LAMP_PINK);
    s.prop('shirt', 5, 6, 0.3, { yaw: 0.6 });
  },
  jean(s) {
    shelfWall(s, 0, 1, s.W - 2, [1, 3, 5], [P.LAMP_BLUE, P.LAMP_BLUE, P.BLACK, P.IRON]);
    rack(s, 3, 3, 11, 4, 0x1d4ed8, ['pants']); rack(s, 8, 3, 11, 4, 0x111827, ['pants', 'jacket']);
    mannequin(s, 13, 2, P.LAMP_BLUE); mannequin(s, 13, s.W - 3, P.BLACK);
    counter(s, 1, 3, s.W - 5, s.W - 2); register(s, 2, s.W - 4);
  },
  elektronik(s) {
    s.b(1, s.D - 2, 3, 3, 7, 7, P.IRON);
    s.b(1, s.D - 2, s.W - 4, s.W - 4, 7, 7, P.IRON);
    s.b(Math.floor(s.D / 2), Math.floor(s.D / 2), 3, s.W - 4, 7, 7, P.IRON);
    for (const d of [2, Math.floor(s.D / 2), s.D - 3]) {
      s.b(d, d, 3, 3, 6, 6, P.BLACK);
      s.b(d, d, s.W - 4, s.W - 4, 6, 6, P.BLACK);
    }
    for (let v = 1; v <= s.W - 3; v += 3) for (let r = 2; r <= 5; r += 2) {
      s.b(0, 0, v, v + 1, r, r + 1, P.BLACK);
      s.b(0, 0, v, v + 1, r + 1, r + 1, [P.LAMP_BLUE, P.LAMP_PURPLE, P.LAMP_PINK][(v + r) % 3]);
    }
    for (let v = 2; v <= s.W - 4; v += 4) {
      counter(s, 4, 6, v, v + 2, P.GLASS, P.BLACK, 1);
      s.prop('desktop_pc', 5, v + 1, 1, { yaw: 0 });
      s.prop('laptop', 5, v + 0.2, 1, { yaw: 0.2 });
    }
    counter(s, 8, 9, 2, 5, P.BLACK, P.IRON, 1);
    s.b(8, 8, 3, 4, 2, 3, P.LAMP_BLUE);
    s.prop('game_console', 9, 3.5, 1, { yaw: Math.PI / 2 });
    s.prop('game_console', 9, 4.5, 1, { yaw: Math.PI / 2 });
    counter(s, 11, 12, 2, s.W - 3, P.GLASS, P.BLACK, 1);
    for (let v = 3; v < s.W - 3; v += 2) s.prop('phone', 11.5, v, 1, { yaw: 0 });
    counter(s, 1, 3, s.W - 5, s.W - 2, P.WHITE, P.BLACK, 1);
    s.prop('cash_register', 2, s.W - 3.5, 1, { yaw: -Math.PI / 2 });
  },
  ayakkabi(s) {
    [1, 3, 5].forEach((r, ri) => { s.b(0, 1, 1, s.W - 2, r, r, P.IRON); for (let v = 1; v <= s.W - 3; v += 2) s.b(0, 1, v, v, r + 1, r + 1, [P.BRICK, P.WHITE, P.BLACK, P.GOLD, P.LAMP_BLUE][(v + ri) % 5]); });
    s.b(6, 7, 3, s.W - 4, 0, 0, P.WHITE); s.b(6, 7, 3, s.W - 4, 1, 1, P.LAMP_PURPLE);
    s.prop('box', 5, 4, 0, { yaw: 0.2 }); s.prop('box', 5, 7, 0, { yaw: 1.2 }); s.prop('box', 5, 6, 0.5, { yaw: 0.7 });
    counter(s, 1, 3, s.W - 4, s.W - 2); register(s, 2, s.W - 3);
  },
  market(s) {
    for (let v = 2; v <= s.W - 4; v += 3) { s.b(2, 11, v, v, 0, 3, P.IRON); for (let d = 2; d <= 11; d++) s.b(d, d, v, v, 4 - (d % 2), 4 - (d % 2), COL[(d + v) % COL.length]); s.b(2, 11, v, v, 3, 3, P.WHITE); }
    s.b(0, 0, 1, 5, 0, 4, P.WHITE); s.b(0, 0, 1, 5, 2, 3, P.GLASS); s.b(0, 0, 2, 4, 1, 1, P.LAMP_BLUE);
    counter(s, 13, 14, 2, s.W - 3, P.BLACK, P.IRON, 1); s.b(13, 13, 2, s.W - 3, 2, 2, P.LAMP_GREEN); s.prop('box', 12, 3, 0, {}); s.prop('box', 12, 7, 0, {});
  },
  oyuncak(s) {
    shelfWall(s, 0, 1, s.W - 2, [1, 3, 5], [P.LAMP_PINK, P.LAMP_BLUE, P.LAMP_ORANGE, P.LAMP_GREEN, P.GOLD]);
    for (let v = 1; v <= s.W - 3; v += 2) for (let r = 0; r < 3; r++) s.b(1, 2, v, v, r * 2, r * 2 + 1, COL[(v + r * 3) % COL.length]);
    s.b(5, 9, 3, 6, 0, 3, P.LAMP_BLUE); s.b(6, 8, 4, 5, 4, 6, P.LAMP_PINK); s.b(7, 7, 4, 5, 7, 7, P.GOLD);
    for (const [d, v] of [[4, 8], [6, 9], [9, 8], [11, 3], [12, 6]]) s.prop('teddy', d, v, 0, { yaw: Math.random() * 6 });
    s.prop('toycar', 4, 4, 0, { color: 0xef4444 }); s.prop('ball', 8, 3, 0, { color: 0xfacc15 });
    s.prop('box', 3, 3, 0, {});
    counter(s, 1, 3, s.W - 4, s.W - 2, P.WHITE, P.LAMP_BLUE, 1); s.prop('cash_register', 2, s.W - 3, 1, { yaw: 0 });
  },
  kitap(s) {
    for (let v = 1; v <= s.W - 3; v += 3) { s.b(0, 1, v, v + 1, 0, 6, P.IRON); for (let r = 0; r <= 6; r++) for (let vv = v; vv <= v + 1; vv++) s.b(0, 0, vv, vv, r, r, COL[(vv * 2 + r) % 8]); }
    s.b(6, 9, 4, 7, 0, 0, P.IRON); s.b(6, 9, 4, 7, 1, 1, P.WHITE);
    s.prop('book', 7, 5, 1.0, { yaw: 0.4 }); s.prop('book', 8, 6, 1.0, { yaw: 1.4 }); s.prop('book', 7.5, 6.5, 1.15, { yaw: 0.2 });
    counter(s, 12, 13, 2, 5); register(s, 12, 3);
  },
  mucevher(s) {
    s.b(0, 0, 0, s.W - 1, 0, 6, P.GLASS); for (let v = 1; v < s.W - 1; v += 2) s.b(0, 0, v, v, 2, 3, [P.GOLD, P.LAMP_BLUE, P.LAMP_PINK, P.GOLD][v % 4]);
    for (const v of [2, 6]) { s.b(5, 8, v, v + 2, 0, 0, P.BLACK); s.b(5, 8, v, v + 2, 1, 1, P.GLASS); s.b(6, 7, v + 1, v + 1, 1, 1, P.GOLD); s.b(6, 6, v, v, 1, 1, P.LAMP_PINK); s.b(7, 7, v + 2, v + 2, 1, 1, P.LAMP_BLUE); }
    counter(s, 11, 12, 1, s.W - 2, P.GLASS, P.BLACK, 1); for (let v = 2; v < s.W - 2; v += 2) s.b(11, 11, v, v, 1, 1, [P.GOLD, P.LAMP_BLUE][v % 2]);
    s.b(3, 3, s.W - 3, s.W - 3, 0, 1, P.ROOF);
  },
  spor(s) {
    for (let v = 1; v <= s.W - 3; v += 2) { s.b(0, 0, v, v, 4, 6, P.IRON); s.b(0, 0, v, v, 2, 3, COL[(v * 2) % 8]); }
    rack(s, 3, 3, 10, 4, undefined, ['shirt', 'shirt', 'jacket']);
    s.b(7, 11, 7, 8, 0, 0, P.BLACK); s.b(8, 10, 7, 8, 1, 1, P.LAMP_GREEN); s.b(11, 11, 7, 8, 1, 3, P.IRON);
    for (const [d, v] of [[5, 9], [6, 10], [4, 10]]) s.b(d, d, v, v, 0, 0, COL[(d + v) % 6]);
    s.b(12, 12, 1, 5, 0, 1, P.IRON); for (let v = 1; v <= 5; v += 2) s.b(12, 12, v, v, 2, 2, P.BLACK);
  },
  kozmetik(s) {
    for (let r of [1, 3, 5]) { s.b(0, 1, 1, s.W - 2, r, r, P.WHITE); for (let v = 1; v <= s.W - 2; v++) s.b(0, 0, v, v, r + 1, r + 1, [P.LAMP_PINK, P.LAMP_PURPLE, P.WHITE, P.LAMP_PINK][v % 4]); }
    s.b(0, 0, 3, s.W - 4, 3, 4, P.GLASS); counter(s, 6, 8, 3, s.W - 4, P.LAMP_PINK, P.WHITE, 1);
    for (const [d, v] of [[6.5, 4], [7, 6], [6.5, 8]]) s.prop('bottle', d, v, 2, { color: 0xf472b6 });
    counter(s, 12, 13, 2, 6); register(s, 12, 4);
  },
  eczane(s) {
    s.b(0, 1, 1, s.W - 2, 0, 6, P.WHITE); for (let v = 1; v <= s.W - 2; v++) for (let r = 1; r <= 6; r += 2) s.b(0, 0, v, v, r, r, [P.LAMP_GREEN, P.WHITE, P.LAMP_BLUE][(v + r) % 3]);
    counter(s, 4, 5, 1, s.W - 2, P.WHITE, P.LAMP_GREEN, 1); s.b(5, 5, 4, 7, 2, 2, P.LAMP_BLUE);
    s.b(9, 9, 2, 2, 0, 5, P.LAMP_GREEN); s.b(9, 9, 1, 3, 3, 3, P.LAMP_GREEN);
  },
  mobilya(s) {
    s.b(1, 5, 1, 6, 0, 0, P.BRICK); s.b(1, 5, 1, 6, 1, 1, P.WHITE); s.b(1, 1, 1, 6, 2, 3, P.ROOF);
    s.b(6, 9, 7, 11, 0, 1, P.GOLD); s.b(6, 6, 7, 11, 2, 3, P.GOLD);
    s.b(11, 13, 2, 5, 0, 1, P.WOOD); s.b(11, 11, 2, 2, 0, 0, P.IRON);
    s.prop('chair_napkin', 12.5, 1.5, 0, {}); s.prop('chair_napkin', 12.5, 6, 0, {}); s.prop('cushion', 7.5, 9, 2, { color: 0xdc2626 });
  },
  doner(s) {
    kitchenBack(s); menu(s, 2, s.W - 3, P.BLACK);
    s.b(2, 3, s.W / 2 - 1, s.W / 2 - 1, 1, 7, P.IRON);
    for (let r = 2; r <= 6; r++) s.b(2, 3, Math.floor(s.W / 2) - 2, Math.floor(s.W / 2), r, r, r % 2 ? P.ROOF : P.BRICK);
    s.b(0, 0, Math.floor(s.W / 2) - 3, Math.floor(s.W / 2) + 1, 2, 5, P.LAMP_ORANGE);
    counter(s, 7, 8, 1, s.W - 2, P.WHITE, P.BRICK, 1); for (let v = 2; v < s.W - 2; v += 3) s.b(7, 7, v, v, 2, 2, [P.WHITE, P.GOLD, P.GRASS][v % 3]);
    s.prop('tray', 7.5, 4, 2, {}); s.prop('tray', 7.5, 8, 2, {});
  },
  lahmacun(s) {
    s.b(0, 4, 1, 5, 0, 3, P.CONCRETE); s.b(1, 3, 2, 4, 4, 5, P.CONCRETE); s.b(0, 0, 2, 4, 1, 2, P.LAMP_ORANGE);
    s.b(2, 2, 6, 6, 0, 5, P.WOOD);
    counter(s, 6, 7, 1, s.W - 2, P.WHITE, P.ROOF, 1); for (let v = 2; v < s.W - 2; v += 2) { s.b(6, 6, v, v, 2, 3, v % 4 ? P.BRICK : P.ROOF); s.b(6, 6, v, v, 4, 4, P.GRASS); }
    s.b(4, 4, s.W - 3, s.W - 3, 0, 1, P.GOLD); s.b(4, 4, s.W - 5, s.W - 5, 0, 1, P.WHITE); menu(s, 7, s.W - 2);
    s.prop('box', 3, s.W - 4, 0, {});
  },
  pizza(s) {
    s.b(0, 3, 1, 5, 0, 2, P.BRICK); s.b(1, 2, 2, 4, 3, 4, P.BRICK); s.b(0, 0, 2, 4, 1, 1, P.LAMP_ORANGE);
    counter(s, 6, 7, 1, s.W - 2, P.WHITE, P.BLACK, 1);
    for (let v = 2; v < s.W - 3; v += 3) { s.b(6, 7, v, v + 1, 2, 2, P.GOLD); s.b(6, 6, v, v, 2, 2, P.BRICK); s.b(7, 7, v + 1, v + 1, 2, 2, P.GRASS); }
    for (let v = 2; v <= 6; v += 2) s.prop('pizzabox', 3, v + 3, 0, { yaw: v * 0.3 });
    s.b(4, 4, s.W - 3, s.W - 3, 0, 2, P.WHITE); s.b(4, 4, s.W - 4, s.W - 4, 0, 1, P.WHITE); menu(s, 7, s.W - 2);
  },
  burger(s) {
    kitchenBack(s); s.b(2, 4, 1, 4, 3, 3, P.IRON); s.b(2, 4, 1, 4, 4, 4, P.LAMP_ORANGE);
    s.b(0, 0, 1, s.W - 2, 3, 7, P.BRICK); for (let v = 2; v < s.W - 2; v += 2) s.b(0, 0, v, v, 5, 5, P.GOLD); s.b(0, 0, 3, 6, 6, 6, P.GOLD); s.b(0, 0, 3, 4, 7, 7, P.GOLD);
    counter(s, 7, 8, 1, s.W - 2, P.WHITE, P.BRICK, 1);
    for (let v = 2; v < s.W - 3; v += 3) { s.b(7, 7, v, v, 2, 2, P.GOLD); s.b(7, 7, v, v, 3, 3, P.BRICK); s.b(7, 7, v, v, 4, 4, P.GRASS); s.b(7, 7, v, v, 5, 5, P.GOLD); }
    s.b(5, 6, s.W - 3, s.W - 2, 0, 2, P.WHITE); s.b(5, 5, s.W - 3, s.W - 2, 3, 3, P.LAMP_BLUE);
    s.prop('tray', 7.5, 4, 2, {}); s.prop('tray', 7.5, 7, 2, {}); s.prop('tray', 7.5, 10, 2, {});
  },
  kebap(s) {
    kitchenBack(s); menu(s, 2, s.W - 3);
    s.b(3, 4, 2, s.W - 3, 2, 2, P.IRON); s.b(3, 4, 2, s.W - 3, 1, 1, P.LAMP_ORANGE);
    for (let v = 3; v < s.W - 3; v += 2) s.b(3, 4, v, v, 3, 3, v % 4 ? P.BRICK : P.ROOF);
    counter(s, 7, 8, 1, s.W - 2, P.WHITE, P.WOOD, 1); for (let v = 2; v < s.W - 2; v += 3) s.b(7, 7, v, v, 2, 2, [P.WHITE, P.GRASS, P.BRICK][v % 3]);
  },
  tavuk(s) {
    kitchenBack(s); s.b(2, 3, 2, 5, 0, 1, P.IRON); s.b(2, 3, 2, 5, 2, 2, P.LAMP_ORANGE);
    s.b(0, 0, 1, s.W - 2, 3, 7, P.BRICK); for (let v = 2; v < s.W - 2; v += 2) s.b(0, 0, v, v, 5, 5, P.WHITE);
    counter(s, 7, 8, 1, s.W - 2, P.WHITE, P.BRICK, 1);
    for (let v = 2; v < s.W - 3; v += 3) { s.b(7, 7, v, v + 1, 2, 3, P.WHITE); s.b(7, 7, v, v + 1, 4, 4, P.BRICK); s.b(7, 7, v, v, 5, 5, P.GOLD); s.b(7, 7, v + 1, v + 1, 5, 5, P.ROOF); }
    s.prop('tray', 7.5, 5, 2, {});
  },
  dondurma(s) {
    s.b(3, 8, 1, s.W - 2, 0, 1, P.WHITE); s.b(3, 8, 1, s.W - 2, 2, 2, P.GLASS);
    for (let v = 2; v < s.W - 2; v += 2) for (let d = 4; d <= 7; d += 3) s.b(d, d, v, v, 1, 1, [P.LAMP_PINK, P.WHITE, P.ROOF, P.LAMP_GREEN, P.LAMP_PURPLE, P.GOLD][(v + d) % 6]);
    s.b(0, 0, 1, s.W - 2, 2, 6, P.LAMP_PINK); for (let v = 2; v < s.W - 2; v += 3) s.b(0, 0, v, v + 1, 4, 5, P.WHITE);
    counter(s, 10, 11, 1, s.W - 2, P.WHITE, P.LAMP_PINK, 1); for (let v = 2; v < s.W - 2; v += 2) { s.b(10, 10, v, v, 2, 2, P.GOLD); s.b(10, 10, v, v, 3, 3, [P.LAMP_PINK, P.WHITE, P.ROOF][v % 3]); }
  },
  kahve(s) {
    kitchenBack(s); s.b(1, 2, 2, 5, 3, 4, P.BLACK); s.b(1, 1, 3, 4, 4, 4, P.IRON); s.b(1, 1, 3, 3, 3, 3, P.LAMP_GREEN);
    s.b(0, 0, 1, s.W - 2, 5, 7, P.ROOF); for (let v = 2; v < s.W - 2; v += 3) s.b(0, 0, v, v + 1, 6, 6, P.GOLD);
    counter(s, 6, 7, 1, s.W - 2, P.WHITE, P.ROOF, 1);
    for (let v = 2; v < s.W - 2; v += 2) s.b(6, 6, v, v, 2, 2, [P.WHITE, P.BRICK, P.GOLD][v % 3]);
    [3, 6, 9].filter(v => v < s.W - 2).forEach(v => { s.b(9, 9, v, v, 0, 1, P.IRON); s.b(9, 9, v, v, 2, 2, P.ROOF); s.prop('chair_napkin', 10.5, v, 0, { color: 0x3f2a1d }); });
  },
  donut(s) {
    kitchenBack(s);
    s.b(0, 0, 1, s.W - 2, 3, 7, P.LAMP_PINK); for (let v = 2; v < s.W - 2; v += 3) { s.b(0, 0, v, v + 1, 4, 5, P.WHITE); s.b(0, 0, v + 1, v + 1, 4, 4, P.ROOF); }
    [1, 3].forEach(r => s.b(1, 2, 1, s.W - 2, r + 2, r + 2, P.WHITE));
    counter(s, 6, 7, 1, s.W - 2, P.GLASS, P.LAMP_PINK, 1); s.b(6, 6, 1, s.W - 2, 3, 3, P.GLASS);
    register(s, 7, 1);
  },
  baklava(s) {
    kitchenBack(s); menu(s, 2, s.W - 3, P.ROOF);
    counter(s, 6, 8, 1, s.W - 2, P.GLASS, P.ROOF, 1);
    s.b(6, 8, 1, s.W - 2, 2, 3, P.GLASS);
    for (let v = 2; v < s.W - 2; v += 2) { s.b(6, 7, v, v, 1, 1, P.GOLD); s.prop('sweet', 7, v, 2.2); }
    s.prop('cash_register', 7, s.W - 2.5, 2.2, { yaw: 0 });
    s.b(3, 3, 2, 3, 0, 3, P.IRON); s.b(3, 3, 2, 3, 4, 4, P.LAMP_ORANGE);
    s.b(3, 4, s.W - 4, s.W - 3, 0, 1, P.GOLD);
  },
  kumpir(s) {
    kitchenBack(s); menu(s, 2, s.W - 3, P.ROOF);
    for (let v = 2; v < s.W - 3; v += 3) s.b(6, 6, v, v + 1, 1, 2, P.GOLD);
    counter(s, 6, 7, 1, s.W - 2, P.WHITE, P.BRICK, 1);
    [P.BRICK, P.GOLD, P.GRASS, P.LAMP_ORANGE, P.WHITE, P.LAMP_PURPLE].forEach((c, i) => s.b(8, 8, 2 + i * 2, 2 + i * 2, 1, 1, c));
    s.prop('tray', 7.5, 6, 2, {});
  },
  sushi(s) {
    kitchenBack(s); s.b(0, 0, 1, s.W - 2, 3, 6, P.BLACK); for (let v = 2; v < s.W - 2; v += 3) s.b(0, 0, v, v, 4, 4, P.BRICK);
    s.b(6, 7, 1, s.W - 2, 0, 1, P.BLACK); s.b(6, 7, 1, s.W - 2, 2, 2, P.IRON);
    for (let v = 2; v < s.W - 2; v += 2) s.b(6, 6, v, v, 3, 3, [P.WHITE, P.LAMP_PINK, P.BRICK, P.GRASS][v % 4]);
    [3, 6, 9].forEach(v => s.b(9, 9, v, v, 0, 1, P.BLACK));
  },
  cigkofte(s) {
    kitchenBack(s); menu(s, 2, s.W - 3, P.GRASS);
    s.b(3, 5, 2, 5, 0, 1, P.IRON); s.b(3, 5, 2, 5, 2, 2, P.BRICK);
    counter(s, 7, 8, 1, s.W - 2, P.WHITE, P.GRASS, 1); for (let v = 2; v < s.W - 2; v += 3) { s.b(7, 7, v, v, 2, 2, P.WHITE); s.b(7, 7, v, v, 3, 3, P.GRASS); }
  }
};
