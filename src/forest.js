import * as THREE from 'three';
import { PALETTE } from './teardown.js';
import { Kit } from './kit.js';
import { onRoadFast } from './cityplan.js';

const U = 0.75;

// Büyük Orman sınırları (eski birim & metre)
export const FOREST_BOUNDS = {
  uMinX: 720, uMaxX: 1460, uMinZ: -680, uMaxZ: 680,
  minX: 720 * U, maxX: 1460 * U, minZ: -680 * U, maxZ: 680 * U,
  lakeU: { cx: 1120, cz: 0, r: 46 },
};

const CABIN_SPOTS = [
  { ux: 830, uz: -290, label: 'ORMAN BEKÇİ KULÜBESİ' },
  { ux: 1030, uz: 130, label: 'GÖL KENARI KAMP EVİ' },
  { ux: 1250, uz: -190, label: 'KUZEY DOĞA KULÜBESİ' },
];

// Matematiksel orman tepe & göl yüksekliği (terrain._setHills ve forest.js ağaçları aynı fonksiyonu kullanır)
export function forestHeightAt(xm, zm) {
  const x = xm / U, z = zm / U;
  if (x < FOREST_BOUNDS.uMinX + 4 || x > FOREST_BOUNDS.uMaxX - 4) return 0;
  if (z < FOREST_BOUNDS.uMinZ + 4 || z > FOREST_BOUNDS.uMaxZ - 4) return 0;

  // Yol üzerinde düz kalsın
  if (onRoadFast(x, z, 6)) return 0;

  // Orman kulübeleri & gözetleme kulesi etrafı düz
  for (const c of CABIN_SPOTS) {
    if (Math.hypot(x - c.ux, z - c.uz) < 26) return 0;
  }
  if (Math.hypot(x - 880, z - 240) < 20) return 0; // gözetleme kulesi

  // Orman göleti çanağı
  const lk = FOREST_BOUNDS.lakeU;
  const ld = Math.hypot(x - lk.cx, z - lk.cz);
  if (ld < lk.r + 8) {
    if (ld >= lk.r) return 0;
    const depthT = 1 - ld / lk.r;
    return -2.2 * Math.sqrt(Math.max(0, depthT));
  }

  // Orman kenarlarına yaklaştıkça yumuşak iniş
  const edgeX = Math.min(x - FOREST_BOUNDS.uMinX, FOREST_BOUNDS.uMaxX - x);
  const edgeZ = Math.min(z - FOREST_BOUNDS.uMinZ, FOREST_BOUNDS.uMaxZ - z);
  const edge = Math.min(1, Math.min(edgeX, edgeZ) / 36);
  const smoothEdge = edge * edge * (3 - 2 * edge);

  // Çok katmanlı doğal engebeli tepeler (0..12 m)
  const w1 = Math.sin(xm * 0.011) * Math.cos(zm * 0.012);
  const w2 = Math.sin(xm * 0.023 + 1.4) * Math.sin(zm * 0.019 + 0.7);
  const ridge = Math.max(0, w1 * 5.2 + w2 * 2.6 + 3.4);
  return ridge * smoothEdge;
}

function buildForestCabin(lm, cx, cz, label) {
  const w = lm.b, vw = lm.world, kit = new Kit(vw);
  const x0 = cx - 7, z0 = cz - 6, x1 = cx + 7, z1 = cz + 6;
  w.beginBuilding();
  w.footprints.push({ minX: x0 - 2, maxX: x1 + 2, minZ: z0 - 2, maxZ: z1 + 2 });
  w.fillHollowBox(x0, 1, z0, x1, 6, z1, PALETTE.WOOD, PALETTE.WOOD);
  w.fillBox(x0 - 1, 7, z0 - 1, x1 + 1, 7, z1 + 1, PALETTE.ROOF);
  w.fillBox(x0 + 1, 8, z0 + 1, x1 - 1, 8, z1 - 1, PALETTE.ROOF);

  // Ön kapı ve pencere
  w.rawClear(3 * cx - 2, 2, 3 * z0 - 1, 3 * cx + 2, 10, 3 * z0 + 1);
  w.raw(3 * (cx - 4) - 1, 4, 3 * z0, 3 * (cx - 3) + 1, 8, 3 * z0, PALETTE.GLASS);
  w.raw(3 * (cx + 3) - 1, 4, 3 * z0, 3 * (cx + 4) + 1, 8, 3 * z0, PALETTE.GLASS);
  if (vw.doors) {
    vw.doors.addHinged({ hx: (cx - 1) * U, hz: z0 * U, ax: 1, az: 0, width: 1.5, height: 2.3, y: 0.5 });
  }
  kit.sign(label, { bg: 0x14532d, fg: 0xfef08a, w: 4.8, h: 0.75 }, cx * U, 3.6, (z0 - 0.35) * U, Math.PI);

  // İç masa + sandalye + ikmal
  w.fillBox(cx - 2, 1, cz + 1, cx + 2, 2, cz + 3, PALETTE.WOOD);
  vw.propSpawns.push({ kind: 'water_bottle', x: cx * U, y: 1.2, z: (cz + 2) * U });
  vw.propSpawns.push({ kind: 'ration_pack', x: (cx + 1) * U, y: 1.2, z: (cz + 2) * U });
  vw.propSpawns.push({ kind: 'crate', x: (cx - 4) * U, y: 0.9, z: (cz + 3) * U });

  // Dışarıda kamp ateşi & kütük oturma alanı
  const fx = cx, fz = z0 - 7;
  w.fillBox(fx - 1, 1, fz - 1, fx + 1, 1, fz + 1, PALETTE.STONE);
  w.fillBox(fx, 1, fz, fx, 1, fz, PALETTE.LAMP);
  w.fillBox(fx - 4, 1, fz - 1, fx - 3, 1, fz + 2, PALETTE.WOOD);
  w.fillBox(fx + 3, 1, fz - 1, fx + 4, 1, fz + 2, PALETTE.WOOD);
  const fireLight = new THREE.PointLight(0xff7a1a, 2.2, 14, 1.5);
  fireLight.position.set(fx * U, 1.8, fz * U);
  vw.scene.add(fireLight);
  vw.decor.push(fireLight);
}

export function buildGreatForest(lm) {
  const vw = lm.world, w = lm.b, kit = new Kit(vw);
  const { uMinX, uMaxX, uMinZ, uMaxZ, lakeU } = FOREST_BOUNDS;

  // 1. Orman Zemini & Göl Yatağı
  w.fillBox(uMinX, 0, uMinZ, uMaxX, 0, uMaxZ, PALETTE.GRASS);

  // Toprak patikalar + göl kumsal kenarı
  vw.terrain.addPainter((api) => {
    const step = Math.min(0.5, (api.cell || 0.5) * 0.5);

    // Göl kıyısı kum & çanak
    for (let zm = (lakeU.cz - lakeU.r - 6) * U; zm <= (lakeU.cz + lakeU.r + 6) * U; zm += step) {
      for (let xm = (lakeU.cx - lakeU.r - 6) * U; xm <= (lakeU.cx + lakeU.r + 6) * U; xm += step) {
        const d = Math.hypot(xm / U - lakeU.cx, zm / U - lakeU.cz);
        if (d <= lakeU.r + 5) {
          api.set(xm, zm, PALETTE.SAND);
        }
      }
    }

    // Kıvrımlı toprak yürüyüş patikaları (doğu orman yolundan göle & kulübelere)
    const trails = [
      (t) => [940 + t * 240, Math.sin(t * Math.PI * 1.5) * 85],
      (t) => [940 + t * 320, -280 + t * 140 + Math.cos(t * Math.PI * 2) * 35],
      (t) => [940 + t * 280, 260 - t * 150 + Math.sin(t * Math.PI * 2) * 32],
    ];
    for (const fn of trails) {
      for (let t = 0; t <= 1; t += 0.0025) {
        const [ux, uz] = fn(t);
        for (let oz = -2.2; oz <= 2.2; oz += step) {
          for (let ox = -2.2; ox <= 2.2; ox += step) {
            if (ox * ox + oz * oz > 5) continue;
            api.set(ux * U + ox, uz * U + oz, PALETTE.BEIGE);
          }
        }
      }
    }
  });

  // 2. Orman Giriş Kemeri & Tabelası (kuzey ve güney orman yolu girişlerinde)
  for (const ez of [-430, 350]) {
    w.fillBox(724, 1, ez - 7, 726, 12, ez - 6, PALETTE.WOOD);
    w.fillBox(724, 1, ez + 6, 726, 12, ez + 7, PALETTE.WOOD);
    w.fillBox(724, 12, ez - 7, 726, 13, ez + 7, PALETTE.WOOD);
    kit.sign('🌲 BÜYÜK ORMAN MİLLİ PARKI', { bg: 0x064e3b, fg: 0xfde047, w: 9.2, h: 1.4 },
      723.5 * U, 7.2, ez * U, -Math.PI / 2);
  }

  // 3. Orman Gölü Su Yüzeyi & Ahşap İskele
  const lakeGeo = new THREE.CircleGeometry(lakeU.r * U, 48);
  lakeGeo.rotateX(-Math.PI / 2);
  const lakeMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x0284c7,
    emissiveIntensity: 0.14,
    roughness: 0.08,
    metalness: 0.25,
    transparent: true,
    opacity: 0.78,
  });
  const lakeMesh = new THREE.Mesh(lakeGeo, lakeMat);
  lakeMesh.position.set(lakeU.cx * U, 0.28, lakeU.cz * U);
  vw.scene.add(lakeMesh);
  vw.decor.push(lakeMesh);

  // Ahşap göl iskelesi
  w.fillBox(lakeU.cx - lakeU.r - 3, 1, -4, lakeU.cx - lakeU.r + 12, 1, 4, PALETTE.WOOD);
  for (const px of [lakeU.cx - lakeU.r + 4, lakeU.cx - lakeU.r + 11]) {
    for (const pz of [-4, 4]) w.fillBox(px, -3, pz, px, 2, pz, PALETTE.WOOD);
  }

  // 4. Kulübeler ve Yangın Gözetleme Kulesi
  for (const c of CABIN_SPOTS) buildForestCabin(lm, c.ux, c.uz, c.label);

  // Ahşap Orman Gözetleme Kulesi
  const wx = 880, wz = 240;
  w.beginBuilding();
  w.footprints.push({ minX: wx - 6, maxX: wx + 6, minZ: wz - 6, maxZ: wz + 6 });
  for (const dx of [-4, 4]) for (const dz of [-4, 4]) w.fillBox(wx + dx, 1, wz + dz, wx + dx, 20, wz + dz, PALETTE.WOOD);
  w.fillBox(wx - 5, 20, wz - 5, wx + 5, 21, wz + 5, PALETTE.WOOD);
  w.fillHollowBox(wx - 4, 22, wz - 4, wx + 4, 26, wz + 4, PALETTE.WOOD, PALETTE.WOOD);
  w.fillBox(wx - 5, 27, wz - 5, wx + 5, 28, wz + 5, PALETTE.ROOF);
  kit.sign('ORMAN GÖZETLEME', { bg: 0x713f12, fg: 0xfef08a, w: 5.5, h: 0.85 }, (wx - 5.5) * U, 12.2, wz * U, -Math.PI / 2);

  // 5. Yıkılabilir Voxel Ağaçlar (patikalar ve açıklıklar boyunca 84 ağaç)
  let seed = 88442211;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  let voxelCount = 0;
  for (let tries = 0; tries < 500 && voxelCount < 84; tries++) {
    const ux = Math.round(745 + rnd() * 680);
    const uz = Math.round(-640 + rnd() * 1280);
    if (onRoadFast(ux, uz, 8)) continue;
    if (Math.hypot(ux - lakeU.cx, uz - lakeU.cz) < lakeU.r + 8) continue;
    if (CABIN_SPOTS.some(c => Math.hypot(ux - c.ux, uz - c.uz) < 16)) continue;
    if (Math.hypot(ux - wx, uz - wz) < 12) continue;
    if (forestHeightAt(ux * U, uz * U) > 1.0) continue; // voxel ağaçlar düz orman tabanında olsun
    lm.tree(ux, uz, 7 + Math.floor(rnd() * 6));
    voxelCount++;
  }

  // 6. Devasa Çam & Meşe Ormanı (1.550+ instanced ağaç + 360 çalı + 140 yosunlu kaya)
  const PINE_COUNT = 950;
  const OAK_COUNT = 600;
  const BUSH_COUNT = 360;
  const ROCK_COUNT = 140;

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.92, metalness: 0.02 });
  const pineMat1 = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.86 });
  const pineMat2 = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.84 });
  const oakLeafMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.85 });
  const bushMat = new THREE.MeshStandardMaterial({ color: 0x1e7e34, roughness: 0.9 });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88 });

  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 4.0, 6);
  trunkGeo.translate(0, 2.0, 0);
  const coneLowGeo = new THREE.ConeGeometry(2.4, 5.2, 7);
  coneLowGeo.translate(0, 5.2, 0);
  const coneHighGeo = new THREE.ConeGeometry(1.75, 4.4, 7);
  coneHighGeo.translate(0, 8.2, 0);
  const oakTopGeo = new THREE.DodecahedronGeometry(2.5, 1);
  oakTopGeo.translate(0, 5.6, 0);
  const bushGeo = new THREE.DodecahedronGeometry(1.05, 0);
  bushGeo.translate(0, 0.75, 0);
  const rockGeo = new THREE.DodecahedronGeometry(0.95, 0);
  rockGeo.translate(0, 0.55, 0);

  const mPineTrunk = new THREE.InstancedMesh(trunkGeo, trunkMat, PINE_COUNT);
  const mPineLow = new THREE.InstancedMesh(coneLowGeo, pineMat1, PINE_COUNT);
  const mPineHigh = new THREE.InstancedMesh(coneHighGeo, pineMat2, PINE_COUNT);
  const mOakTrunk = new THREE.InstancedMesh(trunkGeo, trunkMat, OAK_COUNT);
  const mOakLeaf = new THREE.InstancedMesh(oakTopGeo, oakLeafMat, OAK_COUNT);
  const mBush = new THREE.InstancedMesh(bushGeo, bushMat, BUSH_COUNT);
  const mRock = new THREE.InstancedMesh(rockGeo, rockMat, ROCK_COUNT);

  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  const isClearSpot = (ux, uz) => {
    if (onRoadFast(ux, uz, 8)) return false;
    if (Math.hypot(ux - lakeU.cx, uz - lakeU.cz) < lakeU.r + 5) return false;
    if (CABIN_SPOTS.some(c => Math.hypot(ux - c.ux, uz - c.uz) < 16)) return false;
    if (Math.hypot(ux - wx, uz - wz) < 11) return false;
    return true;
  };

  let pi = 0, oi = 0, bi = 0, ri = 0;
  let guard = 0;
  while ((pi < PINE_COUNT || oi < OAK_COUNT) && guard < 12000) {
    guard++;
    const ux = 735 + rnd() * 705;
    const uz = -660 + rnd() * 1320;
    if (!isClearSpot(ux, uz)) continue;
    const xm = ux * U, zm = uz * U;
    const ym = 0.5 + forestHeightAt(xm, zm);
    const sc = 0.75 + rnd() * 0.95;
    const rotY = rnd() * Math.PI * 2;
    dummy.position.set(xm, ym - 0.15, zm);
    dummy.rotation.set((rnd() - 0.5) * 0.05, rotY, (rnd() - 0.5) * 0.05);
    dummy.scale.set(sc, sc * (0.9 + rnd() * 0.3), sc);
    dummy.updateMatrix();
    if (pi < PINE_COUNT && (oi >= OAK_COUNT || rnd() < 0.62)) {
      mPineTrunk.setMatrixAt(pi, dummy.matrix);
      mPineLow.setMatrixAt(pi, dummy.matrix);
      mPineHigh.setMatrixAt(pi, dummy.matrix);
      cTmp.setHex(0x166534).offsetHSL((rnd() - 0.5) * 0.04, 0.04, (rnd() - 0.5) * 0.06);
      mPineLow.setColorAt(pi, cTmp);
      mPineHigh.setColorAt(pi, cTmp.clone().offsetHSL(0, 0, 0.04));
      pi++;
    } else if (oi < OAK_COUNT) {
      mOakTrunk.setMatrixAt(oi, dummy.matrix);
      mOakLeaf.setMatrixAt(oi, dummy.matrix);
      cTmp.setHex(rnd() < 0.14 ? 0xd97706 : 0x22c55e).offsetHSL((rnd() - 0.5) * 0.03, 0, (rnd() - 0.5) * 0.07);
      mOakLeaf.setColorAt(oi, cTmp);
      oi++;
    }
  }
  while (bi < BUSH_COUNT && guard < 16000) {
    guard++;
    const ux = 735 + rnd() * 705, uz = -660 + rnd() * 1320;
    if (!isClearSpot(ux, uz)) continue;
    const xm = ux * U, zm = uz * U, ym = 0.5 + forestHeightAt(xm, zm);
    const sc = 0.65 + rnd() * 1.1;
    dummy.position.set(xm, ym - 0.1, zm);
    dummy.rotation.set(0, rnd() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * 0.85, sc);
    dummy.updateMatrix();
    mBush.setMatrixAt(bi++, dummy.matrix);
  }
  while (ri < ROCK_COUNT && guard < 18000) {
    guard++;
    const ux = 735 + rnd() * 705, uz = -660 + rnd() * 1320;
    if (!isClearSpot(ux, uz)) continue;
    const xm = ux * U, zm = uz * U, ym = 0.5 + forestHeightAt(xm, zm);
    const sc = 0.7 + rnd() * 1.8;
    dummy.position.set(xm, ym - 0.15, zm);
    dummy.rotation.set(rnd() * 0.5, rnd() * Math.PI * 2, rnd() * 0.5);
    dummy.scale.set(sc, sc * 0.75, sc * 1.15);
    dummy.updateMatrix();
    mRock.setMatrixAt(ri++, dummy.matrix);
  }

  mPineTrunk.count = pi; mPineLow.count = pi; mPineHigh.count = pi;
  mOakTrunk.count = oi; mOakLeaf.count = oi;
  mBush.count = bi; mRock.count = ri;
  for (const m of [mPineTrunk, mPineLow, mPineHigh, mOakTrunk, mOakLeaf, mBush, mRock]) {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.castShadow = true;
    m.receiveShadow = true;
    vw.scene.add(m);
    vw.decor.push(m);
  }

  // Orman köpekleri & kamp kedileri
  vw.dogs = vw.dogs || [];
  vw.marketCats = vw.marketCats || [];
  for (const c of CABIN_SPOTS) {
    vw.dogs.push({ x: (c.ux - 4) * U, y: 0.5, z: (c.uz - 6) * U, bounds: { minX: 540, maxX: 1090, minZ: -500, maxZ: 500 } });
    vw.marketCats.push({ x: (c.ux + 3) * U, y: 0.5, z: (c.uz - 5) * U, bounds: { minX: 540, maxX: 1090, minZ: -500, maxZ: 500 } });
  }
}
