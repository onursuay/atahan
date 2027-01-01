import { DoorSystem } from './doors.js';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { sound } from './audio.js';
import { Terrain, GROUND_Y, BEDROCK_Y } from './terrain.js';
import { CollapseSystem } from './collapse.js';
import { buildGreedyGeometry, ChunkGroup } from './chunkmesh.js';

import { VOXEL_SIZE, FINE, IS_MOBILE } from './config.js';
import { MicroVoxelSystem } from './microvoxel.js';
export { VOXEL_SIZE };

// Gerçekçi çizgisiz mikro-doku üreticisi (kare/ızgara çizgisi YOK; dikişsiz doğal malzeme dokusu ve renk tonlaması)
function makeCubeTexture(def, colorOverride = null) {
  const N = 128, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  const base = colorOverride !== null ? colorOverride : def.color;
  const br = (base >> 16) & 255, bg = (base >> 8) & 255, bb = base & 255;

  if (def.isLamp) {
    const img = g.createImageData(N, N);
    const d = img.data;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const dx = (x / N - 0.5) * 2, dy = (y / N - 0.5) * 2;
        const glow = Math.max(0.92, 1.04 - (dx * dx + dy * dy) * 0.08);
        const i = (y * N + x) * 4;
        d[i] = Math.min(255, br * glow);
        d[i + 1] = Math.min(255, bg * glow);
        d[i + 2] = Math.min(255, bb * glow);
        d[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  } else {
    const seed = (def.id + 1) * 977;
    const hash2 = (ix, iy, s) => {
      let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(s, 1442695041)) | 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
    };
    const vnoise = (fx, fy, perX, perY, s) => {
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = fx - x0, ty = fy - y0;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const ax = ((x0 % perX) + perX) % perX, bx = (ax + 1) % perX;
      const ay = ((y0 % perY) + perY) % perY, by = (ay + 1) % perY;
      const v00 = hash2(ax, ay, s), v10 = hash2(bx, ay, s);
      const v01 = hash2(ax, by, s), v11 = hash2(bx, by, s);
      const nx0 = v00 + (v10 - v00) * sx, nx1 = v01 + (v11 - v01) * sx;
      return nx0 + (nx1 - nx0) * sy - 0.5;
    };

    const img = g.createImageData(N, N);
    const d = img.data;
    const isWood = !!def.isWood || def.id === 2 || def.id === 38;
    const isRichWood = !!def.isRichWood || def.id === 38;
    const isTanTile = !!def.isTanTile || def.id === 37;
    const isIron = !!def.isIron || def.id === 3 || def.id === 7 || def.id === 36;
    const isGlass = !!def.isGlass || def.id === 4 || def.id === 35;
    const isFrosted = !!def.frosted || def.id === 35;
    const isAsphalt = def.id === 9 || def.id === 41;
    const isGrass = !!def.isGrass || def.id === 10 || def.id === 22 || def.id === 25;
    const isSand = def.id === 8;
    const isStone = def.id === 30 || def.id === 32;
    const isClay = def.id === 1 || def.id === 31 || def.id === 5;
    const isSkeleton = !!def.isSkeleton || def.id === 39;
    const isAdhesive = !!def.isAdhesive || def.id === 40;
    const isBrick = !!def.isBrick || def.id === 1;
    const isPaintedWall = [11, 13, 19, 20, 21, 22, 23, 24, 28, 29, 31, 32, 33, 34].includes(def.id);

    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        let m = 0, warm = 0;
        let cr = br, cg = bg, cb = bb;
        if (isGlass) {
          m = isFrosted ? (vnoise(x / 8, y / 8, 16, 16, seed) * 0.04) : 0;
        } else if (isTanTile) {
          // 4'lü kare kare ten rengi banyo betonu (2x2 büyük kare + belirgin çizgiler)
          const gx = x % 64, gy = y % 64;
          const seam = gx <= 1 || gy <= 1 || gx === 63 || gy === 63;
          const tileIdx = Math.floor(x / 64) + Math.floor(y / 64) * 2;
          const tone = (tileIdx % 2 === 0 ? 0.015 : -0.015) + vnoise(x / 8, y / 8, 16, 16, seed) * 0.025;
          m = seam ? -0.22 : tone;
        } else if (isWood) {
          // Sırayla dizilmiş tam, yarım ve çeyrek boy tahtalar
          const rowH = 16; // 8 sıra / 128px (her küpte 2 tahta sırası)
          const row = Math.floor(y / rowH);
          const ry = y % rowH;
          const jointPattern = [0, 64, 32, 96, 16, 80, 48, 112];
          const jShift = jointPattern[row % jointPattern.length];
          const boardLen = (row % 3 === 0) ? 128 : ((row % 3 === 1) ? 64 : 32); // tam, yarım, çeyrek tahta boyları
          const bx = (x + jShift) % boardLen;
          const isSeam = ry === 0 || ry === rowH - 1 || bx === 0;
          const boardId = Math.floor((x + jShift) / boardLen) + row * 7;
          const plankTint = ((boardId % 5) - 2) * (isRichWood ? 0.095 : 0.048);
          if (isRichWood) {
            const darkPlank = (boardId % 2 === 0);
            cr = darkPlank ? 92 : 164;
            cg = darkPlank ? 56 : 114;
            cb = darkPlank ? 32 : 66;
          }
          const grain = vnoise(x / 20, y / 3, 6, 42, seed + (boardId % 11)) * 0.05;
          m = isSeam ? -0.34 : (plankTint + grain);
          warm = grain * 0.25;
        } else if (isIron) {
          const seam = (x % 64 === 0 || y % 64 === 0);
          m = (seam ? -0.10 : 0) + vnoise(x / 32, y / 3, 4, 42, seed) * 0.025 + vnoise(x / 8, y / 8, 16, 16, seed + 5) * 0.012;
        } else if (isAsphalt) {
          const coarse = vnoise(x / 8, y / 8, 16, 16, seed) * 0.03;
          const grit = (hash2(x, y, seed + 31) - 0.5) * 0.045;
          m = coarse + grit;
        } else if (isGrass) {
          const patch = vnoise(x / 16, y / 16, 8, 8, seed) * 0.04;
          const blade = vnoise(x / 3, y / 5, 42, 25, seed + 19) * 0.025;
          m = patch + blade; warm = patch * 0.35;
        } else if (isSand) {
          const ripple = Math.sin((y / N) * Math.PI * 6 + vnoise(x / 16, y / 16, 8, 8, seed) * 2.5) * 0.015;
          const speck = (hash2(x, y, seed + 41) - 0.5) * 0.02;
          m = ripple + speck;
        } else if (isPaintedWall) {
          // Boyalı pürüzsüz mimari duvar (beton lekesi yok, temiz ince küp/panel çizgileri var)
          const gridLine = (x % 32 === 0 || y % 32 === 0);
          const sheen = vnoise(x / 24, y / 24, 5, 5, seed) * 0.012;
          m = (gridLine ? -0.075 : 0) + sheen;
        } else if (isSkeleton) {
          // Bina iskelet demiri & çapraz destek kiriş dokusu
          const stud = (x % 32 < 6) || (y % 32 < 5);
          const diag = Math.abs((x % 32) - (y % 32)) <= 2;
          m = (stud || diag) ? -0.14 : (0.04 + vnoise(x / 8, y / 8, 16, 16, seed) * 0.03);
        } else if (isBrick) {
          // Teardown tarzı turuncu + sönük turuncu tuğla + derinden beyaz harç derzleri
          const rowH = 32; // 4 sıra tuğla / 128px
          const row = Math.floor(y / rowH);
          const ry = y % rowH;
          const bShift = (row % 2) * 32;
          const bx = (x + bShift) % 64;
          const mortarW = 4;
          const isMortar = ry < mortarW || bx < mortarW;
          if (isMortar) {
            // Alçakta duran beyaz harç + üst/sol iç gölge ile derinlik hissi
            const shadowEdge = ry === mortarW - 1 || bx === mortarW - 1 || ry === 0 || bx === 0;
            cr = shadowEdge ? 203 : 241;
            cg = shadowEdge ? 213 : 245;
            cb = shadowEdge ? 225 : 249;
            m = (hash2(x, y, seed + 53) - 0.5) * 0.03;
          } else {
            const colId = Math.floor((x + bShift) / 64);
            const bh = hash2(colId, row, seed + 7);
            // ~%30 sönük turuncu, ~%70 canlı Teardown turuncusu
            if (bh < 0.30) {
              const muted = [[184, 104, 59], [169, 97, 58], [194, 118, 73]][Math.floor(hash2(colId, row, seed + 13) * 3)];
              cr = muted[0]; cg = muted[1]; cb = muted[2];
            } else {
              const bright = [[224, 109, 36], [217, 100, 30], [230, 123, 53], [204, 89, 27]][Math.floor(hash2(colId, row, seed + 29) * 4)];
              cr = bright[0]; cg = bright[1]; cb = bright[2];
            }
            const topBevel = ry === mortarW || bx === mortarW ? 0.14 : 0;
            const botBevel = ry === rowH - 1 || bx === 63 ? -0.18 : 0;
            const grain = vnoise(x / 6, y / 6, 21, 21, seed + 37) * 0.055 + (hash2(x, y, seed + 61) - 0.5) * 0.04;
            m = topBevel + botBevel + grain;
          }
        } else if (isAdhesive) {
          // Beyaz çimento harcı (tuğlaların arasındaki kırılmaz bağlayıcı tabaka)
          const grain = vnoise(x / 10, y / 10, 12, 12, seed) * 0.025 + (hash2(x, y, seed + 17) - 0.5) * 0.03;
          m = grain;
        } else if (isStone || isClay) {
          const gridLine = (x % 32 === 0 || y % 32 === 0);
          const vein = vnoise(x / 20, y / 7, 6, 18, seed) * 0.035;
          const fine = vnoise(x / 4, y / 4, 32, 32, seed + 23) * 0.018;
          m = (gridLine ? -0.09 : 0) + vein + fine; warm = vein * 0.25;
        } else {
          // Yapısal beton & bina duvarları: ince dış ahşap kaplama kenarı + ortada beyaz beton çekirdek dokusu
          const gridLine = (x % 32 === 0 || y % 32 === 0);
          const isSandwichRim = def.id === 1 && (y < 4 || y >= N - 4);
          if (isSandwichRim) {
            cr = 152; cg = 104; cb = 62;
            m = vnoise(x / 12, y / 3, 10, 40, seed) * 0.05;
          } else {
            const macro = vnoise(x / 16, y / 16, 8, 8, seed) * 0.025;
            const micro = vnoise(x / 4, y / 4, 32, 32, seed + 11) * 0.015;
            m = (gridLine ? -0.10 : 0) + macro + micro; warm = macro * 0.2;
          }
        }
        const i = (y * N + x) * 4;
        d[i]     = Math.max(0, Math.min(255, Math.round(cr * (1 + m + warm * 0.35))));
        d[i + 1] = Math.max(0, Math.min(255, Math.round(cg * (1 + m))));
        d[i + 2] = Math.max(0, Math.min(255, Math.round(cb * (1 + m - warm * 0.40))));
        d[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Eski 0.5 m'lik küp için ayarlanmış sayılar (kırılan küp adedi, puan) yeni boyuta oranlanır
const VOLUME_RATIO = Math.pow(0.5 / VOXEL_SIZE, 3); // 0.5 m küpte 1; küçüldükçe daha çok küp gerekir
const CHUNK_SIZE = IS_MOBILE ? 48 : 36; // metre: Daha büyük çank boyutu draw call sayısını düşürür
const CHUNK_STREAM_DIST = IS_MOBILE ? 80 : 120; // metre: Optimize çank görüş mesafesi (AutoPerfGovernor ile dinamik)

// Gerçek Dünya Mimari & Doğal Mikro-Voxel Renk Paleti (doygun plastik yerine doğal gerçekçi tonlar)
export const PALETTE = {
  CONCRETE: { id: 0, color: 0x9e9b93, name: 'Beton', canBreakWithHammer: false },
  BRICK:    { id: 1, color: 0xd96b27, name: 'Tuğla', canBreakWithHammer: false, isBrick: true },
  WOOD:     { id: 2, color: 0x8b623c, name: 'Tahta', canBreakWithHammer: true, isWood: true },
  IRON:     { id: 3, color: 0x525c68, name: 'Demir', canBreakWithHammer: false, isIron: true },
  GLASS:    { id: 4, color: 0x5c9ec4, name: 'Cam', canBreakWithHammer: true, isGlass: true },
  ROOF:     { id: 5, color: 0x7d3b26, name: 'Çatı', canBreakWithHammer: true },
  TNT:      { id: 6, color: 0xc93b3b, name: 'TNT', isTNT: true, canBreakWithHammer: true },
  GOLD:     { id: 7, color: 0xd9ab36, name: 'Altın', canBreakWithHammer: false },
  SAND:     { id: 8, color: 0xdac79c, name: 'Kum (Sahil)', canBreakWithHammer: true },
  ASPHALT:  { id: 9, color: 0x2e3136, name: 'Asfalt (Yol)', canBreakWithHammer: false },
  WHITE:    { id: 11, color: 0xece8df, name: 'Beyaz Duvar', canBreakWithHammer: true },
  GRASS:    { id: 10, color: 0x5a7f42, name: 'Çim (Tepe)', canBreakWithHammer: true, isGrass: true },
  LAMP:     { id: 12, color: 0xfff0a8, name: 'Lamba (Işık)', canBreakWithHammer: true, isLamp: true },   // lambalar ve iç aydınlatma: parlar (Altın'dan ayrı malzeme)
  BLACK:    { id: 13, color: 0x1d2025, name: 'Siyah', canBreakWithHammer: false },
  LAMP_BLUE:   { id: 14, color: 0x38bdf8, name: 'Mavi Işık', canBreakWithHammer: true, isLamp: true, emissive: 0x38bdf8 },
  LAMP_PINK:   { id: 15, color: 0xf472b6, name: 'Pembe Işık', canBreakWithHammer: true, isLamp: true, emissive: 0xf472b6 },
  LAMP_GREEN:  { id: 16, color: 0x4ade80, name: 'Yeşil Işık', canBreakWithHammer: true, isLamp: true, emissive: 0x4ade80 },
  LAMP_PURPLE: { id: 17, color: 0xa78bfa, name: 'Mor Işık', canBreakWithHammer: true, isLamp: true, emissive: 0xa78bfa },
  LAMP_ORANGE: { id: 18, color: 0xfb923c, name: 'Turuncu Işık', canBreakWithHammer: true, isLamp: true, emissive: 0xfb923c },
  // Banka, şirket ve çarşı binaları için gerçekçi mimari renkler
  BLUE:     { id: 19, color: 0x366494, name: 'Mavi', canBreakWithHammer: true },
  NAVY:     { id: 20, color: 0x233b66, name: 'Lacivert', canBreakWithHammer: true },
  ORANGE:   { id: 21, color: 0xc96c32, name: 'Turuncu', canBreakWithHammer: true },
  DGREEN:   { id: 22, color: 0x2e5e3d, name: 'Koyu Yeşil', canBreakWithHammer: true },
  RED:      { id: 23, color: 0xa83834, name: 'Kırmızı', canBreakWithHammer: true },
  YELLOW:   { id: 24, color: 0xd8ad45, name: 'Sarı', canBreakWithHammer: true },
  CACTUS_GREEN:  { id: 25, color: 0x3e7d47, name: 'Yeşil Kaktüs', canBreakWithHammer: true },
  CACTUS_PURPLE: { id: 26, color: 0x8754a8, name: 'Mor Kaktüs', canBreakWithHammer: true },
  LAMP_RED:      { id: 27, color: 0xef4444, name: 'Kırmızı Işık', canBreakWithHammer: true, isLamp: true, emissive: 0xef4444 },
  // Gerçek dünya mimari ve bina cephesi renkleri (Ten rengi, bej, krem, doğal taş, terakota, antrasit)
  BEIGE:         { id: 28, color: 0xcfb898, name: 'Ten Rengi / Bej Cephe', canBreakWithHammer: true },
  CREAM:         { id: 29, color: 0xede5d3, name: 'Krem / Fildişi Cephe', canBreakWithHammer: true },
  STONE:         { id: 30, color: 0xb4a48d, name: 'Doğal Taş / Traverten', canBreakWithHammer: false },
  TERRACOTTA:    { id: 31, color: 0x9b503b, name: 'Terakota / Kiremit', canBreakWithHammer: false },
  SLATE:         { id: 32, color: 0x45505e, name: 'Antrasit Panel', canBreakWithHammer: false },
  WARM_GRAY:     { id: 33, color: 0x9c968e, name: 'Sıcak Mimari Gri', canBreakWithHammer: false },
  PEACH:         { id: 34, color: 0xd99e84, name: 'Sıcak Somon / Pastel Ten', canBreakWithHammer: true },
  FROSTED_GLASS: { id: 35, color: 0xb6d6eb, name: 'Buzlu Gökdelen Camı', canBreakWithHammer: true, isGlass: true, frosted: true },
  VAULT_IRON:    { id: 36, color: 0xb4becb, name: 'Kasa Çeliği', canBreakWithHammer: false, isIron: true, isVaultIron: true },
  TAN_TILE:      { id: 37, color: 0xd9b89c, name: 'Ten Rengi Banyo Betonu', canBreakWithHammer: false, isTanTile: true },
  RICH_WOOD:     { id: 38, color: 0x734a28, name: 'Lüks Çift Ton Parke', canBreakWithHammer: true, isWood: true, isRichWood: true },
  SKELETON:      { id: 39, color: 0x6b7280, name: 'İskelet Destek', canBreakWithHammer: false, isSkeleton: true },
  ADHESIVE:      { id: 40, color: 0xf1f5f9, name: 'Beyaz Harç', canBreakWithHammer: false, isAdhesive: true, isMortar: true },
  BRIDGE_ROAD:   { id: 41, color: 0x767d87, name: 'Köprü Asfaltı', canBreakWithHammer: false }
};
PALETTE.STEEL = PALETTE.IRON; // Geriye dönük uyumluluk (Çelik = Demir)

// Maddelere Göre Çekiç Dayanıklılığı
export const MATERIAL_HARDNESS = {
  [PALETTE.WOOD.id]: 0.5,     // 1. Madde: Tahta - çekiçle kolayca kırılır
  [PALETTE.GLASS.id]: 0.3,    // Cam
  [PALETTE.SAND.id]: 0.4,     // Kum
  [10]: 0.4,                  // Çim
  [11]: 1.3,                  // Beyaz duvar
  [PALETTE.BRICK.id]: 1.2,    // Tuğla
  [PALETTE.CONCRETE.id]: 1.6, // Beton
  [PALETTE.ASPHALT.id]: 1.8,  // Asfalt
  [PALETTE.IRON.id]: Infinity,// 2. Madde: Demir - çekiçle kesinlikle kırılamaz
  [PALETTE.ROOF.id]: 0.9,     // Çatı
  [PALETTE.TNT.id]: 0.5,      // TNT
  [PALETTE.GOLD.id]: 1.0,     // Altın
  [PALETTE.LAMP.id]: 0.4,     // Lamba: cam gibi kolay kırılır
  [PALETTE.BLACK.id]: 1.6,    // Siyah (villa): beton gibi
  [PALETTE.LAMP_BLUE.id]: 0.4, [PALETTE.LAMP_PINK.id]: 0.4, [PALETTE.LAMP_GREEN.id]: 0.4, [PALETTE.LAMP_PURPLE.id]: 0.4, [PALETTE.LAMP_ORANGE.id]: 0.4, [PALETTE.LAMP_RED.id]: 0.4,
  [PALETTE.BLUE.id]: 1.3, [PALETTE.NAVY.id]: 1.3, [PALETTE.ORANGE.id]: 1.3, [PALETTE.DGREEN.id]: 1.3, [PALETTE.RED.id]: 1.3, [PALETTE.YELLOW.id]: 1.2,
  [25]: 0.3, [26]: 0.3,
  [28]: 1.3, [29]: 1.2, [30]: 1.5, [31]: 1.3, [32]: 1.6, [33]: 1.4, [34]: 1.2,
  [35]: 0.3,
  [36]: Infinity,
  [37]: 1.4,
  [38]: 0.6,
  [39]: 0.9,
  [40]: 0.7,
  [41]: 1.6
};

export class VoxelWorld {
  constructor(scene, physicsWorld, particleSystem, onScoreGain) {
    this.scene = scene;
    this.physicsWorld = physicsWorld;
    this.particleSystem = particleSystem;
    this.onScoreGain = onScoreGain;

    // Voxel haritası: key = `${ix},${iy},${iz}` -> { id, type, x, y, z, instanceIdx }
    this.voxels = new Map();
    this.totalInitialVoxels = 0;
    this.destroyedVoxels = 0;

    // Her malzeme tipi için InstancedMesh (Binlerce minik küpü tek bir GPU çağrısıyla 60 FPS çizer)
    this.materials = {};
    this._pbrProfiles = {};
    this._seasonTexCache = { summer: {}, autumn: {}, winter: {} };
    this._currentSeason = 'summer';
    this._pbrEnabled = false;
    this.streamDist = CHUNK_STREAM_DIST;
    this.shadowDist = 28;        // Başlangıç: klasik düşük gölge mesafesi (Ayarlardan 135m'ye çıkarılabilir)
    this.shadowsEnabled = true;
    this.treeShadows = false;
    this.chunkMeshes = [];
    this.rimMeshes = {};     // çukur kenarı küpleri için (zemin malzemesi başına dinamik)
    this.paintedMesh = null;
    this._paintedCount = 0;
    this._paintFreeSlots = [];
    this._paintedMat = new THREE.Matrix4();
    this._paintedCol = new THREE.Color();
    this.streetDetails = null;
    this.terrain = new Terrain(scene, physicsWorld);
    this.doors = new DoorSystem(scene, this);   // bina kapıları (menteşeli) ve AVM otomatik kapıları
    this.decor = [];                            // voxel olmayan süs nesneleri (ör. köprü kabloları); seviye silinince kaldırılır
    this.secretaries = [];
    this.frostedBuildings = [];
    this.glassWindows = [];
    this.breakableMenus = [];
    this.breakableLights = [];
    this.smartTVs = [];
    this.cinemas = [];
    this.bazaarInteractables = [];
    this.taxiDepot = null;
    this.bazaarManager = null;
    this.basketballCourt = null;
    this.diningVenues = [];
    this.gunShops = [];
    this.coffeehouses = [];
    this.coffeeManager = null;
    this.siteManager = null;
    this.megaHighway = null;
    this.cityTiler = null;
    if (this.microVoxels) this.microVoxels.clear();
    else this.microVoxels = new MicroVoxelSystem(this.scene);
    this.warSoldiers = [];
    this.destructibles = [];
    this._fallingDestructibles = [];
    this.collapse = new CollapseSystem(this);
    this.props = null;                          // tutulabilir eşyalar (props.js): patlama onları savurur
    this.furniture = null;                      // mobilya ve market kutuları
    this.bridge = null;                         // asma köprü sistemi (ipler, sallanma, kopma); seviye kurulumunda oluşur
    this._supportLossQueue = [];                // yıkılan zemin/raf altı destek kaybı bildirimleri

    // Dinamik Fırlayan Fizik Parçacık Küpleri (Teardown döküntüleri)
    this.dynamicDebris = [];
    this.maxDynamicDebris = 90; // Patlamalarda kesintisiz 60 FPS akıcılığı korumak için optimize sınır
    this.debrisMaterials = {};

    this.cubeGeo = new THREE.BoxGeometry(VOXEL_SIZE, VOXEL_SIZE, VOXEL_SIZE);
    this.cubeGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.cubeGeo.attributes.position.count * 3).fill(1), 3));
    this.cubeShape = new CANNON.Box(new CANNON.Vec3(VOXEL_SIZE / 2, VOXEL_SIZE / 2, VOXEL_SIZE / 2));
    this.debrisGeo = new THREE.BoxGeometry(VOXEL_SIZE, VOXEL_SIZE, VOXEL_SIZE); // Düşen parçalar bina küpleriyle birebir aynı boyutta (0.25 m)
    this.debrisGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.debrisGeo.attributes.position.count * 3).fill(1), 3));

    this.initInstancedMeshes();
  }

  initInstancedMeshes() {
    const createdIds = new Set();
    Object.values(PALETTE).forEach(matDef => {
      if (!matDef || createdIds.has(matDef.id)) return;
      createdIds.add(matDef.id);

      const isGlass = matDef.id === PALETTE.GLASS.id || !!matDef.isGlass;
      const isFrosted = !!matDef.frosted;
      const isVaultIron = !!matDef.isVaultIron || matDef.id === PALETTE.VAULT_IRON.id;
      const isIron = matDef.isIron || matDef.id === PALETTE.IRON.id || isVaultIron;
      const isGold = matDef.id === PALETTE.GOLD.id;
      const isWood = matDef.isWood || matDef.id === PALETTE.WOOD.id;
      const isRoof = matDef.id === PALETTE.ROOF.id;
      const isAsphalt = matDef.id === PALETTE.ASPHALT.id || matDef.id === PALETTE.BRIDGE_ROAD.id;
      const isBrick = matDef.id === PALETTE.BRICK.id;
      const isStone = matDef.id === PALETTE.STONE.id || matDef.id === PALETTE.SLATE?.id;

      let roughness = 0.86;
      let metalness = 0.01;
      let envMapIntensity = 0.20;
      if (isVaultIron) { roughness = 0.14; metalness = 0.94; envMapIntensity = 1.0; }
      else if (isIron) { roughness = 0.20; metalness = 0.88; envMapIntensity = 0.95; }
      else if (isGold) { roughness = 0.18; metalness = 0.92; envMapIntensity = 0.95; }
      else if (isGlass) { roughness = 0.06; metalness = 0.14; envMapIntensity = 0.85; }
      else if (isRoof) { roughness = 0.72; metalness = 0.03; envMapIntensity = 0.28; }
      else if (isWood) { roughness = 0.82; metalness = 0.0; envMapIntensity = 0.22; }
      else if (isAsphalt) { roughness = 0.82; metalness = 0.01; envMapIntensity = 0.22; }
      else if (isBrick) { roughness = 0.84; metalness = 0.01; envMapIntensity = 0.20; }
      else if (isStone) { roughness = 0.78; metalness = 0.02; envMapIntensity = 0.24; }

      // PBR profilini kaydet; oyun açılışında klasik mat görünümde başlar (parlama yok)
      this._pbrProfiles[matDef.id] = {
        roughness,
        metalness,
        envMapIntensity,
        isGlass,
        isFrosted,
        isMetallic: isIron || isGold,
        isVaultIron,
        isLamp: !!matDef.isLamp,
        lampEmissiveIntensity: 1.8
      };

      const tex = makeCubeTexture(matDef);
      this._seasonTexCache.summer[matDef.id] = tex;

      // Gerçek dünya tonlamalı malzeme başlangıcı
      this.materials[matDef.id] = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex,
        vertexColors: !matDef.isLamp,
        roughness: isFrosted ? 0.55 : (isVaultIron ? 0.22 : (isGlass ? 0.05 : 0.88)),
        metalness: isVaultIron ? 0.78 : (isGlass ? 0.14 : ((isIron || isGold) ? 0.22 : 0.0)),
        transparent: isGlass,
        depthWrite: !isGlass,
        opacity: isFrosted ? 0.56 : (isGlass ? 0.24 : 1.0),
        ...(matDef.isLamp ? { emissive: new THREE.Color(matDef.emissive || 0xffe4a0), emissiveIntensity: 0.9, roughness: 0.5 } : {})
      });
    });
  }

  // Ayarlar menüsünden PBR / Yansıma kalitesini canlı aç/kapat
  setPBRMode(enabled, wet = false, tier = 'high') {
    this._pbrEnabled = !!enabled;
    const tierScale = tier === 'veryHigh' ? 1.0 : (tier === 'high' ? 0.78 : 0.52);
    for (const idStr of Object.keys(this.materials)) {
      const id = Number(idStr);
      const mat = this.materials[id];
      const prof = this._pbrProfiles[id];
      if (!mat || !prof) continue;
      if (enabled) {
        if (wet && !prof.isGlass && !prof.isLamp && !prof.isMetallic) {
          mat.roughness = Math.max(0.42, prof.roughness * 0.58);
          mat.envMapIntensity = Math.min(0.55, prof.envMapIntensity * 1.8);
        } else {
          mat.roughness = prof.roughness;
          mat.envMapIntensity = prof.envMapIntensity * tierScale;
        }
        mat.metalness = prof.metalness;
        if (prof.isGlass) mat.opacity = prof.isFrosted ? 0.56 : 0.26;
        if (prof.isLamp) { mat.roughness = 0.14; mat.emissiveIntensity = Math.max(mat.emissiveIntensity, 1.4); }
      } else {
        mat.roughness = prof.isGlass ? (prof.isFrosted ? 0.55 : 0.05) : (prof.isVaultIron ? 0.22 : 0.94);
        mat.metalness = prof.isVaultIron ? 0.78 : (prof.isGlass ? 0.14 : ((id === PALETTE.IRON.id || id === PALETTE.GOLD.id) ? 0.12 : 0.0));
        mat.envMapIntensity = prof.isVaultIron ? 0.75 : 0.15;
        if (prof.isGlass) mat.opacity = prof.isFrosted ? 0.56 : 0.24;
        if (prof.isLamp) mat.roughness = 0.5;
      }
      mat.needsUpdate = true;
    }
    if (this.terrain && this.terrain.setSurfaceQuality) {
      this.terrain.setSurfaceQuality({ pbr: !!enabled, wet: !!wet });
    }
  }

  // Mevsim değiştirme: Yaz / Sonbahar / Kış (ağaç yaprakları, çatılar ve zemin anında güncellenir)
  setSeason(season = 'summer') {
    this._currentSeason = season;
    const overrides = {
      autumn: {
        [PALETTE.GRASS.id]: 0xd97706,        // sıcak sonbahar turuncusu
        [PALETTE.DGREEN.id]: 0x9a3412,       // koyu kızıl-kahve yaprak
        [PALETTE.CACTUS_GREEN.id]: 0xeab308  // altın sarısı tepe yaprakları
      },
      winter: {
        [PALETTE.GRASS.id]: 0xe6f0fa,        // karla kaplı yapraklar
        [PALETTE.DGREEN.id]: 0x2d5447,       // buzlu kış çamı
        [PALETTE.CACTUS_GREEN.id]: 0xf4f8fc, // bembeyaz kar tepesi
        [PALETTE.ROOF.id]: 0xdbe6f2          // karlı çatılar
      }
    };
    const seasonMap = overrides[season] || {};
    const watched = [PALETTE.GRASS, PALETTE.DGREEN, PALETTE.CACTUS_GREEN, PALETTE.ROOF];
    for (const def of watched) {
      const mat = this.materials[def.id];
      if (!mat) continue;
      if (season === 'summer' || seasonMap[def.id] === undefined) {
        mat.map = this._seasonTexCache.summer[def.id];
      } else {
        if (!this._seasonTexCache[season][def.id]) {
          this._seasonTexCache[season][def.id] = makeCubeTexture(def, seasonMap[def.id]);
        }
        mat.map = this._seasonTexCache[season][def.id];
      }
      mat.needsUpdate = true;
    }
    if (this.terrain && this.terrain.setSeason) {
      this.terrain.setSeason(season);
    }
  }

  forceShadowRefresh() {
    this._cullTimer = 999;
  }

  getVoxel(ix, iy, iz) {
    const v = this.voxels.get(`${ix},${iy},${iz}`);
    if (v) return v;
    return this.cityTiler ? this.cityTiler.getVoxel(ix, iy, iz) : undefined;
  }

  isSolidAtGrid(ix, iy, iz) {
    const v = this.voxels.get(`${ix},${iy},${iz}`);
    if (v) return !!v.active;
    return this.cityTiler ? this.cityTiler.isSolidAtGrid(ix, iy, iz) : false;
  }

  _removeVoxel(v, dummy, affectedMeshes = null, silent = false) {
    if (!v || !v.active) return false;
    if (v._isTiledProxy) {
      if (!this.cityTiler) return false;
      const br = this.cityTiler.breakVoxel(v.ix, v.iy, v.iz);
      if (!br) return false;
      this.destroyedVoxels++;
      if (!silent && this.particleSystem?.emit && (this.destroyedVoxels % 3 === 0)) {
        const pt = new THREE.Vector3(br.x, br.y, br.z);
        this.particleSystem.emit(pt, 2, br.type?.id === 39 ? 0x64748b : (br.type?.id === 40 ? 0xe5d3b3 : 0xf8fafc), 3.2);
        this.particleSystem.emit(pt, 2, 0x9c6638, 2.8);
      }
      return true;
    }
    this._kill(v, silent);
    if (v._paintSlot != null && this.paintedMesh) {
      this.paintedMesh.setMatrixAt(v._paintSlot, dummy.matrix);
      this._paintFreeSlots.push(v._paintSlot);
      v._paintSlot = null;
      if (affectedMeshes) affectedMeshes.add(this.paintedMesh);
      else this.paintedMesh.instanceMatrix.needsUpdate = true;
    }
    if (affectedMeshes) {
      if (v.instanceIdx !== -1) {
        const mesh = v.mesh;
        mesh.setMatrixAt(v.instanceIdx, dummy.matrix);
        affectedMeshes.add(mesh);
      }
    } else {
      this._hideVoxel(v);
    }
    return true;
  }

  // Minik Küp Ekleme (thin: isteğe bağlı inceltilmiş duvar katmanı { sx, sz, ox, oz, outer })
  setVoxel(ix, iy, iz, matType, thin = null) {
    const key = `${ix},${iy},${iz}`;
    if (this.voxels.has(key)) return;

    if (!matType || matType.id === undefined) {
      matType = PALETTE.CONCRETE;
    }

    const oxM = thin && thin.ox ? thin.ox * VOXEL_SIZE : 0;
    const ozM = thin && thin.oz ? thin.oz * VOXEL_SIZE : 0;
    const wx = ix * VOXEL_SIZE + oxM;
    const wy = iy * VOXEL_SIZE + VOXEL_SIZE / 2;
    const wz = iz * VOXEL_SIZE + ozM;

    const rec = {
      ix, iy, iz,
      x: wx, y: wy, z: wz,
      type: matType,
      active: true,
      instanceIdx: -1
    };
    if (thin && thin.outer) rec.isOuterFacade = true;
    if (thin && ((thin.sx !== undefined && thin.sx !== 1) || (thin.sz !== undefined && thin.sz !== 1) || oxM !== 0 || ozM !== 0)) {
      rec.sx = thin.sx ?? 1;
      rec.sz = thin.sz ?? 1;
      rec.ox = oxM;
      rec.oz = ozM;
    }
    this.voxels.set(key, rec);
  }

  // EVRENSEL YIKILABİLİR YAPI SİSTEMİ (Benzinlik, kanopi, totem, gökdelen, sonradan eklenen dekorlar)
  registerDestructible(obj, opts = {}) {
    if (!obj) return null;
    if (obj.userData && obj.userData._destructible) return obj.userData._destructible;
    try { obj.updateMatrixWorld?.(true); } catch (_) {}
    let box = null;
    try { box = new THREE.Box3().setFromObject(obj); } catch (_) { box = null; }
    const center = new THREE.Vector3();
    const size = new THREE.Vector3(1, 1, 1);
    if (box && isFinite(box.min.x) && isFinite(box.max.x)) {
      box.getCenter(center);
      box.getSize(size);
    } else if (obj.position) {
      center.copy(obj.position);
    }
    const autoRadius = Math.max(0.6, Math.hypot(size.x, size.y, size.z) * 0.5);
    let meshColor = opts.color;
    if (meshColor == null) {
      const m = obj.isMesh ? obj : (obj.children || []).find(c => c.isMesh && c.material?.color);
      meshColor = m?.material?.color?.getHex?.() ?? 0x94a3b8;
    }
    const rec = {
      obj,
      hp: opts.hp ?? 35,
      maxHp: opts.hp ?? 35,
      radius: opts.radius ?? autoRadius,
      color: meshColor,
      box: box && isFinite(box.min.x) ? box : null,
      center,
      size,
      explosive: !!opts.explosive,
      blastRadius: opts.blastRadius ?? 4.8,
      name: opts.name || 'Yapı',
      broken: false,
      autoDecor: !!opts.autoDecor
    };
    if (!this.destructibles) this.destructibles = [];
    this.destructibles.push(rec);
    if (!obj.userData) obj.userData = {};
    obj.userData._destructible = rec;
    if (obj.traverse) {
      obj.traverse(ch => {
        if (!ch.userData) ch.userData = {};
        ch.userData._destructible = rec;
      });
    }
    return rec;
  }

  _canAutoDestroyDecor(obj) {
    if (!obj || obj.userData?._destructible || obj.userData?.noDestroy || obj.userData?.isWater || obj.userData?.isSky || obj.userData?.isDecal) return false;
    if (obj.isLight || obj.isPoints || obj.isLine || obj.isSprite) return false;
    if (obj.userData?._noAutoDestroyChecked) return false;
    try { obj.updateMatrixWorld?.(true); } catch (_) {}
    let box;
    try { box = new THREE.Box3().setFromObject(obj); } catch (_) { return false; }
    if (!isFinite(box.min.x) || !isFinite(box.max.x)) return false;
    const sz = new THREE.Vector3();
    box.getSize(sz);
    // Dev zemin/okyanus/dağ levhalarını koru
    if (sz.x > 48 || sz.z > 48) {
      if (!obj.userData) obj.userData = {};
      obj.userData._noAutoDestroyChecked = true;
      return false;
    }
    if (sz.x < 0.08 && sz.y < 0.08 && sz.z < 0.08) return false;
    return true;
  }

  damageDestructibles(point, radius, power = 40) {
    if (!point) return 0;
    if (!this.destructibles) this.destructibles = [];
    if (!this._fallingDestructibles) this._fallingDestructibles = [];
    let hits = 0;

    // Hayalet dekorları otomatik tespit edip yıkılabilir kaydet
    if (power >= 15 && this.decor && this.decor.length) {
      const scanCap = Math.min(this.decor.length, 400);
      for (let i = 0; i < scanCap; i++) {
        const d = this.decor[i];
        if (!d || !d.parent || d.visible === false || d.userData?._destructible) continue;
        if (!this._canAutoDestroyDecor(d)) continue;
        const p = d.position;
        if (!p) continue;
        const maxD = radius + 24;
        if (Math.abs(p.x - point.x) > maxD || Math.abs(p.z - point.z) > maxD) continue;
        let box;
        try { box = new THREE.Box3().setFromObject(d); } catch (_) { continue; }
        const pad = radius + 0.3;
        if (
          point.x >= box.min.x - pad && point.x <= box.max.x + pad &&
          point.y >= box.min.y - pad && point.y <= box.max.y + pad &&
          point.z >= box.min.z - pad && point.z <= box.max.z + pad
        ) {
          this.registerDestructible(d, { hp: 30, autoDecor: true, name: 'Dekor Yapı' });
        }
      }
    }

    const pad = radius + 0.35;
    for (let i = 0; i < this.destructibles.length; i++) {
      const rec = this.destructibles[i];
      if (!rec || rec.broken || !rec.obj || !rec.obj.parent) continue;
      let hit = false;
      if (rec.box) {
        hit = (
          point.x >= rec.box.min.x - pad && point.x <= rec.box.max.x + pad &&
          point.y >= rec.box.min.y - pad && point.y <= rec.box.max.y + pad &&
          point.z >= rec.box.min.z - pad && point.z <= rec.box.max.z + pad
        );
      } else {
        hit = rec.center.distanceTo(point) <= rec.radius + pad;
      }
      if (!hit) continue;

      rec.hp -= power;
      hits++;
      if (this.particleSystem?.createVoxelImpact) {
        this.particleSystem.createVoxelImpact(point, null, { id: 1, color: rec.color }, 7);
      } else if (this.particleSystem?.emit) {
        this.particleSystem.emit(point, 6, rec.color, 4.2);
      }
      if (rec.hp <= 0) {
        rec.broken = true;
        this.destroyedVoxels += 6;
        const cPos = rec.center.clone();
        if (this.particleSystem?.createVoxelImpact) {
          this.particleSystem.createVoxelImpact(cPos, null, { id: 1, color: rec.color }, 16);
        }
        if (sound.playWoodHit) sound.playWoodHit();
        if (this.onScoreGain) this.onScoreGain(45, `+45 ${rec.name.toUpperCase()} YIKILDI`);

        // Devrilme / düşme enkazı animasyonu
        const obj = rec.obj;
        this._fallingDestructibles.push({
          obj,
          vy: 2.2 + Math.random() * 2.4,
          vx: (cPos.x - point.x) * 1.4 + (Math.random() - 0.5) * 1.8,
          vz: (cPos.z - point.z) * 1.4 + (Math.random() - 0.5) * 1.8,
          rx: (Math.random() - 0.5) * 3.0,
          ry: (Math.random() - 0.5) * 1.6,
          rz: (Math.random() - 0.5) * 3.0,
          life: 1.45,
          color: rec.color
        });

        // Patlayıcı benzin pompaları zincirleme patlar!
        if (rec.explosive) {
          const br = rec.blastRadius || 4.8;
          setTimeout(() => {
            if (sound.playTNTExplosion) sound.playTNTExplosion();
            if (this.particleSystem?.createExplosion) this.particleSystem.createExplosion(cPos, 8, 0xf97316);
            this.explode(cPos, br, 280);
          }, 70);
        }
      }
    }
    return hits;
  }

  updateDestructibles(dt) {
    if (!this._fallingDestructibles || !this._fallingDestructibles.length) return;
    for (let i = this._fallingDestructibles.length - 1; i >= 0; i--) {
      const f = this._fallingDestructibles[i];
      f.life -= dt;
      f.vy -= 22 * dt;
      const o = f.obj;
      if (o && o.parent) {
        o.position.x += f.vx * dt;
        o.position.y += f.vy * dt;
        o.position.z += f.vz * dt;
        o.rotation.x += f.rx * dt;
        o.rotation.y += f.ry * dt;
        o.rotation.z += f.rz * dt;
        if (f.life <= 0 || o.position.y < -4) {
          if (this.particleSystem?.emit) {
            this.particleSystem.emit(o.position.clone(), 8, f.color, 4.5);
          }
          o.visible = false;
          o.parent.remove(o);
          this._fallingDestructibles.splice(i, 1);
        }
      } else {
        this._fallingDestructibles.splice(i, 1);
      }
    }
  }

  setStreamDist(d) {
    this.streamDist = Math.max(55, Math.min(220, d));
  }

  _initCrackPool() {
    if (this._crackPool || !this.scene || typeof document === 'undefined') return;
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(20, 10, 5, 0.92)';
    g.lineWidth = 3.2;
    g.lineCap = 'round';
    const rays = [
      [[64, 64], [48, 42], [28, 30], [12, 18]],
      [[64, 64], [82, 48], [104, 34], [116, 22]],
      [[64, 64], [74, 86], [90, 104], [102, 118]],
      [[64, 64], [44, 82], [26, 98], [18, 114]],
      [[64, 64], [62, 34], [56, 12]],
      [[64, 64], [96, 68], [118, 72]]
    ];
    for (const pts of rays) {
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
      g.stroke();
    }
    // Beyaz kılcal vurgu (derinlik hissi)
    g.strokeStyle = 'rgba(241, 245, 249, 0.35)';
    g.lineWidth = 1.4;
    for (const pts of rays) {
      g.beginPath();
      g.moveTo(pts[0][0] + 2, pts[0][1] + 2);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0] + 2, pts[i][1] + 2);
      g.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    const geo = new THREE.PlaneGeometry(VOXEL_SIZE * 1.15, VOXEL_SIZE * 1.15);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      side: THREE.DoubleSide
    });
    this._crackPool = [];
    this._crackIdx = 0;
    for (let i = 0; i < 32; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      this.scene.add(m);
      this._crackPool.push(m);
    }
  }

  _spawnCrackDecal(v, hitPoint, stage = 1) {
    if (!this._crackPool) this._initCrackPool();
    if (!this._crackPool || !this._crackPool.length) return;
    const m = this._crackPool[this._crackIdx % this._crackPool.length];
    this._crackIdx++;
    const dx = hitPoint.x - v.x;
    const dy = hitPoint.y - v.y;
    const dz = hitPoint.z - v.z;
    const hx = (VOXEL_SIZE * (v.sx || 1)) * 0.5 + 0.014;
    const hy = VOXEL_SIZE * 0.5 + 0.014;
    const hz = (VOXEL_SIZE * (v.sz || 1)) * 0.5 + 0.014;
    const nx = Math.abs(dx) / Math.max(0.01, hx);
    const ny = Math.abs(dy) / Math.max(0.01, hy);
    const nz = Math.abs(dz) / Math.max(0.01, hz);
    m.position.set(v.x, v.y, v.z);
    if (nx >= ny && nx >= nz) {
      const s = dx >= 0 ? 1 : -1;
      m.position.x = v.x + s * hx;
      m.rotation.set(0, s > 0 ? Math.PI / 2 : -Math.PI / 2, (Math.random() - 0.5) * 0.8);
    } else if (nz >= ny) {
      const s = dz >= 0 ? 1 : -1;
      m.position.z = v.z + s * hz;
      m.rotation.set(0, s > 0 ? 0 : Math.PI, (Math.random() - 0.5) * 0.8);
    } else {
      const s = dy >= 0 ? 1 : -1;
      m.position.y = v.y + s * hy;
      m.rotation.set(s > 0 ? -Math.PI / 2 : Math.PI / 2, 0, Math.random() * Math.PI);
    }
    const sc = stage >= 2 ? 1.25 : 0.88;
    m.scale.set(sc, sc, 1);
    m.visible = true;
  }

  // Voxel Kütlesi İnşa Etme (Kutu şeklinde minik kareler yığını)
  fillBox(a0, b0, c0, a1, b1, c1, matType) {
    const [minX, minY, minZ, maxX, maxY, maxZ] = this._q(a0, b0, c0, a1, b1, c1);
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          this.setVoxel(x, y, z, matType);
        }
      }
    }
  }

  // Seviye koordinatları 0.25 m'lik ince ızgaradadır; küp daha büyükse en yakın küp ızgarasına yuvarlanır.
  _q(minX, minY, minZ, maxX, maxY, maxZ) {
    const f = VOXEL_SIZE / FINE;
    if (f === 1) return [minX, minY, minZ, maxX, maxY, maxZ];
    const cx = (a) => Math.floor((a + f / 2) / f), cy = (a) => Math.floor(a / f);
    return [cx(minX), cy(minY), cx(minZ), cx(maxX), cy(maxY), cx(maxZ)];
  }

  // İnce ızgara koordinatındaki bir noktanın küp indeksi
  toVoxel(fx, fy, fz) { const q = this._q(fx, fy, fz, fx, fy, fz); return [q[0], q[1], q[2]]; }

  // Aralıktaki voxelleri kaldır (kapı, pencere boşluğu, merdiven deliği)
  removeBox(a0, b0, c0, a1, b1, c1) {
    const [minX, minY, minZ, maxX, maxY, maxZ] = this._q(a0, b0, c0, a1, b1, c1);
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          this.voxels.delete(`${x},${y},${z}`);
        }
      }
    }
  }

  // Yalnız MEVCUT voxellerin türünü değiştirir; boşluklara (kapı, garaj girişi) hiçbir şey eklemez.
  // Pencereler için: duvarın olduğu yere cam koyar, kapı boşluğuna cam yerleştirmez.
  retypeBox(a0, b0, c0, a1, b1, c1, matType) {
    const [minX, minY, minZ, maxX, maxY, maxZ] = this._q(a0, b0, c0, a1, b1, c1);
    for (let x = minX; x <= maxX; x++) for (let y = minY; y <= maxY; y++) for (let z = minZ; z <= maxZ; z++) {
      const v = this.voxels.get(`${x},${y},${z}`);
      if (v) v.type = matType;
    }
  }

  // Varsa üstüne yazar (cam pencere gibi duvarın yerini alan parçalar için)
  replaceBox(minX, minY, minZ, maxX, maxY, maxZ, matType) {
    this.removeBox(minX, minY, minZ, maxX, maxY, maxZ);
    this.fillBox(minX, minY, minZ, maxX, maxY, maxZ, matType);
  }

  // İçi boş duvar / oda inşa etme
  fillHollowBox(minX, minY, minZ, maxX, maxY, maxZ, wallMat, floorMat) {
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          const isEdge = x === minX || x === maxX || z === minZ || z === maxZ;
          const isFloor = y === minY;
          const isCeil = y === maxY;

          if (isFloor) {
            this.setVoxel(x, y, z, floorMat || wallMat);
          } else if (isCeil || isEdge) {
            this.setVoxel(x, y, z, wallMat);
          }
        }
      }
    }
  }

  // Seviye oluşturulduğunda GPU InstancedMesh'leri hazırlar.
  // Voxeller 36 m'lik bölgelere ve malzemeye göre gruplanır: kamera dışındaki bölgeler çizilmez.
  buildMeshBuffers() {
    this._disposeChunkMeshes();

    const spatialChunks = new Map(); // `${cx}|${cz}` -> { cx, cz, all: [], byType: Map<typeId, Array>, minIx, maxIx, minIy, maxIy, minIz, maxIz }
    for (const v of this.voxels.values()) {
      if (!v || !v.type || v.type.id === undefined) continue;
      const cx = Math.floor(v.x / CHUNK_SIZE);
      const cz = Math.floor(v.z / CHUNK_SIZE);
      const sk = `${cx}|${cz}`;
      let sc = spatialChunks.get(sk);
      if (!sc) {
        sc = {
          cx, cz,
          all: [],
          byType: new Map(),
          minIx: v.ix, maxIx: v.ix,
          minIy: v.iy, maxIy: v.iy,
          minIz: v.iz, maxIz: v.iz
        };
        spatialChunks.set(sk, sc);
      } else {
        if (v.ix < sc.minIx) sc.minIx = v.ix; if (v.ix > sc.maxIx) sc.maxIx = v.ix;
        if (v.iy < sc.minIy) sc.minIy = v.iy; if (v.iy > sc.maxIy) sc.maxIy = v.iy;
        if (v.iz < sc.minIz) sc.minIz = v.iz; if (v.iz > sc.maxIz) sc.maxIz = v.iz;
      }
      sc.all.push(v);
      let tlist = sc.byType.get(v.type.id);
      if (!tlist) { tlist = []; sc.byType.set(v.type.id, tlist); }
      tlist.push(v);
    }

    let quadTotal = 0;
    const glassId = PALETTE.GLASS.id;
    const neighborOffsets = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

    for (const sc of spatialChunks.values()) {
      const { cx, cz } = sc;
      const x0 = sc.minIx - 1, x1 = sc.maxIx + 1;
      const y0 = sc.minIy - 1, y1 = sc.maxIy + 1;
      const z0 = sc.minIz - 1, z1 = sc.maxIz + 1;
      const W = x1 - x0 + 1;
      const D = z1 - z0 + 1;
      const H = y1 - y0 + 1;
      const WD = W * D;
      const occ = new Uint8Array(WD * H);

      const stamp = (v) => {
        if (v.ix < x0 || v.ix > x1 || v.iy < y0 || v.iy > y1 || v.iz < z0 || v.iz > z1) return;
        const val = (v.type.id === glassId || v.type.isGlass) ? 2 : 1;
        occ[(v.iy - y0) * WD + (v.iz - z0) * W + (v.ix - x0)] = val;
      };

      const scAll = sc.all;
      for (let i = 0; i < scAll.length; i++) stamp(scAll[i]);
      for (let ni = 0; ni < neighborOffsets.length; ni++) {
        const nb = spatialChunks.get(`${cx + neighborOffsets[ni][0]}|${cz + neighborOffsets[ni][1]}`);
        if (!nb) continue;
        if (nb.maxIx < x0 || nb.minIx > x1 || nb.maxIz < z0 || nb.minIz > z1 || nb.maxIy < y0 || nb.minIy > y1) continue;
        const nbAll = nb.all;
        for (let i = 0; i < nbAll.length; i++) stamp(nbAll[i]);
      }

      const occChecker = (nx, ny, nz, vIsGlass) => {
        if (nx < x0 || nx > x1 || ny < y0 || ny > y1 || nz < z0 || nz > z1) return true;
        const val = occ[(ny - y0) * WD + (nz - z0) * W + (nx - x0)];
        if (val === 0) return true;
        if (val === 2) return !vIsGlass;
        return false;
      };

      const isLandmark = (cx >= 7 && cx <= 10 && cz >= -4 && cz <= 0);
      const center = new THREE.Vector3((cx + 0.5) * CHUNK_SIZE, 15, (cz + 0.5) * CHUNK_SIZE);

      for (const [typeId, list] of sc.byType.entries()) {
        const isGround = typeId === PALETTE.ASPHALT.id || typeId === PALETTE.SAND.id || typeId === PALETTE.BRIDGE_ROAD.id;
        const isFoliage = typeId === PALETTE.GRASS.id || typeId === PALETTE.DGREEN.id || typeId === PALETTE.CACTUS_GREEN.id;
        const userData = { cx, cz, center, isGround, isFoliage, isLandmark };
        const geo = buildGreedyGeometry(list, this, VOXEL_SIZE, glassId, occChecker);
        if (geo) quadTotal += geo.userData.quads;
        const mesh = new ChunkGroup(this, list, this.materials[typeId], this.cubeGeo, geo, userData);
        mesh.castShadow = false; // update() içinde kameraya yakınlığa göre dinamik belirlenir (0 lag)
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();
        for (let i = 0; i < list.length; i++) {
          const v = list[i];
          v.instanceIdx = i;
          v.mesh = mesh;
        }
        this.scene.add(mesh);
        this.chunkMeshes.push(mesh);
      }
      sc.byType.clear();
    }
    spatialChunks.clear();
    this.renderStats = { voxels: this.voxels.size, groups: this.chunkMeshes.length, triangles: quadTotal * 2, legacyTriangles: this.voxels.size * 12 };

    this.terrain.build();
    this._createRimMeshes();

    this.totalInitialVoxels = this.voxels.size;
    this.destroyedVoxels = 0;
  }

  _disposeChunkMeshes() {
    this.chunkMeshes.forEach(m => {
      this.scene.remove(m);
      m.dispose();
    });
    this.chunkMeshes = [];
    Object.values(this.rimMeshes).forEach(m => { this.scene.remove(m); m.dispose(); });
    this.rimMeshes = {};
  }

  // ── ZEMİN ÜST KATMANI KIRILMASI ──────────────────────────────────────────────

  // Çukur kenarındaki sağlam hücreler tembel (ihtiyaç olduğunda) çizilir: açılışta 0 GPU yükü
  _createRimMeshes() {
    this.rimMeshes = {};
  }

  _ensureRimMesh(typeId) {
    if (this.rimMeshes[typeId]) return this.rimMeshes[typeId];
    const cap = IS_MOBILE ? 1200 : 3000;
    const mesh = new THREE.InstancedMesh(this.cubeGeo, this.materials[typeId], cap);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(mesh);
    this.rimMeshes[typeId] = mesh;
    return mesh;
  }

  _addRimVoxel(ix, iy, iz, type, cellIdx) {
    const mesh = this._ensureRimMesh(type.id);
    const key = `${ix},${iy},${iz}`;
    if (!mesh || mesh.count >= mesh.instanceMatrix.count || this.voxels.has(key)) return;
    const dummy = new THREE.Object3D();
    const v = {
      ix, iy, iz,
      x: ix * VOXEL_SIZE, y: iy * VOXEL_SIZE + VOXEL_SIZE / 2, z: iz * VOXEL_SIZE,
      type, active: true,
      instanceIdx: mesh.count, mesh,
      groundCell: cellIdx
    };
    dummy.position.set(v.x, v.y, v.z);
    dummy.updateMatrix();
    mesh.setMatrixAt(mesh.count, dummy.matrix);
    mesh.count++;
    mesh.instanceMatrix.needsUpdate = true;
    this.voxels.set(key, v);
  }

  // Kırılan hücrelerin sağlam komşularını voxel olarak da çiz (kırık kenar + çukur duvarı)
  _materializeRim(brokenIdx) {
    const t = this.terrain;
    const b = t.bounds;
    brokenIdx.forEach(idx => {
      const c = idx % b.cols, r = Math.floor(idx / b.cols);
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dc, dr]) => {
        const nc = c + dc, nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= b.cols || nr >= b.rows) return;
        const n = nr * b.cols + nc;
        if (t.top[n] !== 1 || t.rim[n] === 1) return;
        t.rim[n] = 1;
        const cc = t.cellCenter(n);
        const ix = Math.round(cc.x / VOXEL_SIZE), iz = Math.round(cc.z / VOXEL_SIZE);
        const type = t.matList[t.matIdx[n]];
        const rows = Math.round((GROUND_Y - BEDROCK_Y) / VOXEL_SIZE);
        const iy0 = Math.round(t.bedYIdx(n) / VOXEL_SIZE);
        for (let k = 0; k < rows; k++) this._addRimVoxel(ix, iy0 + k, iz, type, n);
      });
    });
  }

  _ensurePaintedMesh() {
    if (this.paintedMesh) return this.paintedMesh;
    const CAP = IS_MOBILE ? 5000 : 20000;
    const tex = makeCubeTexture({ color: 0xffffff, id: 999 });
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.02
    });
    const im = new THREE.InstancedMesh(this.cubeGeo, mat, CAP);
    im.count = 0;
    im.visible = false;
    im.frustumCulled = false;
    im.castShadow = false;
    im.receiveShadow = true;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3).fill(1), 3);
    this.scene.add(im);
    this.paintedMesh = im;
    this._paintedCount = 0;
    this._paintFreeSlots = [];
    return im;
  }

  recolorVoxel(v, hexColor) {
    if (!v || !v.active) return false;
    const im = this._ensurePaintedMesh();
    const CAP = im.instanceMatrix.count;
    let slot = v._paintSlot;
    if (slot == null) {
      if (this._paintFreeSlots && this._paintFreeSlots.length > 0) {
        slot = this._paintFreeSlots.pop();
      } else {
        if (this._paintedCount >= CAP) return false;
        slot = this._paintedCount++;
      }
      this._hideVoxel(v);
      v._paintSlot = slot;
    }
    v.paintColor = hexColor;
    this._paintedMat.makeTranslation(v.x, v.y, v.z);
    im.setMatrixAt(slot, this._paintedMat);
    this._paintedCol.set(hexColor);
    im.setColorAt(slot, this._paintedCol);
    if (slot + 1 > im.count) im.count = slot + 1;
    im.visible = true;
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    return true;
  }

  _hideVoxel(v) {
    const dummy = new THREE.Object3D();
    dummy.scale.set(0, 0, 0);
    dummy.updateMatrix();
    if (v.mesh && v.instanceIdx !== -1) {
      v.mesh.setMatrixAt(v.instanceIdx, dummy.matrix);
      v.mesh.instanceMatrix.needsUpdate = true;
    }
    if (v._paintSlot != null && this.paintedMesh) {
      this.paintedMesh.setMatrixAt(v._paintSlot, dummy.matrix);
      this.paintedMesh.instanceMatrix.needsUpdate = true;
      this._paintFreeSlots.push(v._paintSlot);
      v._paintSlot = null;
    }
  }

  // Şirket binası veya site binası hasar aldığında tahliye ve devrilme sayacını artırır
  notifyBuildingDamage(x, z, amount = 1) {
    if (this.siteBuildings) {
      for (let i = 0; i < this.siteBuildings.length; i++) {
        const sb = this.siteBuildings[i];
        if (!sb.collapsed && x >= sb.minX && x <= sb.maxX && z >= sb.minZ && z <= sb.maxZ) {
          sb.damage += amount;
        }
      }
    }
    if (!this.officeBuildings) return;
    for (let i = 0; i < this.officeBuildings.length; i++) {
      const b = this.officeBuildings[i];
      if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) {
        b.damage += amount;
        this.officeJobManager?.onBuildingDamaged?.(b.id, amount, b.damage);
        if (!b.evacuated && b.damage >= 4) {
          b.evacuated = true;
          if (this.npcs && this.npcs.evacuateBuilding) {
            this.npcs.evacuateBuilding(b.id, true);
          }
        }
        break;
      }
    }
  }

  notifySupportLost(x, y, z, r = 1.6) {
    if (!this._supportLossQueue) this._supportLossQueue = [];
    // Aynı bölgede biriken bildirimleri birleştir
    for (let i = 0; i < this._supportLossQueue.length; i++) {
      const q = this._supportLossQueue[i];
      if (Math.abs(q.x - x) < 1.5 && Math.abs(q.y - y) < 1.5 && Math.abs(q.z - z) < 1.5) {
        q.r = Math.max(q.r, r);
        return;
      }
    }
    this._supportLossQueue.push({ x, y, z, r });
  }

  // Her voxel kaldırması buradan geçer. Çukur kenarı küpü yok olursa altındaki zemin hücresi de kırılır.
  _kill(v, silent = false) {
    if (!v.active) return;
    v.active = false;
    this.notifySupportLost(v.x, v.y, v.z, 1.4);
    if (v.groundCell === undefined) {
      this.destroyedVoxels++;
      // Sandviç duvar/döşeme kırıldığında boyalıysa sprey boya renginde, değilse tahta/beton kırıntısı çıksın
      if (!silent && this.particleSystem?.emit && (this.destroyedVoxels % 3 === 0)) {
        const pt = new THREE.Vector3(v.x, v.y, v.z);
        if (v.paintColor != null) {
          this.particleSystem.emit(pt, 3, v.paintColor, 3.4);
        } else {
          this.particleSystem.emit(pt, 2, v.type === 39 ? 0x64748b : (v.type === 40 ? 0xe5d3b3 : 0xf8fafc), 3.2);
          this.particleSystem.emit(pt, 2, 0x9c6638, 2.8);
        }
      }
      this.collapse.queue(v); // bağlantısı kopan parçalar düşer
      if (this.mallFountains && this.mallFountains.length) {
        const vk = `${v.ix},${v.iy},${v.iz}`;
        for (let fi = 0; fi < this.mallFountains.length; fi++) {
          const mf = this.mallFountains[fi];
          if (mf.onVoxelRemoved) mf.onVoxelRemoved(vk, v);
        }
      }
      if (!silent) this.notifyBuildingDamage(v.x, v.z, 1);
      return;
    }
    // Kenar küpünün diğer sırası ve altındaki üst katman hücresi birlikte gider
    const t = this.terrain;
    const idx = v.groundCell;
    const rows = Math.round((GROUND_Y - BEDROCK_Y) / VOXEL_SIZE);
    const iy0 = Math.round(t.bedYIdx(idx) / VOXEL_SIZE);
    for (let k = 0; k < rows; k++) {
      const sib = this.voxels.get(`${v.ix},${iy0 + k},${v.iz}`);
      if (sib && sib.active && sib !== v) {
        sib.active = false;
        this._hideVoxel(sib);
        if (this.dynamicDebris.length < this.maxDynamicDebris && Math.random() > 0.5) {
          this.spawnLooseVoxel(sib.x, sib.y, sib.z, sib.type, { x: sib.x, y: sib.y - 1, z: sib.z }, 0.5, 1, 40);
        }
      }
    }
    if (t.breakCell(idx)) this._materializeRim([idx]);
  }

  // Üst katmanı kır: hücreleri dokudan sil, parçaları fırlat, çukur kenarlarını çiz.
  // Alt katmana (taban kayası) dokunmaz.
  breakGround(center, radius, force = 200) {
    const broken = this.terrain.breakInSphere(center, radius);
    if (broken.length === 0) return 0;

    this._materializeRim(broken.map(h => h.idx));

    // Kırık parçalar: bir kısmı fırlayan küp olur (alan küçük küplerle dolu, hepsini fiziğe sokma)
    broken.forEach(h => {
      if (this.dynamicDebris.length >= this.maxDynamicDebris) return;
      if (Math.random() > 0.3) return;
      const dist = Math.hypot(h.x - center.x, h.z - center.z);
      this.spawnLooseVoxel(h.x, this.terrain.topYAt(h.x, h.z) + 0.05, h.z, h.mat, center, dist, radius, force);
    });
    return broken.length;
  }

  // TEARDOWN PATLAMA & OYUK AÇMA MOTORU (Hole Carving & Destruction)
  explode(blastPos, blastRadius, force) {
    if (this.damSystem) {
      this.damSystem.onDamDamage(blastPos, blastRadius + 1.5);
      this.damSystem.hitPuddle(blastPos, blastRadius, false);
    }
    const r2 = blastRadius * blastRadius;
    const dummy = new THREE.Object3D();
    dummy.scale.set(0, 0, 0); // Görünmez yapmak için boyutu sıfırla
    dummy.updateMatrix();

    let removedCount = 0;
    const tntChainPositions = [];

    // Suya yakın patlama: su sütunu; yakındaki oyuncu itilir
    if (blastPos.y < 2 && !this.terrain.isLand(blastPos.x, blastPos.z) && this.particleSystem.createSplash) {
      this.particleSystem.createSplash(new THREE.Vector3(blastPos.x, -0.15, blastPos.z), Math.min(5, blastRadius / 1.2));
      sound.playSplash && sound.playSplash();
    }
    if (this.onBlast) this.onBlast(blastPos, blastRadius, force);

    // Patlama yakınındaki NPC'ler vurulur
    if (this.npcs) this.npcs.hitSphere(blastPos, blastRadius);
    if (this.planes) this.planes.hitSphere(blastPos, blastRadius);
    if (this.cars) this.cars.hitSphere(blastPos, blastRadius);
    this.doors.explode(blastPos, blastRadius);    // yakındaki kapılar kırılır
    if (window._storyManager) window._storyManager.checkSphereHit(blastPos, blastRadius * 1.5);
    if (this.homeTV) this.homeTV.hitSphere(blastPos, blastRadius);   // yakındaki TV ekranı kırılır ve kararır
    if (this.smartTVs && this.smartTVs.length) {
      for (let i = 0; i < this.smartTVs.length; i++) this.smartTVs[i].hitSphere(blastPos, blastRadius);
    }
    if (this.breakableMenus && this.breakableMenus.length) {
      for (let i = 0; i < this.breakableMenus.length; i++) {
        const bm = this.breakableMenus[i];
        if (bm && !bm.broken && bm.box && bm.box.distanceToPoint(blastPos) <= blastRadius) bm.hitAt(blastPos);
      }
    }
    if (this.breakableLights && this.breakableLights.length) {
      for (let i = 0; i < this.breakableLights.length; i++) {
        const bl = this.breakableLights[i];
        if (bl && !bl.dead && bl.box && bl.box.distanceToPoint(blastPos) <= blastRadius) bl.hitAt(blastPos);
      }
    }
    if (this.props) this.props.impulse(blastPos, blastRadius, force);   // yakındaki eşyalar savrulur
    if (this.bridge) this.bridge.hitSphere(blastPos, blastRadius);   // köprü iplerini koparır
    if (this.collapse?.damageChunkAt) this.collapse.damageChunkAt(blastPos, blastRadius, (force || 100) * 0.02);
    if (this.megaHighway) this.megaHighway.damageAt(blastPos, blastRadius, force);
    if (this.siteManager?.damageLightAt) this.siteManager.damageLightAt(blastPos, blastRadius);
    if (this.siteManager?.damageGateAt) this.siteManager.damageGateAt(blastPos, blastRadius, (force || 100) * 0.4);
    if (this.basketballCourt?.damageFenceAt) this.basketballCourt.damageFenceAt(blastPos, blastRadius, (force || 100) * 0.5);
    if (this.switches?.damageLampAt) this.switches.damageLampAt(blastPos, blastRadius);
    if (this.siteManager?.damageElevator) this.siteManager.damageElevator(blastPos, (force || 100) * 0.35, blastPos);
    if (this.airportManager?.damageAirlinerAt) this.airportManager.damageAirlinerAt(blastPos, blastRadius);
    if (this.airportManager?.damageAt) this.airportManager.damageAt(blastPos, blastRadius + 0.8, Math.max(55, (force || 150) * 0.48));
    this.damageDestructibles(blastPos, blastRadius + 0.6, Math.max(45, (force || 150) * 0.45));
    if (this.traffic?.hitSignsInSphere) this.traffic.hitSignsInSphere(blastPos, blastRadius * 1.15);
    if (this.streetDetails?.damageInSphere) this.streetDetails.damageInSphere(blastPos, blastRadius);

    // Zemin üst katmanını kır (taban kayası etkilenmez)
    const groundBroken = this.breakGround(blastPos, blastRadius, force);

    // Patlama yarıçapındaki ızgara koordinat sınırları
    const minIx = Math.floor((blastPos.x - blastRadius) / VOXEL_SIZE);
    const maxIx = Math.ceil((blastPos.x + blastRadius) / VOXEL_SIZE);
    const minIy = Math.floor((blastPos.y - blastRadius) / VOXEL_SIZE);
    const maxIy = Math.ceil((blastPos.y + blastRadius) / VOXEL_SIZE);
    const minIz = Math.floor((blastPos.z - blastRadius) / VOXEL_SIZE);
    const maxIz = Math.ceil((blastPos.z + blastRadius) / VOXEL_SIZE);

    const affectedMeshes = new Set();

    for (let ix = minIx; ix <= maxIx; ix++) {
      const vx = ix * VOXEL_SIZE;
      const dx = vx - blastPos.x;
      if (dx * dx > r2) continue;
      for (let iy = minIy; iy <= maxIy; iy++) {
        const vy = iy * VOXEL_SIZE + VOXEL_SIZE / 2;
        const dy = vy - blastPos.y;
        const dxy2 = dx * dx + dy * dy;
        if (dxy2 > r2) continue;
        for (let iz = minIz; iz <= maxIz; iz++) {
          const vz = iz * VOXEL_SIZE;
          const dz = vz - blastPos.z;
          if (dxy2 + dz * dz > r2) continue;
          const v = this.getVoxel(ix, iy, iz);
          if (!v || !v.active) continue;
          if (v.type.isVaultIron && blastRadius < 3.2) continue;
          if (this._removeVoxel(v, dummy, affectedMeshes)) {
            removedCount++;
            if (v.type.isTNT) {
              tntChainPositions.push(new THREE.Vector3(v.x, v.y, v.z));
            }
          }
        }
      }
    }

    // Toplu tek seferde GPU güncellemesi (stutter / anlık takılmayı sıfırlar)
    for (const m of affectedMeshes) {
      m.instanceMatrix.needsUpdate = true;
    }
    if (this.microVoxels) {
      const allowVault = blastRadius >= 3.2;
      this.microVoxels.carveExistingInSphere(blastPos, blastRadius + 0.14, allowVault, false);
      const rimPad = blastRadius <= 2.4 ? 0.52 : 0.42;
      const rimR2Max = (blastRadius + rimPad) * (blastRadius + rimPad);
      const rimCap = blastRadius <= 2.4 ? 180 : 140;
      let rimCount = 0;
      for (let ix = minIx - 1; ix <= maxIx + 1 && rimCount < rimCap; ix++) {
        for (let iy = minIy - 1; iy <= maxIy + 1 && rimCount < rimCap; iy++) {
          for (let iz = minIz - 1; iz <= maxIz + 1 && rimCount < rimCap; iz++) {
            const v = this.getVoxel(ix, iy, iz);
            if (!v || !v.active || (v.type.isVaultIron && !allowVault)) continue;
            const d2 = (v.x - blastPos.x) ** 2 + (v.y - blastPos.y) ** 2 + (v.z - blastPos.z) ** 2;
            if (d2 > r2 && d2 <= rimR2Max) {
              const noMicro = !v.type || v.type.transparent || v.type.isGlass || !!v.type.emissive || v.type.isLamp;
              if (noMicro) continue;
              if (this._removeVoxel(v, dummy, affectedMeshes)) {
                this.microVoxels.subdivideAndCarve(v, blastPos, blastRadius + 0.16);
                rimCount++;
              }
            }
          }
        }
      }
      for (const m of affectedMeshes) m.instanceMatrix.needsUpdate = true;
    }


    // Skor ve ses
    removedCount += groundBroken;
    if (removedCount > 0 && this.onScoreGain) {
      const score = Math.max(1, Math.round(removedCount * 12 / VOLUME_RATIO));
      this.onScoreGain(score, `+${score} VOXEL PARÇALANDI!`);
    }

    // Zincirleme TNT patlamalarını tetikle (1,5 m'lik kümelere göre tek patlama)
    const tntClusters = this._clusterPositions(tntChainPositions);
    if (tntClusters.length > 0) {
      tntClusters.forEach((pos, idx) => {
        setTimeout(() => {
          sound.playTNTExplosion();
          this.particleSystem.createExplosion(pos, 8, 0xef4444);
          this.explode(pos, 5.0, 320);
        }, 100 + idx * 60 + Math.random() * 80);
      });
    }

    return removedCount;
  }

  // Yakın pozisyonları tek noktaya indirger (yüzlerce küçük TNT küpü = tek patlama)
  _clusterPositions(list, cell = 1.5) {
    const seen = new Map();
    list.forEach(p => {
      const key = `${Math.floor(p.x / cell)},${Math.floor(p.y / cell)},${Math.floor(p.z / cell)}`;
      if (!seen.has(key)) seen.set(key, p);
    });
    return Array.from(seen.values());
  }

  // Çekiç yere vurdu: küçük bir alanda üst katman kırılır (alt katman kırılmaz)
  hammerGround(point) {
    const n = this.breakGround(point, 0.7, 60);
    if (n > 0) {
      sound.playHammerHit();
      if (this.onScoreGain) this.onScoreGain(Math.max(1, Math.round(n * 10 / VOLUME_RATIO)), '+ZEMİN KIRILDI');
    }
    return n;
  }

  // TEARDOWN ÇEKİÇ VURUŞU (Maddesine göre az hasar veren darbe)
  hammerHit(hitPoint, hammerPower = 1.0) {
    if (this.damSystem) {
      this.damSystem.onDamDamage(hitPoint, 1.4);
      this.damSystem.hitPuddle(hitPoint, 1.1, false);
    }
    if (this.megaHighway) this.megaHighway.damageAt(hitPoint, 1.4, 35 * hammerPower);
    if (this.switches?.damageLampAt) this.switches.damageLampAt(hitPoint, 1.35);
    if (this.breakableMenus && this.breakableMenus.length) {
      for (let i = 0; i < this.breakableMenus.length; i++) {
        const bm = this.breakableMenus[i];
        if (bm && !bm.broken && bm.box && bm.box.distanceToPoint(hitPoint) <= 1.45) bm.hitAt(hitPoint);
      }
    }
    if (this.breakableLights && this.breakableLights.length) {
      for (let i = 0; i < this.breakableLights.length; i++) {
        const bl = this.breakableLights[i];
        if (bl && !bl.dead && bl.box && bl.box.distanceToPoint(hitPoint) <= 1.45) bl.hitAt(hitPoint);
      }
    }
    if (this.siteManager?.damageGateAt) this.siteManager.damageGateAt(hitPoint, 1.35, 35 * hammerPower);
    if (this.basketballCourt?.damageFenceAt) this.basketballCourt.damageFenceAt(hitPoint, 1.5, 40 * hammerPower);
    if (this.streetDetails?.damageInSphere) this.streetDetails.damageInSphere(hitPoint, 1.1);
    if (this.airportManager?.damageAt) this.airportManager.damageAt(hitPoint, 1.35, 38 * hammerPower);
    const destHitH = this.damageDestructibles(hitPoint, 1.15, 36 * hammerPower);
    const dummy = new THREE.Object3D();
    dummy.scale.set(0, 0, 0);
    dummy.updateMatrix();

    // Çekiç vuruşu dar bir alana vurur (~0.65m)
    const hitRadius = 0.95; // metre (eski küp boyutuna göre ayarlı)
    const r2 = hitRadius * hitRadius;

    let removedCount = 0;
    const candidates = [];

    const minIx = Math.floor((hitPoint.x - hitRadius) / VOXEL_SIZE);
    const maxIx = Math.ceil((hitPoint.x + hitRadius) / VOXEL_SIZE);
    const minIy = Math.floor((hitPoint.y - hitRadius) / VOXEL_SIZE);
    const maxIy = Math.ceil((hitPoint.y + hitRadius) / VOXEL_SIZE);
    const minIz = Math.floor((hitPoint.z - hitRadius) / VOXEL_SIZE);
    const maxIz = Math.ceil((hitPoint.z + hitRadius) / VOXEL_SIZE);

    for (let ix = minIx; ix <= maxIx; ix++) {
      for (let iy = minIy; iy <= maxIy; iy++) {
        for (let iz = minIz; iz <= maxIz; iz++) {
          const v = this.getVoxel(ix, iy, iz);
          if (!v || !v.active) continue;

          const dx = v.x - hitPoint.x;
          const dy = v.y - hitPoint.y;
          const dz = v.z - hitPoint.z;
          const distSq = dx * dx + dy * dy + dz * dz;

          if (distSq <= r2) {
            candidates.push({ v, distSq });
          }
        }
      }
    }

    if (candidates.length === 0) {
      if (this.microVoxels) {
        const mc = this.microVoxels.carveExistingInSphere(hitPoint, 0.36 * hammerPower, false, false, true);
        if (mc > 0) {
          sound.playHammerHit();
          return { success: true, removedCount: 1, material: PALETTE.WOOD };
        }
        if (this.microVoxels.hasHardCellInSphere(hitPoint, 0.42)) {
          sound.playIronHit();
          if (this.particleSystem?.createMetalSparks) this.particleSystem.createMetalSparks(hitPoint, null, 10);
          return { success: false, broken: false, reason: 'hard' };
        }
      }
      if (destHitH > 0) {
        sound.playHammerHit();
        return { success: true, removedCount: destHitH, material: PALETTE.CONCRETE };
      }
      return null;
    }

    // En yakından başlayarak sırala
    candidates.sort((a, b) => a.distSq - b.distSq);

    const hitVoxel = candidates[0].v;
    const hitMaterial = hitVoxel.type;

    // TUĞLA: Balyoz tuğlayı tamamen yıkamaz, sadece yüzeyde çatlak oluşturur (max 2 aşama)
    if (hitMaterial.isBrick || hitMaterial.id === PALETTE.BRICK.id) {
      hitVoxel._crackHits = (hitVoxel._crackHits || 0) + 1;
      if (hitVoxel._crackHits <= 2) {
        this._spawnCrackDecal(hitVoxel, hitPoint, hitVoxel._crackHits);
        if (this.particleSystem?.createVoxelImpact) {
          this.particleSystem.createVoxelImpact(hitPoint, null, hitMaterial, 5);
        }
        sound.playHammerHit();
      } else {
        if (this.particleSystem?.createVoxelImpact) {
          this.particleSystem.createVoxelImpact(hitPoint, null, hitMaterial, 2);
        }
        sound.playIronHit();
      }
      return { success: false, cracked: true, broken: false, material: hitMaterial, reason: 'brick_crack' };
    }

    // DIŞ CEPHE KATMANI: Binaların dış kaplaması (beton/taş/terakota/gri dahil) balyozla kırılıp alttaki tuğla açığa çıkarılabilir!
    // Ancak TUĞLA (crack-only), DEMİR, KASA ÇELİĞİ ve BEYAZ HARÇ çekiçle kırılmaz.
    const isBreakableOuter = !!(hitVoxel.isOuterFacade && !hitMaterial.isIron && !hitMaterial.isVaultIron && !hitMaterial.isBrick && !hitMaterial.isAdhesive);

    // 2. MADDE: DEMİR / BETON / TAŞ / BEYAZ HARÇ - Çekiçle kırılamaz, kıvılcım ve sert ses!
    if (hitMaterial.isIron || (!isBreakableOuter && hitMaterial.canBreakWithHammer === false)) {
      sound.playIronHit();
      if (this.particleSystem?.createMetalSparks) {
        this.particleSystem.createMetalSparks(hitPoint, null, 14);
      } else if (this.particleSystem?.createVoxelImpact) {
        this.particleSystem.createVoxelImpact(hitPoint, null, hitMaterial, 6);
      }
      return { success: false, broken: false, material: hitMaterial, reason: 'iron' };
    }

    const hardness = MATERIAL_HARDNESS[hitMaterial.id] || 1.0;

    // Gerçekçi Teardown Kırılma Tozu ve Kıymık Fışkırması
    if (this.particleSystem?.createVoxelImpact) {
      this.particleSystem.createVoxelImpact(hitPoint, null, hitMaterial, 8);
    }

    // 1. MADDE: TAHTA ve dış cephe kaplaması - Çekiçle kırılabilir (tuğla ve harç korunur)
    const maxBreak = Math.max(1, Math.round((5 * hammerPower * VOLUME_RATIO) / hardness));
    const affectedHammerMeshes = new Set();
    if (this.microVoxels) {
      const mCarved = this.microVoxels.carveExistingInSphere(hitPoint, 0.36 * hammerPower, false, false, true);
      for (let i = 0; i < Math.min(candidates.length, 4); i++) {
        const cv = candidates[i].v;
        const cvOuter = !!(cv.isOuterFacade && !cv.type.isIron && !cv.type.isVaultIron && !cv.type.isBrick && !cv.type.isAdhesive);
        if (cv.type.isBrick || cv.type.isAdhesive || cv.type.isIron || (!cvOuter && cv.type.canBreakWithHammer === false)) continue;
        if (this._removeVoxel(cv, dummy, affectedHammerMeshes)) {
          const noMicro = !cv.type || cv.type.transparent || cv.type.isGlass || !!cv.type.emissive || cv.type.isLamp;
          if (!noMicro) this.microVoxels.subdivideAndCarve(cv, hitPoint, 0.36 * hammerPower);
          removedCount++;
        }
      }
      if (mCarved > 0) removedCount = Math.max(removedCount, 1);
    } else {
      for (let i = 0; i < Math.min(candidates.length, maxBreak); i++) {
        const cv = candidates[i].v;
        const cvOuter = !!(cv.isOuterFacade && !cv.type.isIron && !cv.type.isVaultIron && !cv.type.isBrick && !cv.type.isAdhesive);
        if (cv.type.isBrick || cv.type.isAdhesive || cv.type.isIron || (!cvOuter && cv.type.canBreakWithHammer === false)) continue;
        if (this._removeVoxel(cv, dummy, affectedHammerMeshes)) {
          removedCount++;
        }
      }
    }
    for (const m of affectedHammerMeshes) {
      m.instanceMatrix.needsUpdate = true;
    }


    // Tahta kırılınca ahşap kırılma sesi, diğerlerinde standart darbe sesi
    if (hitMaterial.isWood) {
      sound.playWoodHit();
    } else {
      sound.playHammerHit();
    }

    // TNT var ise patlat
    if (hitMaterial.isTNT) {
      setTimeout(() => {
        sound.playTNTExplosion();
        this.particleSystem.createExplosion(hitPoint, 8, 0xef4444);
        this.explode(hitPoint, 5.0, 320);
      }, 80);
    }

    if (removedCount > 0 && this.onScoreGain) {
      const score = Math.max(1, Math.round(removedCount * 10 / VOLUME_RATIO));
      this.onScoreGain(score, `+${score} ÇEKİÇ (${hitMaterial.name})`);
    }

    return { success: true, removedCount, material: hitMaterial };
  }

  // TABANCA & TÜFEK VURUŞU — Tüm ateşli silahlar 6x küçük mini-voksel delikleri oyar
  gunHit(hitPoint, gunPower = 1.0, radius = 1.25) {
    if (this.damSystem) {
      this.damSystem.onDamDamage(hitPoint, radius + 0.8);
      this.damSystem.hitPuddle(hitPoint, Math.max(0.8, radius * 0.8), false);
    }
    if (this.megaHighway) this.megaHighway.damageAt(hitPoint, radius + 0.5, 45 * gunPower);
    if (this.siteManager?.damageLightAt) this.siteManager.damageLightAt(hitPoint, radius + 0.6);
    if (this.siteManager?.damageElevator) this.siteManager.damageElevator(hitPoint, 18 * gunPower, hitPoint);
    if (this.streetDetails?.damageInSphere) this.streetDetails.damageInSphere(hitPoint, Math.max(0.55, radius * 0.7));
    if (this.airportManager?.damageAt) this.airportManager.damageAt(hitPoint, Math.max(1.0, radius), 28 * gunPower);
    const destHitG = this.damageDestructibles(hitPoint, Math.max(0.85, radius), 28 * gunPower);
    const dummy = new THREE.Object3D();
    dummy.scale.set(0, 0, 0);
    dummy.updateMatrix();

    const baseHoleR = Math.min(0.34, Math.max(0.15, 0.16 * Math.sqrt(gunPower) + 0.06));
    const hitRadius = Math.max(radius, baseHoleR + VOXEL_SIZE * 0.65); // metre
    const r2 = hitRadius * hitRadius;
    const h = VOXEL_SIZE * 0.5;

    const candidates = [];
    const minIx = Math.floor((hitPoint.x - hitRadius) / VOXEL_SIZE);
    const maxIx = Math.ceil((hitPoint.x + hitRadius) / VOXEL_SIZE);
    const minIy = Math.floor((hitPoint.y - hitRadius) / VOXEL_SIZE);
    const maxIy = Math.ceil((hitPoint.y + hitRadius) / VOXEL_SIZE);
    const minIz = Math.floor((hitPoint.z - hitRadius) / VOXEL_SIZE);
    const maxIz = Math.ceil((hitPoint.z + hitRadius) / VOXEL_SIZE);

    for (let ix = minIx; ix <= maxIx; ix++) {
      for (let iy = minIy; iy <= maxIy; iy++) {
        for (let iz = minIz; iz <= maxIz; iz++) {
          const v = this.getVoxel(ix, iy, iz);
          if (!v || !v.active) continue;
          const cx = Math.max(v.x - h, Math.min(hitPoint.x, v.x + h));
          const cy = Math.max(v.y - h, Math.min(hitPoint.y, v.y + h));
          const cz = Math.max(v.z - h, Math.min(hitPoint.z, v.z + h));
          const boxDistSq = (cx - hitPoint.x) ** 2 + (cy - hitPoint.y) ** 2 + (cz - hitPoint.z) ** 2;
          const distSq = (v.x - hitPoint.x) ** 2 + (v.y - hitPoint.y) ** 2 + (v.z - hitPoint.z) ** 2;
          if (distSq <= r2 || boxDistSq <= (baseHoleR + 0.06) ** 2) {
            candidates.push({ v, distSq, boxDistSq });
          }
        }
      }
    }

    if (candidates.length === 0) {
      if (this.microVoxels) {
        const mc = this.microVoxels.carveExistingInSphere(hitPoint, baseHoleR, false, false);
        if (mc > 0) {
          sound.playHammerHit();
          return { success: true, removedCount: 1, material: PALETTE.CONCRETE };
        }
      }
      if (destHitG > 0) {
        sound.playHammerHit();
        return { success: true, removedCount: destHitG, material: PALETTE.CONCRETE };
      }
      return null;
    }
    candidates.sort((a, b) => (a.boxDistSq - b.boxDistSq) || (a.distSq - b.distSq));

    const hitMaterial = candidates[0].v.type;
    let removedCount = 0;

    // Gerçekçi kurşun darbesi tozu (kaba küp kutuları yere saçılmaz)
    if (this.particleSystem?.createBulletImpactDust) {
      this.particleSystem.createBulletImpactDust(hitPoint, null, hitMaterial);
    } else if (this.particleSystem?.createVoxelImpact) {
      this.particleSystem.createVoxelImpact(hitPoint, null, hitMaterial, 7);
    }

    if (hitMaterial.isLamp) {
      // Lamba vokseli (mağaza / koridor / sokak lambası): tek atışta hemen söner ve kırılır!
      const affectedLampMeshes = new Set();
      for (let i = 0; i < candidates.length; i++) {
        const cv = candidates[i].v;
        if (cv.type && cv.type.isLamp) {
          if (this._removeVoxel(cv, dummy, affectedLampMeshes)) removedCount++;
          if (this.lamps && this.lamps.length) {
            for (let li = 0; li < this.lamps.length; li++) {
              const l = this.lamps[li];
              if (!l.dead && (l.x - cv.x) ** 2 + (l.y - cv.y) ** 2 + (l.z - cv.z) ** 2 < 2.2) l.dead = true;
            }
          }
        }
      }
      for (const m of affectedLampMeshes) m.instanceMatrix.needsUpdate = true;
      if (this.particleSystem?.createSpark) this.particleSystem.createSpark(hitPoint);
      if (this.particleSystem?.createMetalSparks) this.particleSystem.createMetalSparks(hitPoint, null, 8);
      sound.playGlassBreak && sound.playGlassBreak();
      return { success: true, removedCount, material: hitMaterial };
    } else if (hitMaterial.isVaultIron) {
      // Kasa Çeliği (Banka kasa duvarı/kubbesi): kurşunla ASLA kırılmaz, sadece kıvılcım çıkarır!
      sound.playIronHit();
      if (this.particleSystem?.createMetalSparks) {
        this.particleSystem.createMetalSparks(hitPoint, null, 14);
      }
      return { success: false, removedCount: 0, material: hitMaterial };
    } else if (hitMaterial.isIron) {
      // Demir: mikro-voksel hassasiyetiyle küçük kurşun deliği oyar ve kıvılcım çıkarır
      const affectedGunMeshes = new Set();
      if (this.microVoxels) {
        const ironR = Math.min(0.25, Math.max(0.12, 0.12 * Math.sqrt(gunPower) + 0.05));
        const mCarved = this.microVoxels.carveExistingInSphere(hitPoint, ironR, false, false);
        const ironLimit = Math.min(candidates.length, Math.max(2, Math.round(gunPower * 2.5)));
        for (let i = 0; i < ironLimit; i++) {
          if (candidates[i].boxDistSq > (ironR + 0.05) ** 2 && i > 0) break;
          const cv = candidates[i].v;
          if (this._removeVoxel(cv, dummy, affectedGunMeshes)) {
            const noMicro = !cv.type || cv.type.transparent || cv.type.isGlass || !!cv.type.emissive || cv.type.isLamp;
            if (!noMicro) this.microVoxels.subdivideAndCarve(cv, hitPoint, ironR);
            removedCount++;
          }
        }
        if (mCarved > 0) removedCount = Math.max(removedCount, 1);
      } else {
        const ironBreak = Math.max(1, Math.round(gunPower * 1.5 * VOLUME_RATIO));
        for (let i = 0; i < Math.min(candidates.length, ironBreak); i++) {
          if (this._removeVoxel(candidates[i].v, dummy, affectedGunMeshes)) removedCount++;
        }
      }
      for (const m of affectedGunMeshes) m.instanceMatrix.needsUpdate = true;
      sound.playIronHit();
      if (this.particleSystem?.createMetalSparks) {
        this.particleSystem.createMetalSparks(hitPoint, null, 10);
      }
    } else {
      // Tahta, tuğla ve beton: tabanca dahil tüm silahlar 6x küçük mini-küp deliği açar!
      const hardness = MATERIAL_HARDNESS[hitMaterial.id] || 1.0;
      const holeR = Math.min(0.34, Math.max(0.15, (0.16 * Math.sqrt(gunPower) + 0.06) / Math.max(0.75, Math.pow(hardness, 0.25))));
      const affectedGunMeshes = new Set();
      if (this.microVoxels) {
        const mCarved = this.microVoxels.carveExistingInSphere(hitPoint, holeR, false, false);
        const subLimit = Math.min(candidates.length, Math.max(4, Math.round(6 * gunPower)));
        for (let i = 0; i < subLimit; i++) {
          if (candidates[i].boxDistSq > (holeR + 0.06) ** 2 && i > 0) break;
          const cv = candidates[i].v;
          if (this._removeVoxel(cv, dummy, affectedGunMeshes)) {
            const noMicro = !cv.type || cv.type.transparent || cv.type.isGlass || !!cv.type.emissive || cv.type.isLamp;
            if (!noMicro) this.microVoxels.subdivideAndCarve(cv, hitPoint, holeR);
            removedCount++;
          }
        }
        if (mCarved > 0) removedCount = Math.max(removedCount, 1);
      } else {
        const maxBreak = Math.max(2, Math.round((12 * gunPower * VOLUME_RATIO) / hardness));
        for (let i = 0; i < Math.min(candidates.length, maxBreak); i++) {
          if (this._removeVoxel(candidates[i].v, dummy, affectedGunMeshes)) removedCount++;
        }
      }
      for (const m of affectedGunMeshes) m.instanceMatrix.needsUpdate = true;
      if (hitMaterial.isWood) sound.playWoodHit();
      else sound.playHammerHit();

      if (hitMaterial.isTNT) {
        setTimeout(() => {
          sound.playTNTExplosion();
          this.particleSystem.createExplosion(hitPoint, 8, 0xef4444);
          this.explode(hitPoint, 5.0, 320);
        }, 80);
      }
    }

    if (removedCount > 0 && this.onScoreGain) {
      const score = Math.max(1, Math.round(removedCount * 15 / VOLUME_RATIO));
      this.onScoreGain(score, `+${score} KURŞUN (${hitMaterial.name})`);
    }
    return { success: true, removedCount, material: hitMaterial };
  }

  // IŞIN KILICI: noktadaki yarıçap içinde her malzemeyi (demir dahil) keser
  // push (isteğe bağlı): kopan küplere verilecek hız vektörü (ör. dönen bıçağın o noktadaki hareketi)
  // stats (isteğe bağlı): { skipIron } verilirse demir küpler kesilmez (stats.hitIron = true olur); kesilen küplerin
  // toplam sertliği stats.cost'a eklenir (hızlı araç çarpışmasında momentum kaybını hesaplamak için)
  sweepCut(point, radius, push = null, stats = null) {
    if (this.damSystem) {
      this.damSystem.onDamDamage(point, radius + 1.2);
      this.damSystem.hitPuddle(point, radius + 0.5, !!(stats?.heat || stats?.silent));
    }
    if (this.bridge) this.bridge.hitSphere(point, radius, push);   // köprü ipleri kesilir
    if (this.megaHighway) this.megaHighway.damageAt(point, radius + 0.6, 80);
    if (this.streetDetails?.damageInSphere) this.streetDetails.damageInSphere(point, radius + 0.25);
    if (this.airportManager?.damageAt) this.airportManager.damageAt(point, radius + 0.65, 55);
    this.damageDestructibles(point, radius + 0.45, 55);
    const r2 = radius * radius;
    const h = VOXEL_SIZE * 0.5;
    const pad = radius + h + 0.16;
    const allowVault = !!(stats && stats.allowVault);
    const silent = !!(stats && stats.silent);
    let removed = 0;
    let tnt = null;

    if (this.microVoxels) {
      const mCarved = this.microVoxels.carveExistingInSphere(point, radius, allowVault, false);
      if (mCarved > 0) removed += Math.max(1, Math.round(mCarved / 18));
    }

    const dummy = new THREE.Object3D();
    dummy.scale.set(0, 0, 0);
    dummy.updateMatrix();
    const affectedMeshes = new Set();
    let partialSubCount = 0;
    const partialCap = radius > 1.5 ? 64 : 120;

    const minIx = Math.floor((point.x - pad) / VOXEL_SIZE), maxIx = Math.ceil((point.x + pad) / VOXEL_SIZE);
    const minIy = Math.floor((point.y - pad) / VOXEL_SIZE), maxIy = Math.ceil((point.y + pad) / VOXEL_SIZE);
    const minIz = Math.floor((point.z - pad) / VOXEL_SIZE), maxIz = Math.ceil((point.z + pad) / VOXEL_SIZE);
    for (let ix = minIx; ix <= maxIx; ix++) {
      const vx = ix * VOXEL_SIZE;
      const cx = Math.max(vx - h, Math.min(point.x, vx + h));
      const dxMin = point.x - cx;
      const dxMax = Math.max(Math.abs(point.x - (vx - h)), Math.abs(point.x - (vx + h)));
      if (dxMin * dxMin > r2) continue;
      for (let iy = minIy; iy <= maxIy; iy++) {
        const vy = iy * VOXEL_SIZE + h;
        const cy = Math.max(vy - h, Math.min(point.y, vy + h));
        const dyMin = point.y - cy;
        const dxyMin2 = dxMin * dxMin + dyMin * dyMin;
        if (dxyMin2 > r2) continue;
        const dyMax = Math.max(Math.abs(point.y - (vy - h)), Math.abs(point.y - (vy + h)));
        for (let iz = minIz; iz <= maxIz; iz++) {
          const vz = iz * VOXEL_SIZE;
          const cz = Math.max(vz - h, Math.min(point.z, vz + h));
          const dzMin = point.z - cz;
          if (dxyMin2 + dzMin * dzMin > r2) continue;
          const v = this.getVoxel(ix, iy, iz);
          if (!v || !v.active) continue;
          if (v.type.isVaultIron && !allowVault) {
            if (stats) stats.hitIron = true;
            continue;
          }
          if (stats) {
            const hd = MATERIAL_HARDNESS[v.type.id] ?? 1.0;
            if (hd === Infinity && stats.skipIron) { stats.hitIron = true; continue; }
            stats.cost = (stats.cost || 0) + (hd === Infinity ? 3 : hd);
          }
          const dzMax = Math.max(Math.abs(point.z - (vz - h)), Math.abs(point.z - (vz + h)));
          const maxDistSq = dxMax * dxMax + dyMax * dyMax + dzMax * dzMax;
          if (this._removeVoxel(v, dummy, affectedMeshes, silent)) {
            removed++;
            const noMicro = !v.type || v.type.transparent || v.type.isGlass || !!v.type.emissive || v.type.isLamp;
            if (this.microVoxels && !noMicro && maxDistSq > r2 * 0.65 && partialSubCount < partialCap) {
              this.microVoxels.subdivideAndCarve(v, point, radius);
              partialSubCount++;
            }
            if (v.type.isTNT && !tnt) tnt = new THREE.Vector3(v.x, v.y, v.z);
          }
        }
      }
    }
    for (const m of affectedMeshes) m.instanceMatrix.needsUpdate = true;

    if (tnt) {
      setTimeout(() => {
        sound.playTNTExplosion();
        this.particleSystem.createExplosion(tnt, 8, 0xef4444);
        this.explode(tnt, 5.0, 320);
      }, 90);
    }
    return removed;
  }

  // CYBORG LAZER KESİM (R tuşu) — Mikro-voksel hassasiyetiyle Ray-march kesim
  laserCut(startPos, direction, maxRange = 22) {
    let removedCount = 0;
    const step = VOXEL_SIZE * 0.6;
    const hitRadius = 0.36;

    for (let dist = 0.5; dist <= maxRange; dist += step) {
      const pos = startPos.clone().addScaledVector(direction, dist);
      if (this.doors) this.doors.hitSphere(pos, hitRadius + 0.4, 18, 'laser');
      if (this.siteManager?.damageElevator) this.siteManager.damageElevator(pos, 16, startPos);
      removedCount += this.sweepCut(pos, hitRadius, null, { allowVault: false });
    }

    if (removedCount > 0 && this.onScoreGain) {
      const score = Math.max(1, Math.round(removedCount * 20 / VOLUME_RATIO));
      this.onScoreGain(score, `+${score} LAZER KESİM!`);
    }
    return removedCount;
  }


  // scale (isteğe bağlı): döküntü küpünün büyüklük çarpanı (1 = 0.25 m; araç parçaları için daha büyük)
  spawnLooseVoxel(x, y, z, matType, blastCenter, dist, blastRadius, blastForce, push = null, scale = 1) {
    // Fizik küpleri kullanıcı isteğiyle tamamen kaldırıldı (sıfır GPU/CPU yükü)
    return;
  }

  // Yıkım Yüzdesi
  getDestructionPercentage() {
    if (this.totalInitialVoxels === 0) return 0;
    return Math.min(100, Math.round((this.destroyedVoxels / this.totalInitialVoxels) * 100));
  }

  // Döngü Güncellemesi
  update(dt, camPos = null) {
    this.terrain.flush();
    if (this.microVoxels) this.microVoxels.flush();
    this.collapse.update(dt);
    if (this.bridge) this.bridge.update(dt, camPos);
    if (this._supportLossQueue && this._supportLossQueue.length > 0) {
      const qList = this._supportLossQueue;
      this._supportLossQueue = [];
      for (let i = 0; i < qList.length; i++) {
        const s = qList[i];
        if (this.props && this.props.wakeInSphere) this.props.wakeInSphere(s.x, s.y, s.z, s.r);
        if (this.npcs && this.npcs.wakeLootInSphere) this.npcs.wakeLootInSphere(s.x, s.y, s.z, s.r);
        if (this.furniture && this.furniture.wakeInSphere) this.furniture.wakeInSphere(s.x, s.y, s.z, s.r);
      }
    }

    if (this.cityTiler) this.cityTiler.update(dt, camPos);

    // Minecraft Tarzı Chunk LOD & Distance Streaming: Sis sınırının ötesindeki chunk'ları çizimden çıkar
    // Oyuncu yaklaştıkça sisten yumuşakça yüklenir, uzaklaşınca geçici olarak silinir (0 kasma)
    this._cullTimer = (this._cullTimer || 0) + dt;
    if (this._cullTimer >= 0.06 && camPos && this.chunkMeshes.length > 0) {
      this._cullTimer = 0;
      const camX = camPos.x, camZ = camPos.z;
      const streamD = this.streamDist || CHUNK_STREAM_DIST;
      const outsideCore = camX < -1050 - streamD || camX > 600 + streamD || camZ < -550 - streamD || camZ > 510 + streamD;
      if (outsideCore) {
        if (!this._coreHidden) {
          this._coreHidden = true;
          for (let i = 0; i < this.chunkMeshes.length; i++) {
            const m = this.chunkMeshes[i];
            m.visible = false;
            m.castShadow = false;
          }
        }
      } else {
        this._coreHidden = false;
        const maxDistSq = streamD * streamD;
        const shadowD = this.shadowDist || 0;
        const shadowDistSq = shadowD * shadowD;
        const shadowsOn = !!this.shadowsEnabled && shadowD > 0;
        for (let i = 0; i < this.chunkMeshes.length; i++) {
          const m = this.chunkMeshes[i];
          const u = m.userData;
          if (!u || !u.center) continue;
          const dx = u.center.x - camX;
          const dz = u.center.z - camZ;
          const d2 = dx * dx + dz * dz;
          if (u.isLandmark) {
            const lmD = Math.max(streamD + 45, streamD * 1.5);
            m.visible = d2 <= lmD * lmD;
            m.castShadow = false;
            continue;
          }
          if (d2 > maxDistSq) {
            m.visible = false;
          } else {
            m.visible = true;
            if (!shadowsOn || u.isGround) {
              m.castShadow = false;
            } else if (u.isFoliage && !this.treeShadows) {
              m.castShadow = false;
            } else {
              m.castShadow = d2 < shadowDistSq;
            }
            m.receiveShadow = shadowsOn;
          }
        }
      }
      // Bina içi dekor objelerini (yatak, buzdolabı, kasa, tablo, lambalar) aktif şehir karosuna göre gizle/göster
      if (this.decor.length > 0) {
        const toff = this.cityTiler ? this.cityTiler.activeTileOffset : null;
        const dCamX = toff ? (camX - toff.x) : camX;
        const dCamZ = toff ? (camZ - toff.z) : camZ;
        const nearD = Math.min(34, Math.max(24, streamD * 0.34));
        const farD = Math.min(135, streamD + 12);
        const nearSq = nearD * nearD, farSq = farD * farD;
        for (let i = 0; i < this.decor.length; i++) {
          const o = this.decor[i];
          if (!o || o.isLight) continue;
          const u = o.userData;
          let ox = u._dx, oz = u._dz;
          if (ox === undefined) {
            ox = o.position.x;
            oz = o.position.z;
            if (ox === 0 && oz === 0 && o.children && o.children.length > 0) {
              let sx = 0, sz = 0, cnt = 0;
              for (let ci = 0; ci < o.children.length; ci++) {
                const cp = o.children[ci].position;
                if (cp && (cp.x !== 0 || cp.z !== 0)) { sx += cp.x; sz += cp.z; cnt++; }
              }
              if (cnt > 0) { ox = sx / cnt; oz = sz / cnt; u._dx = ox; u._dz = oz; }
            }
            if (o.isMesh && !u.dynamicDecor) {
              u._dx = ox; u._dz = oz;
              o.matrixAutoUpdate = false;
              o.updateMatrix();
            }
          }
          const dx = ox - dCamX, dz = oz - dCamZ;
          const vis = (dx * dx + dz * dz) <= (u.farDecor ? farSq : nearSq);
          if (o.visible !== vis) o.visible = vis;
        }
      }
    }
    for (let i = this.dynamicDebris.length - 1; i >= 0; i--) {
      const d = this.dynamicDebris[i];
      d.life -= dt;

      // Sağlam üst katmanın üstünde dur (fizik yalnız taban kayasını bilir; çukurlara serbestçe düşer)
      const b = d.body;
      const ty = this.terrain.topYAt(b.position.x, b.position.z);
      if (this.terrain.topIntactAt(b.position.x, b.position.z) &&
          b.position.y - VOXEL_SIZE / 2 < ty && b.position.y > ty - 0.5) {
        b.position.y = ty + VOXEL_SIZE / 2;
        if (b.velocity.y < 0) b.velocity.y *= -0.25;
        b.velocity.x *= 0.85;
        b.velocity.z *= 0.85;
      }

      // Su fiziği: suya düşen ağır parçalar hızla batar, su altında yok olur (kalıntı kalmaz)
      if (b.position.y < -0.85 && this.terrain.heightAt(b.position.x, b.position.z) === -Infinity) {
        if (!d.inWater) {
          d.inWater = true;
          if (this.particleSystem.createSplash) this.particleSystem.createSplash(new THREE.Vector3(b.position.x, -0.85, b.position.z), 0.6);
        }
        b.velocity.y = -5.0; // hızla dibe batar
        b.velocity.x *= 0.6;
        b.velocity.z *= 0.6;
        d.life = Math.min(d.life, 0.45); // suyun altına girince anında yok olsun
      }

      // Pozisyon ve rotasyonu Cannon fiziğiyle eşitle
      d.mesh.position.copy(d.body.position);
      d.mesh.quaternion.copy(d.body.quaternion);

      // Yerin altına düştüyse veya süresi bittiyse sil (ortak debrisGeo ve paylaşılan materyalleri bozmadan)
      if (d.life <= 0 || d.body.position.y < -5) {
        this.scene.remove(d.mesh);
        this.physicsWorld.removeBody(d.body);
        this.dynamicDebris.splice(i, 1);
      }
    }
  }

  // Tüm Dünyayı Temizle
  clear() {
    this.voxels.clear();
    this._disposeChunkMeshes();
    if (this.paintedMesh) {
      this.scene.remove(this.paintedMesh);
      this.paintedMesh.material?.map?.dispose?.();
      this.paintedMesh.material?.dispose?.();
      this.paintedMesh.dispose();
      this.paintedMesh = null;
      this._paintedCount = 0;
      this._paintFreeSlots = [];
    }
    if (this.streetDetails) {
      this.streetDetails.dispose();
      this.streetDetails = null;
    }
    this.terrain.clear();
    if (this.microVoxels) this.microVoxels.clear();
    this.collapse.clear();
    if (this.bridge) { this.bridge.dispose(); this.bridge = null; }
    if (this.damSystem) { this.damSystem.clear(); this.damSystem = null; }
    this.doors.clear();
    this.decor.forEach(o => { if (o.parent) o.parent.remove(o); o.traverse(m => { if (m.geometry && !m.userData?.sharedGeo) m.geometry.dispose(); }); });
    this.decor = [];

    // Uçuşan döküntüleri sil
    this.dynamicDebris.forEach(d => {
      this.scene.remove(d.mesh);
      this.physicsWorld.removeBody(d.body);
    });
    this.dynamicDebris = [];
    this.totalInitialVoxels = 0;
    this.destroyedVoxels = 0;
    this.fountains = [];
    this.lamps = [];
    this.trees = [];
    this.propSpawns = [];
    this.escalators = [];
    this.microVoxels = null;
    this.shelves = [];
    this.officeBuildings = [];
    this.residents = [];
    this.workers = [];
    this.warSoldiers = [];
    this.warSmokeEmitters = [];
    this.bosses = [];
    this.secretaries = [];
    this.guards = [];
    this.doctors = [];
    this.schoolChildren = [];
    this.bakkalKids = [];
    this.marketShoppers = [];
    this.carOwners = [];
    this.parkedCars = [];
    this.marketCats = [];
    this.dogs = [];
    this.policeActors = [];
    this.robberyZones = [];
    this.bankCurbs = [];
    this.showcaseNPCs = [];
    this.lootSpawns = [];
    this.marketEntries = [];
    this.frostedBuildings = [];
    this.glassWindows = [];
    this.breakableMenus = [];
    this.breakableLights = [];
    this.smartTVs = [];
    this.cinemas = [];
    this.bazaarInteractables = [];
    this.taxiDepot = null;
    this.bazaarManager = null;
    this.basketballCourt = null;
    this.diningVenues = [];
    this.gunShops = [];
    this.coffeehouses = [];
    this.coffeeManager = null;
    this.fallableSigns = [];
    this.mallPools = [];
    this.mallFountains = [];
    this.mexicanMusicZones = [];
    this.skylineWindows = null;
    this.noCityNPCs = false;
    if (this.siteManager && this.siteManager.reset) this.siteManager.reset();
    this.siteManager = null;
    if (this.megaHighway && this.megaHighway.dispose) this.megaHighway.dispose();
    this.megaHighway = null;
    if (this.cityTiler && this.cityTiler.dispose) this.cityTiler.dispose();
    this.cityTiler = null;
    if (this.microVoxels) this.microVoxels.clear();
    else this.microVoxels = new MicroVoxelSystem(this.scene);
    this.warSoldiers = [];
    this.destructibles = [];
    this._fallingDestructibles = [];
    this.villaElevator = null;
  }

  // AVM yürüyen merdiven animasyonu ve oyuncuyu/NPC'leri katlar arası akıcı taşıma (üzerine çıkınca çalışır!)
  updateEscalators(dt, character, npcs = null) {
    if (!this.escalators || !this.escalators.length) return;
    const pp = character?.mesh?.position;
    const body = character?.body;
    const npcList = npcs?.npcs;
    let movedCharThisFrame = false;

    for (let i = 0; i < this.escalators.length; i++) {
      const e = this.escalators[i];
      let occupied = false;

      if (body) {
        const feetY = body.position.y - 1.16;
        if (body.position.x >= e.minX - 1.1 && body.position.x <= e.maxX + 1.1 &&
            body.position.z >= e.minZ - 0.35 && body.position.z <= e.maxZ + 0.35 &&
            feetY >= e.yLow - 0.7 && feetY <= e.yHigh + 1.0) {
          occupied = true;
        }
      }
      if (!occupied && npcList) {
        for (let ni = 0; ni < npcList.length; ni++) {
          const n = npcList[ni];
          if (n.x >= e.minX - 0.9 && n.x <= e.maxX + 0.9 &&
              n.z >= e.minZ - 0.3 && n.z <= e.maxZ + 0.3 &&
              n.y >= e.yLow - 0.7 && n.y <= e.yHigh + 0.9) {
            occupied = true;
            break;
          }
        }
      }

      if (occupied) e.activeTimer = 7.5;
      else e.activeTimer = Math.max(0, (e.activeTimer || 0) - dt);

      const targetSpd = e.activeTimer > 0 ? 1.0 : 0.0;
      e.speedFactor = (e.speedFactor ?? 0) + (targetSpd - (e.speedFactor ?? 0)) * Math.min(1, dt * (occupied ? 4.5 : 1.8));
      e.tPhase = (e.tPhase || 0) + dt * 0.28 * e.speedFactor;
      if (e.animate) e.animate(dt, e);

      if (!body || movedCharThisFrame) continue;
      const feetY = body.position.y - 1.16;
      if (body.position.x >= e.minX && body.position.x <= e.maxX &&
          body.position.z >= e.minZ && body.position.z <= e.maxZ &&
          feetY >= e.yLow - 0.65 && feetY <= e.yHigh + 0.95) {
        const len = Math.max(0.5, e.len);
        const u = ((body.position.x - e.startX) * e.dirX + (body.position.z - e.startZ) * e.dirZ) / len;
        if (u >= -0.08 && u <= 1.04) {
          const speed = 2.65 * Math.max(0.35, e.speedFactor);
          const stepDist = speed * dt;
          const nextU = Math.max(0, Math.min(1.01, u + stepDist / len));
          const clampedU = Math.min(1, nextU);
          const rampFeetY = e.yStart + (e.yEnd - e.yStart) * clampedU;
          if (Math.abs(feetY - rampFeetY) < 1.15) {
            body.position.x += e.dirX * stepDist;
            body.position.z += e.dirZ * stepDist;
            body.position.y = rampFeetY + 1.16 + 0.04;
            character.vel.y = 0;
            character.isGrounded = true;
            if (pp) pp.set(body.position.x, body.position.y - 1.266875, body.position.z);
            movedCharThisFrame = true;
          }
        }
      }
    }
  }
}
