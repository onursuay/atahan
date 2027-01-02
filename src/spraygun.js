import * as THREE from 'three';
import { sound } from './audio.js';
import { VOXEL_SIZE } from './config.js';
import { MICRO_SIZE } from './microvoxel.js';

// ─────────────────────────────────────────────────────────────────────────────
// SPREY SİLAHI (KİMLİK 29 — HVLP Boya Tabancası):
//  • Sol Tık basılı: Sadece sprey boya sıkar (hiçbir şey kırmaz).
//  • B tuşu (veya Shift+B): 25 farklı renk arasında geçiş yapar (+ Gökkuşağı modu).
//  • Sağ Tık: Fırça boyutunu değiştirir (İnce / Orta / Geniş).
//  • Boyanan duvar kırılırsa veya yıkılırsa boya havada kalmaz; kırılan/düşen parçalarda
//    aynen korunur ve yok edilen küple birlikte temizlenir!
// ─────────────────────────────────────────────────────────────────────────────

export const SPRAY_PALETTE = [
  { name: 'Saf Beyaz',     hex: 0xffffff },
  { name: 'Siyah',         hex: 0x050507 },
  { name: 'Canlı Kırmızı', hex: 0xff1111 },
  { name: 'Canlı Turuncu', hex: 0xff6a00 },
  { name: 'Canlı Sarı',    hex: 0xffee00 },
  { name: 'Limon Yeşili',  hex: 0x80ff00 },
  { name: 'Canlı Yeşil',   hex: 0x00e639 },
  { name: 'Koyu Yeşil',    hex: 0x008a2e },
  { name: 'Canlı Turkuaz', hex: 0x00e5ff },
  { name: 'Gök Mavisi',    hex: 0x0099ff },
  { name: 'Canlı Mavi',    hex: 0x1a3cff },
  { name: 'Çivit Mavisi',  hex: 0x5500ff },
  { name: 'Canlı Mor',     hex: 0xa200ff },
  { name: 'Eflatun',       hex: 0xff00dd },
  { name: 'Canlı Pembe',   hex: 0xff1493 },
  { name: 'Gökkuşağı',     hex: 0xff0080, rainbow: true }
];

// En küçük mikro-pikselin tam 4 tanesine (2×2 kare) eşit varsayılan kare fırça!
const FOUR_PIXEL_SIDE = MICRO_SIZE * 2;
const BRUSH_SIZES = [
  { label: '4 Piksel (2×2)', radius: FOUR_PIXEL_SIDE },
  { label: 'İnce (1×1)',     radius: MICRO_SIZE },
  { label: 'Geniş (4×4)',    radius: FOUR_PIXEL_SIDE * 2 }
];
const MAX_SPRAY_DOTS = 24000;

function _injectSprayStyles() {
  if (typeof document === 'undefined' || document.getElementById('spray-hud-style')) return;
  const st = document.createElement('style');
  st.id = 'spray-hud-style';
  st.textContent = `
    #spray-hud {
      position: fixed; left: 50%; bottom: 82px; transform: translateX(-50%);
      z-index: 9045; display: none; align-items: center; gap: 10px;
      padding: 8px 14px; border-radius: 12px;
      background: rgba(15, 23, 42, 0.86); border: 1px solid rgba(148, 163, 184, 0.35);
      box-shadow: 0 8px 26px rgba(0, 0, 0, 0.45); color: #f8fafc;
      font-family: system-ui, -apple-system, sans-serif; font-size: 12px;
      pointer-events: auto;
    }
    #spray-hud.on { display: flex; }
    #spray-active-swatch {
      width: 24px; height: 24px; border-radius: 7px; border: 2px solid #fff;
      box-shadow: 0 0 10px rgba(255,255,255,0.35); flex-shrink: 0;
    }
    #spray-swatches {
      display: flex; gap: 4px; max-width: 380px; overflow-x: auto; padding: 2px;
      scrollbar-width: none;
    }
    #spray-swatches::-webkit-scrollbar { display: none; }
    .spray-dot {
      width: 16px; height: 16px; border-radius: 50%; border: 1.5px solid rgba(255,255,255,0.45);
      cursor: pointer; flex-shrink: 0; transition: transform 0.1s;
    }
    .spray-dot.sel { transform: scale(1.26); border-color: #fff; box-shadow: 0 0 6px #fff; }
  `;
  document.head.appendChild(st);
}

export class SprayGunSystem {
  constructor(hw) {
    this.hw = hw;
    this.mainScene = hw.mainScene;
    this.camera = hw.camera;
    this.vw = hw.voxelWorld;
    this.ps = hw.particleSystem;

    this.active = false;
    this.colorIdx = 0; // Saf Beyaz
    this.brushIdx = 0; // 4 Piksel (2×2 kare)
    this.rainbowHue = 0;
    this.sprayTimer = 0;
    this.soundTimer = 0;
    this.triggerPull = 0;
    this._lastStrokePt = null;
    this._lastStrokeNorm = null;

    this.model = null;
    this.paintLiquidMat = null;
    this.colorRingMat = null;
    this.nozzleGlowMat = null;
    this.triggerMesh = null;

    this._tmpDir = new THREE.Vector3();
    this._tmpPos = new THREE.Vector3();
    this._tmpCol = new THREE.Color();
    this._tmpMat = new THREE.Matrix4();
    this._tmpQuat = new THREE.Quaternion();
    this._tmpScale = new THREE.Vector3();
    this._tmpNormal = new THREE.Vector3(0, 0, 1);
    this._zAxis = new THREE.Vector3(0, 0, 1);
    this._hudEl = null;

    this._dotMesh = null;
    this._dotCount = 0;
    this._dotWriteIdx = 0;
    this._dotAnchors = new Array(MAX_SPRAY_DOTS);
    this._pruneTimer = 0;
    this._pruneCursor = 0;
    this._lastStrokeCar = null;
    this._raycaster = new THREE.Raycaster();
    this._carDotGeo = new THREE.PlaneGeometry(1, 1);
    this._carDotMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      side: THREE.DoubleSide
    });

    this._buildModel();
    this._buildHud();
    this._ensureDotMesh();
  }

  _ensureDotMesh() {
    if (this._dotMesh || !this.mainScene) return;
    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      side: THREE.DoubleSide
    });
    const inst = new THREE.InstancedMesh(geo, mat, MAX_SPRAY_DOTS);
    inst.count = 0;
    inst.frustumCulled = false;
    inst.renderOrder = 2;
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    inst.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SPRAY_DOTS * 3).fill(1), 3);
    this.mainScene.add(inst);
    this._dotMesh = inst;
  }

  clearDots() {
    this._dotCount = 0;
    this._dotWriteIdx = 0;
    this._dotAnchors.fill(null);
    if (this._dotMesh) {
      this._dotMesh.count = 0;
      this._dotMesh.instanceMatrix.needsUpdate = true;
    }
  }

  _buildModel() {
    if (!this.hw?.root) return;
    const g = new THREE.Group();
    const dark = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.45 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.78 });
    const glassCup = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0, transparent: true, opacity: 0.36, roughness: 0.12, metalness: 0.1
    });
    const initHex = SPRAY_PALETTE[this.colorIdx].hex;
    this.paintLiquidMat = new THREE.MeshStandardMaterial({ color: initHex, roughness: 0.3, metalness: 0.08 });
    this.colorRingMat = new THREE.MeshBasicMaterial({ color: initHex });
    this.nozzleGlowMat = new THREE.MeshBasicMaterial({ color: initHex, transparent: true, opacity: 0.0 });

    // Ergonomik tabanca kabzası
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.15, 0.072), dark);
    grip.position.set(0, -0.095, 0.045);
    grip.rotation.x = 0.24;

    // Tetik korkuluğu ve hareketli tetik
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.055, 0.065), dark);
    guard.position.set(0, -0.058, -0.025);
    this.triggerMesh = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.052, 0.016), metal);
    this.triggerMesh.position.set(0, -0.048, -0.022);
    this.triggerMesh.rotation.x = -0.22;

    // Üst gövde & anodize metal namlu
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.074, 0.28), metal);
    body.position.set(0, 0.0, -0.055);
    const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.022, 0.20), dark);
    topCap.position.set(0, 0.045, -0.04);

    // Çift kulaklı HVLP hava memesi + iğne ucu + renk halkası
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.024, 12), this.colorRingMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.002, -0.205);

    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.06, 12), metal);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(0, 0.002, -0.245);

    const earL = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.024, 0.028), metal);
    earL.position.set(-0.026, 0.002, -0.268);
    const earR = earL.clone();
    earR.position.x = 0.026;

    const mistCone = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 10), this.nozzleGlowMat);
    mistCone.rotation.x = Math.PI / 2;
    mistCone.position.set(0, 0.002, -0.34);

    // Alt basınçlı boya haznesi (şeffaf dış kap + içinde canlı renk değiştiren boya!)
    const cupOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.046, 0.15, 14), glassCup);
    cupOuter.position.set(0, -0.105, -0.125);
    const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.038, 0.115, 12), this.paintLiquidMat);
    liquid.position.set(0, -0.115, -0.125);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.022, 14), dark);
    lid.position.set(0, -0.025, -0.125);

    // Arkada basınç göstergesi
    const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.018, 12), metal);
    gauge.rotation.x = Math.PI / 2;
    gauge.position.set(0, 0.01, 0.095);

    if (this.hw.makeArm) {
      const arm = this.hw.makeArm(false);
      arm.position.set(0.02, -0.12, 0.12);
      arm.rotation.set(0.14, -0.14, 0);
      g.add(arm);
    }

    g.add(grip, guard, this.triggerMesh, body, topCap, ring, nozzle, earL, earR, mistCone, cupOuter, liquid, lid, gauge);
    g.visible = false;
    this.hw.root.add(g);
    this.model = g;
  }

  _buildHud() {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return;
    _injectSprayStyles();
    let el = document.getElementById('spray-hud');
    if (!el) {
      el = document.createElement('div');
      if (!el || typeof el.querySelector !== 'function') return;
      el.id = 'spray-hud';
      el.innerHTML = `
        <div id="spray-active-swatch"></div>
        <div>
          <div style="font-weight:700;font-size:12px" id="spray-color-name">Kırmızı</div>
          <div style="font-size:10px;opacity:0.8" id="spray-brush-info">Fırça: Orta • [B] Renk • [Sağ Tık] Boyut</div>
        </div>
        <div id="spray-swatches"></div>
      `;
      document.body.appendChild(el);
    }
    this._hudEl = el;

    const box = el.querySelector('#spray-swatches');
    if (box && !box.children.length) {
      SPRAY_PALETTE.forEach((p, idx) => {
        const dot = document.createElement('div');
        dot.className = 'spray-dot';
        dot.title = p.name;
        if (p.rainbow) {
          dot.style.background = 'conic-gradient(#ef4444,#facc15,#22c55e,#38bdf8,#a855f7,#ef4444)';
        } else {
          dot.style.background = '#' + p.hex.toString(16).padStart(6, '0');
        }
        dot.addEventListener('click', (ev) => {
          ev.stopPropagation();
          this.setColor(idx);
        });
        box.appendChild(dot);
      });
    }
    this._syncHud();
  }

  _syncHud() {
    const entry = SPRAY_PALETTE[this.colorIdx];
    const hex = this.getActiveHex();
    const hexStr = '#' + hex.toString(16).padStart(6, '0');

    if (this.paintLiquidMat) this.paintLiquidMat.color.setHex(hex);
    if (this.colorRingMat) this.colorRingMat.color.setHex(hex);
    if (this.nozzleGlowMat) this.nozzleGlowMat.color.setHex(hex);

    if (!this._hudEl || typeof this._hudEl.querySelector !== 'function') return;
    this._hudEl.classList?.toggle('on', this.active);
    const sw = this._hudEl.querySelector('#spray-active-swatch');
    const nm = this._hudEl.querySelector('#spray-color-name');
    const br = this._hudEl.querySelector('#spray-brush-info');
    if (sw) {
      sw.style.background = entry.rainbow
        ? 'conic-gradient(#ef4444,#facc15,#22c55e,#38bdf8,#a855f7,#ef4444)'
        : hexStr;
    }
    if (nm) nm.textContent = `🎨 ${entry.name}`;
    if (br) br.textContent = `Fırça: ${BRUSH_SIZES[this.brushIdx].label} • [B] Renk • [Sağ Tık] Boyut`;

    const dots = this._hudEl.querySelectorAll('.spray-dot');
    dots.forEach((d, i) => d.classList.toggle('sel', i === this.colorIdx));
    const selDot = dots[this.colorIdx];
    if (selDot && selDot.scrollIntoView) {
      try { selDot.scrollIntoView({ inline: 'nearest', block: 'nearest' }); } catch (_) {}
    }
  }

  getActiveHex() {
    const entry = SPRAY_PALETTE[this.colorIdx];
    if (entry.rainbow) {
      this._tmpCol.setHSL(this.rainbowHue % 1, 1.0, 0.52);
      return this._tmpCol.getHex();
    }
    return entry.hex;
  }

  setColor(idx, notify = null) {
    this.colorIdx = ((idx % SPRAY_PALETTE.length) + SPRAY_PALETTE.length) % SPRAY_PALETTE.length;
    this._syncHud();
    if (notify) notify(`🎨 Sprey Rengi: ${SPRAY_PALETTE[this.colorIdx].name}`);
  }

  cycleColor(step = 1, notify = null) {
    this.setColor(this.colorIdx + step, notify);
  }

  cycleBrushSize(notify = null) {
    this.brushIdx = (this.brushIdx + 1) % BRUSH_SIZES.length;
    this._syncHud();
    if (notify) notify(`🖌️ Sprey Fırçası: ${BRUSH_SIZES[this.brushIdx].label}`);
  }

  onSwitch(weaponId) {
    this.active = weaponId === 29;
    this._lastStrokePt = null;
    this._lastStrokeNorm = null;
    if (this.model) this.model.visible = this.active;
    this._syncHud();
  }

  cancel() {
    this.active = false;
    this._lastStrokePt = null;
    this._lastStrokeNorm = null;
    if (this.model) this.model.visible = false;
    if (this.nozzleGlowMat) this.nozzleGlowMat.opacity = 0;
    this._syncHud();
  }

  _probeSprayTarget(origin, dir, maxDist = 12.0) {
    let bestT = maxDist;
    let bestPt = null;
    let bestNorm = null;
    let bestChunk = null;
    let bestCar = null;
    let bestVKey = null;

    if (this.vw?.microVoxels?.raycast) {
      const mh = this.vw.microVoxels.raycast(origin, dir, bestT);
      if (mh && mh.dist < bestT) {
        bestT = mh.dist;
        bestPt = mh.point.clone();
        bestNorm = mh.normal ? mh.normal.clone().normalize() : dir.clone().negate();
      }
    }
    if (this.vw?.collapse?.rayHitChunk) {
      const ch = this.vw.collapse.rayHitChunk(origin, dir, bestT);
      if (ch && ch.dist < bestT) {
        bestT = ch.dist;
        bestPt = ch.point.clone();
        bestNorm = ch.normal ? ch.normal.clone().normalize() : dir.clone().negate();
        bestChunk = ch.chunk || null;
      }
    }

    // 1. Vokseller VE YOL / ZEMİN (terrain.heightAt) ray-march
    const step = VOXEL_SIZE * 0.16;
    const p = this._tmpPos;
    let prevX = origin.x, prevY = origin.y, prevZ = origin.z;
    for (let d = 0.45; d <= bestT; d += step) {
      p.copy(origin).addScaledVector(dir, d);
      const ix = Math.round(p.x / VOXEL_SIZE);
      const iy = Math.round((p.y - VOXEL_SIZE * 0.5) / VOXEL_SIZE);
      const iz = Math.round(p.z / VOXEL_SIZE);
      const v = this.vw?.getVoxel?.(ix, iy, iz);
      if (v && v.active) {
        const cx = ix * VOXEL_SIZE, cy = iy * VOXEL_SIZE + VOXEL_SIZE * 0.5, cz = iz * VOXEL_SIZE;
        const dx = prevX - cx, dy = prevY - cy, dz = prevZ - cz;
        const ax = Math.abs(dx), ay = Math.abs(dy), az = Math.abs(dz);
        const norm = new THREE.Vector3();
        if (ax >= ay && ax >= az) norm.set(dx >= 0 ? 1 : -1, 0, 0);
        else if (ay >= ax && ay >= az) norm.set(0, dy >= 0 ? 1 : -1, 0);
        else norm.set(0, 0, dz >= 0 ? 1 : -1);
        const hitPt = p.clone();
        if (norm.x !== 0) hitPt.x = cx + norm.x * (VOXEL_SIZE * 0.5);
        else if (norm.y !== 0) hitPt.y = cy + norm.y * (VOXEL_SIZE * 0.5);
        else hitPt.z = cz + norm.z * (VOXEL_SIZE * 0.5);
        bestT = d; bestPt = hitPt; bestNorm = norm; bestVKey = `${ix},${iy},${iz}`; bestChunk = null;
        break;
      }
      if (this.vw?.terrain?.heightAt) {
        const gy = this.vw.terrain.heightAt(p.x, p.z);
        if (Number.isFinite(gy) && gy > -5 && p.y <= gy + 0.04 && prevY >= gy - 0.35) {
          bestT = d;
          bestPt = new THREE.Vector3(p.x, gy + 0.015, p.z);
          bestNorm = new THREE.Vector3(0, 1, 0);
          bestVKey = null; bestChunk = null;
          break;
        }
      }
      prevX = p.x; prevY = p.y; prevZ = p.z;
    }

    // 2. ARABALAR (boya doğrudan arabanın kendi yerel grubuna yapışır — araba gidince boya da onunla gider!)
    this._raycaster.set(origin, dir);
    this._raycaster.far = bestT;
    const carList = this.hw?.cars?.cars || this.vw?.cars?.cars || [];
    for (let i = 0; i < carList.length; i++) {
      const c = carList[i];
      if (!c || !c.g || c.g.visible === false) continue;
      if (c.pos && Math.abs(c.pos.x - origin.x) > bestT + 6) continue;
      if (c.pos && Math.abs(c.pos.z - origin.z) > bestT + 6) continue;
      c.g.updateMatrixWorld(true);
      const hits = this._raycaster.intersectObject(c.g, true);
      for (let hi = 0; hi < hits.length; hi++) {
        const hh = hits[hi];
        if (hh.object === c._paintMesh) continue;
        if (hh.distance > 0.25 && hh.distance < bestT) {
          const wNorm = hh.face ? hh.face.normal.clone().transformDirection(hh.object.matrixWorld).normalize() : dir.clone().negate();
          bestT = hh.distance;
          bestPt = hh.point.clone();
          bestNorm = wNorm;
          bestCar = c;
          bestVKey = null;
          bestChunk = null;
          this._raycaster.far = bestT;
          break;
        }
      }
    }

    // 3. Yıkılabilir yapılar, uçaklar, baraj ve diğer tüm yüzeyler ("her yere sıkabilelim!")
    const extraObjs = [];
    if (this.vw?.destructibles) {
      for (let i = 0; i < this.vw.destructibles.length; i++) {
        const d = this.vw.destructibles[i];
        if (!d || d.broken || !d.obj || !d.obj.parent) continue;
        if (d.center && d.center.distanceTo(origin) <= bestT + (d.radius || 8) + 2) extraObjs.push(d.obj);
      }
    }
    if (this.vw?.airportManager?.planes) {
      for (const pl of this.vw.airportManager.planes) {
        if (pl.group && Math.hypot(pl.x - origin.x, pl.z - origin.z) <= bestT + 26) extraObjs.push(pl.group);
      }
    }
    if (extraObjs.length) {
      this._raycaster.far = bestT;
      const exHits = this._raycaster.intersectObjects(extraObjs, true);
      for (let hi = 0; hi < exHits.length; hi++) {
        const hh = exHits[hi];
        if (hh.distance > 0.25 && hh.distance < bestT) {
          const wNorm = hh.face ? hh.face.normal.clone().transformDirection(hh.object.matrixWorld).normalize() : dir.clone().negate();
          bestT = hh.distance;
          bestPt = hh.point.clone();
          bestNorm = wNorm;
          bestCar = null;
          bestVKey = null;
          bestChunk = null;
          break;
        }
      }
    }

    return bestPt ? { point: bestPt, dist: bestT, normal: bestNorm || dir.clone().negate(), vKey: bestVKey, chunk: bestChunk, car: bestCar } : null;
  }

  _stampCarDot(car, worldPt, worldNorm, side, hex) {
    if (!car || !car.g) return false;
    // Araç mini-küplerden oluşuyorsa doğrudan küplerin rengini boya (kırılınca boyalı parça kopar!)
    const cvox = car.g.userData?.carVoxels;
    if (cvox && cvox.length) {
      car.g.updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(car.g.matrixWorld).invert();
      const locPt = worldPt.clone().applyMatrix4(inv);
      const r = Math.max(side * 0.85, (car.g.userData.carVoxSize || 0.2) * 1.15);
      const r2 = r * r;
      const dirty = new Set();
      let painted = 0;
      this._tmpCol.setHex(hex);
      for (let i = 0; i < cvox.length; i++) {
        const cell = cvox[i];
        if (!cell.alive || cell.isGlass) continue;
        const dx = cell.lx - locPt.x, dy = cell.ly - locPt.y, dz = cell.lz - locPt.z;
        if (dx * dx + dy * dy + dz * dz <= r2) {
          cell.color = hex;
          cell.mesh.setColorAt(cell.idx, this._tmpCol);
          dirty.add(cell.mesh);
          painted++;
        }
      }
      if (painted > 0) {
        dirty.forEach(m => { if (m.instanceColor) m.instanceColor.needsUpdate = true; });
        return true;
      }
    }
    const CAP = 1200;
    if (!car._paintMesh) {
      const pm = new THREE.InstancedMesh(this._carDotGeo, this._carDotMat, CAP);
      pm.count = 0;
      pm.frustumCulled = false;
      pm.renderOrder = 3;
      pm.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      pm.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3).fill(1), 3);
      car.g.add(pm);
      car._paintMesh = pm;
      car._paintCount = 0;
      car._paintIdx = 0;
    }
    car.g.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(car.g.matrixWorld).invert();
    const locPt = worldPt.clone().applyMatrix4(inv);
    const locNorm = worldNorm.clone().transformDirection(inv).normalize();
    const idx = car._paintIdx;
    car._paintIdx = (car._paintIdx + 1) % CAP;
    car._paintCount = Math.min(CAP, Math.max(car._paintCount, idx + 1));

    const pos = locPt.addScaledVector(locNorm, 0.014 + (idx % 5) * 0.0005);
    this._tmpQuat.setFromUnitVectors(this._zAxis, locNorm);
    this._tmpScale.set(side, side, 1);
    this._tmpMat.compose(pos, this._tmpQuat, this._tmpScale);
    car._paintMesh.setMatrixAt(idx, this._tmpMat);
    this._tmpCol.setHex(hex);
    car._paintMesh.setColorAt(idx, this._tmpCol);
    car._paintMesh.count = car._paintCount;
    car._paintMesh.instanceMatrix.needsUpdate = true;
    if (car._paintMesh.instanceColor) car._paintMesh.instanceColor.needsUpdate = true;
    return true;
  }

  _stampDot(pt, normal, radius, hex, vKey = null, chunk = null) {
    this._ensureDotMesh();
    if (!this._dotMesh) return false;
    const idx = this._dotWriteIdx;
    this._dotWriteIdx = (this._dotWriteIdx + 1) % MAX_SPRAY_DOTS;
    this._dotCount = Math.min(MAX_SPRAY_DOTS, Math.max(this._dotCount, idx + 1));

    const n = this._tmpNormal.copy(normal).normalize();
    const pos = this._tmpPos.copy(pt).addScaledVector(n, 0.008 + (idx % 5) * 0.0005);
    this._tmpQuat.setFromUnitVectors(this._zAxis, n);
    this._tmpScale.set(radius, radius, 1);
    this._tmpMat.compose(pos, this._tmpQuat, this._tmpScale);
    this._dotMesh.setMatrixAt(idx, this._tmpMat);

    this._tmpCol.setHex(hex);
    this._dotMesh.setColorAt(idx, this._tmpCol);
    this._dotMesh.count = this._dotCount;
    this._dotMesh.instanceMatrix.needsUpdate = true;
    if (this._dotMesh.instanceColor) this._dotMesh.instanceColor.needsUpdate = true;
    this._dotAnchors[idx] = vKey ? { vKey } : (chunk ? { chunk } : null);
    return true;
  }

  sprayOnce(continuous = false) {
    if (!this.vw || !this.camera) return false;
    const origin = this.camera.position;
    const dir = this._tmpDir;
    this.camera.getWorldDirection(dir);

    const hit = this._probeSprayTarget(origin, dir, 12.0);
    const hex = this.getActiveHex();
    const side = BRUSH_SIZES[this.brushIdx].radius;

    // Namlu püskürtme sis partikülü
    if (this.ps?.emit && this.hw?._handWorld && (!continuous || Math.random() < 0.35)) {
      const muz = this.hw._handWorld({ x: 0.24, y: -0.20, z: -0.78 });
      const mistPt = hit ? hit.point.clone().lerp(muz, 0.22) : muz.clone().addScaledVector(dir, 1.1);
      this.ps.emit(mistPt, 1, hex, 0.42);
    }

    if (!hit) {
      this._lastStrokePt = null;
      this._lastStrokeNorm = null;
      return false;
    }

    const pt = hit.point;
    let painted = 0;
    const stampFn = (pos) => hit.car
      ? this._stampCarDot(hit.car, pos, hit.normal, side, hex)
      : this._stampDot(pos, hit.normal, side, hex, hit.vKey || null, hit.chunk || null);
    const sameSurf = continuous && this._lastStrokePt && this._lastStrokeNorm &&
      this._lastStrokeCar === (hit.car || null) &&
      this._lastStrokeNorm.dot(hit.normal) > 0.82;

    if (sameSurf) {
      const d = pt.distanceTo(this._lastStrokePt);
      if (d <= side * 0.35) return false; // aynı yerde dururken gereksiz üst üste basma
      if (d < 8.0) {
        const step = Math.max(side * 0.42, 0.035);
        const steps = Math.min(64, Math.ceil(d / step));
        for (let i = 1; i <= steps; i++) {
          const t = i / steps;
          const ip = new THREE.Vector3().lerpVectors(this._lastStrokePt, pt, t);
          if (stampFn(ip)) painted++;
        }
      } else {
        if (stampFn(pt)) painted++;
      }
    } else {
      if (stampFn(pt)) painted++;
    }

    this._lastStrokePt = pt.clone();
    this._lastStrokeNorm = hit.normal.clone();
    this._lastStrokeCar = hit.car || null;

    if (!hit.car && this.vw.microVoxels?.paintInSphere) {
      painted += this.vw.microVoxels.paintInSphere(pt, side * 0.65, hex);
    }
    if (!hit.car && this.vw.collapse?.paintChunkAt) {
      painted += this.vw.collapse.paintChunkAt(pt, side * 0.65, hex);
    }

    if (painted > 0 && this.ps?.emit && (!continuous || Math.random() < 0.4)) {
      this.ps.emit(pt, 1, hex, 0.35);
    }
    return painted > 0;
  }

  update(dt, fireHeld = false, swayX = 0, swayY = 0, drop = 0) {
    // Kırılan duvar/voksel varsa üstündeki boya noktasını gizle
    if (this._dotMesh && this._dotCount > 0 && this.vw?.voxels) {
      this._pruneTimer += dt;
      if (this._pruneTimer >= 0.08) {
        this._pruneTimer = 0;
        let dirty = false;
        const batch = Math.min(240, this._dotCount);
        for (let i = 0; i < batch; i++) {
          const idx = (this._pruneCursor + i) % this._dotCount;
          const anc = this._dotAnchors[idx];
          if (!anc) continue;
          const dead = anc.vKey ? !this.vw.voxels.get(anc.vKey)?.active : (anc.chunk && !anc.chunk.active);
          if (dead) {
            this._dotAnchors[idx] = null;
            this._tmpMat.makeScale(0, 0, 0);
            this._dotMesh.setMatrixAt(idx, this._tmpMat);
            dirty = true;
          }
        }
        this._pruneCursor = (this._pruneCursor + batch) % this._dotCount;
        if (dirty) this._dotMesh.instanceMatrix.needsUpdate = true;
      }
    }

    if (!this.active) return;

    if (SPRAY_PALETTE[this.colorIdx].rainbow) {
      this.rainbowHue = (this.rainbowHue + dt * 0.55) % 1;
      const hex = this.getActiveHex();
      if (this.paintLiquidMat) this.paintLiquidMat.color.setHex(hex);
      if (this.colorRingMat) this.colorRingMat.color.setHex(hex);
      if (this.nozzleGlowMat) this.nozzleGlowMat.color.setHex(hex);
    }

    const firing = !!fireHeld;
    this.triggerPull += ((firing ? 1 : 0) - this.triggerPull) * Math.min(1, dt * 16);

    if (this.model) {
      const vib = firing ? (Math.random() - 0.5) * 0.004 : 0;
      this.model.position.set(0.24 + swayX + vib, -0.20 - swayY - drop + vib, -0.52);
      this.model.rotation.set(firing ? -0.03 : 0, 0, 0);
    }
    if (this.triggerMesh) {
      this.triggerMesh.rotation.x = -0.22 + this.triggerPull * 0.35;
    }
    if (this.nozzleGlowMat) {
      this.nozzleGlowMat.opacity = firing ? 0.42 : 0.0;
    }

    if (firing) {
      // Hızlı koşarken bile hiç boşluk kalmasın diye her kare sürekli aradeğerlemeli boya!
      this.sprayOnce(true);
      this.soundTimer -= dt;
      if (this.soundTimer <= 0) {
        this.soundTimer = 0.14;
        if (sound.playSteamHiss) sound.playSteamHiss();
        else if (sound.playWoodHit) sound.playWoodHit();
      }
    } else {
      this.sprayTimer = 0;
      this._lastStrokePt = null;
      this._lastStrokeNorm = null;
    }
  }
}
