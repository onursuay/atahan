import * as THREE from 'three';
import { sound } from './audio.js';

// ── SÜPERMARKET MOBİLYA & EV DEKORASYON KATALOĞU ─────────────────────────────
export const FURNITURE_CATALOG = [
  {
    id: 'toolbox',
    name: 'Alet Çantası (Pro-Usta)',
    brand: 'PRO-USTA',
    category: 'Alet',
    price: 450,
    small: true,
    isToolbox: true,
    boxSize: [0.55, 0.42, 0.36],
    size: [0.48, 0.32, 0.28],
    icon: '🧰',
    desc: 'Tüm ev eşyalarını ve duvar TV\'lerini kurmak için şart! Araba bagajına sığar.'
  },
  {
    id: 'pillows',
    name: 'Dekoratif Yastık Seti',
    brand: 'NORDİK HOME',
    category: 'Tekstil',
    price: 220,
    small: true,
    boxSize: [0.62, 0.45, 0.48],
    size: [0.55, 0.25, 0.45],
    icon: '🛋️',
    desc: 'Yumuşak işlemeli 3\'lü salon yastığı. Bagaja sığar.'
  },
  {
    id: 'floor_lamp',
    name: 'Uzun Bacaklı Köşe Lambası',
    brand: 'LUMİNA',
    category: 'Aydınlatma',
    price: 680,
    small: true,
    boxSize: [0.46, 1.05, 0.46],
    size: [0.50, 1.85, 0.50],
    icon: '💡',
    desc: 'Yuvarlak abajurlu, sıcak sarı ışıklı modern ayaklı lamba.'
  },
  {
    id: 'chair_big',
    name: 'Büyük Salon Sandalyesi',
    brand: 'KRONOS MOBİLYA',
    category: 'Oturma',
    price: 540,
    small: true,
    boxSize: [0.76, 0.92, 0.72],
    size: [0.68, 1.02, 0.68],
    icon: '🪑',
    desc: 'Geniş oturumlu konforlu ahşap & kumaş sandalye.'
  },
  {
    id: 'table_sm',
    name: 'Küçük Orta Sehpa',
    brand: 'ATA-HOME',
    category: 'Masa',
    price: 750,
    small: true,
    boxSize: [0.85, 0.52, 0.65],
    size: [0.80, 0.48, 0.60],
    icon: '☕',
    desc: 'Koltuk önü kompakt tasarım kahve sehpası.'
  },
  {
    id: 'tv_std',
    name: 'Klasik 42" LED Televizyon',
    brand: 'LUMİX',
    category: 'Elektronik',
    price: 2800,
    small: false,
    wallMount: true,
    boxSize: [1.95, 1.24, 0.34],
    size: [1.85, 1.12, 0.12],
    icon: '📺',
    desc: 'Duvara sıfır monte edilir! Kurulum için Alet Çantası + Nakliye gerekir.'
  },
  {
    id: 'tv_ultra',
    name: 'QLED 98" Dev Sinema TV',
    brand: 'LUMİX PRO',
    category: 'Elektronik',
    price: 8900,
    small: false,
    wallMount: true,
    boxSize: [2.95, 1.78, 0.40],
    size: [2.80, 1.62, 0.14],
    icon: '🖥️',
    desc: 'Dev ekran 4K sinema televizyonu. Duvara sıfır asılır!'
  },
  {
    id: 'armchair',
    name: 'Tekli Lüks Berjer Koltuk',
    brand: 'KRONOS MOBİLYA',
    category: 'Oturma',
    price: 2400,
    small: false,
    boxSize: [1.05, 0.98, 1.00],
    size: [0.95, 0.92, 0.90],
    icon: '💺',
    desc: 'Kadife kaplı ergonomik dinlenme berjeri.'
  },
  {
    id: 'sofa_lux',
    name: 'Büyük Lüks L-Koltuk',
    brand: 'KRONOS MOBİLYA',
    category: 'Oturma',
    price: 5400,
    small: false,
    boxSize: [2.20, 1.05, 1.35],
    size: [2.25, 0.88, 1.15],
    icon: '🛋️',
    desc: 'Yastıklı, koyu antrasit & meşe ayaklı premium salon koltuğu.'
  },
  {
    id: 'table_md',
    name: 'Orta Boy Yemek Masası',
    brand: 'ATA-HOME',
    category: 'Masa',
    price: 3100,
    small: false,
    boxSize: [1.65, 0.85, 1.10],
    size: [1.55, 0.78, 0.98],
    icon: '🍽️',
    desc: '6 kişilik masif ceviz yemek masası.'
  },
  {
    id: 'table_xl',
    name: 'Ekstra Büyük Ziyafet Masası',
    brand: 'NORDİK LÜKS',
    category: 'Masa',
    price: 5200,
    small: false,
    boxSize: [2.45, 0.92, 1.25],
    size: [2.35, 0.80, 1.18],
    icon: '🏰',
    desc: 'Dev 10 kişilik toplantı ve yemek masası.'
  },
  {
    id: 'bookshelf',
    name: 'Geniş Ahşap Kitaplık',
    brand: 'ATA-HOME',
    category: 'Depolama',
    price: 2900,
    small: false,
    boxSize: [1.45, 1.95, 0.56],
    size: [1.35, 1.95, 0.44],
    icon: '📚',
    desc: '5 raflı, kitaplarla süslü yüksek meşe kitaplık.'
  },
  {
    id: 'wardrobe',
    name: 'Çift Kapaklı Gardırop',
    brand: 'NORDİK LÜKS',
    category: 'Depolama',
    price: 4800,
    small: false,
    boxSize: [1.75, 2.05, 0.78],
    size: [1.65, 2.05, 0.66],
    icon: '🚪',
    desc: 'Ayna şeritli, metal kulplu dev elbise dolabı.'
  },
  {
    id: 'bed_lux',
    name: 'Çift Kişilik Lüks Yatak',
    brand: 'NORDİK LÜKS',
    category: 'Yatak Odası',
    price: 6200,
    small: false,
    boxSize: [2.05, 1.05, 2.15],
    size: [1.95, 0.78, 2.12],
    icon: '🛏️',
    desc: 'Başlıklı, kabarık yorgan & çift yastıklı lüks yatak.'
  },
  {
    id: 'toilet_set',
    name: 'Seramik Klozet & Lavabo',
    brand: 'AQUA-LUX',
    category: 'Banyo',
    price: 2300,
    small: false,
    boxSize: [1.10, 1.05, 0.85],
    size: [0.95, 0.88, 0.72],
    icon: '🚽',
    desc: 'Parlak beyaz seramik klozet + modern aynalı lavabo.'
  },
  {
    id: 'xmas_tree',
    name: 'Işıklı Süslemeli Yılbaşı Ağacı',
    brand: 'FESTİVAL',
    category: 'Dekor',
    price: 4500,
    small: false,
    boxSize: [1.20, 2.10, 1.20],
    size: [1.15, 2.15, 1.15],
    icon: '🎄',
    desc: 'Altın yıldızlı, kırmızı-altın-mavi süs toplu dev yılbaşı ağacı!'
  }
];

const CATALOG_MAP = new Map(FURNITURE_CATALOG.map(c => [c.id, c]));

// ── KARTON KUTU YÜZEY DOKUSU (Siyah Ürün Resmi + Yazı Çizgileri + Marka Adı) ──
const _boxTexCache = new Map();
function _makeCardboardTexture(item) {
  if (_boxTexCache.has(item.id)) return _boxTexCache.get(item.id);
  if (typeof document === 'undefined') return null;

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  // Kraft karton zemin & bant şeridi
  ctx.fillStyle = '#c89d66';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#b5884f';
  ctx.fillRect(0, 0, 256, 20);
  ctx.fillRect(0, 236, 256, 20);
  ctx.fillStyle = 'rgba(245, 222, 179, 0.55)';
  ctx.fillRect(108, 0, 40, 22);

  // Dış siyah çerçeve
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 4;
  ctx.strokeRect(12, 26, 232, 204);

  // Marka Adı (Üst siyah bant)
  ctx.fillStyle = '#111827';
  ctx.fillRect(18, 32, 220, 28);
  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(item.brand, 128, 51);

  // Siyah Siluet Ürün Görseli (Merkez)
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 5;
  const cx = 128, cy = 122;
  if (item.id === 'tv_std' || item.id === 'tv_ultra') {
    ctx.strokeRect(cx - 56, cy - 32, 112, 62);
    ctx.fillRect(cx - 48, cy - 26, 96, 50);
    ctx.fillRect(cx - 10, cy + 30, 20, 12);
    ctx.fillRect(cx - 28, cy + 40, 56, 6);
  } else if (item.id === 'sofa_lux' || item.id === 'armchair') {
    const w = item.id === 'sofa_lux' ? 104 : 64;
    ctx.fillRect(cx - w / 2, cy - 20, w, 24);
    ctx.fillRect(cx - w / 2 - 8, cy - 6, 14, 34);
    ctx.fillRect(cx + w / 2 - 6, cy - 6, 14, 34);
    ctx.fillRect(cx - w / 2, cy + 4, w, 24);
  } else if (item.id === 'bed_lux') {
    ctx.fillRect(cx - 54, cy - 28, 14, 58);
    ctx.fillRect(cx - 40, cy - 6, 92, 30);
    ctx.fillRect(cx - 34, cy - 20, 26, 14);
    ctx.fillRect(cx + 42, cy + 20, 10, 16);
    ctx.fillRect(cx - 52, cy + 20, 10, 16);
  } else if (item.id === 'table_sm' || item.id === 'table_md' || item.id === 'table_xl') {
    const w = item.id === 'table_xl' ? 112 : (item.id === 'table_md' ? 88 : 66);
    ctx.fillRect(cx - w / 2, cy - 16, w, 12);
    ctx.fillRect(cx - w / 2 + 8, cy - 4, 10, 38);
    ctx.fillRect(cx + w / 2 - 18, cy - 4, 10, 38);
  } else if (item.id === 'chair_big') {
    ctx.fillRect(cx - 22, cy - 32, 10, 38);
    ctx.fillRect(cx - 22, cy + 2, 46, 10);
    ctx.fillRect(cx - 20, cy + 12, 8, 28);
    ctx.fillRect(cx + 14, cy + 12, 8, 28);
  } else if (item.id === 'wardrobe' || item.id === 'bookshelf') {
    ctx.strokeRect(cx - 34, cy - 42, 68, 84);
    if (item.id === 'wardrobe') {
      ctx.beginPath(); ctx.moveTo(cx, cy - 42); ctx.lineTo(cx, cy + 42); ctx.stroke();
      ctx.fillRect(cx - 8, cy - 4, 4, 12); ctx.fillRect(cx + 4, cy - 4, 4, 12);
    } else {
      for (let ry = -20; ry <= 22; ry += 20) ctx.fillRect(cx - 34, cy + ry, 68, 5);
    }
  } else if (item.id === 'floor_lamp') {
    ctx.beginPath();
    ctx.moveTo(cx - 22, cy - 16); ctx.lineTo(cx + 22, cy - 16);
    ctx.lineTo(cx + 14, cy - 42); ctx.lineTo(cx - 14, cy - 42);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(cx - 3, cy - 16, 6, 56);
    ctx.fillRect(cx - 22, cy + 36, 44, 7);
  } else if (item.id === 'xmas_tree') {
    for (let t = 0; t < 3; t++) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 44 + t * 18);
      ctx.lineTo(cx + 22 + t * 12, cy - 16 + t * 22);
      ctx.lineTo(cx - 22 - t * 12, cy - 16 + t * 22);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillRect(cx - 6, cy + 28, 12, 14);
  } else if (item.id === 'toolbox') {
    ctx.fillRect(cx - 38, cy - 14, 76, 44);
    ctx.strokeRect(cx - 18, cy - 28, 36, 14);
  } else if (item.id === 'toilet_set') {
    ctx.fillRect(cx - 28, cy - 34, 20, 38);
    ctx.fillRect(cx - 28, cy + 2, 54, 14);
    ctx.fillRect(cx - 14, cy + 16, 28, 22);
  } else {
    ctx.beginPath(); ctx.ellipse(cx, cy, 38, 22, 0, 0, Math.PI * 2); ctx.fill();
  }

  // Yazı varmış gibi siyah satır çizgileri + barkod
  ctx.fillStyle = '#111827';
  ctx.fillRect(22, 180, 118, 6);
  ctx.fillRect(22, 192, 92, 5);
  ctx.fillRect(22, 203, 134, 5);
  ctx.fillRect(22, 214, 76, 5);
  // Barkod sağ altta
  for (let bx = 176; bx < 234; bx += 6) {
    ctx.fillRect(bx, 182, bx % 12 === 0 ? 4 : 2, 34);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _boxTexCache.set(item.id, tex);
  return tex;
}

export function _makeCardboardBoxMesh(item) {
  const [bw, bh, bd] = item.boxSize || [0.9, 0.8, 0.7];
  const sideMat = new THREE.MeshLambertMaterial({ color: 0xc89d66 });
  const frontTex = _makeCardboardTexture(item);
  const labelMat = frontTex ? new THREE.MeshLambertMaterial({ map: frontTex }) : sideMat;
  const mats = [sideMat, sideMat, sideMat, sideMat, labelMat, labelMat];
  const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mats);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// ── KOLİSİZ GERÇEK 3D MOBİLYA ÜRETİCİSİ (EV DİZAYNI İÇİN) ──────────────────
export function _makeUnboxedFurnitureMesh(itemId, isGhost = false) {
  const g = new THREE.Group();
  const M = (col, em = 0x000000, emInt = 0) => isGhost
    ? new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55, wireframe: false })
    : new THREE.MeshStandardMaterial({ color: col, roughness: 0.55, emissive: em, emissiveIntensity: emInt });
  const add = (w, h, d, x, y, z, col, em = 0x000000, emInt = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M(col, em, emInt));
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };

  switch (itemId) {
    case 'toolbox':
      add(0.48, 0.24, 0.26, 0, 0.12, 0, 0xdc2626);
      add(0.49, 0.04, 0.27, 0, 0.24, 0, 0x1e293b);
      add(0.18, 0.06, 0.04, 0, 0.29, 0, 0x94a3b8);
      break;
    case 'pillows':
      add(0.32, 0.14, 0.32, -0.15, 0.07, 0, 0xf43f5e);
      add(0.30, 0.14, 0.30, 0.14, 0.07, 0.05, 0xfbbf24);
      add(0.28, 0.12, 0.28, 0.0, 0.18, -0.03, 0x38bdf8);
      break;
    case 'floor_lamp': {
      add(0.42, 0.05, 0.42, 0, 0.025, 0, 0x1e293b);
      add(0.06, 1.52, 0.06, 0, 0.80, 0, 0x92400e);
      const shade = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.28, 0.34, 14),
        M(0xfef3c7, 0xfde047, isGhost ? 0 : 0.75)
      );
      shade.position.set(0, 1.66, 0);
      g.add(shade);
      if (!isGhost) {
        const pt = new THREE.PointLight(0xfef08a, 1.2, 8);
        pt.position.set(0, 1.56, 0);
        g.add(pt);
      }
      break;
    }
    case 'chair_big':
      add(0.68, 0.10, 0.68, 0, 0.48, 0, 0xb45309);
      add(0.68, 0.62, 0.10, 0, 0.80, -0.29, 0x92400e);
      for (const lx of [-0.28, 0.28]) for (const lz of [-0.28, 0.28]) add(0.09, 0.46, 0.09, lx, 0.23, lz, 0x334155);
      break;
    case 'table_sm':
      add(0.82, 0.08, 0.62, 0, 0.44, 0, 0x92400e);
      for (const lx of [-0.34, 0.34]) for (const lz of [-0.24, 0.24]) add(0.08, 0.42, 0.08, lx, 0.21, lz, 0x1e293b);
      break;
    case 'tv_std':
    case 'tv_ultra': {
      const w = itemId === 'tv_ultra' ? 2.80 : 1.85;
      const h = itemId === 'tv_ultra' ? 1.62 : 1.12;
      add(w, h, 0.08, 0, 0, 0, 0x0f172a);
      add(w - 0.12, h - 0.12, 0.025, 0, 0, 0.045, 0x1d4ed8, 0x38bdf8, isGhost ? 0 : 0.45);
      add(0.40, 0.20, 0.05, 0, 0, -0.05, 0x475569); // Duvar askı aparatı
      break;
    }
    case 'armchair':
      add(0.92, 0.34, 0.88, 0, 0.22, 0, 0x0f766e);
      add(0.92, 0.56, 0.18, 0, 0.62, -0.35, 0x115e59);
      add(0.16, 0.44, 0.86, -0.40, 0.42, 0, 0x115e59);
      add(0.16, 0.44, 0.86, 0.40, 0.42, 0, 0x115e59);
      break;
    case 'sofa_lux':
      add(2.22, 0.34, 1.05, 0, 0.22, 0, 0x334155);
      add(2.22, 0.52, 0.20, 0, 0.62, -0.42, 0x1e293b);
      add(0.22, 0.44, 1.05, -1.00, 0.42, 0, 0x1e293b);
      add(0.22, 0.44, 1.05, 1.00, 0.42, 0, 0x1e293b);
      add(0.36, 0.22, 0.16, -0.60, 0.48, -0.22, 0xfbbf24);
      add(0.36, 0.22, 0.16, 0.60, 0.48, -0.22, 0x38bdf8);
      break;
    case 'table_md':
    case 'table_xl': {
      const w = itemId === 'table_xl' ? 2.32 : 1.54;
      const d = itemId === 'table_xl' ? 1.16 : 0.96;
      add(w, 0.09, d, 0, 0.76, 0, 0x78350f);
      for (const lx of [-w * 0.42, w * 0.42]) for (const lz of [-d * 0.40, d * 0.40]) add(0.11, 0.72, 0.11, lx, 0.36, lz, 0x451a03);
      break;
    }
    case 'bookshelf':
      add(1.34, 1.94, 0.42, 0, 0.97, 0, 0x78350f);
      for (let ry = 0.35; ry <= 1.7; ry += 0.42) {
        add(1.24, 0.05, 0.44, 0, ry, 0.01, 0x451a03);
        add(0.14, 0.24, 0.24, -0.42, ry + 0.14, 0.12, 0xef4444);
        add(0.14, 0.26, 0.24, -0.24, ry + 0.15, 0.12, 0x3b82f6);
        add(0.16, 0.22, 0.24, 0.12, ry + 0.13, 0.12, 0x22c55e);
        add(0.14, 0.24, 0.24, 0.38, ry + 0.14, 0.12, 0xfacc15);
      }
      break;
    case 'wardrobe':
      add(1.64, 2.04, 0.64, 0, 1.02, 0, 0xf8fafc);
      add(0.03, 1.98, 0.04, 0, 1.02, 0.32, 0x334155);
      add(0.06, 0.28, 0.05, -0.10, 1.02, 0.34, 0x94a3b8);
      add(0.06, 0.28, 0.05, 0.10, 1.02, 0.34, 0x94a3b8);
      add(0.46, 1.50, 0.03, 0.42, 1.08, 0.33, 0xbae6fd);
      break;
    case 'bed_lux':
      add(1.94, 0.34, 2.10, 0, 0.24, 0, 0x1e293b);
      add(1.86, 0.26, 1.96, 0, 0.50, 0.04, 0xf8fafc);
      add(1.88, 0.28, 1.25, 0, 0.53, 0.38, 0x475569);
      add(1.94, 0.86, 0.16, 0, 0.65, -0.98, 0x0f172a);
      add(0.68, 0.16, 0.42, -0.46, 0.68, -0.66, 0xe2e8f0);
      add(0.68, 0.16, 0.42, 0.46, 0.68, -0.66, 0xe2e8f0);
      break;
    case 'toilet_set':
      add(0.46, 0.38, 0.54, -0.22, 0.22, 0.06, 0xf8fafc);
      add(0.46, 0.46, 0.20, -0.22, 0.56, -0.20, 0xf8fafc);
      add(0.56, 0.18, 0.44, 0.36, 0.72, -0.08, 0xf8fafc);
      add(0.14, 0.72, 0.14, 0.36, 0.36, -0.08, 0xcbd5e1);
      break;
    case 'xmas_tree': {
      add(0.24, 0.42, 0.24, 0, 0.21, 0, 0x78350f);
      const cols = [0x15803d, 0x16a34a, 0x22c55e];
      for (let t = 0; t < 3; t++) {
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(0.66 - t * 0.15, 0.78 - t * 0.10, 10),
          M(cols[t])
        );
        cone.position.set(0, 0.72 + t * 0.48, 0);
        g.add(cone);
      }
      // Altın tepe yıldızı & renkli süs topları
      add(0.20, 0.20, 0.08, 0, 2.08, 0, 0xfacc15, 0xfef08a, isGhost ? 0 : 0.8);
      const orbCols = [0xef4444, 0xfacc15, 0x38bdf8, 0xf472b6];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const r = i < 4 ? 0.48 : 0.32;
        const y = i < 4 ? 0.72 : 1.24;
        add(0.11, 0.11, 0.11, Math.cos(a) * r, y, Math.sin(a) * r, orbCols[i % orbCols.length], orbCols[i % orbCols.length], isGhost ? 0 : 0.65);
      }
      break;
    }
    default:
      add(0.6, 0.6, 0.6, 0, 0.3, 0, 0x94a3b8);
      break;
  }
  return g;
}

// ── BÜYÜK NAKLİYECİ KAMYONU ─────────────────────────────────────────────────
function _makeMovingTruck() {
  const g = new THREE.Group();
  const M = (c) => new THREE.MeshLambertMaterial({ color: c });
  // Ön kabin (mavi-beyaz nakliye kabini)
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.4, 2.5), M(0x0284c7));
  cab.position.set(0, 1.55, 3.8);
  const ws = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 0.1), M(0xbae6fd));
  ws.position.set(0, 2.0, 5.06);
  // Kocaman arka yük kasası
  const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.9, 7.0), M(0xf8fafc));
  cargo.position.set(0, 1.9, -1.0);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.84, 0.45, 7.04), M(0xf59e0b));
  stripe.position.set(0, 2.05, -1.0);
  // Arka çift açılır kapı
  const doorL = new THREE.Group();
  doorL.position.set(-1.35, 1.85, -4.5);
  const leafL = new THREE.Mesh(new THREE.BoxGeometry(1.32, 2.6, 0.1), M(0xe2e8f0));
  leafL.position.set(0.66, 0, 0);
  doorL.add(leafL);
  const doorR = new THREE.Group();
  doorR.position.set(1.35, 1.85, -4.5);
  const leafR = new THREE.Mesh(new THREE.BoxGeometry(1.32, 2.6, 0.1), M(0xe2e8f0));
  leafR.position.set(-0.66, 0, 0);
  doorR.add(leafR);

  for (const wx of [-1.2, 1.2]) for (const wz of [-3.2, 0.4, 3.8]) {
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.34, 12), M(0x0f172a));
    wh.rotation.z = Math.PI / 2;
    wh.position.set(wx, 0.48, wz);
    g.add(wh);
  }
  g.add(cab, ws, cargo, stripe, doorL, doorR);
  g.userData.doorL = doorL;
  g.userData.doorR = doorR;
  return g;
}

// ── ANA MOBİLYA & EV DİZAYNI YÖNETİCİSİ ──────────────────────────────────────
export class FurnitureDesignManager {
  constructor(ctx) {
    this.ctx = ctx; // { scene, camera, voxelWorld, character, cars, props, realEstateManager, getMoney, spendMoney, notify, lockPointer }
    this.shelfBoxes = [];     // Süpermarkette raflardaki koliler
    this.cart = [];           // Sepete konan eşyalar [{ ...item }]
    this.pendingBoxes = [];   // Kasa sonrası el/araçla taşınan küçük koliler
    this.ownedItems = [];     // Evde kutusundan çıkmayı bekleyen koliler [{ uid, itemId, item }]
    this.placedItems = [];    // Ev içine yerleştirilmiş kolisiz 3D eşyalar [{ uid, itemId, item, x, y, z, rotY, wallMounted, mesh }]
    this.deliveredBoxMeshes = []; // Ev holünde duran karton koliler
    this.hasToolbox = false;
    this.truckJob = null;
    this.trunkBoxesMap = new WeakMap(); // car -> [itemId...]
    this.isDesigning = false;
    this._designHome = null;
    this._savedCam = null;
    this._activePlaceId = null;
    this._selectedPlacedUid = null;
    this._ghostMesh = null;
    this._mouseNdc = new THREE.Vector2(0, 0);
    this._raycaster = new THREE.Raycaster();
    this._uidSeq = 1;

    this._createDOM();
  }

  _createDOM() {
    if (typeof document === 'undefined') return;

    // 1. Sağ Üst Çapraz "Ev Dizaynı" Butonu & Sepet Rozeti
    if (!document.getElementById('ev-dizayn-hud-btn')) {
      const btn = document.createElement('button');
      btn.id = 'ev-dizayn-hud-btn';
      btn.type = 'button';
      btn.style.cssText = [
        'position:fixed', 'top:412px', 'right:12px', 'z-index:24',
        'padding:5px 10px', 'border-radius:10px',
        'background:rgba(15,23,42,0.9)', 'border:1.5px solid #f59e0b',
        'color:#fde68a', 'font:800 11.5px system-ui,sans-serif',
        'cursor:pointer', 'box-shadow:0 4px 16px rgba(0,0,0,0.5)',
        'pointer-events:auto'
      ].join(';');
      btn.textContent = '🏠 Ev Dizaynı';
      btn.onclick = (e) => {
        e.stopPropagation();
        if (this.isDesigning) this.exitDesignMode();
        else this.openDesignMode();
      };
      document.body.appendChild(btn);
      this._designHudBtn = btn;
    }

    if (!document.getElementById('cart-hud-badge')) {
      const cb = document.createElement('div');
      cb.id = 'cart-hud-badge';
      cb.style.cssText = [
        'position:fixed', 'top:446px', 'right:12px', 'z-index:24',
        'padding:5px 10px', 'border-radius:8px',
        'background:rgba(2,6,23,0.86)', 'border:1px solid #22c55e',
        'color:#bbf7d0', 'font:700 11px system-ui,sans-serif',
        'display:none', 'pointer-events:none'
      ].join(';');
      document.body.appendChild(cb);
      this._cartBadge = cb;
    }

    // 2. Süpermarket Kasa Ödeme & Nakliyeci Modalı
    if (!document.getElementById('market-checkout-ui')) {
      const co = document.createElement('div');
      co.id = 'market-checkout-ui';
      co.style.cssText = 'position:fixed;inset:0;z-index:100039;display:none;align-items:center;justify-content:center;background:rgba(2,6,23,0.78);backdrop-filter:blur(4px);';
      co.innerHTML = `
        <div style="width:min(620px,94vw);max-height:85vh;display:flex;flex-direction:column;background:#0f172a;border:2px solid #22c55e;border-radius:16px;overflow:hidden;color:#f8fafc;font-family:system-ui,sans-serif;">
          <div style="padding:12px 18px;background:#1e293b;border-bottom:1px solid #334155;display:flex;justify-content:space-between;align-items:center;">
            <div style="font-weight:900;font-size:16px;color:#4ade80;">🛒 SÜPERMARKET MOBİLYA KASASI & NAKLİYE</div>
            <button id="mco-close" type="button" style="background:#334155;color:#fff;border:none;border-radius:8px;padding:5px 10px;cursor:pointer;font-weight:700;">✖ Kapat [ESC]</button>
          </div>
          <div id="mco-body" style="padding:14px 18px;overflow-y:auto;flex:1;"></div>
        </div>
      `;
      document.body.appendChild(co);
      this._checkoutEl = co;
      co.querySelector('#mco-close').onclick = () => this.closeCheckout();
      co.addEventListener('click', (e) => { if (e.target === co) this.closeCheckout(); });
    }

    // 3. Ev Dizaynı Yan Panel + Sabit Döndür / Yerini Değiştir Kontrol Çubuğu
    if (!document.getElementById('home-design-panel')) {
      const dp = document.createElement('div');
      dp.id = 'home-design-panel';
      dp.style.cssText = [
        'position:fixed', 'top:64px', 'right:12px', 'bottom:16px', 'width:300px',
        'z-index:100034', 'display:none', 'flex-direction:column',
        'background:rgba(15,23,42,0.95)', 'border:2px solid #f59e0b', 'border-radius:14px',
        'color:#f8fafc', 'font-family:system-ui,sans-serif', 'overflow:hidden',
        'box-shadow:0 20px 50px rgba(0,0,0,0.85)'
      ].join(';');
      dp.innerHTML = `
        <div style="padding:10px 12px;background:#1e293b;border-bottom:1px solid #334155;display:flex;justify-content:space-between;align-items:center;">
          <div style="font-weight:900;font-size:13px;color:#fde047;">🏠 KUŞ BAKIŞI EV DİZAYNI</div>
          <button id="hdp-exit" type="button" style="background:#991b1b;color:#fff;border:none;border-radius:6px;padding:4px 8px;font-size:11px;font-weight:700;cursor:pointer;">Çık [ESC]</button>
        </div>
        <div id="hdp-toolbox-status" style="padding:8px 12px;font-size:11px;font-weight:800;"></div>
        <div id="hdp-placed-controls" style="display:none;margin:0 10px 8px;padding:8px;border-radius:10px;background:#1e293b;border:1.5px solid #38bdf8;"></div>
        <div id="hdp-list" style="flex:1;overflow-y:auto;padding:8px 10px;display:flex;flex-direction:column;gap:7px;"></div>
        <div style="padding:8px 12px;background:rgba(255,255,255,0.04);font-size:10px;color:#94a3b8;line-height:1.4;">
          • Sağdan eşya seç -> Sol tık ile daireye koy (TV'ler duvara yanaşır).<br>
          • Yerleşik eşyaya sol tıkla -> Sabit Döndür veya Yerini Değiştir!
        </div>
      `;
      document.body.appendChild(dp);
      this._designPanel = dp;
      dp.querySelector('#hdp-exit').onclick = () => this.exitDesignMode();
    }
  }

  _updateBadge() {
    if (!this._cartBadge) return;
    const totalCount = this.cart.length + this.pendingBoxes.length;
    if (totalCount === 0) {
      this._cartBadge.style.display = 'none';
      return;
    }
    this._cartBadge.style.display = 'block';
    const parts = [];
    if (this.cart.length) parts.push(`🛒 Sepet: ${this.cart.length}`);
    if (this.pendingBoxes.length) parts.push(`📦 El/Bagaj Kolisi: ${this.pendingBoxes.length}`);
    this._cartBadge.textContent = parts.join(' | ');
  }

  isModalOpen() {
    return (this._checkoutEl && this._checkoutEl.style.display === 'flex') || this.isDesigning;
  }

  closeCheckout() {
    if (this._checkoutEl) this._checkoutEl.style.display = 'none';
  }

  // Süpermarket rafındaki tüm karton kutuları & box_cart arabalarını oluşturur
  populateSupermarketShelves() {
    this.shelfBoxes = [];
    const vw = this.ctx.voxelWorld;
    if (!vw || !this.ctx.scene) return;

    // Grup container
    const group = new THREE.Group();
    const xMin = -57.5, xMax = -29.0;
    const floor1Y = 7.0; // BuildMegaSupermarket 1. Kat yüksekliği (fy=9 -> tam üst yüzey 7.0m)

    // 1. Üst Kat dev Mobilya & Dekorasyon Reyonu (güney/doğu sağlam döşeme üzerinde, merdiven boşluğunun dışında)
    FURNITURE_CATALOG.forEach((item, idx) => {
      const col = idx % 5;
      const row = Math.floor(idx / 5);
      const wx = xMin + 4.0 + col * 5.2;
      const wz = 78.5 + row * 4.4;
      const mesh = _makeCardboardBoxMesh(item);
      const bh = item.boxSize[1];
      mesh.position.set(wx, floor1Y + bh * 0.5, wz);
      group.add(mesh);
      this.shelfBoxes.push({ item, mesh, x: wx, y: floor1Y + bh * 0.5, z: wz });
    });

    // 2. Zemin Kat Kasa Önü Alet Çantası & Küçük Koli Teşhir Standı (kolay erişim için)
    const groundShowcase = ['toolbox', 'pillows', 'floor_lamp', 'chair_big', 'table_sm'];
    groundShowcase.forEach((id, idx) => {
      const item = CATALOG_MAP.get(id);
      if (!item) return;
      const wx = -37.0 + idx * 1.95;
      const wz = 71.0;
      const mesh = _makeCardboardBoxMesh(item);
      mesh.position.set(wx, 0.55 + item.boxSize[1] * 0.5, wz);
      group.add(mesh);
      this.shelfBoxes.push({ item, mesh, x: wx, y: 0.55 + item.boxSize[1] * 0.5, z: wz });
    });

    this.ctx.scene.add(group);
    vw.decor = vw.decor || [];
    vw.decor.push(group);
  }

  _getAimedBox(playerPos, cam) {
    if (!playerPos || !this.shelfBoxes.length) return null;
    let best = null, bestD = 3.6;
    const forward = new THREE.Vector3(0, 0, -1);
    if (cam) forward.applyQuaternion(cam.quaternion);
    for (const sb of this.shelfBoxes) {
      if (Math.abs(sb.y - (playerPos.y + 0.6)) > 2.6) continue;
      const dx = sb.x - playerPos.x, dz = sb.z - playerPos.z;
      const d = Math.hypot(dx, dz);
      if (d < bestD) {
        bestD = d;
        best = sb;
      }
    }
    return best;
  }

  _isNearSupermarketCheckout(playerPos) {
    if (!playerPos) return false;
    // buildMegaSupermarket checkoutX = -52.5, z = 64..84
    return Math.abs(playerPos.x - (-52.5)) < 4.5 && playerPos.z > 62 && playerPos.z < 86 && playerPos.y < 3.5;
  }

  _getNearestCarRear(playerPos) {
    const cars = this.ctx.cars?.cars || [];
    let best = null, bestD = 3.2;
    for (const c of cars) {
      if (!c?.mesh) continue;
      const backLen = Math.abs(c.mesh.userData.trunkBackX ?? -2.0);
      const bx = c.pos.x - Math.cos(c.heading) * (backLen + 0.6);
      const bz = c.pos.z + Math.sin(c.heading) * (backLen + 0.6);
      const d = Math.hypot(playerPos.x - bx, playerPos.z - bz);
      if (d < bestD && Math.abs(playerPos.y - c.pos.y) < 2.2) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }

  _getNearestSupermarketCart(playerPos) {
    const props = this.ctx.props?.props || [];
    let best = null, bestD = 2.6;
    for (const p of props) {
      if (p.broken || !p.k) continue;
      if (p.kind !== 'box_cart' && p.kind !== 'shopping_cart') continue;
      const d = Math.hypot(playerPos.x - p.pos.x, playerPos.z - p.pos.z);
      if (d < bestD && Math.abs(playerPos.y - p.pos.y) < 1.8) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  getPrompt(playerPos, cam) {
    if (!playerPos || this.isDesigning) return '';
    const box = this._getAimedBox(playerPos, cam);
    if (box) {
      return `[Sağ Tık / E] Sepete Ekle: ${box.item.icon} ${box.item.name} (${box.item.price} BR)`;
    }
    if (this._isNearSupermarketCheckout(playerPos)) {
      return `[E] Süpermarket Mobilya Kasası (${this.cart.length} ürün)`;
    }
    const rearCar = this._getNearestCarRear(playerPos);
    if (rearCar) {
      const inTrunk = this.trunkBoxesMap.get(rearCar)?.length || 0;
      return `[R] Bagajı ${rearCar.mesh.userData.trunkOpen ? 'Kapat' : 'Aç'} (Bagajda: ${inTrunk} koli | Elde: ${this.pendingBoxes.length})`;
    }
    const cartProp = this._getNearestSupermarketCart(playerPos);
    if (cartProp) {
      return `[Sağ Tık Basılı Tut] ${cartProp.kind === 'box_cart' ? 'Koli Arabasını' : 'Market Arabasını'} İleri Sür`;
    }
    return '';
  }

  tryRightClickPickup(playerPos, cam) {
    const box = this._getAimedBox(playerPos, cam);
    if (!box) return false;
    this.cart.push({ ...box.item });
    this._updateBadge();
    sound.playPickup && sound.playPickup();
    this.ctx.notify?.(`🛒 Sepete eklendi: ${box.item.name} (${this.cart.length} ürün)`);
    return true;
  }

  pushNearestCartForward(playerPos, yaw, dt) {
    const cartProp = this._getNearestSupermarketCart(playerPos);
    if (!cartProp) return false;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    cartProp.sleep = false;
    cartProp.pitch = 0; cartProp.roll = 0;
    cartProp.restPitch = 0; cartProp.restRoll = 0;
    cartProp.vel.set(fx * 3.8, cartProp.vel.y, fz * 3.8);
    cartProp.pos.x = playerPos.x + fx * 1.35;
    cartProp.pos.z = playerPos.z + fz * 1.35;
    cartProp.yaw = Math.atan2(fx, fz);
    return true;
  }

  tryInteract(playerPos, cam) {
    if (this.isDesigning) return false;
    const box = this._getAimedBox(playerPos, cam);
    if (box) return this.tryRightClickPickup(playerPos, cam);
    if (this._isNearSupermarketCheckout(playerPos)) {
      this._openCheckout();
      return true;
    }
    return false;
  }

  tryToggleTrunk(playerPos) {
    const car = this._getNearestCarRear(playerPos);
    if (!car) return false;
    const ud = car.mesh.userData;
    ud.trunkOpen = !ud.trunkOpen;
    sound.playDoorOpen && sound.playDoorOpen();

    const list = this.trunkBoxesMap.get(car) || [];
    if (ud.trunkOpen) {
      // Eğer oyuncunun elinde küçük koli varsa bagaja yükle; yoksa evdeyse bagajdakileri indir!
      if (this.pendingBoxes.length > 0) {
        const idxSmall = this.pendingBoxes.findIndex(b => b.small);
        if (idxSmall !== -1) {
          const item = this.pendingBoxes.splice(idxSmall, 1)[0];
          list.push(item);
          this.trunkBoxesMap.set(car, list);
          this._renderCarTrunkContents(car, list);
          this._updateBadge();
          this.ctx.notify?.(`🚗 "${item.name}" bagaja yüklendi!`);
        } else {
          this.ctx.notify?.('❌ Üzgünüz, büyük mobilya kolileri bagaja sığmıyor! Kasadan Nakliyeci çağır.');
        }
      } else if (list.length > 0) {
        const home = this.ctx.realEstateManager?.getOwnedHome?.();
        const atHome = home && Math.hypot(car.pos.x - home.spawnEntry.x, car.pos.z - home.spawnEntry.z) < 60;
        if (atHome) {
          while (list.length) {
            const it = list.pop();
            this._deliverSingleItemToHome(home, it);
          }
          this.trunkBoxesMap.set(car, list);
          this._renderCarTrunkContents(car, list);
          this.ctx.notify?.(`📦 Bagajdaki koliler evine (${home.title}) taşındı!`);
        } else {
          this.ctx.notify?.(`🚗 Bagaj açıldı (İçinde ${list.length} küçük koli var). Evine sür ve orada boşalt!`);
        }
      } else {
        this.ctx.notify?.('🚗 Arka bagaj açıldı.');
      }
    }
    return true;
  }

  _renderCarTrunkContents(car, list) {
    const grp = car.mesh.userData.trunkItemsGroup;
    if (!grp) return;
    while (grp.children.length) grp.remove(grp.children[0]);
    list.forEach((it, idx) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.22, 0.28),
        new THREE.MeshLambertMaterial({ color: it.isToolbox ? 0xdc2626 : 0xc89d66 })
      );
      m.position.set(0, 0.12 + Math.floor(idx / 2) * 0.22, (idx % 2 === 0 ? -0.18 : 0.18));
      grp.add(m);
    });
  }

  _deliverSingleItemToHome(home, item) {
    if (item.isToolbox) this.hasToolbox = true;
    const uid = this._uidSeq++;
    this.ownedItems.push({ uid, itemId: item.id, name: item.name, icon: item.icon, placed: false, item });
    if (home && this.ctx.scene) {
      const idx = this.deliveredBoxMeshes.length;
      const boxMesh = _makeCardboardBoxMesh(item);
      const bx = home.spawnEntry.x + ((idx % 3) - 1) * 0.9;
      const bz = home.spawnEntry.z + Math.floor(idx / 3) * 0.85;
      boxMesh.position.set(bx, home.bounds.minY + item.boxSize[1] * 0.5, bz);
      this.ctx.scene.add(boxMesh);
      this.deliveredBoxMeshes.push({ uid, mesh: boxMesh });
    }
  }

  _openCheckout() {
    if (!this._checkoutEl) return;
    if (typeof document !== 'undefined' && document.pointerLockElement) {
      try { document.exitPointerLock(); } catch (_) {}
    }
    this._checkoutEl.style.display = 'flex';
    const body = this._checkoutEl.querySelector('#mco-body');
    if (!body) return;

    if (!this.cart.length) {
      body.innerHTML = `<div style="padding:18px;text-align:center;color:#94a3b8;">Sepetiniz boş! Üst kattaki Mobilya Reyonundan veya zemin Alet Standından kolilere <b>[Sağ Tık / E]</b> basarak sepete ekleyin.</div>`;
      return;
    }

    const total = this.cart.reduce((s, i) => s + i.price, 0);
    const hasBig = this.cart.some(i => !i.small);
    const TRUCK_FEE = 950;
    const home = this.ctx.realEstateManager?.getOwnedHome?.();

    body.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:12px;">
        ${this.cart.map((it, idx) => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 10px;border-radius:8px;background:rgba(255,255,255,0.05);font-size:12px;">
            <span>${it.icon} <b>${it.name}</b> <span style="font-size:10px;color:${it.small ? '#4ade80' : '#fb923c'};">(${it.small ? 'Bagaja Sığar' : 'Büyük Koli - Nakliye'})</span></span>
            <span style="display:flex;gap:8px;align-items:center;">
              <b style="color:#fde047;">${it.price} BR</b>
              <button type="button" data-rm="${idx}" style="background:#7f1d1d;color:#fff;border:none;border-radius:5px;padding:2px 6px;cursor:pointer;font-size:11px;">Sil</button>
            </span>
          </div>
        `).join('')}
      </div>
      <div style="padding:10px;border-radius:10px;background:#1e293b;margin-bottom:12px;font-size:13px;">
        <div>Ürünler Toplamı: <b style="color:#fde047;">${total.toLocaleString('tr-TR')} BR</b></div>
        <div style="font-size:11px;color:#94a3b8;margin-top:4px;">Bakiye: ${this.ctx.getMoney ? this.ctx.getMoney().toLocaleString('tr-TR') : 0} BR</div>
        ${!home ? `<div style="margin-top:6px;color:#fca5a5;font-size:11px;">⚠️ Nakliyeci kamyonu göndermek için önce Tapu Dairesinden bir ev satın almalısın.</div>` : ''}
      </div>
      <div id="mco-err" style="display:none;color:#fca5a5;font-size:12px;font-weight:800;margin-bottom:8px;text-align:center;"></div>
      <div style="display:flex;gap:8px;">
        <button id="mco-self" type="button" style="flex:1;padding:10px;border:none;border-radius:10px;background:${hasBig ? '#475569' : '#0284c7'};color:#fff;font-weight:800;cursor:pointer;font-size:12px;">
          🚗 Küçükleri Bagaja Al (${total.toLocaleString('tr-TR')} BR)
        </button>
        <button id="mco-truck" type="button" style="flex:1;padding:10px;border:none;border-radius:10px;background:#16a34a;color:#fff;font-weight:900;cursor:pointer;font-size:12px;">
          🚚 Nakliyeci Kamyonu (+${TRUCK_FEE} BR)
        </button>
      </div>
    `;

    body.querySelectorAll('[data-rm]').forEach(btn => {
      btn.onclick = () => {
        this.cart.splice(Number(btn.dataset.rm), 1);
        this._updateBadge();
        this._openCheckout();
      };
    });

    const err = body.querySelector('#mco-err');
    body.querySelector('#mco-self').onclick = () => {
      if (hasBig) {
        err.textContent = '❌ Sepette büyük mobilyalar var! Araba bagajına sığmaz — 🚚 Nakliyeci Kamyonu seçin.';
        err.style.display = 'block';
        return;
      }
      if (!this.ctx.spendMoney || !this.ctx.spendMoney(total)) {
        err.textContent = `❌ Yetersiz Börü! (${total} BR gerekli)`;
        err.style.display = 'block';
        return;
      }
      sound.playMoneySpend && sound.playMoneySpend();
      while (this.cart.length) this.pendingBoxes.push(this.cart.shift());
      this._updateBadge();
      this.closeCheckout();
      this.ctx.notify?.('🚗 Ödeme tamam! Aracının arkasına gidip [R] ile bagaja yükleyebilirsin.');
    };

    body.querySelector('#mco-truck').onclick = () => {
      if (!home) {
        err.textContent = '❌ Teslimat adresi yok! Önce Tapu Dairesinden ev satın al.';
        err.style.display = 'block';
        return;
      }
      const grand = total + TRUCK_FEE;
      if (!this.ctx.spendMoney || !this.ctx.spendMoney(grand)) {
        err.textContent = `❌ Yetersiz Börü! (${grand} BR gerekli)`;
        err.style.display = 'block';
        return;
      }
      sound.playMoneySpend && sound.playMoneySpend();
      const items = this.cart.splice(0);
      this._updateBadge();
      this.closeCheckout();
      this._dispatchMovingTruck(home, items);
    };
  }

  _dispatchMovingTruck(home, items) {
    const parkSpot = this.ctx.voxelWorld?.siteManager?.parkingSpots?.[1]
      || { x: home.spawnEntry.x - 14, y: 0.5, z: home.spawnEntry.z - 14 };
    const truck = _makeMovingTruck();
    const startPos = new THREE.Vector3(parkSpot.x - 28, 0.5, parkSpot.z - 28);
    const destPos = new THREE.Vector3(parkSpot.x, 0.5, parkSpot.z);
    truck.position.copy(startPos);
    this.ctx.scene?.add(truck);
    this.truckJob = { truck, home, items, startPos, destPos, stage: 'drive', t: 0 };
    this.ctx.notify?.('🚚 Kocaman Nakliyeci Kamyonu yola çıktı! Eşyaların evine taşınıyor...');
  }

  // ── KUŞ BAKIŞI EV DİZAYNI & ALET ÇANTASI KONTROLÜ ────────────────────────
  openDesignMode() {
    const home = this.ctx.realEstateManager?.getOwnedHome?.();
    if (!home) {
      this.ctx.notify?.('🏠 Önce 📜 Tapu Dairesinden bir ev veya site dairesi satın almalısın!');
      return false;
    }
    this.isDesigning = true;
    this._designHome = home;
    this._activePlaceId = null;
    this._selectedPlacedUid = null;
    const cam = this.ctx.camera;
    if (cam) {
      this._savedCam = { near: cam.near, up: cam.up.clone() };
    }
    if (typeof document !== 'undefined' && document.pointerLockElement) {
      try { document.exitPointerLock(); } catch (_) {}
    }
    if (this._designPanel) this._designPanel.style.display = 'flex';
    this._renderDesignPanel();
    return true;
  }

  exitDesignMode() {
    this.isDesigning = false;
    if (this._ghostMesh && this.ctx.scene) {
      this.ctx.scene.remove(this._ghostMesh);
      this._ghostMesh = null;
    }
    this._activePlaceId = null;
    this._selectedPlacedUid = null;
    if (this.ctx.camera && this._savedCam) {
      this.ctx.camera.near = this._savedCam.near;
      this.ctx.camera.up.copy(this._savedCam.up);
      this.ctx.camera.updateProjectionMatrix();
      this._savedCam = null;
    }
    if (this._designPanel) this._designPanel.style.display = 'none';
  }

  applyTopDownCamera(camera) {
    if (!this.isDesigning || !this._designHome || !camera) return;
    const b = this._designHome.bounds;
    const cx = (b.minX + b.maxX) * 0.5;
    const cz = (b.minZ + b.maxZ) * 0.5;
    // Üst kat döşemelerini ve tavanı near-plane ile temiz keserek net kuş bakışı plan sunar!
    camera.up.set(0, 0, -1);
    camera.position.set(cx, b.maxY + 14.0, cz);
    camera.lookAt(cx, b.minY, cz);
    const wantNear = Math.max(0.2, 14.42);
    if (Math.abs(camera.near - wantNear) > 0.05) {
      camera.near = wantNear;
      camera.updateProjectionMatrix();
    }
  }

  _renderDesignPanel() {
    if (!this._designPanel) return;
    const tb = this._designPanel.querySelector('#hdp-toolbox-status');
    const pc = this._designPanel.querySelector('#hdp-placed-controls');
    const list = this._designPanel.querySelector('#hdp-list');

    if (tb) {
      if (this.hasToolbox) {
        tb.style.background = 'rgba(22,163,74,0.22)';
        tb.style.color = '#86efac';
        tb.textContent = '✅ Alet Çantası Hazır — Eşyaları yerleştirip duvara TV asabilirsin!';
      } else {
        tb.style.background = 'rgba(185,28,28,0.32)';
        tb.style.color = '#fecaca';
        tb.textContent = '⚠️ Üzgünüz, alet çantanız yok! (Kutudan çıkarmak için önce 🧰 Alet Çantası al)';
      }
    }

    if (pc) {
      const sel = this.placedItems.find(p => p.uid === this._selectedPlacedUid);
      if (!sel) {
        pc.style.display = 'none';
      } else {
        pc.style.display = 'block';
        pc.innerHTML = `
          <div style="font-size:12px;font-weight:800;color:#38bdf8;margin-bottom:6px;">Seçili: ${sel.item.icon} ${sel.item.name}</div>
          <div style="display:flex;gap:6px;">
            <button id="hdp-rot-l" type="button" style="flex:1;padding:6px;border:none;border-radius:6px;background:#334155;color:#fff;font-weight:700;cursor:pointer;font-size:11px;">⟲ Sabit Sola</button>
            <button id="hdp-rot-r" type="button" style="flex:1;padding:6px;border:none;border-radius:6px;background:#334155;color:#fff;font-weight:700;cursor:pointer;font-size:11px;">⟳ Sabit Sağa</button>
            <button id="hdp-move" type="button" style="flex:1;padding:6px;border:none;border-radius:6px;background:#0284c7;color:#fff;font-weight:800;cursor:pointer;font-size:11px;">✥ Yerini Değiştir</button>
          </div>
        `;
        pc.querySelector('#hdp-rot-l').onclick = () => {
          sel.rotY += Math.PI / 4;
          sel.mesh.rotation.y = sel.rotY;
        };
        pc.querySelector('#hdp-rot-r').onclick = () => {
          sel.rotY -= Math.PI / 4;
          sel.mesh.rotation.y = sel.rotY;
        };
        pc.querySelector('#hdp-move').onclick = () => {
          this.ctx.scene?.remove(sel.mesh);
          this.placedItems = this.placedItems.filter(p => p.uid !== sel.uid);
          const entry = this.ownedItems.find(o => o.uid === sel.uid);
          if (entry) entry.placed = false;
          else this.ownedItems.push({ uid: sel.uid, itemId: sel.itemId, name: sel.item.name, icon: sel.item.icon, placed: false, item: sel.item });
          this._selectedPlacedUid = null;
          this._selectItemForPlacement(sel.uid);
        };
      }
    }

    if (list) {
      const pending = this.ownedItems.filter(o => !o.placed);
      if (!pending.length) {
        list.innerHTML = `<div style="padding:14px;text-align:center;color:#94a3b8;font-size:12px;">Koliden çıkarılacak bekleyen eşyan yok.<br><br>Süpermarketten mobilya alıp bagaj ya da nakliye ile evine getir!</div>`;
        return;
      }
      list.innerHTML = '';
      for (const entry of pending) {
        const isSel = entry.uid === this._activePlaceId;
        const card = document.createElement('button');
        card.type = 'button';
        card.style.cssText = `text-align:left;padding:8px 10px;border-radius:10px;border:1.5px solid ${isSel ? '#38bdf8' : '#334155'};background:${isSel ? 'rgba(56,189,248,0.18)' : '#1e293b'};color:#f8fafc;cursor:pointer;display:flex;align-items:center;gap:8px;`;
        card.innerHTML = `
          <span style="font-size:22px;">${entry.item.icon}</span>
          <div style="flex:1;">
            <div style="font-weight:800;font-size:12px;">${entry.item.name}</div>
            <div style="font-size:10px;color:#94a3b8;">${entry.item.wallMount ? 'Duvara Montaj' : 'Zemine Yerleştir'} • Kolisiz 3D</div>
          </div>
        `;
        card.onclick = () => this._selectItemForPlacement(entry.uid);
        list.appendChild(card);
      }
    }
  }

  _selectItemForPlacement(uid) {
    const entry = this.ownedItems.find(o => o.uid === uid);
    if (!entry) return;
    // Alet Çantası dışındaki her eşya için Alet Çantası ZORUNLUDUR!
    if (!this.hasToolbox && !entry.item.isToolbox) {
      this.ctx.notify?.('🧰 Üzgünüz, alet çantanız yok! Kutudan çıkarıp kurmak için önce Alet Çantası alın.');
      sound.playBlockHit && sound.playBlockHit();
      return;
    }
    this._activePlaceId = uid;
    this._selectedPlacedUid = null;
    if (this._ghostMesh && this.ctx.scene) this.ctx.scene.remove(this._ghostMesh);
    this._ghostMesh = _makeUnboxedFurnitureMesh(entry.itemId, true);
    this.ctx.scene?.add(this._ghostMesh);
    this._renderDesignPanel();
  }

  // Kuş bakışı yüzeyde duvar kenarına otomatik yapışma (TV vb.)
  _computePlacementTransform(item, wx, wz) {
    const b = this._designHome.bounds;
    let x = THREE.MathUtils.clamp(wx, b.minX + 0.45, b.maxX - 0.45);
    let z = THREE.MathUtils.clamp(wz, b.minZ + 0.45, b.maxZ - 0.45);
    let y = b.minY + 0.04;
    let rotY = 0;

    if (item.wallMount) {
      const dists = [
        { d: Math.abs(x - b.minX), nx: b.minX + 0.14, nz: z, ry: Math.PI / 2 },
        { d: Math.abs(b.maxX - x), nx: b.maxX - 0.14, nz: z, ry: -Math.PI / 2 },
        { d: Math.abs(z - b.minZ), nx: x, nz: b.minZ + 0.14, ry: 0 },
        { d: Math.abs(b.maxZ - z), nx: x, nz: b.maxZ - 0.14, ry: Math.PI }
      ].sort((a, c) => a.d - c.d);
      if (dists[0].d < 1.35) {
        x = dists[0].nx;
        z = dists[0].nz;
        rotY = dists[0].ry;
      }
      y = b.minY + 1.45;
    }
    return { x, y, z, rotY };
  }

  onMouseMove(clientX, clientY) {
    if (!this.isDesigning || !this._designHome || !this.ctx.camera) return;
    if (typeof window === 'undefined') return;
    this._mouseNdc.x = (clientX / window.innerWidth) * 2 - 1;
    this._mouseNdc.y = -(clientY / window.innerHeight) * 2 + 1;
    if (!this._ghostMesh || !this._activePlaceId) return;

    const entry = this.ownedItems.find(o => o.uid === this._activePlaceId);
    if (!entry) return;
    this._raycaster.setFromCamera(this._mouseNdc, this.ctx.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this._designHome.bounds.minY);
    const hit = new THREE.Vector3();
    if (this._raycaster.ray.intersectPlane(plane, hit)) {
      const tr = this._computePlacementTransform(entry.item, hit.x, hit.z);
      this._ghostMesh.position.set(tr.x, tr.y, tr.z);
      this._ghostMesh.rotation.y = tr.rotY;
    }
  }

  onMouseDown(clientX, clientY) {
    if (!this.isDesigning || !this._designHome || !this.ctx.camera) return false;
    this.onMouseMove(clientX, clientY);
    this._raycaster.setFromCamera(this._mouseNdc, this.ctx.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this._designHome.bounds.minY);
    const hit = new THREE.Vector3();
    if (!this._raycaster.ray.intersectPlane(plane, hit)) return true;

    // 1. Yeni eşya yerleştirme modu
    if (this._activePlaceId) {
      const idx = this.ownedItems.findIndex(o => o.uid === this._activePlaceId);
      if (idx === -1) return true;
      const entry = this.ownedItems[idx];
      if (!this.hasToolbox && !entry.item.isToolbox) {
        this.ctx.notify?.('🧰 Üzgünüz, alet çantanız yok!');
        return true;
      }
      const tr = this._computePlacementTransform(entry.item, hit.x, hit.z);
      const mesh = _makeUnboxedFurnitureMesh(entry.itemId, false);
      mesh.position.set(tr.x, tr.y, tr.z);
      mesh.rotation.y = tr.rotY;
      this.ctx.scene?.add(mesh);

      this.placedItems.push({ uid: entry.uid, itemId: entry.itemId, item: entry.item, ...tr, mesh });
      entry.placed = true;

      // Ev holündeki ilgili karton koliyi temizle
      const bi = this.deliveredBoxMeshes.findIndex(b => b.uid === entry.uid);
      if (bi !== -1) {
        this.ctx.scene?.remove(this.deliveredBoxMeshes[bi].mesh);
        this.deliveredBoxMeshes.splice(bi, 1);
      }
      if (this._ghostMesh && this.ctx.scene) {
        this.ctx.scene.remove(this._ghostMesh);
        this._ghostMesh = null;
      }
      this._activePlaceId = null;
      this._selectedPlacedUid = entry.uid;
      sound.playPickup && sound.playPickup();
      this.ctx.realEstateManager?.unlockAchievement?.('interior_designer');
      this._renderDesignPanel();
      return true;
    }

    // 2. Zaten yerleştirilmiş eşyaya tıklayıp Sabit Döndür / Yerini Değiştir açma
    let best = null, bestD = 1.4;
    for (const pl of this.placedItems) {
      const d = Math.hypot(pl.x - hit.x, pl.z - hit.z);
      if (d < bestD) { bestD = d; best = pl; }
    }
    this._selectedPlacedUid = best ? best.uid : null;
    this._renderDesignPanel();
    return true;
  }

  _hasFloorSupport(x, feetY, z, hw = 0.25) {
    const vw = this.ctx.voxelWorld;
    if (!vw) return true;
    const t = vw.terrain;
    if (t) {
      const gy = t.heightAt(x, z);
      if (Number.isFinite(gy) && feetY <= gy + 0.14) return true;
    }
    const S = 0.5;
    const ix0 = Math.floor((x - hw) / S + 0.5), ix1 = Math.floor((x + hw) / S + 0.5);
    const iz0 = Math.floor((z - hw) / S + 0.5), iz1 = Math.floor((z + hw) / S + 0.5);
    const iy0 = Math.floor((feetY - 0.16) / S), iy1 = Math.floor((feetY + 0.04) / S);
    for (let ix = ix0; ix <= ix1; ix++) for (let iy = iy0; iy <= iy1; iy++) for (let iz = iz0; iz <= iz1; iz++) {
      const v = vw.voxels.get(`${ix},${iy},${iz}`);
      if (v && v.active) return true;
    }
    return false;
  }

  wakeInSphere(x, y, z, r = 2.0) {
    const hr = r + 2.4;
    const hr2 = hr * hr;
    const wakeList = (arr, isCenter) => {
      if (!arr) return;
      for (const it of arr) {
        if (!it || !it.mesh) continue;
        const ix = it.mesh.position.x, iy = it.mesh.position.y, iz = it.mesh.position.z;
        const dx = ix - x, dz = iz - z;
        if (dx * dx + dz * dz <= hr2 && iy >= y - 1.6) {
          const halfY = isCenter ? (it.item?.boxSize?.[1] || 0.5) * 0.5 : 0.04;
          if (!this._hasFloorSupport(ix, iy - halfY, iz, 0.28)) {
            it.falling = true;
            it.vy = Math.min(it.vy || 0, -0.4);
          }
        }
      }
    };
    wakeList(this.shelfBoxes, true);
    wakeList(this.deliveredBoxMeshes, true);
    wakeList(this.placedItems, false);
  }

  _stepGravityItems(dt) {
    const vw = this.ctx.voxelWorld;
    if (!vw) return;
    const stepList = (arr, isCenter) => {
      if (!arr || !arr.length) return;
      const n = arr.length;
      for (let k = 0; k < Math.min(10, n); k++) {
        this._fRR = ((this._fRR || 0) + 1) % n;
        const it = arr[this._fRR];
        if (!it || !it.mesh || it.falling || it.item?.wallMount) continue;
        const halfY = isCenter ? (it.item?.boxSize?.[1] || 0.5) * 0.5 : 0.04;
        if (!this._hasFloorSupport(it.mesh.position.x, it.mesh.position.y - halfY, it.mesh.position.z, 0.25)) {
          it.falling = true;
          it.vy = -0.35;
        }
      }
      for (const it of arr) {
        if (!it || !it.falling || !it.mesh) continue;
        it.vy = (it.vy || 0) - 20 * dt;
        const halfY = isCenter ? (it.item?.boxSize?.[1] || 0.5) * 0.5 : 0.04;
        const nextY = it.mesh.position.y + it.vy * dt;
        const feetY = nextY - halfY;
        const gy = vw.terrain ? vw.terrain.heightAt(it.mesh.position.x, it.mesh.position.z) : 0.5;
        const floorY = Number.isFinite(gy) ? gy : 0.0;
        if (feetY <= floorY || this._hasFloorSupport(it.mesh.position.x, feetY, it.mesh.position.z, 0.25)) {
          it.mesh.position.y = Math.max(floorY + halfY, it.mesh.position.y);
          it.y = it.mesh.position.y;
          it.vy = 0;
          it.falling = false;
        } else {
          it.mesh.position.y = nextY;
          it.y = nextY;
        }
      }
    };
    stepList(this.shelfBoxes, true);
    stepList(this.deliveredBoxMeshes, true);
    stepList(this.placedItems, false);
  }

  update(dt) {
    this._stepGravityItems(Math.min(dt, 0.05));
    // Araba bagaj kapaklarını yumuşak menteşe animasyonuyla aç/kapa
    const cars = this.ctx.cars?.cars || [];
    for (const c of cars) {
      const ud = c?.mesh?.userData;
      if (!ud?.trunkPivot) continue;
      const target = ud.trunkOpen ? -1.10 : 0;
      ud.trunkPivot.rotation.z += (target - ud.trunkPivot.rotation.z) * Math.min(1, dt * 8);
    }

    // Nakliyeci kamyonu taşıma animasyonu
    if (this.truckJob) {
      const tj = this.truckJob;
      tj.t += dt;
      if (tj.stage === 'drive') {
        const u = Math.min(1, tj.t / 3.0);
        tj.truck.position.lerpVectors(tj.startPos, tj.destPos, u);
        tj.truck.lookAt(tj.destPos);
        if (u >= 1) {
          tj.stage = 'unload';
          tj.t = 0;
        }
      } else if (tj.stage === 'unload') {
        const openU = Math.min(1, tj.t * 1.4);
        tj.truck.userData.doorL.rotation.y = openU * 2.1;
        tj.truck.userData.doorR.rotation.y = -openU * 2.1;
        if (tj.t >= 2.0) {
          for (const it of tj.items) this._deliverSingleItemToHome(tj.home, it);
          tj.stage = 'leave';
          tj.t = 0;
          this.ctx.notify?.(`📦 ${tj.items.length} koli evine teslim edildi! Sağ üstten 🏠 Ev Dizaynı'na tıkla.`);
        }
      } else if (tj.stage === 'leave') {
        const u = Math.min(1, tj.t / 2.6);
        tj.truck.position.lerpVectors(tj.destPos, tj.startPos, u);
        if (u >= 1) {
          this.ctx.scene?.remove(tj.truck);
          this.truckJob = null;
        }
      }
    }
  }

  reset() {
    this.exitDesignMode();
    this.cart = [];
    this.pendingBoxes = [];
    this.ownedItems = [];
    for (const p of this.placedItems) this.ctx.scene?.remove(p.mesh);
    this.placedItems = [];
    for (const b of this.deliveredBoxMeshes) this.ctx.scene?.remove(b.mesh);
    this.deliveredBoxMeshes = [];
    this.hasToolbox = false;
    if (this.truckJob) this.ctx.scene?.remove(this.truckJob.truck);
    this.truckJob = null;
    this.shelfBoxes = [];
    this._updateBadge();
  }
}

// Süpermarket inşaatının sonuna box_cart arabalarını ve tezgah önü mobilya alanını ekler
export function spawnSupermarketFurniture(vw) {
  if (!vw) return;
  vw.propSpawns = vw.propSpawns || [];
  // Zemin kat ve 1. kat büyük koli arabaları (box_cart) + büyük içi boş market arabaları
  for (let i = 0; i < 4; i++) {
    vw.propSpawns.push({ kind: 'box_cart', x: -55.2 + i * 1.6, y: 0.7, z: 62.5 });
  }
  for (let i = 0; i < 3; i++) {
    vw.propSpawns.push({ kind: 'box_cart', x: -55.0 + i * 1.8, y: 7.47, z: 80.5 });
  }
}
