import * as THREE from 'three';
import { sound } from './audio.js';
import { VOXEL_SIZE } from './teardown.js';

// ─────────────────────────────────────────────────────────────────────────────
// YAPISAL ÇÖKME
//  1) Voxel kaldırılınca komşuları "tohum" olarak sıraya alınır; zemine bağlı olmayan küp toplulukları düşen parça olur.
//  2) Düşen parça: önce gıcırdar ve kenarlarından döküntü saçar (büyükse), sonra düşer. Zemine ilk değen noktalar
//     ağırlık merkezini taşıyamıyorsa (yokuş, kısmi destek) parça o kenar etrafında DEVRİLİR; dönerek yere çarpınca,
//     eğik çarptığı için, hıza göre iyice parçalanır. Düz oturan parçada yalnız temas eden alt kısım hasar alır.
//  3) Zemine bağlı ama kalan tabanı ağırlık merkezini taşımayan yapı (alt kısmı yıkılmış bina) da yavaşça devrilir.
//  4) Suya düşen parça yavaşça batar ve yok olur.
// ─────────────────────────────────────────────────────────────────────────────
const S = VOXEL_SIZE;
const MAX_COMPONENT = 350000;  // devasa gökdelenler ve site blokları dahil yapısal bağlantı sınırı
const BUDGET_MS = 12.0;        // bağlantısı kopan parçaların anında tespit edilip yıkılması için bütçe
const MAX_CHUNKS = 12;
const GRAVITY = 19.6;
const TIP_G = 9.2;             // Teardown tarzı doğal devrilme ivmesi
const WATER_Y = -0.85;         // deniz yüzeyi (main.js waterMesh.position.y ile aynı)
const SINK_SPEED = 4.5;        // suya düşen binalar hızla batar (ağır nesne)
const STAB_CAP = 350000;       // devrilme kontrolünde gezilecek en çok küp
const TIP_RELEASE = 0.95;      // menteşe parçası bu açıya (rad) gelince kopar
const key = (x, y, z) => `${x},${y},${z}`;
const DIRS = [[0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]]; // önce aşağı
// Dönerek oturan parçada yuvarlama boşluklarını doldurmak için en yakın komşu ofsetleri
const SETTLE_OFFSETS = [
  [0, 0, 0],
  [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
  [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0],
  [0, 1, 1], [0, 1, -1], [0, -1, 1], [0, -1, -1],
  [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1]
];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Dışbükey zarf (monotone chain): [[x,z], ...] → saat yönünün tersi köşe listesi
function hull2(points) {
  const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  const up = [];
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  lo.pop(); up.pop();
  return lo.concat(up);
}
// Noktanın zarfa en yakın noktası ve içeride olup olmadığı: { inside, qx, qz, dist }
function nearestOnHull(h, px, pz) {
  if (h.length === 0) return null;
  if (h.length === 1) return { inside: false, qx: h[0][0], qz: h[0][1], dist: Math.hypot(px - h[0][0], pz - h[0][1]) };
  let inside = h.length >= 3, best = null;
  for (let i = 0; i < h.length; i++) {
    const a = h[i], b = h[(i + 1) % h.length];
    const ex = b[0] - a[0], ez = b[1] - a[1], len2 = ex * ex + ez * ez || 1e-9;
    if (h.length >= 3 && ex * (pz - a[1]) - ez * (px - a[0]) < 0) inside = false;
    const t = clamp(((px - a[0]) * ex + (pz - a[1]) * ez) / len2, 0, 1);
    const qx = a[0] + ex * t, qz = a[1] + ez * t, d = Math.hypot(px - qx, pz - qz);
    if (!best || d < best.dist) best = { qx, qz, dist: d };
  }
  return { inside, qx: best.qx, qz: best.qz, dist: inside ? 0 : best.dist };
}

export class CollapseSystem {
  constructor(voxelWorld) {
    this.vw = voxelWorld;
    this.seeds = new Set();
    this.ok = new Set(); // zemine bağlı bulunan küpler (tohum kuyruğu bitene kadar saklanır)
    this.chunks = [];
    this.onShake = null;
    this.time = 0;
    this.dirty = new Map();   // bölge → { n, baseN, t, ix, iy, iz }: devrilme kontrolü için hasar sayacı
    this.cool = new Map();
    this.stab = null;         // sürmekte olan devrilme kontrolü
    this.recentBreaks = [];   // son kırılan ALT küpler: { x, y, z, t }
    this.heldChunk = null;
    this.cam = null;
    this.holdDist = 6.0;
    this._q = new THREE.Quaternion(); this._qInv = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._ax = new THREE.Vector3();
    this._zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  }
  setCamera(cam) { this.cam = cam; }

  // Kaldırılan voxelin komşularını kontrol sırasına ekle
  queue(v) {
    if (this.seeds.size < 250000) for (const [dx, dy, dz] of DIRS) this.seeds.add(key(v.ix + dx, v.iy + dy, v.iz + dz));
    // Teardown tarzı: Yalnızca binanın alt taşıyıcı kısmı (y <= 6.5 m) kırıldığında ağırlık merkezi / devrilme kontrolü yapılır
    const hGround = this.vw.terrain.heightAt(v.x, v.z);
    const relY = hGround > -Infinity ? (v.y - hGround) : v.y;
    if (relY <= 6.5) {
      const bk = `${v.ix >> 4},${v.iz >> 4}`;
      let d = this.dirty.get(bk);
      if (!d) { d = { n: 0, baseN: 0, t: 0, ix: v.ix, iy: v.iy, iz: v.iz }; this.dirty.set(bk, d); }
      d.n++; d.baseN++; d.t = this.time; d.ix = v.ix; d.iy = v.iy; d.iz = v.iz;
      this.recentBreaks.push({ x: v.x, y: v.y, z: v.z, t: this.time });
      if (this.recentBreaks.length > 25000) this.recentBreaks.splice(0, 10000);
    }
    if (this.vw.bridge) this.vw.bridge.onVoxelRemoved(v);
  }

  // Voxel zemine (arazi üst/alt katmanı) oturuyor mu?
  _grounded(v) {
    if (v.groundCell !== undefined) return true;
    const t = this.vw.terrain;
    if (v.y - S / 2 <= -1.0) return true; // deniz tabanına inen kazık/ayak
    const h = t.heightAt(v.x, v.z);
    return h > -Infinity && v.y - S / 2 <= h + 1e-3;
  }

  update(dt) {
    this.time += dt;
    if (this.recentBreaks.length && this.time - this.recentBreaks[0].t > 18) {
      let cut = 0;
      while (cut < this.recentBreaks.length && this.time - this.recentBreaks[cut].t > 18) cut++;
      if (cut > 0) this.recentBreaks.splice(0, cut);
    }
    this._processSeeds();
    this._checkTallBuildingCollapse();
    this._stepHeldCamera();
    for (let i = this.chunks.length - 1; i >= 0; i--) {
      if (this._stepChunk(this.chunks[i], dt)) this.chunks.splice(i, 1);
    }
  }

  _processSeeds() {
    if (this.seeds.size === 0) { this.ok.clear(); return; }
    const t0 = performance.now();
    const ok = this.ok;
    const activeChunks = this.chunks.filter(x => x.phase !== 'resting').length;
    for (const k of this.seeds) {
      if (activeChunks >= MAX_CHUNKS) break;
      this.seeds.delete(k);
      if (ok.has(k)) continue;
      const v = this.vw.voxels.get(k);
      if (!v || !v.active) continue;
      this._checkComponent(v, ok);
      if (performance.now() - t0 > BUDGET_MS) break;
    }
  }

  _checkComponent(start, ok) {
    const vox = this.vw.voxels;
    const visited = new Map();
    const stack = [start];
    visited.set(key(start.ix, start.iy, start.iz), start);
    let grounded = false;

    while (stack.length) {
      const v = stack.pop();
      if (this._grounded(v)) { grounded = true; break; }
      for (let d = DIRS.length - 1; d >= 0; d--) { // sondan başa: "aşağı" en son itilir, ilk çıkar
        const [dx, dy, dz] = DIRS[d];
        const k = key(v.ix + dx, v.iy + dy, v.iz + dz);
        if (visited.has(k)) continue;
        if (ok.has(k)) { grounded = true; break; }
        const n = vox.get(k);
        if (!n || !n.active) continue;
        visited.set(k, n);
        stack.push(n);
      }
      if (grounded || visited.size > MAX_COMPONENT) { grounded = true; break; }
    }

    if (grounded) { for (const k of visited.keys()) ok.add(k); return; }
    const list = Array.from(visited.values());
    if (list.length < 48) {
      const vw = this.vw;
      for (let i = 0; i < list.length; i++) {
        const v = list[i];
        const vk = key(v.ix, v.iy, v.iz);
        if (vw.cityTiler) vw.cityTiler.recordCoreCollapse(vk, v);
        vw.voxels.delete(vk);
        vw._hideVoxel(v);
        vw.notifySupportLost(v.x, v.y, v.z, 1.4);
        vw.destroyedVoxels++;
        if (vw.microVoxels && i < 12 && !v.type.isVaultIron && !v.type.transparent && !v.type.isGlass && !v.type.emissive && !v.type.isLamp) {
          vw.microVoxels.subdivideAndCarve(v, new THREE.Vector3(v.x + 0.16, v.y + 0.12, v.z + 0.16), 0.28);
        }
        if (i % 3 === 0 && vw.particleSystem?.createVoxelImpact) {
          vw.particleSystem.createVoxelImpact(new THREE.Vector3(v.x, v.y, v.z), null, v.type, 5);
        }
      }
      if (vw.microVoxels) vw.microVoxels.flush();
      return;
    }
    this.spawnChunk(list, {
      creak: 0 // Teardown tarzı: bağlantısı kopan parça beklemeden anında aşağı çöker
    });
  }

  // Şirket binaları, gökdelenler ve site binaları tabanından ağır hasar aldığında alt kesiti kırılır ve dik düşer
  _checkTallBuildingCollapse() {
    if (this.chunks.filter(x => x.phase !== 'resting').length >= MAX_CHUNKS) return;
    const list = [
      ...(this.vw.officeBuildings || []),
      ...(this.vw.siteBuildings || [])
    ];
    if (!list.length) return;
    const vox = this.vw.voxels;
    const dummy = new THREE.Object3D();
    dummy.scale.set(0, 0, 0); dummy.updateMatrix();

    for (const b of list) {
      if (b.collapsed || (b.damage || 0) < 220) continue;
      b.collapsed = true;
      const minIx = Math.floor(b.minX / S), maxIx = Math.ceil(b.maxX / S);
      const minIz = Math.floor(b.minZ / S), maxIz = Math.ceil(b.maxZ / S);
      const cutIyMin = 4, cutIyMax = 6; // zemin üstü ~2.0–3.0m taşıyıcı kesiti ayır
      const topVoxels = [];
      const maxIy = Math.ceil((b.maxY || 80) / S);
      for (let ix = minIx; ix <= maxIx; ix++) {
        for (let iz = minIz; iz <= maxIz; iz++) {
          for (let iy = cutIyMin; iy <= maxIy; iy++) {
            const k = key(ix, iy, iz);
            const v = vox.get(k);
            if (!v || !v.active || v.groundCell !== undefined) continue;
            if (iy <= cutIyMax) {
              v.active = false;
              this.vw.destroyedVoxels++;
              if (v.instanceIdx !== -1 && v.mesh) {
                v.mesh.setMatrixAt(v.instanceIdx, dummy.matrix);
                v.mesh.instanceMatrix.needsUpdate = true;
              }
            } else {
              topVoxels.push(v);
            }
          }
        }
      }
      if (topVoxels.length >= 80) {
        this.spawnChunk(topVoxels, { creak: 0.12 });
        if (this.onShake) this.onShake(0.65);
        break;
      }
    }
  }

  // Binanın alt kısmının bir yarısı çok fazla parçalanıp diğer yarısı az parçalandıysa, çok parçalanan yönü döndürür
  _computeAsymmetricCutDir(list) {
    if (list.length < 60) return null;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    let sx = 0, sz = 0;
    for (const v of list) {
      sx += v.x; sz += v.z;
      if (v.x < minX) minX = v.x; if (v.x > maxX) maxX = v.x;
      if (v.y < minY) minY = v.y; if (v.y > maxY) maxY = v.y;
      if (v.z < minZ) minZ = v.z; if (v.z > maxZ) maxZ = v.z;
    }
    const spanX = maxX - minX, spanZ = maxZ - minZ, spanY = maxY - minY;
    if (spanX < 2.0 && spanZ < 2.0) return null;

    const cx = sx / list.length, cz = sz / list.length;
    const baseCutH = minY + Math.max(2.2, Math.min(5.5, spanY * 0.35));

    let lowSx = 0, lowSz = 0, lowW = 0;
    for (const v of list) {
      if (v.y <= baseCutH) {
        const w = (baseCutH - v.y + S) / (baseCutH - minY + S);
        lowSx += (v.x - cx) * w;
        lowSz += (v.z - cz) * w;
        lowW += w;
      }
    }

    let dmgVecX = 0, dmgVecZ = 0, dmgCount = 0;
    const pad = 1.5;
    for (let i = this.recentBreaks.length - 1; i >= 0; i--) {
      const b = this.recentBreaks[i];
      if (b.x >= minX - pad && b.x <= maxX + pad && b.z >= minZ - pad && b.z <= maxZ + pad && b.y <= baseCutH + 2.0) {
        dmgVecX += (b.x - cx);
        dmgVecZ += (b.z - cz);
        dmgCount++;
      }
    }

    let dirX = 0, dirZ = 0;
    if (lowW > 0) {
      dirX -= (lowSx / lowW) * 1.6;
      dirZ -= (lowSz / lowW) * 1.6;
    }
    if (dmgCount >= 10) {
      dirX += (dmgVecX / dmgCount) * 1.1;
      dirZ += (dmgVecZ / dmgCount) * 1.1;
    }

    const dl = Math.hypot(dirX, dirZ);
    if (dl < 0.35) return null;
    return { dx: dirX / dl, dz: dirZ / dl, strength: clamp(dl / 2.2, 0.2, 1.0) };
  }

  // ── KULLANICI İSTEĞİ: Köşeye vurulduğunda binanın yapay olarak o yöne devrilmesi KALDIRILDI! ──
  // Gerçek hayatta ve Teardown'da sadece bağlantısı tamamen kopan parçalar yerçekimiyle düşer.
  _stabilityTick() {
    this.stab = null;
    this.dirty.clear();
    return;
  }

  _findSeed(d) {
    const vox = this.vw.voxels;
    for (let dy = 1; dy <= 12; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        for (let dz = -3; dz <= 3; dz++) {
          const v = vox.get(key(d.ix + dx, d.iy + dy, d.iz + dz));
          if (v && v.active && v.groundCell === undefined) return v;
        }
      }
    }
    for (let r = 1; r <= 7; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) for (let dz = -r; dz <= r; dz++) {
      if (Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) !== r) continue;
      const v = vox.get(key(d.ix + dx, d.iy + dy, d.iz + dz));
      if (v && v.active && v.groundCell === undefined) return v;
    }
    return null;
  }

  _stabilityStep() {
    const st = this.stab, vox = this.vw.voxels, t0 = performance.now();
    while (st.stack.length) {
      const v = st.stack.pop();
      st.sx += v.x; st.sy += v.y; st.sz += v.z;
      const ck = `${v.ix},${v.iz}`;
      const hGround = this.vw.terrain.heightAt(v.x, v.z);
      const relY = hGround > -Infinity ? (v.y - hGround) : v.y;

      if (this._grounded(v)) {
        st.cols.set(ck, [v.x, v.z, v.y - S / 2]);
      }
      if (relY >= 0.3 && relY <= 3.2) {
        st.lowCounts.set(ck, (st.lowCounts.get(ck) || 0) + 1);
      }
      if (relY > 2.8) {
        if (!st.upperCols.has(ck)) st.upperCols.set(ck, [v.x, v.z]);
      }

      for (const [dx, dy, dz] of DIRS) {
        if (Math.abs((v.ix + dx) * S - st.seedX) > 20 || Math.abs((v.iz + dz) * S - st.seedZ) > 20) continue;
        const k = key(v.ix + dx, v.iy + dy, v.iz + dz);
        if (st.visited.has(k)) continue;
        const n = vox.get(k);
        if (!n || !n.active) continue;
        if (n.groundCell !== undefined) { st.cols.set(`${n.ix},${n.iz}`, [n.x, n.z, n.y - S / 2]); continue; }
        st.visited.set(k, n);
        st.stack.push(n);
      }
      if (st.visited.size > STAB_CAP) { this.stab = null; return; }
      if (performance.now() - t0 > BUDGET_MS) return;
    }
    this.stab = null;
    const list = Array.from(st.visited.values()), n = list.length;
    if (n < 60 || this.chunks.length >= MAX_CHUNKS) return;

    const cx = st.sx / n, cz = st.sz / n;

    // Yalnızca üstündeki alt taşıyıcı bantta da kesintisiz küp olan zemin kolonları yük taşıyabilir
    const activeSupportCols = [];
    for (const [ck, col] of st.cols.entries()) {
      if ((st.lowCounts.get(ck) || 0) >= 2) activeSupportCols.push(col);
    }
    const effectiveCols = activeSupportCols.length > 0 ? activeSupportCols : Array.from(st.cols.values());
    if (effectiveCols.length === 0) return;

    let minBy = Infinity;
    const pts = [];
    let supSx = 0, supSz = 0;
    for (const [x, z, by] of effectiveCols) {
      if (by < minBy) minBy = by;
      supSx += x; supSz += z;
      pts.push([x - S / 2, z - S / 2], [x + S / 2, z - S / 2], [x - S / 2, z + S / 2], [x + S / 2, z + S / 2]);
    }
    const supCx = supSx / effectiveCols.length, supCz = supSz / effectiveCols.length;

    const totalFootprint = Math.max(st.upperCols.size, st.cols.size, 1);
    const supportRatio = effectiveCols.length / totalFootprint;
    const asymDir = this._computeAsymmetricCutDir(list);

    // Teardown Fiziği:
    // 1) Eğer taban kolonlarının %82'sinden fazlası kesildiyse kalan cılız kolonlar ağırlığı taşıyamaz, bina aşağı çöker
    if (supportRatio < 0.18) {
      this.spawnChunk(list, {
        asymDir,
        creak: 0.12
      });
      return;
    }

    // 2) Kalan taban destek zarfı (convex hull) binanın ağırlık merkezini (cx, cz) taşıyor mu?
    const h = hull2(pts);
    const r = nearestOnHull(h, cx, cz);
    const comOutsideHull = !r || (!r.inside && r.dist > 0.22);
    const baseCriticallyUndercut = supportRatio < 0.42 && (!r || !r.inside || r.dist < 0.35);

    if (!comOutsideHull && !baseCriticallyUndercut) return;

    // Ağırlık merkezinin desteksiz kaldığı (kesilen) tarafa doğru devrilme yönü ve menteşe kenarı
    let dx = 0, dz = 0;
    if (r && !r.inside) {
      dx = cx - r.qx; dz = cz - r.qz;
    } else if (asymDir) {
      dx = asymDir.dx; dz = asymDir.dz;
    } else {
      dx = cx - supCx; dz = cz - supCz;
    }
    const dl = Math.hypot(dx, dz);
    if (dl < 1e-4) {
      dx = 1; dz = 0;
    } else {
      dx /= dl; dz /= dl;
    }

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const v of list) {
      if (v.x < minX) minX = v.x; if (v.x > maxX) maxX = v.x;
      if (v.z < minZ) minZ = v.z; if (v.z > maxZ) maxZ = v.z;
    }
    const halfSpan = ((maxX - minX) * Math.abs(dx) + (maxZ - minZ) * Math.abs(dz)) * 0.32;
    const px = r && !r.inside ? r.qx : (cx + dx * halfSpan);
    const pz = r && !r.inside ? r.qz : (cz + dz * halfSpan);

    const chunk = this.spawnChunk(list, {
      tip: { dx, dz, px, py: isFinite(minBy) ? minBy : 0, pz },
      creak: 0
    });
    if (chunk) {
      // Teardown'daki gibi önce ağır ağır gıcırdayarak eğilmeye başlar, açı açıldıkça hızlanır
      chunk.omega = 0.025;
      sound.playBridgeCreak && sound.playBridgeCreak();
    }
  }

  // ── Düşen / devrilen / tutulan / fırlatılan rijit voxel gövdesi (Teardown Chunk) ──
  spawnChunk(list, opts = {}) {
    const vw = this.vw;
    const byType = new Map();
    const removedKeys = new Set();
    list.forEach(v => {
      if (!v) return;
      const k = key(v.ix, v.iy, v.iz);
      removedKeys.add(k);
      if (vw.cityTiler) vw.cityTiler.recordCoreCollapse(k, v);
      vw.voxels.delete(k);
      vw._hideVoxel(v);
      vw.notifySupportLost(v.x, v.y, v.z, 1.5);
      if (!byType.has(v.type.id)) byType.set(v.type.id, []);
      byType.get(v.type.id).push(v);
    });

    const dummy = new THREE.Object3D();
    const meshes = [];
    const paintedList = [];
    for (const [typeId, vs] of byType.entries()) {
      const plainVs = [];
      for (let i = 0; i < vs.length; i++) {
        if (vs[i].paintColor != null) paintedList.push(vs[i]);
        else plainVs.push(vs[i]);
      }
      if (!plainVs.length) continue;
      const mesh = new THREE.InstancedMesh(vw.cubeGeo, vw.materials[typeId], plainVs.length);
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      plainVs.forEach((v, i) => {
        dummy.position.set(v.x, v.y, v.z);
        dummy.scale.set(v.sx || 1, 1, v.sz || 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        v.mesh = mesh; v.instanceIdx = i;
      });
      mesh.instanceMatrix.needsUpdate = true;
      vw.scene.add(mesh);
      meshes.push(mesh);
    }
    let paintedMesh = null;
    if (paintedList.length > 0) {
      const basePaintedMat = vw._ensurePaintedMesh ? vw._ensurePaintedMesh().material : vw.materials[0];
      paintedMesh = new THREE.InstancedMesh(vw.cubeGeo, basePaintedMat, paintedList.length);
      paintedMesh.castShadow = true; paintedMesh.receiveShadow = true; paintedMesh.frustumCulled = false;
      paintedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const col = new THREE.Color();
      paintedList.forEach((v, i) => {
        dummy.position.set(v.x, v.y, v.z);
        dummy.scale.set(v.sx || 1, 1, v.sz || 1);
        dummy.updateMatrix();
        paintedMesh.setMatrixAt(i, dummy.matrix);
        col.setHex(v.paintColor);
        paintedMesh.setColorAt(i, col);
        v.mesh = paintedMesh; v.instanceIdx = i;
      });
      paintedMesh.instanceMatrix.needsUpdate = true;
      if (paintedMesh.instanceColor) paintedMesh.instanceColor.needsUpdate = true;
      vw.scene.add(paintedMesh);
      meshes.push(paintedMesh);
    }

    const n = list.length;
    let sx = 0, sy = 0, sz = 0, minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    const colMap = new Map();
    const localMap = new Map();
    list.forEach(v => {
      localMap.set(key(v.ix, v.iy, v.iz), v);
      sx += v.x; sy += v.y; sz += v.z;
      if (v.x < minX) minX = v.x; if (v.x > maxX) maxX = v.x;
      if (v.y < minY) minY = v.y; if (v.y > maxY) maxY = v.y;
      if (v.z < minZ) minZ = v.z; if (v.z > maxZ) maxZ = v.z;
      const c = `${v.ix},${v.iz}`, b = colMap.get(c);
      if (!b || v.iy < b.v.iy) colMap.set(c, { v });
    });

    let cols = Array.from(colMap.values());
    const stride = Math.ceil(cols.length / 1200);
    if (stride > 1) cols = cols.filter((_, i) => i % stride === 0);
    let lowBy = Infinity;
    cols = cols.map(({ v }) => {
      const by = v.iy * S;
      if (by < lowBy) lowBy = by;
      return { v, x: v.x, z: v.z, by, sup: this._support(v.ix, v.iz, v.iy, v.x, v.z) };
    });

    const c = {
      list, meshes, n, cols, lowBy, initialLowBy: lowBy, localMap,
      com: new THREE.Vector3(sx / n, sy / n, sz / n),
      ext: { minX, maxX, minY, maxY, minZ, maxZ },
      phase: opts.held ? 'held' : 'fall', t: 0, vy: 0, oy0: 0, oy1: 0, theta: 0, omega: 0,
      d: null, P: null, front: null, shedT: 0, hinge: !!opts.hinge, sinkT: 0, entered: false,
      creak: opts.creak || 0, bornT: this.time,
      asymDir: opts.asymDir || null,
      crushed: 0, crushLayers: 0,
      holdOffset: new THREE.Vector3(),
      holdQuat: new THREE.Quaternion(),
      vel: new THREE.Vector3(),
      angVel: new THREE.Vector3(),
      wasThrown: false,
      attachedNpcs: [],
      attachedProps: [],
      attachedSigns: [],
      resting: false,
      paintedMesh
    };

    // Bağlı düşebilir büyük tabelalar (AVM silindir tabela vb.)
    if (vw.fallableSigns && vw.fallableSigns.length > 0) {
      for (const sObj of vw.fallableSigns) {
        if (!sObj || sObj.attached || !sObj.mesh) continue;
        if (sObj.anchorKeys && sObj.anchorKeys.some(ak => removedKeys.has(ak))) {
          sObj.attached = true;
          c.attachedSigns.push({
            signObj: sObj,
            localPos: sObj.mesh.position.clone(),
            baseQuat: sObj.mesh.quaternion.clone(),
            lightLocalPos: sObj.light ? sObj.light.position.clone() : null
          });
        }
      }
    }

    if (vw.officeBuildings && vw.officeJobManager?.onBuildingCollapse) {
      for (const b of vw.officeBuildings) {
        if (b.maxX >= minX - 1.5 && b.minX <= maxX + 1.5 && b.maxZ >= minZ - 1.5 && b.minZ <= maxZ + 1.5) {
          vw.officeJobManager.onBuildingCollapse(b.id);
        }
      }
    }

    // Ahtapot tarafından kaldırılan bina: içindeki insanları oturduğu yerden ayağa kaldır, AFK bırak ve binayla birlikte taşı!
    if (opts.held) {
      const heldBuildingIds = new Set();
      if (vw.officeBuildings) {
        for (const b of vw.officeBuildings) {
          if (b.maxX >= minX - 1.5 && b.minX <= maxX + 1.5 && b.maxZ >= minZ - 1.5 && b.minZ <= maxZ + 1.5) {
            b.heldByOctopus = true;
            b.evacuated = true;
            heldBuildingIds.add(b.id);
          }
        }
      }
      if (vw.npcs && vw.npcs.npcs) {
        for (const npc of vw.npcs.npcs) {
          const inBox = npc.x >= minX - 1.5 && npc.x <= maxX + 1.5 &&
                        npc.z >= minZ - 1.5 && npc.z <= maxZ + 1.5 &&
                        npc.y >= minY - 1.5 && npc.y <= maxY + 3.0;
          const inBld = npc.buildingId && heldBuildingIds.has(npc.buildingId);
          if (inBox || inBld) {
            // Oturduğu yerden ayağa kalksın ve AFK kalsın
            npc.sit = false;
            npc.drop = 0;
            npc.frozen = null;
            npc.lie = false;
            npc.eat = false;
            npc.watchTV = false;
            npc.cook = false;
            npc.evacPhase = null;
            npc.evacMode = null;
            npc.route = null;
            npc.afkInBuilding = true;
            npc.heldChunk = c;
            npc.chunkLocalPos = new THREE.Vector3(npc.x, npc.y, npc.z);
            npc.chunkBaseYaw = npc.heading || 0;
            if (npc.lLeg) npc.lLeg.rotation.set(0, 0, 0);
            if (npc.rLeg) npc.rLeg.rotation.set(0, 0, 0);
            if (npc.lArm) npc.lArm.rotation.set(0, 0, 0);
            if (npc.rArm) npc.rArm.rotation.set(0, 0, 0);
            if (npc.head) npc.head.rotation.set(0, 0, 0);
            if (npc.briefcase) npc.briefcase.visible = false;
            c.attachedNpcs.push(npc);
          }
        }
      }
      if (vw.props && vw.props.props) {
        for (const p of vw.props.props) {
          if (p.broken || p.held) continue;
          if (p.pos.x >= minX - 1.0 && p.pos.x <= maxX + 1.0 &&
              p.pos.z >= minZ - 1.0 && p.pos.z <= maxZ + 1.0 &&
              p.pos.y >= minY - 1.0 && p.pos.y <= maxY + 2.5) {
            p.sleep = true;
            c.attachedProps.push({
              prop: p,
              localPos: p.pos.clone(),
              baseYaw: p.yaw
            });
          }
        }
      }
    }

    if (!opts.held) {
      if (c.creak > 0) c.phase = 'creak';
      if (opts.tip) this._beginTip(c, opts.tip, 0.004, 0);
      else if (opts.hinge) this._beginTip(c, opts.hinge, 0.002, 0);
    }
    this.chunks.push(c);
    sound.playBlockHit();
    this._pose(c);
    return c;
  }

  // Ahtapot tarafından tutulan binayı (c.phase === 'held') verilen hızla ileri fırlatır veya bırakır
  throwChunk(c, velocity, angVel) {
    if (!c || c.settled) return;
    c.phase = 'thrown';
    c.t = 0;
    c.vel.copy(velocity);
    if (angVel) c.angVel.copy(angVel);
    else c.angVel.set(0, 0, 0);
  }

  _support(ix, iz, iy, x, z) {
    const vox = this.vw.voxels;
    let top = this.vw.terrain.heightAt(x, z);
    const floor = Math.max(-8, top);
    for (let k = iy - 1; k * S + S > floor && k > -17; k--) {
      const v = vox.get(key(ix, k, iz));
      if (v && v.active) { top = Math.max(top, (k + 1) * S); break; }
    }
    return top;
  }

  _pose(c) {
    const q = this._q;
    if (c.phase === 'held' || c.phase === 'thrown') {
      const m0 = c.com;
      const v = this._v.set(-m0.x, -m0.y, -m0.z).applyQuaternion(c.holdQuat);
      c.meshes.forEach(m => {
        m.quaternion.copy(c.holdQuat);
        m.position.set(v.x + m0.x + c.holdOffset.x, v.y + m0.y + c.holdOffset.y, v.z + m0.z + c.holdOffset.z);
      });
    } else if (c.d && c.theta !== 0) {
      this._ax.set(c.d[1], 0, -c.d[0]);
      q.setFromAxisAngle(this._ax, c.theta);
      const P = c.P, v = this._v.set(-P.x, c.oy0 - P.y, -P.z).applyQuaternion(q);
      c.meshes.forEach(m => { m.quaternion.copy(q); m.position.set(v.x + P.x, v.y + P.y + c.oy1, v.z + P.z); });
    } else if (c.phase === 'creak') {
      const a = Math.sin(c.t * 23) * 0.01 * (1 - c.t / c.creak);
      q.setFromAxisAngle(this._ax.set(0.7, 0, 0.7).normalize(), a);
      const m0 = c.com, v = this._v.set(-m0.x, -m0.y, -m0.z).applyQuaternion(q);
      c.meshes.forEach(m => { m.quaternion.copy(q); m.position.set(v.x + m0.x, v.y + m0.y, v.z + m0.z); });
    } else {
      c.meshes.forEach(m => { m.quaternion.identity(); m.position.set(0, c.oy0 + c.oy1, 0); });
    }

    // Binanın içindeki bağlı çalışanları (NPC) ve eşyaları (prop) binayla birlikte hareket ettir ve döndür
    if (c.attachedNpcs && c.attachedNpcs.length > 0) {
      const yawQ = new THREE.Quaternion();
      const upAxis = new THREE.Vector3(0, 1, 0);
      for (const npc of c.attachedNpcs) {
        if (!this.vw.npcs || !this.vw.npcs.npcs.includes(npc)) continue;
        this._place(c, npc.chunkLocalPos.x, npc.chunkLocalPos.y, npc.chunkLocalPos.z, this._v);
        npc.x = this._v.x;
        npc.y = this._v.y;
        npc.z = this._v.z;
        npc.group.position.set(npc.x, npc.y, npc.z);
        yawQ.setFromAxisAngle(upAxis, npc.chunkBaseYaw || 0);
        if (c.phase === 'held' || c.phase === 'thrown') {
          npc.group.quaternion.copy(c.holdQuat).multiply(yawQ);
        } else {
          npc.group.quaternion.copy(yawQ);
        }
      }
    }
    if (c.attachedProps && c.attachedProps.length > 0 && this.vw.props) {
      for (const ap of c.attachedProps) {
        const p = ap.prop;
        if (!p || p.broken || p.held) continue;
        this._place(c, ap.localPos.x, ap.localPos.y, ap.localPos.z, p.pos);
        this.vw.props._upload(p);
      }
    }
    if (c.attachedSigns && c.attachedSigns.length > 0) {
      for (const as of c.attachedSigns) {
        const m = as.signObj.mesh;
        if (!m) continue;
        this._place(c, as.localPos.x, as.localPos.y, as.localPos.z, m.position);
        if (c.phase === 'held' || c.phase === 'thrown') {
          m.quaternion.copy(c.holdQuat).multiply(as.baseQuat);
        } else if (c.d && c.theta !== 0) {
          this._ax.set(c.d[1], 0, -c.d[0]);
          this._q.setFromAxisAngle(this._ax, c.theta);
          m.quaternion.copy(this._q).multiply(as.baseQuat);
        } else {
          m.quaternion.copy(as.baseQuat);
        }
        if (as.signObj.light && as.lightLocalPos) {
          this._place(c, as.lightLocalPos.x, as.lightLocalPos.y, as.lightLocalPos.z, as.signObj.light.position);
        }
      }
    }
  }

  chunkLocalToWorld(c, origWorldPos, out = new THREE.Vector3()) {
    return this._place(c, origWorldPos.x, origWorldPos.y, origWorldPos.z, out);
  }

  paintChunkAt(center, radius, hexColor) {
    if (!this.chunks.length || !center) return 0;
    const loc = new THREE.Vector3();
    const r = Math.max(0.35, radius);
    const r2 = r * r;
    const col = new THREE.Color(hexColor);
    const zero = this._zeroMat;
    const m4 = new THREE.Matrix4();
    let total = 0;

    for (const c of this.chunks) {
      if (!c || c.settled || c.phase === 'sink' || !c.localMap) continue;
      this._invPlace(c, center.x, center.y, center.z, loc);
      const e = c.ext;
      if (loc.x + r < e.minX - 0.5 || loc.x - r > e.maxX + 0.5 || loc.y + r < e.minY - 0.5 || loc.y - r > e.maxY + 0.5 || loc.z + r < e.minZ - 0.5 || loc.z - r > e.maxZ + 0.5) continue;

      const x0 = Math.floor((loc.x - r) / S), x1 = Math.ceil((loc.x + r) / S);
      const y0 = Math.floor((loc.y - r) / S), y1 = Math.ceil((loc.y + r) / S);
      const z0 = Math.floor((loc.z - r) / S), z1 = Math.ceil((loc.z + r) / S);
      const toPromote = [];
      const dirtyMeshes = new Set();

      for (let ix = x0; ix <= x1; ix++) {
        for (let iy = y0; iy <= y1; iy++) {
          for (let iz = z0; iz <= z1; iz++) {
            const v = c.localMap.get(key(ix, iy, iz));
            if (!v || !v.active) continue;
            const d2 = (v.x - loc.x) ** 2 + (v.y - loc.y) ** 2 + (v.z - loc.z) ** 2;
            if (d2 > r2) continue;
            v.paintColor = hexColor;
            total++;
            if (c.paintedMesh && v.mesh === c.paintedMesh && v.instanceIdx >= 0) {
              c.paintedMesh.setColorAt(v.instanceIdx, col);
              if (c.paintedMesh.instanceColor) c.paintedMesh.instanceColor.needsUpdate = true;
            } else {
              if (v.mesh && v.instanceIdx >= 0) {
                v.mesh.setMatrixAt(v.instanceIdx, zero);
                dirtyMeshes.add(v.mesh);
              }
              toPromote.push(v);
            }
          }
        }
      }
      dirtyMeshes.forEach(m => { m.instanceMatrix.needsUpdate = true; });
      if (toPromote.length > 0) {
        const mat = this.vw._ensurePaintedMesh ? this.vw._ensurePaintedMesh().material : this.vw.materials[0];
        const pm = new THREE.InstancedMesh(this.vw.cubeGeo, mat, toPromote.length);
        pm.castShadow = true; pm.receiveShadow = true; pm.frustumCulled = false;
        pm.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        for (let i = 0; i < toPromote.length; i++) {
          const v = toPromote[i];
          m4.makeTranslation(v.x, v.y, v.z);
          if ((v.sx && v.sx !== 1) || (v.sz && v.sz !== 1)) {
            m4.scale(this._v.set(v.sx || 1, 1, v.sz || 1));
          }
          pm.setMatrixAt(i, m4);
          pm.setColorAt(i, col);
          v.mesh = pm;
          v.instanceIdx = i;
        }
        pm.instanceMatrix.needsUpdate = true;
        if (pm.instanceColor) pm.instanceColor.needsUpdate = true;
        this.vw.scene.add(pm);
        c.meshes.push(pm);
        this._pose(c);
      }
    }
    return total;
  }

  _place(c, x, y, z, out) {
    if (c.phase === 'held' || c.phase === 'thrown') {
      const m0 = c.com;
      out.set(x - m0.x, y - m0.y, z - m0.z).applyQuaternion(c.holdQuat);
      out.x += m0.x + c.holdOffset.x;
      out.y += m0.y + c.holdOffset.y;
      out.z += m0.z + c.holdOffset.z;
    } else if (c.d && c.theta !== 0) {
      this._ax.set(c.d[1], 0, -c.d[0]);
      this._q.setFromAxisAngle(this._ax, c.theta);
      const P = c.P;
      out.set(x - P.x, y + c.oy0 - P.y, z - P.z).applyQuaternion(this._q);
      out.x += P.x; out.y += P.y + c.oy1; out.z += P.z;
    } else out.set(x, y + c.oy0 + c.oy1, z);
    return out;
  }

  _beginTip(c, tip, theta0, omega0) {
    c.phase = 'tip';
    c.d = [tip.dx, tip.dz];
    c.oy0 += c.oy1; c.oy1 = 0;
    c.P = { x: tip.px, y: tip.py, z: tip.pz };
    c.theta = theta0; c.omega = omega0;
    const e = c.ext;
    const sExt = Math.abs(e.maxX - e.minX) * Math.abs(tip.dx) + Math.abs(e.maxZ - e.minZ) * Math.abs(tip.dz);
    c.Lp = sExt + S; c.Hc = e.maxY - e.minY + S;

    const bins = new Map();
    const P = c.P, dx = tip.dx, dz = tip.dz;
    for (const v of c.list) {
      if (!v.active) continue;
      const s = (v.x - P.x) * dx + (v.z - P.z) * dz, t = -(v.x - P.x) * dz + (v.z - P.z) * dx;
      const tb = Math.round(t), rows = bins.get(tb) || (bins.set(tb, new Map()), bins.get(tb));
      const r = rows.get(v.iy);
      if (!r || s > r.s) rows.set(v.iy, { v, s });
    }
    const front = [];
    for (const rows of bins.values()) {
      let best = -Infinity;
      for (const iy of Array.from(rows.keys()).sort((a, b) => a - b)) {
        const r = rows.get(iy);
        if (r.s > best + 1e-6) { best = r.s; front.push({ x: r.v.x, y: r.v.iy * S, z: r.v.z, s: r.s, h: r.v.iy * S + c.oy0 - P.y }); }
      }
    }
    c.front = front;
  }

  _checkHit(x, y, z) {
    const t = this.vw.terrain;
    const h = t.heightAt(x, z);
    if (h > -Infinity && y <= h + 0.05) return 'ground';
    const v = this.vw.voxels.get(key(Math.round(x / S), Math.floor((y - 0.02) / S), Math.round(z / S)));
    if (v && v.active) return v.groundCell !== undefined ? 'ground' : 'voxel';
    return null;
  }

  // Teardown Tarzı Çarpışma Hasarı:
  // Yalnızca çarpışma noktasının (pt) yakın çevresindeki küpler çarpışma HIZINA (speed) bağlı olarak kırılır!
  // Ne düşen bina ne de çarptığı bina komple yıkılmaz; hız düştüğünde bina çarptığı yere yaslanıp durur.
  _smashBuildingAt(c, pt, speed) {
    const vw = this.vw;
    const chunkH = c.ext ? (c.ext.maxY - c.ext.minY) : 6;
    const isHeavy = c.n >= 220 || chunkH >= 7;
    const minSpeed = isHeavy ? 0.5 : 2.4;
    if (speed < minSpeed) return false;

    const th = vw.terrain.heightAt(pt.x, pt.z);
    const maxCrush = isHeavy
      ? 999999
      : clamp(Math.floor((speed - 2.0) * 42), 65, 480);
    if (!isHeavy && c.crushed >= maxCrush) return false;

    const r = isHeavy
      ? clamp(2.2 + speed * 0.28, 2.2, 5.2)
      : clamp(0.70 + (speed - minSpeed) * 0.16, 0.70, 2.4);
    const r2 = r * r;
    const minIx = Math.floor((pt.x - r) / S), maxIx = Math.ceil((pt.x + r) / S);
    const minIy = Math.floor((pt.y - r) / S), maxIy = Math.ceil((pt.y + r) / S);
    const minIz = Math.floor((pt.z - r) / S), maxIz = Math.ceil((pt.z + r) / S);

    let broken = 0;
    const pushDir = c.d
      ? { x: c.d[0] * speed * 0.5, y: -speed * 0.25, z: c.d[1] * speed * 0.5 }
      : { x: c.vel.x * 0.45, y: c.vel.y * 0.3, z: c.vel.z * 0.45 };

    if (vw.doors) vw.doors.hitSphere(pt, r, 40, 'explosion');
    if (vw.props) vw.props.hitSphere(pt, r);

    for (let ix = minIx; ix <= maxIx; ix++) {
      for (let iy = minIy; iy <= maxIy; iy++) {
        for (let iz = minIz; iz <= maxIz; iz++) {
          const v = vw.voxels.get(key(ix, iy, iz));
          if (!v || !v.active || v.groundCell !== undefined) continue;
          const dx = v.x - pt.x, dy = v.y - pt.y, dz = v.z - pt.z;
          if (dx * dx + dy * dy + dz * dz > r2) continue;
          vw._kill(v);
          vw._hideVoxel(v);
          if (vw.microVoxels && broken < 12 && !v.type.isVaultIron && !v.type.transparent && !v.type.isGlass && !v.type.emissive && !v.type.isLamp) {
            vw.microVoxels.subdivideAndCarve(v, pt, 0.34);
          }
          broken++;
          if (broken <= 18 && vw.dynamicDebris.length < vw.maxDynamicDebris && Math.random() < 0.32) {
            vw.spawnLooseVoxel(v.x, v.y, v.z, v.type, pt, 0.35, r, 12 + speed * 1.2, pushDir);
          }
        }
      }
    }

    if (broken > 0) {
      c.crushed += broken;
      if (isHeavy && c.localMap && (!c._selfSmashT || c.t - c._selfSmashT > 0.08)) {
        c._selfSmashT = c.t;
        this.damageChunkAt(pt, clamp(r * 0.48, 0.65, 1.9), 1.1, pushDir, c);
      }
      if (vw.particleSystem.createDust && Math.random() < 0.55) {
        vw.particleSystem.createDust(pt.clone());
      }
      if (Math.random() < 0.3) sound.playBlockHit();
      const slow = isHeavy ? 0.985 : clamp(1 - broken * 0.008, 0.72, 0.97);
      c.omega *= slow;
      c.vy *= slow;
      return isHeavy ? (pt.y > th + 0.9) : (c.crushed < maxCrush && (c.omega > 0.12 || c.vy > 2.2));
    }
    return isHeavy && pt.y > th + 0.9;
  }

  _stepChunk(c, dt) {
    if (c.phase === 'resting') return false;
    c.t += dt;
    if (c.phase === 'held') {
      this._pose(c);
      return false;
    }
    if (c.phase === 'thrown') {
      return this._stepThrown(c, dt);
    }
    if (c.phase === 'creak') {
      c.shedT -= dt;
      if (c.shedT <= 0 && c.cols.length) { c.shedT = 0.12; this._shed(c, 2); }
      this._pose(c);
      if (c.t >= c.creak) { c.phase = 'fall'; c.vy = 0.2; this._pose(c); }
      return false;
    }
    if (c.phase === 'sink') return this._stepSink(c, dt);
    if (c.phase === 'tip') return this._stepTip(c, dt);
    return this._stepFall(c, dt);
  }

  // Fırlatılan binanın havada uçup çarptığı noktada hıza göre lokal hasar alması ve oturması
  _stepThrown(c, dt) {
    c.vel.y = Math.max(-36, c.vel.y - GRAVITY * 0.85 * dt);
    c.holdOffset.addScaledVector(c.vel, dt);

    const wLen = c.angVel.length();
    if (wLen > 1e-4) {
      const dq = this._q.setFromAxisAngle(this._ax.copy(c.angVel).divideScalar(wLen), wLen * dt);
      c.holdQuat.premultiply(dq).normalize();
    }

    const speed = c.vel.length();
    const p = new THREE.Vector3();
    const stride = Math.max(1, Math.floor(c.list.length / 160));

    for (let i = 0; i < c.list.length; i += stride) {
      const v = c.list[i];
      if (!v.active) continue;
      this._place(c, v.x, v.y, v.z, p);
      if (p.y <= WATER_Y && !this.vw.terrain.isLand(p.x, p.z)) {
        this._pose(c);
        this._enterWater(c);
        return false;
      }
      const hit = this._checkHit(p.x, p.y, p.z);
      if (hit === 'voxel') {
        if (this._smashBuildingAt(c, p, speed)) {
          c.vel.multiplyScalar(0.68);
          continue;
        }
        this._pose(c);
        return this._settle(c, c.vel.length(), 0.35, p.clone());
      }
      if (hit === 'ground' && c.t > 0.12) {
        this._pose(c);
        return this._settle(c, speed, 0.35, p.clone());
      }
    }

    this._pose(c);
    return false;
  }

  _shed(c, k) {
    const vw = this.vw;
    for (let i = 0; i < k; i++) {
      const b = c.cols[Math.floor(Math.random() * c.cols.length)];
      const v = b.v;
      if (!v.active) continue;
      v.active = false; vw._hideVoxel(v); vw.destroyedVoxels++;
      if (vw.dynamicDebris.length < vw.maxDynamicDebris) {
        const p = this._place(c, v.x, v.y, v.z, new THREE.Vector3());
        vw.spawnLooseVoxel(p.x, p.y, p.z, v.type, { x: c.com.x, y: p.y - 0.8, z: c.com.z }, 1, 3, 10);
      }
    }
    if (vw.particleSystem.createDust && c.cols.length) {
      const b = c.cols[Math.floor(Math.random() * c.cols.length)];
      vw.particleSystem.createDust(new THREE.Vector3(b.x, b.by + c.oy0 + c.oy1, b.z));
    }
  }

  // Yere temas eden veya zemin sınırının altına inen TÜM aktif vokselleri %100 kır (yerin dibine girmeyi tamamen önler)
  _shatterGroundContacts(c, speed = 4) {
    const vw = this.vw;
    const p = this._v;
    const dirtyMeshes = new Set();
    let broken = 0;
    let firstPt = null;
    for (let i = 0; i < c.list.length; i++) {
      const u = c.list[i];
      if (!u.active) continue;
      this._place(c, u.x, u.y, u.z, p);
      const th = vw.terrain.heightAt(p.x, p.z);
      if (th > -Infinity && p.y - S * 0.5 <= th + 0.18) {
        u.active = false;
        vw._hideVoxel(u);
        if (u.mesh) dirtyMeshes.add(u.mesh);
        if (!firstPt) firstPt = new THREE.Vector3(p.x, Math.max(th + 0.1, p.y), p.z);
        if (broken < 18 && broken % 3 === 0 && vw.particleSystem?.createVoxelImpact) {
          vw.particleSystem.createVoxelImpact(new THREE.Vector3(p.x, Math.max(th + 0.08, p.y), p.z), null, u.type, 3);
        }
        broken++;
      }
    }
    if (broken > 0) {
      dirtyMeshes.forEach(m => { if (m.instanceMatrix) m.instanceMatrix.needsUpdate = true; });
      vw.destroyedVoxels += broken;
      if (firstPt && vw.particleSystem?.createDust) vw.particleSystem.createDust(firstPt);
      if (speed >= 2.2) sound.playBlockHit?.();
    }
    return { broken, contactPt: firstPt };
  }

  // Yıkılan parça yere veya yapıya sert çarptığında küçük patlama + etrafa hasar
  _triggerCollapseBlast(c, at, speed = 5) {
    if (!c || c.n < 35 || speed < 3.2 || !at) return false;
    if (c._lastBlastT !== undefined && this.time - c._lastBlastT < 0.55) return false;
    c._lastBlastT = this.time;
    const vw = this.vw;
    const blastR = clamp(2.8 + speed * 0.24, 3.0, 6.8);
    if (vw.particleSystem?.createExplosion) {
      vw.particleSystem.createExplosion(at, clamp(1.8 + speed * 0.16, 2.0, 4.6), 0xf97316);
    }
    if (vw.particleSystem?.createDemolitionDust) {
      vw.particleSystem.createDemolitionDust(at, clamp(2.2 + speed * 0.30, 2.2, 6.2), clamp(0.8 + speed * 0.10, 0.8, 2.0));
    }
    if (vw.breakGround) vw.breakGround(at, blastR * 0.65, 90);
    if (vw.props?.hitSphere) vw.props.hitSphere(at, blastR);
    if (vw.doors?.hitSphere) vw.doors.hitSphere(at, blastR, 75, 'explosion');
    if (vw.cars?.hitSphere) vw.cars.hitSphere(at, blastR);
    if (vw.npcs?.hitSphere) vw.npcs.hitSphere(at, blastR);

    // Çevredeki bitişik statik voksellere küçük patlama hasarı
    const vr = blastR * 0.52;
    const vr2 = vr * vr;
    const minIx = Math.floor((at.x - vr) / S), maxIx = Math.ceil((at.x + vr) / S);
    const minIy = Math.floor((at.y - vr) / S), maxIy = Math.ceil((at.y + vr) / S);
    const minIz = Math.floor((at.z - vr) / S), maxIz = Math.ceil((at.z + vr) / S);
    const affected = new Set();
    let staticBroken = 0;
    for (let ix = minIx; ix <= maxIx && staticBroken < 120; ix++) {
      for (let iy = minIy; iy <= maxIy && staticBroken < 120; iy++) {
        for (let iz = minIz; iz <= maxIz && staticBroken < 120; iz++) {
          const v = vw.voxels.get(key(ix, iy, iz));
          if (!v || !v.active || v.groundCell !== undefined || v.type?.isVaultIron) continue;
          const dx = v.x - at.x, dy = v.y - at.y, dz = v.z - at.z;
          if (dx * dx + dy * dy + dz * dz <= vr2) {
            if (vw._kill) vw._kill(v); else v.active = false;
            vw._hideVoxel(v);
            if (v.mesh) affected.add(v.mesh);
            staticBroken++;
          }
        }
      }
    }
    affected.forEach(m => { if (m.instanceMatrix) m.instanceMatrix.needsUpdate = true; });
    sound.playExplosion?.(clamp(0.45 + speed / 26, 0.45, 1.15));
    if (this.onShake) this.onShake(clamp(0.18 + speed / 48, 0.18, 0.72));
    return true;
  }

  _crushBottomLayer(c, layers = 1) {
    const vw = this.vw;
    let totalBroken = 0;
    for (let pass = 0; pass < layers; pass++) {
      let minIy = Infinity;
      for (const u of c.list) {
        if (u.active && u.iy < minIy) minIy = u.iy;
      }
      if (minIy === Infinity) break;

      let broken = 0;
      // Yere temas eden en alt katmanın %100'ü kırılır — asla yerin dibine girmez
      for (const u of c.list) {
        if (!u.active) continue;
        if (u.iy <= minIy) {
          u.active = false;
          vw._hideVoxel(u);
          broken++;
          if (broken <= 12 && broken % 3 === 0 && vw.particleSystem?.createVoxelImpact) {
            vw.particleSystem.createVoxelImpact(new THREE.Vector3(u.x, u.y + c.oy0 + c.oy1, u.z), null, u.type, 3);
          }
        }
      }
      vw.destroyedVoxels += broken;
      totalBroken += broken;

      c.lowBy += S;
      for (const b of c.cols) {
        if (b.by <= minIy * S + 1e-3) b.by = (minIy + 1) * S;
      }
      if (broken === 0) break;
    }
    if (totalBroken > 0) {
      if (vw.particleSystem.createDust && c.cols.length) {
        const b = c.cols[Math.floor(Math.random() * c.cols.length)];
        vw.particleSystem.createDust(new THREE.Vector3(b.x, b.sup + 0.2, b.z));
      }
      sound.playBlockHit();
      if (this.onShake) this.onShake(Math.min(0.28, 0.04 + c.vy / 90));
    }
    return totalBroken;
  }

  // Düşen binanın/kulenin çarptığı alt yapıyı ezmesi (kesilmiş alt parçayı veya temeli parçalar)
  _crushLowerStructure(c, numLayers = 1) {
    const vw = this.vw;
    const vox = vw.voxels;
    let broken = 0, debris = 0;
    const breakProb = clamp((c.vy - 1.8) / 8.0, 0.45, 1.0);

    for (const b of c.cols) {
      const topIy = Math.round(b.sup / S) - 1;
      const groundY = vw.terrain.heightAt(b.x, b.z);
      const groundIy = Math.round(groundY / S);

      for (let ly = 0; ly < numLayers; ly++) {
        const iy = topIy - ly;
        if (iy < groundIy) break;
        const v = vox.get(key(b.v.ix, iy, b.v.iz));
        if (v && v.active) {
          if (Math.random() <= breakProb) {
            v.active = false;
            vw._hideVoxel(v);
            broken++;
            if (debris < 18 && vw.dynamicDebris.length < vw.maxDynamicDebris && Math.random() < 0.4) {
              debris++;
              vw.spawnLooseVoxel(v.x, v.y, v.z, v.type, { x: c.com.x, y: v.y, z: c.com.z }, 0.5, 2.5, 10 + c.vy);
            }
          }
        }
      }
      b.sup = this._support(b.v.ix, b.v.iz, topIy + 1, b.x, b.z);
    }
    vw.destroyedVoxels += broken;
    if (broken > 0) {
      sound.playBlockHit();
      if (this.onShake) this.onShake(Math.min(0.28, 0.05 + c.vy / 80));
    }
    return broken;
  }

  _stepFall(c, dt) {
    // Teardown tarzı dik düşüş: yüksek yapılarda dahi net yerçekimiyle aşağı düşer
    const chunkH = Math.max(2, c.ext.maxY - c.ext.minY);
    const hSlow = clamp(16 / Math.max(16, chunkH), 0.32, 1.0);
    const speedRatio = clamp(c.vy / 14, 0, 1);
    const effG = GRAVITY * (chunkH > 14 ? (0.35 + 0.55 * speedRatio) * hSlow : 0.85);
    c.vy = Math.min(28 * Math.sqrt(hSlow) + 8, c.vy + effG * dt);
    const drop = c.vy * dt;
    if (c.theta === 0) {
      let minGap = Infinity;
      for (const b of c.cols) { const g = b.by + c.oy0 + c.oy1 - b.sup; if (g < minGap) minGap = g; }
      if (minGap < Infinity && minGap - drop <= 0) {
        c.oy1 -= Math.max(0, minGap);
        this._pose(c);
        return this._contact(c);
      }
      if (minGap === Infinity && c.lowBy + c.oy0 + c.oy1 - drop <= WATER_Y) { this._enterWater(c); return false; }
      c.oy1 -= drop;
    } else {
      const steps = Math.max(1, Math.ceil(drop / 0.25)), per = drop / steps, p = new THREE.Vector3();
      for (let i = 0; i < steps; i++) {
        c.oy1 -= per;
        if (c.omega > 0) c.theta = Math.min(1.5, c.theta + c.omega * (dt / steps));
        for (const f of c.front) {
          this._place(c, f.x, f.y, f.z, p);
          if (p.y <= WATER_Y && !this.vw.terrain.isLand(p.x, p.z)) { this._enterWater(c); this._pose(c); return false; }
          const hit = this._checkHit(p.x, p.y, p.z);
          if (hit === 'voxel') {
            const vImpact = Math.hypot(c.vy, c.omega * Math.hypot(f.s, f.h));
            const chunkH = c.ext.maxY - c.ext.minY;
            const minSpan = Math.min(c.ext.maxX - c.ext.minX, c.ext.maxZ - c.ext.minZ);
            const isSlenderOrHeavy = (chunkH / Math.max(minSpan, 1)) > 1.2 || minSpan < 10 || c.n >= 80 || chunkH >= 5;
            const th = this.vw.terrain.heightAt(p.x, p.z);
            if (isSlenderOrHeavy && p.y > th + 1.1) {
              this._smashBuildingAt(c, p, Math.max(vImpact, 10.0));
              continue;
            }
            if (this._smashBuildingAt(c, p, vImpact)) continue;
            this._pose(c); return this._settle(c, vImpact, c.theta, p.clone());
          }
          if (hit === 'ground') {
            const vImpact = Math.hypot(c.vy, c.omega * Math.hypot(f.s, f.h));
            this._pose(c); return this._settle(c, vImpact, c.theta, p.clone());
          }
        }
      }
    }
    this._pose(c);
    return false;
  }

  // Kalan aktif küplere göre ağırlık merkezi ve taban kolonlarını tazele
  _refreshActiveSupport(c) {
    let sx = 0, sz = 0, activeCount = 0;
    const colMap = new Map();
    let lowBy = Infinity;
    for (const v of c.list) {
      if (!v.active) continue;
      activeCount++;
      sx += v.x; sz += v.z;
      const ck = `${v.ix},${v.iz}`;
      const b = colMap.get(ck);
      if (!b || v.iy < b.iy) colMap.set(ck, v);
    }
    if (activeCount === 0) return { activeCount: 0, comX: c.com.x, comZ: c.com.z };
    const cols = [];
    for (const v of colMap.values()) {
      const by = v.iy * S;
      if (by < lowBy) lowBy = by;
      cols.push({ v, x: v.x, z: v.z, by, sup: this._support(v.ix, v.iz, v.iy, v.x, v.z) });
    }
    const stride = Math.ceil(cols.length / 1200);
    c.cols = stride > 1 ? cols.filter((_, i) => i % stride === 0) : cols;
    c.lowBy = lowBy;
    return { activeCount, comX: sx / activeCount, comZ: sz / activeCount };
  }

  // Düz düşen parça zemine/alt yapıya değdiğinde (Teardown fiziği):
  // • Havada duran parça önce dümdüz aşağı düşer, altı kırılır ve yavaşlar.
  // • Sadece gerçek ağırlık merkezi taban desteğinin dışındaysa (ciddi tek yanlı kesimde) devrilir.
  _contact(c) {
    const impact = c.vy;
    const chunkH = c.ext.maxY - c.ext.minY;

    // Zemine mi çarptı yoksa altındaki bir yapıya/kesilmiş alt parçaya mı?
    let groundCount = 0;
    for (const b of c.cols) {
      if (b.sup <= this.vw.terrain.heightAt(b.x, b.z) + 0.35) groundCount++;
    }
    const hitSolidGround = c.cols.length > 0 && (groundCount / c.cols.length >= 0.65);

    // Altında boşluk veya kesik alt yapı varsa: önce alttan kırarak dibe kadar inmeye devam eder
    const isHeavy = c.n >= 180 || chunkH >= 6;
    const fallen = Math.max(0, (c.initialLowBy ?? c.lowBy) - (c.lowBy + c.oy0 + c.oy1));
    if (!hitSolidGround) {
      const layersNow = isHeavy ? 2 : 1;
      this._crushBottomLayer(c, layersNow);
      this._crushLowerStructure(c, isHeavy ? 3 : 2);
      c.crushLayers += layersNow;
      c.vy = Math.max(4.5, c.vy * 0.86);
      return false;
    }

    const maxCrushLayers = isHeavy
      ? clamp(Math.floor(Math.max(4, fallen * 1.15 + impact * 0.7)), 4, 24)
      : clamp(Math.floor(impact / 2.2), 2, 7);

    if (c.crushLayers < maxCrushLayers && c.vy > 1.0) {
      const layersNow = isHeavy ? (c.vy > 6.5 ? 3 : 2) : 1;
      this._crushBottomLayer(c, layersNow);
      const gc = this._shatterGroundContacts(c, c.vy);
      if (gc.contactPt && c.crushLayers === 0) this._triggerCollapseBlast(c, gc.contactPt, Math.max(impact, fallen * 1.1));
      c.crushLayers += layersNow;
      c.vy = Math.max(0, c.vy * 0.70 - 0.8);
      if (c.crushLayers < maxCrushLayers && c.vy > 1.0) {
        return false;
      }
    }
    this._shatterGroundContacts(c, impact);

    // Kalan alt destek gerçekten ağırlık merkezini taşıyor mu?
    const supInfo = this._refreshActiveSupport(c);
    if (supInfo.activeCount === 0) {
      this._dispose(c);
      return true;
    }

    const pts = [];
    let py = Infinity;
    for (const b of c.cols) {
      if (b.by + c.oy0 + c.oy1 - b.sup > 0.35) continue;
      pts.push([b.x - S / 2, b.z - S / 2], [b.x + S / 2, b.z - S / 2], [b.x - S / 2, b.z + S / 2], [b.x + S / 2, b.z + S / 2]);
      py = Math.min(py, b.by + c.oy0 + c.oy1);
    }

    const h = hull2(pts), r = nearestOnHull(h, supInfo.comX, supInfo.comZ);
    // Yalnızca gerçek ağırlık merkezi kenar desteğinin ciddi biçimde dışındaysa devrilir!
    if (r && !r.inside && r.dist >= 0.65) {
      let dx = supInfo.comX - r.qx, dz = supInfo.comZ - r.qz;
      const dl = Math.hypot(dx, dz) || 1;
      dx /= dl; dz /= dl;
      this._beginTip(c, { dx, dz, px: r.qx, py: isFinite(py) ? py : c.lowBy + c.oy0 + c.oy1, pz: r.qz }, 0.01, 0.05);
      return false;
    }

    return this._settle(c, Math.max(impact, fallen * 1.4), 0, null);
  }

  _stepTip(c, dt) {
    const P = c.P, dx = c.d[0], dz = c.d[1];
    const rs = (c.com.x - P.x) * dx + (c.com.z - P.z) * dz, ry = Math.max(1.5, c.com.y + c.oy0 - P.y);
    const sub = Math.max(1, Math.ceil(dt / (1 / 90))), h = dt / sub;
    const p = new THREE.Vector3();
    for (let i = 0; i < sub; i++) {
      const cs = Math.cos(c.theta), sn = Math.sin(c.theta);
      const sCom = Math.max(0.35, rs * cs + ry * sn);
      const k2 = (c.Lp * c.Lp + c.Hc * c.Hc) / 12;
      const chunkH = Math.max(2, c.ext.maxY - c.ext.minY);
      const hSlow = clamp(14 / Math.max(14, chunkH), 0.22, 1.0);
      const tipScale = chunkH > 14 ? (0.24 + 0.76 * hSlow) : 1.0;
      c.omega += (TIP_G * tipScale * sCom / (k2 + rs * rs + ry * ry)) * h;
      c.omega *= 1 - 0.05 * h;
      c.theta += c.omega * h;

      for (const f of c.front) {
        if (f.s < 0.35) continue;
        this._place(c, f.x, f.y, f.z, p);
        if (p.y <= WATER_Y && !this.vw.terrain.isLand(p.x, p.z)) {
          if (c.hinge) continue;
          this._pose(c); this._enterWater(c); return false;
        }
        const hit = this._checkHit(p.x, p.y, p.z);
        if (hit === 'voxel') {
          const vLocal = Math.abs(c.omega) * Math.hypot(f.s, f.h);
          const minSpan = Math.min(c.ext.maxX - c.ext.minX, c.ext.maxZ - c.ext.minZ);
          const isSlenderOrHeavy = (chunkH / Math.max(minSpan, 1)) > 1.2 || minSpan < 10 || c.n >= 80 || chunkH >= 5;
          const th = this.vw.terrain.heightAt(p.x, p.z);
          if (isSlenderOrHeavy && p.y > th + 1.1) {
            this._smashBuildingAt(c, p, Math.max(vLocal, 10.0));
            continue;
          }
          if (this._smashBuildingAt(c, p, Math.max(vLocal, 4.0))) continue;
          if (c.theta < 1.38) continue;
          this._pose(c);
          return this._settle(c, vLocal, c.theta, p.clone());
        }
        if (hit === 'ground') {
          if (c.theta < 0.45 && f.h < 3.2 && f.s < 3.2) continue;
          const vLocal = Math.abs(c.omega) * Math.hypot(f.s, f.h);
          if (c.theta < 1.38) {
            if (!c._groundCrushT || c.t - c._groundCrushT > 0.06) {
              c._groundCrushT = c.t;
              const gc = this._shatterGroundContacts(c, vLocal);
              if (gc.contactPt && !c._tipBlasted && vLocal >= 4.0) {
                c._tipBlasted = true;
                this._triggerCollapseBlast(c, gc.contactPt, vLocal);
              }
              this.damageChunkAt(p, clamp(1.2 + vLocal * 0.18, 1.2, 3.2), 1.4, null, c);
              c.omega *= 0.94;
            }
            continue;
          }
          this._pose(c);
          return this._settle(c, Math.max(vLocal, 8.5), c.theta, p.clone());
        }
      }
      if (c.theta >= (c.hinge ? TIP_RELEASE : 1.48)) {
        if (c.hinge) { c.phase = 'fall'; c.vy = Math.max(1.5, c.omega * 2); c.hinge = false; this._pose(c); return false; }
        const vLocal = Math.abs(c.omega) * Math.hypot(rs, ry);
        this._pose(c);
        return this._settle(c, vLocal, c.theta, new THREE.Vector3(c.com.x + dx * rs, P.y, c.com.z + dz * rs));
      }
    }
    c.shedT -= dt;
    if (c.shedT <= 0 && c.cols.length) { c.shedT = 0.18; this._shed(c, 1); }
    this._pose(c);
    return false;
  }

  _enterWater(c) {
    c.phase = 'sink'; c.entered = true; c.vy = Math.min(c.vy, 2.5);
    const vw = this.vw;
    if (vw.particleSystem.createSplash) vw.particleSystem.createSplash(new THREE.Vector3(c.com.x, WATER_Y, c.com.z), Math.min(6, 1.5 + c.n / 700));
    sound.playSplash && sound.playSplash();
    if (c.attachedNpcs && c.attachedNpcs.length > 0 && vw.npcs) {
      for (const npc of c.attachedNpcs) {
        npc.heldChunk = null;
        if (vw.npcs.npcs.includes(npc)) vw.npcs._kill(npc, new THREE.Vector3(npc.x, npc.y, npc.z));
      }
      c.attachedNpcs.length = 0;
    }
  }

  _stepSink(c, dt) {
    c.vy += (SINK_SPEED - c.vy) * Math.min(1, dt * 6);
    c.oy1 -= c.vy * dt;
    c.sinkT += dt;
    this._pose(c);
    const e = c.ext, p = new THREE.Vector3();
    let top = -Infinity;
    for (const x of [e.minX, e.maxX]) for (const y of [e.minY, e.maxY]) for (const z of [e.minZ, e.maxZ]) top = Math.max(top, this._place(c, x, y + S, z, p).y);
    // Suya tamamen batınca veya gözden kaybolunca direkt yok olur (kalıntı kalmaz)
    if (top < WATER_Y - 0.4 || c.com.y + c.oy0 + c.oy1 < WATER_Y - 1.2 || c.sinkT > 2.5) { this._dispose(c); return true; }
    return false;
  }

  _dispose(c) {
    c.meshes.forEach(m => { this.vw.scene.remove(m); m.dispose(); });
    if (c.attachedSigns && c.attachedSigns.length > 0) {
      for (const as of c.attachedSigns) {
        if (as.signObj?.mesh) this.vw.scene.remove(as.signObj.mesh);
        if (as.signObj?.light) this.vw.scene.remove(as.signObj.light);
      }
      c.attachedSigns.length = 0;
    }
    c.list.forEach(v => { v.active = false; });
  }

  // ── TEARDOWN TARZI YERE / ENGELE OTURMA VE LOKAL HIZA BAĞLI KIRILMA ──
  //  • Dik düşüşte (theta <= 0.08): grid'e temiz oturur, temas eden alt küpler ezilir.
  //  • Eğik / devrilmiş / fırlatılmış düşüşte: çarpraz küplere ASLA dönüştürülmez!
  //    Kendi gerçek sürekli eğik açısında ('resting' fazı) yerde durur; alt/temas noktası ezilir.
  _settle(c, v, theta, contact) {
    const vw = this.vw, p = new THREE.Vector3();
    const speed = Math.max(0, v);

    // Yere çarptığında temas/alt kısmın güçlüce kırılması
    const contactRadius = contact ? clamp(2.8 + speed * 0.55, 2.8, 8.2) : 0;
    const contactProbMax = clamp((speed - 1.5) / 8.0, 0.28, 0.96);
    const groundCrushH = clamp((speed - 2.0) * 0.24, 0, 3.2);
    const groundProbMax = clamp((speed - 2.0) / 8.5, 0, 0.92);

    const dummy = new THREE.Object3D();
    let broken = 0, debris = 0;
    const maxDebris = clamp(Math.floor(speed * 6), 24, 72);

    const wipe = (u, x, y, z) => {
      u.active = false; vw._hideVoxel(u); broken++;
      if (debris < maxDebris && vw.dynamicDebris.length < vw.maxDynamicDebris && Math.random() < 0.55) {
        debris++;
        vw.spawnLooseVoxel(x, y, z, u.type, contact || { x: c.com.x, y: Math.max(0.5, y - 0.5), z: c.com.z }, 0.4, 2.5, 10 + speed);
      }
    };

    const isRotated = Math.abs(theta) > 0.08 || c.phase === 'thrown';

    if (isRotated) {
      // Eğik / devrilmiş / fırlatılmış parça: ÇAPRAZ KÜP YOK! Yere geldiğinde temas eden altı iyice kırılır!
      const rotCrushH = clamp(2.6 + speed * 0.30, 2.6, 6.2);
      const dirtyMeshes = new Set();
      let remaining = 0;
      for (const u of c.list) {
        if (!u.active) continue;
        this._place(c, u.x, u.y, u.z, p);
        const th = vw.terrain.heightAt(p.x, p.z);
        const relGroundY = th > -Infinity ? (p.y - th) : p.y;
        // Yere değen veya altına inen her blok %100 kırılır (yerin dibine girmesin!)
        let smash = (th > -Infinity && p.y - S * 0.5 <= th + 0.18) || p.y < -8;
        if (!smash && contact && contactRadius > 0) {
          const dc = Math.hypot(p.x - contact.x, p.y - contact.y, p.z - contact.z);
          if (dc < contactRadius && Math.random() < contactProbMax * (1 - dc / contactRadius)) smash = true;
        }
        if (!smash && relGroundY >= -0.15 && relGroundY < rotCrushH && Math.random() < clamp(0.95 * (1 - Math.max(0, relGroundY) / rotCrushH) + 0.15, 0.35, 0.98)) {
          smash = true;
        }
        if (smash) {
          wipe(u, p.x, p.y, p.z);
          if (u.mesh) dirtyMeshes.add(u.mesh);
        } else {
          remaining++;
        }
      }
      dirtyMeshes.forEach(m => { m.instanceMatrix.needsUpdate = true; });
      vw.destroyedVoxels += broken;

      if (c.attachedNpcs && c.attachedNpcs.length > 0 && vw.npcs) {
        for (const npc of c.attachedNpcs) {
          npc.heldChunk = null;
          if (vw.npcs.npcs.includes(npc)) vw.npcs._kill(npc, contact || new THREE.Vector3(npc.x, npc.y, npc.z));
        }
        c.attachedNpcs.length = 0;
      }
      if (c.attachedProps && c.attachedProps.length > 0 && vw.props) {
        for (const ap of c.attachedProps) {
          const pr = ap.prop;
          if (pr && !pr.broken) vw.props.breakProp(pr, contact || pr.pos);
        }
        c.attachedProps.length = 0;
      }

      if (speed >= 2.0) {
        const at = contact || new THREE.Vector3(c.com.x, Math.max(0.5, c.lowBy + c.oy0 + c.oy1), c.com.z);
        if (!this._triggerCollapseBlast(c, at, speed)) {
          if (vw.particleSystem?.createDemolitionDust) {
            vw.particleSystem.createDemolitionDust(at, clamp(2.0 + speed * 0.45, 2.0, 7.5), clamp(0.9 + speed * 0.15, 0.9, 2.5));
          } else {
            vw.particleSystem.createExplosion(at, clamp(0.8 + speed * 0.25, 0.8, 5.5), 0x9c9484);
          }
          sound.playExplosion(clamp(0.35 + speed / 28, 0.35, 1.4));
          if (this.onShake) this.onShake(clamp(0.08 + speed / 60, 0.08, 0.65));
        }
      }
      if (broken > 0 && vw.onScoreGain) {
        const score = Math.max(10, Math.round(broken * 5));
        vw.onScoreGain(score, `+${score} HASAR!`);
      }

      if (remaining < 10) {
        this._dispose(c);
        return true;
      }
      c.phase = 'resting';
      c.resting = true;
      c.settled = false;
      c.omega = 0;
      c.vy = 0;
      c.vel.set(0, 0, 0);
      c.angVel.set(0, 0, 0);
      this._pose(c);

      // En fazla 6 durgun enkaz parçası tut (bellek/performans koruması)
      const restingList = this.chunks.filter(x => x.phase === 'resting');
      if (restingList.length > 6) {
        const oldest = restingList.find(x => x !== c);
        if (oldest) {
          this._dispose(oldest);
          const idx = this.chunks.indexOf(oldest);
          if (idx >= 0) this.chunks.splice(idx, 1);
        }
      }
      return false; // chunks içinde resting olarak kalsın
    }

    const placedByChunk = new Set(); // düz oturan parçanın yerleştiği ızgara hücreleri
    for (const u of c.list) {
      if (!u.active) continue;
      this._place(c, u.x, u.y, u.z, p);

      const th = vw.terrain.heightAt(p.x, p.z);
      const relGroundY = th > -Infinity ? (p.y - th) : p.y;

      let pd = 0;
      if (contact && contactRadius > 0) {
        const dc = Math.hypot(p.x - contact.x, p.y - contact.y, p.z - contact.z);
        if (dc < contactRadius) pd = Math.max(pd, contactProbMax * (1 - dc / contactRadius));
      }
      if (groundCrushH > 0 && relGroundY >= -0.2 && relGroundY < groundCrushH) {
        pd = Math.max(pd, groundProbMax * (1 - Math.max(0, relGroundY) / groundCrushH));
      }
      if (pd > 0 && Math.random() < pd) { wipe(u, p.x, p.y, p.z); continue; }
      if ((th > -Infinity && p.y - S * 0.5 <= th + 0.18) || p.y < -8) { wipe(u, p.x, p.y, p.z); continue; }

      const chosenIx = Math.round(p.x / S);
      const chosenIz = Math.round(p.z / S);
      const chosenIy = Math.ceil((u.iy * S + c.oy0 + c.oy1) / S - 1e-6);
      const chosenKey = key(chosenIx, chosenIy, chosenIz);
      let canPlace = false;
      if (!placedByChunk.has(chosenKey)) {
        const ex = vw.voxels.get(chosenKey);
        if (!ex || !ex.active) canPlace = true;
        else if (ex.groundCell === undefined && speed >= 3.5 && c.crushed < 240) {
          vw._kill(ex); vw._hideVoxel(ex); c.crushed++;
          wipe(u, p.x, p.y, p.z);
          continue;
        }
      }
      if (!canPlace) {
        u.active = false;
        vw._hideVoxel(u);
        continue;
      }

      placedByChunk.add(chosenKey);
      u.ix = chosenIx; u.iy = chosenIy; u.iz = chosenIz;
      u.x = chosenIx * S + (u.ox || 0); u.y = chosenIy * S + S / 2; u.z = chosenIz * S + (u.oz || 0);
      vw.voxels.set(chosenKey, u);
      this.ok.add(chosenKey);
      dummy.position.set(u.x, u.y, u.z);
      dummy.scale.set(u.sx || 1, 1, u.sz || 1);
      dummy.updateMatrix();
      u.mesh.setMatrixAt(u.instanceIdx, dummy.matrix);
    }

    c.meshes.forEach(m => { m.quaternion.identity(); m.position.set(0, 0, 0); m.instanceMatrix.needsUpdate = true; });
    vw.destroyedVoxels += broken;

    if (c.attachedNpcs && c.attachedNpcs.length > 0 && vw.npcs) {
      const damageEmployees = c.wasThrown || speed >= 2.0;
      for (const npc of c.attachedNpcs) {
        npc.heldChunk = null;
        if (!vw.npcs.npcs.includes(npc)) continue;
        if (damageEmployees) vw.npcs._kill(npc, contact || new THREE.Vector3(npc.x, npc.y, npc.z));
        else npc.group.rotation.set(0, npc.chunkBaseYaw || 0, 0);
      }
      c.attachedNpcs.length = 0;
    }
    if (c.attachedProps && c.attachedProps.length > 0 && vw.props) {
      const breakProps = c.wasThrown || speed >= 3.0;
      for (const ap of c.attachedProps) {
        const pr = ap.prop;
        if (!pr || pr.broken) continue;
        if (breakProps) vw.props.breakProp(pr, contact || pr.pos);
        else if (vw.props.wakeProp) vw.props.wakeProp(pr);
        else pr.sleep = false;
      }
      c.attachedProps.length = 0;
    }

    if (speed >= 2.0) {
      const at = contact || new THREE.Vector3(c.com.x, Math.max(0.5, c.lowBy + c.oy0 + c.oy1), c.com.z);
      if (!this._triggerCollapseBlast(c, at, speed)) {
        if (vw.particleSystem?.createDemolitionDust) {
          vw.particleSystem.createDemolitionDust(at, clamp(2.0 + speed * 0.45, 2.0, 7.5), clamp(0.9 + speed * 0.15, 0.9, 2.5));
        } else {
          vw.particleSystem.createExplosion(at, clamp(0.8 + speed * 0.25, 0.8, 5.5), 0x9c9484);
        }
        sound.playExplosion(clamp(0.35 + speed / 28, 0.35, 1.4));
        if (this.onShake) this.onShake(clamp(0.08 + speed / 60, 0.08, 0.65));
      }
    }
    if (broken > 0 && vw.onScoreGain) {
      const score = Math.max(10, Math.round(broken * 5));
      vw.onScoreGain(score, `+${score} HASAR!`);
    }
    c.settled = true;
    return true;
  }

  _invPlace(c, wx, wy, wz, out) {
    if (c.phase === 'held' || c.phase === 'thrown') {
      const m0 = c.com;
      this._qInv.copy(c.holdQuat).invert();
      out.set(wx - m0.x - c.holdOffset.x, wy - m0.y - c.holdOffset.y, wz - m0.z - c.holdOffset.z).applyQuaternion(this._qInv);
      out.x += m0.x; out.y += m0.y; out.z += m0.z;
    } else if (c.d && c.theta !== 0) {
      this._ax.set(c.d[1], 0, -c.d[0]);
      this._q.setFromAxisAngle(this._ax, c.theta).invert();
      const P = c.P;
      out.set(wx - P.x, wy - P.y - c.oy1, wz - P.z).applyQuaternion(this._q);
      out.x += P.x; out.y += P.y - c.oy0; out.z += P.z;
    } else {
      out.set(wx, wy - c.oy0 - c.oy1, wz);
    }
    return out;
  }

  _invDir(c, dx, dy, dz, out) {
    if (c.phase === 'held' || c.phase === 'thrown') {
      this._qInv.copy(c.holdQuat).invert();
      out.set(dx, dy, dz).applyQuaternion(this._qInv);
    } else if (c.d && c.theta !== 0) {
      this._ax.set(c.d[1], 0, -c.d[0]);
      this._q.setFromAxisAngle(this._ax, c.theta).invert();
      out.set(dx, dy, dz).applyQuaternion(this._q);
    } else {
      out.set(dx, dy, dz);
    }
    return out;
  }

  rayHitChunk(origin, dir, maxDist = 140) {
    if (!this.chunks.length) return null;
    const locO = new THREE.Vector3(), locD = new THREE.Vector3(), pt = new THREE.Vector3();
    let best = null, bestD = maxDist;
    for (const c of this.chunks) {
      if (!c || c.settled || c.phase === 'sink' || !c.localMap) continue;
      this._invPlace(c, origin.x, origin.y, origin.z, locO);
      this._invDir(c, dir.x, dir.y, dir.z, locD);
      const e = c.ext;
      const limit = Math.min(bestD, 140);
      for (let t = 0.4; t <= limit; t += 0.35) {
        pt.copy(locO).addScaledVector(locD, t);
        if (pt.x < e.minX - 0.4 || pt.x > e.maxX + 0.4 || pt.y < e.minY - 0.4 || pt.y > e.maxY + 0.4 || pt.z < e.minZ - 0.4 || pt.z > e.maxZ + 0.4) continue;
        const v = c.localMap.get(key(Math.round(pt.x / S), Math.floor((pt.y - 0.02) / S), Math.round(pt.z / S)));
        if (v && v.active) {
          const worldPt = this._place(c, pt.x, pt.y, pt.z, new THREE.Vector3());
          bestD = t;
          best = { chunk: c, voxel: v, point: worldPt, dist: t };
          break;
        }
      }
    }
    return best;
  }

  damageChunkAt(center, radius, power = 1, pushDir = null, targetChunk = null) {
    if (!this.chunks.length) return 0;
    // Geriye dönük uyumluluk: (chunk, point, radius) çağrı biçimini destekle
    if (center && center.list && radius && typeof radius.x === 'number') {
      targetChunk = center;
      center = radius;
      radius = typeof power === 'number' ? power : 1.4;
      power = 1.5;
    }
    if (!center || typeof center.x !== 'number') return 0;
    const loc = new THREE.Vector3(), wp = new THREE.Vector3();
    const r = Math.max(0.35, radius);
    const r2 = r * r;
    const vw = this.vw;
    let total = 0;
    const list = targetChunk ? [targetChunk] : this.chunks;
    for (const c of list) {
      if (!c || c.settled || c.phase === 'sink' || !c.localMap) continue;
      this._invPlace(c, center.x, center.y, center.z, loc);
      const e = c.ext;
      if (loc.x + r < e.minX - 0.5 || loc.x - r > e.maxX + 0.5 || loc.y + r < e.minY - 0.5 || loc.y - r > e.maxY + 0.5 || loc.z + r < e.minZ - 0.5 || loc.z - r > e.maxZ + 0.5) continue;
      const x0 = Math.floor((loc.x - r) / S), x1 = Math.ceil((loc.x + r) / S);
      const y0 = Math.floor((loc.y - r) / S), y1 = Math.ceil((loc.y + r) / S);
      const z0 = Math.floor((loc.z - r) / S), z1 = Math.ceil((loc.z + r) / S);
      const dirtyMeshes = new Set();
      let brokenHere = 0;
      for (let ix = x0; ix <= x1; ix++) {
        for (let iy = y0; iy <= y1; iy++) {
          for (let iz = z0; iz <= z1; iz++) {
            const v = c.localMap.get(key(ix, iy, iz));
            if (!v || !v.active) continue;
            const d2 = (v.x - loc.x) ** 2 + (v.y - loc.y) ** 2 + (v.z - loc.z) ** 2;
            if (d2 > r2) continue;
            v.active = false;
            vw.destroyedVoxels++;
            brokenHere++;
            if (v.mesh && v.instanceIdx >= 0) {
              v.mesh.setMatrixAt(v.instanceIdx, this._zeroMat);
              dirtyMeshes.add(v.mesh);
            }
            if (brokenHere <= 10 && vw.dynamicDebris.length < vw.maxDynamicDebris && Math.random() < 0.45) {
              this._place(c, v.x, v.y, v.z, wp);
              vw.spawnLooseVoxel(wp.x, wp.y, wp.z, v.type, center, 0.35, r, 10 + power * 4, pushDir);
            }
          }
        }
      }
      if (brokenHere > 0) {
        dirtyMeshes.forEach(m => { m.instanceMatrix.needsUpdate = true; });
        total += brokenHere;
        if (vw.particleSystem?.createDust) vw.particleSystem.createDust(center.clone());
        sound.playBlockHit && sound.playBlockHit();
        if (c.phase === 'tip') c.omega += clamp(power * 0.025, 0.01, 0.14);
        else if (c.phase === 'fall') c.vy = Math.max(0.4, c.vy - 0.15);
      }
    }
    return total;
  }

  pickChunk(cam) {
    if (!cam || !this.chunks.length) return null;
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    const hit = this.rayHitChunk(cam.position, dir, 16);
    if (!hit || hit.dist > 14) return null;
    return { chunk: hit.chunk, point: hit.point, dist: hit.dist };
  }

  beginChunkGrab(cam) {
    const pick = this.pickChunk(cam);
    if (!pick) return false;
    const c = pick.chunk;
    this.heldChunk = c;
    this.holdDist = clamp(pick.dist, 2.5, 16);
    c.savedPhase = c.phase;
    c.phase = 'held';
    if (!c.holdQuat) c.holdQuat = new THREE.Quaternion();
    if (!c.holdOffset) c.holdOffset = new THREE.Vector3();
    if (c.d && c.theta !== 0) {
      this._ax.set(c.d[1], 0, -c.d[0]);
      c.holdQuat.setFromAxisAngle(this._ax, c.theta);
      c.d = null; c.theta = 0; c.omega = 0;
    }
    const worldCom = this._place(c, c.com.x, c.com.y, c.com.z, new THREE.Vector3());
    c.holdOffset.copy(worldCom).sub(c.com);
    this._lastGrabTarget = worldCom.clone();
    return true;
  }

  _stepHeldCamera() {
    const c = this.heldChunk;
    if (!c || !this.cam) return;
    if (c.settled || !this.chunks.includes(c)) { this.heldChunk = null; return; }
    const dir = new THREE.Vector3();
    this.cam.getWorldDirection(dir);
    const target = this.cam.position.clone().addScaledVector(dir, this.holdDist);
    const prevOff = c.holdOffset.clone();
    const desiredOff = target.clone().sub(c.com);
    c.holdOffset.lerp(desiredOff, 0.25);
    c._grabVel = c.holdOffset.clone().sub(prevOff).multiplyScalar(32);
    c.phase = 'held';
    this._pose(c);
  }

  adjustChunkDist(delta) {
    this.holdDist = clamp(this.holdDist + delta * 1.4, 2.5, 22);
  }

  endChunkGrab() {
    const c = this.heldChunk;
    if (!c) return;
    this.heldChunk = null;
    const v = c._grabVel ? c._grabVel.clone().clampLength(0, 18) : new THREE.Vector3(0, -1, 0);
    this.throwChunk(c, v, new THREE.Vector3((Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4));
  }

  throwHeldChunk(cam) {
    const c = this.heldChunk;
    if (!c || !cam) return;
    this.heldChunk = null;
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    this.throwChunk(c, dir.multiplyScalar(22), new THREE.Vector3(0.3, 0.4, 0.2));
  }

  clear() {
    this.heldChunk = null;
    this.seeds.clear();
    this.ok.clear();
    this.dirty.clear(); this.cool.clear(); this.stab = null;
    this.recentBreaks = [];
    this.chunks.forEach(c => this._dispose(c));
    this.chunks = [];
    this.time = 0;
  }
}
