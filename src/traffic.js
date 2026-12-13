import * as THREE from 'three';
import { PALETTE } from './teardown.js';
import { ROADS, intersections, paintSegments, onRoadFast } from './cityplan.js';

// ─────────────────────────────────────────────────────────────────────────────
// TRAFİK IŞIKLARI VE YOL TABELALARI
//  • Her kavşakta köşelere ışık direkleri konur.
//  • Yol kenarlarında ise gerçekçi, yuvarlak/sekizgen formda, yüksek çözünürlüklü
//    detaylı grafiklere sahip yol ve trafik tabelaları (DUR, PARK, 50 HIZ SINIRI,
//    YAYA GEÇİDİ, TEHLİKE/DİKKAT, YÖN OKU) yer alır.
//  • Direkler yıkıldığında tabelalar fizik kurallarıyla yere düşer ve yuvarlanır.
// ─────────────────────────────────────────────────────────────────────────────
const CYCLE = 30;
const S = 0.5;
const K = 3;
const { IRON, BLACK } = PALETTE;

export function signalState(sig, ns, t) {
  const u = (t + sig.off) % CYCLE, a = ns ? u : (u + 15) % CYCLE;
  return a < 12 ? 'green' : a < 14 ? 'yellow' : 'red';
}

const COL = {
  red: new THREE.Color(0xff2a2a),
  yellow: new THREE.Color(0xffcc22),
  green: new THREE.Color(0x2cff6a),
  off: new THREE.Color(0x1b1d22)
};

// ─────────────────────────────────────────────────────────────────────────────
// GERÇEKÇİ TRAFİK TABELASI DOKULARI (512x512 Canvas)
// ─────────────────────────────────────────────────────────────────────────────
function createStopSignCanvas() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  const cx = 256, cy = 256, r = 244;

  // Kırmızı Sekizgen
  ctx.fillStyle = '#b91c1c';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4 + Math.PI / 8;
    const x = cx + r * Math.cos(ang);
    const y = cy + r * Math.sin(ang);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();

  // Beyaz Çift Kenarlık
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4 + Math.PI / 8;
    const x = cx + (r - 18) * Math.cos(ang);
    const y = cy + (r - 18) * Math.sin(ang);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();

  // "DUR" Kalın Trafik Tipografisi
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 135px "Arial Black", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DUR', cx, cy + 8);

  return c;
}

function createParkingSignCanvas() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  const cx = 256, cy = 256, r = 244;

  // Avrupa / Türkiye Trafik Mavisi Daire
  ctx.fillStyle = '#0284c7';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Beyaz Dış Çerçeve
  ctx.lineWidth = 18;
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx, cy, r - 14, 0, Math.PI * 2);
  ctx.stroke();

  // Beyaz 'P' Sembolü
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 240px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('P', cx - 12, cy + 12);

  return c;
}

function createSpeedLimit50Canvas() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  const cx = 256, cy = 256, r = 244;

  // Beyaz Daire Zemin
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Kalın Kırmızı Halka
  ctx.lineWidth = 46;
  ctx.strokeStyle = '#dc2626';
  ctx.beginPath();
  ctx.arc(cx, cy, r - 26, 0, Math.PI * 2);
  ctx.stroke();

  // '50' Hız Sınırı Rakamı
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 175px "Arial Black", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('50', cx, cy + 12);

  return c;
}

function createPedestrianCanvas() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  const cx = 256, cy = 256, r = 244;

  // Mavi Daire Zemin
  ctx.fillStyle = '#0284c7';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Beyaz Dış Çerçeve
  ctx.lineWidth = 16;
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx, cy, r - 14, 0, Math.PI * 2);
  ctx.stroke();

  // Beyaz İç Üçgen
  const triR = 195;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(cx, cy - triR + 25);
  ctx.lineTo(cx + triR * 0.9, cy + triR * 0.65);
  ctx.lineTo(cx - triR * 0.9, cy + triR * 0.65);
  ctx.closePath();
  ctx.fill();

  // Yaya Silüeti ve Yaya Geçidi Çizgileri
  ctx.fillStyle = '#0f172a';
  for (let i = -3; i <= 3; i++) {
    ctx.fillRect(cx + i * 28 - 9, cy + 74, 18, 40);
  }

  // Yaya Kafası
  ctx.beginPath();
  ctx.arc(cx - 20, cy - 50, 19, 0, Math.PI * 2);
  ctx.fill();

  // Yaya Gövde ve Bacak Çizgileri
  ctx.lineWidth = 17;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#0f172a';

  ctx.beginPath();
  ctx.moveTo(cx - 20, cy - 30);
  ctx.lineTo(cx - 10, cy + 15);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - 10, cy + 15);
  ctx.lineTo(cx + 25, cy + 70);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - 10, cy + 15);
  ctx.lineTo(cx - 38, cy + 70);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - 25, cy - 10);
  ctx.lineTo(cx + 15, cy + 10);
  ctx.stroke();

  return c;
}

function createWarningCanvas() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  const cx = 256, cy = 256, r = 244;

  // Sarı/Amber Daire
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Beyaz Çerçeve
  ctx.lineWidth = 16;
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx, cy, r - 14, 0, Math.PI * 2);
  ctx.stroke();

  // Beyaz Üçgen Zemin
  const triR = 180;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(cx, cy - triR + 15);
  ctx.lineTo(cx + triR * 0.9, cy + triR * 0.65);
  ctx.lineTo(cx - triR * 0.9, cy + triR * 0.65);
  ctx.closePath();
  ctx.fill();

  // Kırmızı Üçgen Kenar
  ctx.lineWidth = 18;
  ctx.strokeStyle = '#dc2626';
  ctx.stroke();

  // Ünlem Sembolü "!"
  ctx.fillStyle = '#0f172a';
  if (ctx.roundRect) {
    ctx.beginPath();
    ctx.roundRect(cx - 11, cy - 55, 22, 65, 8);
    ctx.fill();
  } else {
    ctx.fillRect(cx - 11, cy - 55, 22, 65);
  }

  ctx.beginPath();
  ctx.arc(cx, cy + 38, 12, 0, Math.PI * 2);
  ctx.fill();

  return c;
}

function createArrowCanvas() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  const cx = 256, cy = 256, r = 244;

  // Mavi Daire
  ctx.fillStyle = '#0284c7';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Beyaz Çerçeve
  ctx.lineWidth = 16;
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx, cy, r - 14, 0, Math.PI * 2);
  ctx.stroke();

  // Beyaz Yön Oku
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 140);
  ctx.lineTo(cx + 90, cy - 35);
  ctx.lineTo(cx + 42, cy - 35);
  ctx.lineTo(cx + 42, cy + 125);
  ctx.lineTo(cx - 42, cy + 125);
  ctx.lineTo(cx - 42, cy - 35);
  ctx.lineTo(cx - 90, cy - 35);
  ctx.closePath();
  ctx.fill();

  return c;
}

let SIGN_TEXTURES = null;
function getSignTextures() {
  if (SIGN_TEXTURES) return SIGN_TEXTURES;
  SIGN_TEXTURES = {
    dur: new THREE.CanvasTexture(createStopSignCanvas()),
    park: new THREE.CanvasTexture(createParkingSignCanvas()),
    hiz50: new THREE.CanvasTexture(createSpeedLimit50Canvas()),
    yaya: new THREE.CanvasTexture(createPedestrianCanvas()),
    dikkat: new THREE.CanvasTexture(createWarningCanvas()),
    yon: new THREE.CanvasTexture(createArrowCanvas())
  };
  for (const k in SIGN_TEXTURES) {
    SIGN_TEXTURES[k].colorSpace = THREE.SRGBColorSpace;
    SIGN_TEXTURES[k].anisotropy = 4;
  }
  return SIGN_TEXTURES;
}

// ─────────────────────────────────────────────────────────────────────────────
// SEVİYE KURULUMU: TRAFİK IŞIKLARI & GERÇEKÇİ TABELALAR
// ─────────────────────────────────────────────────────────────────────────────
export function buildTraffic(lm) {
  const world = lm.world, b = lm.b;
  world.signals = [];
  world.signObjects = [];

  const vput = (ix, iy, iz, mat) => { world.voxels.delete(`${ix},${iy},${iz}`); world.setVoxel(ix, iy, iz, mat); };
  const free = (x, z, m = 1) => !b.blocked(x, z, m) && !onRoadFast(x, z, 0) && !lm._nearDoor(x, z, 2.5);

  // ── Kavşaklar: dört köşede yol dışı ışık direkleri ──
  const heads = [];
  const U = 0.75;
  intersections().forEach((it, idx) => {
    const hwNS = (it.ns.w - 1) / 2 + 2.2, hwEW = (it.ew.w - 1) / 2 + 2.2;
    const sig = { x: it.x, z: it.z, off: (idx * 7) % CYCLE, heads: [] };
    const corners = [
      { sx: 1, sz: -1, dir: [0, -1], ns: true, has: it.from.n },
      { sx: -1, sz: 1, dir: [0, 1], ns: true, has: it.from.s },
      { sx: -1, sz: -1, dir: [-1, 0], ns: false, has: it.from.w },
      { sx: 1, sz: 1, dir: [1, 0], ns: false, has: it.from.e }
    ];
    let placed = 0;
    for (const c of corners) {
      if (!c.has) continue;
      const px = it.x + c.sx * hwNS, pz = it.z + c.sz * hwEW;
      if (!free(px, pz, 0.5)) continue;
      const ix = Math.round(px * U / S), iz = Math.round(pz * U / S);
      for (let iy = 1; iy <= 6; iy++) vput(ix, iy, iz, IRON);
      for (let iy = 7; iy <= 9; iy++) vput(ix, iy, iz, BLACK);
      vput(ix, 10, iz, IRON);
      const h = { ix, iz, dir: c.dir, ns: c.ns, sig, key: `${ix},8,${iz}` };
      sig.heads.push(h); heads.push(h); placed++;
    }
    if (placed) world.signals.push(sig);
  });

  // Işık camları (InstancedMesh)
  const lens = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), Math.max(1, heads.length * 3));
  lens.frustumCulled = false; lens.count = heads.length * 3;
  const d = new THREE.Object3D();
  heads.forEach((h, i) => {
    for (let k = 0; k < 3; k++) {
      d.position.set(h.ix * S + h.dir[0] * 0.26, (9 - k) * S + S / 2, h.iz * S + h.dir[1] * 0.26);
      d.rotation.set(0, Math.atan2(h.dir[0], h.dir[1]), 0);
      d.updateMatrix(); lens.setMatrixAt(i * 3 + k, d.matrix); lens.setColorAt(i * 3 + k, COL.off);
    }
  });
  world.scene.add(lens);
  world.decor.push(lens);
  world.trafficLens = { mesh: lens, heads };

  // ── Gerçekçi Yol Tabelaları (Kompakt, Yuvarlak/Sekizgen, Detaylı Simgeler) ──
  const texMap = getSignTextures();
  const signKinds = ['dur', 'park', 'hiz50', 'yaya', 'dikkat', 'yon'];

  // Paylaşımlı Arka Panel, Metal Kenarlık ve Teardown Tarzı Mini Voxel Direk Materyalleri
  const sharedRimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5, metalness: 0.6 });
  const sharedBackMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.6, metalness: 0.5 });
  const sharedBracketMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7, metalness: 0.6 });
  // Daha küçük Teardown tarzı mini demir küpler (0.065m) için metalik direk materyali
  const sharedPoleMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.42, metalness: 0.78 });
  const poleCubeGeo = new THREE.BoxGeometry(0.065, 0.065, 0.065);

  // Tabelanın Ön Yüzey Materyalleri
  const frontMaterials = {};
  for (const k of signKinds) {
    frontMaterials[k] = new THREE.MeshStandardMaterial({
      map: texMap[k],
      roughness: 0.25,
      metalness: 0.15
    });
  }

  // Geometriler: daha büyük & dikey düzeltilmiş (rotateZ(PI/2) yan dönmeyi düzeltir!)
  const octGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.032, 8, 1, false, Math.PI / 8);
  octGeo.rotateX(Math.PI / 2);
  octGeo.rotateZ(Math.PI / 2);
  const circGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.032, 32);
  circGeo.rotateX(Math.PI / 2);
  circGeo.rotateZ(Math.PI / 2);

  let n = 0, signs = 0;
  const poleDummy = new THREE.Object3D();
  for (const r of ROADS) {
    if (!r.graph || r.lanes !== 1 || r.name === 'site') continue;
    for (const sg of paintSegments(r)) {
      const a0 = r.ns ? sg.z0 : sg.x0, a1 = r.ns ? sg.z1 : sg.x1, half = (r.w - 1) / 2 + 2.8;
      for (let a = a0 + 14 + (n % 7) * 3; a < a1 - 14; a += 38) {
        n++;
        const side = n % 2 ? 1 : -1;
        const px = r.ns ? r.x0 + side * half : a, pz = r.ns ? a : r.z0 + side * half;
        if (!free(px, pz, 1)) continue;
        if (intersections().some(it => Math.hypot(it.x - px, it.z - pz) < 12)) continue;

        const ix = Math.round(px * U / S), iz = Math.round(pz * U / S);
        const kind = signKinds[n % signKinds.length];

        // 1. Daha küçük (0.065m) demir küplerden oluşan direk (tek InstancedMesh ile yüksek FPS)
        const signGroup = new THREE.Group();
        const poleCubesCount = 54; // Y = 0'dan 3.50 m yüksekliğe kadar minik küpler
        const poleInst = new THREE.InstancedMesh(poleCubeGeo, sharedPoleMat, poleCubesCount);
        poleInst.castShadow = false;
        poleInst.receiveShadow = true;
        for (let py = 0; py < poleCubesCount; py++) {
          poleDummy.position.set(0, py * 0.065 - 3.48, 0);
          poleDummy.updateMatrix();
          poleInst.setMatrixAt(py, poleDummy.matrix);
        }
        poleInst.instanceMatrix.needsUpdate = true;
        signGroup.add(poleInst);

        // 2. Büyütülmüş & Düzgün Yönlü Tabela Grubu
        const geo = (kind === 'dur') ? octGeo : circGeo;
        const signMesh = new THREE.Mesh(geo, [sharedRimMat, frontMaterials[kind], sharedBackMat]);
        signMesh.castShadow = false;
        signGroup.add(signMesh);

        // Arka Metal Montaj Kelepçesi
        const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.09), sharedBracketMat);
        bracket.position.set(0, 0, -0.048);
        signGroup.add(bracket);

        // Konumlandırma: Direğin üst ucu (y = 3.5m), caddedeki sürücüye doğru bakar
        const yaw = r.ns ? (side > 0 ? 0 : Math.PI) : (side > 0 ? -Math.PI / 2 : Math.PI / 2);
        signGroup.position.set(ix * S, 3.5, iz * S);
        signGroup.rotation.y = yaw;

        signGroup.userData.farDecor = true;
        world.scene.add(signGroup);
        world.decor.push(signGroup);

        // Yıkım takibi için nesneyi kaydet
        world.signObjects.push({
          group: signGroup,
          poleInst,
          poleCubeGeo,
          poleMat: sharedPoleMat,
          poleCubesCount,
          signMesh,
          bracket,
          yaw,
          x: ix * S,
          z: iz * S,
          broken: false,
          dead: false,
          falling: false,
          upperGroup: null,
          vel: new THREE.Vector3(0, 0, 0),
          rotVel: new THREE.Vector3(0, 0, 0)
        });

        signs++;
      }
    }
  }
  world.signCount = signs;
}

// ─────────────────────────────────────────────────────────────────────────────
// ÇALIŞMA ZAMANI: TRAFİK IŞIKLARI & YIKILAN TABELALARIN DÜŞÜŞ FİZİĞİ
// ─────────────────────────────────────────────────────────────────────────────
export class TrafficLights {
  constructor(world) {
    this.world = world;
    this.t = 0;
    this.acc = 0;
    this.checkT = 0;
    this.update(0);
  }

  // Tabelayı tam ortasından ikiye kırar: alt yarısı eğilmiş metal kök olarak yerinde kalır, üst yarı + tabela uçar & yola düşer!
  snapSign(s, impactDir = null, speed = 10) {
    if (!s || s.broken || s.dead) return false;
    s.broken = true;
    s.falling = true;

    const dirX = impactDir ? impactDir.x : (Math.random() - 0.5);
    const dirZ = impactDir ? impactDir.z : (Math.random() - 0.5);
    const dl = Math.hypot(dirX, dirZ) || 1;
    const nx = dirX / dl, nz = dirZ / dl;

    if (s.poleInst) {
      const dummy = new THREE.Object3D();
      const zero = new THREE.Object3D();
      zero.scale.set(0, 0, 0);
      zero.updateMatrix();
      const splitIdx = 25;
      const tilt = 0.28; // Kırılan alt kök darbe yönüne hafifçe eğilir
      for (let py = 0; py < (s.poleCubesCount || 54); py++) {
        if (py >= splitIdx) {
          s.poleInst.setMatrixAt(py, zero.matrix);
        } else {
          const hAbove = py * 0.065;
          dummy.position.set(nx * hAbove * tilt, py * 0.065 - 3.48, nz * hAbove * tilt);
          dummy.rotation.set(nz * tilt * 0.6, 0, -nx * tilt * 0.6);
          dummy.updateMatrix();
          s.poleInst.setMatrixAt(py, dummy.matrix);
        }
      }
      s.poleInst.instanceMatrix.needsUpdate = true;
    }

    // Üst yarı direk + tabela başını ayrı fırlayan parçaya taşı
    if (s.group && this.world?.scene) {
      const upper = new THREE.Group();
      const upperPole = new THREE.Mesh(
        new THREE.BoxGeometry(0.068, 1.85, 0.068),
        s.poleMat || new THREE.MeshLambertMaterial({ color: 0x94a3b8 })
      );
      upperPole.position.set(0, 0.92, 0);
      upper.add(upperPole);

      if (s.signMesh) {
        s.group.remove(s.signMesh);
        s.signMesh.position.set(0, 1.82, 0);
        upper.add(s.signMesh);
      }
      if (s.bracket) {
        s.group.remove(s.bracket);
        s.bracket.position.set(0, 1.82, -0.048);
        upper.add(s.bracket);
      }
      upper.position.set(s.x, 1.68, s.z);
      upper.rotation.y = s.yaw || 0;
      this.world.scene.add(upper);
      if (this.world.decor) this.world.decor.push(upper);
      s.upperGroup = upper;
    }

    const launchSpd = Math.min(16, Math.max(4.5, speed * 0.72));
    s.vel.set(nx * launchSpd, 3.4 + Math.random() * 1.6, nz * launchSpd);
    s.rotVel.set(nz * (5.5 + Math.random() * 3), (Math.random() - 0.5) * 3, -nx * (5.5 + Math.random() * 3));
    if (this.world.particleSystem?.createSpark) {
      this.world.particleSystem.createSpark(new THREE.Vector3(s.x, 1.72, s.z));
    }
    return true;
  }

  rayHitSign(origin, dir, maxDist = 140) {
    const list = this.world?.signObjects;
    if (!list || !list.length || !origin || !dir) return null;
    let best = null, bestD = maxDist;
    const hitPt = new THREE.Vector3();
    for (const s of list) {
      if (!s || s.broken || s.dead || s.x == null) continue;
      // Direk eksenine en yakın nokta (y: 0.1..3.8)
      const ocX = s.x - origin.x, ocZ = s.z - origin.z;
      const horizLen2 = dir.x * dir.x + dir.z * dir.z;
      if (horizLen2 < 1e-6) continue;
      const t = (ocX * dir.x + ocZ * dir.z) / horizLen2;
      if (t <= 0.1 || t >= bestD) continue;
      hitPt.copy(origin).addScaledVector(dir, t);
      if (hitPt.y < 0.05 || hitPt.y > 4.1) continue;
      const dx = hitPt.x - s.x, dz = hitPt.z - s.z;
      const hitRad = hitPt.y > 3.0 ? 0.55 : 0.24;
      if (dx * dx + dz * dz <= hitRad * hitRad) {
        bestD = t;
        best = { sign: s, point: hitPt.clone(), dist: t };
      }
    }
    return best;
  }

  hitSignsInSphere(center, radius = 3.0) {
    const list = this.world?.signObjects;
    if (!list || !list.length || !center) return 0;
    let count = 0;
    for (const s of list) {
      if (!s || s.broken || s.dead || s.x == null) continue;
      const dx = s.x - center.x, dz = s.z - center.z;
      if (dx * dx + dz * dz <= radius * radius && center.y < 5.5) {
        if (this.snapSign(s, new THREE.Vector3(dx, 0, dz), Math.max(8, radius * 2.5))) count++;
      }
    }
    return count;
  }

  update(dt) {
    this.t += dt;
    this.acc -= dt;
    this.checkT -= dt;

    // Trafik Işıkları Renk Güncellemesi
    const tl = this.world.trafficLens;
    if (tl && this.acc <= 0) {
      this.acc = 0.25;
      const m = tl.mesh;
      tl.heads.forEach((h, i) => {
        const st = signalState(h.sig, h.ns, this.t);
        m.setColorAt(i * 3 + 0, st === 'red' ? COL.red : COL.off);
        m.setColorAt(i * 3 + 1, st === 'yellow' ? COL.yellow : COL.off);
        m.setColorAt(i * 3 + 2, st === 'green' ? COL.green : COL.off);
      });
      if (m.instanceColor) m.instanceColor.needsUpdate = true;

      // Kırılan ışık kutularının camlarını gizle
      if (this.checkT <= 0) {
        this.checkT = 1;
        const d = new THREE.Object3D();
        d.scale.set(0, 0, 0);
        d.updateMatrix();
        tl.heads.forEach((h, i) => {
          if (h.dead) return;
          const v = this.world.voxels.get(h.key);
          if (!v || !v.active) {
            h.dead = true;
            for (let k = 0; k < 3; k++) m.setMatrixAt(i * 3 + k, d.matrix);
            m.instanceMatrix.needsUpdate = true;
          }
        });
      }
    }

    // Yıkılan Tabelaların Ortadan İkiye Kırılıp Düşüş Fiziği
    if (this.world.signObjects && dt > 0) {
      const carList = [];
      if (this.world.cars) {
        if (Array.isArray(this.world.cars.cars)) {
          for (const c of this.world.cars.cars) if (c) carList.push(c);
        }
        if (this.world.cars.driven && !carList.includes(this.world.cars.driven)) {
          carList.push(this.world.cars.driven);
        }
      }
      for (const s of this.world.signObjects) {
        if (s.dead) continue;
        if (!s.falling) {
          let knocked = false;
          let hitDir = null;
          let hitSpeed = 8;
          if (s.poleKey) {
            const v = this.world.voxels.get(s.poleKey);
            if (!v || !v.active) knocked = true;
          }
          if (!knocked && s.x != null && carList.length) {
            for (const c of carList) {
              if (!c || !c.pos) continue;
              const dx = s.x - c.pos.x, dz = s.z - c.pos.z;
              const spd = Math.abs(c.speed || 0);
              const hitR2 = c === this.world.cars?.driven ? 3.4 : 2.56;
              if (dx * dx + dz * dz < hitR2 && spd > 1.5) {
                knocked = true;
                const cyaw = c.yaw ?? c.g?.rotation?.y ?? 0;
                const fwdSign = (c.speed || 0) >= 0 ? 1 : -1;
                hitDir = { x: Math.sin(cyaw) * fwdSign + dx * 0.25, z: Math.cos(cyaw) * fwdSign + dz * 0.25 };
                hitSpeed = spd;
                break;
              }
            }
          }
          if (knocked) {
            this.snapSign(s, hitDir, hitSpeed);
          }
        } else {
          const targetObj = s.upperGroup || s.group;
          s.vel.y -= 20 * dt;
          targetObj.position.addScaledVector(s.vel, dt);
          targetObj.rotation.x += s.rotVel.x * dt;
          targetObj.rotation.y += s.rotVel.y * dt;
          targetObj.rotation.z += s.rotVel.z * dt;

          const floorY = 0.22;
          if (targetObj.position.y <= floorY) {
            targetObj.position.y = floorY;
            if (Math.abs(s.vel.y) > 2.4 && !s._bounced) {
              s._bounced = true;
              s.vel.y = Math.abs(s.vel.y) * 0.32;
              s.vel.x *= 0.45;
              s.vel.z *= 0.45;
              s.rotVel.multiplyScalar(0.35);
            } else {
              s.vel.set(0, 0, 0);
              s.rotVel.set(0, 0, 0);
              s.dead = true;
            }
          }
        }
      }
    }
  }

  stateFor(sig, edge) {
    return signalState(sig, Math.abs(edge.d[1]) > Math.abs(edge.d[0]), this.t);
  }
}
