import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sound } from './audio.js';

// ─────────────────────────────────────────────────────────────────────────────
// DETAYLI SOKAK DONATIMI (Teardown Tarzı İçi Boş Çöp Kutuları, Kafesli Sokak Lambaları, NYC Sokak Eşyaları)
//  • Tüm parçalar tür başına tek InstancedMesh ile çizilir (~8 draw call, 0 kasma!).
//  • Çöp kutuları gerçekten İÇİ BOŞTUR (4 ince yan duvar + içi görünen oyuk + kapak çatısı + iç tabanda çöpler).
//  • Sokak lambaları içi boş 4 direkli fener kafesine ve kafes içinde asılı parlayan ampule sahiptir.
//  • Patlama, çekiç veya silahla vurulduğunda kırılır, lambası söner ve kıvılcım saçar.
// ─────────────────────────────────────────────────────────────────────────────

function buildColoredParts(list) {
  const geos = [];
  const c = new THREE.Color();
  for (let i = 0; i < list.length; i++) {
    const [w, h, d, x, y, z, hex, rx = 0, ry = 0, rz = 0] = list[i];
    const g = new THREE.BoxGeometry(w, h, d);
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    if (rz) g.rotateZ(rz);
    g.translate(x, y, z);
    c.setHex(hex);
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) {
      arr[k * 3] = c.r;
      arr[k * 3 + 1] = c.g;
      arr[k * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    geos.push(g);
  }
  return mergeGeometries(geos, false);
}

const KIND_SPECS = {
  // Gerçekten İçi Boş NYC Sokak Çöp Kutusu: ince 4 dış duvar, boş iç hazne, tabanda minik çöpler, üst ağız çerçevesi ve şapka
  trash_bin: {
    radius: 0.42,
    height: 1.05,
    isMetal: true,
    geo: () => buildColoredParts([
      // Alt taban & koyu iç zemin
      [0.52, 0.06, 0.52, 0, 0.03, 0, 0x1e293b],
      [0.44, 0.02, 0.44, 0, 0.07, 0, 0x0f172a],
      // İç tabanda duran küçük renkli çöp parçaları (içi boş görünür!)
      [0.11, 0.06, 0.09, -0.09, 0.11, 0.06, 0xdc2626, 0.15, 0.4, 0],
      [0.10, 0.05, 0.12, 0.08, 0.10, -0.07, 0xfacc15, -0.2, -0.3, 0.1],
      [0.08, 0.09, 0.08, 0.02, 0.12, 0.09, 0x38bdf8, 0.25, 0.1, -0.15],
      // 4 ince dış gövde duvarı (arası açık, 0.045 m kalınlık)
      [0.52, 0.68, 0.045, 0, 0.40, -0.24, 0x334155],
      [0.52, 0.68, 0.045, 0, 0.40,  0.24, 0x334155],
      [0.045, 0.68, 0.44, -0.24, 0.40, 0, 0x334155],
      [0.045, 0.68, 0.44,  0.24, 0.40, 0, 0x334155],
      // Dekoratif dikey çıtalar
      [0.06, 0.64, 0.02, -0.14, 0.40, 0.265, 0x475569],
      [0.06, 0.64, 0.02,  0.14, 0.40, 0.265, 0x475569],
      [0.06, 0.64, 0.02, -0.14, 0.40, -0.265, 0x475569],
      [0.06, 0.64, 0.02,  0.14, 0.40, -0.265, 0x475569],
      // Üst ağız çerçevesi (içi açık!)
      [0.56, 0.05, 0.05, 0, 0.76, -0.25, 0x64748b],
      [0.56, 0.05, 0.05, 0, 0.76,  0.25, 0x64748b],
      [0.05, 0.05, 0.46, -0.255, 0.76, 0, 0x64748b],
      [0.05, 0.05, 0.46,  0.255, 0.76, 0, 0x64748b],
      // İki yanda ince şapka destek dikmesi + üst kapak (4 yandan çöp atılabilir)
      [0.045, 0.24, 0.045, -0.24, 0.89, 0, 0x475569],
      [0.045, 0.24, 0.045,  0.24, 0.89, 0, 0x475569],
      [0.58, 0.055, 0.58, 0, 1.02, 0, 0x1e293b],
      [0.44, 0.04, 0.44, 0, 1.06, 0, 0x475569]
    ])
  },

  // İçi Boş Fener Kafesli Tek Kollu Sokak Lambası (kafes direkleri ayrı, iç ampul ayrı instanced mesh)
  street_lamp: {
    radius: 0.45,
    height: 5.4,
    isMetal: true,
    hasBulb: true,
    bulbOffset: [0, 4.78, 1.45],
    geo: () => buildColoredParts([
      // Yivli döküm kaide
      [0.46, 0.14, 0.46, 0, 0.07, 0, 0x1e293b],
      [0.34, 0.56, 0.34, 0, 0.42, 0, 0x263142],
      [0.24, 0.24, 0.24, 0, 0.82, 0, 0x334155],
      // İnce zarif direk ve orta halka
      [0.13, 4.10, 0.13, 0, 2.95, 0, 0x2a3441],
      [0.20, 0.08, 0.20, 0, 3.15, 0, 0x475569],
      // Yola uzanan kavisli kol + çapraz destek payandası
      [0.10, 0.10, 1.56, 0, 5.02, 0.72, 0x334155],
      [0.06, 0.06, 0.96, 0, 4.72, 0.44, 0x475569, -0.58, 0, 0],
      // İçi boş fener başlığı üst şapka + alt halka + 4 ince köşe çubuğu (ampulün etrafı açık!)
      [0.54, 0.06, 0.54, 0, 5.02, 1.45, 0x1e293b],
      [0.34, 0.06, 0.34, 0, 5.08, 1.45, 0x334155],
      [0.40, 0.04, 0.04, 0, 4.58, 1.27, 0x334155],
      [0.40, 0.04, 0.04, 0, 4.58, 1.63, 0x334155],
      [0.04, 0.04, 0.36, -0.18, 4.58, 1.45, 0x334155],
      [0.04, 0.04, 0.36,  0.18, 4.58, 1.45, 0x334155],
      [0.035, 0.44, 0.035, -0.18, 4.80, 1.27, 0x475569],
      [0.035, 0.44, 0.035,  0.18, 4.80, 1.27, 0x475569],
      [0.035, 0.44, 0.035, -0.18, 4.80, 1.63, 0x475569],
      [0.035, 0.44, 0.035,  0.18, 4.80, 1.63, 0x475569]
    ])
  },

  // İçi Boş Çift Kollu Otoyol / Bulvar Sokak Lambası
  street_lamp_double: {
    radius: 0.48,
    height: 5.4,
    isMetal: true,
    hasBulb: true,
    bulbOffsets: [[0, 4.78, 1.45], [0, 4.78, -1.45]],
    geo: () => buildColoredParts([
      [0.48, 0.14, 0.48, 0, 0.07, 0, 0x1e293b],
      [0.34, 0.56, 0.34, 0, 0.42, 0, 0x263142],
      [0.14, 4.15, 0.14, 0, 2.98, 0, 0x2a3441],
      [0.10, 0.10, 3.00, 0, 5.02, 0, 0x334155],
      [0.06, 0.06, 0.92, 0, 4.72, 0.44, 0x475569, -0.58, 0, 0],
      [0.06, 0.06, 0.92, 0, 4.72, -0.44, 0x475569, 0.58, 0, 0],
      // +Z fener kafesi
      [0.52, 0.06, 0.52, 0, 5.02, 1.45, 0x1e293b],
      [0.035, 0.44, 0.035, -0.18, 4.80, 1.27, 0x475569],
      [0.035, 0.44, 0.035,  0.18, 4.80, 1.27, 0x475569],
      [0.035, 0.44, 0.035, -0.18, 4.80, 1.63, 0x475569],
      [0.035, 0.44, 0.035,  0.18, 4.80, 1.63, 0x475569],
      [0.40, 0.04, 0.04, 0, 4.58, 1.27, 0x334155],
      [0.40, 0.04, 0.04, 0, 4.58, 1.63, 0x334155],
      // -Z fener kafesi
      [0.52, 0.06, 0.52, 0, 5.02, -1.45, 0x1e293b],
      [0.035, 0.44, 0.035, -0.18, 4.80, -1.27, 0x475569],
      [0.035, 0.44, 0.035,  0.18, 4.80, -1.27, 0x475569],
      [0.035, 0.44, 0.035, -0.18, 4.80, -1.63, 0x475569],
      [0.035, 0.44, 0.035,  0.18, 4.80, -1.63, 0x475569],
      [0.40, 0.04, 0.04, 0, 4.58, -1.27, 0x334155],
      [0.40, 0.04, 0.04, 0, 4.58, -1.63, 0x334155]
    ])
  },

  // NYC Kırmızı Yangın Hidrantı
  hydrant: {
    radius: 0.28,
    height: 0.85,
    isMetal: true,
    geo: () => buildColoredParts([
      [0.34, 0.08, 0.34, 0, 0.04, 0, 0x991b1b],
      [0.24, 0.54, 0.24, 0, 0.35, 0, 0xdc2626],
      [0.30, 0.08, 0.30, 0, 0.64, 0, 0xb91c1c],
      [0.22, 0.12, 0.22, 0, 0.72, 0, 0xdc2626],
      [0.08, 0.08, 0.08, 0, 0.80, 0, 0xcbd5e1],
      [0.42, 0.11, 0.11, 0, 0.46, 0, 0x94a3b8],
      [0.12, 0.12, 0.16, 0, 0.46, 0.16, 0x94a3b8]
    ])
  },

  // Çıtalı Şehir Bankı
  bench: {
    radius: 0.85,
    height: 0.90,
    isMetal: false,
    geo: () => buildColoredParts([
      // Döküm ayaklar ve kolçaklar
      [0.07, 0.46, 0.56, -0.78, 0.23, 0, 0x1e293b],
      [0.07, 0.46, 0.56,  0.78, 0.23, 0, 0x1e293b],
      [0.07, 0.48, 0.07, -0.78, 0.68, -0.24, 0x1e293b],
      [0.07, 0.48, 0.07,  0.78, 0.68, -0.24, 0x1e293b],
      [0.08, 0.05, 0.44, -0.78, 0.60, 0.02, 0x334155],
      [0.08, 0.05, 0.44,  0.78, 0.60, 0.02, 0x334155],
      // Oturma tahta çıtaları (aralıklı)
      [1.72, 0.045, 0.13, 0, 0.45, -0.16, 0x92400e],
      [1.72, 0.045, 0.13, 0, 0.45,  0.00, 0xa16207],
      [1.72, 0.045, 0.13, 0, 0.45,  0.16, 0x92400e],
      // Sırtlık çıtaları
      [1.72, 0.11, 0.045, 0, 0.66, -0.24, 0xa16207],
      [1.72, 0.11, 0.045, 0, 0.82, -0.24, 0x92400e]
    ])
  },

  // Mavi NYC Sokak Posta Kutusu
  mailbox: {
    radius: 0.36,
    height: 1.15,
    isMetal: true,
    geo: () => buildColoredParts([
      [0.07, 0.18, 0.07, -0.22, 0.09, -0.20, 0x1e3a8a],
      [0.07, 0.18, 0.07,  0.22, 0.09, -0.20, 0x1e3a8a],
      [0.07, 0.18, 0.07, -0.22, 0.09,  0.20, 0x1e3a8a],
      [0.07, 0.18, 0.07,  0.22, 0.09,  0.20, 0x1e3a8a],
      [0.54, 0.68, 0.50, 0, 0.52, 0, 0x1d4ed8],
      [0.54, 0.20, 0.44, 0, 0.96, 0, 0x2563eb],
      [0.44, 0.10, 0.30, 0, 1.10, 0, 0x1d4ed8],
      [0.40, 0.09, 0.06, 0, 0.88, 0.25, 0xf8fafc],
      [0.44, 0.05, 0.04, 0, 0.68, 0.26, 0xdc2626]
    ])
  },

  // Kaldırım Güvenlik Babası (Bollard)
  bollard: {
    radius: 0.16,
    height: 0.85,
    isMetal: true,
    geo: () => buildColoredParts([
      [0.20, 0.05, 0.20, 0, 0.025, 0, 0x1e293b],
      [0.13, 0.78, 0.13, 0, 0.42, 0, 0x334155],
      [0.145, 0.11, 0.145, 0, 0.68, 0, 0xfacc15],
      [0.11, 0.04, 0.11, 0, 0.83, 0, 0x64748b]
    ])
  },

  // Turuncu Trafik Konisi
  cone: {
    radius: 0.24,
    height: 0.68,
    isMetal: false,
    geo: () => buildColoredParts([
      [0.40, 0.04, 0.40, 0, 0.02, 0, 0x1e293b],
      [0.30, 0.18, 0.30, 0, 0.13, 0, 0xf97316],
      [0.23, 0.16, 0.23, 0, 0.30, 0, 0xffffff],
      [0.16, 0.18, 0.16, 0, 0.47, 0, 0xf97316],
      [0.10, 0.12, 0.10, 0, 0.62, 0, 0xf97316]
    ])
  },

  // İçi Boş Taş Saksılı Kaldırım Çiçekliği
  planter: {
    radius: 0.62,
    height: 0.92,
    isMetal: false,
    geo: () => buildColoredParts([
      // Taş çerçeve + toprak
      [1.06, 0.42, 0.08, 0, 0.21, -0.45, 0x94a3b8],
      [1.06, 0.42, 0.08, 0, 0.21,  0.45, 0x94a3b8],
      [0.08, 0.42, 0.82, -0.49, 0.21, 0, 0x94a3b8],
      [0.08, 0.42, 0.82,  0.49, 0.21, 0, 0x94a3b8],
      [0.90, 0.28, 0.82, 0, 0.14, 0, 0x5c3a21],
      // Çalı gövde & yapraklar & çiçekler
      [0.12, 0.26, 0.12, 0, 0.38, 0, 0x78350f],
      [0.72, 0.32, 0.64, 0, 0.56, 0, 0x2e5e3d],
      [0.50, 0.24, 0.46, 0, 0.78, 0, 0x4d8b44],
      [0.10, 0.08, 0.10, -0.18, 0.72, 0.18, 0xf43f5e],
      [0.10, 0.08, 0.10,  0.20, 0.74, -0.14, 0xfacc15],
      [0.10, 0.08, 0.10,  0.04, 0.91, 0.08, 0xf97316]
    ])
  },

  // Sokak Elektrik / Trafik Panosu
  util_box: {
    radius: 0.48,
    height: 1.35,
    isMetal: true,
    geo: () => buildColoredParts([
      [0.78, 0.14, 0.54, 0, 0.07, 0, 0x64748b],
      [0.70, 1.12, 0.46, 0, 0.70, 0, 0x475569],
      [0.74, 0.06, 0.50, 0, 1.29, 0, 0x334155],
      [0.54, 0.05, 0.02, 0, 0.95, 0.235, 0xfacc15],
      [0.48, 0.24, 0.02, 0, 0.45, 0.235, 0x1e293b]
    ])
  }
};

export class StreetDetailsSystem {
  constructor(scene, voxelWorld) {
    this.scene = scene;
    this.vw = voxelWorld;
    this.group = new THREE.Group();
    this.group.name = 'StreetDetails';
    this.group.matrixAutoUpdate = false;
    this.scene.add(this.group);

    this.items = [];
    this.byKind = {};
    this.bulbs = []; // { x, y, z, lampIdx, alive, slot }
    this.grid = new Map();
    this.cellSize = 20;
    this.meshes = [];
    this.bulbMesh = null;
    this._finalized = false;
    this._zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  }

  add(kind, x, y, z, yaw = 0, lampIdx = -1) {
    if (!KIND_SPECS[kind]) return null;
    const list = this.byKind[kind] || (this.byKind[kind] = []);
    const spec = KIND_SPECS[kind];
    const item = {
      kind,
      spec,
      slot: list.length,
      x, y, z, yaw,
      lampIdx,
      bulbSlots: [],
      alive: true
    };
    list.push(item);
    this.items.push(item);

    const cs = this.cellSize;
    const gk = `${Math.floor(x / cs)},${Math.floor(z / cs)}`;
    let bucket = this.grid.get(gk);
    if (!bucket) { bucket = []; this.grid.set(gk, bucket); }
    bucket.push(item);

    if (spec.hasBulb) {
      const offs = spec.bulbOffsets || [spec.bulbOffset];
      const csY = Math.cos(yaw), snY = Math.sin(yaw);
      for (const [ox, oy, oz] of offs) {
        const wx = x + ox * csY + oz * snY;
        const wy = y + oy;
        const wz = z - ox * snY + oz * csY;
        const bSlot = this.bulbs.length;
        this.bulbs.push({ x: wx, y: wy, z: wz, alive: true, slot: bSlot });
        item.bulbSlots.push(bSlot);
      }
    }
    return item;
  }

  finalize() {
    if (this._finalized) return;
    this._finalized = true;

    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const dummy = new THREE.Object3D();
    this._sharedMat = mat;

    for (const [kind, list] of Object.entries(this.byKind)) {
      if (!list.length) continue;
      const geo = KIND_SPECS[kind].geo();
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      im.matrixAutoUpdate = false;
      im.castShadow = false;
      im.receiveShadow = true;
      for (let i = 0; i < list.length; i++) {
        const it = list[i];
        dummy.position.set(it.x, it.y, it.z);
        dummy.rotation.set(0, it.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
        it.mesh = im;
      }
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      im.updateMatrix();
      this.group.add(im);
      this.meshes.push(im);
    }

    if (this.bulbs.length > 0) {
      const bGeo = new THREE.BoxGeometry(0.18, 0.22, 0.18);
      const bMat = new THREE.MeshBasicMaterial({ color: 0xffd27a });
      this._bulbMat = bMat;
      const bm = new THREE.InstancedMesh(bGeo, bMat, this.bulbs.length);
      bm.matrixAutoUpdate = false;
      bm.castShadow = false;
      bm.receiveShadow = false;
      for (let i = 0; i < this.bulbs.length; i++) {
        const b = this.bulbs[i];
        dummy.position.set(b.x, b.y, b.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bm.setMatrixAt(i, dummy.matrix);
      }
      bm.instanceMatrix.needsUpdate = true;
      bm.computeBoundingSphere();
      bm.updateMatrix();
      this.group.add(bm);
      this.bulbMesh = bm;
      this.meshes.push(bm);
    }
  }

  damageInSphere(center, radius) {
    if (!this.items.length || !center) return 0;
    const cs = this.cellSize;
    const cx0 = Math.floor((center.x - radius - 1.2) / cs);
    const cx1 = Math.floor((center.x + radius + 1.2) / cs);
    const cz0 = Math.floor((center.z - radius - 1.2) / cs);
    const cz1 = Math.floor((center.z + radius + 1.2) / cs);

    let broken = 0;
    const dirtyMeshes = new Set();
    let bulbDirty = false;
    const ps = this.vw?.particleSystem;

    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const bucket = this.grid.get(`${cx},${cz}`);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const it = bucket[i];
          if (!it.alive) continue;
          const rSum = radius + it.spec.radius;
          const dx = center.x - it.x;
          const dz = center.z - it.z;
          if (dx * dx + dz * dz > rSum * rSum) continue;
          if (center.y < it.y - radius - 0.5 || center.y > it.y + it.spec.height + radius + 0.5) continue;

          it.alive = false;
          broken++;
          if (it.mesh) {
            it.mesh.setMatrixAt(it.slot, this._zeroMat);
            dirtyMeshes.add(it.mesh);
          }
          if (it.bulbSlots.length && this.bulbMesh) {
            for (const bs of it.bulbSlots) {
              this.bulbMesh.setMatrixAt(bs, this._zeroMat);
              bulbDirty = true;
            }
            if (it.lampIdx >= 0 && this.vw?.lamps?.[it.lampIdx]) {
              this.vw.lamps[it.lampIdx].dead = true;
            }
          }
          if (ps) {
            const pt = new THREE.Vector3(it.x, it.y + it.spec.height * 0.45, it.z);
            if (it.spec.isMetal && ps.createMetalSparks) ps.createMetalSparks(pt, null, 8);
            else if (ps.createDust) ps.createDust(pt);
          }
        }
      }
    }

    if (broken > 0) {
      dirtyMeshes.forEach(m => { m.instanceMatrix.needsUpdate = true; });
      if (bulbDirty && this.bulbMesh) this.bulbMesh.instanceMatrix.needsUpdate = true;
      sound.playIronHit && sound.playIronHit();
    }
    return broken;
  }

  dispose() {
    for (const m of this.meshes) {
      this.group.remove(m);
      m.geometry?.dispose?.();
      m.dispose?.();
    }
    this._sharedMat?.dispose?.();
    this._bulbMat?.dispose?.();
    if (this.group.parent) this.group.parent.remove(this.group);
    this.meshes = [];
    this.items = [];
    this.byKind = {};
    this.bulbs = [];
    this.grid.clear();
  }
}
