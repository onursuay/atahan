import * as THREE from 'three';
import { PALETTE } from './teardown.js';
import { buildGreedyGeometry, ChunkGroup } from './chunkmesh.js';
import { sound } from './audio.js';

// ─────────────────────────────────────────────────────────────────────────────
// ASMA KÖPRÜ SİSTEMİ (Brooklyn / NYC Tarzı Çift Şeritli & Gergin Çapraz Halatlı)
//  • Ana kablolar yıkılabilir voxel küplerdir. Dikey askı halatları ve kulelerden açılan
//    çapraz (diagonal) gergi kabloları iki uç nokta arasında gergin ince silindirlerdir.
//  • Bir ip mermi/kılıç/patlamayla vurulunca iki parça Verlet zinciri olarak kopup savrulur.
//  • İpi koparmak veya bağlı tabliye parçasını ayırmak Teardown fiziğiyle çalışır:
//    kopan tabliye parçası sağlam iplere asılı kalıp onları gerer, sallar ve aşırı yükte koparır!
//  • Ayakların altında Teardown tarzı minik yürüyüş merdivenleri bulunur.
// ─────────────────────────────────────────────────────────────────────────────
const S = 0.5;
const HOLD = 7;          // desteğe en çok 3.5 m uzaktaki tabliye asılı kalır
const CHAIN_N = 6;
const ROPE_R = 0.026;
const DIAG_ROPE_R = 0.022;
const HIT_R = 0.24;
const GRAV = 14;
const UP = new THREE.Vector3(0, 1, 0);
const key = (x, y, z) => `${x},${y},${z}`;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Bridge {
  // spec: ince ızgara (0.25 m) cinsinden { X0, X1, RX0, RX1, T1, T2, ZD, ZL, DECK_TOP, TOP, yAt, pierXs }
  constructor(world, spec) {
    this.world = world;
    this.spec = spec;
    this.ropes = [];
    this.chains = [];
    this.groups = [];
    this.stairs = [];     // yürünülebilir minik merdiven kutuları: { minX, maxX, minZ, maxZ, yBottom, yTop, stepY }
    this.deckCols = new Map();
    this.sway = { a1: 0, v1: 0, a2: 0, v2: 0, r: 0, vr: 0, active: false };
    this.dirty = false;
    this.dirtyT = 0;
    this.time = 0;

    const F = 0.25;
    this.xs = spec.X0 * F;
    this.xe = spec.X1 * F;
    this.rxs = (spec.RX0 ?? spec.X0) * F;
    this.rxe = (spec.RX1 ?? spec.X1) * F;
    this.deckTopY = (spec.DECK_TOP + 1) * F; // 11 -> 3.0 m
    this.deckHalfW = spec.ZD * F;
    this.towerCols = [Math.floor((spec.T1 + 1) / 2), Math.floor((spec.T2 + 1) / 2)];
    this.dummy = new THREE.Object3D();

    this._vA = new THREE.Vector3();
    this._vB = new THREE.Vector3();
    this._vDir = new THREE.Vector3();
    this._vMid = new THREE.Vector3();
    this._vU = new THREE.Vector3();
    this._vTmp = new THREE.Vector3();

    this._buildRopes();
    this._buildPierStairs();
  }

  _poseCylinder(mesh, ax, ay, az, bx, by, bz, radius) {
    this._vA.set(ax, ay, az);
    this._vB.set(bx, by, bz);
    this._vDir.subVectors(this._vB, this._vA);
    const len = this._vDir.length();
    if (len < 1e-4) {
      mesh.visible = false;
      return;
    }
    this._vMid.addVectors(this._vA, this._vB).multiplyScalar(0.5);
    mesh.position.copy(this._vMid);
    mesh.scale.set(radius, len, radius);
    mesh.quaternion.setFromUnitVectors(UP, this._vDir.divideScalar(len));
  }

  _buildRopes() {
    const sp = this.spec;
    const F = 0.25;
    const g = new THREE.Group();
    g.userData.sharedGeo = true;
    this.ropeMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
    this.diagMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
    this.ropeGeo = new THREE.CylinderGeometry(1, 1, 1, 5);

    const deckBotY = this.deckTopY + 0.12;
    const deckAnchorZ = (sp.ZD - 1) * F;

    // 1. Dikey askı halatları (ana kablodan tabliye kenar kirişine gergin ve hafif içe açılı)
    for (let x = sp.X0 + 10; x < sp.X1 - 9; x += 10) {
      if (Math.abs(x - sp.T1) < 5 || Math.abs(x - sp.T2) < 5) continue;
      const yf = Math.round(sp.yAt(x));
      const ix = Math.floor((x + 1) / 2);
      const cableIy = Math.floor(yf / 2);
      for (const sz of [-sp.ZL, sp.ZL]) {
        const iz = Math.floor((sz + 1) / 2);
        const sgn = Math.sign(sz);
        const ax = ix * S, ay = cableIy * S, az = iz * S;
        const bx = ix * S, by = deckBotY, bz = sgn * deckAnchorZ;
        const m = new THREE.Mesh(this.ropeGeo, this.ropeMat);
        m.castShadow = false;
        g.add(m);
        const rope = {
          kind: 'vertical',
          ix,
          x: bx, z: bz,
          ax, ay, az,
          bx, by, bz,
          curBx: bx, curBy: by, curBz: bz,
          yTop: ay, yBot: by,
          radius: ROPE_R,
          alive: true,
          topKey: key(ix, cableIy, iz),
          mesh: m,
          attachedChunk: null,
          localAttach: null,
          restLen: Math.hypot(bx - ax, by - ay, bz - az),
          stress: 0
        };
        this._poseCylinder(m, ax, ay, az, bx, by, bz, ROPE_R);
        this.ropes.push(rope);
      }
    }

    // 2. Brooklyn Köprüsü Tarzı Gergin Çapraz (Diagonal) Halatlar: her kule tepesinden yelpaze gibi tabliyeye iner
    const topFineY = sp.TOP - 4;
    const topIy = Math.floor(topFineY / 2);
    const diagOffsets = [-84, -70, -56, -42, -28, -16, 16, 28, 42, 56, 70, 84];
    for (const tx of [sp.T1, sp.T2]) {
      const tIx = Math.floor((tx + 1) / 2);
      for (const off of diagOffsets) {
        const dxFine = tx + off;
        if (dxFine <= sp.X0 + 4 || dxFine >= sp.X1 - 4) continue;
        // Orta açıklıkta diğer kulenin çaprazlarıyla temiz simetri
        if (tx === sp.T1 && dxFine > (sp.T1 + sp.T2) * 0.52) continue;
        if (tx === sp.T2 && dxFine < (sp.T1 + sp.T2) * 0.48) continue;
        const dIx = Math.floor((dxFine + 1) / 2);
        for (const sz of [-sp.ZL, sp.ZL]) {
          const iz = Math.floor((sz + 1) / 2);
          const sgn = Math.sign(sz);
          const ax = tIx * S, ay = topIy * S, az = iz * S;
          const bx = dIx * S, by = deckBotY, bz = sgn * deckAnchorZ;
          const m = new THREE.Mesh(this.ropeGeo, this.diagMat);
          m.castShadow = false;
          g.add(m);
          const rope = {
            kind: 'diagonal',
            ix: dIx,
            x: bx, z: bz,
            ax, ay, az,
            bx, by, bz,
            curBx: bx, curBy: by, curBz: bz,
            yTop: ay, yBot: by,
            radius: DIAG_ROPE_R,
            alive: true,
            topKey: key(tIx, topIy, iz),
            mesh: m,
            attachedChunk: null,
            localAttach: null,
            restLen: Math.hypot(bx - ax, by - ay, bz - az),
            stress: 0
          };
          this._poseCylinder(m, ax, ay, az, bx, by, bz, DIAG_ROPE_R);
          this.ropes.push(rope);
        }
      }
    }

    this.group = g;
    this.world.scene.add(g);
    this.world.decor.push(g);
  }

  // Köprü ayaklarının altında Teardown tarzı minik çelik bakım merdivenleri
  _buildPierStairs() {
    const sp = this.spec;
    const F = 0.25;
    const pierXs = sp.pierXs || [sp.X0 + 14, sp.T1, sp.T2, sp.X1 - 14];
    const stairZ = (sp.ZD + 1) * F;
    const dockY = 0.25;
    const targetY = this.deckTopY;
    const totalH = targetY - dockY;
    const stepCount = 11;
    const stepRise = totalH / stepCount;
    const stepRun = 0.34;
    const stairW = 1.05;

    const stepMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
    const railMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
    const unitGeo = new THREE.BoxGeometry(1, 1, 1);

    const stepTransforms = [];
    const railTransforms = [];
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const eul = new THREE.Euler();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();

    const pushBox = (arr, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) => {
      pos.set(x, y, z);
      eul.set(rx, ry, rz);
      q.setFromEuler(eul);
      scl.set(w, h, d);
      m4.compose(pos, q, scl);
      arr.push(m4.clone());
    };

    for (const pxFine of pierXs) {
      const baseX = pxFine * F + 2.2;
      for (const sgn of [-1, 1]) {
        const zMid = sgn * (stairZ + 0.55);
        // Su seviyesinde küçük bakım iskelesi platformu
        pushBox(stepTransforms, baseX - 0.6, dockY - 0.08, zMid, 1.5, 0.16, stairW + 0.4);
        // Basamaklar (minik minik Teardown merdiven basamakları)
        for (let i = 0; i < stepCount; i++) {
          const sx = baseX + i * stepRun;
          const sy = dockY + (i + 0.5) * stepRise;
          pushBox(stepTransforms, sx, sy, zMid, stepRun * 0.96, 0.07, stairW);
          // Yürünebilir çarpışma kutusu
          this.stairs.push({
            minX: sx - stepRun * 0.6,
            maxX: sx + stepRun * 0.6,
            minZ: zMid - stairW * 0.5,
            maxZ: zMid + stairW * 0.5,
            yTop: dockY + (i + 1) * stepRise
          });
        }
        // Üst sahanlık: merdivenden köprü kaldırımına geçiş
        const topX = baseX + stepCount * stepRun + 0.35;
        pushBox(stepTransforms, topX, targetY - 0.08, zMid - sgn * 0.32, 1.2, 0.16, stairW + 0.9);
        this.stairs.push({
          minX: topX - 0.7,
          maxX: topX + 0.7,
          minZ: zMid - stairW * 0.8,
          maxZ: zMid + stairW * 0.8,
          yTop: targetY
        });

        // Eğik yan kirişler (stringer) ve ince korkuluklar
        const runLen = stepCount * stepRun;
        const diagLen = Math.hypot(runLen, totalH);
        const ang = Math.atan2(totalH, runLen);
        for (const rzOff of [-stairW * 0.48, stairW * 0.48]) {
          const rz = zMid + rzOff;
          pushBox(railTransforms, baseX + runLen * 0.5, dockY + totalH * 0.5 - 0.06, rz, diagLen, 0.08, 0.05, 0, 0, ang);
          pushBox(railTransforms, baseX + runLen * 0.5, dockY + totalH * 0.5 + 0.78, rz, diagLen, 0.04, 0.04, 0, 0, ang);
          for (let p = 0; p <= stepCount; p += 3) {
            const px = baseX + p * stepRun;
            const py = dockY + p * stepRise;
            pushBox(railTransforms, px, py + 0.40, rz, 0.04, 0.82, 0.04);
          }
        }
      }
    }

    const stairGrp = new THREE.Group();
    stairGrp.userData.farDecor = true;
    const mkInst = (list, mat) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(unitGeo, mat, list.length);
      im.matrixAutoUpdate = false;
      im.castShadow = false;
      im.receiveShadow = true;
      for (let i = 0; i < list.length; i++) im.setMatrixAt(i, list[i]);
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      im.updateMatrix();
      stairGrp.add(im);
    };
    mkInst(stepTransforms, stepMat);
    mkInst(railTransforms, railMat);
    this.stairGroup = stairGrp;
    this.world.scene.add(stairGrp);
    this.world.decor.push(stairGrp);
  }

  // Karakterin merdiven basamaklarına basabilmesi için çarpışma kontrolü
  stairSolidAt(x, feetY, z, halfW = 0.4) {
    if (!this.stairs.length) return false;
    for (let i = 0; i < this.stairs.length; i++) {
      const st = this.stairs[i];
      if (x + halfW > st.minX && x - halfW < st.maxX && z + halfW > st.minZ && z - halfW < st.maxZ) {
        if (feetY < st.yTop - 0.01 && feetY >= st.yTop - 0.35) return true;
      }
    }
    return false;
  }

  // Arabalar ve trafik için köprü + rampa üst yüzey yüksekliği
  surfaceYAt(x, z) {
    const sp = this.spec;
    if (!sp) return -Infinity;
    if (Math.abs(z) > this.deckHalfW + 0.4) return -Infinity;
    if (x < this.rxs - 0.5 || x > this.rxe + 0.5) return -Infinity;

    // Batı rampası (0.5 m -> 3.0 m)
    if (x < this.xs) {
      const t = clamp((x - this.rxs) / Math.max(0.5, this.xs - this.rxs), 0, 1);
      return 0.5 + (this.deckTopY - 0.5) * t;
    }
    // Doğu rampası (3.0 m -> 0.5 m)
    if (x > this.xe) {
      const t = clamp((this.rxe - x) / Math.max(0.5, this.rxe - this.xe), 0, 1);
      return 0.5 + (this.deckTopY - 0.5) * t;
    }
    // Ana askılı tabliye: bu kolon hâlâ sağlam mı?
    const ix = Math.round(x / S);
    const col = this.deckCols.get(ix);
    if (col && col.road <= 2) return -Infinity;
    return this.deckTopY;
  }

  // Seviye kurulduktan sonra: tabliye küplerini ayrı gruplara al (sallanabilsinler) ve kolon sayaçlarını çıkar
  attach() {
    const w = this.world;
    const sp = this.spec;
    const ix0 = Math.floor((sp.X0 + 1) / 2);
    const ix1 = Math.floor((sp.X1 + 1) / 2);
    const maxIz = Math.ceil(sp.ZD / 2) + 1;
    const minIy = Math.max(1, Math.floor(sp.DECK_TOP / 2) - 3);
    const maxIy = Math.floor(sp.DECK_TOP / 2) + 4;
    const byType = new Map();

    for (let ix = ix0; ix <= ix1; ix++) {
      for (let iz = -maxIz; iz <= maxIz; iz++) {
        for (let iy = minIy; iy <= maxIy; iy++) {
          const v = w.voxels.get(key(ix, iy, iz));
          if (!v || !v.active || v.groundCell !== undefined) continue;
          v.deck = true;
          let col = this.deckCols.get(ix);
          if (!col) { col = { road: 0, init: 0 }; this.deckCols.set(ix, col); }
          if (v.type === PALETTE.BRIDGE_ROAD || v.type === PALETTE.ASPHALT || v.type === PALETTE.WHITE || v.type === PALETTE.GOLD) {
            col.road++;
            col.init++;
          }
          if (!byType.has(v.type.id)) byType.set(v.type.id, []);
          byType.get(v.type.id).push(v);
        }
      }
    }

    for (const [, list] of byType) {
      for (let i = 0; i < list.length; i++) w._hideVoxel(list[i]);
    }
    for (const [typeId, list] of byType) {
      const geo = buildGreedyGeometry(list, w, S, PALETTE.GLASS.id);
      const mesh = new ChunkGroup(w, list, w.materials[typeId], w.cubeGeo, geo, {});
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      for (let i = 0; i < list.length; i++) {
        list[i].mesh = mesh;
        list[i].instanceIdx = i;
      }
      w.scene.add(mesh);
      this.groups.push({ mesh, list });
    }
  }

  dispose() {
    this.groups.forEach(g => { this.world.scene.remove(g.mesh); g.mesh.dispose(); });
    this.chains.forEach(c => c.meshes.forEach(m => this.world.scene.remove(m)));
    if (this.ropeGeo) this.ropeGeo.dispose();
    if (this.ropeMat) this.ropeMat.dispose();
    if (this.diagMat) this.diagMat.dispose();
    this.groups = [];
    this.chains = [];
    this.ropes = [];
    this.stairs = [];
  }

  onVoxelRemoved(v) {
    if (!v.deck) return;
    const col = this.deckCols.get(v.ix);
    if (col && (v.type === PALETTE.BRIDGE_ROAD || v.type === PALETTE.ASPHALT || v.type === PALETTE.WHITE || v.type === PALETTE.GOLD)) {
      col.road--;
    }
    this._markDirty();
  }

  _markDirty() {
    this.dirty = true;
    this.dirtyT = this.time;
  }

  // ── İp vurma (dinamik sallanan uçları da kapsar) ──
  rayHit(origin, dir, maxDist) {
    let best = null;
    const a = this._vA, b = this._vB;
    for (const r of this.ropes) {
      if (!r.alive) continue;
      a.set(r.ax, r.ay, r.az);
      b.set(r.curBx, r.curBy, r.curBz);
      const hit = this._rayVsSegment(origin, dir, a, b);
      if (hit && hit.dist <= HIT_R && hit.t > 0 && hit.t <= maxDist && (!best || hit.t < best.dist)) {
        best = { rope: r, point: hit.point, dist: hit.t };
      }
    }
    return best;
  }

  _rayVsSegment(o, d, a, b) {
    const u = b.clone().sub(a), r = o.clone().sub(a);
    const e = u.dot(u), bb = d.dot(u), c = d.dot(r), f = u.dot(r);
    const den = e - bb * bb;
    let s = den > 1e-9 ? (bb * f - c * e) / den : 0;
    let t = e > 0 ? (bb * s + f) / e : 0;
    t = clamp(t, 0, 1);
    s = Math.max(0, bb * t - c);
    const pr = o.clone().addScaledVector(d, s), ps = a.clone().addScaledVector(u, t);
    return { t: s, dist: pr.distanceTo(ps), point: ps };
  }

  hitSphere(center, radius, push = null) {
    let n = 0;
    const a = this._vA, b = this._vB, u = this._vU;
    for (const r of this.ropes) {
      if (!r.alive) continue;
      const minX = Math.min(r.ax, r.curBx), maxX = Math.max(r.ax, r.curBx);
      const minZ = Math.min(r.az, r.curBz), maxZ = Math.max(r.az, r.curBz);
      if (center.x < minX - radius - 0.3 || center.x > maxX + radius + 0.3 ||
          center.z < minZ - radius - 0.3 || center.z > maxZ + radius + 0.3) continue;
      a.set(r.ax, r.ay, r.az);
      b.set(r.curBx, r.curBy, r.curBz);
      u.subVectors(b, a);
      const lenSq = u.lengthSq() || 1e-6;
      const t = clamp(u.dot(this._vTmp.subVectors(center, a)) / lenSq, 0, 1);
      const p = a.clone().addScaledVector(u, t);
      if (p.distanceTo(center) <= radius + 0.08) {
        this.cutRope(r, p, push);
        n++;
      }
    }
    return n;
  }

  // İpi verilen noktadan kopar: iki zincir parçası (üst: kablodan/kuleden, alt: tabliyeden/parçadan sarkar)
  cutRope(r, point, push = null, silent = false) {
    if (!r.alive) return;
    r.alive = false;
    r.mesh.visible = false;
    const A = new THREE.Vector3(r.ax, r.ay, r.az);
    const B = new THREE.Vector3(r.curBx, r.curBy, r.curBz);
    const AB = B.clone().sub(A);
    const lenSq = AB.lengthSq() || 1;
    const t = clamp(point.clone().sub(A).dot(AB) / lenSq, 0.14, 0.86);
    const cutPt = A.clone().lerp(B, t);

    const kick = push ? push.clone().normalize() : new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
    this._makeChain(A, cutPt, kick, 2.5, r.radius);
    if (!r.attachedChunk) {
      this._makeChain(B, cutPt, kick, 1.4, r.radius, r);
    }
    r.attachedChunk = null;

    if (!silent) {
      sound.playRopeSnap && sound.playRopeSnap();
      if (this.world.onScoreGain) this.world.onScoreGain(30, '+30 İP KOPTU');
      this._kick(r.bz > 0 ? 1 : -1);
      this._markDirty();
    }
  }

  _makeChain(pin, free, kick, speed, radius = ROPE_R, lowerOf = null) {
    const nodes = [];
    for (let i = 0; i <= CHAIN_N; i++) {
      const p = pin.clone().lerp(free, i / CHAIN_N);
      nodes.push({ p, q: p.clone() });
    }
    const len = pin.distanceTo(free) / CHAIN_N;
    const tip = nodes[CHAIN_N];
    tip.q.copy(tip.p).addScaledVector(kick, -speed * 0.018);
    tip.q.y += (lowerOf ? 0.025 : -0.012);
    const meshes = [];
    const mat = lowerOf ? this.ropeMat : this.diagMat;
    for (let i = 0; i < CHAIN_N; i++) {
      const m = new THREE.Mesh(this.ropeGeo, mat);
      this.world.scene.add(m);
      meshes.push(m);
    }
    this.chains.push({ nodes, len, meshes, radius, t: 0, lowerOf });
  }

  _stepChains(dt) {
    const g = GRAV * dt * dt, v = this._vDir, mid = this._vMid;
    for (let ci = this.chains.length - 1; ci >= 0; ci--) {
      const c = this.chains[ci];
      const n = c.nodes;
      for (let i = 1; i <= CHAIN_N; i++) {
        const k = n[i];
        const vx = (k.p.x - k.q.x) * 0.99;
        const vy = (k.p.y - k.q.y) * 0.99;
        const vz = (k.p.z - k.q.z) * 0.99;
        k.q.copy(k.p);
        k.p.x += vx; k.p.y += vy - g; k.p.z += vz;
      }
      for (let it = 0; it < 6; it++) {
        for (let i = 0; i < CHAIN_N; i++) {
          const a = n[i], b = n[i + 1];
          v.subVectors(b.p, a.p);
          const d = v.length() || 1e-6;
          const diff = (d - c.len) / d;
          if (i === 0) b.p.addScaledVector(v, -diff);
          else { a.p.addScaledVector(v, diff * 0.5); b.p.addScaledVector(v, -diff * 0.5); }
        }
      }
      for (let i = 0; i < CHAIN_N; i++) {
        const a = n[i].p, b = n[i + 1].p, m = c.meshes[i];
        v.subVectors(b, a);
        const len = v.length();
        mid.addVectors(a, b).multiplyScalar(0.5);
        m.position.copy(mid);
        m.scale.set(c.radius || ROPE_R, len, c.radius || ROPE_R);
        m.quaternion.setFromUnitVectors(UP, v.divideScalar(len || 1));
      }
      c.t += dt;
      if (c.t > 6.5) {
        for (let i = 0; i < c.meshes.length; i++) this.world.scene.remove(c.meshes[i]);
        this.chains.splice(ci, 1);
      }
    }
  }

  // Kopmuş ama hâlâ sağlam iplere bağlı çöken köprü parçalarının halat çekiş & gerilme fiziği
  _stepTetheredRopes(dt, dyFn) {
    const collapse = this.world?.collapse;
    const activeChunks = collapse ? collapse.chunks : null;
    for (const r of this.ropes) {
      if (!r.alive) continue;
      if (r.attachedChunk) {
        const c = r.attachedChunk;
        if (!collapse || !activeChunks || c.settled || c.phase === 'sink' || !activeChunks.includes(c)) {
          this.cutRope(r, new THREE.Vector3(r.curBx, r.curBy, r.curBz), null, false);
          continue;
        }
        // Üst bağlantı noktası yok olduysa ip boşalır
        const topV = this.world.voxels.get(r.topKey);
        if (!topV || !topV.active) {
          this.cutRope(r, new THREE.Vector3(r.ax, r.ay - 0.3, r.az), null, false);
          continue;
        }
        collapse.chunkLocalToWorld(c, r.localAttach, this._vB);
        r.curBx = this._vB.x;
        r.curBy = this._vB.y;
        r.curBz = this._vB.z;
        this._poseCylinder(r.mesh, r.ax, r.ay, r.az, r.curBx, r.curBy, r.curBz, r.radius);

        const dist = Math.hypot(r.curBx - r.ax, r.curBy - r.ay, r.curBz - r.az);
        const ext = dist - r.restLen;
        if (ext > 0.04) {
          // Teardown halat gerilimi: aşağı düşen parçayı yukarı asılı tutmaya çalışır ve menteşeyi/sallanmayı döndürür!
          const pullStrength = Math.min(18, ext * 6.5);
          if (c.phase === 'fall') {
            c.vy = Math.max(-4.5, c.vy - pullStrength * dt);
            if (ext > 0.45 && c.vy > 0) c.vy *= Math.max(0.55, 1 - dt * 4.5);
            // Dengesiz çekiş → parça eğilip menteşelenir!
            const offX = r.curBx - c.com.x;
            const offZ = r.curBz - c.com.z;
            const hl = Math.hypot(offX, offZ);
            if (hl > 0.6 && !c.d && c.cols?.length) {
              collapse._beginTip(c, {
                dx: -offX / hl,
                dz: -offZ / hl,
                px: r.curBx,
                py: r.curBy - 0.5,
                pz: r.curBz
              }, 0.015, 0.08);
            }
          } else if (c.phase === 'tip') {
            c.omega = Math.max(-1.2, c.omega - pullStrength * 0.09 * dt);
          }
          r.stress += ext * dt;
          if (ext > 4.2 || r.stress > 3.2) {
            this.cutRope(r, new THREE.Vector3((r.ax + r.curBx) * 0.5, (r.ay + r.curBy) * 0.5, (r.az + r.curBz) * 0.5), null, false);
          }
        }
      } else {
        const dy = this.sway.active && dyFn ? dyFn(r.bx, r.bz) : 0;
        r.curBx = r.bx;
        r.curBy = r.by + dy;
        r.curBz = r.bz;
        this._poseCylinder(r.mesh, r.ax, r.ay, r.az, r.curBx, r.curBy, r.curBz, r.radius);
      }
    }
  }

  // ── Sallanma ──
  _kick(side) {
    const s = this.sway, amp1 = 0.14, amp2 = 0.07, ar = 0.07 * side;
    const w1 = 2 * Math.PI * 0.55, w2 = 2 * Math.PI * 1.1, wr = 2 * Math.PI * 0.9;
    const sgn = Math.random() < 0.5 ? -1 : 1;
    s.v1 = clamp(s.v1 + sgn * amp1 * w1, -0.3 * w1, 0.3 * w1);
    s.v2 = clamp(s.v2 + sgn * amp2 * w2, -0.15 * w2, 0.15 * w2);
    s.vr = clamp(s.vr + ar * wr, -0.14 * wr, 0.14 * wr);
    s.active = true;
    if (this.time - (this.creakT ?? -9) > 1.2) {
      this.creakT = this.time;
      sound.playBridgeCreak && sound.playBridgeCreak();
    }
  }

  _evalSwayDy(x, zz) {
    const s = this.sway;
    const span = Math.max(1, this.xe - this.xs);
    const u = clamp((x - this.xs) / span, 0, 1);
    return s.a1 * Math.sin(Math.PI * u) + s.a2 * Math.sin(2 * Math.PI * u) + s.r * (zz / Math.max(1, this.deckHalfW)) * Math.sin(Math.PI * u);
  }

  _stepSway(dt) {
    const s = this.sway;
    const w1 = 2 * Math.PI * 0.55, w2 = 2 * Math.PI * 1.1, wr = 2 * Math.PI * 0.9, z = 0.28;
    const sub = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / sub;
    for (let i = 0; i < sub; i++) {
      s.v1 += (-w1 * w1 * s.a1 - 2 * z * w1 * s.v1) * h; s.a1 += s.v1 * h;
      s.v2 += (-w2 * w2 * s.a2 - 2 * z * w2 * s.v2) * h; s.a2 += s.v2 * h;
      s.vr += (-wr * wr * s.r - 2 * z * wr * s.vr) * h; s.r += s.vr * h;
    }
    const still = Math.abs(s.a1) + Math.abs(s.a2) + Math.abs(s.r) < 0.004 && Math.abs(s.v1) + Math.abs(s.v2) + Math.abs(s.vr) < 0.02;
    if (still) { s.a1 = s.a2 = s.r = s.v1 = s.v2 = s.vr = 0; s.active = false; }
    const d = this.dummy;
    for (const g of this.groups) {
      for (const v of g.list) {
        if (!v.active || v.mesh !== g.mesh) continue;
        d.position.set(v.x, v.y + (s.active ? this._evalSwayDy(v.x, v.z) : 0), v.z);
        d.updateMatrix();
        g.mesh.setMatrixAt(v.instanceIdx, d.matrix);
      }
      g.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  // ── Destek değerlendirmesi: asılı kalamayan tabliye menteşelenip kopar; sağlam iplere tutunur ──
  _evaluate() {
    const w = this.world, vox = w.voxels;
    for (const r of this.ropes) {
      if (!r.alive) continue;
      const t = vox.get(r.topKey);
      if (!t || !t.active) this.cutRope(r, new THREE.Vector3(r.ax, r.ay - 0.3, r.az), null, true);
    }
    const ixs = Array.from(this.deckCols.keys()).sort((a, b) => a - b);
    if (!ixs.length) return;
    const lo = ixs[0], hi = ixs[ixs.length - 1], N = hi - lo + 1;
    const intact = new Array(N), dist = new Array(N).fill(Infinity);
    for (let i = 0; i < N; i++) {
      const c = this.deckCols.get(lo + i);
      intact[i] = !!c && c.road >= Math.max(8, 0.22 * c.init);
    }
    for (const r of this.ropes) {
      if (r.alive && !r.attachedChunk && !intact[r.ix - lo]) {
        this.cutRope(r, new THREE.Vector3(r.curBx, r.curBy + 0.3, r.curBz), null, true);
      }
    }
    const anchor = (i) => { if (i >= 0 && i < N && intact[i]) dist[i] = 0; };
    anchor(0); anchor(1); anchor(N - 1); anchor(N - 2); // rampa / kıyı bağlantıları
    const towerZCheck = Math.floor((this.spec.ZL + 1) / 2);
    for (const tc of this.towerCols) {
      const ok = [-towerZCheck, towerZCheck].some(iz => { const v = vox.get(key(tc, 4, iz)); return v && v.active; });
      if (ok) for (let d = -3; d <= 3; d++) anchor(tc - lo + d);
    }
    for (const r of this.ropes) {
      if (r.alive && !r.attachedChunk) for (let d = -1; d <= 1; d++) anchor(r.ix - lo + d);
    }
    for (let i = 1; i < N; i++) if (intact[i] && intact[i - 1]) dist[i] = Math.min(dist[i], dist[i - 1] + 1);
    for (let i = N - 2; i >= 0; i--) if (intact[i] && intact[i + 1]) dist[i] = Math.min(dist[i], dist[i + 1] + 1);
    const held = (i) => i >= 0 && i < N && intact[i] && dist[i] <= HOLD;
    let spawned = 0;
    for (let i = 0; i < N && spawned < 2;) {
      if (!intact[i] || held(i)) { i++; continue; }
      let j = i;
      while (j + 1 < N && intact[j + 1] && !held(j + 1)) j++;
      this._dropRun(lo + i, lo + j, held(i - 1), held(j + 1));
      spawned++;
      i = j + 1;
    }
  }

  _dropRun(c0, c1, leftHeld, rightHeld) {
    const list = [];
    for (const g of this.groups) {
      for (const v of g.list) {
        if (v.active && v.mesh === g.mesh && v.ix >= c0 && v.ix <= c1) list.push(v);
      }
    }
    if (!list.length) return;
    const opts = { creak: 0 };
    if (leftHeld && !rightHeld) opts.hinge = { dx: 1, dz: 0, px: (c0 - 0.5) * S, py: this.deckTopY - 0.5, pz: 0 };
    else if (rightHeld && !leftHeld) opts.hinge = { dx: -1, dz: 0, px: (c1 + 0.5) * S, py: this.deckTopY - 0.5, pz: 0 };
    else opts.creak = 0.35;

    for (let c = c0; c <= c1; c++) {
      const col = this.deckCols.get(c);
      if (col) col.road = 0;
    }
    const chunk = this.world.collapse.spawnChunk(list, opts);
    // Sağlam ipleri hemen kesme: kopan köprü parçasına bağla ki ip parçayı çeksin & sallasın (Teardown fiziği)!
    for (const r of this.ropes) {
      if (!r.alive || r.attachedChunk) continue;
      if (r.ix >= c0 - 1 && r.ix <= c1 + 1) {
        r.attachedChunk = chunk;
        r.localAttach = new THREE.Vector3(r.bx, r.by, r.bz);
        r.stress = 0;
      }
    }
    sound.playBridgeCreak && sound.playBridgeCreak();
  }

  update(dt, camPos = null) {
    this.time += dt;
    let vis = true;
    if (camPos && this.spec) {
      const minX = Math.min(this.rxs, this.rxe);
      const maxX = Math.max(this.rxs, this.rxe);
      const clX = Math.max(minX, Math.min(maxX, camPos.x));
      const d2 = (camPos.x - clX) * (camPos.x - clX) + camPos.z * camPos.z;
      const streamD = this.world?.streamDist || 80;
      const visR = streamD + 65;
      vis = d2 <= visR * visR;
      const sh = vis && d2 <= 55 * 55;
      for (let i = 0; i < this.groups.length; i++) {
        const m = this.groups[i].mesh;
        if (m.visible !== vis) m.visible = vis;
        if (m.castShadow !== sh) m.castShadow = sh;
      }
      if (this.group && this.group.visible !== vis) this.group.visible = vis;
      if (this.stairGroup && this.stairGroup.visible !== vis) this.stairGroup.visible = vis;
      for (let i = 0; i < this.ropes.length; i++) {
        const rm = this.ropes[i].mesh;
        if (rm && rm.visible !== (vis && this.ropes[i].alive)) rm.visible = vis && this.ropes[i].alive;
      }
    }
    if (this.chains.length) this._stepChains(dt);
    if (this.sway.active && vis) this._stepSway(dt);
    this._stepTetheredRopes(dt, this.sway.active ? (x, z) => this._evalSwayDy(x, z) : null);
    if (this.dirty && this.time - this.dirtyT > 0.25) {
      this.dirty = false;
      this._evaluate();
    }
  }
}
