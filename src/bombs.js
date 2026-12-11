import * as THREE from 'three';
import { sound } from './audio.js';
import { VOXEL_SIZE } from './teardown.js';

// ÜÇ BOMBA TÜRÜ:
//  • Yapışkan Bomba (timed): gerçekçi yapışkan patlayıcı paket, 3 sn geri sayım.
//  • C4 / Gelişmiş Yapışkan Bomba MK-II (remote): askeri C4 blokları, bantlar, LCD ekran, kablolar, anten.
//  • El Bombası (frag): fırlatılabilir parça tesirli el bombası (sadece silahçıdan satın alınır).
const FUSE_SECONDS = 3;
const BLAST_RADIUS = 4.4;
const BLAST_FORCE = 360;
const PLACE_REACH = 6;
const MAX_REMOTE = 8;

export class BombManager {
  constructor(scene, camera, voxelWorld, particleSystem, onShake, onRemoteChange) {
    this.scene = scene;
    this.camera = camera;
    this.voxelWorld = voxelWorld;
    this.particleSystem = particleSystem;
    this.onShake = onShake;
    this.onRemoteChange = onRemoteChange;
    this.bombs = [];
    this.fragBombs = [];
    this.fragAmmo = 0; // Oyun başında 0 — yalnızca silahçıdan satın alınır
    this.c4Mk2 = false;
  }

  get remoteCount() { return this.bombs.filter(b => b.type === 'remote').length; }

  _makeExplosiveMesh(type, mk2 = false) {
    const g = new THREE.Group();
    const M = (col) => new THREE.MeshLambertMaterial({ color: col });
    const packCol = type === 'timed' ? 0x1e293b : (mk2 ? 0x4d7c0f : 0x5c6138);
    // 2 kalıp patlayıcı blok + siyah sıkı bantlar
    for (const bx of [-0.08, 0.08]) {
      const blk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.34), M(packCol));
      blk.position.set(bx, 0, 0);
      g.add(blk);
    }
    for (const bz of [-0.10, 0.10]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.155, 0.035), M(0x090d16));
      strap.position.set(0, 0, bz);
      g.add(strap);
    }
    // Alt yapışkan ped
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.025, 0.30), M(type === 'timed' ? 0x991b1b : 0x334155));
    pad.position.set(0, -0.075, 0);
    g.add(pad);
    // Üst dijital tuş takımı / fünye bloğu + sarı bakır kapsül
    const padBox = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.16), M(0x0f172a));
    padBox.position.set(0, 0.09, 0.02);
    const lcd = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.015, 0.07), new THREE.MeshBasicMaterial({ color: type === 'timed' ? 0x7f1d1d : (mk2 ? 0x38bdf8 : 0x14532d) }));
    lcd.position.set(0, 0.115, 0.05);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.07, 8), M(0xfacc15));
    cap.position.set(0.08, 0.09, -0.09);
    const wireR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.018, 0.018), M(0xdc2626));
    wireR.position.set(0.04, 0.09, -0.04);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.14, 6), M(0x475569));
    ant.position.set(-0.08, 0.15, -0.10);
    const lampMat = new THREE.MeshBasicMaterial({ color: type === 'timed' ? 0xff2222 : (mk2 ? 0x38bdf8 : 0x33ff66) });
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.03, 0.045), lampMat);
    lamp.position.set(0.06, 0.12, 0.06);
    g.add(padBox, lcd, cap, wireR, ant, lamp);
    return { g, lampMat };
  }

  // Bakılan yerde 6 m içindeki ilk yüzeye yapıştırır
  place(type) {
    if (type === 'remote' && this.remoteCount >= MAX_REMOTE) return false;
    const cam = this.camera;
    const dir = new THREE.Vector3(); cam.getWorldDirection(dir);
    const t = this.voxelWorld.terrain;

    let prev = cam.position.clone(), pos = null;
    const doorHit = this.voxelWorld.doors ? this.voxelWorld.doors.rayHit(cam.position, dir, PLACE_REACH) : null;
    const maxPlaceD = doorHit ? doorHit.dist : PLACE_REACH;
    for (let d = 0.4; d <= maxPlaceD; d += VOXEL_SIZE * 0.5) {
      const p = cam.position.clone().addScaledVector(dir, d);
      const key = `${Math.round(p.x / VOXEL_SIZE)},${Math.round((p.y - VOXEL_SIZE / 2) / VOXEL_SIZE)},${Math.round(p.z / VOXEL_SIZE)}`;
      const v = this.voxelWorld.voxels.get(key);
      const gy = t.topYAt(p.x, p.z);
      if ((v && v.active) || (p.y <= gy && t.topIntactAt(p.x, p.z))) { pos = prev.clone(); break; }
      prev = p;
    }
    if (!pos && doorHit) {
      pos = doorHit.point.clone().addScaledVector(dir, -0.18);
    }
    if (!pos) {
      const p = cam.position.clone().addScaledVector(dir, 2.2);
      p.y = t.heightAt(p.x, p.z);
      if (!isFinite(p.y)) return false;
      pos = p;
    } else {
      const gy = t.topYAt(pos.x, pos.z);
      if (pos.y < gy + 0.10 && t.topIntactAt(pos.x, pos.z)) pos.y = gy + 0.10;
    }

    const mk2 = this.c4Mk2;
    const { g: group, lampMat } = this._makeExplosiveMesh(type, mk2);
    group.position.copy(pos);
    this.scene.add(group);

    const light = new THREE.PointLight(type === 'timed' ? 0xff3030 : (mk2 ? 0x38bdf8 : 0x33ff66), 0, 5);
    light.position.copy(pos).y += 0.3;
    this.scene.add(light);

    this.bombs.push({ type, mk2, group, lampMat, light, pos, t: 0, beepTimer: 0, blink: 0 });
    sound.playBlockHit();
    if (type === 'remote') this.onRemoteChange && this.onRemoteChange(this.remoteCount);
    return true;
  }

  // Satın alınmış El Bombası fırlatma ([G] tuşu)
  throwFragGrenade(origin, dir) {
    if (this.fragAmmo <= 0) return false;
    this.fragAmmo--;
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.12, 10), new THREE.MeshLambertMaterial({ color: 0x3f6212 }));
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.04, 8), new THREE.MeshLambertMaterial({ color: 0x94a3b8 }));
    cap.position.y = 0.075;
    const spoon = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.09, 0.03), new THREE.MeshLambertMaterial({ color: 0x475569 }));
    spoon.position.set(0.045, 0.03, 0);
    g.add(body, cap, spoon);
    const pos = origin.clone().addScaledVector(dir, 0.7);
    g.position.copy(pos);
    this.scene.add(g);

    const vel = dir.clone().multiplyScalar(18.5);
    vel.y += 4.2;
    this.fragBombs.push({ group: g, pos, vel, t: 0, dur: 2.35 });
    return true;
  }

  update(dt) {
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      b.t += dt;

      if (b.type === 'timed') {
        const k = Math.min(1, b.t / FUSE_SECONDS);
        const interval = 0.55 - 0.47 * k * k;
        b.beepTimer -= dt;
        if (b.beepTimer <= 0) {
          b.beepTimer = interval;
          sound.playBeep(0.8 + k * 1.4);
          b.blink = 0.07;
        }
        if (b.t >= FUSE_SECONDS) this._explode(b, i);
      } else {
        b.beepTimer -= dt;
        if (b.beepTimer <= 0) { b.beepTimer = 1.0; b.blink = 0.12; }
      }

      if (b.blink > 0) b.blink -= dt;
      const on = b.blink > 0;
      b.lampMat.color.setHex(on ? 0xffffff : (b.type === 'timed' ? 0x771111 : (b.mk2 ? 0x0284c7 : 0x115522)));
      b.light.intensity = on ? 2.2 : 0;
    }

    // Fırlatılan El Bombaları (yer çekimi + sekme + patlama)
    const terr = this.voxelWorld.terrain;
    for (let i = this.fragBombs.length - 1; i >= 0; i--) {
      const f = this.fragBombs[i];
      f.t += dt;
      f.vel.y -= 18 * dt;
      const nx = f.pos.x + f.vel.x * dt;
      const ny = f.pos.y + f.vel.y * dt;
      const nz = f.pos.z + f.vel.z * dt;
      const gy = terr ? terr.topYAt(nx, nz) : 0.5;
      if (isFinite(gy) && ny <= gy + 0.08 && terr && terr.topIntactAt(nx, nz)) {
        f.pos.set(nx, gy + 0.08, nz);
        f.vel.y = Math.abs(f.vel.y) * 0.42;
        f.vel.x *= 0.65; f.vel.z *= 0.65;
      } else {
        f.pos.set(nx, ny, nz);
      }
      f.group.position.copy(f.pos);
      f.group.rotation.x += dt * 8;
      f.group.rotation.z += dt * 6;
      if (f.t >= f.dur) {
        this.scene.remove(f.group);
        this.fragBombs.splice(i, 1);
        const p = f.pos.clone();
        p.y += 0.15;
        this.particleSystem.createExplosion(p, 8.8, 0xff7a1a);
        sound.playExplosion(1.65);
        this.voxelWorld.explode(p, 4.6, 380);
        if (window._storyManager) window._storyManager.checkSphereHit(p, 9.5);
        if (this.onShake) this.onShake(0.65);
      }
    }
  }

  detonateRemote() {
    let n = 0;
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      if (this.bombs[i].type === 'remote') { this._explode(this.bombs[i], i); n++; }
    }
    return n;
  }

  _explode(b, index) {
    this.scene.remove(b.group);
    this.scene.remove(b.light);
    this.bombs.splice(index, 1);
    const p = b.pos.clone(); p.y += 0.15;
    const rad = b.mk2 ? 6.8 : BLAST_RADIUS;
    const frc = b.mk2 ? 540 : BLAST_FORCE;
    this.particleSystem.createExplosion(p, rad * 2, b.mk2 ? 0x38bdf8 : 0xff7a1a);
    sound.playExplosion(b.mk2 ? 2.1 : 1.6);
    this.voxelWorld.explode(p, rad, frc);
    if (window._storyManager) window._storyManager.checkSphereHit(p, rad * 2.2);
    if (this.onShake) this.onShake(b.mk2 ? 0.9 : 0.6);
    if (b.type === 'remote') this.onRemoteChange && this.onRemoteChange(this.remoteCount);
  }

  clear() {
    this.bombs.forEach(b => { this.scene.remove(b.group); this.scene.remove(b.light); });
    this.bombs = [];
    this.fragBombs.forEach(f => this.scene.remove(f.group));
    this.fragBombs = [];
    this.onRemoteChange && this.onRemoteChange(0);
  }
}
