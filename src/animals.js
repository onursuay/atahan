import * as THREE from 'three';
import { sound } from './audio.js';
import { onRoadFast, U } from './cityplan.js';
import { VOXEL_SIZE } from './config.js';

// ── Hayvan navigasyon yardımcıları: binalardan geçmez, kaldırımda yürür, araba görünce kaldırıma kaçar, silah sesinde kaçar ──
function _isBlocked(vw, x, y, z, hw = 0.36) {
  if (!vw) return false;
  const t = vw.terrain;
  if (t) {
    if (!t.isLand(x, z)) return true;
    const gy = t.heightAt(x, z);
    if (!Number.isFinite(gy)) return true;
    if (y === undefined) y = gy;
  } else {
    y = y ?? 0.5;
  }
  if (vw.doors && vw.doors.blocks(x, y, z, hw, 0.9)) return true;
  const S = VOXEL_SIZE;
  const ix0 = Math.floor((x - hw) / S + 0.5), ix1 = Math.floor((x + hw) / S + 0.5);
  const iz0 = Math.floor((z - hw) / S + 0.5), iz1 = Math.floor((z + hw) / S + 0.5);
  const iy0 = Math.floor((y + 0.15) / S), iy1 = Math.floor((y + 0.95) / S);
  for (let ix = ix0; ix <= ix1; ix++) {
    for (let iy = iy0; iy <= iy1; iy++) {
      for (let iz = iz0; iz <= iz1; iz++) {
        const v = vw.voxels.get(`${ix},${iy},${iz}`);
        if (v && v.active) return true;
      }
    }
  }
  return false;
}

function _isRoad(vw, x, z) {
  if (onRoadFast(x / U, z / U, 0.35)) return true;
  const t = vw?.terrain;
  if (t && t.bounds && t.land) {
    const idx = t.cellIndex(x, z);
    if (idx >= 0 && t.land[idx] === 1) {
      const matObj = t.matList[t.matIdx[idx]];
      if (matObj && matObj.name && matObj.name.startsWith('Asfalt')) return true;
    }
  }
  return false;
}

function _isSidewalk(vw, x, z) {
  const t = vw?.terrain;
  if (!t || !t.bounds || !t.land) return false;
  const idx = t.cellIndex(x, z);
  if (idx < 0 || t.land[idx] !== 1) return false;
  const matObj = t.matList[t.matIdx[idx]];
  return !!(matObj && (matObj.id === 99 || matObj.name === 'Kaldırım'));
}

function _nearestSidewalkDir(vw, x, y, z) {
  let bestAng = null, bestScore = 1e9;
  for (let a = 0; a < 12; a++) {
    const ang = (a / 12) * Math.PI * 2;
    const sx = Math.sin(ang), sz = Math.cos(ang);
    for (const dist of [1.5, 3.0, 5.0, 7.5, 10.0]) {
      const tx = x + sx * dist, tz = z + sz * dist;
      if (_isBlocked(vw, tx, y, tz, 0.35)) break;
      if (!_isRoad(vw, tx, tz)) {
        const score = dist - (_isSidewalk(vw, tx, tz) ? 1.2 : 0);
        if (score < bestScore) { bestScore = score; bestAng = ang; }
        break;
      }
    }
  }
  return bestAng;
}

function _approachingCarThreat(vw, x, z) {
  const cars = vw?.cars?.cars;
  if (!cars) return null;
  let best = null, bd = 24;
  for (const c of cars) {
    if (c.state === 'wreck' || Math.abs(c.speed) < 0.8) continue;
    const dx = x - c.pos.x, dz = z - c.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > bd) continue;
    const ahead = (dx * c.fwd.x + dz * c.fwd.z) * Math.sign(c.speed || 1);
    const lat = Math.abs(-dx * c.fwd.z + dz * c.fwd.x);
    if (ahead > -1.5 && lat < (c.T?.wid || 2) + 2.8) {
      bd = d;
      best = c;
    }
  }
  return best;
}

function _pickSafeHeading(vw, x, y, z, desiredHeading, allowRoad = false) {
  const angles = [0, 0.45, -0.45, 0.9, -0.9, 1.35, -1.35, 1.85, -1.85, 2.4, -2.4, Math.PI];
  let best = null, bestScore = -1e9;
  for (const off of angles) {
    const h = desiredHeading + off;
    const sx = Math.sin(h), sz = Math.cos(h);
    const nx1 = x + sx * 0.85, nz1 = z + sz * 0.85;
    const nx2 = x + sx * 1.9, nz2 = z + sz * 1.9;
    if (_isBlocked(vw, nx1, y, nz1, 0.34) || _isBlocked(vw, nx2, y, nz2, 0.34)) continue;
    const onRd = _isRoad(vw, nx1, nz1) || _isRoad(vw, nx2, nz2);
    if (!allowRoad && onRd) continue;
    const swBonus = _isSidewalk(vw, nx2, nz2) ? 1.5 : 0;
    const score = Math.cos(off) * 2.0 + swBonus - (onRd ? 10 : 0);
    if (score > bestScore) { bestScore = score; best = h; }
  }
  return best;
}

// ─────────────────────────────────────────────────────────────────────────────
// KÖPEKLER: voxel (küp) modelli köpekler.
//  • Tasmalı köpek: sahibi bir NPC'dir; sahibin ön-yanında trot yapar, kuyruğunu sallar, tasma sahibin elinden köpeğin tasmasına uzanan ince bir çizgidir.
//    Sahibi vurulursa tasma düşer, köpek serbest kalıp başıboş dolaşır.
//  • Serbest köpek (köpek parkı): sınırlı bölgede rastgele dolaşır, ara sıra koşar, durup etrafı koklar.
// Köpekler yere basar (sahibin ayak yüksekliği ya da bölge yüksekliği); çarpışma denetimi basittir (voxel içine girerse sahibini izlemeye devam eder).
// ─────────────────────────────────────────────────────────────────────────────
const COATS = [[0x8b5a2b, 0x5b3a1a], [0x111111, 0x2b2b2b], [0xf5f5f4, 0xd6d3d1], [0xd4a017, 0xa16207], [0x6b7280, 0x374151], [0xc08457, 0xf5e6d0]];
const mat = (c) => new THREE.MeshLambertMaterial({ color: c });
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

export function makeDog(coat = COATS[Math.floor(Math.random() * COATS.length)]) {
  const [main, dark] = coat, g = new THREE.Group();
  const add = (geo, color, x, y, z, parent = g) => { const m = new THREE.Mesh(geo, mat(color)); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  const body = add(box(0.3, 0.3, 0.72), main, 0, 0.46, 0);
  add(box(0.32, 0.12, 0.3), dark, 0, 0.55, 0.12);                          // sırt lekesi
  const head = new THREE.Group(); head.position.set(0, 0.64, 0.42); g.add(head);
  add(box(0.24, 0.24, 0.26), main, 0, 0, 0.04, head);
  add(box(0.14, 0.12, 0.16), dark, 0, -0.05, 0.22, head);                  // burun-ağız
  add(box(0.04, 0.04, 0.03), 0x050505, 0, 0.0, 0.31, head);
  add(box(0.07, 0.14, 0.07), dark, -0.14, 0.06, 0.0, head); add(box(0.07, 0.14, 0.07), dark, 0.14, 0.06, 0.0, head);   // kulaklar
  add(box(0.04, 0.04, 0.02), 0x050505, -0.07, 0.04, 0.17, head); add(box(0.04, 0.04, 0.02), 0x050505, 0.07, 0.04, 0.17, head);   // gözler
  const tail = new THREE.Group(); tail.position.set(0, 0.56, -0.38); g.add(tail); add(box(0.07, 0.07, 0.28), dark, 0, 0.1, -0.1, tail); tail.rotation.x = -0.6;
  const legs = [[-0.11, 0.3], [0.11, 0.3], [-0.11, -0.3], [0.11, -0.3]].map(([x, z]) => { const l = new THREE.Group(); l.position.set(x, 0.32, z); g.add(l); add(box(0.09, 0.32, 0.09), dark, 0, -0.16, 0, l); return l; });
  const collar = add(box(0.26, 0.07, 0.1), 0xdc2626, 0, 0.0, 0.0, head); collar.position.set(0, -0.14, -0.06);
  return { g, body, head, tail, legs, collar };
}

export class DogManager {
  constructor(scene) { this.scene = scene; this.dogs = []; }

  clear() { for (const d of this.dogs) { this.scene.remove(d.m.g); if (d.leash) this.scene.remove(d.leash); } this.dogs = []; }

  alertGunshot(origin) {
    if (!origin) return;
    for (const d of this.dogs) {
      const dist = Math.hypot(d.x - origin.x, d.z - origin.z);
      if (dist <= 50) {
        d.fleeT = 7.5 + Math.random() * 3.5;
        d.fleeFrom = { x: origin.x, z: origin.z };
        d.idle = 0;
      }
    }
  }

  // Tasmalı köpek: owner = NPC kaydı (npc.js). Sahibin elinden köpeğe tasma çizilir.
  addLeashed(owner, ownerScale = 1.6) {
    const m = makeDog();
    const lg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const leash = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0x1f2937 }));
    leash.frustumCulled = false;
    m.g.position.set(owner.x + 0.9, owner.y, owner.z + 0.9);
    this.scene.add(m.g, leash);
    const d = { m, owner, leash, scale: ownerScale, x: owner.x + 0.9, z: owner.z + 0.9, y: owner.y, heading: 0, speed: 0, t: 0, free: false, fleeT: 0, fleeFrom: null };
    this.dogs.push(d); return d;
  }

  // Serbest köpek (köpek parkı / kaldırım): bounds {minX,maxX,minZ,maxZ}, y zemin
  addFree(x, y, z, bounds) {
    const m = makeDog();
    m.g.position.set(x, y, z); this.scene.add(m.g);
    const d = { m, owner: null, leash: null, x, y, z, bounds, heading: Math.random() * 6.28, speed: 0, t: 0, idle: Math.random() * 2, free: true, run: false, tt: 2 + Math.random() * 3, fleeT: 0, fleeFrom: null };
    this.dogs.push(d); return d;
  }

  update(dt, playerPos, aliveNpcs, vw = null) {
    const terrain = vw?.terrain;
    for (const d of this.dogs) {
      const near = Math.hypot(d.x - playerPos.x, d.z - playerPos.z) < 130;
      d.m.g.visible = near; if (d.leash) d.leash.visible = near;
      if (!near) { if (!d.free && d.owner) { d.x = d.owner.x + 0.9; d.z = d.owner.z + 0.9; d.y = d.owner.y; } continue; }
      d.t += dt;
      if (d.fleeT > 0) d.fleeT = Math.max(0, d.fleeT - dt);

      if (!d.free && (!d.owner || d.owner.dead || (aliveNpcs && aliveNpcs.has && !aliveNpcs.has(d.owner)))) {
        if (d.leash) { this.scene.remove(d.leash); d.leash = null; }
        d.free = true; d.owner = null; d.bounds = null; d.tt = 3; d.idle = 0;
      }

      const onRd = vw ? _isRoad(vw, d.x, d.z) : false;
      const carThreat = vw ? _approachingCarThreat(vw, d.x, d.z) : null;

      let tx, tz, want = 0;
      if (onRd && (carThreat || d.free)) {
        // Öncelik 1: Yoldaysa ve araba geliyorsa (veya serbestse) hemen kaldırıma koş!
        const swAng = _nearestSidewalkDir(vw, d.x, d.y, d.z);
        if (swAng !== null) d.heading = swAng;
        want = carThreat ? 6.4 : 4.2;
        tx = d.x + Math.sin(d.heading) * 3;
        tz = d.z + Math.cos(d.heading) * 3;
      } else if (d.fleeT > 0 && d.fleeFrom) {
        // Öncelik 2: Silah sesinden kaldırım boyunca kaç!
        const away = Math.atan2(d.x - d.fleeFrom.x, d.z - d.fleeFrom.z);
        const safe = _pickSafeHeading(vw, d.x, d.y, d.z, away, false);
        if (safe !== null) d.heading = safe;
        want = 6.0;
        tx = d.x + Math.sin(d.heading) * 3;
        tz = d.z + Math.cos(d.heading) * 3;
      } else if (!d.free) {
        const o = d.owner, fx = Math.sin(o.heading), fz = Math.cos(o.heading), rx = fz, rz = -fx;
        tx = o.x + fx * 1.5 * d.scale * 0.6 + rx * 0.95; tz = o.z + fz * 1.5 * d.scale * 0.6 + rz * 0.95;
        const dist = Math.hypot(tx - d.x, tz - d.z);
        want = dist > 0.25 ? Math.min(4.2, 1.2 + dist * 3) : 0;
        d.y += (o.y - d.y) * Math.min(1, dt * 12);
        if (dist > 7 && !_isBlocked(vw, tx, d.y, tz, 0.3)) { d.x = tx; d.z = tz; }
      } else {
        d.tt -= dt;
        if (d.tt <= 0) {
          d.tt = 1.5 + Math.random() * 4;
          const r = Math.random();
          d.run = r < 0.28;
          d.idle = r > 0.68 ? 1 + Math.random() * 2 : 0;
          d.heading += (Math.random() - 0.5) * 2.4;
        }
        want = d.idle > 0 ? 0 : d.run ? 3.8 : 1.7;
        d.idle -= dt;
        const b = d.bounds;
        if (b && (d.x < b.minX + 1 || d.x > b.maxX - 1 || d.z < b.minZ + 1 || d.z > b.maxZ - 1)) {
          d.heading = Math.atan2((b.minX + b.maxX) / 2 - d.x, (b.minZ + b.maxZ) / 2 - d.z) + (Math.random() - 0.5) * 0.6;
        }
        const safe = vw ? _pickSafeHeading(vw, d.x, d.y, d.z, d.heading, false) : d.heading;
        if (safe !== null) d.heading = safe;
        else want = 0;
        tx = d.x + Math.sin(d.heading) * 3;
        tz = d.z + Math.cos(d.heading) * 3;
      }

      const want2 = Math.atan2(tx - d.x, tz - d.z), err = Math.atan2(Math.sin(want2 - d.heading), Math.cos(want2 - d.heading));
      if (want > 0) d.heading += err * Math.min(1, dt * 8);
      d.speed += (want - d.speed) * Math.min(1, dt * 6);

      const nx = d.x + Math.sin(d.heading) * d.speed * dt;
      const nz = d.z + Math.cos(d.heading) * d.speed * dt;
      // Bina / duvar / yola girme çarpışma kontrolü
      const allowRoadStep = (onRd && !!carThreat) || (!d.free && !!d.owner);
      if (!vw || (!_isBlocked(vw, nx, d.y, nz, 0.34) && (allowRoadStep || !_isRoad(vw, nx, nz)))) {
        d.x = nx; d.z = nz;
      } else {
        const alt = _pickSafeHeading(vw, d.x, d.y, d.z, d.heading + 1.1, allowRoadStep);
        if (alt !== null) d.heading = alt;
        else d.speed = 0;
      }
      if (terrain && d.free) {
        const gy = terrain.heightAt(d.x, d.z);
        if (Number.isFinite(gy)) d.y += (gy - d.y) * Math.min(1, dt * 14);
      }

      const ph = d.t * (6 + d.speed * 2.2), amp = Math.min(0.9, d.speed * 0.28);
      const L = d.m.legs; L[0].rotation.x = Math.sin(ph) * amp; L[3].rotation.x = Math.sin(ph) * amp; L[1].rotation.x = -Math.sin(ph) * amp; L[2].rotation.x = -Math.sin(ph) * amp;
      d.m.tail.rotation.z = Math.sin(d.t * 14) * (0.5 + d.speed * 0.1);
      d.m.head.rotation.x = d.speed < 0.3 ? 0.35 + Math.sin(d.t * 1.7) * 0.15 : 0.05;
      d.m.g.position.set(d.x, d.y + Math.abs(Math.sin(ph)) * 0.04 * Math.min(1, d.speed), d.z); d.m.g.rotation.y = d.heading;
      if (d.leash) {
        const o = d.owner, a = d.leash.geometry.attributes.position, hx = o.x + Math.cos(o.heading) * 0.35 * d.scale, hz = o.z - Math.sin(o.heading) * 0.35 * d.scale;
        a.setXYZ(0, hx, o.y + 0.7 * d.scale, hz);
        a.setXYZ(1, d.x + Math.sin(d.heading) * 0.42, d.y + 0.52, d.z + Math.cos(d.heading) * 0.42);
        a.needsUpdate = true;
      }
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// KEDİLER: Market önündeki sevimli kediler (yatan, yürüyen ve maskot kedi).
// ─────────────────────────────────────────────────────────────────────────────
export function makeCat(coat = 0) {
  const colors = [
    [0xf97316, 0xffedd5], // Sarman (Orange tabby)
    [0x18181b, 0xf8fafc], // Siyah-Beyaz (Tuxedo)
    [0x78350f, 0xfde047]  // Alacalı (Calico)
  ][coat % 3];
  const [mainCol, whiteCol] = colors;
  const g = new THREE.Group();
  const add = (geo, color, x, y, z, parent = g) => {
    const m = new THREE.Mesh(geo, mat(color));
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  const body = add(box(0.22, 0.2, 0.44), mainCol, 0, 0.24, 0);
  add(box(0.18, 0.08, 0.3), whiteCol, 0, 0.18, 0.04); // göğüs

  const head = new THREE.Group();
  head.position.set(0, 0.36, 0.24);
  g.add(head);
  add(box(0.2, 0.18, 0.18), mainCol, 0, 0, 0, head);
  add(box(0.1, 0.08, 0.08), 0xfca5a5, 0, -0.03, 0.1, head); // pembe burun
  add(box(0.04, 0.04, 0.02), 0x15803d, -0.06, 0.03, 0.09, head); // gözler
  add(box(0.04, 0.04, 0.02), 0x15803d, 0.06, 0.03, 0.09, head);
  // Kulaklar
  add(box(0.05, 0.08, 0.04), mainCol, -0.07, 0.12, -0.02, head);
  add(box(0.05, 0.08, 0.04), mainCol, 0.07, 0.12, -0.02, head);
  add(box(0.03, 0.05, 0.02), 0xfca5a5, -0.07, 0.11, 0.0, head);
  add(box(0.03, 0.05, 0.02), 0xfca5a5, 0.07, 0.11, 0.0, head);

  const tail = new THREE.Group();
  tail.position.set(0, 0.3, -0.22);
  g.add(tail);
  add(box(0.05, 0.05, 0.28), mainCol, 0, 0.08, -0.1, tail);
  tail.rotation.x = 0.5;

  const legs = [[-0.08, 0.16], [0.08, 0.16], [-0.08, -0.16], [0.08, -0.16]].map(([x, z]) => {
    const l = new THREE.Group();
    l.position.set(x, 0.16, z);
    g.add(l);
    add(box(0.06, 0.16, 0.06), mainCol, 0, -0.08, 0, l);
    add(box(0.07, 0.04, 0.07), whiteCol, 0, -0.14, 0.01, l);
    return l;
  });

  return { g, body, head, tail, legs };
}

export class CatManager {
  constructor(scene) {
    this.scene = scene;
    this.cats = [];
    this.bowls = [];
  }

  clear() {
    for (const c of this.cats) this.scene.remove(c.m.g);
    for (const b of this.bowls) this.scene.remove(b);
    this.cats = [];
    this.bowls = [];
  }

  alertGunshot(origin) {
    if (!origin) return;
    for (const cat of this.cats) {
      const dist = Math.hypot(cat.x - origin.x, cat.z - origin.z);
      if (dist <= 48 && cat.type !== 'mascot') {
        cat.fleeT = 7 + Math.random() * 4;
        cat.fleeFrom = { x: origin.x, z: origin.z };
        if (cat.type === 'sleeping') {
          cat.type = 'walking';
          cat.m.body.scale.set(1, 1, 1);
          cat.m.head.position.set(0, 0.36, 0.24);
          cat.m.head.rotation.set(0, 0, 0);
          cat.m.legs.forEach(l => l.scale.set(1, 1, 1));
        }
      }
    }
  }

  addStaticCat(x, y, z, yaw = 0) {
    const m = makeCat(1);
    m.g.position.set(x, y, z);
    m.g.rotation.y = yaw;
    this.scene.add(m.g);
    this.cats.push({ m, type: 'sleeping', x, y, z, t: 0, fleeT: 0 });
  }

  addSidewalkCat(x, y, z, coat = Math.floor(Math.random() * 3), bounds = null) {
    const m = makeCat(coat);
    m.g.position.set(x, y, z);
    this.scene.add(m.g);
    this.cats.push({
      m, type: 'walking',
      x, y, z,
      startX: x, startZ: z,
      bounds,
      heading: Math.random() * Math.PI * 2,
      speed: 0.9, t: Math.random() * 4, tt: 1.5, idle: 0, fleeT: 0, fleeFrom: null
    });
  }

  addMarketCats(mx, my, mz) {
    // 1) Yatan Kedi (Sleeping)
    const m1 = makeCat(0);
    m1.body.scale.set(1.1, 0.7, 0.9);
    m1.head.position.set(0.08, 0.16, 0.12);
    m1.head.rotation.set(-0.2, 0.4, 0.2);
    m1.tail.rotation.set(0.2, 0.5, 0);
    m1.legs.forEach(l => l.scale.set(0.8, 0.4, 0.8));
    m1.g.position.set(mx - 1.8, my, mz + 1.2);
    m1.g.rotation.y = 0.8;
    this.scene.add(m1.g);
    this.cats.push({ m: m1, type: 'sleeping', x: mx - 1.8, y: my, z: mz + 1.2, t: 0, fleeT: 0 });

    // 2) Yürüyen Kedi (Kaldırım / avlu yapay zekalı)
    const m2 = makeCat(1);
    m2.g.position.set(mx + 1.5, my, mz + 2.5);
    this.scene.add(m2.g);
    this.cats.push({
      m: m2, type: 'walking',
      x: mx + 1.5, y: my, z: mz + 2.5,
      startX: mx + 1.5, startZ: mz + 2.5,
      heading: 0, speed: 0.9, t: 0, tt: 2, idle: 0, fleeT: 0, fleeFrom: null
    });

    // 3) Maskot Kedi (Friendly Mascot)
    const m3 = makeCat(2);
    const crate = new THREE.Mesh(box(0.5, 0.35, 0.5), mat(0xa16207));
    crate.position.set(mx + 2.2, my + 0.175, mz + 0.8);
    crate.castShadow = true;
    this.scene.add(crate);
    this.bowls.push(crate);

    m3.g.position.set(mx + 2.2, my + 0.35, mz + 0.8);
    m3.g.rotation.y = -Math.PI / 2;
    this.scene.add(m3.g);
    this.cats.push({ m: m3, type: 'mascot', x: mx + 2.2, y: my + 0.35, z: mz + 0.8, t: 0, meowT: 0 });

    // Kedi Maması ve Su Kapları
    const bowlGeo = new THREE.CylinderGeometry(0.14, 0.11, 0.07, 12);
    const b1 = new THREE.Mesh(bowlGeo, mat(0xef4444));
    b1.position.set(mx - 1.2, my + 0.035, mz + 1.0);
    const kibble = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 10), mat(0x78350f));
    kibble.position.set(mx - 1.2, my + 0.065, mz + 1.0);
    this.scene.add(b1, kibble);
    this.bowls.push(b1, kibble);

    const b2 = new THREE.Mesh(bowlGeo, mat(0x3b82f6));
    b2.position.set(mx - 0.85, my + 0.035, mz + 1.0);
    const water = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 10), mat(0x38bdf8));
    water.position.set(mx - 0.85, my + 0.065, mz + 1.0);
    this.scene.add(b2, water);
    this.bowls.push(b2, water);
  }

  update(dt, playerPos, vw = null) {
    const terrain = vw?.terrain;
    for (const cat of this.cats) {
      const near = !playerPos || Math.hypot(cat.x - playerPos.x, cat.z - playerPos.z) < 120;
      cat.m.g.visible = near;
      if (!near) continue;
      cat.t += dt;
      if (cat.fleeT > 0) cat.fleeT = Math.max(0, cat.fleeT - dt);

      if (cat.type === 'sleeping') {
        cat.m.body.scale.y = 0.7 + Math.sin(cat.t * 2.2) * 0.04;
        cat.m.tail.rotation.y = 0.5 + Math.sin(cat.t * 1.8) * 0.2;
      } else if (cat.type === 'walking') {
        const onRd = vw ? _isRoad(vw, cat.x, cat.z) : false;
        const carThreat = vw ? _approachingCarThreat(vw, cat.x, cat.z) : null;
        let wantSpeed = 0.9;

        if (onRd && (carThreat || true)) {
          // Yoldaysa araba gelirken hemen kaldırıma koş!
          const swAng = _nearestSidewalkDir(vw, cat.x, cat.y, cat.z);
          if (swAng !== null) cat.heading = swAng;
          wantSpeed = carThreat ? 5.8 : 3.6;
        } else if (cat.fleeT > 0 && cat.fleeFrom) {
          // Silah sesinden kaldırım boyunca kaç (binalara girmez!)
          const away = Math.atan2(cat.x - cat.fleeFrom.x, cat.z - cat.fleeFrom.z);
          const safe = vw ? _pickSafeHeading(vw, cat.x, cat.y, cat.z, away, false) : away;
          if (safe !== null) cat.heading = safe;
          wantSpeed = 5.4;
        } else {
          cat.tt = (cat.tt || 0) - dt;
          if (cat.tt <= 0) {
            cat.tt = 1.8 + Math.random() * 3.5;
            cat.idle = Math.random() < 0.28 ? (1.0 + Math.random() * 1.5) : 0;
            cat.heading = (cat.heading || 0) + (Math.random() - 0.5) * 2.0;
          }
          if ((cat.idle || 0) > 0) {
            cat.idle -= dt;
            wantSpeed = 0;
          } else {
            wantSpeed = 1.15;
            if (vw) {
              const safe = _pickSafeHeading(vw, cat.x, cat.y, cat.z, cat.heading, false);
              if (safe !== null) cat.heading = safe;
              else wantSpeed = 0;
            }
          }
        }

        cat.speed += (wantSpeed - (cat.speed || 0)) * Math.min(1, dt * 8);
        const nx = cat.x + Math.sin(cat.heading) * cat.speed * dt;
        const nz = cat.z + Math.cos(cat.heading) * cat.speed * dt;
        if (!vw || (!_isBlocked(vw, nx, cat.y, nz, 0.25) && (onRd || !_isRoad(vw, nx, nz)))) {
          if (!cat.bounds || (nx >= cat.bounds.minX && nx <= cat.bounds.maxX && nz >= cat.bounds.minZ && nz <= cat.bounds.maxZ)) {
            cat.x = nx; cat.z = nz;
          } else {
            cat.heading = Math.atan2((cat.bounds.minX + cat.bounds.maxX) * 0.5 - cat.x, (cat.bounds.minZ + cat.bounds.maxZ) * 0.5 - cat.z);
          }
        } else {
          const alt = _pickSafeHeading(vw, cat.x, cat.y, cat.z, cat.heading + 1.2, onRd);
          if (alt !== null) cat.heading = alt;
          else cat.speed = 0;
        }
        if (terrain) {
          const gy = terrain.heightAt(cat.x, cat.z);
          if (Number.isFinite(gy)) cat.y += (gy - cat.y) * Math.min(1, dt * 14);
        }

        cat.m.g.position.set(cat.x, cat.y, cat.z);
        cat.m.g.rotation.y = cat.heading;
        const ph = cat.t * (4 + cat.speed * 3.2), amp = Math.min(0.65, cat.speed * 0.35);
        cat.m.legs[0].rotation.x = Math.sin(ph) * amp;
        cat.m.legs[3].rotation.x = Math.sin(ph) * amp;
        cat.m.legs[1].rotation.x = -Math.sin(ph) * amp;
        cat.m.legs[2].rotation.x = -Math.sin(ph) * amp;
        cat.m.tail.rotation.z = Math.sin(cat.t * 4) * 0.35;
      } else if (cat.type === 'mascot') {
        cat.m.legs[0].rotation.x = -0.6 + Math.sin(cat.t * 4) * 0.35;
        cat.m.head.rotation.y = Math.sin(cat.t * 1.5) * 0.3;
        cat.m.tail.rotation.x = 0.6 + Math.sin(cat.t * 3) * 0.2;
        cat.meowT += dt;
        if (cat.meowT > 8) {
          cat.meowT = 0;
          if (playerPos && Math.hypot(cat.x - playerPos.x, cat.z - playerPos.z) < 18) {
            sound.playMeow();
          }
        }
      }
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// ORMAN TAVŞANLARI: zıplayarak gezen, uzun kulaklı, ponpon kuyruklu voxel tavşanlar
// ─────────────────────────────────────────────────────────────────────────────
const RABBIT_COATS = [[0xf8fafc, 0xfecdd3], [0xd6d3d1, 0xf8fafc], [0xb45309, 0xfef3c7], [0x57534e, 0xd6d3d1]];

export function makeRabbit(coat = Math.floor(Math.random() * RABBIT_COATS.length)) {
  const [main, accent] = RABBIT_COATS[coat % RABBIT_COATS.length];
  const g = new THREE.Group();
  const add = (geo, color, x, y, z, parent = g) => { const m = new THREE.Mesh(geo, mat(color)); m.position.set(x, y, z); parent.add(m); return m; };
  const body = add(box(0.24, 0.22, 0.36), main, 0, 0.16, 0);
  const head = new THREE.Group(); head.position.set(0, 0.28, 0.16); g.add(head);
  add(box(0.18, 0.17, 0.18), main, 0, 0, 0.04, head);
  add(box(0.05, 0.20, 0.04), main, -0.055, 0.15, 0.0, head);
  add(box(0.05, 0.20, 0.04), main, 0.055, 0.15, 0.0, head);
  add(box(0.03, 0.14, 0.02), accent, -0.055, 0.15, 0.015, head);
  add(box(0.03, 0.14, 0.02), accent, 0.055, 0.15, 0.015, head);
  add(box(0.04, 0.03, 0.03), accent, 0, -0.01, 0.14, head);
  add(box(0.03, 0.03, 0.02), 0x050505, -0.06, 0.02, 0.12, head);
  add(box(0.03, 0.03, 0.02), 0x050505, 0.06, 0.02, 0.12, head);
  const tail = add(box(0.09, 0.09, 0.09), 0xffffff, 0, 0.18, -0.21);
  const hindL = add(box(0.08, 0.09, 0.16), main, -0.10, 0.06, -0.10);
  const hindR = add(box(0.08, 0.09, 0.16), main, 0.10, 0.06, -0.10);
  return { g, body, head, tail, hindL, hindR };
}

export class RabbitManager {
  constructor(scene) { this.scene = scene; this.rabbits = []; }
  clear() { for (const r of this.rabbits) this.scene.remove(r.m.g); this.rabbits = []; }
  alertGunshot(origin) {
    if (!origin) return;
    for (const r of this.rabbits) {
      if (Math.hypot(r.x - origin.x, r.z - origin.z) <= 50) {
        r.fleeT = 6 + Math.random() * 3;
        r.heading = Math.atan2(r.x - origin.x, r.z - origin.z);
      }
    }
  }
  addFree(x, y, z, bounds = null) {
    const m = makeRabbit();
    m.g.position.set(x, y, z);
    this.scene.add(m.g);
    this.rabbits.push({
      m, x, y, z, bounds,
      heading: Math.random() * Math.PI * 2,
      hopPhase: Math.random() * Math.PI * 2,
      t: Math.random() * 4, tt: 1 + Math.random() * 2, idle: 0, fleeT: 0
    });
  }
  update(dt, playerPos, vw = null) {
    const terrain = vw?.terrain;
    for (const r of this.rabbits) {
      const near = !playerPos || Math.hypot(r.x - playerPos.x, r.z - playerPos.z) < 120;
      r.m.g.visible = near;
      if (!near) continue;
      r.t += dt;
      if (r.fleeT > 0) r.fleeT = Math.max(0, r.fleeT - dt);
      r.tt -= dt;
      if (r.tt <= 0 && r.fleeT <= 0) {
        r.tt = 1.4 + Math.random() * 2.4;
        r.idle = Math.random() < 0.35 ? (0.8 + Math.random() * 1.4) : 0;
        r.heading += (Math.random() - 0.5) * 2.2;
      }
      let spd = 0;
      if (r.fleeT > 0) spd = 5.2;
      else if (r.idle > 0) { r.idle -= dt; spd = 0; }
      else spd = 2.1;

      let hopY = 0;
      if (spd > 0) {
        r.hopPhase += dt * (r.fleeT > 0 ? 15 : 10);
        const bounce = Math.abs(Math.sin(r.hopPhase));
        hopY = bounce * (r.fleeT > 0 ? 0.42 : 0.26);
        const nx = r.x + Math.sin(r.heading) * spd * dt;
        const nz = r.z + Math.cos(r.heading) * spd * dt;
        if ((!r.bounds || (nx >= r.bounds.minX && nx <= r.bounds.maxX && nz >= r.bounds.minZ && nz <= r.bounds.maxZ)) &&
            (!vw || !_isBlocked(vw, nx, r.y, nz, 0.2))) {
          r.x = nx; r.z = nz;
        } else {
          r.heading += Math.PI * 0.75;
        }
      }
      if (terrain) {
        const gy = terrain.heightAt(r.x, r.z);
        if (Number.isFinite(gy)) r.y = gy;
      }
      r.m.g.position.set(r.x, r.y + hopY, r.z);
      r.m.g.rotation.y = r.heading;
      r.m.head.rotation.y = Math.sin(r.t * 3.2) * 0.18;
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// ORMAN BÖCEKLERİ & KELEBEKLER: yerde yürüyen böcekler & ormanda uçuşan kelebekler
// ─────────────────────────────────────────────────────────────────────────────
export function makeBug(kind = 'butterfly') {
  const g = new THREE.Group();
  if (kind === 'butterfly' || kind === 'firefly') {
    const col = kind === 'firefly' ? 0xfacc15 : [0x38bdf8, 0xf97316, 0xf43f5e, 0xa855f7][Math.floor(Math.random() * 4)];
    const body = new THREE.Mesh(box(0.04, 0.04, 0.14), mat(0x1c1917));
    const wingL = new THREE.Mesh(box(0.14, 0.015, 0.16), mat(col));
    wingL.position.set(-0.08, 0.01, 0);
    const wingR = new THREE.Mesh(box(0.14, 0.015, 0.16), mat(col));
    wingR.position.set(0.08, 0.01, 0);
    g.add(body, wingL, wingR);
    return { g, wingL, wingR, kind };
  }
  const shellCol = kind === 'ladybug' ? 0xdc2626 : 0x059669;
  const shell = new THREE.Mesh(box(0.12, 0.06, 0.16), mat(shellCol));
  shell.position.y = 0.04;
  const head = new THREE.Mesh(box(0.08, 0.05, 0.06), mat(0x09090b));
  head.position.set(0, 0.04, 0.10);
  g.add(shell, head);
  return { g, wingL: null, wingR: null, kind };
}

export class BugManager {
  constructor(scene) { this.scene = scene; this.bugs = []; }
  clear() { for (const b of this.bugs) this.scene.remove(b.m.g); this.bugs = []; }
  addFree(x, y, z, bounds = null, kind = 'butterfly') {
    const m = makeBug(kind);
    const fly = kind === 'butterfly' || kind === 'firefly';
    const baseY = fly ? y + 0.9 + Math.random() * 1.4 : y;
    m.g.position.set(x, baseY, z);
    this.scene.add(m.g);
    this.bugs.push({
      m, x, y: baseY, groundY: y, z, bounds, fly,
      heading: Math.random() * Math.PI * 2,
      t: Math.random() * 10,
      speed: fly ? (1.4 + Math.random() * 1.0) : (0.65 + Math.random() * 0.45)
    });
  }
  update(dt, playerPos, vw = null) {
    const terrain = vw?.terrain;
    for (const b of this.bugs) {
      const near = !playerPos || Math.hypot(b.x - playerPos.x, b.z - playerPos.z) < 85;
      b.m.g.visible = near;
      if (!near) continue;
      b.t += dt;
      b.heading += Math.sin(b.t * 1.7) * dt * 1.8;
      const nx = b.x + Math.sin(b.heading) * b.speed * dt;
      const nz = b.z + Math.cos(b.heading) * b.speed * dt;
      if (!b.bounds || (nx >= b.bounds.minX && nx <= b.bounds.maxX && nz >= b.bounds.minZ && nz <= b.bounds.maxZ)) {
        b.x = nx; b.z = nz;
      } else {
        b.heading += Math.PI * 0.7;
      }
      if (terrain) {
        const gy = terrain.heightAt(b.x, b.z);
        if (Number.isFinite(gy)) b.groundY = gy;
      }
      if (b.fly) {
        b.y = b.groundY + 1.1 + Math.sin(b.t * 3.1) * 0.55;
        const flap = Math.sin(b.t * 24) * 0.75;
        if (b.m.wingL) b.m.wingL.rotation.z = flap;
        if (b.m.wingR) b.m.wingR.rotation.z = -flap;
      } else {
        b.y = b.groundY;
      }
      b.m.g.position.set(b.x, b.y, b.z);
      b.m.g.rotation.y = b.heading;
    }
  }
}
