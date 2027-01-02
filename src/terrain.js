import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { VOXEL_SIZE, IS_MOBILE } from './config.js';

// ─────────────────────────────────────────────────────────────────────────────
// ZEMİN = İKİ AYRI KATMAN
//  • ÜST KATMAN (GROUND_Y - 0.5 .. GROUND_Y): yol/kumsal/iskele kaplaması. Patlama ve çekiçle
//    kırılır; kırılan hücre doku yüzeyinden silinir, parçaları dağılır, çukur oluşur.
//  • ALT KATMAN / TABAN KAYASI (BEDROCK_Y üstü): hiçbir şeyle kırılamaz, delinemez, yok edilemez.
//    Üst katman kırılınca yükselip boşluğu kapatmaz; çukurun tabanı olarak kalır, oyuncu üstünde yürür.
// Her ikisi de voxel nesnesi değil: 0.25 m'lik hücre maskeleridir (yüz binlerce küp yerine).
// ─────────────────────────────────────────────────────────────────────────────
export const GROUND_Y = 0.5;               // üst katmanın üst yüzü
export const TOP_LAYER_THICKNESS = 0.5;
export const BEDROCK_Y = GROUND_Y - TOP_LAYER_THICKNESS; // alt katmanın üst yüzü (çukur tabanı)

const DEPTH_BELOW = -3.8; // kıyıda görünen yan yüzeylerin alt sınırı

export class Terrain {
  constructor(scene, physicsWorld) {
    this.scene = scene;
    this.physicsWorld = physicsWorld;
    this.cell = VOXEL_SIZE;
    this.pxPerM = 1 / VOXEL_SIZE;
    this.rects = [];      // { x0, z0, x1, z1, mat }
    this.objects = [];
    this.bodies = [];
    this.land = null;     // 1: bu hücrenin altında taban kayası var
    this.top = null;      // 1: üst katman sağlam, 0: kırık (çukur)
    this.matIdx = null;   // üst katman malzemesi (matList indeksi)
    this.rim = null;      // 1: çukur kenarındaki sağlam hücre voxel olarak da çizildi
    this.matList = [];
    this.bounds = null;
    this.hq = null;       // hücre başına tepe yüksekliği (0.25 m'lik adımlar)
    this.heightFn = null; // (x, z) -> metre: yalnız çim (isGrass) hücrelere uygulanır
    // Pürüzsüz rampa (üst geçit yokuşu): yükseklik yalnız x'e bağlı sürekli bir profildir, basamaklı değil.
    this.rampProfile = null; // (x, z) -> metre (zemin üstü yükseklik kayması); yalnız x'e bağlı (üst geçit) ya da yol boyunca (tepe yolu) olabilir
    this.rampArea = null;    // (x, z) -> bool: bu asfalt hücre rampanın parçası mı
    this.rampMask = null;    // hücre başına 1: rampa hücresi
    this.dirty = false;   // doku güncellenmeli
    this.painters = [];   // hücre boyayıcılar: dikdörtgenlerden sonra çalışır (kıvrımlı otoyol, kumsal gibi dikdörtgen olmayan şekiller)
    this.season = 'summer';
    this._cellNoise = null;
    this._topMesh = null;
    this._bedrockMesh = null;
    this._sidesMesh = null;
    this.tiler = null;
  }

  // Dikdörtgen olmayan şekiller için: fn(api) build sırasında çağrılır. api.set(x, z, mat, mark?) hücreyi boyar; api.landAt(x, z), api.matAt(x, z) okur.
  // mark: 1 kaldırım kenarı çizgisi, 2 sarı orta şerit, 3 beyaz şerit. Dikdörtgenler gibi kırılabilir kaplamadır; yalnız taban kayası dikdörtgen fiziği paylaşılır.
  addPainter(fn) { this.painters.push(fn); }

  // Metre cinsinden dikdörtgen bölge ekle (sonra eklenen öncekinin üstüne boyanır)
  addRect(x0, z0, x1, z1, mat) {
    this.rects.push({
      x0: Math.min(x0, x1), x1: Math.max(x0, x1),
      z0: Math.min(z0, z1), z1: Math.max(z0, z1),
      mat
    });
  }

  clear() {
    this.objects.forEach(o => {
      this.scene.remove(o);
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (o.material.map) o.material.map.dispose();
        o.material.dispose();
      }
    });
    this.bodies.forEach(b => this.physicsWorld.removeBody(b));
    this.objects = [];
    this.bodies = [];
    this.rects = [];
    this.painters = [];
    this.land = this.top = this.matIdx = this.rim = this.hq = this.rampMask = null;
    this.bounds = null;
    this.matList = [];
    this.canvas = null;
    this.tex = null;
    this._cellNoise = null;
    this._topMesh = null;
    this._bedrockMesh = null;
    this._sidesMesh = null;
    this.tiler = null;
  }

  _toLocal(x, z) {
    return this.tiler ? this.tiler.worldToLocal(x, z) : { x, z };
  }

  // ── Hücre sorguları ──
  cellIndex(x, z) {
    const b = this.bounds;
    if (!b) return -1;
    const loc = this._toLocal(x, z);
    if (!loc) return -1;
    const CELL = this.cell;
    const c = Math.floor((loc.x - b.minX) / CELL);
    const r = Math.floor((loc.z - b.minZ) / CELL);
    if (c < 0 || r < 0 || c >= b.cols || r >= b.rows) return -1;
    return r * b.cols + c;
  }

  cellCenter(idx) {
    const b = this.bounds;
    const CELL = this.cell;
    const c = idx % b.cols, r = Math.floor(idx / b.cols);
    return { x: b.minX + (c + 0.5) * CELL, z: b.minZ + (r + 0.5) * CELL };
  }

  isLand(x, z) {
    if (this.tiler && this.tiler.isConnectorLand && this.tiler.isConnectorLand(x, z)) return true;
    const i = this.cellIndex(x, z);
    return i >= 0 && this.land[i] === 1;
  }
  topIntactAt(x, z) { const i = this.cellIndex(x, z); return i >= 0 && this.top[i] === 1; }

  // ── Tepeler: hücre başına yükseklik kayması ──
  // Rampa hücrelerinde yükseklik sürekli profilden gelir (hücre ortasında); diğerlerinde hücre adımı.
  _h(i) {
    if (!this.hq) return 0;
    if (this.rampMask && this.rampMask[i] === 1) { const c = this.cellCenter(i); return this.rampProfile(c.x, c.z); }
    return this.hq[i] * this.cell;
  }
  // Nokta sorgusu: rampada tam x'e göre (hücre içinde de pürüzsüz)
  _hAt(i, x, z) {
    if (this.rampMask && this.rampMask[i] === 1) return this.rampProfile(x, z);
    return this._h(i);
  }
  isRamp(x, z) { const i = this.cellIndex(x, z); return i >= 0 && !!this.rampMask && this.rampMask[i] === 1; }
  topYAt(x, z) {
    const loc = this._toLocal(x, z);
    if (!loc) return GROUND_Y;
    const b = this.bounds;
    if (!b) return GROUND_Y;
    const CELL = this.cell;
    const c = Math.floor((loc.x - b.minX) / CELL), r = Math.floor((loc.z - b.minZ) / CELL);
    const i = (c < 0 || r < 0 || c >= b.cols || r >= b.rows) ? -1 : r * b.cols + c;
    return i < 0 ? GROUND_Y : GROUND_Y + this._hAt(i, loc.x, loc.z);
  }
  bedYAt(x, z) {
    const loc = this._toLocal(x, z);
    if (!loc) return BEDROCK_Y;
    const b = this.bounds;
    if (!b) return BEDROCK_Y;
    const CELL = this.cell;
    const c = Math.floor((loc.x - b.minX) / CELL), r = Math.floor((loc.z - b.minZ) / CELL);
    const i = (c < 0 || r < 0 || c >= b.cols || r >= b.rows) ? -1 : r * b.cols + c;
    return i < 0 ? BEDROCK_Y : BEDROCK_Y + this._hAt(i, loc.x, loc.z);
  }
  topYIdx(i) { return GROUND_Y + this._h(i); }
  bedYIdx(i) { return BEDROCK_Y + this._h(i); }

  // Kutu (x ± halfW, z ± halfW, ayak yüksekliği feet) zemin katmanlarına giriyor mu?
  // Alt katman (taban kayası) her kara hücresinde katıdır; üst katman yalnız sağlam hücrelerde.
  solidAt(x, feet, z, halfW) {
    if (!this.land) return false;
    const loc = this._toLocal(x, z);
    if (!loc) return false;
    const lx = loc.x, lz = loc.z;
    const CELL = this.cell;
    // Not: Eski metro tüneli için zeminde açılan görünmez boşluk kaldırıldı (metro sistemi oyundan çıkarılmıştı).
    // O boşluk yüzünden şehirde ev/başlangıç noktasının altındaki zemin "delikti" ve oyuncu yerin altına düşebiliyordu.
    const b = this.bounds;
    const c0 = Math.floor((lx - halfW - b.minX) / CELL);
    const c1 = Math.floor((lx + halfW - 1e-4 - b.minX) / CELL);
    const r0 = Math.floor((lz - halfW - b.minZ) / CELL);
    const r1 = Math.floor((lz + halfW - 1e-4 - b.minZ) / CELL);
    for (let r = r0; r <= r1; r++) {
      if (r < 0 || r >= b.rows) continue;
      for (let c = c0; c <= c1; c++) {
        if (c < 0 || c >= b.cols) continue;
        const i = r * b.cols + c;
        if (this.land[i] !== 1) continue;
        let h;
        if (this.rampMask && this.rampMask[i] === 1) {
          // Rampa: yükseklik hücre içinde sürekli; kutu merkezine en yakın hücre noktasındaki profil (basamak yok, pürüzsüz yürünür)
          const cx0 = b.minX + c * CELL, cz0 = b.minZ + r * CELL;
          h = this.rampProfile(Math.max(cx0, Math.min(cx0 + CELL, lx)), Math.max(cz0, Math.min(cz0 + CELL, lz)));
        } else h = this._h(i);
        if (feet < BEDROCK_Y + h - 1e-4) return true;
        if (this.top[i] === 1 && feet < GROUND_Y + h - 1e-4) return true;
      }
    }
    return false;
  }

  // Yürünebilir yüzey yüksekliği: sağlam üst katman -> GROUND_Y, çukur -> BEDROCK_Y, kara yoksa -Infinity
  heightAt(x, z) {
    const loc = this._toLocal(x, z);
    if (!loc) return -Infinity;
    const b = this.bounds;
    if (!b) return -Infinity;
    const CELL = this.cell;
    const c = Math.floor((loc.x - b.minX) / CELL), r = Math.floor((loc.z - b.minZ) / CELL);
    if (c < 0 || r < 0 || c >= b.cols || r >= b.rows) return -Infinity;
    const i = r * b.cols + c;
    if (this.land[i] !== 1) return -Infinity;
    const h = this._hAt(i, loc.x, loc.z);
    return this.top[i] === 1 ? GROUND_Y + h : BEDROCK_Y + h;
  }

  _overlaps(mask, x, z, halfW) {
    if (!mask) return false;
    const loc = this._toLocal(x, z);
    if (!loc) return false;
    const lx = loc.x, lz = loc.z;
    const b = this.bounds;
    const CELL = this.cell;
    const c0 = Math.floor((lx - halfW - b.minX) / CELL);
    const c1 = Math.floor((lx + halfW - 1e-4 - b.minX) / CELL);
    const r0 = Math.floor((lz - halfW - b.minZ) / CELL);
    const r1 = Math.floor((lz + halfW - 1e-4 - b.minZ) / CELL);
    for (let r = r0; r <= r1; r++) {
      if (r < 0 || r >= b.rows) continue;
      for (let c = c0; c <= c1; c++) {
        if (c < 0 || c >= b.cols) continue;
        if (mask[r * b.cols + c] === 1) return true;
      }
    }
    return false;
  }

  // Taban kayası kutunun altında mı (kırılamaz alt katman)
  overlapsLand(x, z, halfW) {
    if (this.tiler && this.tiler.overlapsConnectorLand && this.tiler.overlapsConnectorLand(x, z, halfW)) return true;
    return this._overlaps(this.land, x, z, halfW);
  }
  // Sağlam üst katman kutunun altında mı
  overlapsTop(x, z, halfW) {
    if (this.tiler && this.tiler.overlapsConnectorLand && this.tiler.overlapsConnectorLand(x, z, halfW)) return true;
    return this._overlaps(this.top, x, z, halfW);
  }

  // Yarıçap içindeki sağlam üst katman hücrelerini kırar. Taban kayasına dokunmaz.
  // Kırılan hücrelerin listesini döndürür: { idx, x, z, mat }
  breakInSphere(center, radius, jagged = 0.25) {
    if (!this.top) return [];
    if (this.tiler) {
      const loc = this.tiler.worldToTile(center.x, center.z);
      if (!loc || !loc.tile.isCore) return [];
    }
    const b = this.bounds;
    const CELL = this.cell;
    const rXZ = radius;
    const c0 = Math.max(0, Math.floor((center.x - rXZ - b.minX) / CELL));
    const c1 = Math.min(b.cols - 1, Math.floor((center.x + rXZ - b.minX) / CELL));
    const r0 = Math.max(0, Math.floor((center.z - rXZ - b.minZ) / CELL));
    const r1 = Math.min(b.rows - 1, Math.floor((center.z + rXZ - b.minZ) / CELL));

    const broken = [];
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const idx = r * b.cols + c;
        if (this.top[idx] !== 1) continue;
        const x = b.minX + (c + 0.5) * CELL, z = b.minZ + (r + 0.5) * CELL;
        // Üst katmanın bu hücredeki dikey aralığına en yakın nokta
        const yc = Math.min(this.topYIdx(idx), Math.max(this.bedYIdx(idx), center.y));
        const dy = center.y - yc;
        const rr = Math.sqrt(Math.max(0, radius * radius - dy * dy));
        if (rr <= 0) continue;
        // Kenarlar düzensiz: kırık, pürüzlü bir çukur
        const limit = rr * (1 - jagged + Math.random() * jagged * 1.4);
        if (Math.hypot(x - center.x, z - center.z) <= limit) {
          broken.push({ idx, x, z, mat: this.matList[this.matIdx[idx]] });
        }
      }
    }
    broken.forEach(h => this._breakCell(h.idx));
    return broken;
  }

  // Tek hücreyi kır (voxel kenar küpü yok edildiğinde de çağrılır)
  breakCell(idx) {
    if (!this.top || this.top[idx] !== 1) return false;
    this._breakCell(idx);
    return true;
  }

  _breakCell(idx) {
    const CELL = this.cell, PX_PER_M = this.pxPerM;
    this.top[idx] = 0;
    if (this._bedrockMesh && !this._bedrockMesh.visible) this._bedrockMesh.visible = true;
    // Dokudan sil: altından taban kayası görünür
    const b = this.bounds;
    const c = idx % b.cols, r = Math.floor(idx / b.cols);
    if (this.g) {
      const px = c * CELL * PX_PER_M, pz = r * CELL * PX_PER_M;
      this.g.clearRect(px, pz, CELL * PX_PER_M, CELL * PX_PER_M);
    }
    this.dirty = true;
  }

  // Bir sonraki karede dokuyu GPU'ya gönder
  flush() {
    if (this.dirty && this.tex) {
      this.tex.needsUpdate = true;
      this.dirty = false;
    }
  }

  build() {
    if (this.rects.length === 0) return;

    // Sınırlar: hücre sınırları voxel ızgarasına oturur (voxel kenarları 0.125 + k*0.25 konumundadır)
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    this.rects.forEach(r => {
      minX = Math.min(minX, r.x0); maxX = Math.max(maxX, r.x1);
      minZ = Math.min(minZ, r.z0); maxZ = Math.max(maxZ, r.z1);
    });
    minX = Math.floor(minX) - 1 - VOXEL_SIZE / 2; minZ = Math.floor(minZ) - 1 - VOXEL_SIZE / 2;
    maxX = Math.ceil(maxX) + 1;          maxZ = Math.ceil(maxZ) + 1;
    const rawCols = Math.ceil((maxX - minX) / VOXEL_SIZE);
    const rawRows = Math.ceil((maxZ - minZ) / VOXEL_SIZE);
    if (IS_MOBILE || rawCols * rawRows > 10500000 || rawCols > 4096 || rawRows > 4096) {
      this.cell = 1.0;
      this.pxPerM = 1.0;
    } else {
      this.cell = VOXEL_SIZE;
      this.pxPerM = 1 / VOXEL_SIZE;
    }
    const CELL = this.cell, PX_PER_M = this.pxPerM;
    const cols = Math.ceil((maxX - minX) / CELL);
    const rows = Math.ceil((maxZ - minZ) / CELL);
    this.bounds = { minX, minZ, maxX: minX + cols * CELL, maxZ: minZ + rows * CELL, cols, rows, cell: CELL };

    this.land = new Uint8Array(cols * rows);
    this.top = new Uint8Array(cols * rows);
    this.rim = new Uint8Array(cols * rows);
    this.matIdx = new Uint8Array(cols * rows);
    this.matList = [];
    const matId = (m) => {
      let i = this.matList.indexOf(m);
      if (i < 0) { this.matList.push(m); i = this.matList.length - 1; }
      return i;
    };

    const cellRange = (r) => ({
      c0: Math.round((r.x0 - minX) / CELL), c1: Math.round((r.x1 - minX) / CELL),
      r0: Math.round((r.z0 - minZ) / CELL), r1: Math.round((r.z1 - minZ) / CELL)
    });

    this.mark = new Uint8Array(cols * rows);          // 1: kaldırım kenarı çizgisi, 2: sarı kesik orta şerit, 3: beyaz şerit
    this.rects.forEach(r => {
      const { c0, c1, r0, r1 } = cellRange(r);
      const mi = matId(r.mat);
      for (let rz = r0; rz < r1; rz++) {
        for (let cx = c0; cx < c1; cx++) {
          const i = rz * cols + cx;
          this.land[i] = 1; this.top[i] = 1; this.matIdx[i] = mi; this.mark[i] = 0;
        }
      }
      // Asfalt yollar: kaldırım kenarı + kesik orta şerit (sonradan üstüne boyanan başka bir dikdörtgen bunları siler)
      if (r.mat.name.startsWith('Asfalt')) {
        const w = r.x1 - r.x0, d = r.z1 - r.z0;
        const alongX = w >= d, long = alongX ? w : d, short = alongX ? d : w;
        if (short >= 3 && long >= 12) {
          const dash = Math.round(1.5 / CELL);
          if (alongX) {
            for (let cx = c0; cx < c1; cx++) { this.mark[r0 * cols + cx] = 1; this.mark[(r1 - 1) * cols + cx] = 1; }
            const rz = Math.floor((r0 + r1 - 1) / 2);
            for (let cx = c0 + dash; cx < c1 - dash; cx += dash * 2) for (let k = 0; k < dash && cx + k < c1; k++) this.mark[rz * cols + cx + k] = 2;
          } else {
            for (let rz = r0; rz < r1; rz++) { this.mark[rz * cols + c0] = 1; this.mark[rz * cols + c1 - 1] = 1; }
            const cx = Math.floor((c0 + c1 - 1) / 2);
            for (let rz = r0 + dash; rz < r1 - dash; rz += dash * 2) for (let k = 0; k < dash && rz + k < r1; k++) this.mark[(rz + k) * cols + cx] = 2;
          }
        }
      }
    });
    // Boyayıcılar (kıvrımlı yol, kumsal...): hücre hücre
    const api = {
      minX, minZ, cols, rows, cell: CELL,
      idx: (x, z) => { const c = Math.floor((x - minX) / CELL), r = Math.floor((z - minZ) / CELL); return c < 0 || r < 0 || c >= cols || r >= rows ? -1 : r * cols + c; },
      set: (x, z, mat, mark = 0) => { const i = api.idx(x, z); if (i < 0) return; this.land[i] = 1; this.top[i] = 1; this.matIdx[i] = matId(mat); this.mark[i] = mark; },
      setIdx: (i, mat, mark = 0) => { this.land[i] = 1; this.top[i] = 1; this.matIdx[i] = matId(mat); this.mark[i] = mark; },
      clearIdx: (i) => { this.land[i] = 0; this.top[i] = 0; this.mark[i] = 0; },
      mark: (x, z, m) => { const i = api.idx(x, z); if (i >= 0) this.mark[i] = m; },
      landAt: (x, z) => { const i = api.idx(x, z); return i >= 0 && this.land[i] === 1; },
      matAt: (x, z) => { const i = api.idx(x, z); return i >= 0 && this.land[i] === 1 ? this.matList[this.matIdx[i]] : null; },
      matAtIdx: (i) => this.land[i] === 1 ? this.matList[this.matIdx[i]] : null
    };
    this.painters.forEach(fn => fn(api));

    // Tepeler: yalnız çim hücrelerde yükseklik (yollar ve binalar düz zeminde kalır)
    this.hq = new Int16Array(cols * rows);
    if (this.heightFn) {
      for (let i = 0; i < cols * rows; i++) {
        if (this.land[i] !== 1) continue;
        const c = i % cols, r = Math.floor(i / cols);
        const hm = this.heightFn(minX + (c + 0.5) * CELL, minZ + (r + 0.5) * CELL, this.matList[this.matIdx[i]]);
        this.hq[i] = Math.round(hm / CELL);
      }
    }

    // Rampa maskesi: asfalt + rampa alanı içindeki hücreler pürüzsüz profilden yükselir.
    // Basamaklı hq değeri yalnız alttaki taban kayasının çizimi için (profilin altına yuvarlanır).
    this.rampMask = new Uint8Array(cols * rows);
    if (this.rampProfile && this.rampArea) {
      for (let i = 0; i < cols * rows; i++) {
        if (this.land[i] !== 1 || !this.matList[this.matIdx[i]].name.startsWith('Asfalt')) continue;
        const c = i % cols, r = Math.floor(i / cols);
        const cx = minX + (c + 0.5) * CELL, cz = minZ + (r + 0.5) * CELL;
        if (!this.rampArea(cx, cz)) continue;
        this.rampMask[i] = 1;
        const xa = minX + c * CELL, xb = xa + CELL, za = minZ + r * CELL, zb = za + CELL;
        this.hq[i] = Math.max(0, Math.floor(Math.min(this.rampProfile(xa, za), this.rampProfile(xb, za), this.rampProfile(xb, zb), this.rampProfile(xa, zb)) / CELL + 1e-6));
      }
    }

    // Eğim sınırı: komşu hücreler arası fark en çok 0.25 m (yalnız dağlık/yüksek bölgede çalışır: hq > 1)
    if (this.heightFn) {
      const hq = this.hq, L = this.land;
      let rMin = rows, rMax = -1, cMin = cols, cMax = -1;
      for (let i = 0; i < cols * rows; i++) if (hq[i] > 1) { const c = i % cols, r = (i - c) / cols; if (r < rMin) rMin = r; if (r > rMax) rMax = r; if (c < cMin) cMin = c; if (c > cMax) cMax = c; }
      if (rMax >= 0) {
        rMin = Math.max(0, rMin - 2); rMax = Math.min(rows - 1, rMax + 2); cMin = Math.max(0, cMin - 2); cMax = Math.min(cols - 1, cMax + 2);
        const M = this.matIdx; // eğim sınırı yalnız aynı malzemeli komşular arasında (rampa/üst geçit yolu kenardaki zeminden ayrışabilir)
        const isRoadMat = this.matList.map(m => m.name.startsWith('Asfalt'));
        const lim = (i, j) => { if (L[i] === 1 && L[j] === 1 && M[i] === M[j] && !isRoadMat[M[i]] && hq[i] > hq[j] + 1) hq[i] = hq[j] + 1; };
        for (let pass = 0; pass < 8; pass++) {
          for (let r = rMin; r <= rMax; r++) for (let c = cMin; c <= cMax; c++) {
            const i = r * cols + c;
            if (c > 0) lim(i, i - 1);
            if (r > 0) lim(i, i - cols);
          }
          for (let r = rMax; r >= rMin; r--) for (let c = cMax; c >= cMin; c--) {
            const i = r * cols + c;
            if (c < cols - 1) lim(i, i + 1);
            if (r < rows - 1) lim(i, i + cols);
          }
        }
      }
    }

    // ── ÜST KATMAN DOKUSU: her 0.25 m'lik hücre hafif farklı tonda (hücre başına 1 piksel, doğrudan piksel dizisine yazılır) ──
    const W = Math.ceil(cols * CELL * PX_PER_M);
    const H = Math.ceil(rows * CELL * PX_PER_M);
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const g = canvas.getContext('2d');
    this.canvas = canvas; this.g = g;
    this._cellNoise = new Float32Array(cols * rows);
    for (let i = 0; i < cols * rows; i++) {
      this._cellNoise[i] = 0.985 + Math.random() * 0.03;
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    this.tex = tex;

    this._repaintTopTexture(this.season || 'summer');

    this._buildTopMesh(tex);

    this._buildBedrock();
    this._buildSides();

    // Fizik: yalnız taban kayası (kırılamaz). Üst katman üzerindeki çarpışmayı kod yönetir.
    this.rects.forEach(r => {
      const w = r.x1 - r.x0, d = r.z1 - r.z0;
      const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
      const body = new CANNON.Body({
        mass: 0,
        shape: new CANNON.Box(new CANNON.Vec3(w / 2, 1.0, d / 2)),
        position: new CANNON.Vec3(cx, BEDROCK_Y - 1.0, cz)
      });
      this.physicsWorld.addBody(body);
      this.bodies.push(body);
    });
  }

  // Üst katman yüzeyi: aynı yükseklikteki komşu hücreleri 2B dikdörtgenlerde birleştir (açgözlü ağ)
  _buildTopMesh(tex) {
    const b = this.bounds;
    const CELL = this.cell;
    const planeW = b.cols * CELL, planeH = b.rows * CELL;
    const visited = new Uint8Array(b.rows * b.cols);
    const rm = this.rampMask;
    const pos = [], uv = [], idx = [];
    let v = 0;
    for (let r = 0; r < b.rows; r++) {
      for (let c = 0; c < b.cols; c++) {
        const i0 = r * b.cols + c;
        if (visited[i0] || this.land[i0] !== 1) continue;
        if (rm && rm[i0] === 1) {
          visited[i0] = 1;
          const rx0 = b.minX + c * CELL, rx1 = rx0 + CELL, rz0 = b.minZ + r * CELL, rz1 = rz0 + CELL;
          const y00 = GROUND_Y + this.rampProfile(rx0, rz0) + 0.004, y10 = GROUND_Y + this.rampProfile(rx1, rz0) + 0.004;
          const y11 = GROUND_Y + this.rampProfile(rx1, rz1) + 0.004, y01 = GROUND_Y + this.rampProfile(rx0, rz1) + 0.004;
          pos.push(rx0, y00, rz0, rx1, y10, rz0, rx1, y11, rz1, rx0, y01, rz1);
          const ru0 = (rx0 - b.minX) / planeW, ru1 = (rx1 - b.minX) / planeW;
          const rt0 = 1 - (rz0 - b.minZ) / planeH, rt1 = 1 - (rz1 - b.minZ) / planeH;
          uv.push(ru0, rt0, ru1, rt0, ru1, rt1, ru0, rt1);
          idx.push(v, v + 2, v + 1, v, v + 3, v + 2);
          v += 4;
          continue;
        }
        const hq = this.hq[i0];
        let c2 = c + 1;
        while (c2 < b.cols) {
          const idx2 = r * b.cols + c2;
          if (visited[idx2] || this.land[idx2] !== 1 || this.hq[idx2] !== hq || (rm && rm[idx2] === 1)) break;
          c2++;
        }
        let r2 = r + 1;
        outerRow: while (r2 < b.rows) {
          const rowOff = r2 * b.cols;
          for (let cc = c; cc < c2; cc++) {
            const idx2 = rowOff + cc;
            if (visited[idx2] || this.land[idx2] !== 1 || this.hq[idx2] !== hq || (rm && rm[idx2] === 1)) break outerRow;
          }
          r2++;
        }
        for (let rr = r; rr < r2; rr++) {
          const rowOff = rr * b.cols;
          for (let cc = c; cc < c2; cc++) visited[rowOff + cc] = 1;
        }
        const x0 = b.minX + c * CELL, x1 = b.minX + c2 * CELL;
        const z0 = b.minZ + r * CELL, z1 = b.minZ + r2 * CELL;
        const y = GROUND_Y + hq * CELL + 0.004;
        pos.push(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1);
        const u0 = (x0 - b.minX) / planeW, u1 = (x1 - b.minX) / planeW;
        const t0 = 1 - (z0 - b.minZ) / planeH, t1 = 1 - (z1 - b.minZ) / planeH;
        uv.push(u0, t0, u1, t0, u1, t1, u0, t1);
        idx.push(v, v + 2, v + 1, v, v + 3, v + 2);
        v += 4;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, transparent: false, alphaTest: 0.5, roughness: 0.96, metalness: 0.0 }));
    mesh.receiveShadow = true;
    this._topMesh = mesh;
    this.scene.add(mesh);
    this.objects.push(mesh);
  }

  _repaintTopTexture(season = 'summer') {
    if (!this.canvas || !this.g || !this.bounds || !this.land) return;
    const { cols, rows } = this.bounds;
    const W = this.canvas.width, H = this.canvas.height;
    const img = this.g.createImageData ? this.g.createImageData(W, H) : null;
    if (!img || !img.data) return;

    const d = img.data;
    const MK = [null, [0xcb, 0xd5, 0xe1], [0xfa, 0xcc, 0x15], [0xf1, 0xf5, 0xf9]];
    const rgb = this.matList.map(m => {
      const r = (m.color >> 16) & 255, gr = (m.color >> 8) & 255, b = m.color & 255;
      const isGrass = !!m.isGrass || m.id === 10;
      const isSand = m.id === 8;
      if (season === 'autumn') {
        if (isGrass) return [168, 122, 46]; // sıcak sonbahar toprağı / altın sarısı çim
        if (isSand) return [214, 178, 92];
        return [r, gr, b];
      }
      if (season === 'winter') {
        if (isGrass) return [232, 241, 250]; // karla kaplı bembeyaz zemin
        if (isSand) return [218, 228, 238];  // donmuş karlı kumsal
        // Taş, beton, asfalt üzerinde hafif kış kırağısı
        return [
          Math.round(r * 0.62 + 230 * 0.38),
          Math.round(gr * 0.62 + 238 * 0.38),
          Math.round(b * 0.62 + 248 * 0.38)
        ];
      }
      return [r, gr, b];
    });
    const isGrassList = this.matList.map(m => !!m.isGrass || m.id === 10);

    for (let i = 0; i < cols * rows; i++) {
      if (this.land[i] !== 1 || (this.top && this.top[i] !== 1)) continue;
      const o = i * 4, mk = MK[this.mark[i]];
      if (mk) {
        if (season === 'winter') {
          d[o] = Math.round(mk[0] * 0.65 + 235 * 0.35);
          d[o + 1] = Math.round(mk[1] * 0.65 + 242 * 0.35);
          d[o + 2] = Math.round(mk[2] * 0.65 + 250 * 0.35);
        } else {
          d[o] = mk[0]; d[o + 1] = mk[1]; d[o + 2] = mk[2];
        }
      } else {
        const f = this._cellNoise ? this._cellNoise[i] : 1;
        const mi = this.matIdx[i];
        const c = rgb[mi];
        // Sonbaharda çimlerde serpiştirilmiş dökülmüş turuncu/kızıl yaprak lekeleri
        if (season === 'autumn' && isGrassList[mi] && f > 1.055) {
          d[o] = 196; d[o + 1] = 84; d[o + 2] = 32;
        } else if (season === 'autumn' && isGrassList[mi] && f < 0.945) {
          d[o] = 132; d[o + 1] = 104; d[o + 2] = 44;
        } else {
          d[o] = Math.min(255, Math.round(c[0] * f));
          d[o + 1] = Math.min(255, Math.round(c[1] * f));
          d[o + 2] = Math.min(255, Math.round(c[2] * f));
        }
      }
      d[o + 3] = 255;
    }
    this.g.putImageData(img, 0, 0);
    if (this.tex) this.tex.needsUpdate = true;
  }

  setSeason(season = 'summer') {
    this.season = season;
    this._repaintTopTexture(season);
  }

  setSurfaceQuality({ pbr = false, wet = false } = {}) {
    if (this._topMesh && this._topMesh.material) {
      const m = this._topMesh.material;
      if (pbr) {
        m.roughness = wet ? 0.44 : 0.88;
        m.metalness = wet ? 0.08 : 0.0;
        m.envMapIntensity = wet ? 0.45 : 0.18;
      } else {
        m.roughness = 0.96;
        m.metalness = 0.0;
        m.envMapIntensity = 0.12;
      }
      m.needsUpdate = true;
    }
    if (this._bedrockMesh && this._bedrockMesh.material) {
      this._bedrockMesh.material.roughness = pbr ? 0.88 : 0.96;
      this._bedrockMesh.material.metalness = 0.0;
      this._bedrockMesh.material.envMapIntensity = 0.15;
      this._bedrockMesh.material.needsUpdate = true;
    }
    if (this._sidesMesh && this._sidesMesh.material) {
      this._sidesMesh.material.roughness = pbr ? 0.85 : 0.96;
      this._sidesMesh.material.metalness = 0.0;
      this._sidesMesh.material.envMapIntensity = 0.15;
      this._sidesMesh.material.needsUpdate = true;
    }
  }

  // Taban kayası yüzeyi: çukur kırılınca görünen koyu, çatlaklı taş (üst katmandan belirgin biçimde farklı)
  _buildBedrock() {
    const b = this.bounds;
    const CELL = this.cell;
    const tile = document.createElement('canvas');
    tile.width = tile.height = 32;
    const t = tile.getContext('2d');
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const f = 0.55 + Math.random() * 0.35;
        const crack = Math.random() < 0.06 ? 0.55 : 1;
        const v = Math.round(78 * f * crack);
        t.fillStyle = `rgb(${v + 6},${v},${v - 6})`;
        t.fillRect(x, y, 1, 1);
      }
    }
    const tex = new THREE.CanvasTexture(tile);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;

    // Her satırdaki ardışık kara hücreleri tek dörtgende birleştir
    const pos = [], uv = [], idx = [];
    let v = 0;
    const tileM = 8; // doku 8 m'de bir tekrar eder (32 px × 0.25 m)
    for (let r = 0; r < b.rows; r++) {
      let c = 0;
      while (c < b.cols) {
        if (this.land[r * b.cols + c] !== 1) { c++; continue; }
        const hq = this.hq[r * b.cols + c];
        let c2 = c;
        while (c2 < b.cols && this.land[r * b.cols + c2] === 1 && this.hq[r * b.cols + c2] === hq) c2++;
        const x0 = b.minX + c * CELL, x1 = b.minX + c2 * CELL;
        const z0 = b.minZ + r * CELL, z1 = z0 + CELL;
        const by = BEDROCK_Y + hq * CELL;
        pos.push(x0, by, z0, x1, by, z0, x1, by, z1, x0, by, z1);
        uv.push(x0 / tileM, z0 / tileM, x1 / tileM, z0 / tileM, x1 / tileM, z1 / tileM, x0 / tileM, z1 / tileM);
        idx.push(v, v + 2, v + 1, v, v + 3, v + 2);
        v += 4;
        c = c2;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.96, metalness: 0.0 }));
    mesh.receiveShadow = true;
    mesh.visible = false;
    this._bedrockMesh = mesh;
    this.scene.add(mesh);
    this.objects.push(mesh);
  }

  // Kıyıdaki yan yüzeyler: üst kısım malzeme renginde, alt kısım taban kayası renginde (ardışık aynı kenarlar birleştirilir)
  _buildSides() {
    const b = this.bounds;
    const CELL = this.cell;
    const pos = [], col = [], idx = [];
    let v = 0;
    const stone = new THREE.Color(0x3f3a36), sideColors = [];
    const quad = (ax, az, bx, bz, y0, y1, color) => {
      pos.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az);
      for (let i = 0; i < 4; i++) col.push(color.r, color.g, color.b);
      idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
      v += 4;
    };
    const quadSloped = (ax, az, bx, bz, ny, ta, tb, color) => {
      pos.push(ax, ny, az, bx, ny, bz, bx, tb, bz, ax, ta, az);
      for (let i = 0; i < 4; i++) col.push(color.r, color.g, color.b);
      idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
      v += 4;
    };

    const emitHorizontalRuns = (dr) => {
      for (let r = 0; r < b.rows; r++) {
        const nr = r + dr;
        const rInside = nr >= 0 && nr < b.rows;
        let runStone = null, runTop = null;
        const z = b.minZ + (dr === 1 ? r + 1 : r) * CELL;
        const flushRun = (run) => {
          if (!run) return null;
          const xStart = b.minX + run.c0 * CELL, xEnd = b.minX + run.c1 * CELL;
          if (dr === 1) quad(xEnd, z, xStart, z, run.y0, run.y1, run.color);
          else quad(xStart, z, xEnd, z, run.y0, run.y1, run.color);
          return null;
        };
        const pushSeg = (cur, c, y0, y1, key, color) => {
          if (cur && cur.c1 === c && cur.key === key) { cur.c1 = c + 1; return cur; }
          flushRun(cur);
          return { c0: c, c1: c + 1, y0, y1, key, color };
        };
        for (let c = 0; c < b.cols; c++) {
          const i = r * b.cols + c;
          if (this.land[i] !== 1) { runStone = flushRun(runStone); runTop = flushRun(runTop); continue; }
          const mi = this.matIdx[i];
          const topColor = sideColors[mi] || (sideColors[mi] = new THREE.Color(this.matList[mi].color).multiplyScalar(0.8));
          const top = this.topYIdx(i), bed = this.bedYIdx(i);
          const n = rInside ? nr * b.cols + c : -1;
          const open = !rInside || this.land[n] !== 1;
          if (open) {
            runStone = pushSeg(runStone, c, DEPTH_BELOW, bed, `s_${bed.toFixed(3)}`, stone);
            runTop = pushSeg(runTop, c, bed, top, `t_${mi}_${bed.toFixed(3)}_${top.toFixed(3)}`, topColor);
          } else if (this.rampMask && this.rampMask[i] === 1) {
            runStone = flushRun(runStone); runTop = flushRun(runTop);
            if (this.rampMask[n] !== 1) {
              const x0 = b.minX + c * CELL;
              const ax = dr === 1 ? x0 + CELL : x0, bx = dr === 1 ? x0 : x0 + CELL;
              const ta = GROUND_Y + this.rampProfile(ax, z), tb = GROUND_Y + this.rampProfile(bx, z), ny = this.topYIdx(n);
              if (ny < Math.max(ta, tb) - 1e-6) quadSloped(ax, z, bx, z, ny, ta, tb, topColor);
            }
          } else if (this.rampMask && this.rampMask[n] === 1) {
            runStone = flushRun(runStone); runTop = flushRun(runTop);
          } else {
            runStone = flushRun(runStone);
            const ny = this.topYIdx(n);
            if (ny < top - 1e-6) runTop = pushSeg(runTop, c, ny, top, `h_${mi}_${ny.toFixed(3)}_${top.toFixed(3)}`, topColor);
            else runTop = flushRun(runTop);
          }
        }
        flushRun(runStone);
        flushRun(runTop);
      }
    };

    const emitVerticalRuns = (dc) => {
      for (let c = 0; c < b.cols; c++) {
        const nc = c + dc;
        const cInside = nc >= 0 && nc < b.cols;
        let runStone = null, runTop = null;
        const x = b.minX + (dc === 1 ? c + 1 : c) * CELL;
        const flushRun = (run) => {
          if (!run) return null;
          const zStart = b.minZ + run.r0 * CELL, zEnd = b.minZ + run.r1 * CELL;
          if (dc === 1) quad(x, zStart, x, zEnd, run.y0, run.y1, run.color);
          else quad(x, zEnd, x, zStart, run.y0, run.y1, run.color);
          return null;
        };
        const pushSeg = (cur, r, y0, y1, key, color) => {
          if (cur && cur.r1 === r && cur.key === key) { cur.r1 = r + 1; return cur; }
          flushRun(cur);
          return { r0: r, r1: r + 1, y0, y1, key, color };
        };
        for (let r = 0; r < b.rows; r++) {
          const i = r * b.cols + c;
          if (this.land[i] !== 1) { runStone = flushRun(runStone); runTop = flushRun(runTop); continue; }
          const mi = this.matIdx[i];
          const topColor = sideColors[mi] || (sideColors[mi] = new THREE.Color(this.matList[mi].color).multiplyScalar(0.8));
          const top = this.topYIdx(i), bed = this.bedYIdx(i);
          const n = cInside ? r * b.cols + nc : -1;
          const open = !cInside || this.land[n] !== 1;
          if (open) {
            runStone = pushSeg(runStone, r, DEPTH_BELOW, bed, `s_${bed.toFixed(3)}`, stone);
            runTop = pushSeg(runTop, r, bed, top, `t_${mi}_${bed.toFixed(3)}_${top.toFixed(3)}`, topColor);
          } else if (this.rampMask && this.rampMask[i] === 1) {
            runStone = flushRun(runStone); runTop = flushRun(runTop);
            if (this.rampMask[n] !== 1) {
              const z0 = b.minZ + r * CELL;
              const az = dc === 1 ? z0 : z0 + CELL, bz = dc === 1 ? z0 + CELL : z0;
              const ta = GROUND_Y + this.rampProfile(x, az), tb = GROUND_Y + this.rampProfile(x, bz), ny = this.topYIdx(n);
              if (ny < Math.max(ta, tb) - 1e-6) quadSloped(x, az, x, bz, ny, ta, tb, topColor);
            }
          } else if (this.rampMask && this.rampMask[n] === 1) {
            runStone = flushRun(runStone); runTop = flushRun(runTop);
          } else {
            runStone = flushRun(runStone);
            const ny = this.topYIdx(n);
            if (ny < top - 1e-6) runTop = pushSeg(runTop, r, ny, top, `h_${mi}_${ny.toFixed(3)}_${top.toFixed(3)}`, topColor);
            else runTop = flushRun(runTop);
          }
        }
        flushRun(runStone);
        flushRun(runTop);
      }
    };

    emitHorizontalRuns(1);
    emitHorizontalRuns(-1);
    emitVerticalRuns(1);
    emitVerticalRuns(-1);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.96, metalness: 0.0 }));
    mesh.receiveShadow = true;
    this._sidesMesh = mesh;
    this.scene.add(mesh);
    this.objects.push(mesh);
  }
}
