import * as THREE from 'three';
import { VOXEL_SIZE, IS_MOBILE } from './config.js';

export const MICRO_N = 6; // Ana küpün her eksende 6'da 1'i boyut (0.5 / 6 = 0.08333m — eski ince boyut!)
export const MICRO_SIZE = VOXEL_SIZE / MICRO_N;

const TOTAL_PER_CELL = MICRO_N * MICRO_N * MICRO_N; // 216
const MAX_ACTIVE_CELLS = IS_MOBILE ? 300 : 950;
const MAX_INSTANCES = IS_MOBILE ? 10000 : 36000;

export class MicroVoxelSystem {
  constructor(scene) {
    this.scene = scene;
    this.cells = new Map(); // `${ix},${iy},${iz}` -> { ix, iy, iz, cx, cy, cz, colorHex, paintColors, isIron, isVaultIron, grid: Uint8Array(216) }
    this.order = [];
    this._totalExposed = 0;
    this.mesh = null;
    this._dirty = false;
    this._dummy = new THREE.Object3D();
    this._col = new THREE.Color();
  }

  _initMesh() {
    if (this.mesh || !this.scene || typeof THREE.InstancedMesh !== 'function') return;
    const geo = new THREE.BoxGeometry(MICRO_SIZE, MICRO_SIZE, MICRO_SIZE);
    const mat = new THREE.MeshLambertMaterial({
      color: 0xffffff
    });
    const mesh = new THREE.InstancedMesh(geo, mat, MAX_INSTANCES);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.mesh = mesh;
  }

  clear() {
    this.cells.clear();
    this.order.length = 0;
    this._totalExposed = 0;
    if (this.mesh) {
      this.mesh.count = 0;
      this.mesh.instanceMatrix.needsUpdate = true;
    }
    this._dirty = false;
  }

  dispose() {
    this.clear();
    if (this.mesh) {
      if (this.mesh.parent) this.mesh.parent.remove(this.mesh);
      this.mesh.geometry?.dispose?.();
      this.mesh.material?.dispose?.();
      this.mesh = null;
    }
  }

  _idx(mx, my, mz) {
    return (my * MICRO_N + mz) * MICRO_N + mx;
  }

  _rebuildCellExposed(cell) {
    const sx = cell.sx ?? 1;
    const sz = cell.sz ?? 1;
    const stepX = MICRO_SIZE * sx;
    const stepY = MICRO_SIZE;
    const stepZ = MICRO_SIZE * sz;
    const baseX = cell.cx - (VOXEL_SIZE * sx) * 0.5 + stepX * 0.5;
    const baseY = cell.cy - VOXEL_SIZE * 0.5 + stepY * 0.5;
    const baseZ = cell.cz - (VOXEL_SIZE * sz) * 0.5 + stepZ * 0.5;
    const g = cell.grid;
    const exp = [];
    const expIdx = [];
    for (let my = 0; my < MICRO_N; my++) {
      for (let mz = 0; mz < MICRO_N; mz++) {
        for (let mx = 0; mx < MICRO_N; mx++) {
          const id = (my * MICRO_N + mz) * MICRO_N + mx;
          if (!g[id]) continue;
          const exposed = (
            mx === 0 || mx === MICRO_N - 1 ||
            my === 0 || my === MICRO_N - 1 ||
            mz === 0 || mz === MICRO_N - 1 ||
            !g[id - 1] || !g[id + 1] ||
            !g[id - MICRO_N] || !g[id + MICRO_N] ||
            !g[id - MICRO_N * MICRO_N] || !g[id + MICRO_N * MICRO_N]
          );
          if (exposed) {
            exp.push(baseX + mx * stepX, baseY + my * stepY, baseZ + mz * stepZ);
            expIdx.push(id);
          }
        }
      }
    }
    const prevN = cell.exposed ? (cell.exposed.length / 3) : 0;
    cell.exposed = exp;
    cell.exposedIdx = expIdx;
    this._totalExposed += (exp.length / 3) - prevN;
  }

  _evictOldestIfNeeded() {
    while (this.order.length > 0 && (this.order.length >= MAX_ACTIVE_CELLS || this._totalExposed > MAX_INSTANCES - 240)) {
      const oldKey = this.order.shift();
      const oldCell = this.cells.get(oldKey);
      if (oldCell) {
        this._totalExposed -= oldCell.exposed ? (oldCell.exposed.length / 3) : 0;
        this.cells.delete(oldKey);
      }
    }
    if (this._totalExposed < 0) this._totalExposed = 0;
  }

  subdivideAndCarve(v, hitPoint, carveRadius) {
    if (!v || !v.type) return 0;
    // Cam, buzlu cam, şeffaf/yarı şeffaf bloklar ve parlayan lambalar ASLA opak masmavi mikro-küpe dönüştürülmez
    if (v.type.transparent || (v.type.opacity !== undefined && v.type.opacity < 1) || v.type.isGlass || !!v.type.emissive || v.type.isLamp) {
      return 0;
    }
    const key = `${v.ix},${v.iy},${v.iz}`;
    let cell = this.cells.get(key);
    let isNew = false;
    if (!cell) {
      // Küçük veya tekil eşya/dekor vokselleri yeni hücre olarak açılırken opak küme olmasın
      if (this.vw?.voxels && v.ix !== undefined) {
        let neighbors = 0;
        const vox = this.vw.voxels;
        if (vox.get(`${v.ix + 1},${v.iy},${v.iz}`)?.active) neighbors++;
        if (vox.get(`${v.ix - 1},${v.iy},${v.iz}`)?.active) neighbors++;
        if (vox.get(`${v.ix},${v.iy + 1},${v.iz}`)?.active) neighbors++;
        if (vox.get(`${v.ix},${v.iy - 1},${v.iz}`)?.active) neighbors++;
        if (vox.get(`${v.ix},${v.iy},${v.iz + 1}`)?.active) neighbors++;
        if (vox.get(`${v.ix},${v.iy},${v.iz - 1}`)?.active) neighbors++;
        if (neighbors < 2) return 0;
      }
      isNew = true;
      this._evictOldestIfNeeded();
      cell = {
        key,
        ix: v.ix,
        iy: v.iy,
        iz: v.iz,
        cx: v.x,
        cy: v.y,
        cz: v.z,
        sx: v.sx ?? 1,
        sz: v.sz ?? 1,
        colorHex: v.paintColor ?? v.type.color ?? 0x9e9b93,
        paintColors: null,
        isIron: !!v.type.isIron,
        isVaultIron: !!v.type.isVaultIron,
        hardHammer: v.type.canBreakWithHammer === false,
        grid: new Uint8Array(TOTAL_PER_CELL),
        exposed: [],
        exposedIdx: []
      };
      cell.grid.fill(1);
      this.cells.set(key, cell);
      this.order.push(key);
    } else {
      const oi = this.order.indexOf(key);
      if (oi !== -1 && oi < this.order.length - 1) {
        this.order.splice(oi, 1);
        this.order.push(key);
      }
    }

    const r2 = carveRadius * carveRadius;
    const csx = cell.sx ?? 1;
    const csz = cell.sz ?? 1;
    const stepX = MICRO_SIZE * csx;
    const stepY = MICRO_SIZE;
    const stepZ = MICRO_SIZE * csz;
    const baseX = cell.cx - (VOXEL_SIZE * csx) * 0.5 + stepX * 0.5;
    const baseY = cell.cy - VOXEL_SIZE * 0.5 + stepY * 0.5;
    const baseZ = cell.cz - (VOXEL_SIZE * csz) * 0.5 + stepZ * 0.5;
    // Teardown tarzı kırık-dökük, üçgen/basamaklı parça pinçik kırılma maskesi
    const sSeed = Math.imul(cell.ix * 73 + Math.round(hitPoint.x * 13), 374761393) ^ Math.imul(cell.iy * 41 + Math.round(hitPoint.y * 17), 668265263);
    const dirA = ((sSeed & 7) - 3.5) * 0.09;
    const dirB = (((sSeed >> 3) & 7) - 3.5) * 0.09;
    let carved = 0;
    let remaining = 0;

    for (let my = 0; my < MICRO_N; my++) {
      const py = baseY + my * stepY;
      const dy = py - hitPoint.y;
      const dy2 = dy * dy;
      for (let mz = 0; mz < MICRO_N; mz++) {
        const pz = baseZ + mz * stepZ;
        const dz = pz - hitPoint.z;
        const dyz2 = dy2 + dz * dz;
        for (let mx = 0; mx < MICRO_N; mx++) {
          const id = this._idx(mx, my, mz);
          if (!cell.grid[id]) continue;
          const px = baseX + mx * stepX;
          const dx = px - hitPoint.x;
          // Düz küre yerine pürüzlü/üçgenimsi/basamaklı kırılma faktörü (0.68x .. 1.28x)
          let h = Math.imul((cell.ix * 13 + mx) ^ (cell.iz * 19 + mz), 1103515245) + Math.imul(cell.iy * 11 + my, 12345);
          h = ((h ^ (h >>> 13)) >>> 0) / 4294967295;
          const skew = ((mx - my) * dirA + (mz - mx) * dirB);
          const jag = Math.max(0.68, Math.min(1.28, 0.78 + h * 0.44 + skew));
          if (dx * dx + dyz2 <= r2 * jag * jag) {
            cell.grid[id] = 0;
            carved++;
          } else {
            remaining++;
          }
        }
      }
    }

    if (remaining === 0) {
      this._totalExposed = Math.max(0, this._totalExposed - (cell.exposed ? cell.exposed.length / 3 : 0));
      this.cells.delete(key);
      const oi = this.order.indexOf(key);
      if (oi !== -1) this.order.splice(oi, 1);
      this._dirty = true;
      return carved;
    }
    if (isNew || carved > 0) {
      this._rebuildCellExposed(cell);
      this._evictOldestIfNeeded();
      this._dirty = true;
    }
    return carved;
  }

  carveExistingInSphere(hitPoint, carveRadius, allowVault = false, autoFlush = false, skipHardHammer = false) {
    if (!this.cells.size) return 0;
    const pad = carveRadius + VOXEL_SIZE * 0.6;
    let totalCarved = 0;
    for (const cell of Array.from(this.cells.values())) {
      if (cell.isVaultIron && !allowVault) continue;
      if (skipHardHammer && cell.hardHammer) continue;
      if (Math.abs(cell.cx - hitPoint.x) > pad || Math.abs(cell.cy - hitPoint.y) > pad || Math.abs(cell.cz - hitPoint.z) > pad) continue;
      totalCarved += this.subdivideAndCarve({ ix: cell.ix, iy: cell.iy, iz: cell.iz, x: cell.cx, y: cell.cy, z: cell.cz, type: { color: cell.colorHex } }, hitPoint, carveRadius);
    }
    if (autoFlush && totalCarved > 0) this.flush();
    return totalCarved;
  }

  hasHardCellInSphere(hitPoint, radius) {
    if (!this.cells.size) return false;
    const pad = radius + VOXEL_SIZE * 0.5;
    for (const cell of this.cells.values()) {
      if (!cell.hardHammer) continue;
      if (Math.abs(cell.cx - hitPoint.x) <= pad && Math.abs(cell.cy - hitPoint.y) <= pad && Math.abs(cell.cz - hitPoint.z) <= pad) {
        return true;
      }
    }
    return false;
  }

  raycast(origin, dir, maxDist = 45) {
    if (!this.cells.size) return null;
    const half = VOXEL_SIZE * 0.5;
    let bestT = maxDist, bestPt = null, bestCell = null;
    const invX = Math.abs(dir.x) > 1e-6 ? 1 / dir.x : 1e9;
    const invY = Math.abs(dir.y) > 1e-6 ? 1 / dir.y : 1e9;
    const invZ = Math.abs(dir.z) > 1e-6 ? 1 / dir.z : 1e9;

    for (const cell of this.cells.values()) {
      const hx = half * (cell.sx ?? 1);
      const hz = half * (cell.sz ?? 1);
      const stepX = MICRO_SIZE * (cell.sx ?? 1);
      const stepZ = MICRO_SIZE * (cell.sz ?? 1);
      const t1 = (cell.cx - hx - origin.x) * invX, t2 = (cell.cx + hx - origin.x) * invX;
      const t3 = (cell.cy - half - origin.y) * invY, t4 = (cell.cy + half - origin.y) * invY;
      const t5 = (cell.cz - hz - origin.z) * invZ, t6 = (cell.cz + hz - origin.z) * invZ;
      const cmin = Math.max(Math.min(t1, t2), Math.min(t3, t4), Math.min(t5, t6));
      const cmax = Math.min(Math.max(t1, t2), Math.max(t3, t4), Math.max(t5, t6));
      if (cmax < Math.max(0.05, cmin) || cmin > bestT) continue;

      const tStart = Math.max(0.05, cmin);
      const tEnd = Math.min(bestT, cmax);
      for (let t = tStart; t <= tEnd; t += MICRO_SIZE * 0.45) {
        const px = origin.x + dir.x * t, py = origin.y + dir.y * t, pz = origin.z + dir.z * t;
        const mx = Math.floor((px - (cell.cx - hx)) / stepX);
        const my = Math.floor((py - (cell.cy - half)) / MICRO_SIZE);
        const mz = Math.floor((pz - (cell.cz - hz)) / stepZ);
        if (mx < 0 || mx >= MICRO_N || my < 0 || my >= MICRO_N || mz < 0 || mz >= MICRO_N) continue;
        if (cell.grid[this._idx(mx, my, mz)]) {
          bestT = t;
          bestPt = new THREE.Vector3(px, py, pz);
          bestCell = cell;
          break;
        }
      }
    }
    return bestPt ? { point: bestPt, dist: bestT, cell: bestCell } : null;
  }

  paintInSphere(hitPoint, radius, hexColor) {
    if (!this.cells.size) return 0;
    const pad = radius + VOXEL_SIZE * 0.6;
    const r2 = radius * radius;
    let painted = 0;
    for (const cell of this.cells.values()) {
      if (Math.abs(cell.cx - hitPoint.x) > pad || Math.abs(cell.cy - hitPoint.y) > pad || Math.abs(cell.cz - hitPoint.z) > pad) continue;
      const csx = cell.sx ?? 1;
      const csz = cell.sz ?? 1;
      const stepX = MICRO_SIZE * csx;
      const stepZ = MICRO_SIZE * csz;
      const baseX = cell.cx - (VOXEL_SIZE * csx) * 0.5 + stepX * 0.5;
      const baseY = cell.cy - VOXEL_SIZE * 0.5 + MICRO_SIZE * 0.5;
      const baseZ = cell.cz - (VOXEL_SIZE * csz) * 0.5 + stepZ * 0.5;
      const g = cell.grid;
      for (let my = 0; my < MICRO_N; my++) {
        const dy = (baseY + my * MICRO_SIZE) - hitPoint.y;
        const dy2 = dy * dy;
        if (dy2 > r2) continue;
        for (let mz = 0; mz < MICRO_N; mz++) {
          const dz = (baseZ + mz * stepZ) - hitPoint.z;
          const dyz2 = dy2 + dz * dz;
          if (dyz2 > r2) continue;
          for (let mx = 0; mx < MICRO_N; mx++) {
            const id = this._idx(mx, my, mz);
            if (!g[id]) continue;
            const dx = (baseX + mx * stepX) - hitPoint.x;
            if (dx * dx + dyz2 <= r2) {
              if (!cell.paintColors) {
                cell.paintColors = new Uint32Array(TOTAL_PER_CELL);
                cell.paintColors.fill(cell.colorHex);
              }
              cell.paintColors[id] = hexColor;
              painted++;
            }
          }
        }
      }
    }
    if (painted > 0) this._dirty = true;
    return painted;
  }

  flush() {
    if (!this._dirty) return;
    if (!this.cells.size && !this.mesh) { this._dirty = false; return; }
    if (!this.mesh) this._initMesh();
    if (!this.mesh) return;
    this._dirty = false;
    let count = 0;
    const arr = this.mesh.instanceMatrix.array;
    const col = this._col;

    // En yeni hasarlar en yüksek öncelikle çizilir -> oyun boyunca yeni atışlarda mini küpler asla kaybolmaz!
    for (let oi = this.order.length - 1; oi >= 0 && count < MAX_INSTANCES; oi--) {
      const cell = this.cells.get(this.order[oi]);
      if (!cell) continue;
      const exp = cell.exposed;
      const expIdx = cell.exposedIdx;
      const pCols = cell.paintColors;
      if (!exp || !exp.length) continue;
      const csx = cell.sx ?? 1;
      const csz = cell.sz ?? 1;
      if (!pCols) col.setHex(cell.colorHex);
      for (let i = 0, k = 0; i < exp.length && count < MAX_INSTANCES; i += 3, k++) {
        const base = count * 16;
        arr[base] = csx; arr[base + 1] = 0; arr[base + 2] = 0; arr[base + 3] = 0;
        arr[base + 4] = 0; arr[base + 5] = 1; arr[base + 6] = 0; arr[base + 7] = 0;
        arr[base + 8] = 0; arr[base + 9] = 0; arr[base + 10] = csz; arr[base + 11] = 0;
        arr[base + 12] = exp[i];
        arr[base + 13] = exp[i + 1];
        arr[base + 14] = exp[i + 2];
        arr[base + 15] = 1;
        if (pCols) col.setHex(pCols[expIdx[k]]);
        this.mesh.setColorAt(count, col);
        count++;
      }
    }

    this.mesh.count = count;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
