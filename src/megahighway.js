import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { VOXEL_SIZE } from './config.js';
import { sound } from './audio.js';

// ─────────────────────────────────────────────────────────────────────────────
// HAVADAKİ 8 ŞERİTLİ OTOYOL SİSTEMİ (10× Klonlanmış Metropol İçin)
//  • 10 kopya şehri birbirine bağlayan havadaki yıkılabilir 8 şeritli otoyol.
//  • 4 şerit geliş + uzun orta beton bariyer + 4 şerit gidiş (sağdan akış).
//  • Ayaklar kırıldığında sadece desteksiz açıklık çöker, sonraki sağlam ayakta durur.
//  • Şehirlerin içine bağlanan tek şeritli çıkış rampaları + üst tabelalar.
//  • Akıcı, trafiksiz otoyol arabaları (+ çok nadiren sakin polis devriyesi).
// ─────────────────────────────────────────────────────────────────────────────

export const HWY_Z = 520;        // Haritanın tam ÖNÜNDE (Güneyde)
export const HWY_Y = 14.0;       // Havadaki tabliye yüksekliği
export const HWY_HALF_W = 16.0;  // Toplam 32m (4 şerit + orta bariyer + 4 şerit)
export const HWY_X0 = -480;
export const HWY_X1 = 3550;
export const SPAN_LEN = 50;
export const GROUND_OUTER_Y = 0.5;

const OUTER_EXIT_DEFS = [
  [-1760, 'KUZEYBATI & GÜNEYBATI ÇIKIŞI ↗'],
  [-1325, 'BATI ŞEHİR MERKEZ ÇIKIŞI ↗'],
  [-175,  'GÜNEY METROPOL BULVARINA DOĞRU ↗'],
  [275,   'GÜNEY DOĞU BOĞAZYAKA ÇIKIŞI ↗'],
  [1425,  'DOĞU ŞEHİR ÇIKIŞI ↗'],
  [1875,  'DOĞU BOĞAZYAKA & PARK ÇIKIŞI ↗'],
  [3025,  'BÜYÜK DOĞU METROPOLÜ ÇIKIŞI ↗']
];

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

    this.landRects = [];     // Dış 5× büyütülmüş metropol kara parçaları { x0, x1, z0, z1 }
    this.spans = [];         // 50m'lik modüler otoyol tabliyeleri
    this.pillars = [];       // Yıkılabilir beton destek ayakları
    this.collapsingSpans = [];
    this.ramps = [];         // Giriş ve tek şeritli ileri kıvrımlı çıkış rampaları
    this.hwyCars = [];       // Otoyolda akıcı giden araçlar (24 araçlık O(1) yerel havuz)
    this.sectorMap = new Map(); // Uzamsal sektör önbelleği: "sx,sz" -> THREE.Group
    this.plazaLandmarks = [];
    this._activeSectors = new Set();
    this._lastCamSectorKey = null;
    this._visSpanWindow = [-1, -1];
    this._instancedMeshes = [];
    this._cullGroups = [];   // Rampalar, tabelalar, dış meydanlar için mesafe gizleme listesi
    this._outerRoadGroup = null;
    this._cullTimer = 999;   // İlk karede hemen gizleme çalışsın

    this._buildElevatedHighway();
    this._buildRampsAndSigns();
    this._buildHighwayTraffic();

    this.scene.add(this.group);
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
    const eastGaps = [[-1340, -1260], [260, 340], [1860, 1940]];
    const westGaps = [[-1690, -1600], [-1395, -1305], [-310, -220], [-35, 35], [260, 340], [1510, 1600], [1805, 1895], [3110, 3200]];
    const inGap = (gaps, a, b) => gaps.some(([g0, g1]) => b >= g0 && a <= g1);

    // Paylaşılan + birleştirilmiş geometriler; 1280 açıklık SADECE kameraya yaklaşınca tembel (lazy) örneklenir!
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

    this._hwyAssets = {
      eastGaps, westGaps, inGap,
      deckArmGeo, asphaltGeo, yelGeo, dashesGeo, poleGeo, lampsGeo, barrierGeos, pBodyGeo, pCapGeo,
      roadMat, slabSideMat, whiteMat, yellowMat, barrierMat, pillarMat, lampMat
    };

    for (let i = 0; i < count; i++) {
      const x0 = HWY_X0 + i * SPAN_LEN;
      const x1 = x0 + SPAN_LEN;
      const cx = (x0 + x1) * 0.5;
      const spanPillarIndices = [];
      for (const pz of [-9.5, 9.5]) {
        spanPillarIndices.push(this.pillars.length);
        this.pillars.push({
          idx: this.pillars.length,
          x: x0, y: HWY_Y * 0.5, z: HWY_Z + pz,
          hp: 120,
          alive: true,
          spanIndex: i,
          mesh: null
        });
      }
      this.spans.push({
        idx: i, x0, x1, cx,
        mesh: null,
        pillarIndices: spanPillarIndices,
        intact: true,
        collapsing: false,
        velY: 0, rotVel: 0, dropY: 0, rotZ: 0
      });
    }
  }

  _materializeSpan(sp) {
    if (!sp || sp.mesh) return;
    const A = this._hwyAssets;
    const spanGroup = new THREE.Group();
    spanGroup.position.set(sp.cx, HWY_Y, HWY_Z);

    const eastGuard = !A.inGap(A.eastGaps, sp.x0, sp.x1);
    const westGuard = !A.inGap(A.westGaps, sp.x0, sp.x1);
    const bGeo = A.barrierGeos[`${eastGuard ? 1 : 0}_${westGuard ? 1 : 0}`];

    const deckArm = new THREE.Mesh(A.deckArmGeo, A.slabSideMat);
    const asphalt = new THREE.Mesh(A.asphaltGeo, A.roadMat);
    const barrier = new THREE.Mesh(bGeo, A.barrierMat);
    const yel = new THREE.Mesh(A.yelGeo, A.yellowMat);
    const dashes = new THREE.Mesh(A.dashesGeo, A.whiteMat);
    const pole = new THREE.Mesh(A.poleGeo, A.slabSideMat);
    const lamps = new THREE.Mesh(A.lampsGeo, A.lampMat);
    for (const m of [deckArm, asphalt, barrier, yel, dashes, pole, lamps]) {
      m.matrixAutoUpdate = false;
      m.updateMatrix();
    }
    spanGroup.add(deckArm, asphalt, barrier, yel, dashes, pole, lamps);
    spanGroup.visible = false;
    spanGroup.matrixAutoUpdate = false;
    spanGroup.updateMatrix();
    spanGroup.updateMatrixWorld(true);
    this.group.add(spanGroup);
    sp.mesh = spanGroup;

    for (const pi of sp.pillarIndices) {
      const p = this.pillars[pi];
      if (!p || p.mesh) continue;
      const pz = p.z - HWY_Z;
      const pMesh = new THREE.Mesh(A.pBodyGeo, A.pillarMat);
      pMesh.position.set(p.x, (HWY_Y - 1.3 - 2.5) * 0.5, p.z);
      pMesh.matrixAutoUpdate = false; pMesh.updateMatrix();
      const cap = new THREE.Mesh(A.pCapGeo, A.slabSideMat);
      cap.position.set(p.x, HWY_Y - 1.6, HWY_Z + pz * 0.55);
      cap.matrixAutoUpdate = false; cap.updateMatrix();
      const pg = new THREE.Group();
      pg.add(pMesh, cap);
      pg.visible = false;
      pg.matrixAutoUpdate = false; pg.updateMatrix(); pg.updateMatrixWorld(true);
      this.group.add(pg);
      p.mesh = pg;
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
      rampG.visible = false;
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

    // A2. İKİ OTOYOL UCUNDA AŞAĞI İNEREK DARALAN (8→4→2 ŞERİT) YERLEŞİK ŞEHİR BAĞLANTILARI!
    const addTaperedHwyEnd = (xStart, dirX, labelTxt) => {
      // Adım 1: 8 şeritten 4 şeride daralan hafif eğimli iniş (len 44m, width 32m -> 18m)
      // Adım 2: 4 şeritten 2 şeride (tek gidiş-tek geliş) daralıp zemine oturan uzun rampa (len 76m, width 18m -> 8.6m)
      const gEnd = new THREE.Group();
      const segDefs = [
        { d0: 0,   d1: 38,  y0: HWY_Y,       y1: 9.2,            w: 22.0 },
        { d0: 38,  d1: 78,  y0: 9.2,         y1: 4.5,            w: 14.0 },
        { d0: 78,  d1: 122, y0: 4.5,         y1: GROUND_OUTER_Y, w: 8.8  },
        { d0: 122, d1: 175, y0: GROUND_OUTER_Y, y1: GROUND_OUTER_Y, w: 8.4 } // 2 şeritli şehir yolu devamı
      ];
      const yelStripMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
      const segs = [];
      for (const sd of segDefs) {
        const ax = xStart + dirX * sd.d0, bx = xStart + dirX * sd.d1;
        const len = Math.abs(bx - ax), dy = sd.y1 - sd.y0;
        const len3 = Math.hypot(len, dy);
        const cx = (ax + bx) * 0.5, cy = (sd.y0 + sd.y1) * 0.5;
        const pitch = Math.atan2(dy, len) * (dirX > 0 ? 1 : -1);
        const sg = new THREE.Group();
        sg.position.set(cx, cy, HWY_Z);
        sg.rotation.z = pitch;
        const deck = new THREE.Mesh(new THREE.BoxGeometry(len3 + 0.6, 0.72, sd.w), concreteMat);
        deck.position.y = -0.36; deck.matrixAutoUpdate = false; deck.updateMatrix();
        const roadTop = new THREE.Mesh(new THREE.BoxGeometry(len3 + 0.6, 0.08, sd.w - 0.8), roadMat);
        roadTop.position.y = -0.02; roadTop.matrixAutoUpdate = false; roadTop.updateMatrix();
        const midLine = new THREE.Mesh(new THREE.BoxGeometry(len3 - 2.0, 0.09, 0.24), yelStripMat);
        midLine.position.y = 0.02; midLine.matrixAutoUpdate = false; midLine.updateMatrix();
        const gRailGeo = new THREE.BoxGeometry(len3 + 0.6, 0.68, 0.34);
        const gl = new THREE.Mesh(gRailGeo, guardMat); gl.position.set(0, 0.32, -sd.w * 0.5 + 0.18);
        const gr = new THREE.Mesh(gRailGeo, guardMat); gr.position.set(0, 0.32, sd.w * 0.5 - 0.18);
        gl.matrixAutoUpdate = false; gl.updateMatrix(); gr.matrixAutoUpdate = false; gr.updateMatrix();
        sg.add(deck, roadTop, midLine, gl, gr);
        sg.matrixAutoUpdate = false; sg.updateMatrix();
        gEnd.add(sg);
        if (cy > 2.2) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(1.5, cy, 1.5), concreteMat);
          leg.position.set(cx, cy * 0.5 - 0.2, HWY_Z);
          leg.matrixAutoUpdate = false; leg.updateMatrix();
          gEnd.add(leg);
        }
        segs.push({ x0: ax, y0: sd.y0, z0: HWY_Z, x1: bx, y1: sd.y1, z1: HWY_Z, halfW: sd.w * 0.5 });
      }
      gEnd.visible = false; gEnd.matrixAutoUpdate = false; gEnd.updateMatrix(); gEnd.updateMatrixWorld(true);
      this.group.add(gEnd);
      this._cullGroups.push({ obj: gEnd, x: xStart + dirX * 85, z: HWY_Z, r: 160 });
      this.ramps.push({ segs });
      this._placeGantrySign(xStart - dirX * 15, HWY_Y, HWY_Z, dirX > 0 ? -Math.PI * 0.5 : Math.PI * 0.5, labelTxt, 'OTOYOL SONU → 2 ŞERİDE BİRLEŞİM ↓', '#7c2d12');
    };
    addTaperedHwyEnd(HWY_X0, -1, 'BATI OTOYOL ÇIKIŞI ↓');
    addTaperedHwyEnd(HWY_X1,  1, 'DOĞU OTOYOL ÇIKIŞI ↓');

    // B. Çevre Birleşik Ada 3 & Merkez Şehir Çıkış Rampaları (yalnız kara üstü!)
    const exits = [
      { x: 1580,  dir: -1, t1: 'ADA 3 MERKEZ BULVARINA ↗',            t2: 'BİRLEŞİK KITA ÇIKIŞI • SAĞA DÖNÜŞ', bg: '#0369a1' },
      { x: 1875,  dir: -1, t1: 'ADA 3 BOĞAZYAKA YAKASINA ↗',          t2: 'BİRLEŞİK KITA ÇIKIŞI • SAĞA DÖNÜŞ', bg: '#065f46' },
      { x: 3180,  dir: -1, t1: 'ADA 3 DOĞU METROPOLÜNE ↗',            t2: 'BİRLEŞİK KITA ÇIKIŞI • SAĞA DÖNÜŞ', bg: '#0369a1' },
      { x: -240,  dir: -1, t1: 'MERKEZ ŞEHİR BULVARINA DOĞRU ↗',      t2: 'ADA 1 MERKEZ ÇIKIŞI • SAĞA DÖNÜŞ',  bg: '#0369a1' }
    ];

    for (const ex of exits) {
      const s = ex.dir; // -1 = -X gidiş (-Z kuzey şehirlere iner)
      const zStart = HWY_Z + s * (HWY_HALF_W - 1.5);
      addSegRamp([
        { x: ex.x,          y: HWY_Y,      z: zStart },
        { x: ex.x + s * 32, y: HWY_Y - 2.6, z: zStart + s * 16 },
        { x: ex.x + s * 62, y: HWY_Y - 6.8, z: zStart + s * 42 },
        { x: ex.x + s * 86, y: HWY_Y - 11.0, z: zStart + s * 72 },
        { x: ex.x + s * 102, y: GROUND_OUTER_Y, z: zStart + s * 102 }
      ], 5.8);

      // Güneydeki şehirlerin kuzey doğu yakasına (z=680 -> yerel -400) inen rampa
      if (ex.x > -1900 && ex.x < 2100 && (ex.x === -1325 || ex.x === 275 || ex.x === 1875)) {
        const zS = HWY_Z + (HWY_HALF_W - 1.5);
        addSegRamp([
          { x: ex.x,       y: HWY_Y,      z: zS },
          { x: ex.x + 35,  y: HWY_Y - 3.2, z: zS + 32 },
          { x: ex.x + 70,  y: HWY_Y - 7.4, z: zS + 75 },
          { x: ex.x + 102, y: HWY_Y - 11.2, z: zS + 115 },
          { x: ex.x + 125, y: GROUND_OUTER_Y, z: zS + 146 }
        ], 5.8);
      }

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
    g.visible = false;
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

    for (let i = 0; i < 24; i++) {
      const dir = i < 12 ? 1 : -1;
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

      const x = -420 + (i / 24) * 840;
      carG.position.set(x, HWY_Y, HWY_Z + zOff);
      carG.rotation.y = dir === 1 ? 0 : Math.PI;
      carG.visible = false;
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
    if (p.mesh) p.mesh.visible = false;
    if (sound.playExplosion) sound.playExplosion(0.65);
    this.vw.particleSystem?.createExplosion?.(new THREE.Vector3(p.x, HWY_Y * 0.4, p.z), 6, 0x94a3b8);

    // Desteği kırılan tabliyeyi çökmeye başlat — sadece desteksiz yerel açıklık çöker, sonraki sağlam ayakta durur!
    const sp = this.spans[p.spanIndex];
    if (sp && sp.intact) {
      this._materializeSpan(sp);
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
        this._materializeSpan(prev);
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

  // ── 7. O(1) HER KARE GÜNCELLEME: PENCERE TABLİYE & YEREL TRAFİK (0 KASMA) ──
  update(dt, camPos = null) {
    const streamD = this.vw?.streamDist || 150;
    const visR = Math.max(175, streamD + 85);

    // 0. O(1) Mesafe bazlı görünürlük & otoyol açıklık pencereleme
    this._cullTimer += dt;
    if (camPos) {
      // O(1) Tembel Otoyol açıklık & ayak pencereleme + rampa gizleme
      if (this._cullTimer >= 0.12) {
        this._cullTimer = 0;
        const nearHwy = Math.abs(HWY_Z - camPos.z) <= visR;
        const padSpans = Math.ceil(visR / SPAN_LEN) + 1;
        let newI0 = -1, newI1 = -2;
        if (nearHwy) {
          const ci = Math.floor((camPos.x - HWY_X0) / SPAN_LEN);
          newI0 = Math.max(0, ci - padSpans);
          newI1 = Math.min(this.spans.length - 1, ci + padSpans);
        }
        const [oldI0, oldI1] = this._visSpanWindow;
        if (newI0 !== oldI0 || newI1 !== oldI1) {
          if (oldI0 >= 0) {
            for (let i = oldI0; i <= oldI1; i++) {
              if (i >= newI0 && i <= newI1) continue;
              const sp = this.spans[i];
              if (sp && sp.mesh && !sp.collapsing) sp.mesh.visible = false;
              if (sp) for (const pi of sp.pillarIndices) {
                const p = this.pillars[pi];
                if (p && p.mesh) p.mesh.visible = false;
              }
            }
          }
          if (newI0 >= 0) {
            for (let i = newI0; i <= newI1; i++) {
              const sp = this.spans[i];
              if (!sp) continue;
              this._materializeSpan(sp);
              if (sp.mesh) sp.mesh.visible = true;
              for (const pi of sp.pillarIndices) {
                const p = this.pillars[pi];
                if (p && p.mesh) p.mesh.visible = !!p.alive;
              }
            }
          }
          this._visSpanWindow = [newI0, newI1];
        }

        for (const cg of this._cullGroups) {
          const dx = cg.x - camPos.x, dz = cg.z - camPos.z;
          const lim = visR + cg.r;
          cg.obj.visible = (dx * dx + dz * dz) <= lim * lim;
        }
      }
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
        sp.collapsing = false;
      }
    }

    // 2. 24 araçlık yerel otoyol trafiği (oyuncu 20 km otoyolun neresindeyse trafiği etrafında akıcı tutar!)
    const nearCars = !!(camPos && Math.abs(HWY_Z - camPos.z) < 420 && camPos.x >= HWY_X0 - 300 && camPos.x <= HWY_X1 + 300);
    if (!nearCars) {
      for (const c of this.hwyCars) c.mesh.visible = false;
      return;
    }
    const cxMin = Math.max(HWY_X0 + 25, camPos.x - 420);
    const cxMax = Math.min(HWY_X1 - 25, camPos.x + 420);
    const spanW = Math.max(200, cxMax - cxMin);
    const carR2 = Math.pow(Math.min(260, visR), 2);
    for (const c of this.hwyCars) {
      const idx = Math.floor((c.x - HWY_X0) / SPAN_LEN);
      const sp = this.spans[idx];
      const deckOk = sp && sp.intact;
      if (deckOk && c.y >= HWY_Y - 0.5) {
        c.x += c.dir * c.speed * dt;
        if (c.x > cxMax) c.x -= spanW;
        if (c.x < cxMin) c.x += spanW;
        c.y = HWY_Y;
      } else {
        c.vy -= 18 * dt;
        c.x += c.dir * c.speed * 0.4 * dt;
        c.y += c.vy * dt;
        c.mesh.rotation.z -= c.dir * 0.9 * dt;
        if (c.y < -4) {
          c.x = c.dir === 1 ? cxMin + 20 : cxMax - 20;
          c.y = HWY_Y;
          c.vy = 0;
          c.mesh.rotation.z = 0;
        }
      }
      const d2 = (c.x - camPos.x) * (c.x - camPos.x) + (c.z - camPos.z) * (c.z - camPos.z);
      c.mesh.visible = d2 < carR2;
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
    this.sectorMap.clear();
    this.plazaLandmarks = [];
    this._activeSectors.clear();
    this._cullGroups = [];
    this._instancedMeshes = [];
  }
}
