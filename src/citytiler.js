import * as THREE from 'three';
import { VOXEL_SIZE, IS_MOBILE } from './config.js';

// ─────────────────────────────────────────────────────────────────────────────
// 3 ANA ADA DÜNYASI (CityTiler):
//  • Ada 1 (Batı Şehir) + Ada 2 (Doğu Şehir) merkezde yer alır.
//  • Ada 3 (Birleşik Dev Doğu Kıtası): eskiden parçalı olan adalar birleştirilip
//    kesintisiz tek dev (~3× büyük) 3. ada haline getirildi (sıfır parça ada!).
// ─────────────────────────────────────────────────────────────────────────────

export const TILE_W = 1600; // VOXEL_SIZE (0.5 m) katı -> 3200 grid hücresi; ana şehir ~1552.5 m genişlikte
export const TILE_D = 1080; // VOXEL_SIZE (0.5 m) katı -> 2160 grid hücresi; ana şehir ~981.5 m derinlikte
export const TILE_W_VOX = Math.round(TILE_W / VOXEL_SIZE);
export const TILE_D_VOX = Math.round(TILE_D / VOXEL_SIZE);

export const CITY_TILES = [
  { tx:  0, tz:  0, name: 'MERKEZ ŞEHİR', island: 1 },
  { tx:  1, tz: -1, name: 'BÜYÜK DOĞU KUZEY', island: 3 },
  { tx:  1, tz:  0, name: 'BÜYÜK DOĞU MERKEZ', island: 3 },
  { tx:  2, tz: -1, name: 'BÜYÜK DOĞU KUZEYDOĞU', island: 3 },
  { tx:  2, tz:  0, name: 'BÜYÜK DOĞU UCU', island: 3 },
  { tx:  1, tz:  1, name: 'BÜYÜK DOĞU GÜNEY', island: 3 },
  { tx:  2, tz:  1, name: 'BÜYÜK DOĞU GÜNEYDOĞU', island: 3 }
];

export const TILED_WORLD_BOUNDS = {
  minX: -1150,
  maxX: 3880,
  minZ: -1620,
  maxZ: 1620,
  maxY: 220
};

const BRIDGE_DECK_Y = 1.3;
const BRIDGE_HALF_W = 6.5;
const BRIDGE_RAMP = 14.0;
const GROUND_BASE_Y = 0.5;

const _tmpMat = new THREE.Matrix4();
const _zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
const _tmpCol = new THREE.Color();

export class CityTiler {
  constructor(scene, voxelWorld) {
    this.scene = scene;
    this.vw = voxelWorld;
    this.worldBounds = { ...TILED_WORLD_BOUNDS };

    this.tiles = CITY_TILES.map((t) => ({
      tx: t.tx,
      tz: t.tz,
      key: `${t.tx},${t.tz}`,
      name: t.name,
      ox: t.tx * TILE_W,
      oz: t.tz * TILE_D,
      voxOx: t.tx * TILE_W_VOX,
      voxOz: t.tz * TILE_D_VOX,
      isCore: t.tx === 0 && t.tz === 0
    }));

    this.tileMap = new Map();
    for (const t of this.tiles) this.tileMap.set(t.key, t);

    this.coreBounds = { minX: -1020, maxX: 800, minZ: -580, maxZ: 480 };
    this.coreMidX = -230;
    this.coreMidZ = -20;
    this.coreMidVx = Math.round(this.coreMidX / VOXEL_SIZE);
    this.coreMidVz = Math.round(this.coreMidZ / VOXEL_SIZE);

    this.sourceChunks = [];
    this.sourceChunkIndexMap = new Map();
    this.coreFallback = new Map();       // çekirdek şehirde çökme ile silinen voxellerin kopya şehirler için yedeği
    this.tileDestroyed = new Map();      // tileKey -> Set<"lix,iy,liz">
    this.tileWokenChunks = new Map();    // tileKey -> Set<ci> (komşu kırılınca yüzeyi açılan çanklar)
    this.mountedTiles = new Map();       // tileKey -> { tile, group, chunkProxies }

    this.decorRoot = null;
    this.activeTile = this.tileMap.get('0,0');
    this.activeTileOffset = { x: 0, z: 0 };

    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'CityTilerRoot';
    this.rootGroup.matrixAutoUpdate = false;
    this.scene.add(this.rootGroup);

    this.bridges = [];
    this.connectorRects = [
      // Ada 3 içindeki mahalleleri birbirine dikip tek bir 3× büyük kıtaya dönüştüren kesintisiz kara bağları
      { minX: 980,  maxX: 2180, minZ: -640,  maxZ: -460 }, // (1,-1) <-> (1,0) arası birleşik kara
      { minX: 980,  maxX: 2180, minZ:  420,  maxZ:  620 }, // (1,0)  <-> (1,1) arası birleşik kara
      { minX: 2040, maxX: 2680, minZ: -520,  maxZ:  480 }, // (1,0)  <-> (2,0) arası birleşik kara
      { minX: 2560, maxX: 3720, minZ: -640,  maxZ: -460 }, // (2,-1) <-> (2,0) arası birleşik kara
      { minX: 2560, maxX: 3720, minZ:  420,  maxZ:  620 }, // (2,0)  <-> (2,1) arası birleşik kara
      { minX: 2040, maxX: 2680, minZ: -1580, maxZ: -560 }, // (1,-1) <-> (2,-1) arası birleşik kara
      { minX: 2040, maxX: 2680, minZ:  560,  maxZ: 1580 }  // (1,1)  <-> (2,1) arası birleşik kara
    ];
    this.connectorBoxes = [];
    this._bridgeAssets = null;
    this._connectorGroup = null;
    this._cullTimer = 99;
    this._attached = false;
  }

  attach() {
    if (this._attached) return;
    this._attached = true;
    const vw = this.vw;
    if (vw.terrain && vw.terrain.bounds) {
      const b = vw.terrain.bounds;
      this.coreBounds = { minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ };
      this.coreMidX = (b.minX + b.maxX) * 0.5;
      this.coreMidZ = (b.minZ + b.maxZ) * 0.5;
      this.coreMidVx = Math.round(this.coreMidX / VOXEL_SIZE);
      this.coreMidVz = Math.round(this.coreMidZ / VOXEL_SIZE);
      vw.terrain.tiler = this;
    }

    // Çekirdek chunk gruplarını + köprü tabliyesini kaynak listeye al
    this.sourceChunks = [];
    this.sourceChunkIndexMap.clear();
    const pushChunk = (cg, isBridge = false) => {
      if (!cg || !cg.isChunkGroup) return;
      const geo = cg._sharedMergedGeo || (cg.merged && cg.merged.geometry) || null;
      if (!geo) return;
      let cx = cg.userData?.center?.x;
      let cz = cg.userData?.center?.z;
      if (cx === undefined || cz === undefined) {
        let sx = 0, sz = 0;
        const list = cg.list || [];
        for (let i = 0; i < list.length; i++) { sx += list[i].x; sz += list[i].z; }
        cx = list.length ? sx / list.length : 0;
        cz = list.length ? sz / list.length : 0;
      }
      const ci = this.sourceChunks.length;
      this.sourceChunkIndexMap.set(cg, ci);
      this.sourceChunks.push({
        mesh: cg,
        geo,
        material: cg.material,
        cx,
        cz,
        isLandmark: !!cg.userData?.isLandmark || isBridge
      });
    };

    for (let i = 0; i < (vw.chunkMeshes || []).length; i++) {
      pushChunk(vw.chunkMeshes[i], false);
    }
    if (vw.bridge && vw.bridge.groups) {
      for (let i = 0; i < vw.bridge.groups.length; i++) {
        pushChunk(vw.bridge.groups[i].mesh, true);
      }
    }

    // Tüm dekor objelerini (tabelalar, iç eşyalar, ışıklar, köprü ipleri) aktif karoyla taşınabilen kök gruba al
    this.decorRoot = new THREE.Group();
    this.decorRoot.name = 'CityTilerDecorRoot';
    this.decorRoot.matrixAutoUpdate = false;
    this.scene.add(this.decorRoot);
    if (vw.decor && vw.decor.length) {
      for (let i = 0; i < vw.decor.length; i++) {
        const o = vw.decor[i];
        if (o && o.parent === this.scene) {
          this.decorRoot.add(o);
        }
      }
    }

    this._buildInterCityBridges();
    this._buildIsland3LandConnectors();
  }

  _buildIsland3LandConnectors() {
    const cg = new THREE.Group();
    cg.name = 'Island3Connectors';
    cg.matrixAutoUpdate = false;
    const landMat = new THREE.MeshLambertMaterial({ color: 0x5a7f42 });
    const roadMat = new THREE.MeshLambertMaterial({ color: 0x2e3136 });
    const concreteMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
    this.connectorBoxes = [];

    for (const r of this.connectorRects) {
      const w = r.maxX - r.minX, d = r.maxZ - r.minZ;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.7, d), landMat);
      slab.position.set((r.minX + r.maxX) * 0.5, 0.15, (r.minZ + r.maxZ) * 0.5);
      slab.receiveShadow = true;
      slab.matrixAutoUpdate = false;
      slab.updateMatrix();
      cg.add(slab);
      // Geniş birleştirici bulvar şeridi
      const alongZ = w >= d;
      const rSlab = new THREE.Mesh(
        new THREE.BoxGeometry(alongZ ? 18 : w, 0.74, alongZ ? d : 18),
        roadMat
      );
      rSlab.position.set((r.minX + r.maxX) * 0.5, 0.16, (r.minZ + r.maxZ) * 0.5);
      rSlab.matrixAutoUpdate = false;
      rSlab.updateMatrix();
      cg.add(rSlab);
    }

    // Ada 3'teki iki şehir sütunu (tx=1 ve tx=2) arasındaki alanı: DÜZENLİ DEV GÖKDELENLER & LÜKS METROPOLÜ olarak kur!
    // En kısa gökdelen bile mevcut oyundaki en uzun gökdelenden (>= 44 m) uzundur; süper kuleler 108 m'ye çıkar!
    const facadeColors = [0xe2e8f0, 0x1e293b, 0x334155, 0x0f172a, 0xcbd5e1, 0x1e3a8a];
    const crownGlows = [0x38bdf8, 0xfacc15, 0x22d3ee, 0xa855f7, 0x10b981];
    const bldInstances = facadeColors.map(() => []);
    const glassInstances = [];
    const roofInstances = [];
    const spireInstances = [];
    const lampPoleInstances = [];
    const lampBulbInstances = [];
    const binInstances = [];
    const villaWalls = [];
    const villaGlass = [];
    const villaPools = [];
    const zones = [
      { z0: -1480, z1: -620, midZ: -1070, kind: 'luxury_villas' },
      { z0: -470,  z1: 450,  midZ: -20,   kind: 'mega_metropol' },
      { z0: 620,   z1: 1480, midZ: 1070,  kind: 'corporate_towers' }
    ];
    let seed = 719341;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

    const plazaMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
    const whiteMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
    const poolMat = new THREE.MeshBasicMaterial({ color: 0x06b6d4 });
    const glassCurMat = new THREE.MeshLambertMaterial({ color: 0x7dd3fc });
    const spireMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const destructibleTowers = [];

    // Kaldırım betonu şeritleri (x: 2180..2485)
    for (const zn of zones) {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(305, 0.72, zn.z1 - zn.z0), concreteMat);
      pad.position.set(2332.5, 0.155, (zn.z0 + zn.z1) * 0.5);
      pad.matrixAutoUpdate = false;
      pad.updateMatrix();
      cg.add(pad);

      // Düzenli merkez bulvar çizgisi ve sokak lambaları
      const ave = new THREE.Mesh(new THREE.BoxGeometry(20, 0.74, zn.z1 - zn.z0), roadMat);
      ave.position.set(2332.5, 0.165, (zn.z0 + zn.z1) * 0.5);
      ave.matrixAutoUpdate = false;
      ave.updateMatrix();
      cg.add(ave);

      for (let z = zn.z0 + 28; z <= zn.z1 - 28; z += 44) {
        if (Math.abs(z - zn.midZ) < 28 || (z >= 482 && z <= 558)) continue;
        for (const lx of [2182, 2320, 2345, 2483]) {
          lampPoleInstances.push({ x: lx, y: 3.1, z, w: 0.22, h: 5.2, d: 0.22 });
          lampBulbInstances.push({ x: lx, y: 5.75, z, w: 0.55, h: 0.26, d: 0.55 });
        }
        binInstances.push({ x: 2317, y: 0.9, z: z + 2.5, w: 0.55, h: 0.85, d: 0.55 });
        binInstances.push({ x: 2348, y: 0.9, z: z + 2.5, w: 0.55, h: 0.85, d: 0.55 });
      }

      if (zn.kind === 'luxury_villas') {
        // Kuzey bölgesi: Düzenli Lüks Beyaz Villalar & Özel Havuzlar
        for (const vx of [2228, 2280, 2386, 2438]) {
          for (let vz = zn.z0 + 55; vz <= zn.z1 - 55; vz += 76) {
            if (Math.abs(vz - zn.midZ) < 34) continue;
            // Alt kat beyaz modern hacim
            villaWalls.push({ x: vx, y: 2.5, z: vz, w: 28, h: 4.0, d: 20 });
            // Üst kat konsol hacim
            villaWalls.push({ x: vx + (vx < 2332 ? 3 : -3), y: 6.4, z: vz - 2, w: 22, h: 3.8, d: 15 });
            // Panoramik cam duvarlar
            villaGlass.push({ x: vx, y: 2.5, z: vz + 10.1, w: 22, h: 3.0, d: 0.35 });
            villaGlass.push({ x: vx + (vx < 2332 ? 3 : -3), y: 6.4, z: vz + 5.6, w: 18, h: 2.8, d: 0.35 });
            // Turkuaz havuz
            villaPools.push({ x: vx, y: 0.56, z: vz + 16.5, w: 18, h: 0.2, d: 7.5 });
            this.connectorBoxes.push({
              minX: vx - 14, maxX: vx + 14,
              minY: 0.5, maxY: 8.5,
              minZ: vz - 10, maxZ: vz + 10
            });
          }
        }
        continue;
      }

      // Merkez ve Güney: MEGA GÖKDELENLER & KURUMSAL KULELER (EN KISA >= 44 m, EN UZUN 108 m!)
      const cols = [2216, 2274, 2392, 2450];
      for (const x of cols) {
        for (let z = zn.z0 + 56; z <= zn.z1 - 56; z += 74) {
          if (Math.abs(z - zn.midZ) < 38) continue;
          if (z >= 474 && z <= 566) continue;

          const innerCol = (x === 2274 || x === 2392);
          const nearPlaza = Math.abs(z - zn.midZ) < 150;
          const bw = innerCol ? 30 : 26;
          const bd = innerCol ? 30 : 26;
          // En kısa gökdelen = 44m (oyundaki en uzun gökdelenden yüksek!), süper kuleler = 72..108m
          const baseH = zn.kind === 'mega_metropol'
            ? (nearPlaza && innerCol ? 88 + Math.floor(rnd() * 20) : 54 + Math.floor(rnd() * 34))
            : (44 + Math.floor(rnd() * 38));
          const ci = Math.floor(rnd() * facadeColors.length);
          const glowHex = crownGlows[Math.floor(rnd() * crownGlows.length)];

          // Yıkılabilir ana kule grubu (hayalet değil, patlatınca/vurunca yıkılır!)
          const tGroup = new THREE.Group();
          tGroup.position.set(x, 0.5, z);
          const podH = 8.0;
          const pod = new THREE.Mesh(
            new THREE.BoxGeometry(bw + 4, podH, bd + 4),
            new THREE.MeshLambertMaterial({ color: 0x1e293b })
          );
          pod.position.y = podH * 0.5;
          const body = new THREE.Mesh(
            new THREE.BoxGeometry(bw, baseH, bd),
            new THREE.MeshLambertMaterial({ color: facadeColors[ci] })
          );
          body.position.y = baseH * 0.5;
          const setW = bw * 0.72, setD = bd * 0.72, setH = Math.max(10, baseH * 0.22);
          const setback = new THREE.Mesh(
            new THREE.BoxGeometry(setW, setH, setD),
            new THREE.MeshLambertMaterial({ color: facadeColors[(ci + 1) % facadeColors.length] })
          );
          setback.position.y = baseH + setH * 0.5;
          const crown = new THREE.Mesh(
            new THREE.BoxGeometry(setW + 0.8, 1.4, setD + 0.8),
            new THREE.MeshBasicMaterial({ color: glowHex })
          );
          crown.position.y = baseH + setH + 0.7;
          tGroup.add(pod, body, setback, crown);

          // Yüksek anten/kral tacı kulesi
          if (baseH >= 66) {
            const spH = 14 + Math.floor(rnd() * 14);
            const spMesh = new THREE.Mesh(
              new THREE.CylinderGeometry(0.18, 0.95, spH, 6),
              spireMat
            );
            spMesh.position.y = baseH + setH + spH * 0.5;
            tGroup.add(spMesh);
          }

          // Parlak cam bantları (hafif katmanlı görünüm, düşük draw call)
          const bandCount = Math.min(10, Math.floor(baseH / 7.5));
          const stepY = (baseH - 8) / bandCount;
          for (let bi = 0; bi < bandCount; bi++) {
            const wy = 0.5 + 8 + bi * stepY;
            glassInstances.push({ x, y: wy, z, w: bw + 0.35, h: 2.2, d: bd - 2.6 });
            glassInstances.push({ x, y: wy, z, w: bw - 2.6, h: 2.2, d: bd + 0.35 });
          }

          cg.add(tGroup);
          destructibleTowers.push({ group: tGroup, h: baseH + setH, color: facadeColors[ci] });

          this.connectorBoxes.push({
            minX: x - bw * 0.5, maxX: x + bw * 0.5,
            minY: 0.5, maxY: 0.5 + baseH + setH,
            minZ: z - bd * 0.5, maxZ: z + bd * 0.5
          });
        }
      }

      // Merkez meydan süs havuzu (mega_metropol)
      if (zn.kind === 'mega_metropol') {
        const plz = new THREE.Mesh(new THREE.BoxGeometry(68, 0.25, 44), plazaMat);
        plz.position.set(2332.5, 0.56, zn.midZ);
        cg.add(plz);
        villaPools.push({ x: 2332.5, y: 0.72, z: zn.midZ, w: 28, h: 0.28, d: 18 });
      }
    }

    // Yıkılabilir gökdelenleri VoxelWorld evrensel sistemine kaydet!
    if (this.vw?.registerDestructible) {
      for (const dt of destructibleTowers) {
        this.vw.registerDestructible(dt.group, {
          hp: Math.round(110 + dt.h * 1.4),
          color: dt.color,
          name: 'Mega Gökdelen'
        });
      }
    }
    this.metropolStats = {
      towerCount: destructibleTowers.length,
      minHeight: destructibleTowers.length ? Math.min(...destructibleTowers.map(t => t.h)) : 0,
      maxHeight: destructibleTowers.length ? Math.max(...destructibleTowers.map(t => t.h)) : 0
    };

    const unitGeo = new THREE.BoxGeometry(1, 1, 1);
    const matObj = new THREE.Object3D();
    const emitBatch = (items, mat) => {
      if (!items.length) return;
      const im = new THREE.InstancedMesh(unitGeo, mat, items.length);
      im.matrixAutoUpdate = false;
      im.castShadow = false;
      im.receiveShadow = true;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        matObj.position.set(it.x, it.y, it.z);
        matObj.scale.set(it.w, it.h, it.d);
        matObj.updateMatrix();
        im.setMatrixAt(i, matObj.matrix);
      }
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      im.updateMatrix();
      cg.add(im);
    };

    for (let ci = 0; ci < facadeColors.length; ci++) {
      emitBatch(bldInstances[ci], new THREE.MeshLambertMaterial({ color: facadeColors[ci] }));
    }
    emitBatch(roofInstances, new THREE.MeshLambertMaterial({ color: 0x334155 }));
    emitBatch(glassInstances, glassCurMat);
    emitBatch(spireInstances, spireMat);
    emitBatch(villaWalls, whiteMat);
    emitBatch(villaGlass, glassCurMat);
    emitBatch(villaPools, poolMat);
    emitBatch(lampPoleInstances, new THREE.MeshLambertMaterial({ color: 0x1e293b }));
    emitBatch(lampBulbInstances, new THREE.MeshBasicMaterial({ color: 0xffd27a }));
    emitBatch(binInstances, new THREE.MeshLambertMaterial({ color: 0x475569 }));

    cg.updateMatrix();
    cg.updateMatrixWorld(true);
    this.rootGroup.add(cg);
    this._connectorGroup = cg;
  }

  isConnectorLand(x, z) {
    for (let i = 0; i < this.connectorRects.length; i++) {
      const r = this.connectorRects[i];
      if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) return true;
    }
    return false;
  }

  overlapsConnectorLand(x, z, halfW) {
    for (let i = 0; i < this.connectorRects.length; i++) {
      const r = this.connectorRects[i];
      if (x + halfW > r.minX && x - halfW < r.maxX && z + halfW > r.minZ && z - halfW < r.maxZ) return true;
    }
    return false;
  }

  _buildInterCityBridges() {
    const asphMat = new THREE.MeshLambertMaterial({ color: 0x2f3542 });
    const curbMat = new THREE.MeshLambertMaterial({ color: 0xd1d5db });
    const railMat = new THREE.MeshLambertMaterial({ color: 0xf1f5f9 });
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const pierMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
    const poleMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const geos = [];
    this._bridgeAssets = {
      mats: [asphMat, curbMat, railMat, stripeMat, pierMat, poleMat, lampMat],
      geos
    };

    const makeBridge = (spec) => {
      const { axis, cross, a0, a1, halfW } = spec; // axis: 'x' | 'z'
      const len = a1 - a0;
      const g = new THREE.Group();
      g.matrixAutoUpdate = false;
      const addPart = (w, h, d, x, y, z, mat, rx = 0, rz = 0) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        geos.push(geo);
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x, y, z);
        if (rx) m.rotation.x = rx;
        if (rz) m.rotation.z = rz;
        m.matrixAutoUpdate = false;
        m.updateMatrix();
        g.add(m);
      };

      const rampLen = BRIDGE_RAMP;
      const flat0 = a0 + rampLen;
      const flat1 = a1 - rampLen;
      const flatLen = Math.max(4, flat1 - flat0);
      const midA = (flat0 + flat1) * 0.5;
      const dh = BRIDGE_DECK_Y - GROUND_BASE_Y;
      const slopeLen = Math.hypot(rampLen, dh);
      const slopeAng = Math.atan2(dh, rampLen);
      const rampMidY = (BRIDGE_DECK_Y + GROUND_BASE_Y) * 0.5;
      const isX = axis === 'x';

      // Ana yatay tabliye + kaldırım kenarları + korkuluklar + sarı orta şerit
      if (isX) {
        addPart(flatLen, 0.7, halfW * 2, midA, BRIDGE_DECK_Y - 0.35, cross, asphMat);
        addPart(flatLen, 0.16, 1.0, midA, BRIDGE_DECK_Y + 0.08, cross - halfW + 0.5, curbMat);
        addPart(flatLen, 0.16, 1.0, midA, BRIDGE_DECK_Y + 0.08, cross + halfW - 0.5, curbMat);
        addPart(flatLen, 0.9, 0.25, midA, BRIDGE_DECK_Y + 0.45, cross - halfW + 0.14, railMat);
        addPart(flatLen, 0.9, 0.25, midA, BRIDGE_DECK_Y + 0.45, cross + halfW - 0.14, railMat);
        for (let a = flat0 + 4; a < flat1 - 4; a += 10) {
          addPart(4.5, 0.04, 0.28, a + 2.25, BRIDGE_DECK_Y + 0.02, cross, stripeMat);
        }
        // İki uç rampası
        addPart(slopeLen, 0.65, halfW * 2, a0 + rampLen * 0.5, rampMidY - 0.32, cross, asphMat, 0, slopeAng);
        addPart(slopeLen, 0.65, halfW * 2, a1 - rampLen * 0.5, rampMidY - 0.32, cross, asphMat, 0, -slopeAng);
        addPart(slopeLen, 0.75, 0.25, a0 + rampLen * 0.5, rampMidY + 0.38, cross - halfW + 0.14, railMat, 0, slopeAng);
        addPart(slopeLen, 0.75, 0.25, a0 + rampLen * 0.5, rampMidY + 0.38, cross + halfW - 0.14, railMat, 0, slopeAng);
        addPart(slopeLen, 0.75, 0.25, a1 - rampLen * 0.5, rampMidY + 0.38, cross - halfW + 0.14, railMat, 0, -slopeAng);
        addPart(slopeLen, 0.75, 0.25, a1 - rampLen * 0.5, rampMidY + 0.38, cross + halfW - 0.14, railMat, 0, -slopeAng);
      } else {
        addPart(halfW * 2, 0.7, flatLen, cross, BRIDGE_DECK_Y - 0.35, midA, asphMat);
        addPart(1.0, 0.16, flatLen, cross - halfW + 0.5, BRIDGE_DECK_Y + 0.08, midA, curbMat);
        addPart(1.0, 0.16, flatLen, cross + halfW - 0.5, BRIDGE_DECK_Y + 0.08, midA, curbMat);
        addPart(0.25, 0.9, flatLen, cross - halfW + 0.14, BRIDGE_DECK_Y + 0.45, midA, railMat);
        addPart(0.25, 0.9, flatLen, cross + halfW - 0.14, BRIDGE_DECK_Y + 0.45, midA, railMat);
        for (let a = flat0 + 4; a < flat1 - 4; a += 10) {
          addPart(0.28, 0.04, 4.5, cross, BRIDGE_DECK_Y + 0.02, a + 2.25, stripeMat);
        }
        // İki uç rampası
        addPart(halfW * 2, 0.65, slopeLen, cross, rampMidY - 0.32, a0 + rampLen * 0.5, asphMat, -slopeAng, 0);
        addPart(halfW * 2, 0.65, slopeLen, cross, rampMidY - 0.32, a1 - rampLen * 0.5, asphMat, slopeAng, 0);
        addPart(0.25, 0.75, slopeLen, cross - halfW + 0.14, rampMidY + 0.38, a0 + rampLen * 0.5, railMat, -slopeAng, 0);
        addPart(0.25, 0.75, slopeLen, cross + halfW - 0.14, rampMidY + 0.38, a0 + rampLen * 0.5, railMat, -slopeAng, 0);
        addPart(0.25, 0.75, slopeLen, cross - halfW + 0.14, rampMidY + 0.38, a1 - rampLen * 0.5, railMat, slopeAng, 0);
        addPart(0.25, 0.75, slopeLen, cross + halfW - 0.14, rampMidY + 0.38, a1 - rampLen * 0.5, railMat, slopeAng, 0);
      }

      // Köprü beton ayakları ve aydınlatma direkleri (her 45 m'de bir)
      for (let a = flat0 + 18; a <= flat1 - 18; a += 45) {
        for (const s of [-halfW + 0.9, halfW - 0.9]) {
          const px = isX ? a : cross + s;
          const pz = isX ? cross + s : a;
          addPart(1.2, 4.2, 1.2, px, -1.2, pz, pierMat);
          addPart(0.25, 4.6, 0.25, px, BRIDGE_DECK_Y + 2.3, pz, poleMat);
          addPart(0.85, 0.28, 0.85, px, BRIDGE_DECK_Y + 4.7, pz, lampMat);
        }
      }

      g.visible = false;
      this.rootGroup.add(g);
      this.bridges.push({
        ...spec,
        flat0,
        flat1,
        cx: isX ? (a0 + a1) * 0.5 : cross,
        cz: isX ? cross : (a0 + a1) * 0.5,
        halfSpan: len * 0.5 + 30,
        group: g
      });
    };

    // Ada 2 ↔ Birleşik Dev Ada 3 köprüleri (KRİSTAL VADİ SİTESİ'ne asla girmez; Doğu ada açık deniz bağlantıları)
    for (const t of this.tiles) {
      if (this.tileMap.has(`${t.tx + 1},${t.tz}`) && t.tx === 0) {
        makeBridge({
          axis: 'x',
          cross: t.oz - 262.5,
          a0: t.ox + 430,
          a1: (t.tx + 1) * TILE_W - 560,
          halfW: BRIDGE_HALF_W
        });
        makeBridge({
          axis: 'x',
          cross: t.oz - 390.0,
          a0: t.ox + 430,
          a1: (t.tx + 1) * TILE_W - 560,
          halfW: BRIDGE_HALF_W
        });
      }
      // Ada 3 içindeki güney-kuzey bulvar köprü bağlantıları (yalnız Ada 3 üzerinde, tx >= 1)
      if (t.tx >= 1 && this.tileMap.has(`${t.tx},${t.tz + 1}`)) {
        makeBridge({
          axis: 'z',
          cross: t.ox - 270.0,
          a0: t.oz + 446,
          a1: (t.tz + 1) * TILE_D - 358,
          halfW: BRIDGE_HALF_W
        });
      }
    }
  }

  // Bir dünya koordinatı hangi şehir karosuna düşüyor? (Karo dışındaysa null)
  worldToTile(x, z) {
    const tx = Math.round((x - this.coreMidX) / TILE_W);
    const tz = Math.round((z - this.coreMidZ) / TILE_D);
    const tile = this.tileMap.get(`${tx},${tz}`);
    if (!tile) return null;
    const lx = x - tile.ox;
    const lz = z - tile.oz;
    const cb = this.coreBounds;
    if (lx < cb.minX || lx > cb.maxX || lz < cb.minZ || lz > cb.maxZ) return null;
    return { tile, lx, lz, x: lx, z: lz };
  }

  worldToLocal(x, z) {
    return this.worldToTile(x, z);
  }

  // En yakın şehir karosu (köprü/okyanus üzerindeyken de aktif dekoru yakında tutmak için)
  nearestTile(x, z) {
    let best = this.tiles[0], bd = Infinity;
    for (let i = 0; i < this.tiles.length; i++) {
      const t = this.tiles[i];
      const dx = x - (t.ox + this.coreMidX);
      const dz = z - (t.oz + this.coreMidZ);
      const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = t; }
    }
    return best;
  }

  // Voxel ızgara koordinatı (ix, iz) kopya bir şehirdeki karoya denk geliyor mu?
  _gridToNonCoreTile(ix, iz) {
    const tx = Math.round((ix - this.coreMidVx) / TILE_W_VOX);
    const tz = Math.round((iz - this.coreMidVz) / TILE_D_VOX);
    if (tx === 0 && tz === 0) return null;
    return this.tileMap.get(`${tx},${tz}`) || null;
  }

  isSolidAtGrid(ix, iy, iz) {
    const tile = this._gridToNonCoreTile(ix, iz);
    if (!tile) return false;
    const lix = ix - tile.voxOx;
    const liz = iz - tile.voxOz;
    const lk = `${lix},${iy},${liz}`;
    const dset = this.tileDestroyed.get(tile.key);
    if (dset && dset.has(lk)) return false;
    const cv = this.vw.voxels.get(lk) || (this.coreFallback.size ? this.coreFallback.get(lk)?.v : null);
    return !!(cv && cv.groundCell === undefined);
  }

  getVoxel(ix, iy, iz) {
    const tile = this._gridToNonCoreTile(ix, iz);
    if (!tile) return undefined;
    const lix = ix - tile.voxOx;
    const liz = iz - tile.voxOz;
    const lk = `${lix},${iy},${liz}`;
    const dset = this.tileDestroyed.get(tile.key);
    if (dset && dset.has(lk)) return undefined;
    const fb = this.coreFallback.size ? this.coreFallback.get(lk) : null;
    const cv = this.vw.voxels.get(lk) || fb?.v;
    if (!cv || cv.groundCell !== undefined) return undefined;
    return {
      ix, iy, iz,
      x: ix * VOXEL_SIZE,
      y: cv.y,
      z: iz * VOXEL_SIZE,
      type: cv.type,
      active: true,
      _isTiledProxy: true,
      _tile: tile,
      _localKey: lk,
      _coreVoxel: cv,
      _coreChunkIdx: fb ? fb.ci : this.sourceChunkIndexMap.get(cv.mesh)
    };
  }

  _ensureTileMounted(tile) {
    let entry = this.mountedTiles.get(tile.key);
    if (entry) return entry;
    const grp = new THREE.Group();
    grp.name = `Tile_${tile.key}`;
    grp.position.set(tile.ox, 0, tile.oz);
    grp.matrixAutoUpdate = false;
    grp.updateMatrix();
    grp.updateMatrixWorld(true);

    // Ana zemin ağlarını paylaş (sıfır ekstra doku belleği; taban her zaman aydınlık ve net)
    const ter = this.vw.terrain;
    const terrainMeshes = [];
    if (ter) {
      for (const m of [ter._topMesh, ter._bedrockMesh, ter._sidesMesh]) {
        if (!m) continue;
        const pm = new THREE.Mesh(m.geometry, m.material);
        pm.receiveShadow = true;
        pm.castShadow = false;
        pm.matrixAutoUpdate = false;
        pm.updateMatrix();
        grp.add(pm);
        terrainMeshes.push(pm);
      }
    }

    this.rootGroup.add(grp);
    entry = { tile, group: grp, terrainMeshes, chunkProxies: new Map() };
    grp.updateMatrixWorld(true);
    this.mountedTiles.set(tile.key, entry);
    return entry;
  }

  _materializeTileChunk(entry, ci) {
    const src = this.sourceChunks[ci];
    if (!src) return null;
    const prev = entry.chunkProxies.get(ci);
    if (prev && prev.isInstanced) return prev;

    const list = src.mesh.list || [];
    const im = new THREE.InstancedMesh(this.vw.cubeGeo, src.material, Math.max(1, list.length));
    im.matrixAutoUpdate = false;
    im.castShadow = false;
    im.receiveShadow = true;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const dset = this.tileDestroyed.get(entry.tile.key);
    const arr = im.instanceMatrix.array;
    for (let i = 0; i < list.length; i++) {
      const v = list[i];
      const o = i * 16;
      const lk = `${v.ix},${v.iy},${v.iz}`;
      if (!dset || !dset.has(lk)) {
        arr[o] = v.sx || 1; arr[o + 1] = 0; arr[o + 2] = 0; arr[o + 3] = 0;
        arr[o + 4] = 0; arr[o + 5] = 1; arr[o + 6] = 0; arr[o + 7] = 0;
        arr[o + 8] = 0; arr[o + 9] = 0; arr[o + 10] = v.sz || 1; arr[o + 11] = 0;
        arr[o + 12] = v.x; arr[o + 13] = v.y; arr[o + 14] = v.z; arr[o + 15] = 1;
      } else {
        _zeroMat.toArray(arr, o);
      }
      const n = Math.sin(v.ix * 12.9898 + v.iy * 78.233 + v.iz * 37.719) * 43758.5453;
      const frac = n - Math.floor(n);
      const t = 0.98 + frac * 0.04;
      _tmpCol.setRGB(t, t, t);
      im.setColorAt(i, _tmpCol);
    }
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();

    if (prev && prev.mesh) {
      entry.group.remove(prev.mesh);
    }
    entry.group.add(im);
    im.updateMatrix();
    im.matrixWorld.multiplyMatrices(entry.group.matrixWorld, im.matrix);
    const next = { mesh: im, isInstanced: true };
    entry.chunkProxies.set(ci, next);
    return next;
  }

  _wakeTileNeighbors(entry, cv, selfCi) {
    if (!cv) return;
    let wset = this.tileWokenChunks.get(entry.tile.key);
    const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    for (let d = 0; d < 6; d++) {
      const nk = `${cv.ix + dirs[d][0]},${cv.iy + dirs[d][1]},${cv.iz + dirs[d][2]}`;
      const nfb = this.coreFallback.size ? this.coreFallback.get(nk) : null;
      const nv = this.vw.voxels.get(nk) || nfb?.v;
      if (!nv) continue;
      const nci = nfb ? nfb.ci : this.sourceChunkIndexMap.get(nv.mesh);
      if (nci !== undefined && nci !== selfCi) {
        if (!wset) { wset = new Set(); this.tileWokenChunks.set(entry.tile.key, wset); }
        wset.add(nci);
        const px = entry.chunkProxies.get(nci);
        if (px && !px.isInstanced) this._materializeTileChunk(entry, nci);
      }
    }
  }

  breakVoxel(ix, iy, iz) {
    const tile = this._gridToNonCoreTile(ix, iz);
    if (!tile) return null;
    const lix = ix - tile.voxOx;
    const liz = iz - tile.voxOz;
    const lk = `${lix},${iy},${liz}`;
    let dset = this.tileDestroyed.get(tile.key);
    if (dset && dset.has(lk)) return null;

    const fb = this.coreFallback.size ? this.coreFallback.get(lk) : null;
    const cv = this.vw.voxels.get(lk) || fb?.v;
    if (!cv || cv.groundCell !== undefined) return null;

    if (!dset) { dset = new Set(); this.tileDestroyed.set(tile.key, dset); }
    dset.add(lk);

    const ci = fb ? fb.ci : this.sourceChunkIndexMap.get(cv.mesh);
    const entry = this.mountedTiles.get(tile.key);
    if (entry && ci !== undefined) {
      const mat = this._materializeTileChunk(entry, ci);
      if (mat && mat.isInstanced && cv.instanceIdx >= 0) {
        this._wakeTileNeighbors(entry, cv, ci);
        mat.mesh.setMatrixAt(cv.instanceIdx, _zeroMat);
        mat.mesh.instanceMatrix.needsUpdate = true;
      }
    }
    return { x: ix * VOXEL_SIZE, y: cv.y, z: iz * VOXEL_SIZE, type: cv.type };
  }

  recordCoreCollapse(k, v) {
    if (!v || v.groundCell !== undefined) return;
    const ci = this.sourceChunkIndexMap.get(v.mesh);
    if (ci !== undefined) {
      this.coreFallback.set(k, { v, ci });
    }
  }

  bridgeHeightAt(x, z) {
    for (let i = 0; i < this.bridges.length; i++) {
      const b = this.bridges[i];
      const a = b.axis === 'x' ? x : z;
      const c = b.axis === 'x' ? z : x;
      if (a < b.a0 || a > b.a1 || Math.abs(c - b.cross) > b.halfW) continue;
      if (a <= b.flat0) {
        const t = Math.max(0, Math.min(1, (a - b.a0) / BRIDGE_RAMP));
        return GROUND_BASE_Y + (BRIDGE_DECK_Y - GROUND_BASE_Y) * t;
      }
      if (a >= b.flat1) {
        const t = Math.max(0, Math.min(1, (b.a1 - a) / BRIDGE_RAMP));
        return GROUND_BASE_Y + (BRIDGE_DECK_Y - GROUND_BASE_Y) * t;
      }
      return BRIDGE_DECK_Y;
    }
    return -Infinity;
  }

  bridgeSolidAt(x, feetY, z, halfW = 0.4) {
    for (let i = 0; i < this.bridges.length; i++) {
      const b = this.bridges[i];
      const a = b.axis === 'x' ? x : z;
      const c = b.axis === 'x' ? z : x;
      if (a < b.a0 - halfW || a > b.a1 + halfW || Math.abs(c - b.cross) > b.halfW + halfW) continue;
      let ySurf = BRIDGE_DECK_Y;
      if (a <= b.flat0) {
        const t = Math.max(0, Math.min(1, (a - b.a0) / BRIDGE_RAMP));
        ySurf = GROUND_BASE_Y + (BRIDGE_DECK_Y - GROUND_BASE_Y) * t;
      } else if (a >= b.flat1) {
        const t = Math.max(0, Math.min(1, (b.a1 - a) / BRIDGE_RAMP));
        ySurf = GROUND_BASE_Y + (BRIDGE_DECK_Y - GROUND_BASE_Y) * t;
      }
      // Tabliye döşemesi
      if (feetY < ySurf - 0.02 && feetY >= ySurf - 0.85) return true;
      // Kenar korkulukları
      if (Math.abs(c - b.cross) >= b.halfW - 0.35 - halfW && feetY >= ySurf - 0.05 && feetY < ySurf + 0.95) {
        return true;
      }
    }
    for (let i = 0; i < this.connectorBoxes.length; i++) {
      const bx = this.connectorBoxes[i];
      if (x + halfW > bx.minX && x - halfW < bx.maxX && z + halfW > bx.minZ && z - halfW < bx.maxZ && feetY < bx.maxY - 0.02 && feetY + 1.6 > bx.minY) {
        return true;
      }
    }
    return false;
  }

  _unmountTile(key, entry) {
    this.rootGroup.remove(entry.group);
    for (const [, px] of entry.chunkProxies) {
      if (px.isInstanced && px.mesh && px.mesh.dispose) {
        px.mesh.dispose(); // yalnızca bu karoya ait geçici InstancedMesh'i temizle, ortak geometriye DOKUNMA
      }
    }
    entry.chunkProxies.clear();
    this.mountedTiles.delete(key);
  }

  update(dt, camPos = null) {
    if (!this._attached || !camPos) return;
    this._cullTimer += dt;
    if (this._cullTimer < 0.08) return;
    this._cullTimer = 0;

    const camX = camPos.x, camZ = camPos.z;
    const streamD = this.vw.streamDist || 170;
    const tilePad = streamD + 140;

    // 1. Çekirdek şehir dekoru, kapılar ve harita simgeleri ASLA başka karoya ışınlanmasın (oyuncu çıktığı şehirde geri dönünce yerinde kalır)
    this.activeTile = this.tileMap.get('0,0') || this.tiles[0];
    this.activeTileOffset.x = 0;
    this.activeTileOffset.z = 0;

    // 2. Çekirdek dışı karoları kameraya yaklaşınca aç, uzaklaşınca kapat
    const cb = this.coreBounds;
    const chunkMaxSq = streamD * streamD;
    let closestNonCoreKey = null;
    if (IS_MOBILE) {
      let bestD = Infinity;
      for (let ti = 0; ti < this.tiles.length; ti++) {
        const t = this.tiles[ti];
        if (t.isCore) continue;
        const dx = Math.max(0, (t.ox + cb.minX) - camX, camX - (t.ox + cb.maxX));
        const dz = Math.max(0, (t.oz + cb.minZ) - camZ, camZ - (t.oz + cb.maxZ));
        const d = dx * dx + dz * dz;
        if (dx <= tilePad && dz <= tilePad && d < bestD) { bestD = d; closestNonCoreKey = t.key; }
      }
    }
    for (let ti = 0; ti < this.tiles.length; ti++) {
      const t = this.tiles[ti];
      if (t.isCore) continue;
      const dx = Math.max(0, (t.ox + cb.minX) - camX, camX - (t.ox + cb.maxX));
      const dz = Math.max(0, (t.oz + cb.minZ) - camZ, camZ - (t.oz + cb.maxZ));
      const inRange = (dx <= tilePad && dz <= tilePad) && (!IS_MOBILE || t.key === closestNonCoreKey);
      const mounted = this.mountedTiles.get(t.key);

      if (!inRange) {
        if (mounted) this._unmountTile(t.key, mounted);
        continue;
      }

      const entry = mounted || this._ensureTileMounted(t);
      const localCamX = camX - t.ox;
      const localCamZ = camZ - t.oz;
      const dset = this.tileDestroyed.get(t.key);
      const wset = this.tileWokenChunks.get(t.key);

      for (let ci = 0; ci < this.sourceChunks.length; ci++) {
        const src = this.sourceChunks[ci];
        const cdx = src.cx - localCamX;
        const cdz = src.cz - localCamZ;
        const d2 = cdx * cdx + cdz * cdz;
        const vis = src.isLandmark
          ? d2 <= Math.pow(Math.max(streamD + 45, streamD * 1.5), 2)
          : d2 <= chunkMaxSq;

        let px = entry.chunkProxies.get(ci);
        if (!vis) {
          if (px && px.mesh.visible) px.mesh.visible = false;
          continue;
        }
        if (!px) {
          if ((wset && wset.has(ci)) || (dset && this._chunkHasDestroyed(src.mesh.list, dset))) {
            px = this._materializeTileChunk(entry, ci);
          } else {
            const m = new THREE.Mesh(src.geo, src.material);
            m.matrixAutoUpdate = false;
            m.updateMatrix();
            m.castShadow = false;
            m.receiveShadow = true;
            entry.group.add(m);
            m.matrixWorld.multiplyMatrices(entry.group.matrixWorld, m.matrix);
            px = { mesh: m, isInstanced: false };
            entry.chunkProxies.set(ci, px);
          }
        }
        if (px && !px.mesh.visible) px.mesh.visible = true;
      }
    }

    // 3. Şehirler arası köprülerin mesafe görünürlüğü
    const brR = streamD + 160;
    for (let i = 0; i < this.bridges.length; i++) {
      const b = this.bridges[i];
      const lim = brR + b.halfSpan;
      const vis = Math.abs(camX - b.cx) <= lim && Math.abs(camZ - b.cz) <= lim;
      if (b.group.visible !== vis) b.group.visible = vis;
    }
  }

  _chunkHasDestroyed(list, dset) {
    if (!dset || !dset.size || !list) return false;
    for (let i = 0; i < list.length; i++) {
      const v = list[i];
      if (dset.has(`${v.ix},${v.iy},${v.iz}`)) return true;
    }
    return false;
  }

  dispose() {
    if (this.vw && this.vw.terrain) {
      this.vw.terrain.tiler = null;
    }
    if (this.vw && this.vw.doors && this.vw.doors.setTileOffset) {
      this.vw.doors.setTileOffset(0, 0);
    }
    for (const [k, entry] of Array.from(this.mountedTiles.entries())) {
      this._unmountTile(k, entry);
    }
    if (this.decorRoot) {
      this.scene.remove(this.decorRoot);
      this.decorRoot = null;
    }
    if (this._bridgeAssets) {
      for (const g of this._bridgeAssets.geos) g.dispose();
      for (const m of this._bridgeAssets.mats) m.dispose();
      this._bridgeAssets = null;
    }
    if (this.rootGroup) {
      this.scene.remove(this.rootGroup);
    }
    this.bridges = [];
    this.sourceChunks = [];
    this.sourceChunkIndexMap.clear();
    this.coreFallback.clear();
    this.tileDestroyed.clear();
    this.tileWokenChunks.clear();
    this._attached = false;
  }
}
