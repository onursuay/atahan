import * as THREE from 'three';
import { sound } from './audio.js';
import { VOXEL_SIZE } from './teardown.js';

// Gökyüzünde ara sıra geçen yolcu uçakları (Boeing 737 görünümlü).
// TAMAMEN sıkı dizilmiş mini küplerden oluşur: silah veya roketle vurulduğunda binalar gibi parça parça kırılır!
const ALTITUDE = [95, 135];
const SPEED = 38;                 // m/s
const FUSE_HALF = 13;             // gövde yarı uzunluğu (isabet hesabı)
const HIT_RADIUS = 3.2;
const BULLET_HP = 70;             // minigun mermisiyle bu kadar isabet gerekir
const FIRST_DELAY = [8, 14];
const NEXT_DELAY = [28, 55];
const SPAWN_RANGE = 230;
const PLANE_CS = 0.55;            // mini küp boyutu (sıfır boşluklu sıkı dizilim)

const _planeCubeGeo = new THREE.BoxGeometry(PLANE_CS * 1.03, PLANE_CS * 1.03, PLANE_CS * 1.03);
const _planeCubeMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
const _zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);

function buildModel() {
  const g = new THREE.Group();
  const grid = new Map();
  const white = 0xf3f4f6, blue = 0x1d4ed8, dark = 0x1f2937, grey = 0x9ca3af, red = 0xef4444, glass = 0x7dd3fc;
  const setC = (gx, gy, gz, color, part = 'fuselage') => {
    grid.set(`${gx},${gy},${gz}`, { gx, gy, gz, color, part });
  };

  // 1. İçi boş mini küp gövde kabuğu (+x ileri): x = -22..+18
  for (let gx = -22; gx <= 18; gx++) {
    for (let gy = -2; gy <= 2; gy++) {
      for (let gz = -2; gz <= 2; gz++) {
        const edge = Math.abs(gy) === 2 || Math.abs(gz) === 2;
        if (!edge) continue;
        let col = white;
        if (gy === -2) col = grey;
        else if (gy === -1 && Math.abs(gz) === 2) col = blue;
        else if (gy === 1 && Math.abs(gz) === 2 && gx >= -14 && gx <= 14 && gx % 2 === 0) col = glass;
        setC(gx, gy, gz, col, 'fuselage');
      }
    }
  }
  // Burun konisi (+x yönü) ve kokpit camı
  for (let gx = 19; gx <= 24; gx++) {
    const r = Math.max(0, Math.round(2.2 - (gx - 18) * 0.4));
    for (let gy = -r; gy <= r; gy++) {
      for (let gz = -r; gz <= r; gz++) {
        if (r >= 2 && Math.abs(gy) < r && Math.abs(gz) < r) continue;
        const isCockpit = gx <= 21 && gy === Math.max(1, r) && Math.abs(gz) <= 1;
        setC(gx, gy, gz, isCockpit ? glass : (gx >= 23 ? dark : white), 'fuselage');
      }
    }
  }
  // Arka gövde konisi (-x yönü)
  for (let gx = -27; gx <= -23; gx++) {
    const r = Math.max(1, 2 - Math.floor((-gx - 22) / 3));
    for (let gy = -r + 1; gy <= r; gy++) {
      for (let gz = -r; gz <= r; gz++) {
        if (Math.abs(gy) < r && Math.abs(gz) < r) continue;
        setC(gx, gy, gz, white, 'fuselage');
      }
    }
  }

  // 2. Geriye yatık sol ve sağ mini küp kanatlar + winglet + jet motorları
  for (const sgn of [-1, 1]) {
    const part = sgn < 0 ? 'left' : 'right';
    for (let d = 3; d <= 18; d++) {
      const gz = sgn * d;
      const sweep = Math.round((d - 3) * 0.55);
      const halfChord = Math.max(1, Math.round(4 - (d - 3) * 0.18));
      for (let cx = -halfChord; cx <= halfChord; cx++) {
        const isFlap = cx === -halfChord && d >= 5;
        setC(cx - sweep, -1, gz, isFlap ? blue : white, part);
      }
    }
    // Winglet ucu
    for (let wy = 0; wy <= 2; wy++) setC(-10, wy, sgn * 18, blue, part);
    // Jet motoru (pod + parlayan kırmızı türbin girişi)
    const engZ = sgn * 9;
    for (let ex = 0; ex <= 4; ex++) {
      for (const [oy, oz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        setC(ex, -3 + oy, engZ + oz, ex === 4 ? red : grey, part);
      }
    }
  }

  // 3. Kuyruk dikey yüzgeci (mavi) + yatay stabilizerler (beyaz)
  for (let gy = 2; gy <= 11; gy++) {
    const xStart = -26 - Math.floor((gy - 2) * 0.4);
    const xEnd = -20 - Math.floor((gy - 2) * 0.55);
    for (let gx = xStart; gx <= xEnd; gx++) setC(gx, gy, 0, blue, 'tail');
  }
  for (let gz = -7; gz <= 7; gz++) {
    if (Math.abs(gz) < 2) continue;
    const sweep = Math.round(Math.abs(gz) * 0.4);
    for (let gx = -26 - sweep; gx <= -22 - sweep; gx++) setC(gx, 2, gz, white, 'tail');
  }

  const cells = Array.from(grid.values());
  const inst = new THREE.InstancedMesh(_planeCubeGeo, _planeCubeMat, cells.length);
  inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  inst.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cells.length * 3).fill(1), 3);
  inst.castShadow = false;
  const tmpM = new THREE.Matrix4();
  const tmpC = new THREE.Color();
  const voxelCells = [];
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    const lx = c.gx * PLANE_CS, ly = c.gy * PLANE_CS, lz = c.gz * PLANE_CS;
    tmpM.makeTranslation(lx, ly, lz);
    inst.setMatrixAt(i, tmpM);
    tmpC.setHex(c.color);
    inst.setColorAt(i, tmpC);
    voxelCells.push({ lx, ly, lz, part: c.part, color: c.color, idx: i, alive: true });
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  g.add(inst);
  return { g, inst, voxelCells, totalCubes: voxelCells.length };
}

export class PlaneManager {
  constructor(scene, voxelWorld, particleSystem, onScore, onShake) {
    this.scene = scene;
    this.vw = voxelWorld;
    this.particleSystem = particleSystem;
    this.onScore = onScore;
    this.onShake = onShake;
    this.planes = [];
    this.timer = FIRST_DELAY[0] + Math.random() * (FIRST_DELAY[1] - FIRST_DELAY[0]);
  }

  _spawn() {
    const { g, inst, voxelCells, totalCubes } = buildModel();
    const alt = ALTITUDE[0] + Math.random() * (ALTITUDE[1] - ALTITUDE[0]);
    // Haritayı kesen rastgele bir doğru boyunca uçar
    const ang = Math.random() * Math.PI * 2;
    const dir = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang));
    const perp = new THREE.Vector3(-dir.z, 0, dir.x);
    const pos = dir.clone().multiplyScalar(-SPAWN_RANGE).addScaledVector(perp, (Math.random() - 0.5) * 120);
    pos.y = alt;
    g.position.copy(pos);
    g.rotation.y = -Math.atan2(dir.z, dir.x);
    this.scene.add(g);
    this.planes.push({
      g, inst, voxelCells, totalCubes, aliveCubes: totalCubes,
      pos, dir, vy: 0, state: 'fly', hp: BULLET_HP, roll: 0, smoke: 0, age: 0
    });
  }

  // Gövde ekseni boyunca en yakın nokta
  _axisPoint(p, q) {
    const a = p.pos.clone().addScaledVector(p.dir, -FUSE_HALF), b = p.pos.clone().addScaledVector(p.dir, FUSE_HALF);
    const ab = b.clone().sub(a), t = Math.max(0, Math.min(1, q.clone().sub(a).dot(ab) / ab.lengthSq()));
    return a.addScaledVector(ab, t);
  }

  // Mini-küp kırıcı: vurulan noktadaki küpleri gizler ve fiziksel enkaz parçaları saçar
  _carveCubes(p, worldPt, radius, maxDebris = 10) {
    if (!p.voxelCells || !p.inst || !worldPt) return 0;
    p.g.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(p.g.matrixWorld).invert();
    const loc = worldPt.clone().applyMatrix4(inv);
    const r2 = radius * radius;
    const vw = this.vw;
    let carved = 0, spawned = 0;
    for (let i = 0; i < p.voxelCells.length; i++) {
      const c = p.voxelCells[i];
      if (!c.alive) continue;
      const dx = c.lx - loc.x, dy = c.ly - loc.y, dz = c.lz - loc.z;
      if (dx * dx + dy * dy + dz * dz <= r2) {
        c.alive = false;
        p.aliveCubes--;
        p.inst.setMatrixAt(c.idx, _zeroMat);
        carved++;
        if (spawned < maxDebris && vw?.spawnLooseVoxel && vw.dynamicDebris.length < vw.maxDynamicDebris) {
          const wp = new THREE.Vector3(c.lx, c.ly, c.lz).applyMatrix4(p.g.matrixWorld);
          vw.spawnLooseVoxel(wp.x, wp.y, wp.z, { color: c.color }, worldPt, 1.4, 5.0, 90, null, PLANE_CS / 0.25);
          spawned++;
        }
      }
    }
    if (carved > 0) p.inst.instanceMatrix.needsUpdate = true;
    return carved;
  }

  // Patlama yakınındaki uçak vurulur ve mini küpleri parçalanır
  hitSphere(center, radius) {
    this.planes.forEach(p => {
      if (p.state !== 'fly') return;
      if (this._axisPoint(p, center).distanceTo(center) <= radius + HIT_RADIUS + 4) {
        this._carveCubes(p, center, radius + 1.8, 14);
        this._startCrash(p);
      }
    });
  }

  // Mermi yolu (a -> b) uçağın canlı mini küplerine değiyor mu?
  segmentHit(a, b, radius = HIT_RADIUS) {
    const seg = b.clone().sub(a), len = seg.length();
    if (len === 0) return null;
    const dir = seg.clone().divideScalar(len);
    const inv = new THREE.Matrix4();
    const box = new THREE.Box3(), pt = new THREE.Vector3();
    for (const p of this.planes) {
      if (p.state !== 'fly') continue;
      const q = this._axisPoint(p, a.clone().addScaledVector(dir, Math.max(0, Math.min(len, p.pos.clone().sub(a).dot(dir)))));
      const along = Math.max(0, Math.min(len, q.clone().sub(a).dot(dir)));
      const closest = a.clone().addScaledVector(dir, along);
      if (closest.distanceTo(q) > radius + 10.5) continue;

      // Kesin canlı mini küp kesişimi
      if (p.voxelCells && p.voxelCells.length) {
        p.g.updateMatrixWorld(true);
        inv.copy(p.g.matrixWorld).invert();
        const lo = a.clone().applyMatrix4(inv);
        const ld = dir.clone().transformDirection(inv).normalize();
        const ray = new THREE.Ray(lo, ld);
        const ch = PLANE_CS * 0.72;
        let bestT = len, bestLocal = null;
        for (let i = 0; i < p.voxelCells.length; i++) {
          const c = p.voxelCells[i];
          if (!c.alive) continue;
          box.min.set(c.lx - ch, c.ly - ch, c.lz - ch);
          box.max.set(c.lx + ch, c.ly + ch, c.lz + ch);
          if (ray.intersectBox(box, pt)) {
            const t = pt.distanceTo(lo);
            if (t < bestT) { bestT = t; bestLocal = pt.clone(); }
          }
        }
        if (bestLocal) return { plane: p, point: bestLocal.applyMatrix4(p.g.matrixWorld) };
      } else if (closest.distanceTo(q) <= radius) {
        return { plane: p, point: closest };
      }
    }
    return null;
  }

  // Minigun ışını
  rayHit(origin, dir, maxDist) {
    return this.segmentHit(origin, origin.clone().addScaledVector(dir, maxDist), 2.5);
  }

  bulletHit(p, dmg = 25, hitPoint = null) {
    p.hp -= dmg;
    if (hitPoint) this._carveCubes(p, hitPoint, 1.35, 8);
    else this._carveCubes(p, p.pos, 2.2, 6);
    if ((p.hp <= 0 || p.aliveCubes < p.totalCubes * 0.65) && p.state === 'fly') this._startCrash(p);
  }

  _startCrash(p) {
    p.state = 'crash';
    p.vy = 8;
    sound.playExplosion(1.5);
    this.particleSystem.createExplosion(p.pos.clone(), 10, 0xff7a1a);
    if (this.onScore) this.onScore(500, '+500 UÇAK VURULDU, DÜŞÜYOR!');
  }

  update(dt) {
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = NEXT_DELAY[0] + Math.random() * (NEXT_DELAY[1] - NEXT_DELAY[0]);
      if (this.planes.length < 2) this._spawn();
    }

    for (let i = this.planes.length - 1; i >= 0; i--) {
      const p = this.planes[i];
      p.age += dt;
      if (p.state === 'fly') {
        p.pos.addScaledVector(p.dir, SPEED * dt);
        if (p.pos.length() > SPAWN_RANGE + 80 && p.age > 5) { this.scene.remove(p.g); this.planes.splice(i, 1); continue; }
      } else {
        // Kontrolsüz düşüş: burun aşağı dik ("ok gibi"), dönerek, alev ve yoğun duman saçarak
        p.vy = Math.min(85, p.vy + 38 * dt);
        p.pos.addScaledVector(p.dir, SPEED * 0.9 * dt);
        p.pos.y -= p.vy * dt;
        p.roll += dt * 4.8;
        p.g.rotation.z = Math.min(1.35, p.vy / 26); // ok gibi yere dik çakılma
        p.g.rotation.x = p.roll;
        p.smoke -= dt;
        if (p.smoke <= 0) {
          p.smoke = 0.025;
          this.particleSystem.createThrusterTrail(p.pos.clone().addScaledVector(p.dir, -9));
          this.particleSystem.createThrusterTrail(p.pos.clone());
          if (this.particleSystem.createSpark) this.particleSystem.createSpark(p.pos.clone());
        }
        if (this._impact(p)) { this.planes.splice(i, 1); continue; }
      }
      p.g.position.copy(p.pos);
    }
  }

  // Düşen uçağın burun/orta/kuyruk noktaları zemine ya da bir yapıya değdi mi?
  _impact(p) {
    const t = this.vw.terrain;
    for (const off of [FUSE_HALF, 0, -FUSE_HALF]) {
      const q = p.pos.clone().addScaledVector(p.dir, off);
      q.y -= 1.2;
      const h = t.heightAt(q.x, q.z);
      const hitVox = this.vw.isSolidAtGrid(Math.round(q.x / VOXEL_SIZE), Math.round((q.y - VOXEL_SIZE / 2) / VOXEL_SIZE), Math.round(q.z / VOXEL_SIZE));
      const onLand = h > -Infinity && q.y <= h + 0.3;
      if (hitVox || onLand) { this._explodeAt(p, q); return true; }
      if (q.y < -0.4 && h === -Infinity) { // denize düştü
        this.particleSystem.createSplash && this.particleSystem.createSplash(new THREE.Vector3(q.x, -0.15, q.z), 3);
        sound.playSplash && sound.playSplash();
        this.scene.remove(p.g);
        return true;
      }
    }
    return false;
  }

  _explodeAt(p, q) {
    const vw = this.vw;
    this.scene.remove(p.g);
    this.particleSystem.createExplosion(q, 32, 0xff5500);
    sound.playExplosion(3.0);
    if (this.onShake) this.onShake(1.0);

    // Geniş ve yıkıcı hasar: gövde boyunca devasa patlamalar ve büyük krater
    const pts = [0, -5, -10].map(o => q.clone().addScaledVector(p.dir, o));
    vw.explode(pts[0], 15, 1200);
    pts.slice(1).forEach((pt, i) => setTimeout(() => {
      this.particleSystem.createExplosion(pt, 18, 0xffaa00);
      vw.explode(pt, 10, 850);
    }, 120 * (i + 1)));

    // Kullanıcının isteği: Yere çarptığında patlayarak bütün kalıntıları yok etsin (geride performans düşüren çöp/kalıntı kalmasın)
  }

  clear() {
    this.planes.forEach(p => this.scene.remove(p.g));
    this.planes = [];
  }
}
