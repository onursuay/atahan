import * as THREE from 'three';

// ─────────────────────────────────────────────────────────────────────────────
// PERFORMANS ÇEKİRDEĞİ: YÜZ AYIKLAMALI + AÇGÖZLÜ (GREEDY) BİRLEŞTİRİLMİŞ VOXEL ÇANKLARI
//
// KÖK NEDEN: Harita büyüdükçe her 0.25 m'lik küp ayrı bir 12 üçgenlik kutu olarak çiziliyordu
// (Büyük Şehir'de 1.8 milyon küp = 21 milyon üçgen). Bir duvarın içindeki küplerin yüzlerinin
// çoğu komşu küplerle kapalıdır ve asla görünmez; yine de GPU hepsini işliyordu (gölge geçişinde 2 kez).
//
// ÇÖZÜM: Her (malzeme × çank) grubu, yalnız GÖRÜNEN yüzleri içeren ve aynı düzlemdeki bitişik
// yüzleri tek dikdörtgende birleştiren tek bir geometriye dönüştürülür. Doku her küpte tekrarlandığı
// için (RepeatWrapping) görünüm birebir aynıdır.
//
// YIKIM BOZULMAZ: Bir gruptaki herhangi bir küp ilk kez gizlendiğinde/kırıldığında (setMatrixAt),
// o grup ve komşu küplerin grupları anında eski sistemle aynı InstancedMesh'e dönüşür.
// Böylece tüm yıkım, çökme, kesme kodları hiç değişmeden çalışmaya devam eder; yalnız hasar
// görmemiş (haritanın %99'u) bölgeler ucuz çizilir.
// ─────────────────────────────────────────────────────────────────────────────

const DIRS = [
  [1, 0, 0], [-1, 0, 0],
  [0, 1, 0], [0, -1, 0],
  [0, 0, 1], [0, 0, -1]
];
const FLIP = [true, false, true, false, false, true];
const NRM = DIRS;
const OFF = 32768; // indeks kaydırma (negatif koordinatlar ve 5× geniş dünya için)

const _zeroScale = new THREE.Matrix4().makeScale(0, 0, 0);

// Komşu yüz görünür mü? (komşu yok/kırık veya şeffaf cam ise görünür)
function exposedFace(vw, v, dx, dy, dz, glassId) {
  const n = vw.voxels.get(`${v.ix + dx},${v.iy + dy},${v.iz + dz}`);
  if (!n || !n.active) return true;
  if (n.type.id === glassId || n.type.isGlass) return !(v.type.id === glassId || v.type.isGlass);
  return false;
}

const FACE_TINT = [
  [1.01, 1.00, 0.98], // +X (sıcak güneş yanı)
  [0.93, 0.95, 0.99], // -X (soğuk gökyüzü yanı)
  [1.03, 1.02, 0.99], // +Y (üst yüzey)
  [0.80, 0.82, 0.86], // -Y (alt gölge)
  [0.98, 0.98, 0.99], // +Z
  [0.92, 0.94, 0.98]  // -Z
];
const _tmpCol = new THREE.Color();

// Yalnız görünen yüzleri içeren, açgözlü birleştirilmiş + tonlamalı BufferGeometry üretir.
// İnceltilmiş 3 katmanlı duvar voksel'leri (v.sx / v.sz / v.ox / v.oz) de eksiksiz ve boşluksuz çizilir.
export function buildGreedyGeometry(list, vw, S, glassId, occChecker = null) {
  const planes = new Map(); // normal voxeller: key -> [u, w, ...]
  const thinPlanes = new Map(); // ince katmanlı voxeller: sig -> { sx, sz, ox, oz, list: [...] }
  const half = S / 2;
  const UV_SCALE = 0.25; // her dikişsiz doku 4x4 küp üzerine yayılır (daha ince detay)

  for (let i = 0; i < list.length; i++) {
    const v = list[i];
    if (!v.active) continue;
    const isThin = (v.sx !== undefined && v.sx !== 1) || (v.sz !== undefined && v.sz !== 1) || !!v.ox || !!v.oz;
    if (isThin) {
      const sx = v.sx ?? 1, sz = v.sz ?? 1, ox = v.ox || 0, oz = v.oz || 0;
      const sig = `${sx}|${sz}|${ox}|${oz}`;
      let grp = thinPlanes.get(sig);
      if (!grp) { grp = { sx, sz, ox, oz, items: [] }; thinPlanes.set(sig, grp); }
      grp.items.push(v);
      continue;
    }
    const vIsGlass = v.type.id === glassId || !!v.type.isGlass;
    for (let d = 0; d < 6; d++) {
      const dir = DIRS[d];
      const vis = occChecker
        ? occChecker(v.ix + dir[0], v.iy + dir[1], v.iz + dir[2], vIsGlass)
        : exposedFace(vw, v, dir[0], dir[1], dir[2], glassId);
      if (!vis) continue;
      let plane, u, w;
      if (d < 2) { plane = v.ix; u = v.iz; w = v.iy; }
      else if (d < 4) { plane = v.iy; u = v.ix; w = v.iz; }
      else { plane = v.iz; u = v.ix; w = v.iy; }
      const k = d * 1000000 + (plane + OFF);
      let arr = planes.get(k);
      if (!arr) { arr = []; planes.set(k, arr); }
      arr.push(u, w);
    }
  }

  // Dörtgen sayısını önceden bilmediğimiz için dinamik diziler
  const pos = [], nrm = [], uv = [], col = [];
  let quads = 0;

  for (const [k, arr] of planes) {
    const d = Math.floor(k / 1000000);
    const plane = (k % 1000000) - OFF;
    let minU = Infinity, maxU = -Infinity, minW = Infinity, maxW = -Infinity;
    for (let i = 0; i < arr.length; i += 2) {
      const u = arr[i], w = arr[i + 1];
      if (u < minU) minU = u; if (u > maxU) maxU = u;
      if (w < minW) minW = w; if (w > maxW) maxW = w;
    }
    const W = maxU - minU + 1, H = maxW - minW + 1;
    const mask = new Uint8Array(W * H);
    for (let i = 0; i < arr.length; i += 2) mask[(arr[i + 1] - minW) * W + (arr[i] - minU)] = 1;

    const n = NRM[d];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (!mask[y * W + x]) continue;
        let wd = 1;
        while (x + wd < W && mask[y * W + x + wd]) wd++;
        let ht = 1;
        outer: while (y + ht < H) {
          const row = (y + ht) * W;
          for (let t = 0; t < wd; t++) if (!mask[row + x + t]) break outer;
          ht++;
        }
        for (let yy = 0; yy < ht; yy++) {
          const row = (y + yy) * W;
          for (let t = 0; t < wd; t++) mask[row + x + t] = 0;
        }

        const u0 = minU + x, w0 = minW + y;
        // Köşe noktası O, eksen A (u yönü), eksen B (w yönü)
        let ox, oy, oz, ax = 0, ay = 0, az = 0, bx = 0, by = 0, bz = 0;
        if (d < 2) {
          ox = plane * S + (d === 0 ? half : -half);
          oz = u0 * S - half; oy = w0 * S;
          az = wd * S; by = ht * S;
        } else if (d < 4) {
          oy = plane * S + (d === 2 ? S : 0);
          ox = u0 * S - half; oz = w0 * S - half;
          ax = wd * S; bz = ht * S;
        } else {
          oz = plane * S + (d === 4 ? half : -half);
          ox = u0 * S - half; oy = w0 * S;
          ax = wd * S; by = ht * S;
        }
        const c0 = [ox, oy, oz];
        const c1 = [ox + ax, oy + ay, oz + az];
        const c2 = [ox + ax + bx, oy + ay + by, oz + az + bz];
        const c3 = [ox + bx, oy + by, oz + bz];
        // 4 köşe: O, O+A, O+A+B, O+B
        pos.push(
          c0[0], c0[1], c0[2],
          c1[0], c1[1], c1[2],
          c2[0], c2[1], c2[2],
          c3[0], c3[1], c3[2]
        );
        for (let c = 0; c < 4; c++) nrm.push(n[0], n[1], n[2]);
        uv.push(
          u0 * UV_SCALE, w0 * UV_SCALE,
          (u0 + wd) * UV_SCALE, w0 * UV_SCALE,
          (u0 + wd) * UV_SCALE, (w0 + ht) * UV_SCALE,
          u0 * UV_SCALE, (w0 + ht) * UV_SCALE
        );
        const ft = FACE_TINT[d];
        const isGlassMat = !!(list[0]?.type?.id === glassId || list[0]?.type?.isGlass);
        for (const pt of [c0, c1, c2, c3]) {
          if (isGlassMat) {
            col.push(1.0, 1.0, 1.0);
            continue;
          }
          const gAO = pt[1] < 1.6 ? (0.87 + 0.13 * Math.max(0, (pt[1] - 0.5) / 1.1)) : 1.0;
          const tone = 1.0 + 0.012 * Math.sin(pt[0] * 0.19 + pt[2] * 0.17) * Math.cos(pt[1] * 0.23 + pt[0] * 0.11);
          col.push(
            Math.min(1.08, ft[0] * gAO * tone),
            Math.min(1.08, ft[1] * gAO * tone),
            Math.min(1.08, ft[2] * gAO * tone)
          );
        }
        quads++;
      }
    }
  }

  // İnceltilmiş 3 katmanlı duvarların birleştirilmiş yüzlerini ekle (yarım kalınlık, tam yükseklik, sıfır boşluk)
  const isGlassMatThin = !!(list[0]?.type?.id === glassId || list[0]?.type?.isGlass);
  const sameThin = (a, b) => a && b && a.active && (a.sx ?? 1) === (b.sx ?? 1) && (a.sz ?? 1) === (b.sz ?? 1) && (a.ox || 0) === (b.ox || 0) && (a.oz || 0) === (b.oz || 0);
  for (const grp of thinPlanes.values()) {
    const { sx, sz, ox, oz, items } = grp;
    const hX = half * sx, hZ = half * sz;
    const tp = new Map();
    for (let i = 0; i < items.length; i++) {
      const v = items[i];
      for (let d = 0; d < 6; d++) {
        const dir = DIRS[d];
        const nb = vw.voxels.get(`${v.ix + dir[0]},${v.iy + dir[1]},${v.iz + dir[2]}`);
        let vis = true;
        if (nb && nb.active) {
          const nbIsGlass = nb.type.id === glassId || !!nb.type.isGlass;
          if (!nbIsGlass || isGlassMatThin) {
            if (d === 2 || d === 3) {
              if (sameThin(v, nb)) vis = false;
            } else if (d < 2) {
              if (sameThin(v, nb)) vis = false;
              else if (sx < 1 && sz === 1 && !nbIsGlass) {
                const nbOx = nb.ox || 0, nbHx = half * (nb.sx ?? 1);
                const myEdge = v.ix * S + ox + (d === 0 ? hX : -hX);
                const nbEdge = nb.ix * S + nbOx + (d === 0 ? -nbHx : nbHx);
                if (Math.abs(myEdge - nbEdge) < 0.015 && (nb.sz ?? 1) >= sz) vis = false;
              }
            } else {
              if (sameThin(v, nb)) vis = false;
              else if (sz < 1 && sx === 1 && !nbIsGlass) {
                const nbOz = nb.oz || 0, nbHz = half * (nb.sz ?? 1);
                const myEdge = v.iz * S + oz + (d === 4 ? hZ : -hZ);
                const nbEdge = nb.iz * S + nbOz + (d === 4 ? -nbHz : nbHz);
                if (Math.abs(myEdge - nbEdge) < 0.015 && (nb.sx ?? 1) >= sx) vis = false;
              }
            }
          }
        }
        if (!vis) continue;
        let plane, u, w;
        if (d < 2) { plane = v.ix; u = v.iz; w = v.iy; }
        else if (d < 4) { plane = v.iy; u = v.ix; w = v.iz; }
        else { plane = v.iz; u = v.ix; w = v.iy; }
        const k = d * 1000000 + (plane + OFF);
        let arr = tp.get(k);
        if (!arr) { arr = []; tp.set(k, arr); }
        arr.push(u, w);
      }
    }
    for (const [k, arr] of tp) {
      const d = Math.floor(k / 1000000);
      const plane = (k % 1000000) - OFF;
      let minU = Infinity, maxU = -Infinity, minW = Infinity, maxW = -Infinity;
      for (let i = 0; i < arr.length; i += 2) {
        const u = arr[i], w = arr[i + 1];
        if (u < minU) minU = u; if (u > maxU) maxU = u;
        if (w < minW) minW = w; if (w > maxW) maxW = w;
      }
      const W = maxU - minU + 1, H = maxW - minW + 1;
      const mask = new Uint8Array(W * H);
      for (let i = 0; i < arr.length; i += 2) mask[(arr[i + 1] - minW) * W + (arr[i] - minU)] = 1;
      const n = NRM[d];
      const ft = FACE_TINT[d];
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          if (!mask[y * W + x]) continue;
          let wd = 1;
          while (x + wd < W && mask[y * W + x + wd]) wd++;
          let ht = 1;
          outerT: while (y + ht < H) {
            const row = (y + ht) * W;
            for (let t = 0; t < wd; t++) if (!mask[row + x + t]) break outerT;
            ht++;
          }
          for (let yy = 0; yy < ht; yy++) {
            const row = (y + yy) * W;
            for (let t = 0; t < wd; t++) mask[row + x + t] = 0;
          }
          const u0 = minU + x, w0 = minW + y;
          let cx, cy, cz, ax = 0, ay = 0, az = 0, bx = 0, by = 0, bz = 0;
          if (d < 2) {
            cx = plane * S + ox + (d === 0 ? hX : -hX);
            cz = u0 * S + oz - hZ; cy = w0 * S;
            az = (wd - 1) * S + 2 * hZ; by = ht * S;
          } else if (d < 4) {
            cy = plane * S + (d === 2 ? S : 0);
            cx = u0 * S + ox - hX; cz = w0 * S + oz - hZ;
            ax = (wd - 1) * S + 2 * hX; bz = (ht - 1) * S + 2 * hZ;
          } else {
            cz = plane * S + oz + (d === 4 ? hZ : -hZ);
            cx = u0 * S + ox - hX; cy = w0 * S;
            ax = (wd - 1) * S + 2 * hX; by = ht * S;
          }
          const c0 = [cx, cy, cz];
          const c1 = [cx + ax, cy + ay, cz + az];
          const c2 = [cx + ax + bx, cy + ay + by, cz + az + bz];
          const c3 = [cx + bx, cy + by, cz + bz];
          pos.push(
            c0[0], c0[1], c0[2],
            c1[0], c1[1], c1[2],
            c2[0], c2[1], c2[2],
            c3[0], c3[1], c3[2]
          );
          for (let c = 0; c < 4; c++) nrm.push(n[0], n[1], n[2]);
          uv.push(
            u0 * UV_SCALE, w0 * UV_SCALE,
            (u0 + wd) * UV_SCALE, w0 * UV_SCALE,
            (u0 + wd) * UV_SCALE, (w0 + ht) * UV_SCALE,
            u0 * UV_SCALE, (w0 + ht) * UV_SCALE
          );
          for (const pt of [c0, c1, c2, c3]) {
            if (isGlassMatThin) { col.push(1.0, 1.0, 1.0); continue; }
            const gAO = pt[1] < 1.6 ? (0.87 + 0.13 * Math.max(0, (pt[1] - 0.5) / 1.1)) : 1.0;
            const tone = 1.0 + 0.012 * Math.sin(pt[0] * 0.19 + pt[2] * 0.17) * Math.cos(pt[1] * 0.23 + pt[0] * 0.11);
            col.push(
              Math.min(1.08, ft[0] * gAO * tone),
              Math.min(1.08, ft[1] * gAO * tone),
              Math.min(1.08, ft[2] * gAO * tone)
            );
          }
          quads++;
        }
      }
    }
  }

  if (quads === 0) return null;
  const vCount = quads * 4;
  const index = vCount > 65535 ? new Uint32Array(quads * 6) : new Uint16Array(quads * 6);
  for (let q = 0; q < quads; q++) {
    const b = q * 4, o = q * 6;
    // FLIP gereksinimi yöne bağlı; yön bilgisini normalden çıkar
    const nx = nrm[b * 3], ny = nrm[b * 3 + 1], nz = nrm[b * 3 + 2];
    const flip = nx > 0 || ny > 0 || nz < 0;
    if (flip) { index[o] = b; index[o + 1] = b + 2; index[o + 2] = b + 1; index[o + 3] = b; index[o + 4] = b + 3; index[o + 5] = b + 2; }
    else { index[o] = b; index[o + 1] = b + 1; index[o + 2] = b + 2; index[o + 3] = b; index[o + 4] = b + 2; index[o + 5] = b + 3; }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  geo.userData.quads = quads;
  return geo;
}

// Bir (malzeme × çank) grubunu temsil eder. Başlangıçta ucuz birleştirilmiş geometri çizer;
// ilk hasarda eski sistemin InstancedMesh'ine dönüşür. Eski InstancedMesh API'sini (setMatrixAt,
// getMatrixAt, instanceMatrix, count) taklit eder, böylece yıkım kodu değişmeden çalışır.
export class ChunkGroup extends THREE.Group {
  constructor(vw, list, material, cubeGeo, geo, userData) {
    super();
    this.vw = vw;
    this.list = list;
    this.material = material;
    this.cubeGeo = cubeGeo;
    this.isChunkGroup = true;
    this.userData = userData;
    this.instanced = null;
    this.merged = null;
    this._sharedMergedGeo = geo || null;
    this.matrixAutoUpdate = false;
    this._cast = false;
    this._recv = true;
    if (geo) {
      this.merged = new THREE.Mesh(geo, material);
      this.merged.matrixAutoUpdate = false;
      this.merged.castShadow = this._cast;
      this.merged.receiveShadow = this._recv;
      this.add(this.merged);
    }
  }

  get castShadow() { return this._cast; }
  set castShadow(v) {
    this._cast = v;
    if (this.merged) this.merged.castShadow = v;
    if (this.instanced) this.instanced.castShadow = v;
  }
  get receiveShadow() { return this._recv; }
  set receiveShadow(v) {
    this._recv = v;
    if (this.merged) this.merged.receiveShadow = v;
    if (this.instanced) this.instanced.receiveShadow = v;
  }

  get count() { return this.list.length; }

  // Eski sistemle birebir aynı InstancedMesh'e dönüş (yalnız ilk hasarda, grup başına bir kez)
  ensureInstanced() {
    if (this.instanced) return this.instanced;
    const list = this.list;
    const mesh = new THREE.InstancedMesh(this.cubeGeo, this.material, Math.max(1, list.length));
    mesh.matrixAutoUpdate = false;
    mesh.castShadow = this._cast;
    mesh.receiveShadow = this._recv;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const arr = mesh.instanceMatrix.array;
    for (let i = 0; i < list.length; i++) {
      const v = list[i];
      const o = i * 16;
      // Grubun kendi örneği hâlâ bu gruba aitse ve aktifse çiz; değilse (çöken parçaya taşınmış/kırılmış) gizle
      if (v.active && v.mesh === this) {
        arr[o] = v.sx || 1; arr[o + 1] = 0; arr[o + 2] = 0; arr[o + 3] = 0;
        arr[o + 4] = 0; arr[o + 5] = 1; arr[o + 6] = 0; arr[o + 7] = 0;
        arr[o + 8] = 0; arr[o + 9] = 0; arr[o + 10] = v.sz || 1; arr[o + 11] = 0;
        arr[o + 12] = v.x; arr[o + 13] = v.y; arr[o + 14] = v.z; arr[o + 15] = 1;
      } else {
        _zeroScale.toArray(arr, o);
      }
      const n = Math.sin(v.ix * 12.9898 + v.iy * 78.233 + v.iz * 37.719) * 43758.5453;
      const frac = n - Math.floor(n);
      const t = 0.98 + frac * 0.04;
      _tmpCol.setRGB(t, t, t);
      mesh.setColorAt(i, _tmpCol);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    this.instanced = mesh;
    this.add(mesh);
    if (this.merged) {
      this.remove(this.merged);
      if (!this.vw || !this.vw.cityTiler) {
        this.merged.geometry.dispose();
        this._sharedMergedGeo = null;
      }
      this.merged = null;
    }
    return mesh;
  }

  // Bir küp değiştiğinde (gizlendi/kırıldı): kendi grubunu ve komşu küplerin gruplarını eski sisteme çevir
  _wakeNeighbors(v) {
    if (!v) return;
    const vw = this.vw;
    for (let d = 0; d < 6; d++) {
      const dir = DIRS[d];
      const n = vw.voxels.get(`${v.ix + dir[0]},${v.iy + dir[1]},${v.iz + dir[2]}`);
      if (n && n.mesh && n.mesh.isChunkGroup && n.mesh !== this && !n.mesh.instanced) n.mesh.ensureInstanced();
    }
  }

  setMatrixAt(i, m) {
    const mesh = this.ensureInstanced();
    this._wakeNeighbors(this.list[i]);
    mesh.setMatrixAt(i, m);
  }

  getMatrixAt(i, m) {
    if (this.instanced) return this.instanced.getMatrixAt(i, m);
    const v = this.list[i];
    return m.makeTranslation(v.x, v.y, v.z);
  }

  get instanceMatrix() {
    return this.ensureInstanced().instanceMatrix;
  }

  dispose() {
    if (this.merged) { this.merged.geometry.dispose(); this.merged = null; }
    if (this._sharedMergedGeo) { this._sharedMergedGeo.dispose(); this._sharedMergedGeo = null; }
    if (this.instanced) { this.instanced.dispose(); this.instanced = null; }
  }
}
