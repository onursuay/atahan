import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { VOXEL_SIZE } from './config.js';
import { sound } from './audio.js';
import { Kit } from './kit.js';

function _makeFacadeTex(bg, winCol, stripeCol, awningCol = null) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  if (!c || !c.getContext) return null;
  c.width = 128; c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 128, 256);
  for (let y = 16; y < 210; y += 22) {
    ctx.fillStyle = stripeCol;
    ctx.fillRect(0, y - 4, 128, 4);
    for (let x = 10; x < 116; x += 22) {
      ctx.fillStyle = winCol;
      ctx.fillRect(x, y, 14, 14);
    }
  }
  if (awningCol) {
    ctx.fillStyle = awningCol;
    ctx.fillRect(0, 214, 128, 12);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(8, 226, 112, 30);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(16, 232, 38, 20);
    ctx.fillRect(74, 232, 38, 20);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ─────────────────────────────────────────────────────────────────────────────
// 100× DEV METROPOL GENİŞLEMESİ & HAVADAKİ 8 ŞERİTLİ OTOYOL SİSTEMİ
//  • Tarayıcı dostu InstancedMesh mimarisi (binlerce ekstra bina, sıfır RAM çökmesi).
//  • KÖRFEZKENT (Batı) ve BOĞAZYAKA (Doğu) dışını saran devasa 100× metropol karaları.
//  • Şehirlerin üzerinden geçen, yıkılabilir ayaklı uzun havada otoyol:
//      - 4 şerit geliş + uzun orta beton bariyer + 4 şerit gidiş (sağdan akış)
//      - Ayaklar kırıldığında sadece desteksiz açıklık çöker, sonraki sağlam ayakta durur
//      - İleri sağa kıvrılan tek şeritli çıkış rampaları + "Bu şehre doğru..." üst tabelaları
//      - Akıcı, trafiksiz otoyol arabaları (+ çok nadiren sakin polis devriyesi)
// ─────────────────────────────────────────────────────────────────────────────

export const HWY_Z = 520;        // Haritanın tam ÖNÜNDE (Güneyde) ve şehrin ana bulvarına bağlı!
export const HWY_Y = 14.0;       // Havadaki tabliye yüksekliği
export const HWY_HALF_W = 16.0;  // Toplam 32m (4 şerit + orta bariyer + 4 şerit)
export const HWY_X0 = -4500;
export const HWY_X1 = 4500;
export const SPAN_LEN = 50;
export const GROUND_OUTER_Y = 0.5;

function _makeSignTexture(title, sub, bg = '#065f46') {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  if (!c || !c.getContext) return null;
  c.width = 512; c.height = 160;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 68);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(sub, 256, 118);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export class MegaHighwaySystem {
  constructor(scene, voxelWorld) {
    this.scene = scene;
    this.vw = voxelWorld;
    this.group = new THREE.Group();
    this.group.name = 'MegaHighwaySystem';

    this.landRects = [];     // Dış 100× metropol kara parçaları { x0, x1, z0, z1 }
    this.spans = [];         // 50m'lik modüler otoyol tabliyeleri
    this.pillars = [];       // Yıkılabilir beton destek ayakları
    this.collapsingSpans = [];
    this.ramps = [];         // Giriş ve tek şeritli ileri kıvrımlı çıkış rampaları
    this.hwyCars = [];       // Otoyolda akıcı giden araçlar
    this._instancedMeshes = [];
    this._cullGroups = [];   // Rampalar, tabelalar, dış meydanlar için mesafe gizleme listesi
    this._outerRoadGroup = null;
    this._cullTimer = 999;   // İlk karede hemen gizleme çalışsın

    this._buildOuterMetropolis();
    this._buildElevatedHighway();
    this._buildRampsAndSigns();
    this._buildHighwayTraffic();

    this.scene.add(this.group);
  }

  // ── 1. 25× BÜYÜTÜLMÜŞ DIŞ METROPOL KARALARI, YOLLARI, BANKALAR & GÖKDELENLER ──
  _buildOuterMetropolis() {
    // Çekirdek voxel şehirleri [x:-690..560, z:-520..450] DOKUNULMADAN etrafı 25× (30.000m × 24.000m) metropole genişletilir!
    const lands = [
      { name: 'Körfezkent Batı Yakası',   x0: -13800, x1: -577,  z0: -11800, z1: 11800, col: 0x334155 },
      { name: 'Körfezkent Kuzey Yakası',  x0: -577,   x1: 20,    z0: -11800, z1: -508,  col: 0x334155 },
      { name: 'Körfezkent Güney Yakası',  x0: -577,   x1: 20,    z0: 450,    z1: 11800, col: 0x334155 },
      { name: 'Boğazyaka Doğu Yakası',    x0: 540,    x1: 15800, z0: -11800, z1: 11800, col: 0x3f4e4f },
      { name: 'Boğazyaka Kuzey Yakası',   x0: 135,    x1: 540,   z0: -11800, z1: -412,  col: 0x3f4e4f },
      { name: 'Boğazyaka Güney Yakası',   x0: 135,    x1: 540,   z0: 410,    z1: 11800, col: 0x3f4e4f }
    ];

    const deckMatA = new THREE.MeshLambertMaterial({ color: 0x475569 });
    const deckMatB = new THREE.MeshLambertMaterial({ color: 0x3f4e4f });
    const roadMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });

    for (const L of lands) {
      this.landRects.push({ x0: L.x0, x1: L.x1, z0: L.z0, z1: L.z1 });
      const w = L.x1 - L.x0, d = L.z1 - L.z0;
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(w, 2.5, d),
        L.x0 < 80 ? deckMatA : deckMatB
      );
      m.position.set((L.x0 + L.x1) * 0.5, GROUND_OUTER_Y - 1.25, (L.z0 + L.z1) * 0.5);
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      this.group.add(m);
    }

    // Dış metropol bulvar şeritleri (25× alan boyunca ana asfalt arterler)
    const outerRoadG = new THREE.Group();
    this._outerRoadGroup = outerRoadG;
    for (let gx = -12000; gx <= 14000; gx += 600) {
      if (gx > -5 && gx < 165) continue;
      const r = new THREE.Mesh(new THREE.PlaneGeometry(14, 22400), roadMat);
      r.rotation.x = -Math.PI / 2;
      r.position.set(gx, GROUND_OUTER_Y + 0.02, 0);
      r.matrixAutoUpdate = false;
      r.updateMatrix();
      if (gx < -620 || gx > 565) outerRoadG.add(r);
    }
    for (let gz = -11000; gz <= 11000; gz += 600) {
      if (Math.abs(gz - HWY_Z) < 40) continue;
      if (gz < -540 || gz > 495) {
        const rxW = new THREE.Mesh(new THREE.PlaneGeometry(13200, 14), roadMat);
        rxW.rotation.x = -Math.PI / 2;
        rxW.position.set(-7200, GROUND_OUTER_Y + 0.02, gz);
        rxW.matrixAutoUpdate = false;
        rxW.updateMatrix();
        const rxE = new THREE.Mesh(new THREE.PlaneGeometry(15200, 14), roadMat);
        rxE.rotation.x = -Math.PI / 2;
        rxE.position.set(8200, GROUND_OUTER_Y + 0.02, gz);
        rxE.matrixAutoUpdate = false;
        rxE.updateMatrix();
        outerRoadG.add(rxW, rxE);
      }
    }
    outerRoadG.matrixAutoUpdate = false;
    outerRoadG.updateMatrix();
    outerRoadG.updateMatrixWorld(true);
    this.group.add(outerRoadG);

    // GPU-Instanced Gökdelenler, Bankalar, Şirket Binaları ve Konutlar (Yakın halka + 25× Dış metropol halkası)
    const placements = [];
    let seed = 1337;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

    const tryAddBuilding = (bx, bz, scaleH = 1.0) => {
      if (bx > -720 && bx < 620 && bz > -555 && bz < 485) return;
      if (bx > -5 && bx < 165 && bz > -920 && bz < 920) return;
      if (Math.abs(bz - HWY_Z) < 62 && bx > HWY_X0 - 80 && bx < HWY_X1 + 80) return;
      if (bx > -150 && bx < 120 && bz > 435 && bz < 560) return; // Şehir ön bağlantı rampası koridoru
      if (bx > 230 && bx < 390 && bz > 395 && bz < 560) return;  // Boğazyaka ön rampası koridoru
      if (Math.abs(bz - (HWY_Z + 95)) < 48 || Math.abs(bz - (HWY_Z - 95)) < 48) {
        if (Math.abs(bx + 3200) < 130 || Math.abs(bx + 1400) < 130 || Math.abs(bx - 1200) < 130 || Math.abs(bx - 3200) < 130) return;
      }
      const kindRoll = rnd();
      const kind = kindRoll < 0.28 ? 'tower' : (kindRoll < 0.44 ? 'bank' : (kindRoll < 0.72 ? 'corp' : 'apt'));
      const w = 34 + rnd() * 26;
      const d = 34 + rnd() * 26;
      const h = (kind === 'tower' ? (58 + rnd() * 105) : (kind === 'corp' ? (35 + rnd() * 55) : (kind === 'bank' ? (16 + rnd() * 14) : (22 + rnd() * 34)))) * scaleH;
      placements.push({ x: bx + (rnd() - 0.5) * 18, z: bz + (rnd() - 0.5) * 18, w, h, d, kind });
    };

    // İç yoğun şehir halkası (-2600..3000)
    for (let bx = -2550; bx <= 2950; bx += 130) {
      for (let bz = -2050; bz <= 2050; bz += 130) {
        if (Math.abs((bx % 600 + 600) % 600) < 35 || Math.abs((bz % 600 + 600) % 600) < 35) continue;
        tryAddBuilding(bx, bz, 1.0);
      }
    }
    // Dış 25× Dev Metropol halkası (-13000..15000 x -11000..11000)
    for (let bx = -12600; bx <= 14600; bx += 680) {
      for (let bz = -10800; bz <= 10800; bz += 680) {
        if (bx > -2650 && bx < 3050 && bz > -2150 && bz < 2150) continue;
        tryAddBuilding(bx + 180, bz + 180, 1.15);
      }
    }

    const byKind = { tower: [], bank: [], corp: [], apt: [], cafe: [], doner: [], waffle: [], market: [] };
    for (let pi = 0; pi < placements.length; pi++) {
      const p = placements[pi];
      if (p.kind === 'apt' && pi % 7 === 0) byKind.cafe.push(p);
      else if (p.kind === 'apt' && pi % 7 === 1) byKind.doner.push(p);
      else if (p.kind === 'apt' && pi % 7 === 2) byKind.waffle.push(p);
      else if (p.kind === 'apt' && pi % 7 === 3) byKind.market.push(p);
      else byKind[p.kind].push(p);
    }

    const buildInst = (list, color, roofTrimColor, facadeArgs) => {
      if (!list.length) return;
      const bodyGeo = new THREE.BoxGeometry(1, 1, 1);
      const tex = _makeFacadeTex(...facadeArgs);
      const bodyMat = new THREE.MeshLambertMaterial({ color: tex ? 0xffffff : color, map: tex || null });
      const im = new THREE.InstancedMesh(bodyGeo, bodyMat, list.length);
      im.receiveShadow = true;

      const trimGeo = new THREE.BoxGeometry(1.03, 0.10, 1.03);
      const trimMat = new THREE.MeshLambertMaterial({ color: roofTrimColor });
      const tm = new THREE.InstancedMesh(trimGeo, trimMat, list.length);

      const dummy = new THREE.Object3D();
      list.forEach((b, i) => {
        dummy.position.set(b.x, GROUND_OUTER_Y + b.h * 0.5, b.z);
        dummy.scale.set(b.w, b.h, b.d);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);

        dummy.position.set(b.x, GROUND_OUTER_Y + b.h + 0.6, b.z);
        dummy.scale.set(b.w, 1.4, b.d);
        dummy.updateMatrix();
        tm.setMatrixAt(i, dummy.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
      tm.instanceMatrix.needsUpdate = true;
      im.matrixAutoUpdate = false;
      im.updateMatrix();
      tm.matrixAutoUpdate = false;
      tm.updateMatrix();
      this.group.add(im, tm);
      this._instancedMeshes.push(im, tm);
    };

    buildInst(byKind.tower,  0x1e3a5f, 0x38bdf8, ['#1e3a5f', '#7dd3fc', '#334155', null]);      // Cam gökdelenler
    buildInst(byKind.corp,   0x334155, 0xe2e8f0, ['#475569', '#bae6fd', '#1e293b', null]);      // Şirket kuleleri
    buildInst(byKind.bank,   0xf8fafc, 0xfacc15, ['#f1f5f9', '#fef08a', '#ca8a04', '#eab308']); // Bankalar
    buildInst(byKind.apt,    0x9a8c7a, 0x475569, ['#d6c7b2', '#93c5fd', '#78716c', null]);      // Konut apartmanları
    buildInst(byKind.cafe,   0x14532d, 0x22c55e, ['#3f2a1d', '#fde68a', '#166534', '#16a34a']); // Dış Kafeler
    buildInst(byKind.doner,  0xb91c1c, 0xf97316, ['#fef3c7', '#fecaca', '#dc2626', '#ef4444']); // Dış Et Dönerciler
    buildInst(byKind.waffle, 0xec4899, 0xf472b6, ['#fdf2f8', '#fbcfe8', '#db2777', '#ec4899']); // Dış Wafflecılar
    buildInst(byKind.market, 0x2563eb, 0x38bdf8, ['#e2e8f0', '#bfdbfe', '#1d4ed8', '#2563eb']); // Dış Süpermarketler

    // Dış Bulvar Ağaçları (InstancedMesh — hafif & canlı yeşil bulvarlar)
    const treePositions = [];
    for (let tx = -2200; tx <= 2600; tx += 220) {
      if (tx > -720 && tx < 620) continue;
      for (let tz = -1540; tz <= 1540; tz += 140) {
        if (Math.abs(tz - HWY_Z) < 60) continue;
        treePositions.push([tx + 12, tz], [tx - 12, tz]);
      }
    }
    if (treePositions.length) {
      const trunkIm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.35, 3.2, 6), new THREE.MeshLambertMaterial({ color: 0x78350f }), treePositions.length);
      const crownIm = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(2.1, 0), new THREE.MeshLambertMaterial({ color: 0x15803d }), treePositions.length);
      const d = new THREE.Object3D();
      treePositions.forEach(([x, z], i) => {
        d.position.set(x, GROUND_OUTER_Y + 1.6, z); d.scale.set(1, 1, 1); d.updateMatrix(); trunkIm.setMatrixAt(i, d.matrix);
        d.position.set(x, GROUND_OUTER_Y + 4.1, z); d.updateMatrix(); crownIm.setMatrixAt(i, d.matrix);
      });
      trunkIm.instanceMatrix.needsUpdate = true; crownIm.instanceMatrix.needsUpdate = true;
      trunkIm.matrixAutoUpdate = false; trunkIm.updateMatrix();
      crownIm.matrixAutoUpdate = false; crownIm.updateMatrix();
      this.group.add(trunkIm, crownIm);
      this._instancedMeshes.push(trunkIm, crownIm);
    }

    // Dış Metropol Etkileşimli Hizmet Meydanları (Gerçek Banka, Starbeans Kafe, Et Dönerci, Wafflecı, Market!)
    this._buildOuterInteractivePlazas();
  }

  _buildOuterInteractivePlazas() {
    const vw = this.vw;
    if (!vw) return;
    const kit = new Kit(vw);
    vw.coffeehouses = vw.coffeehouses || [];
    vw.diningVenues = vw.diningVenues || [];
    vw.robberyZones = vw.robberyZones || [];
    vw.bankCurbs = vw.bankCurbs || [];
    vw.parkedCars = vw.parkedCars || [];

    const PLAZAS = [
      { x: -940, z: -425, city: 'BATI KÖRFEZKENT' },
      { x: -940, z: -725, city: 'KUZEY BATI BULVARI' },
      { x: 1010, z: -425, city: 'DOĞU BOĞAZYAKA' },
      { x: 960,  z: -725, city: 'KUZEY LİMAN BÖLGESİ' }
    ];

    const M = (c) => new THREE.MeshLambertMaterial({ color: c });
    for (const pl of PLAZAS) {
      const plazaG = new THREE.Group();
      const specs = [
        { dx: -36, title: `${pl.city} BANKASI`, col: 0xf8fafc, trim: 0xfacc15, kind: 'bank' },
        { dx: -18, title: 'STARBEANS KAFE', col: 0x1e293b, trim: 0x00704a, kind: 'cafe' },
        { dx: 0,   title: 'ET DÖNERCİ', col: 0xfef3c7, trim: 0xdc2626, kind: 'doner' },
        { dx: 18,  title: 'WAFFLE DÜNYASI', col: 0xfdf2f8, trim: 0xec4899, kind: 'waffle' },
        { dx: 36,  title: 'DIŞ SÜPERMARKET', col: 0xe2e8f0, trim: 0x2563eb, kind: 'market' }
      ];
      for (const sp of specs) {
        const bx = pl.x + sp.dx, bz = pl.z;
        const bldg = new THREE.Mesh(new THREE.BoxGeometry(12, 6.5, 10), M(sp.col));
        bldg.position.set(bx, GROUND_OUTER_Y + 3.25, bz);
        bldg.matrixAutoUpdate = false; bldg.updateMatrix();
        const roof = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.5, 10.6), M(sp.trim));
        roof.position.set(bx, GROUND_OUTER_Y + 6.75, bz);
        roof.matrixAutoUpdate = false; roof.updateMatrix();
        const cnt = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.0, 0.9), M(sp.trim));
        cnt.position.set(bx, GROUND_OUTER_Y + 0.5, bz + 5.6);
        cnt.matrixAutoUpdate = false; cnt.updateMatrix();
        plazaG.add(bldg, roof, cnt);
        kit.sign(sp.title, { neon: true, color: sp.trim, fg: 0xffffff, w: 5.2, h: 0.9 }, bx, 4.6, bz + 5.2, 0);

        const cPos = { x: bx, y: GROUND_OUTER_Y, z: bz + 6.8 };
        if (sp.kind === 'cafe') {
          vw.coffeehouses.push({ name: sp.title, counterX: cPos.x, counterZ: cPos.z, seats: [] });
        } else if (sp.kind === 'doner' || sp.kind === 'waffle') {
          vw.diningVenues.push({ id: `outer-${bx}-${bz}`, type: sp.kind === 'doner' ? 'et_doner' : 'waffle', name: sp.title, counterPos: cPos, tables: [] });
        } else if (sp.kind === 'market') {
          vw.robberyZones.push({
            kind: 'market', name: sp.title,
            bounds: { minX: bx - 6, maxX: bx + 6, minZ: bz - 5, maxZ: bz + 7 },
            dropPos: cPos, counterPos: cPos, reward: 420, robbed: false, timer: 0
          });
        } else if (sp.kind === 'bank') {
          vw.robberyZones.push({
            kind: 'bank', name: sp.title, rich: true,
            bounds: { minX: bx - 6, maxX: bx + 6, minZ: bz - 5, maxZ: bz + 7 },
            dropPos: cPos, counterPos: cPos, reward: 1200, robbed: false, timer: 0
          });
          vw.bankCurbs.push({ x: bx, z: bz + 9.5, entryX: bx, entryZ: bz + 5.5, heading: 0, name: sp.title });
        }
      }
      plazaG.matrixAutoUpdate = false;
      plazaG.updateMatrix();
      plazaG.updateMatrixWorld(true);
      this.group.add(plazaG);
      this._cullGroups.push({ obj: plazaG, x: pl.x, z: pl.z, r: 90 });
      vw.parkedCars.push({ kind: 'sedan', color: 0x3b82f6, x: pl.x - 10, y: GROUND_OUTER_Y, z: pl.z + 11, heading: 0 });
      vw.parkedCars.push({ kind: 'sport', color: 0xfacc15, x: pl.x + 12, y: GROUND_OUTER_Y, z: pl.z + 11, heading: Math.PI });
    }
  }

  // ── 2. UZUN HAVADA 8 ŞERİTLİ OTOYOL (4 Sağ + Orta Bariyer + 4 Sol) ──
  _buildElevatedHighway() {
    const roadMat = new THREE.MeshLambertMaterial({ color: 0x1f2937 });
    const slabSideMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
    const whiteMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const yellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const barrierMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
    const pillarMat = new THREE.MeshLambertMaterial({ color: 0x9ca3af });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

    const count = Math.floor((HWY_X1 - HWY_X0) / SPAN_LEN);
    const eastGaps = [[-3215, -3135], [-1415, -1335], [1185, 1265], [3185, 3265]];
    const westGaps = [[-35, 35], [260, 340], [-2215, -2135], [2185, 2265]];
    const inGap = (gaps, a, b) => gaps.some(([g0, g1]) => b >= g0 && a <= g1);

    // Paylaşılan + birleştirilmiş geometriler (35+ parça yerine açıklık başına 7 parça!)
    const mkBox = (w, h, d, x, y, z) => {
      const g = new THREE.BoxGeometry(w, h, d);
      if (x || y || z) g.translate(x, y, z);
      return g;
    };
    const mergeDispose = (geos) => {
      const m = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      return m;
    };

    const deckArmGeo = mergeDispose([
      mkBox(SPAN_LEN + 0.1, 1.35, HWY_HALF_W * 2, 0, -0.68, 0),
      mkBox(0.22, 0.2, 5.2, 0, 6.8, 0)
    ]);
    const asphaltGeo = mkBox(SPAN_LEN + 0.1, 0.08, HWY_HALF_W * 2 - 1.4, 0, -0.02, 0);
    const yelGeo = mergeDispose([
      mkBox(SPAN_LEN, 0.02, 0.22, 0, 0.03, -1.1),
      mkBox(SPAN_LEN, 0.02, 0.22, 0, 0.03, 1.1)
    ]);
    const dashGeos = [];
    for (const sideSign of [-1, 1]) {
      for (const zOff of [4.6, 8.1, 11.6]) {
        for (let lx = -SPAN_LEN * 0.4; lx <= SPAN_LEN * 0.4; lx += 12) {
          dashGeos.push(mkBox(5.5, 0.02, 0.18, lx, 0.03, sideSign * zOff));
        }
      }
    }
    const dashesGeo = mergeDispose(dashGeos);
    const lampsGeo = mergeDispose([
      mkBox(0.6, 0.15, 0.8, 0, 6.68, -2.2),
      mkBox(0.6, 0.15, 0.8, 0, 6.68, 2.2)
    ]);
    const poleGeo = new THREE.CylinderGeometry(0.16, 0.22, 6.2, 6);
    poleGeo.translate(0, 3.8, 0);

    const barrierGeos = {};
    for (const eg of [false, true]) {
      for (const wg of [false, true]) {
        const parts = [mkBox(SPAN_LEN + 0.05, 1.15, 1.4, 0, 0.57, 0)];
        if (eg) parts.push(mkBox(SPAN_LEN + 0.05, 1.05, 0.65, 0, 0.52, HWY_HALF_W - 0.35));
        if (wg) parts.push(mkBox(SPAN_LEN + 0.05, 1.05, 0.65, 0, 0.52, -(HWY_HALF_W - 0.35)));
        barrierGeos[`${eg ? 1 : 0}_${wg ? 1 : 0}`] = mergeDispose(parts);
      }
    }
    const pBodyGeo = new THREE.BoxGeometry(2.6, HWY_Y + 3.0, 2.6);
    const pCapGeo = new THREE.BoxGeometry(3.4, 1.1, 14.0);

    for (let i = 0; i < count; i++) {
      const x0 = HWY_X0 + i * SPAN_LEN;
      const x1 = x0 + SPAN_LEN;
      const cx = (x0 + x1) * 0.5;

      const spanGroup = new THREE.Group();
      spanGroup.position.set(cx, HWY_Y, HWY_Z);

      const eastGuard = !inGap(eastGaps, x0, x1);
      const westGuard = !inGap(westGaps, x0, x1);
      const bGeo = barrierGeos[`${eastGuard ? 1 : 0}_${westGuard ? 1 : 0}`];

      const deckArm = new THREE.Mesh(deckArmGeo, slabSideMat);
      const asphalt = new THREE.Mesh(asphaltGeo, roadMat);
      const barrier = new THREE.Mesh(bGeo, barrierMat);
      const yel = new THREE.Mesh(yelGeo, yellowMat);
      const dashes = new THREE.Mesh(dashesGeo, whiteMat);
      const pole = new THREE.Mesh(poleGeo, slabSideMat);
      const lamps = new THREE.Mesh(lampsGeo, lampMat);

      for (const m of [deckArm, asphalt, barrier, yel, dashes, pole, lamps]) {
        m.matrixAutoUpdate = false;
        m.updateMatrix();
      }
      spanGroup.add(deckArm, asphalt, barrier, yel, dashes, pole, lamps);
      spanGroup.matrixAutoUpdate = false;
      spanGroup.updateMatrix();
      spanGroup.updateMatrixWorld(true);

      this.group.add(spanGroup);

      // Her 50m ekleminde çift kalın yıkılabilir beton destek ayağı
      const spanPillarIndices = [];
      for (const pz of [-9.5, 9.5]) {
        const pMesh = new THREE.Mesh(pBodyGeo, pillarMat);
        pMesh.position.set(x0, (HWY_Y - 1.3 - 2.5) * 0.5, HWY_Z + pz);
        pMesh.matrixAutoUpdate = false;
        pMesh.updateMatrix();
        const cap = new THREE.Mesh(pCapGeo, slabSideMat);
        cap.position.set(x0, HWY_Y - 1.6, HWY_Z + pz * 0.55);
        cap.matrixAutoUpdate = false;
        cap.updateMatrix();
        const pg = new THREE.Group();
        pg.add(pMesh, cap);
        pg.matrixAutoUpdate = false;
        pg.updateMatrix();
        pg.updateMatrixWorld(true);
        this.group.add(pg);
        spanPillarIndices.push(this.pillars.length);
        this.pillars.push({
          idx: this.pillars.length,
          x: x0, y: HWY_Y * 0.5, z: HWY_Z + pz,
          hp: 120,
          alive: true,
          spanIndex: i,
          mesh: pg
        });
      }

      this.spans.push({
        idx: i, x0, x1, cx,
        mesh: spanGroup,
        pillarIndices: spanPillarIndices,
        intact: true,
        collapsing: false,
        velY: 0, rotVel: 0, dropY: 0, rotZ: 0
      });
    }
  }

  // ── 3. BAŞLANGIÇ ŞEHRİ GİRİŞİ + İLERİ SAĞA TEK ŞERİTLİ ÇIKIŞ RAMPALARI & TABELALAR ──
  _buildRampsAndSigns() {
    const roadMat = new THREE.MeshLambertMaterial({ color: 0x1f2937 });
    const concreteMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
    const guardMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });

    const addSegRamp = (points, width = 6.2) => {
      const rampG = new THREE.Group();
      const segs = [];
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const p of points) {
        if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
        if (p.z < minZ) minZ = p.z; if (p.z > maxZ) maxZ = p.z;
      }
      for (let i = 0; i < points.length - 1; i++) {
        const a = points[i], b = points[i + 1];
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
        const lenXZ = Math.hypot(dx, dz);
        const len3D = Math.hypot(lenXZ, dy);
        const cx = (a.x + b.x) * 0.5, cy = (a.y + b.y) * 0.5, cz = (a.z + b.z) * 0.5;
        const yaw = Math.atan2(dz, dx);
        const pitch = Math.atan2(dy, lenXZ);

        const g = new THREE.Group();
        g.position.set(cx, cy, cz);
        g.rotation.order = 'YXZ';
        g.rotation.y = -yaw;
        g.rotation.z = pitch;

        const deck = new THREE.Mesh(new THREE.BoxGeometry(len3D + 0.6, 0.75, width), concreteMat);
        deck.position.y = -0.38; deck.matrixAutoUpdate = false; deck.updateMatrix();
        const top = new THREE.Mesh(new THREE.BoxGeometry(len3D + 0.6, 0.08, width - 0.8), roadMat);
        top.position.y = -0.02; top.matrixAutoUpdate = false; top.updateMatrix();
        const guardGeo = new THREE.BoxGeometry(len3D + 0.6, 0.72, 0.35);
        const gL = new THREE.Mesh(guardGeo, guardMat);
        gL.position.set(0, 0.34, -width * 0.5 + 0.18); gL.matrixAutoUpdate = false; gL.updateMatrix();
        const gR = new THREE.Mesh(guardGeo, guardMat);
        gR.position.set(0, 0.34, width * 0.5 - 0.18); gR.matrixAutoUpdate = false; gR.updateMatrix();
        g.add(deck, top, gL, gR);
        g.matrixAutoUpdate = false; g.updateMatrix();
        rampG.add(g);

        // Rampayı tutan ara ayaklar
        if (i % 2 === 1 && cy > 2.2) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(1.4, cy, 1.4), concreteMat);
          leg.position.set(cx, cy * 0.5 - 0.2, cz);
          leg.matrixAutoUpdate = false; leg.updateMatrix();
          rampG.add(leg);
        }
        segs.push({ x0: a.x, y0: a.y, z0: a.z, x1: b.x, y1: b.y, z1: b.z, halfW: width * 0.52 });
      }
      rampG.matrixAutoUpdate = false;
      rampG.updateMatrix();
      rampG.updateMatrixWorld(true);
      this.group.add(rampG);
      const midX = (minX + maxX) * 0.5, midZ = (minZ + maxZ) * 0.5;
      const r = Math.max(80, Math.hypot((maxX - minX) * 0.5, (maxZ - minZ) * 0.5) + 20);
      this._cullGroups.push({ obj: rampG, x: midX, z: midZ, r });
      this.ramps.push({ segs });
    };

    // A0. Başlangıç Şehri Güney Bulvarı (s6-guney x=-65.25, z=440..465) -> Ön Otoyol Kesintisiz Bağlantı Caddesi!
    const conn = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.08, 30), roadMat);
    conn.position.set(-65.25, GROUND_OUTER_Y + 0.02, 452);
    conn.matrixAutoUpdate = false; conn.updateMatrix();
    const connLine = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 26), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
    connLine.position.set(-65.25, GROUND_OUTER_Y + 0.03, 452);
    connLine.matrixAutoUpdate = false; connLine.updateMatrix();
    this.group.add(conn, connLine);
    this._cullGroups.push({ obj: conn, x: -65.25, z: 452, r: 30 }, { obj: connLine, x: -65.25, z: 452, r: 30 });

    // A. Başlangıç Şehri Ön Caddesinden (x=-65.25, z=452) -> Haritanın Önündeki Otoyola (HWY_Z=520) Tırmanış Rampası!
    addSegRamp([
      { x: -65.25, y: 0.5,   z: 452 },
      { x: -65.25, y: 4.5,   z: 474 },
      { x: -45.0,  y: 9.2,   z: 492 },
      { x: -12.0,  y: HWY_Y, z: HWY_Z - 12.5 },
      { x: 25.0,   y: HWY_Y, z: HWY_Z - 13.0 }
    ], 7.4);

    // Doğu Şehir (Boğazyaka) Ön Bağlantı Rampası (x=274.5, z=412 -> HWY_Z=520)
    addSegRamp([
      { x: 274.5, y: 0.5,   z: 412 },
      { x: 274.5, y: 5.0,   z: 452 },
      { x: 285.0, y: 10.5,  z: 486 },
      { x: 300.0, y: HWY_Y, z: HWY_Z - 12.8 }
    ], 7.0);

    // Otoyol Giriş Tabelası (Başlangıç şehrinden +Z yönüne çıkış yapan sürücülere doğru bakar!)
    this._placeGantrySign(-65.25, 0.5, 458, Math.PI, 'ÖN OTOYOL GİRİŞİ ↑', 'KÖRFEZKENT ⇄ BOĞAZYAKA (8 ŞERİT)', '#0369a1');

    // B. Tek Şeritli İleri Sağa Kıvrılan Çıkış Rampaları + Üst Gantry Tabelalar
    const exits = [
      { x: -3200, dir: 1,  t1: 'BATI FİNANS İLİNE DOĞRU ↗',     t2: '25× METROPOL ÇIKIŞI • TEK ŞERİT', bg: '#065f46' },
      { x: -1400, dir: 1,  t1: 'GÜNEY KÖRFEZKENT\'E DOĞRU ↗',   t2: 'ŞEHİR YOLU BAĞLANTISI • TEK ŞERİT', bg: '#065f46' },
      { x: 1200,  dir: 1,  t1: 'GÜNEY BOĞAZYAKA\'YA DOĞRU ↗',   t2: '25× METROPOL ÇIKIŞI • TEK ŞERİT', bg: '#065f46' },
      { x: 3200,  dir: 1,  t1: 'DOĞU LİMAN BÖLGESİNE DOĞRU ↗', t2: '300 km ÇIKIŞI • TEK ŞERİT', bg: '#065f46' },
      { x: 2200,  dir: -1, t1: 'BOĞAZYAKA MERKEZİNE DOĞRU ↗',   t2: 'KUZEY ŞEHİR ÇIKIŞI • SAĞA DÖNÜŞ', bg: '#0369a1' },
      { x: -2200, dir: -1, t1: 'BATI BULVARINA DOĞRU ↗',        t2: 'KUZEY ŞEHİR ÇIKIŞI • SAĞA DÖNÜŞ', bg: '#0369a1' }
    ];

    for (const ex of exits) {
      const s = ex.dir; // +1 = +X gidiş (+Z sağa kıvrılır), -1 = -X gidiş (-Z sağa kıvrılır)
      const zStart = HWY_Z + s * (HWY_HALF_W - 1.5);
      addSegRamp([
        { x: ex.x,          y: HWY_Y,      z: zStart },
        { x: ex.x + s * 32, y: HWY_Y - 2.6, z: zStart + s * 16 },
        { x: ex.x + s * 62, y: HWY_Y - 6.8, z: zStart + s * 42 },
        { x: ex.x + s * 86, y: HWY_Y - 11.0, z: zStart + s * 72 },
        { x: ex.x + s * 102, y: GROUND_OUTER_Y, z: zStart + s * 102 }
      ], 5.8);

      // Çıkıştan 48m önce sürücüye tam yüzü dönük üst otoyol tabelası (ters dönük/ayna yazı olmaz!)
      const signYaw = s > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      this._placeGantrySign(ex.x - s * 48, HWY_Y, HWY_Z + s * 8.2, signYaw, ex.t1, ex.t2, ex.bg);
    }
  }

  _placeGantrySign(x, baseY, z, rotY, title, sub, bg) {
    if (!this._gantrySteelMat) {
      this._gantrySteelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.45, metalness: 0.72 });
      this._gantryDarkSteelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.65 });
    }
    const steel = this._gantrySteelMat;
    const darkSteel = this._gantryDarkSteelMat;
    const g = new THREE.Group();
    g.position.set(x, baseY, z);
    g.rotation.y = rotY;
    // Lokal sistem: tabela ön yüzü +Z yönüne bakar; portallar X ekseninde (-6.8 .. +6.8) yolun iki yanındadır
    for (const sx of [-6.8, 6.8]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.46, 7.8, 0.46), steel);
      post.position.set(sx, 3.9, 0);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.35, 0.95), darkSteel);
      foot.position.set(sx, 0.18, 0);
      const gusset = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.22, 0.22), darkSteel);
      gusset.position.set(sx - Math.sign(sx) * 0.55, 6.65, 0);
      gusset.rotation.z = Math.sign(sx) * 0.65;
      g.add(post, foot, gusset);
    }
    // Üst kafes taşıyıcı kirişler
    const beamTop = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.34, 0.34), steel);
    beamTop.position.set(0, 7.55, 0);
    const beamLow = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.28, 0.28), steel);
    beamLow.position.set(0, 6.85, 0);
    g.add(beamTop, beamLow);
    for (let bx = -5.6; bx <= 5.6; bx += 2.8) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 0.16), darkSteel);
      strut.position.set(bx, 7.2, 0);
      g.add(strut);
    }

    // Tabela ön yüzeyi (tek yönlü net metin: asla ters görünmez) + arka alüminyum gövde + arka çelik destekler
    const tex = _makeSignTexture(title, sub, bg);
    const frontMat = tex
      ? new THREE.MeshBasicMaterial({ map: tex })
      : new THREE.MeshLambertMaterial({ color: 0x065f46 });
    const frontPlane = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 2.65), frontMat);
    frontPlane.position.set(0, 6.35, 0.46);
    const backPlate = new THREE.Mesh(new THREE.BoxGeometry(9.46, 2.72, 0.14), darkSteel);
    backPlate.position.set(0, 6.35, 0.38);
    g.add(frontPlane, backPlate);

    // Tabelanın arkasındaki yatay raylar, dikey nervürler ve çapraz destek kolları
    for (const ry of [5.55, 7.15]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(9.1, 0.14, 0.16), steel);
      rail.position.set(0, ry, 0.23);
      g.add(rail);
    }
    for (const rx of [-3.6, -1.2, 1.2, 3.6]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.4, 0.16), steel);
      rib.position.set(rx, 6.35, 0.22);
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.44), darkSteel);
      brace.position.set(rx, 7.15, 0.06);
      const diag = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.35, 0.10), darkSteel);
      diag.position.set(rx, 6.30, 0.05);
      diag.rotation.x = 0.42;
      g.add(rib, brace, diag);
    }
    for (const ch of g.children) {
      ch.matrixAutoUpdate = false;
      ch.updateMatrix();
    }
    g.matrixAutoUpdate = false;
    g.updateMatrix();
    g.updateMatrixWorld(true);
    this.group.add(g);
    this._cullGroups.push({ obj: g, x, z, r: 30 });
  }

  // ── 4. OTOYOLDA AKICI TRAFİK (TRAFİK SIKIŞIKLIĞI YOK, SAĞDAN AKIŞ, NADİR POLİS) ──
  _buildHighwayTraffic() {
    const palettes = [0xef4444, 0x3b82f6, 0xf8fafc, 0x1e293b, 0xf59e0b, 0x10b981, 0xa855f7];
    const paletteMats = new Map();
    for (const col of palettes) paletteMats.set(col, new THREE.MeshLambertMaterial({ color: col }));
    const cabMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
    const wheelMat = new THREE.MeshLambertMaterial({ color: 0x090d16 });
    const bodyGeo = new THREE.BoxGeometry(4.4, 0.85, 1.85);
    const cabGeo = new THREE.BoxGeometry(2.1, 0.62, 1.62);
    const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 8);
    wheelGeo.rotateX(Math.PI / 2);

    for (let i = 0; i < 60; i++) {
      const dir = i < 30 ? 1 : -1;
      const laneIdx = i % 4;
      const zOff = dir * (2.9 + laneIdx * 3.4);
      const isRarePolice = i === 7;
      const col = isRarePolice ? 0x1e293b : palettes[i % palettes.length];

      const carG = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, paletteMats.get(col));
      body.position.y = 0.65; body.matrixAutoUpdate = false; body.updateMatrix();
      const cab = new THREE.Mesh(cabGeo, cabMat);
      cab.position.set(-0.2, 1.32, 0); cab.matrixAutoUpdate = false; cab.updateMatrix();
      carG.add(body, cab);
      if (isRarePolice) {
        const wDoor = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.72, 1.88), new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
        wDoor.position.set(-0.1, 0.68, 0);
        const barR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.5), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
        barR.position.set(-0.2, 1.70, -0.3);
        const barB = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.5), new THREE.MeshBasicMaterial({ color: 0x3b82f6 }));
        barB.position.set(-0.2, 1.70, 0.3);
        carG.add(wDoor, barR, barB);
      }
      for (const wx of [-1.35, 1.35]) for (const wz of [-0.9, 0.9]) {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.position.set(wx, 0.32, wz);
        w.matrixAutoUpdate = false; w.updateMatrix();
        carG.add(w);
      }

      const x = HWY_X0 + 60 + ((i * 155) % (HWY_X1 - HWY_X0 - 120));
      carG.position.set(x, HWY_Y, HWY_Z + zOff);
      carG.rotation.y = dir === 1 ? 0 : Math.PI;
      this.group.add(carG);

      this.hwyCars.push({
        mesh: carG,
        x, y: HWY_Y, z: HWY_Z + zOff,
        dir,
        speed: 26 + laneIdx * 4.5 + (i % 3) * 2.2,
        vy: 0
      });
    }
  }

  // ── 5. OTOYOL AYAK YIKIMI & YERELLEŞTİRİLMİŞ DURAN ÇÖKME FİZİĞİ ──
  damageAt(pos, radius = 3.0, power = 100) {
    if (!pos) return false;
    if (Math.abs(pos.z - HWY_Z) > 35 || pos.x < HWY_X0 - 15 || pos.x > HWY_X1 + 15) return false;

    let hit = false;
    for (const p of this.pillars) {
      if (!p.alive) continue;
      const d = Math.hypot(pos.x - p.x, pos.z - p.z);
      if (d <= radius + 2.2 && pos.y <= HWY_Y + 2) {
        p.hp -= Math.max(25, power * 0.65);
        hit = true;
        if (p.hp <= 0) {
          this._destroyPillar(p);
        }
      }
    }
    return hit;
  }

  _destroyPillar(p) {
    if (!p.alive) return;
    p.alive = false;
    p.mesh.visible = false;
    if (sound.playExplosion) sound.playExplosion(0.65);
    this.vw.particleSystem?.createExplosion?.(new THREE.Vector3(p.x, HWY_Y * 0.4, p.z), 6, 0x94a3b8);

    // Desteği kırılan tabliyeyi çökmeye başlat — sadece desteksiz yerel açıklık çöker, sonraki sağlam ayakta durur!
    const sp = this.spans[p.spanIndex];
    if (sp && sp.intact) {
      sp.intact = false;
      sp.collapsing = true;
      sp.mesh.matrixAutoUpdate = true;
      sp.mesh.visible = true;
      sp.velY = -1.5;
      sp.rotVel = (p.spanIndex % 2 === 0 ? 1 : -1) * 0.28;
      this.collapsingSpans.push(sp);
    }
    // Komşu tabliyenin her iki ayağı da kırıldıysa ya da tek tarafı desteksizse kısmi eğimle durur
    const prev = this.spans[p.spanIndex - 1];
    if (prev && prev.intact) {
      const bothDown = prev.pillarIndices.every(pi => !this.pillars[pi].alive);
      if (bothDown) {
        prev.intact = false;
        prev.collapsing = true;
        prev.mesh.matrixAutoUpdate = true;
        prev.mesh.visible = true;
        prev.velY = -1.2;
        prev.rotVel = -0.22;
        this.collapsingSpans.push(prev);
      }
    }
  }

  // ── 6. ZEMİN & TABLİYE YÜKSEKLİK / ÇARPIŞMA SORGULARI ──
  hasGroundAt(x, z) {
    for (const L of this.landRects) {
      if (x >= L.x0 && x <= L.x1 && z >= L.z0 && z <= L.z1) return true;
    }
    return false;
  }

  _rampYAt(x, z, refY) {
    let best = -Infinity, bestDiff = Infinity;
    for (const r of this.ramps) {
      for (const s of r.segs) {
        const dx = s.x1 - s.x0, dz = s.z1 - s.z0;
        const len2 = dx * dx + dz * dz;
        if (len2 < 0.01) continue;
        const t = ((x - s.x0) * dx + (z - s.z0) * dz) / len2;
        if (t < -0.04 || t > 1.04) continue;
        const tc = Math.max(0, Math.min(1, t));
        const px = s.x0 + dx * tc, pz = s.z0 + dz * tc;
        if (Math.hypot(x - px, z - pz) <= s.halfW) {
          const y = s.y0 + (s.y1 - s.y0) * tc;
          const diff = refY == null ? 0 : Math.abs(refY - y);
          if (diff < bestDiff) { bestDiff = diff; best = y; }
        }
      }
    }
    return best;
  }

  // Araç/karakter için en uygun yüzey yüksekliğini döndürür (-Infinity yoksa)
  heightAt(x, z, refY = null) {
    let best = -Infinity;
    let bestDiff = Infinity;
    const consider = (y) => {
      if (y === -Infinity) return;
      if (refY == null) { if (y > best) best = y; return; }
      const d = Math.abs(refY - y);
      if (d < bestDiff) { bestDiff = d; best = y; }
    };

    // 1. Dış 100× kara parçaları
    if (this.hasGroundAt(x, z)) consider(GROUND_OUTER_Y);

    // 2. Rampalar
    consider(this._rampYAt(x, z, refY));

    // 3. Havada Otoyol tabliyesi (kırılmış açıklıkta -Infinity döner!)
    if (x >= HWY_X0 && x <= HWY_X1 && Math.abs(z - HWY_Z) <= HWY_HALF_W) {
      const idx = Math.floor((x - HWY_X0) / SPAN_LEN);
      const sp = this.spans[idx];
      if (sp && sp.intact) consider(HWY_Y);
    }
    return best;
  }

  // Karakter AABB çarpışması (yürürken havadaki otoyol & rampalar & dış karada ayaklar batmasın)
  solidAt(x, feetY, z, halfW = 0.25) {
    // 1. Dış kara üst katman (~0.5m)
    if (this.hasGroundAt(x, z) && feetY < GROUND_OUTER_Y - 0.02 && feetY > -2.5) {
      return true;
    }
    // 2. Rampalar
    const ry = this._rampYAt(x, z, feetY + 0.5);
    if (ry > -Infinity && feetY < ry - 0.02 && feetY >= ry - 1.1) {
      return true;
    }
    // 3. Havada Otoyol tabliyesi & orta bariyer
    if (x >= HWY_X0 && x <= HWY_X1 && Math.abs(z - HWY_Z) <= HWY_HALF_W) {
      const idx = Math.floor((x - HWY_X0) / SPAN_LEN);
      const sp = this.spans[idx];
      if (sp && sp.intact) {
        if (feetY < HWY_Y - 0.02 && feetY >= HWY_Y - 1.45) return true;
        // Orta beton bariyer
        if (Math.abs(z - HWY_Z) < 0.72 + halfW && feetY >= HWY_Y - 0.1 && feetY < HWY_Y + 1.15) return true;
      }
    }
    return false;
  }

  // Sürülen aracı otoyol orta bariyerinde ve dış korkuluklarda tut
  clampGuardrail(car) {
    if (!car || Math.abs(car.pos.y - HWY_Y) > 2.2) return;
    if (car.pos.x < HWY_X0 || car.pos.x > HWY_X1) return;
    const dz = car.pos.z - HWY_Z;
    // Orta bariyer
    if (Math.abs(dz) < 1.55) {
      car.pos.z = HWY_Z + (dz >= 0 ? 1.55 : -1.55);
      car.speed *= 0.86;
    }
    // Dış korkuluklar (rampa ağızlarında serbest)
    if (Math.abs(dz) > HWY_HALF_W - 1.4 && Math.abs(dz) < HWY_HALF_W + 0.6) {
      const onRamp = this._rampYAt(car.pos.x, car.pos.z, car.pos.y) > -Infinity;
      if (!onRamp) {
        car.pos.z = HWY_Z + Math.sign(dz) * (HWY_HALF_W - 1.4);
        car.speed *= 0.88;
      }
    }
  }

  // ── 7. HER KARE GÜNCELLEME: ÇÖKEN TABLİYELER & OTOYOL TRAFİĞİ ──
  update(dt, camPos = null) {
    // 0. Mesafe bazlı görünürlük gizleme (uzaktaki otoyol açıklıkları/ayakları/dış binalar çizilmez)
    this._cullTimer += dt;
    const streamD = this.vw?.streamDist || 120;
    if (camPos && this._cullTimer >= 0.15) {
      this._cullTimer = 0;
      const visR = Math.max(160, streamD + 85);
      const dHwyZ = Math.abs(HWY_Z - camPos.z);
      const showZSpan = dHwyZ <= visR;
      for (const sp of this.spans) {
        if (sp.collapsing) sp.mesh.visible = true;
        else sp.mesh.visible = showZSpan && Math.abs(sp.cx - camPos.x) <= visR;
      }
      for (const p of this.pillars) {
        p.mesh.visible = p.alive && showZSpan && Math.abs(p.x - camPos.x) <= visR;
      }
      for (const cg of this._cullGroups) {
        const dx = cg.x - camPos.x, dz = cg.z - camPos.z;
        const lim = visR + cg.r;
        cg.obj.visible = (dx * dx + dz * dz) <= lim * lim;
      }
      const margin = Math.max(180, streamD + 60);
      const inCoreDeep = camPos.x > (-720 + margin) && camPos.x < (620 - margin) && camPos.z > (-555 + margin) && camPos.z < (485 - margin);
      const showOuter = !inCoreDeep;
      for (const im of this._instancedMeshes) im.visible = showOuter;
      if (this._outerRoadGroup) this._outerRoadGroup.visible = showOuter;
    }

    // 1. Çöken otoyol açıklıkları: belirli bir mesafe düştükten sonra fiziksel olarak durur!
    for (let i = this.collapsingSpans.length - 1; i >= 0; i--) {
      const sp = this.collapsingSpans[i];
      if (!sp.collapsing) continue;
      sp.velY -= 16 * dt;
      sp.dropY += sp.velY * dt;
      sp.rotZ += sp.rotVel * dt;
      sp.mesh.position.y = HWY_Y + sp.dropY;
      sp.mesh.rotation.z = sp.rotZ;
      if (sp.dropY <= -13.2) {
        sp.dropY = -13.2;
        sp.mesh.position.y = HWY_Y - 13.2;
        sp.collapsing = false; // Sonraki sağlam açıklığa zarar vermeden durur!
      }
    }

    // 2. Otoyoldaki akıcı araçlar (trafik sıkışıklığı yok!)
    const carR = Math.min(235, Math.max(140, streamD + 60));
    const carR2 = carR * carR;
    for (const c of this.hwyCars) {
      const idx = Math.floor((c.x - HWY_X0) / SPAN_LEN);
      const sp = this.spans[idx];
      const deckOk = sp && sp.intact;
      if (deckOk && c.y >= HWY_Y - 0.5) {
        c.x += c.dir * c.speed * dt;
        if (c.x > HWY_X1 - 25) c.x = HWY_X0 + 25;
        if (c.x < HWY_X0 + 25) c.x = HWY_X1 - 25;
        c.y = HWY_Y;
      } else {
        // Kırık açıklığa denk gelen otoyol arabası gerçekçi şekilde düşer, sonra başa sarar
        c.vy -= 18 * dt;
        c.x += c.dir * c.speed * 0.4 * dt;
        c.y += c.vy * dt;
        c.mesh.rotation.z -= c.dir * 0.9 * dt;
        if (c.y < -4) {
          c.x = c.dir === 1 ? HWY_X0 + 30 : HWY_X1 - 30;
          c.y = HWY_Y;
          c.vy = 0;
          c.mesh.rotation.z = 0;
        }
      }
      if (camPos) {
        const d2 = (c.x - camPos.x) * (c.x - camPos.x) + (c.z - camPos.z) * (c.z - camPos.z);
        c.mesh.visible = d2 < carR2;
      }
      if (c.mesh.visible) c.mesh.position.set(c.x, c.y, c.z);
    }
  }

  dispose() {
    this.scene.remove(this.group);
    const geos = new Set();
    const mats = new Set();
    this.group.traverse((obj) => {
      if (obj.geometry) geos.add(obj.geometry);
      if (obj.material) {
        if (Array.isArray(obj.material)) for (const m of obj.material) mats.add(m);
        else mats.add(obj.material);
      }
    });
    for (const g of geos) g.dispose();
    for (const m of mats) {
      if (m.map) m.map.dispose();
      m.dispose();
    }
    this.spans = [];
    this.pillars = [];
    this.ramps = [];
    this.hwyCars = [];
    this.landRects = [];
    this._cullGroups = [];
    this._instancedMeshes = [];
  }
}
