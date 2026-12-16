import * as THREE from 'three';
import { sound } from './audio.js';

const SW_CACHE = { geo: {}, mat: {} };
function _swGeo(k, fn) { return SW_CACHE.geo[k] || (SW_CACHE.geo[k] = fn()); }
function _swMat(k, fn) { return SW_CACHE.mat[k] || (SW_CACHE.mat[k] = fn()); }

export class LightSwitchManager {
  constructor(scene, voxelWorld) {
    this.scene = scene;
    this.vw = voxelWorld;
    this.switches = [];
    this._audioCtx = null;
  }

  // Duvara monte elektrik ışık anahtarı ekler
  // x, y, z: anahtar konumu (metre)
  // rotY: yönü
  // opts: { name, lamps: [{ x, y, z, rodLen, voxelCoords }], initialOn, luxury, style }
  addSwitch(x, y, z, rotY = 0, opts = {}) {
    const group = new THREE.Group();
    const isLuxury = !!(opts.luxury || opts.style === 'luxury');

    const plateGeo = _swGeo('plate', () => new THREE.BoxGeometry(0.12, 0.16, 0.016));
    const plateMat = _swMat(isLuxury ? 'plateLux' : 'plateStd', () => new THREE.MeshStandardMaterial({
      color: isLuxury ? 0xd4af37 : 0xf8fafc,
      roughness: isLuxury ? 0.2 : 0.25,
      metalness: isLuxury ? 0.85 : 0.05
    }));
    const plate = new THREE.Mesh(plateGeo, plateMat);
    group.add(plate);

    const slotGeo = _swGeo('slot', () => new THREE.BoxGeometry(0.064, 0.096, 0.018));
    const slotMat = _swMat(isLuxury ? 'slotLux' : 'slotStd', () => new THREE.MeshStandardMaterial({
      color: isLuxury ? 0x0f172a : 0x94a3b8,
      roughness: isLuxury ? 0.1 : 0.4,
      metalness: isLuxury ? 0.9 : 0.1
    }));
    group.add(new THREE.Mesh(slotGeo, slotMat));

    const rockerGeo = _swGeo('rocker', () => new THREE.BoxGeometry(0.048, 0.076, 0.022));
    const rockerMat = _swMat(isLuxury ? 'rockLux' : 'rockStd', () => new THREE.MeshStandardMaterial({
      color: isLuxury ? 0xfacc15 : 0xffffff,
      roughness: isLuxury ? 0.15 : 0.2,
      metalness: isLuxury ? 0.8 : 0.1
    }));
    const rocker = new THREE.Mesh(rockerGeo, rockerMat);
    rocker.position.set(0, 0, 0.008);
    group.add(rocker);

    const indGeo = _swGeo('ind', () => new THREE.BoxGeometry(0.012, 0.012, 0.024));
    const indMat = new THREE.MeshBasicMaterial({ color: isLuxury ? 0x38bdf8 : 0x22c55e });
    const indicator = new THREE.Mesh(indGeo, indMat);
    indicator.position.set(0, 0.024, 0.012);
    group.add(indicator);

    group.position.set(x, y, z);
    group.rotation.y = rotY;
    group.traverse(c => { if (c !== rocker) { c.matrixAutoUpdate = false; c.updateMatrix(); } });
    group.matrixAutoUpdate = false;
    group.updateMatrix();
    group.updateMatrixWorld(true);
    this.scene.add(group);
    if (this.vw?.decor) this.vw.decor.push(group);

    // Bağlı tavan lambaları ve dinamik ışıklar (PointLight)
    const pointLights = [];
    const lampMeshes = [];

    if (opts.pointLights && Array.isArray(opts.pointLights)) {
      pointLights.push(...opts.pointLights);
    }

    const lampPositions = opts.lamps || [];
    for (const lp of lampPositions) {
      const lampG = new THREE.Group();

      const rodLen = lp.rodLen || 0.45;
      const rodKey = `rod_${rodLen.toFixed(2)}`;
      const rodGeo = _swGeo(rodKey, () => new THREE.CylinderGeometry(0.014, 0.014, rodLen, 6));
      const rodMat = _swMat('rod', () => new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8 }));
      const rod = new THREE.Mesh(rodGeo, rodMat);
      rod.position.y = rodLen / 2;

      const shadeGeo = _swGeo('shade', () => new THREE.CylinderGeometry(0.14, 0.28, 0.18, 10));
      const shCol = lp.shadeColor || 0x334155;
      const shadeMat = _swMat(`sh_${shCol}`, () => new THREE.MeshStandardMaterial({
        color: shCol,
        roughness: 0.3,
        metalness: 0.6
      }));
      const shade = new THREE.Mesh(shadeGeo, shadeMat);

      const bulbGeo = _swGeo('bulb', () => new THREE.SphereGeometry(0.09, 8, 6));
      const bulbMat = new THREE.MeshStandardMaterial({
        color: 0xfffbeb,
        emissive: 0xffedd5,
        emissiveIntensity: 1.2,
        roughness: 0.1
      });
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.y = -0.07;

      lampG.add(rod, shade, bulb);
      lampG.position.set(lp.x, lp.y, lp.z);
      lampG.traverse(c => { c.matrixAutoUpdate = false; c.updateMatrix(); });
      lampG.matrixAutoUpdate = false;
      lampG.updateMatrix();
      lampG.updateMatrixWorld(true);
      this.scene.add(lampG);
      if (this.vw?.decor) this.vw.decor.push(lampG);

      // Gerçek 3D Işık Kaynağı (Dinamik PointLight — uzaktayken GPU yükü olmaması için mesafe kontrollü)
      const maxIntensity = opts.intensity || 1.85;
      const pl = new THREE.PointLight(opts.color || 0xffedd5, maxIntensity, opts.distance || 15, 1.6);
      pl.position.set(lp.x, lp.y - 0.18, lp.z);
      pl._baseIntensity = maxIntensity;
      this.scene.add(pl);
      pointLights.push(pl);

      lampMeshes.push({
        group: lampG,
        pos: new THREE.Vector3(lp.x, lp.y - 0.08, lp.z),
        bulb,
        bulbMat,
        pointLight: pl,
        broken: false,
        voxelCoords: lp.voxelCoords || []
      });
    }

    const sw = {
      id: this.switches.length + 1,
      group,
      rocker,
      indicator,
      indMat,
      pos: new THREE.Vector3(x, y, z),
      half: new THREE.Vector3(0.18, 0.22, 0.18),
      on: opts.initialOn !== false,
      pointLights,
      lampMeshes,
      rotY
    };

    this.switches.push(sw);
    this._updateVisuals(sw);
    return sw;
  }

  _updateVisuals(sw, camPos = null) {
    // Tuş pozisyonu (açıkken yukarı eğik, kapalıyken aşağı eğik)
    sw.rocker.rotation.x = sw.on ? 0.24 : -0.24;
    sw.rocker.updateMatrix();
    sw.group.updateMatrixWorld(true);
    sw.indMat.color.setHex(sw.on ? 0x22c55e : 0xef4444);

    let nearPlayer = true;
    if (camPos) {
      nearPlayer = ((sw.pos.x - camPos.x) ** 2 + (sw.pos.z - camPos.z) ** 2) <= 729; // <= 27m
    }
    const showRealLight = sw.on && nearPlayer;

    for (const lm of sw.lampMeshes) {
      const intact = !lm.broken;
      if (lm.bulbMat) {
        lm.bulbMat.emissive.setHex((sw.on && intact) ? 0xffedd5 : 0x1e293b);
        lm.bulbMat.emissiveIntensity = (sw.on && intact) ? 1.25 : 0.0;
        lm.bulbMat.color.setHex((sw.on && intact) ? 0xfffbeb : 0x334155);
      }
      if (lm.pointLight) {
        lm.pointLight.intensity = (showRealLight && intact) ? (lm.pointLight._baseIntensity || 1.85) : 0.0;
      }
      if (lm.voxelCoords && this.vw && this.vw.voxels) {
        for (const [vx, vy, vz] of lm.voxelCoords) {
          const v = this.vw.voxels.get(`${vx},${vy},${vz}`);
          if (v) v.active = sw.on && intact;
        }
      }
    }
    for (const pl of sw.pointLights) {
      if (!sw.lampMeshes.some(lm => lm.pointLight === pl)) {
        pl.intensity = showRealLight ? (pl._baseIntensity || 1.85) : 0.0;
      }
    }
  }

  // Akşamları daire lambalarını otomatik yak + uzaktaki PointLight'ları kapatarak sıfır kasma sağla
  update(camPos, dayAmt = 1.0) {
    if (!this.switches.length) return;
    const evening = dayAmt < 0.65;
    if (evening && !this._eveningApplied) {
      this._eveningApplied = true;
      for (const sw of this.switches) {
        if (!sw._userToggled) sw.on = true;
      }
    } else if (!evening && this._eveningApplied) {
      this._eveningApplied = false;
    }
    for (let i = 0; i < this.switches.length; i++) {
      this._updateVisuals(this.switches[i], camPos);
    }
  }

  rayHitLamp(origin, dir, maxDist = 45) {
    if (!origin || !dir || !this.switches.length) return null;
    let best = null, bestT = maxDist;
    for (const sw of this.switches) {
      for (const lm of sw.lampMeshes) {
        if (lm.broken || !lm.pos) continue;
        const ox = origin.x - lm.pos.x, oy = origin.y - lm.pos.y, oz = origin.z - lm.pos.z;
        const b = ox * dir.x + oy * dir.y + oz * dir.z;
        const r = 0.36;
        const c = ox * ox + oy * oy + oz * oz - r * r;
        const disc = b * b - c;
        if (disc < 0) continue;
        const t = -b - Math.sqrt(disc);
        if (t > 0.05 && t < bestT) {
          bestT = t;
          best = { sw, lamp: lm, dist: t, point: new THREE.Vector3().copy(origin).addScaledVector(dir, t) };
        }
      }
    }
    return best;
  }

  breakLamp(lm, sw = null) {
    if (!lm || lm.broken) return false;
    lm.broken = true;
    if (lm.bulb) lm.bulb.visible = false;
    if (lm.pointLight) lm.pointLight.intensity = 0;
    if (this.vw?.particleSystem?.createSpark) this.vw.particleSystem.createSpark(lm.pos);
    if (sound.playGlassBreak) sound.playGlassBreak();
    if (sw) this._updateVisuals(sw);
    return true;
  }

  damageLampAt(pos, radius = 1.6) {
    if (!pos || !this.switches.length) return false;
    let hit = false;
    const r2 = radius * radius;
    for (const sw of this.switches) {
      for (const lm of sw.lampMeshes) {
        if (lm.broken || !lm.pos) continue;
        if (lm.pos.distanceToSquared(pos) <= r2) {
          this.breakLamp(lm, sw);
          hit = true;
        }
      }
    }
    return hit;
  }

  // Mekanik ışık anahtarı tıklama sesi (Kullanıcı talebiyle kaldırıldı)
  _playClickSound() {}

  _rayAabb(o, d, p, h) {
    let tmin = 0, tmax = 1e9;
    for (const a of ['x', 'y', 'z']) {
      const lo = p.pos[a] - h[a] - 0.12, hi = p.pos[a] + h[a] + 0.12;
      if (Math.abs(d[a]) < 1e-9) {
        if (o[a] < lo || o[a] > hi) return -1;
        continue;
      }
      let t1 = (lo - o[a]) / d[a], t2 = (hi - o[a]) / d[a];
      if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return -1;
    }
    return tmin;
  }

  // Oyuncunun kamerası bir ışık anahtarına bakıyor mu?
  pick(camera, reach = 3.6) {
    const o = camera.position, d = new THREE.Vector3();
    camera.getWorldDirection(d);
    let best = null;
    for (const sw of this.switches) {
      const t = this._rayAabb(o, d, sw, sw.half);
      if (t >= 0 && t <= reach && (!best || t < best.dist)) {
        best = { switch: sw, dist: t };
      }
    }
    return best;
  }

  aim(camera) {
    return !!this.pick(camera);
  }

  toggle(sw) {
    if (!sw) return false;
    sw._userToggled = true;
    sw.on = !sw.on;
    this._updateVisuals(sw);
    this._playClickSound();
    return sw.on;
  }

  addCeilingLamp(x, y, z, color = 0xfef08a, distance = 12) {
    return this.addSwitch(x + 1.6, 1.45, z, 0, {
      color,
      distance,
      initialOn: true,
      lamps: [{ x, y, z, rodLen: 0.45 }]
    });
  }
}
